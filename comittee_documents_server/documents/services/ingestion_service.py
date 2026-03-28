import os
import glob
import json
import re
import pandas as pd
import difflib
from pathlib import Path
from openai import OpenAI
from django.conf import settings
from docling.document_converter import DocumentConverter
from langchain_text_splitters import RecursiveCharacterTextSplitter
from documents.models import Chunk, Course
from .text_embeddings import TextEmbeddings
from django.db import transaction, IntegrityError
from usermanagement.tasks import EmailService

class DocumentIngestionService:
    def __init__(self):
        # Initialize Heavy Models (happens once per worker)
        print("Initializing Docling DocumentConverter...")
        self.converter = DocumentConverter()
        self.embeddings_service = TextEmbeddings()
        self.text_splitter = RecursiveCharacterTextSplitter(
            separators=["\n\n", "\n", ".", " ", ""],
            chunk_size=2000,
            chunk_overlap=240,
            is_separator_regex=False
        )
        
        # Setup LLM Client
        self.api_key = os.environ.get("OPENROUTER_API_KEY")
        if not self.api_key:
            print("WARNING: OPENROUTER_API_KEY is missing from environment variables.")
            return
            
        self.llm_client = OpenAI(
            base_url="https://openrouter.ai/api/v1",
            api_key=self.api_key,
        )

        # Load Datasets
        self.data_dir = os.path.join(settings.BASE_DIR, 'documents', 'data')
        self.official_data = self._load_official_data(
            os.path.join(self.data_dir, "course_catalog.xsls"),
            os.path.join(self.data_dir, "gbc-dept-abbrev.csv")
        )

    # ==========================================
    # PUBLIC API
    # ==========================================
    
    def process_single_file(self, file_path: str, document_instance=None):
        """Used by the Web App Celery Worker."""
        return self._process_files([file_path], document_instance)

    def process_batch_folder(self, folder_path: str):
        """Used by the Management Command for bulk uploads."""
        pdf_files = glob.glob(os.path.join(folder_path, "*.pdf"))
        if not pdf_files:
            print(f"No PDF files found in {folder_path}")
            return []
        return self._process_files(pdf_files)

    # ==========================================
    # CORE LOGIC
    # ==========================================

    def _process_files(self, file_paths: list, document_instance=None):
        """Extracts text, chunks it, extracts courses, and generates embeddings."""
        all_results = []
        results_iterator = self.converter.convert_all(file_paths)

        for result in results_iterator:
            if result.document is None:
                continue

            file_name = Path(result.input.file).stem
            filtered_text_blocks = []
            
            for item, _ in result.document.iterate_items():
                if hasattr(item, "prov") and item.prov and item.prov[0].page_no > 2:
                    if hasattr(item, "export_to_markdown"):
                        try:
                            filtered_text_blocks.append(item.export_to_markdown())
                        except TypeError:
                            filtered_text_blocks.append(item.export_to_markdown(result.document))
                    elif hasattr(item, "text"):
                        filtered_text_blocks.append(item.text)
            
            text_content = "\n\n".join(filtered_text_blocks)
            chunks = self.text_splitter.split_text(text_content)
            
            for i, chunk_text in enumerate(chunks):
                if not chunk_text.strip():
                    continue
                
                identified_courses = self._extract_and_match_courses(chunk_text)
                
                all_results.append({
                    "file_name": file_name,
                    "chunk_index": i + 1,
                    "text": chunk_text,
                    "courses": identified_courses,
                    "embedding": None
                })

        # Generate Embeddings in bulk
        if all_results:
            texts = [c["text"] for c in all_results]
            embed_res = self.embeddings_service.chunk_embeddings_query(texts)
            
            if embed_res["success"]:
                for idx, _ in enumerate(all_results):
                    all_results[idx]["embedding"] = embed_res["data"][idx]
            else:
                print("Warning: Bulk embedding generation failed.")

        return all_results

    def _extract_and_match_courses(self, text_chunk: str) -> list:
        """Runs the LLM Zero-Shot prompt and cascades through the matching logic."""
        if not self.api_key:
            return []

        prompt = f"""
        You are an expert academic data extraction system. Identify all college courses mentioned in the text.
        
        RULES:
        1. Valid Course Format: A course MUST consist of a department abbreviation/name and a strictly 3-digit integer between 100 and 999. 
        2. Exclusions: IGNORE administrative codes, dates, or document references (e.g., "DOC 59", "ACK 54", "SPRING 2016" are NOT courses because they refer to documents/acknowledgements and use 2-digit numbers).
        3. Capitalization & Punctuation: Always capitalize the department and remove periods (e.g., "Econ." -> "ECON"). If a course is written without a space (e.g., "CLA235"), separate it into department "CLA" and number "235".
        4. Hyphenated Numbers: If you see multiple numbers connected by a hyphen (e.g., "Econ. 103-104", "CLA 235-335", or "CLA235-335"), generate a separate object for EACH explicitly written 3-digit number (e.g., one for 103, one for 104; one for 235, one for 335). Do not invent numbers that are not written.
        5. Cross-Listed Courses: If departments are separated by a slash (e.g., "BIO/ES 316" or "BIO/ES316"), extract BOTH departments with the number (generate one object for BIO 316 and another object for ES 316).
        6. Course Titles: Grab the course title ONLY if it explicitly appears next to the course in the text (e.g., for "PSYCH 400 Topic- Identity, Immigration", the title is "Identity, Immigration"). If no title is present, use null.
        7. Output format: Output ONLY a valid JSON array of objects. Do not include markdown formatting (no ```json) or any extra text.
        
        JSON FORMAT EXPECTED:
        [
        {{"department": "ECON", "number": "103", "title": null}},
        {{"department": "ECON", "number": "104", "title": null}},
        {{"department": "CLA", "number": "235", "title": null}},
        {{"department": "CLA", "number": "335", "title": null}},
        {{"department": "BIO", "number": "316", "title": null}},
        {{"department": "ES", "number": "316", "title": null}}
        ]
        
        If no courses are mentioned, output EXACTLY an empty array: []
        
        Text to analyze:
        "{text_chunk}"
        """

        try:
            response = self.llm_client.chat.completions.create(
                model="google/gemini-2.5-flash-lite",
                messages=[{"role": "user", "content": prompt}],
                extra_body={"reasoning": {"enabled": True}}
            )
            
            output = response.choices[0].message.content.strip()
            output = re.sub(r"^```json\s*", "", output)
            output = re.sub(r"\s*```$", "", output)
            
            raw_extractions = json.loads(output)
            
            final_results = []
            for raw_course in raw_extractions:
                if "department" in raw_course and "number" in raw_course:
                    final_results.append(self._map_extracted_course(raw_course))

            print(final_results)
            return final_results
            
        except json.JSONDecodeError:
            return []
        except Exception as e:
            print(f"API Error: {e}")
            return []

    def _map_extracted_course(self, extracted: dict) -> dict:
        """Cascading Fuzzy Match logic from your notebook."""
        raw_dept = str(extracted.get("department", "")).strip().upper()
        raw_num = str(extracted.get("number", "")).strip()
        raw_title = extracted.get("title")

        # Normalize Department
        dept_abbrev = self._normalize_department(raw_dept)
        target_code = f"{dept_abbrev} {raw_num}"
        
        course_catalog_path = self.data_dir / "course_catalog.xslx"

        course_catalog_data = pd.read_excel(course_catalog_path)
        course_filter_catalog = course_catalog_data[(course_catalog_data['Subject'] == dept_abbrev) &
                                                    (course_catalog_data['Catalog'] == raw_num)
                                                ]
        

        # Exact Match Course Code + Title Verification
        if not course_filter_catalog.empty:

            matched_course = course_filter_catalog.iloc(0)
            return {
                "status": "Exact_CODE_MATCH",
                "subject": matched_course["Subject"],
                "number": matched_course["Catalog"],
                "title": matched_course["Long Title"]
            }

        #     match = self.official_data['courses_by_code'][target_code]
        #     official_title = match['title']
            
        #     title_is_significantly_different = False
        #     if raw_title and official_title:
        #         ratio = difflib.SequenceMatcher(None, raw_title.upper(), official_title.upper()).ratio()
        #         if ratio < 0.4: 
        #             title_is_significantly_different = True
                    
        #     if not title_is_significantly_different:
        #         return {
        #             "status": "EXACT_CODE_MATCH",
        #             "subject": match['subject'],
        #             "number": match['number'],
        #             "title": match['title']
        #         }

        # # Fuzzy Match Course Title
        # if raw_title:
        #     title_upper = raw_title.strip().upper()
        #     title_matches = difflib.get_close_matches(title_upper, self.official_data['courses_by_title'].keys(), n=1, cutoff=0.85)
        #     if title_matches:
        #         matched_code = self.official_data['courses_by_title'][title_matches[0]]
        #         match = self.official_data['courses_by_code'][matched_code]
        #         return {"status": "FUZZY_TITLE_MATCH", "subject": match['subject'], "number": match['number'], "title": match['title']}

        # Fallback
        return {"status": "UNMAPPED_STORED_AS_IS", "subject": dept_abbrev, "number": raw_num, "title": raw_title if raw_title else "Unknown Title"}

    def _normalize_department(self, raw_dept: str) -> str:
        raw_dept = raw_dept.strip().upper()
        
        if raw_dept in self.official_data['valid_depts']:
            return raw_dept
        if raw_dept in self.official_data['dept_name_to_abbrev']:
            return self.official_data['dept_name_to_abbrev'][raw_dept]
        if raw_dept in self.official_data['dept_keyword_to_abbrev']:
            return self.official_data['dept_keyword_to_abbrev'][raw_dept]
            
        for full_name, abbrev in self.official_data['dept_name_to_abbrev'].items():
            if raw_dept in full_name:
                return abbrev
                
        keyword_matches = difflib.get_close_matches(raw_dept, self.official_data['dept_keyword_to_abbrev'].keys(), n=1, cutoff=0.7)
        if keyword_matches:
            return self.official_data['dept_keyword_to_abbrev'][keyword_matches[0]]
                
        matches = difflib.get_close_matches(raw_dept, self.official_data['dept_name_to_abbrev'].keys(), n=1, cutoff=0.65)
        if matches:
            return self.official_data['dept_name_to_abbrev'][matches[0]]
            
        return raw_dept

    def _load_official_data(self, class_list_csv, dept_abbrev_csv):
        official_data = {
            "courses_by_code": {},   
            "courses_by_title": {},  
            "dept_name_to_abbrev": {}, 
            "dept_keyword_to_abbrev": {}, 
            "valid_depts": set()     
        }

        try:
            dept_df = pd.read_csv(dept_abbrev_csv)
            ignore_words = {"AND", "&", "STUDIES", "SCIENCE", "SCIENCES", "PUBLIC", "POLICY", "ARTS"}
            
            for _, row in dept_df.iterrows():
                abbrev = str(row.iloc[0]).strip().upper()
                full_name = str(row.iloc[1]).strip().upper()
                
                official_data["dept_name_to_abbrev"][full_name] = abbrev
                official_data["valid_depts"].add(abbrev)
                
                words = full_name.replace(",", " ").split()
                for word in words:
                    if len(word) > 3 and word not in ignore_words:
                        if word not in official_data["dept_keyword_to_abbrev"]:
                            official_data["dept_keyword_to_abbrev"][word] = abbrev
                            
        except Exception as e:
            print(f"Warning: Issue loading {dept_abbrev_csv}: {e}")

        try:
            class_df = pd.read_csv(class_list_csv)
            for _, row in class_df.iterrows():
                subject = str(row['Subject']).strip().upper()
                number = str(row['Catalog']).strip()
                title = str(row['Descr']).strip()
                
                course_code = f"{subject} {number}"
                
                official_data["courses_by_code"][course_code] = {"subject": subject, "number": number, "title": title}
                official_data["courses_by_title"][title.upper()] = course_code
                official_data["valid_depts"].add(subject)
                
        except Exception as e:
            print(f"Warning: Issue loading {class_list_csv}: {e}")

        return official_data
    
    def save_ingestion_results(self, document, results):
        """Saves pre-processed results with embeddings and courses to DB."""
        try:
            with transaction.atomic():
                # Cleanup existing chunks to avoid duplicates
                Chunk.objects.filter(document=document).delete()

                for chunk_data in results:

                    course_objs = []
                    for course in chunk_data["courses"]:
                        if course["status"] in ["EXACT_CODE_MATCH", "FUZZY_TITLE_MATCH"]:
                            try:
                                course_num = int(course["number"])
                                obj, _ = Course.objects.get_or_create(
                                    subject=course["subject"],
                                    number=course_num,
                                    defaults={"title": course["title"]}
                                )
                                course_objs.append(obj)
                            except (ValueError, TypeError, IntegrityError):
                                continue

                    new_chunk = Chunk.objects.create(
                        document=document,
                        chunk_index=chunk_data["chunk_index"],
                        text=chunk_data["text"],
                        embedding=chunk_data["embedding"]
                    )
                    
                    if course_objs:
                        new_chunk.mentioned_courses.set(course_objs)
                                
            print(f"Successfully saved {len(results)} chunks for {document.filename}")
            EmailService.invoke_php_upload_success.delay(document.document_id)
            
        except Exception as e:
            print(f"Database persistence error for {document.filename}: {e}")
            raise e