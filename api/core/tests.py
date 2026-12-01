import os
import tempfile

from django.contrib.auth.models import User
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from rest_framework.test import APITestCase

from .models import Character, MediaFile, Project


class ProjectApiTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user("writer", password="pw")
        self.other = User.objects.create_user("other", password="pw")
        self.client.force_authenticate(self.user)

    def test_create_without_story_starts_an_empty_one(self):
        response = self.client.post("/api/projects/", {"name": "Heist"}, format="json")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["name"], "Heist")
        self.assertEqual(response.data["json"]["name"], "Heist")
        self.assertEqual(len(response.data["json"]["graphs"]), 1)

    def test_saving_the_story_renames_the_project(self):
        project = Project.objects.create(user=self.user, json={"name": "Old", "graphs": []})
        story = {"name": "New", "graphs": [{"id": "D1"}, {"id": "D2"}]}
        response = self.client.put(f"/api/projects/{project.id}/", {"json": story}, format="json")
        self.assertEqual(response.status_code, 200)
        listed = self.client.get("/api/projects/").data
        self.assertEqual([(p["name"], p["dialogues"]) for p in listed], [("New", 2)])
        self.assertNotIn("json", listed[0])

    def test_projects_of_other_users_are_hidden(self):
        project = Project.objects.create(user=self.other, json={"name": "Secret"})
        self.assertEqual(self.client.get("/api/projects/").data, [])
        self.assertEqual(self.client.get(f"/api/projects/{project.id}/").status_code, 404)
        self.assertEqual(self.client.get(f"/api/projects/{project.id}/characters/").status_code, 404)
        self.assertEqual(self.client.delete(f"/api/projects/{project.id}/").status_code, 404)

    def test_characters_are_scoped_to_their_project(self):
        a = Project.objects.create(user=self.user, json={"name": "A"})
        b = Project.objects.create(user=self.user, json={"name": "B"})
        hero = {"_id": "hero", "name": "Hero", "meta": None}
        self.assertEqual(self.client.post(f"/api/projects/{a.id}/characters/", hero, format="json").status_code, 201)
        # The same client id in another project is a separate character; posting again updates it.
        self.assertEqual(self.client.post(f"/api/projects/{b.id}/characters/", hero, format="json").status_code, 201)
        renamed = {**hero, "name": "Heroine"}
        self.assertEqual(self.client.post(f"/api/projects/{a.id}/characters/", renamed, format="json").status_code, 200)

        self.assertEqual([c["name"] for c in self.client.get(f"/api/projects/{a.id}/characters/").data], ["Heroine"])
        self.assertEqual([c["name"] for c in self.client.get(f"/api/projects/{b.id}/characters/").data], ["Hero"])
        self.assertEqual(self.client.get("/api/projects/").data[0]["characters"], 1)

        self.assertEqual(self.client.delete(f"/api/projects/{a.id}/characters/hero/").status_code, 204)
        self.assertEqual(Character.objects.filter(project=b).count(), 1)

        self.client.delete(f"/api/projects/{b.id}/")
        self.assertEqual(Character.objects.count(), 0)


@override_settings(MEDIA_ROOT=tempfile.mkdtemp(prefix="storyliner-media-"))
class MediaApiTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user("writer", password="pw")
        self.client.force_authenticate(self.user)
        self.project = Project.objects.create(user=self.user, json={"name": "A"})
        self.url = f"/api/projects/{self.project.id}/media/"

    def upload(self, name, content=b"RIFF....WAVE", content_type="audio/wav"):
        return self.client.post(self.url, {"file": SimpleUploadedFile(name, content, content_type)}, format="multipart")

    def test_upload_download_and_delete(self):
        response = self.upload("door.wav")
        self.assertEqual(response.status_code, 201)
        self.assertEqual((response.data["name"], response.data["type"]), ("door.wav", "audio/wav"))
        file_url = f"{self.url}{response.data['id']}/"

        download = self.client.get(file_url)
        self.assertEqual(download.status_code, 200)
        self.assertEqual(download["Content-Type"], "audio/wav")
        self.assertEqual(b"".join(download.streaming_content), b"RIFF....WAVE")
        path = MediaFile.objects.get().file.path
        self.assertTrue(os.path.exists(path))

        self.assertEqual(self.client.delete(file_url).status_code, 204)
        self.assertFalse(os.path.exists(path))
        self.assertEqual(self.client.get(file_url).status_code, 404)

    def test_type_falls_back_to_the_file_name(self):
        response = self.upload("portrait.png", b"\x89PNG", "application/octet-stream")
        self.assertEqual(response.data["type"], "image/png")

    def test_only_images_and_sounds_are_accepted(self):
        self.assertEqual(self.upload("notes.txt", b"hi", "text/plain").status_code, 400)
        self.assertEqual(MediaFile.objects.count(), 0)

    def test_deleting_the_project_removes_its_files(self):
        self.upload("door.wav")
        path = MediaFile.objects.get().file.path
        self.client.delete(f"/api/projects/{self.project.id}/")
        self.assertFalse(os.path.exists(path))

    def test_media_of_other_users_is_hidden(self):
        media_id = self.upload("door.wav").data["id"]
        self.client.force_authenticate(User.objects.create_user("other", password="pw"))
        self.assertEqual(self.client.get(f"{self.url}{media_id}/").status_code, 404)
        self.assertEqual(self.upload("x.wav").status_code, 404)
