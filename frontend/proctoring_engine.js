/**
 * ============================================================================
 * ProctoringEngine — Decoupled Browser-Side Exam Monitoring Engine
 * ============================================================================
 *
 * A self-contained detection engine that runs entirely in the browser using:
 *   1. face-api.js        — Face detection (single/multi), landmarks
 *   2. @ricky0123/vad-web  — Silero VAD for human speech detection (WASM)
 *
 * This class does NOT touch the DOM (except initializing libraries on the
 * provided videoElement). All communication with the UI is done via callbacks.
 */

class ProctoringEngine {
    /**
     * @param {HTMLVideoElement} videoElement — Reference to the existing <video> element
     * @param {Object} callbacks — Callback functions for UI communication
     */
    constructor(videoElement, callbacks = {}, refGeometry = null) {
        this.video = videoElement;
        this.callbacks = {
            onViolation: callbacks.onViolation || (() => {}),
            onScoreUpdate: callbacks.onScoreUpdate || (() => {}),
            onLogEvent: callbacks.onLogEvent || (() => {})
        };

        // --- Configuration ---
        this.integrityScore = 100;
        this.penalties = {
            'FACE_MISSING':    -2, 
            'MULTIPLE_FACES':  -5, 
            'SPEECH_DETECTED': -2, 
            'GAZE_OFFSCREEN':  -2, 
            'TAB_SWITCH':      -5, 
            'FULLSCREEN_EXIT': -5, // Added
            'IDENTITY_MISMATCH': 0 // Points no longer deducted; session is locked instead.
        };

        // --- Internal State tracking ---
        this._isRunning = false;
        this._isFaceMissing = false;
        this._isGazeOffscreen = false;
        this._isMultiFace = false;
        this._isIdentityVerified = true; // Default until check fails
        
        this._faceMissingTimer = null;
        this._faceMissingInterval = null;
        this._multiFaceStart = null;
        this._gazeOffscreenStart = null;
        this._lastPenaltyTime = {};

        // Reference geometry for identity verification
        this.refGeometry = refGeometry;

        // Debounce & Sensitivity Settings
        this._faceMissingDebounceMs = 1500; // Adjusted for better balance
        this._multiFaceDebounceMs = 600;    // Fast multi-face detection (User requested)
        this._gazeOffscreenDebounceMs = 1500; 
        this._identityCheckIntervalMs = 2000;  
        this._lastIdentityCheck = 0;
        this._mismatchCounter = 0; // Added for debouncing mismatches

        this._screenBounds = { minX: 0, minY: 0, maxX: window.innerWidth, maxY: window.innerHeight };
        this._faceMinConfidence = 0.55; 
        this._showGazeDot = false; 

        // --- Diagnostics ---
        this.diagnostics = {
            faceApi: 'IDLE',
            vad: 'IDLE',
            videoReady: videoElement.readyState >= 2,
            lastGazePoint: null,
            vadActivity: 0,
            identityMatch: 'N/A'
        };
    }

    /**
     * Get current engine status for external monitoring.
     */
    getStats() {
        return {
            face_present: !this._isFaceMissing,
            face_verified: this._isIdentityVerified, 
            looking_away: this._isGazeOffscreen,
            speaking_detected: false, 
            multi_face: this._isMultiFace,
            browser_blur: document.hidden || !document.hasFocus(),
            integrity_score: this.integrityScore
        };
    }

    /**
     * Initialize all libraries and start detection loops.
     */
    async start(refGeometry = null) {
        if (this._isRunning) return;
        this._isRunning = true;
        if (refGeometry) this.refGeometry = refGeometry;

        window.addEventListener('resize', () => {
            this._screenBounds.maxX = window.innerWidth;
            this._screenBounds.maxY = window.innerHeight;
        });

        // Sequential initialization
        try {
            await this._initFaceApi();
            await new Promise(r => setTimeout(r, 500));
            await this._initVAD();
        } catch (err) {
            console.error("[ProctoringEngine] Init error:", err);
        }

        this._log('info', 'ProctoringEngine: Systems ready (Face & Voice).');
        this._log('info', 'ProctoringEngine: All systems online.');

        // Heartbeat to console every 10 seconds
        this._heartbeatInterval = setInterval(() => {
            const stats = this.getStats();
            console.log(`[Proctor Heartbeat] Alive | Score: ${this.integrityScore} | Multi:${stats.multi_face} ID:${this._isIdentityVerified}`);
        }, 10000);
    }

