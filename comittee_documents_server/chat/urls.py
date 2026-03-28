from django.urls import path
from .views import chat_query_view

urlpatterns = [
    path('query/', chat_query_view, name='chat_query'),
]