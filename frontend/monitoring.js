window.sessionId = null;
window.stream = null;
window.isExamActive = false;

window.monitoring = {
    sessionId: null,
    isTerminated: false,
    screenshotInterval: null,
    telemetryInterval: null,
    engine: null,
    _listenersInitialized: false,

    async initWebcam(videoId) {
        try {
            window.stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
            const video = document.getElementById(videoId);
            if (video) video.srcObject = window.stream;
            return true;
        } catch (err) {
            console.error("Error accessing media devices.", err);
            return false;
        }
    },

    async captureFrame(videoId) {
        const video = document.getElementById(videoId);
        if (!video) return null;
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        canvas.getContext('2d').drawImage(video, 0, 0);
        return canvas.toDataURL('image/jpeg', 0.5);
    },

    async sendTelemetry(payload) {
        const sid = window.examSessionId || window.sessionId;
        if (!sid) return;
        try {
            await fetch('/api/telemetry', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...payload, session_id: sid })
            });
        } catch (err) {
            console.error("Telemetry API error", err);
        }
    },

    async startMonitoringLoop() {
        this.isTerminated = false; // Reset termination state
        if (this.engine) this.engine.stop();
        if (this.screenshotInterval) clearInterval(this.screenshotInterval);
        if (this.telemetryInterval) clearInterval(this.telemetryInterval);
        
        const video = document.getElementById('monitor-video');
        if (!video) {
            console.error("Monitoring: video element 'monitor-video' not found.");
            return;
        }

        // --- NEW: Add Browser Listeners IMMEDIATELY before AI models load ---
        if (!this._listenersInitialized) {
            console.log("Monitoring: Attaching authoritative browser listeners...");
            this._attachBrowserListeners();
            this._listenersInitialized = true;
        }

        // Initialize Engine Object so it's ready for TAB_SWITCH penalties even before models load
        this.engine = new ProctoringEngine(video, {
            onViolation: (type, message) => {
                console.log(`[MONITOR] Violation: ${type} - ${message}`);
                
                // 1. Update UI Indicators
                if (type === 'FACE_MISSING' || type === 'FACE_UNVERIFIED') {
                    this.updateIndicator('face', 'error', 'FAIL');
                } else if (type === 'MULTIPLE_FACES' || type === 'IDENTITY_MISMATCH') {
                    this.updateIndicator('multi', 'error', type === 'MULTIPLE_FACES' ? 'MULTI' : 'MATCH');
                } else if (type === 'SPEECH_DETECTED') {
                    this.updateIndicator('audio', 'warning', 'VOICE');
                } else if (type === 'TAB_SWITCH') {
                    this.triggerMonitorAlert('tab_switch', true); 
                } else if (type === 'IDENTITY_MISMATCH') { // Added
                    this.triggerMonitorAlert('identity_mismatch', true);
                }

                // 2. Log to UI Timeline
                if (window.exam) {
                    window.exam.logTimelineEvent(type.toLowerCase(), this.engine.integrityScore);
                }

                // 3. Trigger Assistant
                if (window.assistant) {
                    window.assistant.handleEvent(type.toLowerCase());
                }

                // 4. Send to Backend
                const stats = this.engine.getStats();
                this.sendTelemetry({
                    triggers: [type.toLowerCase()],
                    ai_data: {
                        face_present: stats.face_present,
                        face_verified: stats.face_verified,
                        looking_away: stats.looking_away,
                        speaking_detected: stats.speaking_detected,
                        multi_face: stats.multi_face
                    },
                    integrity_score: this.engine.integrityScore,
                    face_encoding: this.engine.refGeometry ? JSON.stringify(this.engine.refGeometry) : null
                });

                // Immediate UI update for the score
                if (window.exam) window.exam.updateIntegrityScore(this.engine.integrityScore);
            },
            
            onScoreUpdate: (score) => {
                if (window.exam) window.exam.updateIntegrityScore(score);
            },

            onLogEvent: (data) => {
                // Background logging or recovery check
                if (data.type === 'FACE_BACK') {
                    if (window.assistant) window.assistant.success('recovery');
                    this.updateIndicator('face', 'ok');
                } else if (data.type === 'IDENTITY_RESTORED') {
                    this.updateIndicator('multi', 'ok');
                }
            }
        });

        // Expose diagnostics to the console early for troubleshooting
        window.proctorDiagnose = window.ProctorDiagnose = () => {
            if (this.engine) {
                this.engine.diagnose();
            } else {
                console.warn("Proctoring engine not yet initialized. Please start the exam first.");
            }
        };

        await this.engine.start(window.refGeometry);
        console.log("Proctoring engine started. Type 'proctorDiagnose()' in console for state check.");
        
        // Start Periodic Screenshots
        console.log("Monitoring: Starting periodic screenshots (10s)...");
        this.screenshotInterval = setInterval(async () => {
            if (!window.isExamActive || this.isTerminated) {
                console.log("Monitoring: Screenshot skipped (Exam inactive or terminated)");
                return;
            }
            const sid = window.examSessionId || window.sessionId;
            if (!sid) {
                console.warn("Monitoring: Screenshot skipped (No session ID)");
                return;
            }

            try {
                const img = await this.captureFrame('monitor-video') || await this.captureFrame('webcam');
                if (img) {
                    console.log("Monitoring: Uploading screenshot...");
                    const resp = await fetch('/api/screenshot', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ session_id: sid, image: img })
                    });
                    const resData = await resp.json();
                    if (resData.success) {
                        console.log("Monitoring: Screenshot saved successfully:", resData.path);
                    } else {
                        console.error("Monitoring: Screenshot error:", resData.error);
                    }
                } else {
                    console.warn("Monitoring: Screenshot captured but was null.");
                }
            } catch (err) {
                console.error("Monitoring: Screenshot upload failed", err);
            }
        }, 10000); 

        // Start Periodic Telemetry Sync
        this.telemetryInterval = setInterval(() => {
            if (!window.isExamActive || this.isTerminated || !this.engine) return;
            
            const stats = this.engine.getStats();
            this.sendTelemetry({
                ai_data: {
                    face_present: stats.face_present,
                    face_verified: stats.face_verified,
                    looking_away: stats.looking_away,
                    speaking_detected: stats.speaking_detected,
                    multi_face: stats.multi_face
                },
                integrity_score: this.engine.integrityScore
            });
        }, 5000);
    },

    _attachBrowserListeners() {
        console.log("Monitoring: Initializing browser security listeners...");

        // 1. Tab Switching Detection (Blur & Visibility)
        const handleBlur = () => {
            if (window.isExamActive && !this.isTerminated) {
                console.warn("[SECURITY] Browser switched tabs or minimized.");
                this.triggerMonitorAlert('tab_switch');
            }
        };

        window.onblur = handleBlur; // More direct than addEventListener for some browsers
        document.addEventListener('visibilitychange', () => {
            if (document.hidden && window.isExamActive && !this.isTerminated) {
                handleBlur();
            }
        });

        // 2. Fullscreen Exit Detection
        const handleFsChange = () => {
            const isFull = document.fullscreenElement || document.webkitFullscreenElement || document.mozFullScreenElement;
            if (!isFull && window.isExamActive && !this.isTerminated) {
                console.warn("[SECURITY] Fullscreen exited.");
                this.triggerMonitorAlert('fullscreen_exit');
            }
        };

        document.addEventListener('fullscreenchange', handleFsChange);
        document.addEventListener('webkitfullscreenchange', handleFsChange);
        document.addEventListener('mozfullscreenchange', handleFsChange);
    },

    stopMonitoring() {
        console.log("Monitoring: Stopping Engine...");
        this.isTerminated = true;
        if (this.engine) {
            this.engine.stop();
        }
        if (this.screenshotInterval) {
            clearInterval(this.screenshotInterval);
        }
        if (this.telemetryInterval) {
            clearInterval(this.telemetryInterval);
        }
    },

    updateIndicator(type, status, value = null) {
        const idMap = {
            'face': 'stat-face',
            'multi': 'stat-multi',
            'audio': 'stat-audio'
        };
        
        const elId = idMap[type];
        const el = document.getElementById(elId);
        if (!el) return;

        const statusLabel = el.querySelector('.circle-value');
        if (status === 'ok' || status === 'active') {
            el.className = 'stat-circle ok pulse';
            if (statusLabel) statusLabel.innerText = 'OK';
        } else if (status === 'error') {
            el.className = 'stat-circle error pulse';
            if (statusLabel) statusLabel.innerText = value || 'FAIL';
        } else {
            el.className = 'stat-circle warning pulse';
            if (statusLabel) statusLabel.innerText = value || 'ALERT';
        }
        
        setTimeout(() => el.classList.remove('pulse'), 500);
    },

    async ping() {
        try {
            const resp = await fetch('/api/ping');
            const data = await resp.json();
            return data.status === 'online';
        } catch {
            return false;
        }
    },

    async validateAudioHardware() {
        try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            const audioInputs = devices.filter(device => device.kind === 'audioinput');
            
            let status = {
                hasBluetooth: false,
                hasWired: false,
                hasBuiltIn: false,
                detectedType: 'none',
                devices: []
            };

            audioInputs.forEach(device => {
                const label = device.label.toLowerCase() || 'unlabeled';
                if (label.includes('bluetooth') || label.includes('buds') || label.includes('wireless') || label.includes('airpods')) {
                    status.hasBluetooth = true;
                } else if (label.includes('headset') || label.includes('usb audio')) {
                    status.hasWired = true;
                } else if (label.includes('internal') || label.includes('mic array') || label.includes('realtek')) {
                    status.hasBuiltIn = true;
                }
            });

            return status;
        } catch (err) {
            console.error("Hardware validation failed", err);
            return null;
        }
    },

    // Legacy support for simulation.js
    logManualEvent(event) {
        if (this.engine) {
            this.engine.triggerViolation(event.toUpperCase(), 'Manual simulation trigger');
        }
    }
};

