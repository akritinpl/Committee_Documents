from rest_framework.views import exception_handler
from rest_framework_simplejwt.exceptions import InvalidToken
#Custom exception handler for JWT authentication errors
def custom_exception_handler(exc, context):
    response = exception_handler(exc, context)

    if isinstance(exc, (InvalidToken)):
        response.data = {
            "error": "Authentication failed",
        }

    return response