    /**
     * Stop all loops and release resources.
     */
    stop() {
        this._isRunning = false;
        if (this._faceDetectionTimeout) clearTimeout(this._faceDetectionTimeout);
        if (this._heartbeatInterval) clearInterval(this._heartbeatInterval);
        if (this._vadInstance) this._vadInstance.destroy();

        this.callbacks.onLogEvent({ type: 'ENGINE_STOPPED', timestamp: Date.now() });
    }

    // --- 1. FACE-API.JS ---
    async _initFaceApi() {
        if (typeof faceapi === 'undefined') throw new Error('face-api.js not loaded');
        const MODEL_URL = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model';
        
        await Promise.all([
            faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
            faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
            faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL)
        ]);
        this._log('info', 'face-api.js models loaded.');
        this.diagnostics.faceApi = 'RUNNING';

        // Start the detection loop (staggered to avoid main-thread blocking)
        this._scheduleFaceDetection();
    }

    _scheduleFaceDetection() {
        if (!this._isRunning) return;
        this._faceDetectionTimeout = setTimeout(async () => {
            await this._runFaceDetection();
            this._scheduleFaceDetection();
        }, 800); // 800ms between runs + processing time
    }

    async _runFaceDetection() {
        if (!this._isRunning) return;
        try {
            const detections = await faceapi.detectAllFaces(this.video, new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: this._faceMinConfidence })).withFaceLandmarks().withFaceDescriptors();
            const faceCount = detections.length;
            const now = Date.now();

            if (faceCount === 1) {
                this._estimateGazeFromLandmarks(detections[0].landmarks);
                
                // Periodic Identity Verification
                if (this.refGeometry && (now - this._lastIdentityCheck > this._identityCheckIntervalMs)) {
                    this._lastIdentityCheck = now;
                    this._verifyIdentity(detections[0].descriptor);
                }
            }

            if (faceCount === 0) {
                if (!this._faceMissingTimer) {
                    this._faceMissingTimer = setTimeout(() => {
                        if (!this._isFaceMissing) {
                            this._isFaceMissing = true;
                            this.triggerViolation('FACE_MISSING', 'Candidate is not visible to the camera.');
                            
                            // Setup recurring penalty every 5.5s to avoid cooldown clash (4s cooldown)
                            if (this._faceMissingInterval) clearInterval(this._faceMissingInterval);
                            this._faceMissingInterval = setInterval(() => {
                                if (this._isFaceMissing && this._isRunning) {
                                    this.triggerViolation('FACE_MISSING', 'Candidate still missing...');
                                }
                            }, 5500);
                        }
                    }, this._faceMissingDebounceMs);
                }
            } else if (faceCount === 1) {
                clearTimeout(this._faceMissingTimer);
                if (this._faceMissingInterval) clearInterval(this._faceMissingInterval);
                this._faceMissingTimer = null;
                this._faceMissingInterval = null;
                if (this._isFaceMissing) {
                    this._isFaceMissing = false;
                    this.callbacks.onLogEvent({ type: 'FACE_BACK' });
                }
                this._isMultiFace = false;
                this._multiFaceStart = null;
            } else if (faceCount > 1) {
                clearTimeout(this._faceMissingTimer);
                if (this._faceMissingInterval) clearInterval(this._faceMissingInterval);
                this._faceMissingTimer = null;
                this._faceMissingInterval = null;
                if (this._isFaceMissing) {
                    this._isFaceMissing = false;
                    this.callbacks.onLogEvent({ type: 'FACE_BACK' });
                }

                if (!this._multiFaceStart) this._multiFaceStart = now;
                else if (now - this._multiFaceStart >= this._multiFaceDebounceMs) {
                    if (!this._isMultiFace) {
                        this._isMultiFace = true;
                        this.triggerViolation('MULTIPLE_FACES', 'Additional person detected');
                    }
                }
            }
        } catch (e) { this._log('error', e.message); }
    }

    async _verifyIdentity(currentDescriptor) {
        if (!this.refGeometry) return;
        try {
            const refDescriptor = new Float32Array(Object.values(this.refGeometry));
            const distance = faceapi.euclideanDistance(currentDescriptor, refDescriptor);
            const isMatch = distance < 0.48; // Strictly tightened (User Feedback) to ensure unregistered persons are caught.
            
            this.diagnostics.identityMatch = isMatch ? 'VERIFIED' : `MISMATCH (${distance.toFixed(2)})`;
            
            if (!isMatch) {
                this._mismatchCounter++;
                if (this._mismatchCounter >= 6) { // Must fail 6 times in 2s interval before penalty (12 seconds total)
                    if (this._isIdentityVerified) {
                        this._isIdentityVerified = false;
                        this.triggerViolation('IDENTITY_MISMATCH', `Identity Lock: Mismatch Detected (Distance: ${distance.toFixed(2)})`);
                    }
                }
            } else {
                if (this._mismatchCounter >= 6 || !this._isIdentityVerified) {
                    this._isIdentityVerified = true;
                    this.onLogEvent({ type: 'IDENTITY_RESTORED' });
                    // No need to clear overlay here; the button will check this state.
                }
                this._mismatchCounter = 0; 
            }
            return isMatch;
        } catch (err) {
            console.error("[ProctoringEngine] Identity verification error:", err);
            return false;
        }
    }

    /**
     * Manual trigger for re-verification (used by UI unlock)
     */
    async reverifyIdentity() {
        if (!this.video || !this.refGeometry) return false;
        try {
            const detection = await faceapi.detectSingleFace(
                this.video, 
                new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 })
            ).withFaceDescriptor();
            
            if (detection) {
                const matched = await this._verifyIdentity(detection.descriptor);
                return matched;
            }
            return false;
        } catch (e) {
            return false;
        }
    }

    // --- 2. VAD-WEB (Silero) ---
    async _initVAD() {
        const MicVADClass = window.MicVAD || (window.vad && window.vad.MicVAD);
        
        if (!MicVADClass) {
            this.diagnostics.vad = 'ERROR: MicVAD not loaded';
            throw new Error('MicVAD not loaded');
        }

        try {
            // Explicitly set modelURL to ensure CDN models load correctly
            this._vadInstance = await MicVADClass.new({
                modelURL: "https://cdn.jsdelivr.net/npm/@ricky0123/vad-web@0.0.18/dist/silero_vad.onnx",
                positiveSpeechThreshold: 0.60, // Increased to 0.60 to further reduce noise sensitivity (User feedback)
                onSpeechStart: () => {
                    console.log("[VAD] Potential speech started...");
                    this.diagnostics.vadActivity++;
                },
                onSpeechEnd: (audio) => {
                    if (!this._isRunning) return;
                    const durationMs = (audio.length / 16000) * 1000;
                    if (durationMs > 500) {
                        console.log(`[VAD] Human speech confirmed: ${Math.round(durationMs)}ms`);
                        this.triggerViolation('SPEECH_DETECTED', 'Human voice detected');
                    }
                }
            });
            this._vadInstance.start();
            this.diagnostics.vad = 'RUNNING';
        } catch (e) {
            this.diagnostics.vad = `ERROR: ${e.message}`;
            throw e;
        }
    }

    /**
     * "LightGaze" — Custom Landmark-based Gaze Estimation
     * Estimates if the user is looking away by analyzing eye symmetry.
     */
    _estimateGazeFromLandmarks(landmarks) {
        const leftEye = landmarks.getLeftEye();
        const rightEye = landmarks.getRightEye();
        const nose = landmarks.getNose();

        // 1. Calculate Eye Centroids
        const getCenter = (pts) => ({
            x: pts.reduce((s, p) => s + p.x, 0) / pts.length,
            y: pts.reduce((s, p) => s + p.y, 0) / pts.length
        });

        const leftCenter = getCenter(leftEye);
        const rightCenter = getCenter(rightEye);
        const noseCenter = getCenter(nose);

        // 2. Estimate Horizontal Deviation (Yaw Proxy)
        // Ratio of distance from nose to eyes should be roughly equal if looking straight
        const distL = Math.abs(noseCenter.x - leftCenter.x);
        const distR = Math.abs(noseCenter.x - rightCenter.x);
        const yawRatio = distL / (distR || 1);

        // 3. Simple thresholding for looking away
        // Relaxed thresholds to allow more natural head movement
        const isLookingAway = yawRatio > 2.8 || yawRatio < 0.35; 

        if (isLookingAway) {
            if (!this._gazeOffscreenStart) this._gazeOffscreenStart = Date.now();
            else if (Date.now() - this._gazeOffscreenStart >= this._gazeOffscreenDebounceMs) {
                if (!this._isGazeOffscreen) {
                    this._isGazeOffscreen = true;
                    this.triggerViolation('GAZE_OFFSCREEN', 'Head turned away from screen');
                }
            }
        } else {
            if (this._isGazeOffscreen) {
                this._isGazeOffscreen = false;
                this.callbacks.onLogEvent({ type: 'GAZE_BACK' });
            }
            this._gazeOffscreenStart = null;
        }

        // Diagnostic debug
        this.diagnostics.lastGazePoint = { yawRatio: yawRatio.toFixed(2) };
    }
    /**
     * Diagnostic dump for debugging in browser console.
     */
    diagnose(showDot = true) {
        this._showGazeDot = showDot;
        if (showDot) this._initDebugDot();

        console.table({
            "Sensor": ["FaceAPI", "VAD", "Browser Focus"],
            "Status": [this.diagnostics.faceApi, this.diagnostics.vad, "ACTIVE"],
            "Meta": [
                `Score: ${this.integrityScore}`,
                `VAD Events: ${this.diagnostics.vadActivity}`,
                `Last Gaze: ${this.diagnostics.lastGazePoint ? JSON.stringify(this.diagnostics.lastGazePoint) : 'NONE'}`,
                `Gaze Stagnant: ${Date.now() - (this._lastGazeTime || 0) > 3000 ? 'YES (Possible Crash/Block)' : 'NO'}`,
                `Video State: ${this.video.readyState}`,
                `Face Confidence: ${this._faceMinConfidence}`
            ]
        });
        
        if (showDot) console.log("%c[DEBUG] Gaze dot enabled. Look around to see tracking point.", "color: #8b5cf6; font-weight: bold;");
    }

    _initDebugDot() {
        let dot = document.getElementById('wg-debug-dot');
        if (!dot) {
            dot = document.createElement('div');
            dot.id = 'wg-debug-dot';
            dot.style.cssText = 'position:fixed;width:15px;height:15px;background:red;border-radius:50%;z-index:999999;pointer-events:none;border:2px solid white;box-shadow:0 0 10px rgba(0,0,0,0.5);transition:transform 0.1s ease;';
            document.body.appendChild(dot);
        }
    }

    _updateDebugDot(x, y) {
        const dot = document.getElementById('wg-debug-dot');
        if (dot) {
            dot.style.left = `${x - 7}px`;
            dot.style.top = `${y - 7}px`;
        }
    }

    // --- 4. BROWSER MONITORING MOVED TO MONITORING.JS ---
    _startBrowserMonitoring() {
        // Redundant - now handled by window.monitoring to prevent double penalties
        console.log("[ProctoringEngine] Local browser monitoring disabled (delegated to monitoring.js)");
    }

    /**
     * Centralized violation handler with cooldowns.
     */
    triggerViolation(type, message) {
        const now = Date.now();
        const cooldown = (type === 'TAB_SWITCH' || type === 'IDENTITY_MISMATCH') ? 1000 : 4000;
        
        if (now - (this._lastPenaltyTime[type] || 0) < cooldown) return;
        this._lastPenaltyTime[type] = now;

        const deduction = this.penalties[type] || 0;
        console.log(`[ProctoringEngine] DETECTED VIOLATION: ${type} | Penalty: ${deduction} | Message: ${message}`);
        
        this.integrityScore = Math.max(0, this.integrityScore + deduction);
        this.callbacks.onViolation(type, message);
        this.callbacks.onScoreUpdate(this.integrityScore);
        this.callbacks.onLogEvent({ type, message, timestamp: now });
    }

    _log(level, msg) {
        console[level](`[ProctoringEngine] ${msg}`);
    }
}
