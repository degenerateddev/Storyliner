from django.contrib import admin
from core.models import Character, MediaFile, Project

# Register your models here.
admin.site.register(Character)
admin.site.register(Project)
admin.site.register(MediaFile)
