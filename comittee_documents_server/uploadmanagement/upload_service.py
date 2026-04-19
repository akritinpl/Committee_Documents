import os
import glob
import json
import re
import difflib
import pandas as pd
import numpy as np

from pathlib import Path
from openai import OpenAI
from django.conf import settings
from langchain_text_splitters import RecursiveCharacterTextSplitter
from documents.services.fuzzy_matcher import match_subject
from documents.models import Chunk, Course
from documents.services.text_embeddings import TextEmbeddings
from django.db import transaction, IntegrityError
from usermanagement.tasks import EmailService


class MarkdownIngestionService:
    def __init__(self):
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
        data_dir = os.path.join(settings.BASE_DIR, 'documents', 'data')
        self.official_data = self._load_official_data(
            os.path.join(data_dir, "course_catalog.xlsx"),
            os.path.join(data_dir, "gbc-dept-abbrev.csv")
        )

    # ==========================================
    # PUBLIC API
    # ==========================================

    def process_markdown_content(self, file_path: str, markdown_content: str, document_instance=None):
        """Used by the bulk upload API for preprocessed markdown content with PDF file path reference."""
        return self._process_markdown_content(file_path, markdown_content, document_instance)

    def process_batch_folder(self, folder_path: str):
        """Used by the Management Command for bulk uploads of .md files."""
        md_files = glob.glob(os.path.join(folder_path, "*.md"))
        if not md_files:
            print(f"No .md files found in {folder_path}")
            return []
        print(f"Found {len(md_files)} .md files in {folder_path}")
        return self._process_files(md_files)

    # ==========================================
    # CORE LOGIC
    # ==========================================

    def _process_markdown_content(self, file_path: str, markdown_content: str, document_instance=None):
        """
        Processes markdown content directly, splits into chunks, extracts courses,
        and generates embeddings — similar to _process_files() but takes content directly.
        """
        all_results = []

        file_name = Path(file_path).stem if file_path else (document_instance.filename if document_instance else "bulk_upload_document")

        if not markdown_content.strip():
            print(f"SKIPPING: Markdown content is empty.")
            return []

        chunks = self.text_splitter.split_text(markdown_content)

        for i, chunk_text in enumerate(chunks):
            if not chunk_text.strip():
                continue

            extracted_data = self._extract_and_match_courses(chunk_text)

            all_results.append({
                "file_name": file_name,
                "chunk_index": i + 1,
                "text": chunk_text,
                "courses": extracted_data.get("courses", []),
                "general_subjects": extracted_data.get("general_subjects", []),
                "embedding": None
            })

        # Generate embeddings in bulk for all chunks
        if all_results:
            texts = [c["text"] for c in all_results]
            embed_res = self.embeddings_service.chunk_embeddings_query(texts)

            if embed_res["success"]:
                for idx in range(len(all_results)):
                    all_results[idx]["embedding"] = embed_res["data"][idx]
            else:
                print("Warning: Bulk embedding generation failed.")

        return all_results

    def _extract_and_match_courses(self, text_chunk: str) -> dict:
        """Runs the LLM Zero-Shot prompt and cascades through the matching logic."""
        if not self.api_key:
            return {"courses": [], "general_subjects": []}

        prompt = f"""
                You are an expert academic data extractor analyzing university committee minutes.
                Your task is to extract all mentions of specific academic courses AND general academic subjects from the following text chunk.

                RULES FOR COURSES:
                1. Valid Course Format: A course MUST consist of a department abbreviation/name and a strictly 3-digit integer between 100 and 999. 
                2. Exclusions: IGNORE administrative codes, dates, or document references (e.g., "DOC 59", "ACK 54", "SPRING 2016" are NOT courses because they refer to documents/acknowledgements and use 2-digit numbers).
                3. Capitalization & Punctuation: Always capitalize the department and remove periods (e.g., "Econ." -> "ECON"). If a course is written without a space (e.g., "CLA235"), separate it into department "CLA" and number "235".
                4. Hyphenated Numbers: If you see multiple numbers connected by a hyphen (e.g., "Econ. 103-104", "CLA 235-335", or "CLA235-335"), generate a separate object for EACH explicitly written 3-digit number (e.g., one for 103, one for 104; one for 235, one for 335). Do not invent numbers that are not written.
                5. Cross-Listed Courses: If departments are separated by a slash (e.g., "BIO/ES 316" or "BIO/ES316"), extract BOTH departments with the number (generate one object for BIO 316 and another object for ES 316).
                6. Course Titles: Grab the course title ONLY if it explicitly appears next to the course in the text (e.g., for "PSYCH 400 Topic- Identity, Immigration", the title is "Identity, Immigration"). If no title is present, use null.
                7. Output format: Output ONLY a valid JSON array of objects. Do not include markdown formatting (no ```json) or any extra text.
                8. Only extract courses that are explicitly mentioned in the text. Do not infer or hallucinate courses based on context.

                RULES FOR GENERAL SUBJECTS (MAJORS, MINORS, DEPARTMENTS):
                1. Identify ANY mention of academic departments, majors, minors, programs, or fields of study.
                2. Extract the CORE subject name only. 
                - If the text says "The Biology Department", extract "Biology".
                - If the text says "Cinema & Media Studies major", extract "Cinema & Media Studies".
                - If the text says "WGS minor requirements", extract "WGS".
                - If the text says "adding a Data Science track", extract "Data Science".
                3. STRIP OUT words like "Department", "Major", "Minor", "Program", or "Track" from your extracted string.
                4. If no general academic subjects are discussed, return an empty array [].
                
                JSON FORMAT EXPECTED:
                {{
                    "courses": [
                        {{
                            "department": "MATH",  // The department abbreviation or name (MUST use key 'department')
                            "number": "111",       // The 3-digit string (MUST use key 'number')
                            "title": "Calculus I", // The course title if mentioned, otherwise null
                        }}
                    ],
                    "general_subjects": ["string"] // List of core subject names (e.g., ["Biology", "History"])
                }}
                
                If no courses OR general subjects are mentioned, output EXACTLY an empty array: []
                
                Text to analyze:
                "{text_chunk}"
        """

        try:
            response = self.llm_client.chat.completions.create(
                model="google/gemini-2.5-flash-lite-preview-09-2025",
                messages=[{"role": "user", "content": prompt}],
                extra_body={"reasoning": {"enabled": False}}
            )

            output = response.choices[0].message.content.strip()
            output = re.sub(r"^```json\s*", "", output)
            output = re.sub(r"\s*```$", "", output)

            raw_extractions = json.loads(output)

            if isinstance(raw_extractions, list) and len(raw_extractions) == 0:
                return {"courses": [], "general_subjects": []}

            final_courses = []
            for raw_course in raw_extractions.get("courses", []):
                if "department" in raw_course and "number" in raw_course:
                    mapped_course = self._map_extracted_course(raw_course)
                    
                    final_courses.append(mapped_course)

            general_subjects = raw_extractions.get("general_subjects", [])

            return {
                "courses": final_courses,
                "general_subjects": general_subjects
            }

        except json.JSONDecodeError:
            return {"courses": [], "general_subjects": []}
        except Exception as e:
            print(f"API Error: {e}")
            return {"courses": [], "general_subjects": []}

    def _map_extracted_course(self, extracted: dict) -> dict:
        """Cascading fuzzy match logic — identical to DocumentIngestionService."""
        raw_dept = str(extracted.get("department", "")).strip().upper()
        raw_num = str(extracted.get("number", "")).strip()
        raw_title = extracted.get("title")

        dept_abbrev = self._normalize_department(raw_dept)
        target_code = f"{dept_abbrev} {raw_num}"

        # Exact match on course code + optional title verification
        if target_code in self.official_data['courses_by_code']:
            match = self.official_data['courses_by_code'][target_code]
            official_title = match['title']

            title_is_significantly_different = False
            if raw_title and official_title:
                ratio = difflib.SequenceMatcher(None, raw_title.upper(), official_title.upper()).ratio()
                if ratio < 0.4:
                    title_is_significantly_different = True

            if not title_is_significantly_different:
                return {
                    "status": "EXACT_CODE_MATCH",
                    "subject": match['subject'],
                    "number": match['number'],
                    "title": match['title']
                }

        # Fuzzy match on course title
        if raw_title:
            title_upper = raw_title.strip().upper()
            title_matches = difflib.get_close_matches(
                title_upper,
                self.official_data['courses_by_title'].keys(),
                n=1,
                cutoff=0.85
            )
            if title_matches:
                matched_code = self.official_data['courses_by_title'][title_matches[0]]
                match = self.official_data['courses_by_code'][matched_code]
                return {
                    "status": "FUZZY_TITLE_MATCH",
                    "subject": match['subject'],
                    "number": match['number'],
                    "title": match['title']
                }
        else:
            if target_code in self.official_data['courses_by_code']:
                match = self.official_data['courses_by_code'][target_code]
                return {
                    "status": "CODE_ONLY_MATCH",
                    "subject": match['subject'],
                    "number": match['number'],
                    "title": match['title']
                }
            
            #if there is no match at all in the official data
            return {
                "status": "UNMAPPED_STORED_AS_IS",
                "subject": dept_abbrev,
                "number": raw_num,
                "title": raw_title if raw_title else "Unknown Title"
        }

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

        keyword_matches = difflib.get_close_matches(
            raw_dept, self.official_data['dept_keyword_to_abbrev'].keys(), n=1, cutoff=0.7
        )
        if keyword_matches:
            return self.official_data['dept_keyword_to_abbrev'][keyword_matches[0]]

        matches = difflib.get_close_matches(
            raw_dept, self.official_data['dept_name_to_abbrev'].keys(), n=1, cutoff=0.65
        )
        if matches:
            return self.official_data['dept_name_to_abbrev'][matches[0]]

        return raw_dept

    def _load_official_data(self, class_list_csv, dept_abbrev_csv):
        """Identical to DocumentIngestionService — loads course catalog + dept abbreviations."""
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
            class_df = pd.read_excel(class_list_csv)
            for _, row in class_df.iterrows():
                subject = str(row['Subject']).strip().upper()
                number = str(row['Catalog']).strip()
                title = str(row['Long Title']).strip()

                course_code = f"{subject} {number}"
                official_data["courses_by_code"][course_code] = {"subject": subject, "number": number, "title": title}
                official_data["courses_by_title"][title.upper()] = course_code
                official_data["valid_depts"].add(subject)

        except Exception as e:
            print(f"Warning: Issue loading {class_list_csv}: {e}")

        return official_data

    def save_ingestion_results(self, document, results):
        """
        Identical to DocumentIngestionService.save_ingestion_results().
        Saves chunks, embeddings, matched courses, and matched subjects to DB.
        """
        try:
            with transaction.atomic():
                Chunk.objects.filter(document=document).delete()

                for chunk_data in results:
                    course_objs = []
                    for course in chunk_data["courses"]:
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

                    raw_subjects = chunk_data.get("general_subjects", [])
                    matched_subjects = []
                    for sub in raw_subjects:
                        mapped = match_subject(sub)
                        if mapped and mapped not in matched_subjects:
                            matched_subjects.append(mapped)

                    current_chunk_embeddings = chunk_data["embedding"]
                    normalized_vector = self._normalize_embeddings(current_chunk_embeddings)
                    current_vector_list = normalized_vector.tolist()

                    new_chunk = Chunk.objects.create(
                        document=document,
                        chunk_index=chunk_data["chunk_index"],
                        text=chunk_data["text"],
                        embedding=current_vector_list,
                        mentioned_subjects=matched_subjects
                    )

                    if course_objs:
                        new_chunk.mentioned_courses.set(course_objs)

            print(f"Successfully saved {len(results)} chunks for {document.filename}")
            EmailService.invoke_php_upload_success.apply_async(
                args=[str(document.document_id)],
                queue='email_queue'
            )

        except Exception as e:
            print(f"Database persistence error for {document.filename}: {e}")
            raise e

    def _normalize_embeddings(self, text_embeddings):
        norm = np.linalg.norm(text_embeddings)
        if norm == 0:
            return text_embeddings
        return text_embeddings / norm