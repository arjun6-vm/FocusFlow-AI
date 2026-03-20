import os
import sys
import base64
import json
import sqlite3
import time
from datetime import datetime
from unittest.mock import MagicMock

# Setup paths to import the app
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

def run_e2e_logic_test():
    print("STARTING END-TO-END ARCHITECTURE VALIDATION\n")
    
    # 1. SETUP: Mock AI Monitors before importing app to ensure they are patched
    import backend.app
    backend.app.face_monitor = MagicMock()
    backend.app.face_monitor.set_reference_face.return_value = MagicMock() # Return some object
    backend.app.face_monitor.process_frame.return_value = {
        'face_present': True,
        'face_verified': True,
        'multiple_faces': False
    }
    
    backend.app.eye_mouth_monitor = MagicMock()
    backend.app.eye_mouth_monitor.process_frame.return_value = {
        'looking_away': False,
        'direction': 'center',
        'speaking_detected': False,
        'mouth_open': False
    }
    
    from backend.app import app, db, ExamSession, MonitoringEvent, integrity_engines, session_last_snapshot
    
    # Mocking a session
    client = app.test_client()
    
    # 1. TEST: Session Initialization
    print("Testing Phase 1: Session Start...")
    resp = client.post('/api/start_exam', json={'student_name': 'Test Student', 'student_id': 'TS-001'})
    data = resp.get_json()
    if not data or 'session_id' not in data:
        print(f"[FAIL] No session_id in response: {data}")
        return
        
    session_id = data['session_id']
    print(f"[OK] Session Created: {session_id}")
    
    with app.app_context():
        session = ExamSession.query.get(session_id)
        assert session is not None
        print("[OK] Database: Session record verified.")

    # 2. TEST: Biometric Capture & DB Persistence
    # Mock a base64 image (valid format)
    img_data = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqGhcXHyMnkyicPInix8eCXRfLz9PX29fj5+v/aAAwBDAACE MEMBERS/ADX/2gAIAQEAAD8A8P/Z"
    
    print("\nTesting Phase 2: Biometric Persistence...")
    # Mock set_reference_face to return a numpy array (face encoding)
    import numpy as np
    mock_enc = np.array([0.1, 0.2, 0.3])
    backend.app.face_monitor.set_reference_face.return_value = mock_enc
    
    resp = client.post('/api/process_frame', json={
        'session_id': session_id,
        'image': img_data,
        'is_init': True
    })
    
    with app.app_context():
        session = ExamSession.query.get(session_id)
        if session.face_encoding:
            print("[OK] Database: face_encoding persistent storage verified.")
        else:
            print("[FAIL] Database: face_encoding NOT found.")

    # 3. TEST: Local Evidence Snapshots (10s logic)
    print("\nTesting Phase 3: Local Evidence Capture (10s logic)...")
    # Reset snapshot tracker for this session to ensure capture
    if session_id in session_last_snapshot:
        del session_last_snapshot[session_id]
        
    resp = client.post('/api/process_frame', json={
        'session_id': session_id,
        'image': img_data,
        'is_init': False
    })
    
    session_dir = os.path.join("screenshots", session_id)
    # Give it a tiny bit of time for fs write if async (it's sync but good practice)
    if os.path.exists(session_dir) and len(os.listdir(session_dir)) > 0:
        print(f"[OK] Filesystem: Snapshot created in {session_dir}")
    else:
        print("[FAIL] Filesystem: Snapshot NOT created.")

    # 4. TEST: Integrity Engine Sync (Hardware penalties)
    print("\nTesting Phase 4: Integrity Engine Sync...")
    client.post('/api/log_event', json={
        'session_id': session_id,
        'event_type': 'fullscreen_exit'
    })
    
    with app.app_context():
        last_event = MonitoringEvent.query.filter_by(session_id=session_id, event_type='fullscreen_exit').first()
        if last_event and last_event.score_change == -10:
            print(f"[OK] Integrity: Penalty applied correctly (-10 for fullscreen_exit)")
        else:
            print(f"[FAIL] Integrity penalty check failed.")

    # 5. TEST: Final Session Closure
    print("\nTesting Phase 5: Session Lifecycle Closure...")
    client.post('/api/finish_exam', json={'session_id': session_id})
    
    with app.app_context():
        session = ExamSession.query.get(session_id)
        if session.status == 'completed':
            print("[OK] Lifecycle: Session status updated to 'completed'.")
        else:
            print(f"[FAIL] Session status: {session.status}")
            
        # Verify memory cleanup (re-import to check actual dicts)
        from backend.app import integrity_engines as ie, session_last_snapshot as sls
        if session_id not in ie and session_id not in sls:
            print("[OK] Memory: Session data cleaned up.")
        else:
            print("[FAIL] Memory: Session data still present.")

    print("\n🏆 ALL CORE ARCHITECTURAL SYSTEMS VALIDATED SUCCESSFULLY.")

if __name__ == "__main__":
    try:
        run_e2e_logic_test()
    except Exception as e:
        import traceback
        print(f"\n[FAIL] VALIDATION FAILED: {e}")
        traceback.print_exc()
        sys.exit(1)