window.monitoring.triggerMonitorAlert = function(event, fromEngine = false) {
    if (!window.isExamActive || this.isTerminated) return;
    
    // 1. Prevent overlapping overlays
    if (document.getElementById('critical-warning-overlay')) return;

    // 2. Trigger Engine Penalty IMMEDIATELY (if not already triggered by AI)
    if (this.engine) {
        const penaltyType = (event === 'tab_switch') ? 'TAB_SWITCH' : 
                            (event === 'fullscreen_exit') ? 'FULLSCREEN_EXIT' : 
                            (event === 'identity_mismatch') ? 'IDENTITY_MISMATCH' : null;
        
        if (penaltyType) {
            console.log(`Monitoring: Applying -5% penalty for ${penaltyType}`);
            this.engine.triggerViolation(penaltyType, `Security Violation: ${event.toUpperCase()}`);
        }
    }

    // 3. Show Visual Lock Overlay
    this.showWarningOverlay(event);
};

window.monitoring.showWarningOverlay = function(event) {
    const overlay = document.createElement('div');
    overlay.id = 'critical-warning-overlay';
    overlay.className = 'critical-proctor-warning active'; // Added active class
    overlay.style.zIndex = '999999'; // Force absolute top
    
    let title = "SECURITY VIOLATION";
    let message = "Your activity has been flagged. Please return to the exam immediately.";
    let icon = "⚠️";

    if (event === 'fullscreen_exit') {
        title = "EXAM MODE EXITED";
        message = "Full-screen mode is mandatory. Please re-enter full-screen to continue.";
        icon = "🖥️";
    } else if (event === 'tab_switch') {
        title = "UNAUTHORIZED NAVIGATION";
        message = "Switching tabs or minimizing the browser is strictly prohibited.";
        icon = "🚫";
    } else if (event === 'identity_mismatch') { // Added
        title = "IDENTITY LOCK";
        message = "You are an imposter. We cannot allow you to write the exam. Please match your face to continue.";
        icon = "👤";
    }

    overlay.innerHTML = `
        <div class="lockbox-content">
            <div class="lockbox-icon">${icon}</div>
            <h1 class="lockbox-title">${title}</h1>
            <p class="lockbox-text">${message}</p>
            <button id="return-exam-btn" class="nav-btn primary lockbox-btn">RE-ENTER EXAMINATION</button>
            <div class="lockbox-footer">This event has been logged for review.</div>
        </div>
    `;

    document.body.appendChild(overlay);
    
    overlay.querySelector('#return-exam-btn').onclick = async function() {
        const btn = overlay.querySelector('#return-exam-btn');
        const originalText = btn.textContent;
        
        if (event === 'identity_mismatch') {
            btn.disabled = true;
            btn.textContent = "Scanning Face...";
            // Manual re-verify
            const success = await window.monitoring.engine.reverifyIdentity();
            if (success) {
                overlay.remove();
                if (window.assistant) window.assistant.success('Identity Restored');
            } else {
                btn.textContent = "IDENTITY MISMATCH! RETRY";
                btn.disabled = false;
                if (window.assistant) window.assistant.handleEvent('identity_mismatch');
            }
            return;
        }

        const doc = document.documentElement;
        overlay.remove();
        
        // Small delay to let browser settle after overlay removal
        setTimeout(async () => {
            window.focus();
            try {
                if (doc.requestFullscreen) await doc.requestFullscreen();
                else if (doc.webkitRequestFullscreen) await doc.webkitRequestFullscreen();
                else if (doc.mozRequestFullScreen) await doc.mozRequestFullScreen();
                else if (doc.msRequestFullscreen) await doc.msRequestFullscreen();
            } catch (e) {
                console.error("Fullscreen restoration failed:", e);
                if (window.focusModal) window.focusModal.warn("Please click anywhere on the page and then try re-entering the exam.", "Interaction Required");
            }
        }, 100);
    };
};

window.monitoring.checkNoiseLevel = async function() {
    if (!window.stream) return 0;
    
    if (!this._audioCtx) {
        try {
            this._audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            this._analyser = this._audioCtx.createAnalyser();
            const source = this._audioCtx.createMediaStreamSource(window.stream);
            source.connect(this._analyser);
            this._analyser.fftSize = 256;
            this._dataArray = new Uint8Array(this._analyser.frequencyBinCount);
        } catch (e) {
            console.error("Monitoring: AudioContext error:", e);
            return 0;
        }
    }

    if (this._audioCtx.state === 'suspended') {
        await this._audioCtx.resume();
    }

    this._analyser.getByteFrequencyData(this._dataArray);
    let values = 0;
    for (let i = 0; i < this._dataArray.length; i++) {
        values += this._dataArray[i];
    }
    return values / this._dataArray.length; 
};
