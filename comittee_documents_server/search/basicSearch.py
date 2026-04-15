from django.db.models import Q, Case, When, IntegerField, Value
from django.contrib.postgres.search import SearchQuery
from documents.models import Document

def search_documents(
    query: str = None,
    title: str = None,
    present_members: list = None,
    subject: str = None,
    course_number: int = None,
    date_from=None,
    date_to=None,
):
    qs = Document.objects.all()

    if query:
        qs = qs.filter(
            Q(filename__icontains=query)
            | Q(present_members__icontains=query)
            | Q(chunks__text__search=SearchQuery(query, search_type="websearch"))
            | Q(chunks__text__icontains=query)
        ).annotate(
            relevance=Case(
                # Highest priority: query matches the title/filename directly
                When(filename__icontains=query, then=Value(2)),
                # Lower priority: query found inside document chunks
                default=Value(1),
                output_field=IntegerField(),
            )
        )
        return qs.distinct().order_by("-relevance", "-meeting_date")

    # Filters (no query)
    if subject:
        qs = qs.filter(chunks__mentioned_courses__subject__iexact=subject)
    if course_number:
        qs = qs.filter(
            Q(chunks__mentioned_courses__number=course_number)
            | Q(chunks__mentioned_courses__alt_num__contains=[course_number])
        )
    if present_members:
        for member in present_members:
            qs = qs.filter(present_members__icontains=member)
    if date_from:
        qs = qs.filter(meeting_date__gte=date_from)
    if date_to:
        qs = qs.filter(meeting_date__lte=date_to)

    return qs.distinct().order_by("-meeting_date")