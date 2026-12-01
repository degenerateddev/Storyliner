import mimetypes

from django.conf import settings
from django.contrib.auth.models import User
from django.db.models import Count
from django.http import FileResponse
from django.shortcuts import get_object_or_404
from rest_framework import status, viewsets
from rest_framework.parsers import MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from .models import Character, MediaFile, Project
from .serializers import (
    CharacterSerializer,
    MediaFileSerializer,
    ProjectListSerializer,
    ProjectSerializer,
)


class ProjectViewSet(viewsets.ModelViewSet):
    """The stories of a user. The list leaves out the graphs; updates replace the story JSON."""

    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        projects = Project.objects.filter(user=self.request.user)
        if self.action == "list":
            projects = projects.annotate(character_count=Count("characters"))
        return projects

    def get_serializer_class(self):
        return ProjectListSerializer if self.action == "list" else ProjectSerializer


class CharacterViewSet(viewsets.ModelViewSet):
    """Characters of one project (`projects/<project_id>/characters/`)."""

    serializer_class = CharacterSerializer
    permission_classes = [IsAuthenticated]
    lookup_field = "_id"

    def get_project(self):
        return get_object_or_404(Project, pk=self.kwargs["project_id"], user=self.request.user)

    def get_queryset(self):
        return Character.objects.filter(project=self.get_project())

    def create(self, request, *args, **kwargs):
        """Upsert by the client-side `_id`."""
        project = self.get_project()
        instance = Character.objects.filter(project=project, _id=request.data.get("_id")).first()
        serializer = self.get_serializer(instance, data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save(project=project)
        return Response(serializer.data, status=status.HTTP_200_OK if instance else status.HTTP_201_CREATED)


MEDIA_KINDS = ("image/", "audio/")


def media_type(upload):
    """MIME type of an upload, from the browser or else from the file name ("" when unknown)."""
    content_type = (upload.content_type or "").split(";")[0].strip().lower()
    if not content_type.startswith(MEDIA_KINDS):
        content_type = (mimetypes.guess_type(upload.name)[0] or "").lower()
    return content_type if content_type.startswith(MEDIA_KINDS) else ""


class MediaViewSet(viewsets.ViewSet):
    """Images and sounds of one project (`projects/<project_id>/media/`).

    Upload with a multipart `file`; `GET .../media/<id>/` returns the file itself.
    """

    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser]

    def get_project(self):
        return get_object_or_404(Project, pk=self.kwargs["project_id"], user=self.request.user)

    def get_media(self, pk):
        return get_object_or_404(MediaFile, pk=pk, project=self.get_project())

    def list(self, request, project_id):
        media = MediaFile.objects.filter(project=self.get_project())
        return Response(MediaFileSerializer(media, many=True).data)

    def create(self, request, project_id):
        project = self.get_project()
        upload = request.FILES.get("file")
        if upload is None:
            return Response({"error": "No file sent."}, status=status.HTTP_400_BAD_REQUEST)
        if upload.size > settings.MEDIA_MAX_SIZE:
            limit = settings.MEDIA_MAX_SIZE // (1024 * 1024)
            return Response({"error": f"Files can be at most {limit} MB."}, status=status.HTTP_400_BAD_REQUEST)
        content_type = media_type(upload)
        if not content_type:
            return Response({"error": "Only images and sounds can be attached."}, status=status.HTTP_400_BAD_REQUEST)

        media = MediaFile(project=project, name=upload.name[:255], content_type=content_type, size=upload.size)
        media.file.save(upload.name, upload, save=False)
        media.save()
        return Response(MediaFileSerializer(media).data, status=status.HTTP_201_CREATED)

    def retrieve(self, request, project_id, pk):
        media = self.get_media(pk)
        response = FileResponse(media.file.open("rb"), content_type=media.content_type)
        # Files never change: a new upload gets a new id.
        response["Cache-Control"] = "private, max-age=31536000, immutable"
        return response

    def destroy(self, request, project_id, pk):
        self.get_media(pk).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class RegisterView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        username = request.data.get("username")
        password = request.data.get("password")
        email = request.data.get("email")

        if not username or not password or not email:
            return Response({"error": "Please provide all required fields"}, status=status.HTTP_400_BAD_REQUEST)

        if User.objects.filter(username=username).exists():
            return Response({"error": "Username already exists"}, status=status.HTTP_400_BAD_REQUEST)

        user = User.objects.create_user(username=username, password=password, email=email)
        refresh = RefreshToken.for_user(user)

        return Response(
            {"refresh": str(refresh), "access": str(refresh.access_token)},
            status=status.HTTP_201_CREATED,
        )
