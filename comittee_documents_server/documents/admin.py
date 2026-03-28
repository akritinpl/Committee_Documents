from django.contrib import admin
from .models import Document,Chunk,Role,Course


class ChunkAdmin(admin.ModelAdmin):

    list_display = (
        "chunk_id",
        "document",
        "chunk_index",
        "get_courses",
    )

    filter_horizontal = ("mentioned_courses",)


    def get_courses(self, obj):
        courses = obj.mentioned_courses.all()
        return ", ".join(str(c) for c in courses) if courses.exists() else "None"
    get_courses.short_description = "Courses"





admin.site.register(Document)
admin.site.register(Chunk,ChunkAdmin)
admin.site.register(Role)
admin.site.register(Course)
