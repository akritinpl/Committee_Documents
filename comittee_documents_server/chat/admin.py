from django.contrib import admin
from .models import Session, Message, QueryCostRecord

admin.site.register(Session)
admin.site.register(Message)


@admin.register(QueryCostRecord)
class QueryCostRecordAdmin(admin.ModelAdmin):
    list_display = (
        "timestamp",
        "user_id",
        "requested_model",
        "model_name",
        "query_size",
        "total_tokens",
        "total_cost_usd",
        "has_complete_pricing",
    )
    list_filter = (
        "requested_model",
        "model_name",
        "query_size",
        "has_complete_pricing",
        "timestamp",
    )
    search_fields = ("query_text", "model_name", "requested_model", "session_id__session_title", "user_id__email")
    readonly_fields = ("record_id", "timestamp")
