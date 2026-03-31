# Automated Learning Management System (ALMS) — Complete Product & Technical Report

**Author:** Suyash Vishwas Jadhav  
**Document Type:** Full System Design, Feature Specification & Technical Blueprint  
**Tech Stack:** Django · React · PostgreSQL · Google Cloud Platform

---

## 1. Executive Summary
The Automated Learning Management System (ALMS) is an enterprise-grade, AI-powered web application designed to digitise and automate the complete lifecycle of academic management — from onboarding an organisation and its members, to evaluating handwritten assignments, conducting AI-proctored examinations, and providing real-time performance analytics. The platform is built around three distinct user roles — Admin, Guide (Teacher/Instructor), and Student — each with a dedicated, role-specific interface and permission scope. The system eliminates the manual effort of grading, scheduling, communication, and integrity monitoring, replacing it with intelligent, automated pipelines backed by state-of-the-art AI models.

---

## 2. System Architecture Overview
The platform follows a clean separation of concerns:

```mermaid
graph TD
    subgraph Frontend
        React[React.js SPA]
        Tailwind[Tailwind CSS]
        SocketIO_Client[Socket.IO Client]
    end

    subgraph Backend
        Django[Django REST Framework]
        SocketIO_Server[Socket.IO Server]
        Celery[Celery Task Queue]
    end

    subgraph "AI & ML Layer"
        Vision[Google Cloud Vision OCR]
        Gemini[Gemini 2.5 Flash]
        Groq[Groq / Llama 3]
        Proctor[OpenCV / YOLOv3 / Dlib]
        RAG[FAISS / Sentence Transformers]
    end

    subgraph "Storage & Infrastructure"
        PG[PostgreSQL]
        GCS[Google Cloud Storage]
        GCR[Google Cloud Run]
    end

    React <--> Django
    React <--> SocketIO_Server
    Django <--> PG
    Django <--> Vision
    Django <--> Gemini
    Django <--> Groq
    Django <--> GCS
    Django <--> Proctor
    Django <--> RAG
```

- **Frontend:** React.js — a fully component-driven, Single Page Application (SPA). The UI is divided into pre-login components (public-facing pages) and post-login components (role-specific dashboards), with strict route guarding to prevent unauthorised access.
- **Backend:** Django with Django REST Framework — exposing secure, versioned API endpoints consumed by the React frontend. Follows RESTful principles with JWT-based authentication.
- **Database:** PostgreSQL — a robust relational database handling complex relational data such as organisation structures, course-student-guide mappings, assignment submissions, test records, proctoring analytics, and messaging threads.
- **Authentication:** Google OAuth 2.0 for seamless identity verification, combined with session-based security, device fingerprinting, and login-event email alerts.
- **AI Layer:** Google Cloud Vision API (OCR for handwritten assignments), Google Gemini / Groq (Llama) / DeepSeek (evaluation and content generation), FAISS vector store with Sentence Transformers (RAG-based document Q&A), YOLOv3 (object detection during proctoring), Dlib (facial landmarking), ResNet-10 SSD (face detection).
- **File Storage:** Google Cloud Storage (GCS) for secure storage of uploaded materials, assignment images, proctoring evidence screenshots, and exported reports.
- **Infrastructure:** Docker-containerised, deployed on Google Cloud Run with Cloud SQL (managed PostgreSQL) and Secret Manager for credentials.

### 2.1 AI Evaluation Workflow
```mermaid
graph TD
    Start[User Submits Handwritten Assignment] --> OCR[Google Cloud Vision OCR]
    OCR --> Text[Extracted Plain Text]
    Text --> Prompt[Gemini 1.5 Flash / Groq Prompt Construction]
    Prompt --> Criteria[Evaluation Criteria: Relevance, Grammar, Size, Uniqueness]
    Criteria --> LLM[AI Model processes Content]
    LLM --> Report[Detailed AI Evaluation Report & Scores]
    Report --> Marks[Marks visibility managed by Guide]
```

### 2.2 Database Relationship Model
```mermaid
erDiagram
    ORGANIZATION ||--o{ USER : contains
    ORGANIZATION ||--o{ COURSE : owns
    USER ||--o{ COURSE : "assigned as Guide/Student"
    COURSE ||--o{ MATERIAL : includes
    COURSE ||--o{ ASSIGNMENT : includes
    ASSIGNMENT ||--o{ SUBMISSION : has
    SUBMISSION ||--|| AI_REPORT : "evaluated by"
    COURSE ||--o{ TEST : has
    TEST ||--o{ PROCTOR_LOG : "generates during execution"
```

### 2.3 Cloud Deployment Architecture
```mermaid
graph LR
    User((User)) --> DNS[Cloud DNS]
    DNS --> LB[Cloud Load Balancer]
    LB --> Frontend[GCS Bucket - React Static Content]
    LB --> Backend[Cloud Run - Django Backend]
    Backend --> DB[(Cloud SQL - PostgreSQL)]
    Backend --> Storage[Google Cloud Storage]
    Backend --> Secret[Secret Manager]
    Backend --> AIStack[AI APIs - Vision/Gemini/Groq]
```


---

## 3. User Journey & Workflow

