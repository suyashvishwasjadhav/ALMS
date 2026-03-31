from django.urls import path
from . import views

app_name = 'materials'

urlpatterns = [
    path('', views.MaterialListUploadView.as_view(), name='material_list_upload'),
    path('<uuid:material_id>/', views.MaterialDetailView.as_view(), name='material_detail'),
    path('<uuid:material_id>/summary/', views.MaterialSummaryView.as_view(), name='material_summary'),
    path('<uuid:material_id>/ask/', views.MaterialRAGQueryView.as_view(), name='material_rag_query'),
    path('<uuid:material_id>/convert/', views.MaterialConvertView.as_view(), name='material_convert'),
]
