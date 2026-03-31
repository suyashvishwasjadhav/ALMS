import io
import logging
import uuid as uuid_lib

from django.db import transaction
from django.utils import timezone
from rest_framework.parsers import MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from apps.courses.models import Course
from utils.response import success_response, created_response, error_response, not_found_response, forbidden_response
from utils.storage_utils import upload_file_to_gcs, download_file_from_gcs, delete_file_from_gcs
from utils.text_extraction import extract_text_from_bytes
from utils.ai_clients import call_materials_ai
from utils.plain_text import strip_markdown_like_to_plain
from utils.throttles import AIQueryThrottle, FileUploadThrottle

from .models import Material
from .serializers import MaterialSerializer, RAGQuerySerializer

logger = logging.getLogger(__name__)

ALLOWED_EXTENSIONS = {'pdf', 'docx', 'doc', 'pptx', 'xlsx', 'xls'}
CONTENT_TYPE_MAP = {
    'application/pdf': 'pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
    'application/msword': 'docx',
}
EXT_MAP = {'pdf': 'pdf', 'docx': 'docx', 'doc': 'docx', 'pptx': 'pptx', 'xlsx': 'xlsx', 'xls': 'xlsx'}


def _get_file_type(content_type: str, filename: str) -> str:
    if content_type in CONTENT_TYPE_MAP:
        return CONTENT_TYPE_MAP[content_type]
    ext = filename.rsplit('.', 1)[-1].lower() if '.' in filename else ''
    return EXT_MAP.get(ext, 'other')


def _get_accessible_course(user, course_id):
    """Returns the Course if user is allowed to access it, else None."""
    try:
        if user.is_guide:
            return Course.objects.get(id=course_id, course_guides__guide=user, is_active=True)
        elif user.is_student:
            return Course.objects.get(id=course_id, course_students__student=user, is_active=True)
        elif user.is_admin:
            return Course.objects.get(id=course_id, organisation=user.organisation, is_active=True)
    except Course.DoesNotExist:
        pass
    return None


class MaterialListUploadView(APIView):
    """
    GET  /api/v1/materials/?course_id=<uuid>  → list materials for a course
    POST /api/v1/materials/                    → upload a new material (Guide only)
    """
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser]

    def get_throttles(self):
        if self.request.method == 'POST':
            return [FileUploadThrottle()]
        return []

    def get(self, request):
        course_id = request.query_params.get('course_id')
        if not course_id:
            return error_response('course_id is required.')

        course = _get_accessible_course(request.user, course_id)
        if not course:
            return not_found_response('Course')

        materials = Material.objects.filter(course=course)
        return success_response(data={
            'count': materials.count(),
            'materials': MaterialSerializer(materials, many=True).data,
        })

    def post(self, request):
        if not request.user.is_guide:
            return forbidden_response('Only guides can upload materials.')

        course_id = request.data.get('course_id')
        file_obj = request.FILES.get('file')

        if not course_id:
            return error_response('course_id is required.')
        if not file_obj:
            return error_response('No file provided.')
        if file_obj.size > 50 * 1024 * 1024:
            return error_response('File size must not exceed 50 MB.')

        ext = file_obj.name.rsplit('.', 1)[-1].lower() if '.' in file_obj.name else ''
        if ext not in ALLOWED_EXTENSIONS:
            return error_response(f'Unsupported file type ".{ext}". Allowed: PDF, DOCX, PPTX, XLSX.')

        try:
            course = Course.objects.get(id=course_id, course_guides__guide=request.user, is_active=True)
        except Course.DoesNotExist:
            return not_found_response('Course (or you are not assigned to it)')

        content_type = file_obj.content_type or 'application/octet-stream'
        file_type = _get_file_type(content_type, file_obj.name)
        file_bytes = file_obj.read()

        unique_id = str(uuid_lib.uuid4())
        gcs_path = f'materials/{course.organisation.id}/{course.id}/{unique_id}/{file_obj.name}'

        with transaction.atomic():
            upload_file_to_gcs(io.BytesIO(file_bytes), gcs_path, content_type)
            extracted_text = extract_text_from_bytes(file_bytes, file_type)

            material = Material.objects.create(
                course=course,
                uploaded_by=request.user,
                original_filename=file_obj.name,
                file_type=file_type,
                gcs_path=gcs_path,
                file_size_bytes=file_obj.size,
                extracted_text=extracted_text,
                is_indexed=False,
            )

        # Async FAISS indexing + AI summary (summary runs automatically after upload)
        try:
            from apps.materials.tasks import index_material_task, generate_material_summary_task
            index_material_task.delay(str(material.id))
            generate_material_summary_task.delay(str(material.id))
        except Exception as e:
            logger.error(f'Failed to enqueue background tasks for material {material.id}: {e}')

        return created_response(
            data={'material': MaterialSerializer(material).data},
            message=f'"{file_obj.name}" uploaded successfully. Indexing in progress.',
        )


