import sys
import os
import uuid
import base64
import cv2
import numpy as np
import mediapipe as mp

# Add project root and backend dir to path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from flask import Flask, request, jsonify, send_from_directory, render_template
from flask_sqlalchemy import SQLAlchemy
from datetime import datetime
import json

from database.models import db, ExamSession, MonitoringEvent, Student, SystemSetting
from integrity_engine import IntegrityEngine

from typing import Dict, Any, Optional

app = Flask(__name__)

# Absolute paths
BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
FRONTEND_DIR = os.path.abspath(os.path.join(BASE_DIR, 'frontend'))
DATABASE_DIR = os.path.abspath(os.path.join(BASE_DIR, 'database'))
SCREENSHOTS_DIR = os.path.join(BASE_DIR, "screenshots")
REGISTERED_STUDENTS_DIR = os.path.join(BASE_DIR, 'backend', 'registered_students')

# Global in-memory storage for active integrity engines
integrity_engines = {}

app.config['SQLALCHEMY_DATABASE_URI'] = f'sqlite:///{os.path.join(DATABASE_DIR, "exam_system_v2.db")}'
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False

db.init_app(app)

# Create directories if they don't exist
print(f"DEBUG: Screenshot directory: {SCREENSHOTS_DIR}")
os.makedirs(SCREENSHOTS_DIR, exist_ok=True)
os.makedirs(DATABASE_DIR, exist_ok=True)
os.makedirs(REGISTERED_STUDENTS_DIR, exist_ok=True)

# --- Backend MediaPipe Initialization ---
face_mesh = None
if hasattr(mp, 'solutions') and hasattr(mp.solutions, 'face_mesh'):
    mp_face_mesh = mp.solutions.face_mesh
    face_mesh = mp_face_mesh.FaceMesh(
        static_image_mode=True,
        max_num_faces=1,
        refine_landmarks=True,
        min_detection_confidence=0.5
    )

def extract_landmarks_backend(image_b64):
    if face_mesh is None:
        print("Backend AI Warning: MediaPipe FaceMesh is unavailable in this mediapipe version.")
        return None
    try:
        # Decode Image
        encoded_data = image_b64.split(',')[1]
        nparr = np.frombuffer(base64.b64decode(encoded_data), np.uint8)
        img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        results = face_mesh.process(cv2.cvtColor(img, cv2.COLOR_BGR2RGB))
        
        if not results.multi_face_landmarks:
            return None
            
        # Just return the raw landmarks list (simplified)
        landmarks = []
        for lm in results.multi_face_landmarks[0].landmark:
            landmarks.append({'x': lm.x, 'y': lm.y, 'z': lm.z})
        return landmarks
    except Exception as e:
        print(f"Backend AI Error: {e}")
        return None

with app.app_context():
    db.create_all()
    # Initialize default settings if missing
    if not SystemSetting.query.first():
        default_setting = SystemSetting()
        default_setting.registration_enabled = True
        db.session.add(default_setting)
        db.session.commit()

@app.route('/api/ping', methods=['GET'])
def ping():
    return jsonify({'status': 'online'})

