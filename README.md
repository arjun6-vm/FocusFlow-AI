# FocusFlow AI: Hybrid Intelligent Proctoring & Integrity Solution

FocusFlow AI is a state-of-the-art, Proof of Concept (PoC) proctoring system that combines browser-side AI detection with a secure forensic audit backend. It ensures high academic integrity through continuous monitoring, behavioral analysis, and automated violation flagging.

## 🚀 The Dual-Portal Ecosystem

### 🎓 1. Student Portal (The Exam Interface)
The student experience is centered around a secure, distraction-free environment:
- **Biometric System Check**: Before starting, students pass a 2-step verification (Face & Voice) to ensure the person taking the exam is the one registered.
- **AI Focus Guide (Nova)**: An interactive AI personality that guides the student and alerts them to focus issues.
- **Integrity Score Meter**: A live, 0–100% score that provides immediate feedback on compliance.
- **Protocol Enforcer**: Automatic locking into Fullscreen mode with severe penalties for unauthorized exits or tab switching.

### 🛡️ 2. Examiner Portal (The Admin Dashboard)
A powerful command center for instructors to manage and audit exams:
- **Live Monitoring Metrics**: View real-time integrity scores and trust status for all active students.
- **Student Approval System**: Review registration data and approve or reject students before they can enter an exam.
- **Forensic Evidence Audit**: Access an archive of screenshots captured every 10 seconds for each student, providing visual "proof" of focus or violation.
- **Detailed Incident Logs**: Review exact timestamps for every violation (Looked Away, Voice Detected, Multi-Face, etc.).

---

## 🤖 Meet Nova: Your AI Focus Guide
**Nova** is the integrated AI assistant that lives in the exam window.
*   **Active Monitoring**: She watches for distractions like looking away or speaking.
*   **Visual States**: Her eyes change color based on environment security (Amber for warnings, Green for success).
*   **Critical Alerts**: For major violations (like switching tabs), Nova triggers a **Critical Integrity Alert** that stops the exam until the student returns to focus.

## ⚠️ The Integrity Scoring & Warning System
FocusFlow AI calculates integrity using a precise penalty-based model:
- **Gaze Deviation**: Detects when eyes or head turn away for more than 1.5 seconds.
- **Multiple Faces**: Flags the presence of any additional person in the room.
- **Human Speech**: Uses Silero VAD to detect conversation while ignoring background white noise.
- **Tab Switching & Navigation**: Instant reduction in score and specialized "Integrity Alert" popup.

---

## 🛠️ Performance-Optimized Tech Stack

### Frontend (Browser AI)
- **Face-api.js**: Real-time face detection, landmarks, and identity matching.
- **Silero VAD (ONNX)**: Human voice activity detection running on WebAssembly (WASM).
- **LightGaze (Custom Logic)**: Minimalist gaze estimation using high-precision landmark mapping.

### Backend (Server & Data)
- **Python (Flask)**: Secure API for telemetry processing and screenshot storage.
- **SQLAlchemy (SQLite)**: Consolidated database for student records and audit history.
- **MediaPipe & OpenCV**: Fallback image analysis and biometric registration verification.

## 📥 Getting Started

### 1. Installation
Ensure you have Python 3.8+ installed:
```bash
pip install -r requirements.txt
```

### 2. Run the Server
```bash
python backend/app.py
```
*Port 5001 will be active.*

### 3. Usage
- Open `frontend/index.html` to access the main landing page.
- Register as a student to see the **Biometric System Check** in action.
- Log in as a student to try the **Active Exam Monitoring** with Nova.
- Access the **Examiner Dashboard** from the homepage to review audit logs.

---
*Developed for excellence in high-integrity online assessment.*

---

## 🌐 Live Deployment & Upgraded Features

- **Live App**: https://focusflow-ai-olcz.onrender.com/
- **Docker & Gunicorn Ready**: Configured with `Dockerfile`, `.dockerignore`, and `render.yaml` (`gunicorn -w 1 --threads 8`).
- **Live Screen Monitoring**: Examiners can click any student in **Live Monitoring** to view their live screen-share stream (`/api/live_frame` & `/api/admin/live_frame/<session_id>`) and real-time integrity score.
- **Re-Entry Permission Workflow**: Students who exit/complete an exam cannot re-enter unless they send a re-entry request (`/api/request_reentry`) and the examiner approves it (`/api/admin/reentry`), resuming from their previous integrity score.
- **Downloadable HTML Behavior Reports**: Examiners can export self-contained HTML reports (`/api/admin/report/<session_id>`) with full violation timelines and embedded forensic screenshots.
- **Exam Schedule & Deadline Enforcement**: Enforces `exam_start` and `exam_end` configured in the Examiner Control Panel.