class MaterialDetailView(APIView):
    """
    GET    /api/v1/materials/<uuid>/  → single material + signed URL
    DELETE /api/v1/materials/<uuid>/  → delete (Guide/Admin only)
    """
    permission_classes = [IsAuthenticated]

    def _get_material(self, material_id, user):
        try:
            m = Material.objects.select_related('course').get(id=material_id)
        except Material.DoesNotExist:
            return None
        if user.is_guide and not m.course.course_guides.filter(guide=user).exists():
            return None
        if user.is_student and not m.course.course_students.filter(student=user).exists():
            return None
        if user.is_admin and m.course.organisation != user.organisation:
            return None
        return m

    def get(self, request, material_id):
        m = self._get_material(material_id, request.user)
        if not m:
            return not_found_response('Material')
        return success_response(data={'material': MaterialSerializer(m).data})

    def delete(self, request, material_id):
        if request.user.is_student:
            return forbidden_response('Students cannot delete materials.')
        m = self._get_material(material_id, request.user)
        if not m:
            return not_found_response('Material')
        try:
            delete_file_from_gcs(m.gcs_path)
            if m.faiss_index_gcs_path:
                delete_file_from_gcs(m.faiss_index_gcs_path)
        except Exception as e:
            logger.error(f'MinIO delete error: {e}')
        m.delete()
        return success_response(message='Material deleted successfully.')


class MaterialSummaryView(APIView):
    """GET /api/v1/materials/<uuid>/summary/ — AI summary (cached, async if missing)."""
    permission_classes = [IsAuthenticated]
    throttle_classes = [AIQueryThrottle]

    def get(self, request, material_id):
        try:
            material = Material.objects.get(id=material_id)
        except Material.DoesNotExist:
            return not_found_response('Material')

        # Return cached summary if fresh (< 24 hours)
        if material.ai_summary and material.summary_generated_at:
            age = (timezone.now() - material.summary_generated_at).total_seconds()
            if age < 86400:
                return success_response(data={'summary': material.ai_summary, 'cached': True, 'generating': False})

        if not material.extracted_text.strip():
            return error_response('No text available to summarise.')

        # If no cached summary, trigger async generation and return generating status
        if not material.ai_summary:
            try:
                from apps.materials.tasks import generate_material_summary_task
                generate_material_summary_task.delay(str(material.id))
            except Exception as e:
                logger.error(f'Failed to enqueue summary task: {e}')
            return success_response(
                data={'summary': None, 'cached': False, 'generating': True},
                message='Summary generation started. Please check again in 30 seconds.',
            )

        # Stale cached summary — return it while triggering re-generation
        try:
            from apps.materials.tasks import generate_material_summary_task
            generate_material_summary_task.delay(str(material.id))
        except Exception:
            pass
        return success_response(data={'summary': material.ai_summary, 'cached': True, 'generating': True})


