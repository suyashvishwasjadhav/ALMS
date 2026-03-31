import logging
from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from apps.tests_module.models import Test, TestAttempt
from utils.permissions import IsStudent, IsGuide
from utils.response import success_response, created_response, error_response, not_found_response
from .models import ProctorSession, ViolationEvent, AudioAnalysisLog

logger = logging.getLogger(__name__)


class StartProctorSessionView(APIView):
    """
    POST /api/v1/proctoring/start-session/
    Body: { test_id: uuid }
    Creates a ProctorSession + TestAttempt for the student.
    """
    permission_classes = [IsAuthenticated, IsStudent]

    def post(self, request):
        test_id = request.data.get("test_id")
        if not test_id:
            return error_response("test_id is required.")

        try:
            test = Test.objects.get(
                id=test_id,
                is_published=True,
                delivery_mode="proctor",
                course__course_students__student=request.user,
            )
        except Test.DoesNotExist:
            return not_found_response("Proctor test")

        open_attempt = (
            TestAttempt.objects.filter(
                test=test,
                student=request.user,
                status=TestAttempt.AttemptStatus.IN_PROGRESS,
            )
            .order_by("-attempt_number")
            .first()
        )

        if open_attempt:
            try:
                existing = open_attempt.proctor_session
            except ProctorSession.DoesNotExist:
                existing = None
            if existing is not None:
                if existing.status == ProctorSession.SessionStatus.ACTIVE:
                    return created_response(
                        data={
                            "session_id":         str(existing.id),
                            "attempt_id":         str(open_attempt.id),
                            "attempt_number":     open_attempt.attempt_number,
                            "test_title":         test.title,
                            "time_limit_minutes": test.time_limit_minutes,
                            "question_count":     test.questions.count(),
                            "ws_url":             f"ws://localhost:8000/ws/proctor/{existing.id}/",
                        },
                        message="Reconnecting to your active proctor session.",
                    )
                return error_response(
                    "Your previous proctor session for this attempt has ended. "
                    "Ask your guide for a new attempt if you need to continue."
                )
            try:
                with transaction.atomic():
                    session = ProctorSession.objects.create(
                        test_attempt=open_attempt,
                        student=request.user,
                    )
            except IntegrityError:
                logger.warning(
                    "Proctor start integrity error: user=%s test=%s",
                    request.user.id,
                    test_id,
                )
                return error_response(
                    "Could not start this session. Please try again in a moment."
                )
            except Exception:
                logger.exception("Start proctor session failed")
                return error_response("Could not create proctor session.")

            return created_response(
                data={
                    "session_id":         str(session.id),
                    "attempt_id":         str(open_attempt.id),
                    "attempt_number":     open_attempt.attempt_number,
                    "test_title":         test.title,
                    "time_limit_minutes": test.time_limit_minutes,
                    "question_count":     test.questions.count(),
                    "ws_url":             f"ws://localhost:8000/ws/proctor/{session.id}/",
                },
                message="Proctor session created. Connect via WebSocket to begin.",
            )

        if TestAttempt.objects.filter(test=test, student=request.user).exists():
            return error_response(
                "You have no active attempt for this test. "
                "If you already submitted it, ask your guide to allow a new attempt."
            )

        try:
            with transaction.atomic():
                attempt = TestAttempt.objects.create(
                    test=test,
                    student=request.user,
                    attempt_number=1,
                    status=TestAttempt.AttemptStatus.IN_PROGRESS,
                )
                session = ProctorSession.objects.create(
                    test_attempt=attempt,
                    student=request.user,
                )
        except IntegrityError:
            logger.warning(
                "Proctor start integrity error (duplicate attempt?): user=%s test=%s",
                request.user.id,
                test_id,
            )
            return error_response(
                "Could not start this session. You may already have an attempt for this test."
            )
        except Exception:
            logger.exception("Start proctor session failed")
            return error_response("Could not create proctor session.")

        return created_response(
            data={
                "session_id":         str(session.id),
                "attempt_id":         str(attempt.id),
                "attempt_number":     attempt.attempt_number,
                "test_title":         test.title,
                "time_limit_minutes": test.time_limit_minutes,
                "question_count":     test.questions.count(),
                "ws_url":             f"ws://localhost:8000/ws/proctor/{session.id}/",
            },
            message="Proctor session created. Connect via WebSocket to begin.",
        )


