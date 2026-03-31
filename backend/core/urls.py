from django.contrib import admin
from django.urls import path, include
from django.http import JsonResponse

def health_check(request):
    return JsonResponse({'status': 'ok', 'service': 'ALMS Backend', 'version': 'v1'})

urlpatterns = [
    path('admin/', admin.site.urls),
    path('health/', health_check, name='health_check'),
    path('api/v1/auth/', include('apps.authentication.urls')),
    path('api/v1/organisations/', include('apps.organisations.urls')),
    path('api/v1/users/', include('apps.users.urls')),
    path('api/v1/courses/', include('apps.courses.urls')),
    path('api/v1/materials/', include('apps.materials.urls')),
    path('api/v1/assignments/', include('apps.assignments.urls')),
    path('api/v1/tests/', include('apps.tests_module.urls')),
    path('api/v1/proctoring/', include('apps.proctoring.urls')),
    path('api/v1/messaging/', include('apps.messaging.urls')),
    path('api/v1/reports/', include('apps.reports.urls')),
]
