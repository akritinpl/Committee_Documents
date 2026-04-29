from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework import status
from django.utils import timezone
from django.http import HttpResponse
from django.db.models import Sum, Avg, Min, Max, Count, Q
import csv
import uuid
import concurrent.futures
from .services.rag_service import RAGService
from .services.cost_service import OpenRouterCostService
from .models import Session, Message, QueryCostRecord

SESSION_LIMIT = 10
HISTORY_LIMIT = 10  # Max number of prior messages passed to the LLM
TITLE_MAX_LENGTH = 40


def _enforce_session_limit(user):
    user_sessions = Session.objects.filter(user_id=user)
    if user_sessions.count() > SESSION_LIMIT:
        oldest = user_sessions.order_by('-last_updated')[SESSION_LIMIT:]
        Session.objects.filter(session_id__in=[s.session_id for s in oldest]).delete()


def _can_access_cost_dashboard(user) -> bool:
    return bool(getattr(user, "is_staff", False) or getattr(user, "is_superuser", False))


def _query_size_for_text(text: str) -> str:
    if not text:
        return "small"
    return "large" if len(text) >= 1200 else "small"


def _persist_cost_record(user, session, user_query: str, result: dict):
    usage = result.get("usage", {}) or {}
    prompt_tokens = usage.get("prompt_tokens", 0) or 0
    completion_tokens = usage.get("completion_tokens", 0) or 0
    model_name = result.get("model_name", "") or ""
    if not model_name.strip() or model_name.strip().lower() == "unknown":
        return
    duration_ms = result.get("duration_ms", 0)
    breakdown = OpenRouterCostService.calculate_costs(model_name, prompt_tokens, completion_tokens)

    QueryCostRecord.objects.create(
        user_id=user,
        session_id=session,
        duration_ms=duration_ms,
        query_text=user_query,
        query_size=_query_size_for_text(user_query),
        model_name=breakdown.model_name,
        prompt_tokens=breakdown.prompt_tokens,
        completion_tokens=breakdown.completion_tokens,
        total_tokens=breakdown.total_tokens,
        prompt_price_per_token=breakdown.prompt_price_per_token,
        completion_price_per_token=breakdown.completion_price_per_token,
        prompt_cost_usd=breakdown.prompt_cost_usd,
        completion_cost_usd=breakdown.completion_cost_usd,
        total_cost_usd=breakdown.total_cost_usd,
        has_complete_pricing=breakdown.has_complete_pricing,
    )


def _persist_cost_record_for_run(user, session, user_query: str, result: dict, test_run_id, requested_model: str):
    usage = result.get("usage", {}) or {}
    prompt_tokens = usage.get("prompt_tokens", 0) or 0
    completion_tokens = usage.get("completion_tokens", 0) or 0
    model_name = result.get("model_name", "") or ""
    if not model_name.strip() or model_name.strip().lower() == "unknown":
        return
    duration_ms = result.get("duration_ms", 0)
    breakdown = OpenRouterCostService.calculate_costs(model_name, prompt_tokens, completion_tokens)

    QueryCostRecord.objects.create(
        test_run_id=test_run_id,
        requested_model=requested_model or "",
        user_id=user,
        session_id=session,
        duration_ms=duration_ms,
        query_text=user_query,
        query_size=_query_size_for_text(user_query),
        model_name=breakdown.model_name,
        prompt_tokens=breakdown.prompt_tokens,
        completion_tokens=breakdown.completion_tokens,
        total_tokens=breakdown.total_tokens,
        prompt_price_per_token=breakdown.prompt_price_per_token,
        completion_price_per_token=breakdown.completion_price_per_token,
        prompt_cost_usd=breakdown.prompt_cost_usd,
        completion_cost_usd=breakdown.completion_cost_usd,
        total_cost_usd=breakdown.total_cost_usd,
        has_complete_pricing=breakdown.has_complete_pricing,
    )


def _serialize_cost_row(record):
    preview = (record.query_text or "").replace("\n", " ").strip()
    if len(preview) > 140:
        preview = f"{preview[:140]}..."
    return {
        "record_id": str(record.record_id),
        "test_run_id": str(record.test_run_id) if record.test_run_id else "",
        "timestamp": record.timestamp.isoformat(),
        "query_preview": preview,
        "query_size": record.query_size,
        "model_name": record.model_name,
        "requested_model": record.requested_model,
        "prompt_tokens": record.prompt_tokens,
        "completion_tokens": record.completion_tokens,
        "total_tokens": record.total_tokens,
        "prompt_cost_usd": record.prompt_cost_usd,
        "completion_cost_usd": record.completion_cost_usd,
        "total_cost_usd": record.total_cost_usd,
        "has_complete_pricing": record.has_complete_pricing,
        "duration_ms": record.duration_ms,
    }


