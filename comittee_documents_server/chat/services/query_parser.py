import os
from pydantic import BaseModel, Field
from typing import Optional
from llama_index.llms.openai_like import OpenAILike
from llama_index.core.program import LLMTextCompletionProgram

# Define the structure we want the LLM to extract
class QueryFilters(BaseModel):
    subject: Optional[str] = Field(default=None, description="The department subject code, e.g., 'ECON', 'HIST', 'MATH'. Capitalized.")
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
        Your task is to extract course codes and date constraints from the User Query.

        ### COURSE CODE RULES:
        1. SUBJECT: Look for capitalized abbreviations. Known subjects include:
           AFS, AMHI, ANTH, ARB, ARTH, ARTS, AS, AST, BIO, BMB, BUS, CHEM, CHN, CIMS, CLA, 
           COMM, CS, CWES, DS, ECON, EDUC, ENG, ES, FREN, FYS, FYS-DS, FYS-W, GER, GRK, GS, 
           HBRW, HIST, HS, IA, IDS, IGS, ITAL, JOUR, JPN, LAS, LAT, LAW, MATH, MEDU, MUSIC, 
           MUS_CLAS, MUS_ENS, OC, OMS, PHIL, PHP, PHY, POL, PORT, PP, PSYCH, QR, REL, SCI, 
           SLN, SOC, SOC SCI, SPAN, SPCH, SWAH, SWED, SYS, THA, TURK, WGS.
        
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
            return filters
        except Exception as e:
            print(f"Failed to extract filters: {e}")
            return QueryFilters()