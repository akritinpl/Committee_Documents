from django.db.models import Q
from django.contrib.postgres.search import SearchQuery
from documents.models import Document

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
        qs = qs.filter(
            Q(chunks__text__search=SearchQuery(query, search_type="websearch")) |
            Q(present_members__icontains=query) |
            Q(filename__icontains=query)
        )

    # Filters
    if subject:
        qs.filter(Q(chunks__courses__subject__iexact=subject))
        #qs = qs.filter(Q(chunks__mentioned_courses__subject__iexact=subject))

    if course_number:
        qs = qs.filter(Q(chunks__mentioned_courses__number=course_number) |
                       Q(chunks__mentioned_courses__alt_num__contains=[course_number]))

    if present_members:
        for member in present_members:
            qs = qs.filter(present_members__icontains=member)

    if date_from:
        qs = qs.filter(meeting_date__gte=date_from)
    if date_to:
        qs = qs.filter(meeting_date__lte=date_to)

    return qs.distinct().order_by("-meeting_date")


