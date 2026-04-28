from django.urls import path
from .views import (
    chat_query_view,
    list_sessions_view,
    rename_session_view,
    session_messages_view,
    delete_session_view,
    cost_overview_view,
    cost_export_csv_view,
    run_cost_test_queries_view,
)

urlpatterns = [
    path('query/', chat_query_view, name='chat_query'),
    path('sessions/', list_sessions_view, name='list_sessions'),
    path('session/<uuid:session_id>/', rename_session_view, name='rename_session'),
    path('session/<uuid:session_id>/messages/', session_messages_view, name='session_messages'),
    path('session/<uuid:session_id>/delete/', delete_session_view, name='delete_session'),
    path('costs/overview/', cost_overview_view, name='cost_overview'),
    path('costs/export/csv/', cost_export_csv_view, name='cost_export_csv'),
    path('costs/run-tests/', run_cost_test_queries_view, name='cost_run_tests'),
]