def _build_test_queries():
    small_queries = [
        "What was discussed about MATH 111?",
        "When was the latest meeting?",
        "Did APPC discuss ECON 103?",
    ]
    large_queries = [
        (
            "Summarize the full year 2014 in detail. Include major curriculum decisions, courses discussed, "
            "voting outcomes, recurring concerns, and key people involved. Provide a structured narrative with "
            "timeline-style sections and source-backed points."
        ),
        (
            "Summarize the full year 2017 in detail. Cover major proposals, approvals/rejections, policy direction, "
            "and notable shifts from the start to end of the year. Include concise thematic sections and cite evidence."
        ),
        (
            "Summarize consecutive years 2014 and 2015 together. Compare continuity vs change across those years, "
            "including repeated agenda topics, course-level actions, and committee priorities."
        ),
        (
            "Summarize consecutive years 2016 and 2017 together with a comparative focus. Highlight what intensified, "
            "what declined, and what stayed stable in policy and curriculum discussions."
        ),
        (
            "Create a comprehensive cross-year summary for 2013-2015. Identify top themes, influential decisions, "
            "member participation patterns, and high-impact course outcomes."
        ),
        (
            "Create a comprehensive cross-year summary for 2016-2018. Focus on long-form synthesis of trends, "
            "decision quality, and strategic direction of the committee over time."
        ),
        (
            "Produce an executive-level summary across all available years in the dataset. Group findings by academic "
            "policy, course governance, and implementation outcomes, and include a final section on long-term trends."
        ),
    ]
    return small_queries + large_queries


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def list_sessions_view(request):
    sessions = Session.objects.filter(user_id=request.user, session_title__gt='').order_by('-last_updated')
    data = [
        {
            "session_id": str(s.session_id),
            "title": s.session_title or "New Chat",
            "last_updated": s.last_updated.isoformat(),
        }
        for s in sessions
    ]
    return Response(data, status=status.HTTP_200_OK)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def session_messages_view(request, session_id):
    try:
        session = Session.objects.get(session_id=session_id, user_id=request.user)
    except Session.DoesNotExist:
        return Response({"error": "Session not found."}, status=404)

    messages = Message.objects.filter(session_id=session).order_by('timestamp', 'message_id')
    data = [
        {
            "role": "user" if msg.role == Message.Role.USER else "ai",
            "content": msg.content,
            "sources": msg.sources if msg.role == Message.Role.ASSISTANT else [],
        }
        for msg in messages
    ]
    return Response(data, status=status.HTTP_200_OK)


