import os
from pydantic import BaseModel, Field
from typing import List, Optional
from llama_index.llms.openai_like import OpenAILike
from llama_index.core.program import LLMTextCompletionProgram
from documents.services.fuzzy_matcher import match_subject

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
    start_year: Optional[int] = Field(default=None, description="The starting year if the user specifies a date range or 'after' a certain year (e.g., 2005).")
    end_year: Optional[int] = Field(default=None, description="The ending year if the user specifies a date range or 'before' a certain year (e.g., 2010).")
    is_broad_query: bool = Field(
        default=False, 
        description="Set to True if the query asks for a summary, trends, or lists 'all' items over a broad category or time period (e.g., 'Summarize 2015', 'List all decisions', 'throughout the years')."
    )

class QueryParserService:
    def __init__(self):
        self.llm = OpenAILike(
            model="google/gemini-2.5-flash-lite", # Avoid OpenAI models, as they filter our prompt, indicating it as spam.
            api_base="https://openrouter.ai/api/v1",
            api_key=os.environ.get("OPENROUTER_API_KEY"),
            is_chat_model=True,
        )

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
        - Specific year (e.g., "in 2008"): set start_year=2008 AND end_year=2008.
        - Range (e.g., "between 2005 and 2010"): set start_year=2005, end_year=2010.
        - "After/Since": set start_year, leave end_year null.
        - "Before": set end_year, leave start_year null.

        User Query: "{query_str}"
        """
        
        program = LLMTextCompletionProgram.from_defaults(
            output_cls=QueryFilters,
            prompt_template_str=prompt_template_str,
            llm=self.llm,
            verbose=False,
        )
        
        try:
            filters = program(query_str=user_query)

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
            print(f"Failed to extract filters: {e}")
            return QueryFilters()