@app.route('/api/register', methods=['POST'])
def register():
    data = request.json
    student_id = data.get('student_id', '').strip()
    name = data.get('name', '').strip()
    password = data.get('password', '').strip()
    face_geometry = data.get('face_geometry') # MediaPipe geometry ratios
    image_b64 = data.get('image')

    if not student_id or not name or not password or not image_b64:
        return jsonify({'error': 'Missing required fields (ID, Name, Pass, Image)'}), 400

    # If frontend AI failed, try backend extraction
    if not face_geometry:
        print("Frontend AI failed. Attempting Backend Extraction...")
        face_geometry = extract_landmarks_backend(image_b64)
    
    if not face_geometry:
        return jsonify({'error': 'Face not detected. Please look clearly at the camera.'}), 400

    settings = SystemSetting.query.first()
    if settings and not settings.registration_enabled:
        return jsonify({'error': 'Registration is currently closed by the administrator.'}), 403

    if Student.query.get(student_id):
        return jsonify({'error': 'Student ID already registered'}), 400

    try:
        # Save photo purely for admin dashboard review
        photo_path = None
        if image_b64:
            header, encoded = image_b64.split(",", 1)
            img_bytes = base64.b64decode(encoded)
            photo_filename = f"{student_id}_ref.jpg"
            photo_path = os.path.join(REGISTERED_STUDENTS_DIR, photo_filename)
            with open(photo_path, 'wb') as f:
                f.write(img_bytes)

        new_student = Student()
        new_student.student_id = student_id
        new_student.name = name
        new_student.password_hash = password
        new_student.photo_path = photo_path
        new_student.registration_status = 'approved'
        new_student.face_encoding = json.dumps(face_geometry) if face_geometry else None
        db.session.add(new_student)
        db.session.commit()
        return jsonify({'status': 'success', 'message': 'Registration successful.'})
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/start_exam', methods=['POST'])
def start_exam():
    data = request.json
    student_id = data.get('student_id', '').strip()
    password = data.get('password', '').strip()
    
    student = Student.query.get(student_id)
    print(f"LOGIN ATTEMPT: ID={student_id} | Student Found={bool(student)} | Password Match={student.password_hash == password if student else 'N/A'}")
    if not student or student.password_hash != password:
        return jsonify({'error': 'Invalid Student ID or Password'}), 401
    
    if student.registration_status != 'approved':
        return jsonify({'error': 'Registration not yet approved.'}), 403

    # Enforce one-time exam attendance unless admin approved re-entry
    existing_session = ExamSession.query.filter_by(student_id=student_id).order_by(ExamSession.start_time.desc()).first()
    if existing_session:
        if existing_session.status == 'reentry_approved':
            existing_session.status = 'active'
            existing_session.end_time = None
            db.session.commit()
            return jsonify({
                'session_id': existing_session.id,
                'student_name': student.name,
                'integrity_score': existing_session.integrity_score,
                'face_geometry': json.loads(student.face_encoding) if student.face_encoding else None
            })
        else:
            return jsonify({
                'error': 'You have already attended or left this examination. Request re-entry permission from the administrator.',
                'reentry_required': True,
                'student_id': student_id
            }), 403

    # Check Exam Timing Enforcement
    settings = SystemSetting.query.first()
    if settings:
        now = datetime.now()
        if settings.exam_start and now < settings.exam_start:
            return jsonify({'error': f'The exam has not yet started. Scheduled start: {settings.exam_start.strftime("%Y-%m-%d %H:%M UTC")}'}), 403
        if settings.exam_end and now > settings.exam_end:
            return jsonify({'error': 'The exam has already ended.'}), 403

    session_id = str(uuid.uuid4())
    new_session = ExamSession()
    new_session.id = session_id
    new_session.student_name = student.name
    new_session.student_id = student_id
    db.session.add(new_session)
    db.session.commit()
    
    # Initialize integrity engine for this session
    integrity_engines[session_id] = IntegrityEngine()

    # Send the MediaPipe geometry BACK to the browser so ProctorAI can verify locally
    return jsonify({
        'session_id': session_id,
        'student_name': student.name,
        'face_geometry': json.loads(student.face_encoding) if student.face_encoding else None
    })

@app.route('/api/telemetry', methods=['POST'])
def telemetry():
    data = request.json
    session_id = data.get('session_id')
    frontend_score = data.get('integrity_score', 100) # Score from the browser
    triggers = data.get('triggers', [])
    ai_data = data.get('ai_data', {})
    
    if not session_id:
        return jsonify({'error': 'No session context'}), 400
        
    session = ExamSession.query.get(session_id)
    if not session:
        return jsonify({'error': 'Session expired'}), 401

    event_type = data.get('event_type')
    if event_type in ('tab_switch', 'app_switch', 'fullscreen_exit'):
        penalty = 5 if event_type in ('tab_switch', 'app_switch') else 3
        session.integrity_score = max(0, (session.integrity_score or 100) - penalty)
        ev = MonitoringEvent()
        ev.session_id = session_id
        ev.event_type = event_type
        ev.score_change = -penalty
        ev.current_score = session.integrity_score
        db.session.add(ev)
        db.session.commit()
        return jsonify({'status': 'received', 'integrity_score': session.integrity_score})

    # Backend integrity engine processing (Dual AI Verification)
    if session_id not in integrity_engines:
        # This should ideally not happen if start_exam is called first
        integrity_engines[session_id] = IntegrityEngine()
        
    engine = integrity_engines[session_id]
    results = engine.process_telemetry(data)
    backend_score = results['score']
    events_summary = results['events']

    # Update session score - use the backend score as the ground truth if suspicious
    session.integrity_score = min(frontend_score, backend_score) # Take the lower score

    # Log events from both frontend and backend
    # Only include backend events that have actually occurred (deduplicated)
    be_triggers = [k for k, v in events_summary.items() if v > 0]
    all_events = list(set(triggers + be_triggers)) 
    
    for t in all_events:
        event = MonitoringEvent()
        event.session_id = session_id
        event.event_type = t
        event.current_score = session.integrity_score
        db.session.add(event)
    
    if session.integrity_score <= 0:
        session.status = 'terminated'
        
    db.session.commit()

    print(f"TELEMETRY: Session {session_id} | FE: {frontend_score} | BE: {backend_score} | Final: {session.integrity_score}")

    return jsonify({
        'status': 'received',
        'integrity_score': session.integrity_score
    })

