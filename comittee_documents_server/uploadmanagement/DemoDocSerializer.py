from rest_framework import serializers
from .models import DemoDoc

class DemoDocSerializer(serializers.ModelSerializer):
    meeting_date = serializers.DateField(format="%B %d, %Y")  # "February 9, 2005"

    class Meta:
        model = DemoDoc
        fields = "__all__"