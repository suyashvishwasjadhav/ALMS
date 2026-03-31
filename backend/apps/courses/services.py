from django.contrib.auth import get_user_model

User = get_user_model()


def can_create_course(organisation) -> tuple[bool, str]:
    """
    Returns (True, "") if the org has at least one active guide and one active student.
    Returns (False, reason_message) otherwise.
    """
    guide_count = organisation.members.filter(role='guide', is_active=True).count()
    if guide_count == 0:
        return False, 'Add at least one Guide before creating a course.'
    student_count = organisation.members.filter(role='student', is_active=True).count()
    if student_count == 0:
        return False, 'Add at least one Student before creating a course.'
    return True, ''
