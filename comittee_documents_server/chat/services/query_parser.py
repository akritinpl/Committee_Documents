import os
from pydantic import BaseModel, Field
from typing import Optional
from llama_index.llms.openai import OpenAI
from llama_index.core.program import LLMTextCompletionProgram

# Define the structure we want the LLM to extract
class QueryFilters(BaseModel):
    subject: Optional[str] = Field(default=None, description="The department subject code, e.g., 'ECON', 'HIST', 'MATH'. Capitalized.")
    course_number: Optional[int] = Field(default=None, description="The 3-digit course number, e.g., 103, 111.")
    start_year: Optional[int] = Field(default=None, description="The starting year if the user specifies a date range or 'after' a certain year (e.g., 2005).")
    end_year: Optional[int] = Field(default=None, description="The ending year if the user specifies a date range or 'before' a certain year (e.g., 2010).")

class QueryParserService:
    def __init__(self):
        self.llm = OpenAI(
            model="arcee-ai/trinity-large-preview:free",
            api_base="https://openrouter.ai/api/v1",
            api_key=os.environ.get("OPENROUTER_API_KEY"),
        )

    def extract_filters(self, user_query: str) -> QueryFilters:
        """Uses the LLM to extract structured filters from the natural language query."""
        
        prompt_template_str = """
        You are an AI assistant helping to search a university committee's historical minutes.
        Extract any specific course codes or date constraints from the user's query.
        
        DATE RULES:
        - If the user asks for a specific year (e.g., "in 2008"), set BOTH start_year and end_year to 2008.
        - If the user asks for a range (e.g., "between 2005 and 2010"), set start_year=2005 and end_year=2010.
        - If the user asks for events "after 2015" or "since 2015", set start_year=2015 and leave end_year null.
        - If the user asks for events "before 2000", set end_year=2000 and leave start_year null.
        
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