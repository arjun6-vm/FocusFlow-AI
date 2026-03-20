from flask_sqlalchemy import SQLAlchemy
from datetime import datetime

db = SQLAlchemy()

class ExamSession(db.Model):
    id = db.Column(db.String(36), primary_key=True)
    student_name = db.Column(db.String(100), nullable=False)
    student_id = db.Column(db.String(50), nullable=True) # Added field
    start_time = db.Column(db.DateTime, default=datetime.now)
    end_time = db.Column(db.DateTime, nullable=True)
    integrity_score = db.Column(db.Integer, default=100)
    status = db.Column(db.String(20), default='active') # active, completed, flagged
    face_encoding = db.Column(db.Text, nullable=True) # JSON string of encoding

class MonitoringEvent(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    session_id = db.Column(db.String(36), db.ForeignKey('exam_session.id'), nullable=False)
    timestamp = db.Column(db.DateTime, default=datetime.now)
    event_type = db.Column(db.String(50), nullable=False)
    score_change = db.Column(db.Integer, default=0)
    current_score = db.Column(db.Integer)
    evidence_path = db.Column(db.String(200), nullable=True) # for screenshots

class Student(db.Model):
    student_id = db.Column(db.String(50), primary_key=True)
    name = db.Column(db.String(100), nullable=False)
    password_hash = db.Column(db.String(128), nullable=False)
    photo_path = db.Column(db.String(200), nullable=True)
    id_photo_path = db.Column(db.String(200), nullable=True)
    registration_status = db.Column(db.String(20), default='pending') # pending, approved, rejected
    face_encoding = db.Column(db.Text, nullable=True) # JSON string of registered face

class SystemSetting(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    registration_enabled = db.Column(db.Boolean, default=True)
    exam_start = db.Column(db.DateTime, nullable=True)
    exam_end = db.Column(db.DateTime, nullable=True)
