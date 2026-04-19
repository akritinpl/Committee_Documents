from django.urls import path
from . import views

urlpatterns = [
    path("upload", views.upload, name="upload"),
    path("fetchdocs",views.get_all_docs_by_user,name = "fetchdoc"),
    path("deletedoc",views.delete_document,name="deletedoc"),
    path("bulk_upload", views.bulk_upload, name="bulk_upload"),
]
