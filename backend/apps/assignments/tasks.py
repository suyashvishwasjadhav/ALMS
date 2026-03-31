import logging
from decimal import Decimal

from celery import shared_task

logger = logging.getLogger(__name__)


@shared_task(bind=True, max_retries=2, default_retry_delay=60, queue='assignments')
def process_submission_task(self, submission_id: str):
    """
    Full async pipeline for one student submission:
      1. Download uploaded images from GCS
      2. OCR each page (Google Cloud Vision)
      3. AI-evaluate each answer against the guide's rubric
      4. Run plagiarism checks (name verification + cross-student similarity)
      5. Save results, update submission status to EVALUATED or FLAGGED
    """
    from django.apps import apps

    StudentSubmission = apps.get_model('assignments', 'StudentSubmission')
    SubmissionPage = apps.get_model('assignments', 'SubmissionPage')
    ExtractedText = apps.get_model('assignments', 'ExtractedText')
    EvaluationResult = apps.get_model('assignments', 'EvaluationResult')
    PlagiarismFlag = apps.get_model('assignments', 'PlagiarismFlag')

    from utils.storage_utils import download_file_from_gcs
    from utils.ocr_utils import extract_text_from_multiple_images
    from apps.assignments.evaluation import evaluate_answer
    from apps.assignments.plagiarism import check_name_on_pages, check_cross_student_plagiarism

    try:
        submission = StudentSubmission.objects.select_related(
            'assignment__course__organisation', 'student'
        ).prefetch_related('assignment__questions').get(id=submission_id)
    except StudentSubmission.DoesNotExist:
        logger.error('Submission %s not found.', submission_id)
        return

    assignment = submission.assignment

    try:
        all_page_texts = {}

        # Step 1 & 2: Download + OCR
        for question in assignment.questions.all():
            pages = SubmissionPage.objects.filter(
                submission=submission, question=question
            ).order_by('page_number')

            image_bytes_list = []
            for page in pages:
                try:
                    img_bytes = download_file_from_gcs(page.gcs_path)
                    image_bytes_list.append(img_bytes)
                except Exception as exc:
                    logger.error('GCS download failed for page %s: %s', page.id, exc)

            if image_bytes_list:
                ocr_result = extract_text_from_multiple_images(image_bytes_list)
                ExtractedText.objects.update_or_create(
                    submission=submission,
                    question=question,
                    defaults={
                        'raw_text': ocr_result['text'],
                        'ocr_confidence': ocr_result['confidence'],
                    },
                )
                all_page_texts[str(question.id)] = ocr_result['text']
            else:
                all_page_texts[str(question.id)] = ''

        # Step 3: AI Evaluation
        total_score = Decimal('0')
        for question in assignment.questions.all():
            answer_text = all_page_texts.get(str(question.id), '')
            result = evaluate_answer(
                question_text=question.question_text,
                student_answer=answer_text,
                max_marks=question.marks,
                evaluation_matrix=assignment.evaluation_matrix,
                ai_model=assignment.ai_model,
            )
            score = Decimal(str(result['score']))
            EvaluationResult.objects.update_or_create(
                submission=submission,
                question=question,
                defaults={
                    'score': score,
                    'score_breakdown': result.get('score_breakdown', {}),
                    'covered_points': result.get('covered_points', []),
                    'missing_points': result.get('missing_points', []),
                    'ai_feedback': result.get('feedback', ''),
                    'ai_model_used': assignment.ai_model,
                },
            )
            total_score += score

        # Step 4: Plagiarism Detection
        flagged = False
        student_name = submission.student.full_name
        page_texts_flat = list(all_page_texts.values())

        if check_name_on_pages(page_texts_flat, student_name):
            PlagiarismFlag.objects.get_or_create(
                submission=submission,
                flag_type=PlagiarismFlag.FlagType.NAME_MISMATCH,
                defaults={
                    'details': f'Name "{student_name}" not found in first 3 words of any page.',
                },
            )
            flagged = True

        for question in assignment.questions.all():
            current_text = all_page_texts.get(str(question.id), '')
            if not current_text.strip():
                continue
            pairs = check_cross_student_plagiarism(
                str(submission.id), str(question.id), current_text
            )
            for pair in pairs:
                PlagiarismFlag.objects.get_or_create(
                    submission=submission,
                    flag_type=PlagiarismFlag.FlagType.CROSS_SIMILARITY,
                    question=question,
                    similar_to_submission_id=pair['other_submission_id'],
                    defaults={
                        'similarity_score': pair['similarity_score'],
                        'details': f"Similarity of {pair['similarity_score']:.1%} detected.",
                    },
                )
                try:
                    other = StudentSubmission.objects.get(id=pair['other_submission_id'])
                    other.is_plagiarised = True
                    other.status = StudentSubmission.Status.FLAGGED
                    other.save(update_fields=['is_plagiarised', 'status'])
                except StudentSubmission.DoesNotExist:
                    pass
                flagged = True

        # Step 5: Finalise
        submission.total_score = total_score
        submission.is_plagiarised = flagged
        submission.status = (
            StudentSubmission.Status.FLAGGED if flagged
            else StudentSubmission.Status.EVALUATED
        )
        submission.save(update_fields=['total_score', 'is_plagiarised', 'status'])
        logger.info('Submission %s done. Score=%s, Flagged=%s', submission_id, total_score, flagged)

    except Exception as exc:
        logger.exception('Submission processing failed for %s: %s', submission_id, exc)
        try:
            submission.status = StudentSubmission.Status.ERROR
            submission.save(update_fields=['status'])
        except Exception:
            pass
        raise self.retry(exc=exc)