class MaterialRAGQueryView(APIView):
    """POST /api/v1/materials/<uuid>/ask/ — RAG Q&A grounded in the document."""
    permission_classes = [IsAuthenticated]
    throttle_classes = [AIQueryThrottle]

    def post(self, request, material_id):
        serializer = RAGQuerySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        try:
            material = Material.objects.get(id=material_id)
        except Material.DoesNotExist:
            return not_found_response('Material')

        if not material.is_indexed:
            return error_response(
                'This document has not been indexed yet. Please try again in a moment.',
                status=400,
            )
        if not material.faiss_index_gcs_path:
            return error_response(
                'This document has no extractable text for AI Q&A. Try another file.',
                status=400,
            )

        try:
            from utils.rag_utils import deserialise_index, query_index
            raw = download_file_from_gcs(material.faiss_index_gcs_path)
            index, chunks = deserialise_index(raw)
        except Exception as e:
            logger.error(f'FAISS load error: {e}')
            return error_response('Could not load document index. Please contact your guide.', status=500)

        relevant_chunks = query_index(index, chunks, data['question'], top_k=5)
        context = '\n\n---\n\n'.join(relevant_chunks)

        history_context = ''
        for turn in data.get('history', [])[-6:]:
            role = 'Student' if turn.get('role') == 'user' else 'ARIA'
            history_context += f'{role}: {turn.get("content", "")}\n'

        system_prompt = (
            f'You are ARIA, an AI tutor helping a student understand the document: '
            f'"{material.original_filename}". '
            'Answer questions ONLY based on the document content provided. '
            'If the answer is not in the document, say "This information is not covered in this document." '
            'Be helpful, clear, and educational. '
            'Write in plain text only: do not use Markdown (no # headings, **bold**, asterisk bullets, '
            'underscores for emphasis, or code fences). Use short plain section titles, blank lines between '
            'sections, and lines starting with "- " for bullet points.'
        )

        user_prompt = (
            f'Relevant document sections:\n{context}\n\n'
            f'{("Previous conversation:\n" + history_context) if history_context else ""}\n'
            f'Student question: {data["question"]}\n\n'
            'Provide a clear, educational answer based strictly on the document content above. '
            'Plain text only — no Markdown.'
        )

        try:
            raw_answer = call_materials_ai(user_prompt, system_prompt=system_prompt)
            answer = strip_markdown_like_to_plain(raw_answer)
            return success_response(data={
                'answer': answer,
                'source_chunks_used': len(relevant_chunks),
                'material_name': material.original_filename,
            })
        except Exception as e:
            logger.error(f'RAG generation error: {e}')
            return error_response('AI answer generation failed. Please try again.', status=500)


class MaterialConvertView(APIView):
    """POST /api/v1/materials/<uuid>/convert/ — convert to PDF using ReportLab."""
    permission_classes = [IsAuthenticated]

    def post(self, request, material_id):
        target_format = request.data.get('target_format', 'pdf').lower()
        if target_format != 'pdf':
            return error_response('Only PDF conversion is currently supported.')

        try:
            material = Material.objects.get(id=material_id)
        except Material.DoesNotExist:
            return not_found_response('Material')

        if material.file_type == 'pdf':
            return error_response('File is already a PDF.')

        try:
            from reportlab.lib.pagesizes import A4
            from reportlab.platypus import SimpleDocTemplate, Paragraph
            from reportlab.lib.styles import getSampleStyleSheet

            buffer = io.BytesIO()
            doc = SimpleDocTemplate(buffer, pagesize=A4)
            styles = getSampleStyleSheet()
            story = []
            for para in (material.extracted_text or '').split('\n'):
                if para.strip():
                    story.append(Paragraph(para.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;'), styles['Normal']))
            if not story:
                story.append(Paragraph('(No text content available)', styles['Normal']))
            doc.build(story)
            buffer.seek(0)

            base_name = material.original_filename.rsplit('.', 1)[0]
            converted_path = f'converted/{material.id}/{base_name}.pdf'
            upload_file_to_gcs(buffer, converted_path, 'application/pdf')

            from utils.storage_utils import generate_signed_url
            url = generate_signed_url(converted_path, expiration_seconds=3600)
            return success_response(data={'download_url': url, 'format': 'pdf'})
        except Exception as e:
            logger.error(f'Conversion error: {e}')
            return error_response('Conversion failed. Please try again.', status=500)
