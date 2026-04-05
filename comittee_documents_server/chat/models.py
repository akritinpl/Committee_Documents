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

    class Meta:
        ordering = ['-last_updated']

class Message(models.Model):

    class Role(models.TextChoices):
        USER = 'user', 'User'
        ASSISTANT = 'assistant', 'Assistant'

    message_id = models.UUIDField(default=uuid.uuid4,primary_key=True,unique=True,editable=False)
    session_id = models.ForeignKey(Session, on_delete=models.CASCADE, related_name='messages', null=False)
    role = models.CharField(max_length=10, choices=Role.choices)
    content = models.TextField()
    timestamp = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.role} @ {self.timestamp}"

    class Meta:
        ordering = ['timestamp']

