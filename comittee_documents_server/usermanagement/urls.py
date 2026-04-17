from django.urls import path
from . import views
from . import refresh_view

urlpatterns = [
    path('request-otp', views.request_otp, name='request_otp'),
    path('verify-otp', views.verify_otp, name='verify_otp'),
    path('signup', views.signup, name='signup'),
    path('login',views.login,name='login'),
    path('forgot-password', views.forgot_password, name='forgot_password'),
    path('reset-password', views.reset_password, name='reset_password'),
    path('validate-reset-token', views.validate_reset_token, name='validate_reset_token'),
    path('resend-otp', views.resend_otp, name='resend_otp'),
    path('api/token/refresh', refresh_view.CookieTokenRefreshView.as_view()),
    path('checkip', views.check_ip),
    path('admin-signup', views.admin_signup, name='admin_signup'),
    path('admin/generate-token', views.generate_token, name='generate_token'),
    path('admin/delete-token', views.delete_token, name='delete_token'),
]
