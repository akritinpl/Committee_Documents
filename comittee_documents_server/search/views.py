from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from uploadmanagement.DocumentSerializer import DocumentSerializer
from documents.models import Document
from .basicSearch import search_documents


@api_view(["GET"])
def list_documents(request):
    all_docs = Document.objects.exclude(file_url="").order_by("-uploaded_at")

    # Deduplicate by filename: keep the most recent doc with a valid file_url
    seen = {}
    for doc in all_docs:
        if doc.filename not in seen:
            seen[doc.filename] = doc

    deduped = sorted(seen.values(), key=lambda d: d.uploaded_at, reverse=True)
    serializer = DocumentSerializer(deduped, many=True)
    return Response({"documents": serializer.data}, status=status.HTTP_200_OK)


@api_view(["GET"])
def search(request):
    p = request.query_params

    query         = p.get("q", "").strip() or None
    subject       = p.get("subject", "").strip() or None
    date_from     = p.get("date_from", "").strip() or None
    date_to       = p.get("date_to", "").strip() or None

    course_number = None
    if p.get("number", "").strip():
        try:
            course_number = int(p["number"])
        except ValueError:
            pass

    members_raw   = p.get("members", "").strip()
    present_members = [m.strip() for m in members_raw.split(",")] if members_raw else None

    qs = search_documents(
        query=query,
        subject=subject,
        course_number=course_number,
        present_members=present_members,
        date_from=date_from,
        date_to=date_to,
    )

    serializer = DocumentSerializer(qs, many=True)
    return Response({"results": serializer.data}, status=status.HTTP_200_OK)

