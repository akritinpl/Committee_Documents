from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from .models import CustomUser, EmailVerification, AdminInvitationToken


class CustomUserAdmin(UserAdmin):
    model = CustomUser
    list_display = ("email","first_name", "last_name", "is_staff", "is_active","password")
    list_filter = ("email","first_name", "last_name", "is_staff", "is_active",)
    fieldsets = (
        (None, {"fields": ("email", "password", "first_name", "last_name")}),
        ("Permissions", {"fields": ("is_staff", "is_active", "groups", "user_permissions")}),
    )
    add_fieldsets = (
        (None, {
            "classes": ("wide",),
            "fields": (
                "email","first_name", "last_name", "password1", "password2", "is_staff",
                "is_active", "groups", "user_permissions"
            )}
        ),
    )
    search_fields = ("email",)
    ordering = ("email",)


class AdminInvitationTokenAdmin(admin.ModelAdmin):
    change_list_template = "admin/usermanagement/admininvitationtoken/change_list.html"


admin.site.register(CustomUser, CustomUserAdmin)
admin.site.register(EmailVerification)
admin.site.register(AdminInvitationToken, AdminInvitationTokenAdmin)