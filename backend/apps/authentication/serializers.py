from rest_framework import serializers
from django.contrib.auth import get_user_model
from apps.organisations.models import Organisation
from utils.validators import validate_strong_password

User = get_user_model()


class OrganisationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Organisation
        fields = ['id', 'name', 'plan', 'created_at']


class UserSerializer(serializers.ModelSerializer):
    organisation = OrganisationSerializer(read_only=True)

    class Meta:
        model = User
        fields = [
            'id', 'email', 'full_name', 'role', 'profile_photo_url',
            'is_profile_complete', 'organisation', 'date_joined',
        ]
        read_only_fields = ['id', 'email', 'role', 'date_joined', 'is_profile_complete']


class GoogleOAuthInitSerializer(serializers.Serializer):
    """Returns the Google OAuth URL for the frontend to redirect to."""
    pass


class AdminRegistrationSerializer(serializers.Serializer):
    """
    Step 2 of admin sign-up: after Google OAuth, collect org name and password.
    google_token is the token returned from Google OAuth callback.
    """
    google_token = serializers.CharField()
    organisation_name = serializers.CharField(max_length=255)
    password = serializers.CharField(write_only=True, min_length=8)
    confirm_password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        if attrs['password'] != attrs['confirm_password']:
            raise serializers.ValidationError({'confirm_password': 'Passwords do not match.'})
        return attrs

    def validate_password(self, value):
        return validate_strong_password(value)


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True)


class ProfileCompletionSerializer(serializers.Serializer):
    """
    Used by Guide and Student to set their password after clicking invite link.
    The invite_token identifies which user is completing their profile.
    """
    invite_token = serializers.CharField()
    password = serializers.CharField(write_only=True, min_length=8)
    confirm_password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        if attrs['password'] != attrs['confirm_password']:
            raise serializers.ValidationError({'confirm_password': 'Passwords do not match.'})
        return attrs
    
    def validate_password(self, value):
        return validate_strong_password(value)


class TokenResponseSerializer(serializers.Serializer):
    access = serializers.CharField()
    refresh = serializers.CharField()
    user = UserSerializer()
