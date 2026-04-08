import os
from pydantic import BaseModel, Field
from typing import List, Optional
from llama_index.llms.openai_like import OpenAILike
from llama_index.core.program import LLMTextCompletionProgram
from documents.services.fuzzy_matcher import match_subject

# Define the structure we want the LLM to extract
class QueryFilters(BaseModel):
    subjects: Optional[List[str]] = Field(
        default_factory=list, 
        description="A list of department names or subject codes (e.g., ['Mathematics', 'Computer Science']). Extract exactly as mentioned."
    )
    course_number: Optional[int] = Field(default=None, description="The 3-digit course number, e.g., 103, 111.")
    start_year: Optional[int] = Field(default=None, description="The starting year if the user specifies a date range or 'after' a certain year (e.g., 2005).")
    end_year: Optional[int] = Field(default=None, description="The ending year if the user specifies a date range or 'before' a certain year (e.g., 2010).")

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
        Your task is to extract subjects, course codes, and date constraints from the User Query.

        ### SUBJECT & COURSE RULES:
        1. SUBJECTS: Extract a LIST of department names or subject abbreviations exactly as the user typed them (e.g., ["Mathematics", "Computer Science", "MATH"]). If none are mentioned, return an empty list.
        2. COURSE NUMBER: Must be a 3-digit number (e.g., 251, 101, 440).
        3. EXCLUSIONS (CRITICAL): 
           - IGNORE administrative codes like "DOC 59" or "ACK 54". 
           - If the number is 2-digits, it is NOT a course.
           - IGNORE years (e.g., 2016) when looking for a course number.

        ### DATE RULES:
        - Specific year (e.g., "in 2008"): set start_year=2008 AND end_year=2008.
        - Range (e.g., "between 2005 and 2010"): set start_year=2005, end_year=2010.
        - "After/Since" (e.g., "after 2015"): set start_year=2015, leave end_year null.
        - "Before" (e.g., "before 2000"): set end_year=2000, leave start_year null.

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

            valid_subjects = []
            if filters.subjects:
                for subj in filters.subjects:
                    matched = match_subject(subj)
                    if matched and matched not in valid_subjects:
                        valid_subjects.append(matched)
            
            filters.subjects = valid_subjects
                
            return filters
        except Exception as e:
            print(f"Failed to extract filters: {e}")
            return QueryFilters()