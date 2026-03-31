class UserRole:
    ADMIN = "admin"
    GUIDE = "guide"
    STUDENT = "student"
    CHOICES = [
        (ADMIN, "Admin"),
        (GUIDE, "Guide"),
        (STUDENT, "Student"),
    ]


class OrgPlan:
    FREE = "free"
    PRO = "pro"
    ENTERPRISE = "enterprise"
    CHOICES = [
        (FREE, "Free"),
        (PRO, "Pro"),
        (ENTERPRISE, "Enterprise"),
    ]


class InviteTokenTTL:
    SECONDS = 60 * 60 * 72   # 72 hours


class OTPConfig:
    TTL_SECONDS = 600          # 10 minutes
    MAX_ATTEMPTS = 3
    DIGITS = 6


class FileUpload:
    MAX_SIZE_BYTES = 50 * 1024 * 1024   # 50 MB
    ALLOWED_MATERIAL_TYPES = {
        "application/pdf": "pdf",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
        "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
        "application/msword": "docx",
    }
    MAX_SUBMISSION_PAGES = 3


class AssignmentConfig:
    DEFAULT_EVALUATION_MATRIX = {
        'Relevance': 50,
        'Grammar': 10,
        'Size': 30,
        'Uniqueness': 10,
    }
    MAX_PAGES_PER_QUESTION = 3
    MAX_QUESTIONS_PER_ASSIGNMENT = 20
    AI_MODEL_CHOICES = [
        ('gemini', 'Google Gemini 2.0 Flash'),
        ('groq', 'Groq — Llama 3.3-70B'),
        ('deepseek', 'DeepSeek Chat'),
    ]


class PlagiarismConfig:
    SIMILARITY_LOW = 0.80
    SIMILARITY_HIGH = 0.95


class ProctorConfig:
    CALIBRATION_FRAMES = 30
    GAZE_DEVIATION_THRESHOLD = 0.15
    MOTION_THRESHOLD = 5000
    TALKING_FRAME_COUNT = 3          # frames with mouth open = talking violation
    PHONE_CLASS_ID = 67              # COCO class for cell phone
    FACE_CONF_THRESHOLD = 0.6
    YOLO_CONF_THRESHOLD = 0.5
    YOLO_NMS_THRESHOLD = 0.4
