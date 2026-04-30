import os
import re
from pydantic import BaseModel, Field
from typing import List, Optional, Literal
from llama_index.llms.openai_like import OpenAILike
from llama_index.core.program import LLMTextCompletionProgram
from documents.services.fuzzy_matcher import match_subject
from datetime import date

# Define the structure we want the LLM to extract
class CourseFilter(BaseModel):
    subject: str = Field(description="The department name or subject code (e.g., 'Mathematics', 'MATH').")
    number: int = Field(description="The 3-digit course number, e.g., 103.")

class QueryFilters(BaseModel):
    specific_courses: List[CourseFilter] = Field(
        default_factory=list, 
        description="List of specific courses mentioned. Each MUST have both a subject and a 3-digit number (e.g., ECON 103)."
    )
    general_subjects: List[str] = Field(
        default_factory=list, 
        description="List of general departments or subjects mentioned WITHOUT a specific course number (e.g., 'The Mathematics Department')."
    )
    specific_dates: List[str] = Field(
        default_factory=list, 
        description="A list of specific dates mentioned, formatted STRICTLY as YYYY-MM-DD (e.g., ['2025-11-11', '2025-12-03']). Leave empty if no specific dates are mentioned."
    )
    start_date: Optional[str] = Field(default=None, description="The start of a date range, formatted STRICTLY as YYYY-MM-DD.")
    end_date: Optional[str] = Field(default=None, description="The end of a date range, formatted STRICTLY as YYYY-MM-DD.")
    is_broad_query: bool = Field(
        default=False, 
        description="Set to True if the query asks for a summary, trends, or lists 'all' items over a broad category or time period (e.g., 'Summarize 2015', 'List all decisions', 'throughout the years')."
    )
    metadata_intent: Optional[Literal["LATEST_MEETING", "EARLIEST_MEETING", "COUNT_MEETINGS", "MEMBER_ATTENDANCE"]] = Field(
        default=None,
        description="Set this ONLY if the user is asking for the database metadata directly. DO NOT set this if the user is asking about what happened INSIDE a meeting or what courses were discussed."
    )
    target_person: Optional[str] = Field(
        default=None, 
        description="The name of a person if asking about attendance. CRITICAL: Provide ONLY the first and last name. Strip out titles like 'Prof.', 'Professor', or 'Dr.'."
    )

class QueryParserService:
    def __init__(self):
        env_models = os.environ.get("OPEN_ROUTER_UTILITY_MODELS", "google/gemini-2.5-flash-lite")
        self.utility_models = [m.strip() for m in env_models.split(",")]

    def extract_filters(self, user_query: str) -> QueryFilters:
        """Uses the LLM to extract structured filters from the natural language query."""
        
        prompt_template_str = """
        You are an AI assistant helping to search university committee minutes.
        Your task is to extract specific courses, general subjects, date constraints, and query intent from the User Query.

        ### EXTRACTION RULES:
        1. SPECIFIC COURSES: If the user mentions a subject AND a 3-digit number (e.g., "ECON 103 and MATH 111"), extract them into the `specific_courses` list. Link the correct subject to the correct number.
        2. GENERAL SUBJECTS: If the user mentions a subject but NO course number (e.g., "Changes to the Biology program"), extract the exact string into the `general_subjects` list.
        3. EXCLUSIONS (CRITICAL): 
           - IGNORE administrative codes like "DOC 59". 
           - If a number is 2-digits, it is NOT a course.
           - IGNORE years (e.g., 2016) when looking for a course number.
        4. BROAD QUERIES: If the user asks to "summarize", find "trends", or asks for "all" of something (e.g., "Summarize all documents in 2015", "What are all the decisions"), set `is_broad_query` to true.

        ### DATE RULES:
        1. SPECIFIC DATES: If specific days are mentioned (e.g., "Nov 11, 2025 and Dec 3", or "that day"), extract all of them into the `specific_dates` list in strictly YYYY-MM-DD format (e.g., ['2025-11-11', '2025-12-03']).
        2. ACADEMIC YEAR: If the user mentions a range like "2024-2025", this is a school year. 
           - Set `start_date` to July 1st of the first year (e.g., 2024-07-01).
           - Set `end_date` to June 30th of the second year (e.g., 2025-06-30).
        3. STANDARD RANGE: For "between 2010 and 2012", set `start_date` to 2010-01-01 and `end_date` to 2012-12-31.
        4. ABSOLUTE YEARS: If only a year is mentioned (e.g., "in 2015"), set `start_date` to 2015-01-01 and `end_date` to 2015-12-31.

        ### METADATA RULES:
        1. If the user asks about the database contents directly (e.g., "Latest meeting", "How many meetings", "Is X present"), set the `metadata_intent`.
        2. LATEST_MEETING: ONLY for questions asking for the DATE of the last meeting. IF the user asks "What courses were discussed in the latest meeting?" DO NOT set this flag.
        3. MEMBER_ATTENDANCE: ONLY use this if the user is strictly asking for a numerical count or a yes/no (e.g., "Was X present?" or "How many meetings did X attend?"). 
           - STRICT EXCLUSION: If the user asks for a "summary", "what happened", or details of the meetings, YOU MUST NOT use MEMBER_ATTENDANCE. Leave `metadata_intent` as null/empty, extract the name into `target_person`, and set `is_broad_query` to true.
           - NEGATIVE EXAMPLE (DO NOT SET INTENT): "Give me a summary of all the meetings where Prof. Todd Neller was present." -> metadata_intent=null, target_person="Prof. Todd Neller", is_broad_query=true.
           - POSITIVE EXAMPLE (SET INTENT): "How many meetings did Todd Neller attend?" -> metadata_intent="MEMBER_ATTENDANCE", target_person="Todd Neller".

        User Query: "{query_str}"
        """
        
        for model_name in self.utility_models:
            try:
                llm = OpenAILike(
                    model=model_name,
                    api_base="https://openrouter.ai/api/v1",
                    api_key=os.environ.get("OPENROUTER_API_KEY"),
                    is_chat_model=True,
                )
                
                program = LLMTextCompletionProgram.from_defaults(
                    output_cls=QueryFilters,
                    prompt_template_str=prompt_template_str,
                    llm=llm,
                    verbose=False,
                )
                
                filters = program(query_str=user_query)

                if filters.target_person:
                    filters.target_person = re.sub(
                        r'\b(Prof\.|Professor|Dr\.|Mr\.|Mrs\.|Ms\.)\s+', 
                        '', 
                        filters.target_person, 
                        flags=re.IGNORECASE
                    ).strip()

                # Validation logic
                valid_courses = []
                for course in filters.specific_courses:
                    matched_subj = match_subject(course.subject)
                    if matched_subj:
                        course.subject = matched_subj
                        valid_courses.append(course)
                filters.specific_courses = valid_courses

                valid_general = []
                for subj in filters.general_subjects:
                    matched_subj = match_subject(subj)
                    if matched_subj and matched_subj not in valid_general:
                        valid_general.append(matched_subj)
                filters.general_subjects = valid_general
                    
                return filters

            except Exception as e:
                print(f"[WARNING] Query Parser model {model_name} failed: {e}. Trying next...")
                continue
                
        print("[ERROR] All utility models failed for extract_filters.")
        return QueryFilters()