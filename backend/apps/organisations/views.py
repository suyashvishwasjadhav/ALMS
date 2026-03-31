import logging
from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from django.contrib.auth import get_user_model
from django.db.models import Count, Q
from apps.courses.models import Course
from apps.organisations.models import Organisation
from utils.response import success_response, error_response, forbidden_response, not_found_response
from utils.permissions import IsAdmin, IsGuide, IsStudent
from utils.ai_clients import call_gemini, call_ai

from utils.throttles import AIQueryThrottle

chatbot_throttles = [AIQueryThrottle]

User = get_user_model()
logger = logging.getLogger(__name__)

class OrganisationDashboardStatsView(APIView):
    """
    GET /api/v1/organisations/dashboard-stats/
    Returns high-level stats for the admin's organisation dashboard.
    """
    permission_classes = [IsAuthenticated, IsAdmin]

    def get(self, request):
        if not request.user.organisation_id:
            return not_found_response('Organisation')

        # Annotation names must not collide with Organisation.guide_count / .student_count
        # (@property with no setter — annotate(guide_count=...) raises "has no setter").
        org = Organisation.objects.annotate(
            guides_total=Count("members", filter=Q(members__role="guide", members__is_active=True)),
            students_total=Count("members", filter=Q(members__role="student", members__is_active=True)),
            courses_total=Count("courses"),
        ).get(id=request.user.organisation_id)

        guides = org.guides_total
        students = org.students_total
        courses = org.courses_total

        return success_response({
            'organisation': {
                'id': str(org.id),
                'name': org.name,
                'plan': org.plan,
                'created_at': org.created_at,
            },
            'stats': {
                'guide_count': guides,
                'student_count': students,
                'course_count': courses,
                'can_create_courses': guides > 0 and students > 0,
            },
        })


class ChatbotView(APIView):
    """
    POST /api/v1/organisations/chatbot/
    Shared ARIA chatbot for all roles. System prompt adapts based on user.role.
    """
    permission_classes = [IsAuthenticated]
    throttle_classes = chatbot_throttles

    SYSTEM_PROMPTS = {
        'admin': (
            "You are ARIA, the ALMS Admin Assistant — an intelligent, friendly AI assistant "
            "embedded in the Automated Learning Management System dashboard. "
            "Help admins manage guides, students, and courses, and understand platform features. "
            "Keep responses under 150 words unless detail is asked for."
        ),
        'guide': (
            "You are ARIA, the ALMS Guide Assistant. "
            "Help instructors manage assignments, evaluate students, upload materials, and run tests. "
            "Be practical and concise. Keep responses under 150 words unless detail is requested."
        ),
        'student': (
            "You are ARIA, the ALMS Student Assistant. "
            "Help students understand their courses, find materials, check assignments, and prepare for tests. "
            "Be encouraging and supportive. Keep responses under 150 words."
        ),
    }

    def post(self, request):
        user_message = request.data.get('message', '').strip()
        conversation_history = request.data.get('history', [])

        if not user_message:
            return error_response('Message cannot be empty.', status=400)

        system_prompt = self.SYSTEM_PROMPTS.get(request.user.role, self.SYSTEM_PROMPTS['student'])

        try:
            history_text = ''
            for entry in conversation_history[-10:]:
                label = 'User' if entry.get('role') == 'user' else 'ARIA'
                history_text += f"{label}: {entry.get('content', '')}\n"

            full_prompt = (
                f"{system_prompt}\n\n"
                f"{'Conversation so far:' + chr(10) + history_text if history_text else ''}"
                f"User: {user_message}\nARIA:"
            )

            reply = call_gemini(full_prompt)
            return success_response(data={'reply': reply})

        except Exception as e:
            logger.error(f'Chatbot error: {e}')
            return error_response(
                message="I'm having trouble connecting right now. Please try again in a moment.",
                status=503,
            )


# Keep old name as alias so existing imports don't break
AdminChatbotView = ChatbotView


class GuideChatbotView(APIView):
    """POST /api/v1/organisations/guide-chatbot/"""
    permission_classes = [IsAuthenticated, IsGuide]
    throttle_classes = [AIQueryThrottle]

    def post(self, request):
        user_message = request.data.get('message', '').strip()
        history = request.data.get('history', [])

        if not user_message:
            return error_response('Message cannot be empty.')

        try:
            courses = request.user.courses_as_guide.filter(is_active=True).count()
        except Exception:
            courses = 0

        system_prompt = (
            f'You are ARIA, the ALMS Guide Assistant. '
            f'You are helping {request.user.full_name}, an instructor with {courses} active course(s). '
            f'Help with: creating assignments, evaluating students, uploading materials, '
            f'generating tests, running proctored exams, and reviewing student performance. '
            f'Be concise and practical. Keep responses under 150 words.'
        )
        history_text = ''.join(
            f'{"Guide" if h["role"] == "user" else "ARIA"}: {h["content"]}\n'
            for h in history[-10:]
        )
        prompt = (
            f'{system_prompt}\n\n'
            f'{f"Conversation:{chr(10)}{history_text}" if history_text else ""}'
            f'Guide: {user_message}\nARIA:'
        )
        try:
            reply = call_ai(prompt, provider='gemini')
            return success_response(data={'reply': reply})
        except Exception as e:
            logger.error('Guide chatbot error: %s', e)
            return error_response("I'm having trouble responding. Please try again.", status=503)


class StudentChatbotView(APIView):
    """POST /api/v1/organisations/student-chatbot/"""
    permission_classes = [IsAuthenticated, IsStudent]
    throttle_classes = [AIQueryThrottle]

    def post(self, request):
        user_message = request.data.get('message', '').strip()
        history = request.data.get('history', [])

        if not user_message:
            return error_response('Message cannot be empty.')

        try:
            courses = request.user.courses_as_student.filter(is_active=True).count()
        except Exception:
            courses = 0

        system_prompt = (
            f'You are ARIA, the ALMS Student Assistant. '
            f'You are helping {request.user.full_name}, a student enrolled in {courses} course(s). '
            f'Help with: understanding assignments, accessing materials, finding test results, '
            f'asking about deadlines, and navigating the platform. '
            f'Be encouraging, friendly, and supportive. Keep responses under 150 words.'
        )
        history_text = ''.join(
            f'{"Student" if h["role"] == "user" else "ARIA"}: {h["content"]}\n'
            for h in history[-10:]
        )
        prompt = (
            f'{system_prompt}\n\n'
            f'{f"Conversation:{chr(10)}{history_text}" if history_text else ""}'
            f'Student: {user_message}\nARIA:'
        )
        try:
            reply = call_ai(prompt, provider='gemini')
            return success_response(data={'reply': reply})
        except Exception as e:
            logger.error('Student chatbot error: %s', e)
            return error_response("I'm having trouble responding. Please try again.", status=503)
