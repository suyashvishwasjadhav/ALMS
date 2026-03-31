import uuid
from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.db import models
from django.utils import timezone
from utils.base_models import UUIDModel


class UserManager(BaseUserManager):
    """Custom manager for the ALMS User model."""

    def create_user(self, email, full_name, role, password=None, **extra_fields):
        if not email:
            raise ValueError('Email address is required.')
        email = self.normalize_email(email)
        user = self.model(email=email, full_name=full_name, role=role, **extra_fields)
        if password:
            user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, email, full_name, password=None, **extra_fields):
        extra_fields.setdefault('is_staff', True)
        extra_fields.setdefault('is_superuser', True)
        return self.create_user(
            email=email,
            full_name=full_name,
            role='admin',
            password=password,
            **extra_fields,
        )


class User(UUIDModel, AbstractBaseUser, PermissionsMixin):
    """
    Central ALMS user model. Replaces Django's default User.
    Three roles: ADMIN (organisation owner), GUIDE (instructor), STUDENT.
    Email is the unique identifier. Password stored via bcrypt (Django handles hashing).
    """

    class Role(models.TextChoices):
        ADMIN = 'admin', 'Admin'
        GUIDE = 'guide', 'Guide'
        STUDENT = 'student', 'Student'

    email = models.EmailField(unique=True, db_index=True)
    full_name = models.CharField(max_length=255)
    role = models.CharField(max_length=10, choices=Role.choices)
    profile_photo_url = models.URLField(blank=True, null=True)

    # Profile completion flag (used by Guide and Student flows)
    is_profile_complete = models.BooleanField(default=False)

    # Google OAuth fields
    google_id = models.CharField(max_length=255, blank=True, null=True, unique=True)
    google_access_token = models.TextField(blank=True, null=True)

    # Organisation link (Admin: their own org; Guide/Student: the org they belong to)
    organisation = models.ForeignKey(
        'organisations.Organisation',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='members',
    )

    # Django required fields
    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)
    date_joined = models.DateTimeField(default=timezone.now)
    last_login = models.DateTimeField(null=True, blank=True)

    # Single active session enforcement
    active_session_token = models.CharField(max_length=255, blank=True, null=True)

    objects = UserManager()

    USERNAME_FIELD = 'email'
    REQUIRED_FIELDS = ['full_name']

    class Meta:
        db_table = 'alms_users'
        verbose_name = 'User'
        verbose_name_plural = 'Users'
        ordering = ['-date_joined']

    def __str__(self):
        return f'{self.full_name} <{self.email}> [{self.role}]'

    def get_full_name(self):
        return self.full_name

    @property
    def is_admin(self):
        return self.role == self.Role.ADMIN

    @property
    def is_guide(self):
        return self.role == self.Role.GUIDE

    @property
    def is_student(self):
        return self.role == self.Role.STUDENT


class LoginHistory(UUIDModel):
    """
    Records every successful login event for audit and security alert purposes.
    Admin accounts receive an email for each entry created here.
    """

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='login_history')
    ip_address = models.GenericIPAddressField()
    user_agent = models.TextField()  # raw User-Agent string
    browser = models.CharField(max_length=100, blank=True)
    operating_system = models.CharField(max_length=100, blank=True)
    device_type = models.CharField(max_length=50, blank=True)  # Desktop / Mobile / Tablet
    login_at = models.DateTimeField(default=timezone.now)
    was_suspicious = models.BooleanField(default=False)  # flagged for review

    class Meta:
        db_table = 'alms_login_history'
        verbose_name = 'Login History'
        verbose_name_plural = 'Login Histories'
        ordering = ['-login_at']
        indexes = [
            models.Index(fields=["user", "-login_at"], name="idx_login_history_user_date"),
        ]

    def __str__(self):
        return f'{self.user.email} login at {self.login_at} from {self.ip_address}'
