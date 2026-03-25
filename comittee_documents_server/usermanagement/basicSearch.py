from django.db.models import Q
from .models import Document

def search_documents(
    query: str = None, 
    title: str = None,
    present_members: list = None,        
    subject: str = None,  
    course_number: int = None,       
    date_from = None,              
    date_to = None,                
    ):

    qs = Document.objects.all()

    # Search bar to type keywords
    # Matches with words in chunks
    if query:
        qs = qs.filter(chunks__text__icontains=query)

    if title:
        qs = qs.filter(filename__icontains=title)

    # Filters 

    if subject:
        qs = qs.filter(chunks__courses__subject__iexact=subject)

    if course_number:
        qs = qs.filter(Q(chunks__courses__number=course_number) |
                       Q(chunks__courses__alt_num__contains=[course_number]))

    if present_members:
        for member in present_members:
            qs = qs.filter(
                Q(present_members__firstName__icontains=member) |
                Q(present_members__lastName__icontains=member)
            )

    if date_from:
        qs = qs.filter(meeting_date__date__gte=date_from)
    if date_to:
        qs = qs.filter(meeting_date__date__lte=date_to)

    return qs.distinct().order_by("-meeting_date")