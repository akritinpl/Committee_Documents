import uuid
from datetime import timedelta
from django.contrib.auth.models import AbstractBaseUser, PermissionsMixin
from django.db import models
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from .managers import CustomUserManager


class CustomUser(AbstractBaseUser, PermissionsMixin):
    user_id = models.UUIDField(default=uuid.uuid4, editable=False)
    email = models.EmailField(_("email address"),primary_key=True, unique=True)
    first_name = models.CharField(max_length=150,null=False, blank=False)
    last_name = models.CharField(max_length=150,null=False, blank=False)
    is_staff = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    date_joined = models.DateTimeField(default=timezone.now)

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = []

    objects = CustomUserManager()

    def __str__(self):
        return self.email


class EmailVerification(models.Model):
    """Temporary table to store pending email verifications with OTP."""
    email = models.EmailField(unique=True)
    otp_code = models.CharField(max_length=6)
    verified = models.BooleanField(default=False)
    attempts = models.IntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()

    class Meta:
        db_table = 'email_verifications'

    def __str__(self):
        return f"{self.email} - {'verified' if self.verified else 'pending'}"

    def is_expired(self):
        return timezone.now() > self.expires_at

    def is_valid_otp(self, otp):
        """Check if OTP is correct and not expired, and attempts haven't exceeded."""
        if self.is_expired():
            return False
        if self.attempts >= 5:  # temporary attempts
            return False
        if self.otp_code != otp:
            self.attempts += 1
            self.save()
            return False
        return True

# Reset password

class PasswordResetToken(models.Model):
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE)
    token = models.UUIDField(default=uuid.uuid4, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    used = models.BooleanField(default=False)

    def is_valid(self):
        return not self.used and timezone.now() < self.expires_at


class AdminInvitationToken(models.Model):
    token = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    created_by = models.ForeignKey(CustomUser, on_delete=models.SET_NULL, null=True, related_name="admin_invitations")
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()

    def save(self, *args, **kwargs):
        if not self.pk and not self.expires_at:
            self.expires_at = timezone.now() + timedelta(days=3)
        super().save(*args, **kwargs)

    def is_valid(self):
        return timezone.now() < self.expires_at

    def __str__(self):
        return f"Invitation by {self.created_by} (expires {self.expires_at:%Y-%m-%d})"