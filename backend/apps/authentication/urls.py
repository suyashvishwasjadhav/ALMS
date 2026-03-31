from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView
from . import views

app_name = 'authentication'

urlpatterns = [
    # Google OAuth
    path('google/init/', views.GoogleOAuthInitView.as_view(), name='google_oauth_init'),
    path('google/callback/', views.GoogleOAuthCallbackView.as_view(), name='google_oauth_callback'),

    # Registration & Login
    path('register/admin/', views.AdminRegisterView.as_view(), name='admin_register'),
    path('login/', views.LoginView.as_view(), name='login'),
    path('logout/', views.LogoutView.as_view(), name='logout'),
    path('complete-profile/', views.ProfileCompletionView.as_view(), name='complete_profile'),

    # JWT
    path('token/refresh/', TokenRefreshView.as_view(), name='token_refresh'),

    # Current user
    path('me/', views.MeView.as_view(), name='me'),

    # Password reset (Phase 13)
    path('forgot-password/request/', views.ForgotPasswordRequestView.as_view(), name='forgot_password_request'),
    path('forgot-password/verify/', views.ForgotPasswordVerifyOTPView.as_view(), name='forgot_password_verify'),
    path('forgot-password/reset/', views.ForgotPasswordResetView.as_view(), name='forgot_password_reset'),

    path('login-history/', views.LoginHistoryView.as_view(), name='login_history'),

    # Phase 14/15
    path('profile/update/', views.UpdateProfileView.as_view(), name='update_profile'),
    path('notifications/', views.NotificationsView.as_view(), name='notifications'),
]
