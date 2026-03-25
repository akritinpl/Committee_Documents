from django.db import models
from django.utils import timezone
from usermanagement.models import CustomUser
import uuid

class DemoDoc(models.Model):
    doc_id = models.UUIDField(default=uuid.uuid4,primary_key=True,unique=True,editable=False)
    doc_url = models.URLField()
    doc_name = models.CharField(max_length=200)
    meeting_date = models.DateField()
    upload_by = models.ForeignKey(CustomUser,on_delete=models.CASCADE,related_name='DemoDocs',null=False)
    created_at = models.DateTimeField(default=timezone.now)


