from rest_framework import serializers
from documents.models import Document

class DocumentSerializer(serializers.ModelSerializer):
    meeting_date = serializers.DateField(format="%B %d, %Y")  # "February 9, 2005"

    class Meta:
        model = Document
        fields = "__all__"