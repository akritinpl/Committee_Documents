from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework_simplejwt.tokens import RefreshToken, TokenError
from .models import CustomUser


class CookieTokenRefreshView(APIView):

    def post(self, request, *args, **kwargs):
        refresh = request.COOKIES.get("refresh_token")

        if not refresh:
            return Response(
                {"detail": "Refresh token missing"},
                status=status.HTTP_401_UNAUTHORIZED
            )

        try:
            refresh = RefreshToken(refresh)
            access = refresh.access_token

            user_id = refresh['user_id']
            user = CustomUser.objects.get(user_id=user_id)
            access['is_staff'] = user.is_staff

            return Response(
                {"access": str(access)},
                status=status.HTTP_200_OK
            )
        except TokenError:
            return Response({"detail": "Refresh token expired or invalid"}, status=status.HTTP_401_UNAUTHORIZED)

