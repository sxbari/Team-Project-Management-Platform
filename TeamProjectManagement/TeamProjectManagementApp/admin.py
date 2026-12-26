from django.contrib import admin
from .models import (
    Team, Project, Membership, Task, TaskSubmission, Comment, Attachment,
    Meeting, Notification, ActivityLog,
)

admin.site.register([Team, Project, Membership, Task, TaskSubmission, Comment,
                     Attachment, Meeting, Notification, ActivityLog])