@api_view(['DELETE'])
@permission_classes([IsAuthenticated])
def delete_session_view(request, session_id):
    try:
        session = Session.objects.get(session_id=session_id, user_id=request.user)
    except Session.DoesNotExist:
        return Response({"error": "Session not found."}, status=404)
    session.delete()
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(['PATCH'])
@permission_classes([IsAuthenticated])
def rename_session_view(request, session_id):
    try:
        session = Session.objects.get(session_id=session_id, user_id=request.user)
    except Session.DoesNotExist:
        return Response({"error": "Session not found."}, status=404)

    title = request.data.get('title', '').strip()
    if not title:
        return Response({"error": "Title cannot be empty."}, status=400)

    session.session_title = title[:TITLE_MAX_LENGTH]
    session.save(update_fields=['session_title'])
    return Response({"session_id": str(session.session_id), "title": session.session_title})


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def chat_query_view(request):
    user_query = request.data.get('query')
    session_id = request.data.get('session_id')

    if not user_query:
        return Response({"error": "No query provided."}, status=400)

    # Resolve or create session
    if session_id:
        try:
            session = Session.objects.get(session_id=session_id, user_id=request.user)
        except Session.DoesNotExist:
            return Response({"error": "Session not found."}, status=404)
    else:
        session = Session.objects.create(user_id=request.user)
        _enforce_session_limit(request.user)

    # Load conversation history for this session (most recent HISTORY_LIMIT messages)
    prior_messages = list(Message.objects.filter(session_id=session).order_by('-timestamp')[:HISTORY_LIMIT])
    prior_messages.reverse()
    chat_history = [{"role": msg.role, "content": msg.content} for msg in prior_messages]

    # Auto-title: set on the first message of this session
    is_first_message = len(chat_history) == 0

    try:
        rag = RAGService()
        result = rag.generate_answer(user_query, chat_history=chat_history)

        # Persist user message and model response
        Message.objects.create(
            session_id=session,
            role=Message.Role.USER,
            content=user_query,
            sources=[],
        )
        Message.objects.create(
            session_id=session,
            role=Message.Role.ASSISTANT,
            content=result["answer"],
            sources=result.get("sources", []),
        )
        session.last_updated = timezone.now()
        if is_first_message and not session.session_title:
            session.session_title = rag.generate_title(user_query)[:TITLE_MAX_LENGTH]
        session.save(update_fields=['last_updated', 'session_title'])
        _persist_cost_record(request.user, session, user_query, result)

        result["session_id"] = str(session.session_id)
        result["session_title"] = session.session_title

        return Response(result, status=status.HTTP_200_OK)

    except Exception as e:
        print(f"RAG Error: {e}")
        return Response({"error": str(e)}, status=500)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def cost_overview_view(request):
    if not _can_access_cost_dashboard(request.user):
        return Response({"error": "Only admin/superadmin can access cost dashboard data."}, status=403)

    model_filter = request.query_params.get('model')
    size_filter = request.query_params.get('size')
    run_filter = request.query_params.get('run_id')
    queryset = QueryCostRecord.objects.filter(user_id=request.user).exclude(
        Q(model_name__isnull=True) | Q(model_name__exact='') | Q(model_name__iexact='unknown')
    ).order_by('-timestamp')
    if model_filter:
        queryset = queryset.filter(model_name=model_filter)
    if size_filter:
        queryset = queryset.filter(query_size=size_filter)
    if run_filter:
        queryset = queryset.filter(test_run_id=run_filter)

    totals = queryset.aggregate(
        total_spend=Sum('total_cost_usd'),
        avg_spend=Avg('total_cost_usd'),
        min_spend=Min('total_cost_usd'),
        max_spend=Max('total_cost_usd'),
        total_queries=Count('record_id'),
        total_prompt_tokens=Sum('prompt_tokens'),
        total_completion_tokens=Sum('completion_tokens'),
        total_tokens=Sum('total_tokens'),
        avg_duration_ms=Avg('duration_ms'),
    )
    by_model_raw = queryset.values('model_name').annotate(
        queries=Count('record_id'),
        prompt_tokens=Sum('prompt_tokens'),
        completion_tokens=Sum('completion_tokens'),
        total_tokens=Sum('total_tokens'),
        spend_usd=Sum('total_cost_usd'),
        avg_duration_ms=Avg('duration_ms'),
    ).order_by('-spend_usd')

    rows = [_serialize_cost_row(record) for record in queryset[:500]]
    by_model = [
        {
            "model_name": item["model_name"] or "unknown",
            "queries": item["queries"],
            "prompt_tokens": item["prompt_tokens"] or 0,
            "completion_tokens": item["completion_tokens"] or 0,
            "total_tokens": item["total_tokens"] or 0,
            "spend_usd": item["spend_usd"] or 0.0,
            "avg_cost_per_query_usd": ((item["spend_usd"] or 0.0) / item["queries"]) if item["queries"] else 0.0,
            "avg_duration_ms": item["avg_duration_ms"] or 0,
        }
        for item in by_model_raw
    ]
    by_run_raw = queryset.exclude(test_run_id__isnull=True).values('test_run_id', 'requested_model').annotate(
        queries=Count('record_id'),
        total_tokens=Sum('total_tokens'),
        spend_usd=Sum('total_cost_usd'),
        last_timestamp=Max('timestamp'),
    ).order_by('-last_timestamp')
    by_run = [
        {
            "test_run_id": str(item["test_run_id"]),
            "requested_model": item["requested_model"] or "default",
            "queries": item["queries"],
            "total_tokens": item["total_tokens"] or 0,
            "spend_usd": item["spend_usd"] or 0.0,
            "last_timestamp": item["last_timestamp"].isoformat() if item["last_timestamp"] else "",
        }
        for item in by_run_raw
    ]
    return Response({
        "totals": {
            "total_spend_usd": totals["total_spend"] or 0.0,
            "avg_spend_usd": totals["avg_spend"] or 0.0,
            "min_spend_usd": totals["min_spend"] or 0.0,
            "max_spend_usd": totals["max_spend"] or 0.0,
            "total_queries": totals["total_queries"] or 0,
            "total_prompt_tokens": totals["total_prompt_tokens"] or 0,
            "total_completion_tokens": totals["total_completion_tokens"] or 0,
            "total_tokens": totals["total_tokens"] or 0,
            "avg_duration_ms": totals["avg_duration_ms"] or 0,
        },
        "by_model": by_model,
        "by_run": by_run,
        "rows": rows,
    }, status=status.HTTP_200_OK)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def cost_export_csv_view(request):
    if not _can_access_cost_dashboard(request.user):
        return Response({"error": "Only admin/superadmin can export cost data."}, status=403)

    queryset = QueryCostRecord.objects.filter(user_id=request.user).exclude(
        Q(model_name__isnull=True) | Q(model_name__exact='') | Q(model_name__iexact='unknown')
    ).order_by('-timestamp')
    response = HttpResponse(content_type='text/csv')
    response['Content-Disposition'] = 'attachment; filename="ai_query_costs.csv"'
    writer = csv.writer(response)
    writer.writerow([
        "record_id",
        "test_run_id",
        "timestamp",
        "query_size",
        "requested_model",
        "model_name",
        "prompt_tokens",
        "completion_tokens",
        "total_tokens",
        "prompt_cost_usd",
        "completion_cost_usd",
        "total_cost_usd",
        "query_text",
    ])
    for row in queryset:
        writer.writerow([
            str(row.record_id),
            str(row.test_run_id) if row.test_run_id else "",
            row.timestamp.isoformat(),
            row.query_size,
            row.requested_model,
            row.model_name,
            row.prompt_tokens,
            row.completion_tokens,
            row.total_tokens,
            row.prompt_cost_usd,
            row.completion_cost_usd,
            row.total_cost_usd,
            row.query_text,
        ])
    return response


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def run_cost_test_queries_view(request):
    if not _can_access_cost_dashboard(request.user):
        return Response({"error": "Only admin/superadmin can run cost tests."}, status=403)

    rag = RAGService()
    custom_queries = request.data.get("queries")
    if custom_queries is None:
        test_queries = _build_test_queries()
    else:
        if not isinstance(custom_queries, list):
            return Response({"error": "queries must be a list of strings."}, status=400)
        cleaned = [str(q).strip() for q in custom_queries if str(q).strip()]
        if not cleaned:
            return Response({"error": "Provide at least one non-empty query."}, status=400)
        if len(cleaned) > 10:
            return Response({"error": "A maximum of 10 queries is allowed per test run."}, status=400)
        test_queries = cleaned
    requested_model = (request.data.get("model") or "").strip()
    selected_model = requested_model or None
    test_run_id = uuid.uuid4()
    # Create an internal hidden session so cost records have a valid FK but
    # these test runs do not appear in user chat history recents.
    session = Session.objects.create(
        user_id=request.user,
        session_title="",
    )

    completed = 0
    errors = []
    def process_test_query(query_text):
        try:
            local_rag = RAGService() # Thread-safe instance
            res = local_rag.generate_answer(query_text, chat_history=[], answer_model=selected_model)
            return query_text, res, None
        except Exception as exc:
            return query_text, None, str(exc)

    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as executor:
        future_to_query = {executor.submit(process_test_query, q): q for q in test_queries}
        
        for future in concurrent.futures.as_completed(future_to_query):
            query_text, result, err = future.result()
            if err:
                errors.append(err)
            else:
                _persist_cost_record_for_run(request.user, session, query_text, result, test_run_id, requested_model)
                completed += 1

    session.last_updated = timezone.now()
    session.save(update_fields=['last_updated'])
    run_totals = QueryCostRecord.objects.filter(user_id=request.user, test_run_id=test_run_id).aggregate(
        total_spend=Sum('total_cost_usd'),
        total_tokens=Sum('total_tokens'),
    )
    return Response(
        {
            "session_id": str(session.session_id),
            "test_run_id": test_run_id,
            "requested_model": requested_model,
            "requested_query_count": len(test_queries),
            "completed_queries": completed,
            "failed_queries": len(test_queries) - completed,
            "run_total_spend_usd": run_totals["total_spend"] or 0.0,
            "run_total_tokens": run_totals["total_tokens"] or 0,
            "error_samples": errors[:5],
        },
        status=status.HTTP_200_OK
    )