@app.route('/api/finish_exam', methods=['POST'])
def finish_exam():
    data = request.json
    session_id = data.get('session_id')
    integrity_score = data.get('integrity_score')
    
    session = ExamSession.query.get(session_id)
    if session:
        session.status = 'completed'
        session.end_time = datetime.now()
        if integrity_score is not None:
            session.integrity_score = integrity_score
        db.session.commit()
        
        # Clean up the integrity engine for this session
        integrity_engines.pop(session_id, None)

        return jsonify({'success': True})
    return jsonify({'error': 'Session not found'}), 404

@app.route('/api/screenshot', methods=['POST'])
def save_screenshot():
    data = request.json
    image_b64 = data.get('image')
    session_id = data.get('session_id')
    
    if not all([image_b64, session_id]):
        return jsonify({'error': 'Missing image or session ID'}), 400
        
    try:
        header, encoded = image_b64.split(",", 1)
        img_bytes = base64.b64decode(encoded)
        
        session_dir = os.path.join(SCREENSHOTS_DIR, session_id)
        os.makedirs(session_dir, exist_ok=True)
        
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        filename = f"screenshot_{timestamp}.jpg"
        filepath = os.path.join(session_dir, filename)
        
        with open(filepath, 'wb') as f:
            f.write(img_bytes)
            
        print(f"SCREENSHOT SAVED: {filepath}")
        return jsonify({'success': True, 'path': filepath})
    except Exception as e:
        return jsonify({'error': str(e)}), 500


# --- Admin Dashboard Routes ---

@app.route('/api/admin/students', methods=['GET'])
def admin_students():
    try:
        students = Student.query.all()
        student_list = []
        for s in students:
            # Construct a relative URL for the photo
            photo_url = f"/backend/registered_students/{os.path.basename(s.photo_path)}" if s.photo_path else None
            student_list.append({
                'student_id': s.student_id,
                'name': s.name,
                'status': s.registration_status,
                'photo_url': photo_url
            })
        return jsonify({'students': student_list})
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/admin/sessions', methods=['GET'])
def admin_sessions():
    try:
        sessions = ExamSession.query.order_by(ExamSession.start_time.desc()).all()
        seen_students = set()
        session_list = []
        for sess in sessions:
            key = sess.student_id or sess.student_name or sess.id
            if key in seen_students:
                continue
            seen_students.add(key)
            events = MonitoringEvent.query.filter_by(session_id=sess.id).order_by(MonitoringEvent.timestamp.desc()).limit(10).all()
            session_list.append({
                'session_id': sess.id,
                'student_id': sess.student_id,
                'student_name': sess.student_name,
                'start_time': sess.start_time.isoformat() if sess.start_time else None,
                'end_time': sess.end_time.isoformat() if sess.end_time else None,
                'integrity_score': sess.integrity_score,
                'status': sess.status,
                'alerts': [
                    {
                        'event_type': ev.event_type,
                        'timestamp': ev.timestamp.strftime('%H:%M:%S') if ev.timestamp else '',
                        'score_change': ev.score_change,
                        'current_score': ev.current_score
                    }
                    for ev in events
                ]
            })
        return jsonify({'sessions': session_list})
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/admin/report/<session_id>', methods=['GET'])
def admin_session_report(session_id):
    sess = ExamSession.query.get(session_id)
    if not sess:
        return jsonify({'error': 'Session not found'}), 404
    events = MonitoringEvent.query.filter_by(session_id=session_id).order_by(MonitoringEvent.timestamp.asc()).all()
    snaps = []
    sess_dir = os.path.join(SCREENSHOTS_DIR, session_id)
    if os.path.isdir(sess_dir):
        for fname in sorted(os.listdir(sess_dir))[:20]:
            if fname.lower().endswith(('.jpg', '.jpeg', '.png')):
                fpath = os.path.join(sess_dir, fname)
                with open(fpath, 'rb') as f:
                    b64 = base64.b64encode(f.read()).decode('utf-8')
                snaps.append({'name': fname, 'data_url': f'data:image/jpeg;base64,{b64}'})
    return jsonify({
        'session_id': sess.id,
        'student_id': sess.student_id,
        'student_name': sess.student_name,
        'start_time': sess.start_time.isoformat() if sess.start_time else None,
        'end_time': sess.end_time.isoformat() if sess.end_time else None,
        'integrity_score': sess.integrity_score,
        'status': sess.status,
        'alerts': [
            {
                'event_type': ev.event_type,
                'timestamp': ev.timestamp.strftime('%Y-%m-%d %H:%M:%S') if ev.timestamp else '',
                'score_change': ev.score_change,
                'current_score': ev.current_score
            }
            for ev in events
        ],
        'screenshots': snaps
    })


