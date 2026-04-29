from django.db import models
from usermanagement.models import CustomUser
from django.utils import timezone
import uuid

class Session(models.Model):
    session_id = models.UUIDField(default=uuid.uuid4,primary_key=True,unique=True,editable=False)
    user_id = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='sessions', null=False)
    session_title = models.CharField(max_length=100, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    last_updated = models.DateTimeField(default=timezone.now) # Update only after new messages

class Message(models.Model):

    class Role(models.TextChoices):
        USER = 'user', 'User'
        ASSISTANT = 'assistant', 'Assistant'

    message_id = models.UUIDField(default=uuid.uuid4,primary_key=True,unique=True,editable=False)
    session_id = models.ForeignKey(Session, on_delete=models.CASCADE, related_name='messages', null=False)
    role = models.CharField(max_length=10, choices=Role.choices)
    content = models.TextField()
    sources = models.JSONField(default=list, blank=True)
    timestamp = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.role} @ {self.timestamp}"


class QueryCostRecord(models.Model):
    record_id = models.UUIDField(default=uuid.uuid4, primary_key=True, unique=True, editable=False)
    test_run_id = models.UUIDField(null=True, blank=True)
    user_id = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='query_cost_records', null=False)
    session_id = models.ForeignKey(Session, on_delete=models.CASCADE, related_name='cost_records', null=False)
    query_text = models.TextField()
    query_size = models.CharField(max_length=10, default='small')
    model_name = models.CharField(max_length=200, blank=True)
    requested_model = models.CharField(max_length=200, blank=True)
    prompt_tokens = models.IntegerField(default=0)
    completion_tokens = models.IntegerField(default=0)
    total_tokens = models.IntegerField(default=0)
    prompt_price_per_token = models.FloatField(null=True, blank=True)
    completion_price_per_token = models.FloatField(null=True, blank=True)
    prompt_cost_usd = models.FloatField(default=0.0)
    completion_cost_usd = models.FloatField(default=0.0)
    total_cost_usd = models.FloatField(default=0.0)
    has_complete_pricing = models.BooleanField(default=False)
    timestamp = models.DateTimeField(auto_now_add=True)
    duration_ms = models.IntegerField(null=True, blank=True, help_text="Response time in milliseconds")

    def __str__(self):
        return f"{self.model_name or 'unknown-model'} cost={self.total_cost_usd:.6f}"