class ProctorSessionStatusView(APIView):
    """
    GET /api/v1/proctoring/sessions/<session_id>/status/
    Lightweight live status check.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request, session_id):
        try:
            session = ProctorSession.objects.select_related(
                "student", "test_attempt__test__course"
            ).get(id=session_id)
        except ProctorSession.DoesNotExist:
            return not_found_response("Proctor session")

        if request.user.is_guide:
            if not session.test_attempt.test.course.course_guides.filter(
                guide=request.user
            ).exists():
                return error_response("Access denied.", status_code=403)
        elif request.user.is_student:
            if session.student != request.user:
                return error_response("Access denied.", status_code=403)

        return success_response(data={
            "session_id":        str(session.id),
            "status":            session.status,
            "total_violations":  session.total_violations,
            "started_at":        session.started_at.isoformat(),
            "ended_at":          session.ended_at.isoformat() if session.ended_at else None,
        })


class ForceTerminateSessionView(APIView):
    """
    POST /api/v1/proctoring/sessions/<session_id>/terminate/
    Guide manually terminates an active proctor session.
    """
    permission_classes = [IsAuthenticated, IsGuide]

    def post(self, request, session_id):
        try:
            session = ProctorSession.objects.get(
                id=session_id,
                status=ProctorSession.SessionStatus.ACTIVE,
                test_attempt__test__course__course_guides__guide=request.user,
            )
        except ProctorSession.DoesNotExist:
            return not_found_response("Active proctor session")

        reason = request.data.get("reason", "Terminated by guide.")
        session.status   = ProctorSession.SessionStatus.FORCE_TERMINATED
        session.ended_at = timezone.now()
        session.save(update_fields=["status", "ended_at"])

        from apps.proctoring.tasks import compute_session_integrity_task
        compute_session_integrity_task.delay(str(session.id))

        return success_response(
            message=f"Session {session_id} has been terminated. Reason: {reason}"
        )


class ProctorAnalyticsView(APIView):
    """
    GET /api/v1/proctoring/sessions/<session_id>/analytics/
    Full post-test analytics for one student session.
    """
    permission_classes = [IsAuthenticated, IsGuide]

    def get(self, request, session_id):
        try:
            session = ProctorSession.objects.select_related(
                "student", "test_attempt__test"
            ).prefetch_related("violations").get(
                id=session_id,
                test_attempt__test__course__course_guides__guide=request.user,
            )
        except ProctorSession.DoesNotExist:
            return not_found_response("Proctor session")

        violations = session.violations.all().order_by("occurred_at")

        # Aggregate by type
        breakdown = {}
        for v in violations:
            if v.violation_type not in breakdown:
                breakdown[v.violation_type] = {
                    "count": 0, "severity": v.severity, "events": []
                }
            breakdown[v.violation_type]["count"] += 1
            breakdown[v.violation_type]["events"].append({
                "occurred_at":    v.occurred_at.isoformat(),
                "details":        v.details,
                "has_screenshot": bool(v.screenshot_gcs_path),
            })

        # Fresh signed URLs for evidence screenshots
        evidence = []
        from utils.storage_utils import generate_signed_url
        for v in violations:
            if v.screenshot_gcs_path:
                try:
                    url = generate_signed_url(v.screenshot_gcs_path, expiration_seconds=3600)
                    evidence.append({
                        "violation_type": v.violation_type,
                        "severity":       v.severity,
                        "occurred_at":    v.occurred_at.isoformat(),
                        "screenshot_url": url,
                    })
                except Exception as e:
                    logger.error(f"Signed URL generation failed: {e}")

        audio_logs = list(
            AudioAnalysisLog.objects.filter(session=session, was_flagged=True)
            .values("chunk_index", "transcript", "matched_keywords", "analysed_at")
        )

        test_score    = float(session.test_attempt.score or 0)
        test_total    = session.test_attempt.test.total_marks or 1
        test_pct      = round((test_score / test_total) * 100, 2)
        integrity_pct = float(session.integrity_score or 0)
        holistic      = round(test_pct * 0.7 + integrity_pct * 0.3, 2)

        return success_response(data={
            "student": {
                "id":    str(session.student.id),
                "name":  session.student.full_name,
                "email": session.student.email,
                "photo": session.student.profile_photo_url,
            },
            "test": {
                "id":          str(session.test_attempt.test.id),
                "title":       session.test_attempt.test.title,
                "total_marks": session.test_attempt.test.total_marks,
            },
            "session": {
                "id":               str(session.id),
                "status":           session.status,
                "started_at":       session.started_at.isoformat(),
                "ended_at":         session.ended_at.isoformat() if session.ended_at else None,
                "calibration_data": session.calibration_data,
                "tab_switch_count": session.tab_switch_count,
            },
            "violations": {
                "total":    session.total_violations,
                "critical": session.critical_violations,
                "high":     session.high_violations,
                "medium":   session.medium_violations,
                "low":      session.low_violations,
                "breakdown": breakdown,
            },
            "scores": {
                "test_score":      test_score,
                "test_total":      test_total,
                "test_percentage": test_pct,
                "integrity_score": integrity_pct,
                "holistic_score":  holistic,
            },
            "evidence":   evidence,
            "audio_logs": audio_logs,
        })


class TestProctorSessionsView(APIView):
    """
    GET /api/v1/proctoring/tests/<test_id>/sessions/
    All proctor sessions for a test — guide overview table.
    """
    permission_classes = [IsAuthenticated, IsGuide]

    def get(self, request, test_id):
        try:
            test = Test.objects.get(
                id=test_id,
                course__course_guides__guide=request.user,
            )
        except Test.DoesNotExist:
            return not_found_response("Test")

        sessions = ProctorSession.objects.filter(
            test_attempt__test=test
        ).select_related("student", "test_attempt").order_by("-started_at")

        rows = []
        for s in sessions:
            test_score = float(s.test_attempt.score or 0)
            test_total = test.total_marks or 1
            test_pct   = round((test_score / test_total) * 100, 2)
            integrity  = float(s.integrity_score or 0)
            holistic   = round(test_pct * 0.7 + integrity * 0.3, 2)
            rows.append({
                "session_id":          str(s.id),
                "student_name":        s.student.full_name,
                "student_email":       s.student.email,
                "student_photo":       s.student.profile_photo_url,
                "status":              s.status,
                "total_violations":    s.total_violations,
                "critical_violations": s.critical_violations,
                "integrity_score":     integrity,
                "test_score":          test_score,
                "test_percentage":     test_pct,
                "holistic_score":      holistic,
                "started_at":          s.started_at.isoformat(),
                "ended_at":            s.ended_at.isoformat() if s.ended_at else None,
            })

        return success_response(data={
            "test_title":    test.title,
            "total_marks":   test.total_marks,
            "session_count": len(rows),
            "sessions":      rows,
        })
