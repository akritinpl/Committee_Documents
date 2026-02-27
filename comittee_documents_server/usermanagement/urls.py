from django.urls import path
from rest_framework_simplejwt.views import (
    TokenObtainPairView,
    TokenRefreshView,
)
from . import views

urlpatterns = [
    path('request-otp', views.request_otp, name='request_otp'),
    path('verify-otp', views.verify_otp, name='verify_otp'),
    path('signup', views.signup, name='signup'),
    path('login',views.login,name='login'),
    path('api/token/', TokenObtainPairView.as_view(), name='token_obtain_pair'),
    path('api/token/refresh/', TokenRefreshView.as_view(), name='token_refresh'),
    path('protected', views.protected_view, name='protected_view'),
]
