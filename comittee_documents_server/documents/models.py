import uuid
from django.db import models
from django.contrib.postgres.fields import ArrayField
from django.conf import settings
from pgvector.django import VectorField

class Role(models.Model):
    role_id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=100, unique=True)

    def __str__(self):
        return self.name

class Member(models.Model):
    member_id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    firstName = models.CharField(max_length=100)
    lastName = models.CharField(max_length=100)

    def __str__(self):
        return f"{self.firstName} {self.lastName}"
    


class Course(models.Model):
    course_id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    subject = models.CharField(max_length=10) # e.g., 'HIST'
    number = models.IntegerField()            # e.g., 105
    title = models.CharField(max_length=255)
    
    alt_num = ArrayField(
        models.IntegerField(), 
        null=True, 
        blank=True, 
        help_text="Array containing former numbers by which the course was referred to in the past"
    )

    class Meta:
        unique_together = ('subject', 'number') 

    def __str__(self):
        return f"{self.subject} {self.number}"

class Document(models.Model):
    STATUS_CHOICES = [
        ('PENDING', 'Pending'),
        ('PROCESSING', 'Processing'),
        ('COMPLETED', 'Completed'),
        ('FAILED', 'Failed'),
    ]

    document_id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    filename = models.CharField(max_length=255)
    file = models.FileField(upload_to='uploaded_pdfs/', null=True, blank=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='PENDING')
    meeting_date = models.DateField(null=True, blank=True)
    uploaded_at = models.DateTimeField(auto_now_add=True)
    present_members = models.ManyToManyField(Member, related_name='documents_attended', blank=True)
    uploaded_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name='uploaded_documents')

    def __str__(self):
        return self.filename

class Chunk(models.Model):
    chunk_id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    document = models.ForeignKey(Document, on_delete=models.CASCADE, related_name="chunks")
    chunk_index = models.IntegerField()
    text = models.TextField()
    embedding = VectorField(dimensions=1536, null=True, blank=True) 
    mentioned_courses = models.ManyToManyField(Course, related_name="mentioned_in_chunks", blank=True)

    def __str__(self):
        return f"Chunk {self.chunk_id} from {self.document.filename}"