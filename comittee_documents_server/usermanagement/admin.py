from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from .models import CustomUser,EmailVerification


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


admin.site.register(CustomUser, CustomUserAdmin)
admin.site.register(EmailVerification)