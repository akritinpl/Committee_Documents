import csv
import difflib
import os
import re
from django.conf import settings

SUBJECT_MAPPING = {}
NORMALIZED_MAPPING = {}
VALID_ABBREVS = set()

IGNORE_WORDS = {"studies", "science", "sciences", "and", "&", "department", "program", "major", "minor"}

def normalize_name(name: str) -> str:
    """Removes punctuation and noise words like 'studies' to get the core subject."""
    clean = name.lower().replace("&", " ")
    clean = re.sub(r'[^a-z0-9\s]', '', clean)
    words = [w for w in clean.split() if w not in IGNORE_WORDS]
    return " ".join(words)

def load_mappings():
    """Loads the department abbreviations from the CSV file."""
    csv_path = os.path.join(settings.BASE_DIR, 'documents', 'data', 'gbc-dept-abbrev.csv')
    
    try:
        with open(csv_path, mode='r', encoding='utf-8') as f:
            reader = csv.reader(f)
            next(reader)
            for row in reader:
                if len(row) >= 2:
                    abbrev = row[0].strip().upper()       
                    full_name = row[1].strip().lower()    
                    
                    SUBJECT_MAPPING[full_name] = abbrev
                    VALID_ABBREVS.add(abbrev)
                    
                    norm_name = normalize_name(full_name)
                    if norm_name:
                        NORMALIZED_MAPPING[norm_name] = abbrev
                        
    except Exception as e:
        print(f"Warning: Could not load department abbreviations: {e}")

load_mappings()

def match_subject(subject_query: str) -> str:
    if not subject_query:
        return None
        
    sq_lower = subject_query.lower().strip()
    sq_upper = subject_query.upper().strip()

    if sq_upper in VALID_ABBREVS:
        return sq_upper

    if sq_lower in SUBJECT_MAPPING:
        return SUBJECT_MAPPING[sq_lower]
        
    sq_norm = normalize_name(sq_lower)
    if sq_norm:
        if sq_norm in NORMALIZED_MAPPING:
            return NORMALIZED_MAPPING[sq_norm]
            
        if len(sq_norm) >= 3: 
            for norm_name, abbrev in NORMALIZED_MAPPING.items():
                if sq_norm in norm_name or norm_name in sq_norm:
                    return abbrev
                
        matches = difflib.get_close_matches(sq_norm, NORMALIZED_MAPPING.keys(), n=1, cutoff=0.65)
        if matches:
            return NORMALIZED_MAPPING[matches[0]]
            
    return None