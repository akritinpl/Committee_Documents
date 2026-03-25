import ipaddress
from django.http import JsonResponse

# Gettysburg College IP ranges
GETTYSBURG_IP_RANGES = [
    '63.158.63.0/29', '138.234.0.0/16'
]

def get_client_ip(request):

    forwarded = request.META.get('HTTP_X_FORWARDED_FOR')

    if forwarded:
        return forwarded.split(',')[0].strip()
    return request.META.get('REMOTE_ADDR')
        
def check_ip(request):
    ip = get_client_ip(request)

    try:
        user_ip = ipaddress.ip_address(ip)
        on_campus = any(
            user_ip in ipaddress.ip_network(range, strict=False)
            for range in GETTYSBURG_IP_RANGES
        )
    except ValueError:
        on_campus = False

    return JsonResponse({ 'on_campus': on_campus, 'IP': ip })