```mermaid
sequenceDiagram
    participant A as Admin
    participant G as Guide
    participant S as Student
    participant AI as AI Engine

    A->>G: Invite Guide (Email)
    A->>S: Invite Student (Email)
    G->>G: Complete Profile
    S->>S: Complete Profile
    A->>G: Assign Course
    A->>S: Enroll in Course
    
    G->>S: Post Assignment/Material
    S->>AI: Submit Handwritten Assignment
    AI->>G: OCR & AI Evaluation Report
    G->>S: Marks Visibility Enabled
    
    G->>S: Launch Proctor Test
    S->>AI: Start AI Surveillance
    AI->>S: Real-time Violation Alerts
    AI->>G: Comprehensive Proctoring Report
```

---

## 4. The AI Proctoring Pipeline

```mermaid
graph LR
    Video[Webcam Stream] --> Face[Face Detection ResNet-10]
    Video --> Landmarks[Dlib 68-Point Landmarks]
    Video --> Objects[YOLOv3 Object Detection]
    Video --> Motion[MOG2 Motion Detection]
    
    Landmarks --> Gaze[Gaze & Eye Tracking]
    Landmarks --> Mouth[Mouth/Speech Detection]
    
    Audio[Microphone Stream] --> Speech[Google Speech Recognition]
    Speech --> NLK[NLTK Analysis]
    
    Face --> Spoof[YCrCb/LUV Liveness Check]
    
    Tab[Browser API] --> Switch[Window/Tab Switch Detection]
    
    Gaze --> Violation[Violation Log & Evidence]
    Mouth --> Violation
    Objects --> Violation
    Motion --> Violation
    Speech --> Violation
    Spoof --> Violation
    Switch --> Violation
```

---

## 5. Detailed Technical Features

### 5.1 Organisation Setup & Management (Admin)
- **Sign-Up Flow:** Secure, two-step flow with Google OAuth 2.0 identity verification.
- **Organisation Creation:** Granting registering user the Admin role automatically.
- **Manage Guides & Students:** Manual addition or bulk upload via CSV with custom columns support.
- **Course Management:** Enrolling students and assigning instructors based on organisation-wide lists.
- **Real-time Messaging:** Internal communication hub powered by Socket.IO for immediate interaction.

### 5.2 Assignment & Material Management (Guide)
- **AI Evaluation Matrix:** Guides can configure weights for Relevance, Grammar, Size, and Uniqueness.
- **OCR Engine:** Google Cloud Vision API for ultra-accurate handwritten text extraction.
- **Plagiarism Detection:** Multi-layer checks including cross-student similarity and name verification flags.
- **RAG-based Materials:** AI assistant for students based on uploaded PDF/Word/Excel materials using FAISS and Gemini Embeddings.

### 5.3 AI Proctoring System
- **Surveillance Modules:** ResNet-10 SSD for face detection, YOLOv3 for mobile phones, Dlib for gaze/pose/mouth tracking.
- **Liveness Detection:** Histogram analysis in YCrCb/LUV color spaces to prevent spoofing with photos/screens.
- **Evidence Collection:** Event-based screenshot capture triggered only by violations for privacy-conscious auditing.
- **Analytics Dashboard:** Detailed behavior reports correlating scores with integrity violations.

### 5.4 Test Generation & Delivery
- **MCQ & Subjective Generation:** AI-powered creation based on custom topics or uploaded documents.
- **Proctor Mode vs Normal Mode:** Flexible test delivery options tailored to examination stakes.

---

## 6. Technology Reference

| Layer | Technology |
|---|---|
| **Frontend** | React, Tailwind CSS, Socket.IO Client, Chart.js |
| **Backend** | Django, Django REST Framework, Django Channels |
| **Database** | PostgreSQL |
| **AI (OCR)** | Google Cloud Vision API |
| **AI (LLM)** | Google Gemini 2.5 Flash, Groq (Llama 3.3), DeepSeek |
| **Proctoring** | OpenCV, YOLOv3, Dlib (68-point landmarks) |
| **RAG** | FAISS, Sentence Transformers, Gemini Embeddings |
| **Security** | Google OAuth 2.0, JWT, Bcrypt, Fernet Encryption |
| **Deployment** | Docker, Google Cloud Run, GCS, Cloud SQL |

---

## 7. Folder Structure
```bash
/alms
├── backend/            # Django REST Framework backend
│   ├── apps/           # Authentication, Courses, Proctoring, etc.
│   ├── core/           # Routing and settings
│   └── utils/          # AI clients (Gemini, Groq), email utils
├── frontend/           # React.js SPA
│   ├── src/pages/      # Role-based dashboard pages
│   ├── src/components/ # Pre-login & post-login components
│   └── src/services/   # API call abstractions
└── .git/               # Git repository configuration
```

---

## 8. Development Roadmap
The project is built through structured phases, from initial boilerplate and OAuth setup to the complex proctoring engine and final GCP deployment. Each phase is independently testable and ensures a solid foundation for the next layer of complexity.

---

## 9. Contributors

- **Suyash Vishwas Jadhav**  
  [<suyashvishwasjadhav@gmail.com>](mailto:suyashvishwasjadhav@gmail.com)  
  GitHub: [suyashvishwasjadhav](https://github.com/suyashvishwasjadhav)

---
*Developed as a high-performance, AI-integrated educational solution.*
