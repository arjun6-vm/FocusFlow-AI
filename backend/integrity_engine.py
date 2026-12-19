import time
import json

class IntegrityEngine:
    def __init__(self):
        self.score = 100.0
        self.event_counts = {
            'looking_away': 0,
            'mismatch': 0,
            'missing': 0,
            'multi': 0,
            'voice_detected': 0
        }
        self.last_update = time.time()
        
        # Deduction config
        self.penalties = {
            'looking_away': -1.0, # Reduced from -2.0
            'mismatch': -3.0,      # Reduced from -5.0
            'missing': -2.0,       # Reduced from -5.0
            'multi': -5.0,         # Reduced from -10.0
            'voice_detected': -2.0, # Reduced from -3.0
            'tab_switch': -5.0,
            'app_switch': -5.0,
            'fullscreen_exit': -3.0
        }

    def process_telemetry(self, data):
        """
        Processes telemetry data and updates the integrity score.
        data: {
            'ai_data': {
                'face_present': bool,
                'face_verified': bool,
                'multi_face': bool,
                'looking_away': bool,
                'speaking_detected': bool
            }
        }
        """
        # Support namespaced ai_data from new ProctoringEngine
        ai_data = data.get('ai_data', data)
        
        # 1. Presence / Verification
        if not ai_data.get('face_present', True):
            self._apply_penalty('missing')
        elif not ai_data.get('face_verified', True):
            self._apply_penalty('mismatch')
        
        # 2. Multi-face
        if ai_data.get('multi_face', False):
            self._apply_penalty('multi')
            
        # 3. Gaze
        if ai_data.get('looking_away', False):
            self._apply_penalty('looking_away')
            
        # 4. Voice
        if ai_data.get('speaking_detected', False):
            self._apply_penalty('voice_detected')

        self.last_update = time.time()
        return {
            'score': round(self.score, 1),
            'events': self.event_counts
        }

    def _apply_penalty(self, event_type):
        penalty = self.penalties.get(event_type, 0)
        self.score = max(0.0, self.score + penalty)
        self.event_counts[event_type] += 1

    def get_status(self):
        return {
            'score': round(self.score, 1),
            'events': self.event_counts,
            'is_stale': (time.time() - self.last_update) > 30
        }
