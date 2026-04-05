from django.urls import path
from .views import chat_query_view, new_session_view, list_sessions_view, rename_session_view, session_messages_view, delete_session_view

urlpatterns = [
    path('query/', chat_query_view, name='chat_query'),
    path('session/new/', new_session_view, name='new_session'),
    path('sessions/', list_sessions_view, name='list_sessions'),
    path('session/<uuid:session_id>/', rename_session_view, name='rename_session'),
    path('session/<uuid:session_id>/messages/', session_messages_view, name='session_messages'),
    path('session/<uuid:session_id>/delete/', delete_session_view, name='delete_session'),
]