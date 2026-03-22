from django.contrib import admin
from .models import Document,Chunk,Role,Course

# Register your models here.
admin.site.register(Document)
admin.site.register(Chunk)
admin.site.register(Role)
admin.site.register(Course)
