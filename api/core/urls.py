from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import CharacterViewSet, MediaViewSet, ProjectViewSet

router = DefaultRouter()
router.register(r"projects", ProjectViewSet, basename="projects")

characters = CharacterViewSet.as_view({"get": "list", "post": "create"})
character = CharacterViewSet.as_view({"get": "retrieve", "delete": "destroy"})
media_list = MediaViewSet.as_view({"get": "list", "post": "create"})
media_file = MediaViewSet.as_view({"get": "retrieve", "delete": "destroy"})

urlpatterns = [
    path("", include(router.urls)),
    path("projects/<int:project_id>/characters/", characters, name="project-characters"),
    path("projects/<int:project_id>/characters/<str:_id>/", character, name="project-character"),
    path("projects/<int:project_id>/media/", media_list, name="project-media"),
    path("projects/<int:project_id>/media/<uuid:pk>/", media_file, name="project-media-file"),
]
