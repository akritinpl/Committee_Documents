from django.urls import path
from . import views
from . import refresh_view

urlpatterns = [
    path('request-otp', views.request_otp, name='request_otp'),
    path('verify-otp', views.verify_otp, name='verify_otp'),
    path('signup', views.signup, name='signup'),
    path('login',views.login,name='login'),
    path('api/token/refresh', refresh_view.CookieTokenRefreshView.as_view()),
]