@app.route('/api/admin/verify', methods=['POST'])
def admin_verify():
    data = request.json
    student_id = data.get('student_id')
    status = data.get('status') # approved, rejected, pending
    
    student = Student.query.get(student_id)
    if student:
        student.registration_status = status
        db.session.commit()
        return jsonify({'success': True})
    return jsonify({'error': 'Student not found'}), 404

@app.route('/api/admin/settings', methods=['GET', 'POST'])
def admin_settings():
    settings = SystemSetting.query.first()
    if request.method == 'GET':
        return jsonify({
            'registration_enabled': settings.registration_enabled,
            'exam_start': settings.exam_start.isoformat() if settings.exam_start else None,
            'exam_end': settings.exam_end.isoformat() if settings.exam_end else None
        })
    
    data = request.json
    settings.registration_enabled = data.get('registration_enabled', True)
    
    start_str = data.get('exam_start')
    end_str = data.get('exam_end')
    
    settings.exam_start = datetime.fromisoformat(start_str) if start_str else None
    settings.exam_end = datetime.fromisoformat(end_str) if end_str else None
    
    db.session.commit()
    return jsonify({'success': True})

@app.route('/api/admin/delete', methods=['POST'])
def admin_delete():
    data = request.json
    student_ids = data.get('student_ids', [])
    
    try:
        for sid in student_ids:
            student = Student.query.get(sid)
            if student:
                # Optional: Delete the photo file if it exists
                if student.photo_path and os.path.exists(student.photo_path):
                    try: os.remove(student.photo_path)
                    except: pass
                db.session.delete(student)
        db.session.commit()
        return jsonify({'success': True})
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/backend/registered_students/<path:filename>')
def serve_registered_photo(filename):
    return send_from_directory(REGISTERED_STUDENTS_DIR, filename)

@app.route('/admin')
@app.route('/admin.html')
def admin_page():
    return send_from_directory(FRONTEND_DIR, 'admin.html')

@app.route('/')
def index():
    return send_from_directory(FRONTEND_DIR, 'index.html')

@app.route('/<path:path>')
def static_files(path):
    return send_from_directory(FRONTEND_DIR, path)

@app.route('/student_login')
def student_login():
    return send_from_directory(FRONTEND_DIR, 'login.html')

@app.after_request
def add_header(response):
    response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
    response.headers["Pragma"] = "no-cache"
    response.headers["Expires"] = "0"
    return response

LIVE_FRAMES = {}

@app.route('/api/live_frame', methods=['POST'])
def upload_live_frame():
    data = request.json or {}
    session_id = data.get('session_id')
    image = data.get('image')
    if not session_id or not image:
        return jsonify({'error': 'Missing session_id or image'}), 400
    LIVE_FRAMES[session_id] = image
    return jsonify({'status': 'ok'})

@app.route('/api/admin/live_frame/<session_id>', methods=['GET'])
def get_live_frame(session_id):
    frame = LIVE_FRAMES.get(session_id)
    sess = ExamSession.query.get(session_id)
    return jsonify({
        'frame': frame,
        'integrity_score': sess.integrity_score if sess else None,
        'status': sess.status if sess else None
    }), 200

@app.route('/api/request_reentry', methods=['POST'])
def request_reentry():
    data = request.json or {}
    student_id = data.get('student_id', '').strip()
    sess = ExamSession.query.filter_by(student_id=student_id).order_by(ExamSession.start_time.desc()).first()
    if not sess:
        return jsonify({'error': 'No previous session found'}), 404
    sess.status = 'reentry_requested'
    db.session.commit()
    return jsonify({'status': 'requested', 'message': 'Re-entry request sent to administrator.'})

@app.route('/api/admin/reentry', methods=['POST'])
def admin_reentry():
    data = request.json or {}
    session_id = data.get('session_id')
    action = data.get('action') # 'approve' or 'decline'
    sess = ExamSession.query.get(session_id)
    if not sess:
        return jsonify({'error': 'Session not found'}), 404
    sess.status = 'reentry_approved' if action == 'approve' else 'reentry_declined'
    db.session.commit()
    return jsonify({'status': sess.status})

if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5001, use_reloader=False)
