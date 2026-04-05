from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework import status
from django.utils import timezone
from .services.rag_service import RAGService
from .models import Session, Message

SESSION_LIMIT = 10
HISTORY_LIMIT = 10  # Max number of prior messages passed to the LLM
TITLE_MAX_LENGTH = 60


def _enforce_session_limit(user):
    user_sessions = Session.objects.filter(user_id=user).order_by('-last_updated')
    if user_sessions.count() > SESSION_LIMIT:
        oldest = user_sessions[SESSION_LIMIT:]
        Session.objects.filter(session_id__in=[s.session_id for s in oldest]).delete()


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def new_session_view(request):
    session = Session.objects.create(user_id=request.user)
    _enforce_session_limit(request.user)
    return Response({"session_id": str(session.session_id)}, status=status.HTTP_201_CREATED)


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

    messages = Message.objects.filter(session_id=session).order_by('timestamp')
    data = [
        {"role": "user" if msg.role == Message.Role.USER else "ai", "content": msg.content}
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

    session.session_title = title[:100]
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
    prior_messages = Message.objects.filter(session_id=session).order_by('-timestamp')[:HISTORY_LIMIT]
    chat_history = [
        {
            "role": msg.role,
            "content": msg.content
        }
        for msg in reversed(prior_messages)
    ]

    # Auto-title: set on the first message of this session
    is_first_message = len(chat_history) == 0

    try:
        rag = RAGService()
        result = rag.generate_answer(user_query, chat_history=chat_history)

        # Persist user message and model response
        Message.objects.create(session_id=session, role=Message.Role.USER, content=user_query)
        Message.objects.create(session_id=session, role=Message.Role.ASSISTANT, content=result["answer"])
        session.last_updated = timezone.now()
        if is_first_message and not session.session_title:
            session.session_title = rag.generate_title(user_query)
        session.save(update_fields=['last_updated', 'session_title'])

        result["session_id"] = str(session.session_id)
        result["session_title"] = session.session_title
        return Response(result, status=status.HTTP_200_OK)

    except Exception as e:
        print(f"RAG Error: {e}")
        return Response({"error": str(e)}, status=500)
