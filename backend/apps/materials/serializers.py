from rest_framework import serializers
from .models import Material


class MaterialSerializer(serializers.ModelSerializer):
    file_size_readable = serializers.CharField(read_only=True)
    signed_url = serializers.SerializerMethodField()
    uploaded_by_name = serializers.CharField(source='uploaded_by.full_name', read_only=True, default='')
    has_rag_index = serializers.SerializerMethodField()

    class Meta:
        model = Material
        fields = [
            'id', 'original_filename', 'file_type', 'file_size_readable',
            'file_size_bytes', 'is_indexed', 'has_rag_index', 'ai_summary', 'summary_generated_at',
            'uploaded_at', 'uploaded_by_name', 'signed_url',
        ]

    def get_has_rag_index(self, obj):
        """True when FAISS index exists (document had extractable text)."""
        return bool(obj.is_indexed and obj.faiss_index_gcs_path)

    def get_signed_url(self, obj):
        if obj.gcs_path:
            try:
                from utils.storage_utils import generate_signed_url
                return generate_signed_url(obj.gcs_path, expiration_seconds=3600)
            except Exception:
                return None
        return None


class RAGQuerySerializer(serializers.Serializer):
    question = serializers.CharField(max_length=1000)
    history = serializers.ListField(
        child=serializers.DictField(), required=False, default=list
    )
