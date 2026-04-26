import operator
import re
from functools import reduce

from django.db.models import Q, Case, When, IntegerField, Value
from django.contrib.postgres.search import SearchQuery
from documents.models import Document


def _years_in_query(q: str) -> list[int]:
    """4-digit years in the query (e.g. 2012) for meeting_date ranking."""
    return [int(y) for y in re.findall(r"\b((?:19|20)\d{2})\b", q)]


def _filename_all_tokens_match_q(q: str) -> Q | None:
    """
    Every alphanumeric token appears in filename (metadata display name) (AND).
    Helps when the name has 'APPC … 2012' but not the exact substring 'APPC 2012'.
    """
    tokens = re.findall(r"[A-Za-z0-9]+", q)
    if len(tokens) < 2:
        return None
    return reduce(
        operator.and_,
        [Q(filename__icontains=t) for t in tokens],
    )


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
        # Filename holds committee metadata title from upload — strongest keyword signal
        title_match = Q(filename__icontains=query)
        title_prefix = Q(filename__istartswith=query)
        title_tokens_match = _filename_all_tokens_match_q(query)
        chunk_match = Q(chunks__text__search=SearchQuery(query, search_type="websearch")) | Q(
            chunks__text__icontains=query
        )
        members_match = Q(present_members__icontains=query)

        filter_q = title_match | members_match | chunk_match
        if title_tokens_match:
            filter_q |= title_tokens_match

        years = _years_in_query(query)

        whens = [
            When(title_prefix, then=Value(5)),
            When(title_match, then=Value(4)),
        ]
        if title_tokens_match:
            whens.append(When(title_tokens_match, then=Value(3)))
        whens.extend(
            [
                When(members_match, then=Value(2)),
            ]
        )
        relevance = Case(
            *whens,
            default=Value(1),
            output_field=IntegerField(),
        )

        annotations: dict = {"relevance": relevance}
        order_by = ["-relevance"]
        if years:
            annotations["year_match"] = Case(
                When(meeting_date__year__in=years, then=Value(1)),
                default=Value(0),
                output_field=IntegerField(),
            )
            order_by.append("-year_match")
        order_by.append("-meeting_date")

        qs = qs.filter(filter_q).annotate(**annotations).distinct().order_by(*order_by)
        return qs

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
