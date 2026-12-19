window.exam = {
    questions: [
        { id: 1, text: "Explain the role of neural networks in deep learning? How do they differ from traditional algorithms?", options: ["Weighted connections", "Linear Regression", "Standard sorting", "Recursive depth"], answer: 0 },
        { id: 2, text: "What is the primary benefit of Gradient Descent in optimization?", options: ["Global maximum", "Minimizing loss", "Random sampling", "Data sorting"], answer: 1 },
        { id: 3, text: "Which activation function is most commonly used in hidden layers of CNNs?", options: ["Sigmoid", "Tanh", "ReLU", "Softmax"], answer: 2 },
        { id: 4, text: "Define 'Overfitting' in the context of machine learning.", options: ["High training accuracy, low test accuracy", "Low training, high test", "Balanced performance", "Fast convergence"], answer: 0 },
        { id: 5, text: "What does the 'L' stand for in LSTM networks?", options: ["Limited", "Long", "Layered", "Linear"], answer: 1 }
    ],
    currentQuestionIndex: 0,
    answers: new Array(5).fill(null),
    markedIndices: new Set(),
    init() {
        console.log("Exam: Initializing...");
        this.renderQuestion();
        this.renderPalette();
        this.setupButtons();
        this.startTimer(45 * 60);
        this.logTimelineEvent('init', 0);
        
        // note: Fullscreen re-entry is now handled by monitoring.js
        
        console.log("Exam: Initialization complete.");
    },

    setupButtons() {
        const markBtn = document.getElementById('mark-review-btn');
        if (markBtn) {
            markBtn.onclick = () => {
                this.toggleMarkForReview();
            };
        }

        const finishBtn = document.getElementById('finish-btn');
        if (finishBtn) {
            finishBtn.onclick = () => {
                this.showFinishConfirmation();
            };
        }

        const nextBtn = document.getElementById('next-btn');
        if (nextBtn) {
            nextBtn.onclick = () => {
                if (this.currentQuestionIndex < this.questions.length - 1) {
                    this.currentQuestionIndex++;
                    this.renderQuestion();
                } else {
                    this.showFinishConfirmation();
                }
            };
        }

        const prevBtn = document.getElementById('prev-btn');
        if (prevBtn) {
            prevBtn.onclick = () => {
                if (this.currentQuestionIndex > 0) {
                    this.currentQuestionIndex--;
                    this.renderQuestion();
                }
            };
        }
    },

    showFinishConfirmation() {
        console.log("Exam: Showing finish confirmation...");
        const overlay = document.createElement('div');
        overlay.id = 'finish-confirm-overlay';
        overlay.className = 'critical-proctor-warning';
        overlay.innerHTML = `
            <div class="warning-overlay-content">
                <div class="warning-header">
                    <div class="warning-icon">📤</div>
                    <h2>Submit Exam?</h2>
                </div>
                <div class="warning-text">Are you sure you want to finish and submit your exam? This action cannot be undone.</div>
                <div class="warning-footer">
                    <button id="cancel-finish-btn" class="nav-btn secondary large-btn" style="margin-bottom: 10px;">Review Answers</button>
                    <button id="confirm-finish-btn" class="nav-btn primary large-btn" style="background: var(--error) !important;">Submit Final Response</button>
                </div>
            </div>
        `;
        document.body.appendChild(overlay);

        overlay.querySelector('#cancel-finish-btn').onclick = () => overlay.remove();
        overlay.querySelector('#confirm-finish-btn').onclick = () => {
            overlay.remove();
            this.finishExam();
        };
    },

    renderQuestion() {
        console.log("Exam: Rendering question", this.currentQuestionIndex);
        const q = this.questions[this.currentQuestionIndex];
        const qText = document.querySelector('.q-text');
        const qLabel = document.querySelector('.q-title');
        const optionsContainer = document.querySelector('.options-container');

        if (!qText || !optionsContainer) {
            console.error("Exam: Required DOM elements for question rendering not found.");
            return;
        }

        const counter = document.getElementById('q-counter');
        if (counter) {
            counter.innerText = `${this.currentQuestionIndex + 1}`;
        }

        qText.innerText = q.text;
        
        // Update Nav Buttons
        const nextBtn = document.getElementById('next-btn');
        const prevBtn = document.getElementById('prev-btn');
        
        if (prevBtn) prevBtn.disabled = (this.currentQuestionIndex === 0);
        if (nextBtn) {
            if (this.currentQuestionIndex === this.questions.length - 1) {
                nextBtn.innerText = "Finish Exam";
                nextBtn.classList.add('finish-active'); // Add class for red glow
                nextBtn.style.background = "var(--error)"; // Use error/alert color
            } else {
                nextBtn.innerText = "Next";
                nextBtn.classList.remove('finish-active');
                nextBtn.style.background = ""; 
            }
        }

        // Update Mark For Review Button
        const markBtn = document.getElementById('mark-review-btn');
        if (markBtn) {
            if (this.markedIndices.has(this.currentQuestionIndex)) {
                markBtn.classList.add('active');
                markBtn.innerText = "Marked";
            } else {
                markBtn.classList.remove('active');
                markBtn.innerText = "Mark For Review";
            }
        }
        
        this.renderPalette();
        
        const letters = ['A', 'B', 'C', 'D'];
        optionsContainer.innerHTML = '';
        console.log("Exam: Options count:", q.options.length);
        q.options.forEach((option, index) => {
            const isSelected = this.answers[this.currentQuestionIndex] === index;
            const optionDiv = document.createElement('div');
            optionDiv.className = `option ${isSelected ? 'active' : ''}`;
            optionDiv.dataset.index = index;
            optionDiv.innerHTML = `
                <div class="opt-left">
                    <div class="opt-letter">${letters[index]}</div>
                    <div class="opt-text">${option}</div>
                </div>
                <button class="opt-select ${isSelected ? 'active' : ''}">${isSelected ? 'Selected' : 'Select'}</button>
            `;
            
            optionDiv.onclick = (e) => {
                e.preventDefault();
                this.selectAnswer(index);
            };
            
            optionsContainer.appendChild(optionDiv);
        });
        console.log("Exam: Render complete.");
    },

    selectAnswer(index) {
        console.log("Exam: selectAnswer called for index", index);
        if (this.answers[this.currentQuestionIndex] === index) {
            this.answers[this.currentQuestionIndex] = null;
        } else {
            this.answers[this.currentQuestionIndex] = index;
        }
        this.renderQuestion();
    },

    toggleMarkForReview() {
        if (this.markedIndices.has(this.currentQuestionIndex)) {
            this.markedIndices.delete(this.currentQuestionIndex);
        } else {
            this.markedIndices.add(this.currentQuestionIndex);
        }
        this.renderQuestion();
    },

    jumpToQuestion(index) {
        this.currentQuestionIndex = index;
        this.renderQuestion();
    },

    renderPalette() {
        const grid = document.getElementById('q-palette-grid');
        if (!grid) return;

        grid.innerHTML = '';
        this.questions.forEach((_, i) => {
            const item = document.createElement('div');
            item.className = 'p-item';
            
            // Priority: Active > Marked > Answered > Unanswered
            if (i === this.currentQuestionIndex) {
                item.classList.add('active');
            }
            
            if (this.markedIndices.has(i)) {
                item.classList.add('marked');
            } else if (this.answers[i] !== null) {
                item.classList.add('answered');
            } else {
                item.classList.add('unanswered');
            }

            item.innerText = i + 1;
            item.onclick = () => this.jumpToQuestion(i);
            grid.appendChild(item);
        });
    },

    startTimer(seconds) {
        console.log("Exam: Timer started for", seconds, "seconds");
        const display = document.getElementById('timer');
        if (!display) return;
        
        let timer = seconds;
        if (this.timerInterval) clearInterval(this.timerInterval);

        this.timerInterval = setInterval(() => {
            if (!window.isExamActive) {
                clearInterval(this.timerInterval);
                return;
            }

            let minutes = parseInt(timer / 60, 10);
            let secondsStr = parseInt(timer % 60, 10);
            
            minutes = minutes < 10 ? "0" + minutes : minutes;
            secondsStr = secondsStr < 10 ? "0" + secondsStr : secondsStr;
            
            display.textContent = minutes + ":" + secondsStr;

            if (--timer < 0) {
                clearInterval(this.timerInterval);
                console.log("Exam: Timer reached zero! Terminating...");
                focusModal.warn("Time is up! Your exam is being submitted automatically.", "Time Expired");
                this.finishExam();
            }
        }, 1000);
    },

    isTerminated: false,
    updateIntegrityScore(score) {
        if (score === undefined || score === null) return;
        this.integrityScore = score;

        const circle = document.getElementById('integrity-circle');
        const text = document.getElementById('integrity-value');
        const status = document.getElementById('integrity-status');
        
        if (!circle || !text) return;

        const offset = 251.2 - (251.2 * score / 100);
        circle.style.strokeDashoffset = offset;
        text.textContent = `${Math.round(score)}%`;
        
        if (this.integrityScore <= 0 && !this.isTerminated) {
            console.error("Exam: Integrity score reached 0%! FORCED TERMINATION STARTING...");
            this.isTerminated = true;
            if (status) {
                status.textContent = "REVOKED";
                status.style.color = "var(--error)";
            }
            
            // Immediate cleanup attempt
            this.finishExam().then(() => {
                focusModal.error("Integrity score reached 0%. Your session has been revoked.", "🚨 EXAM TERMINATED");
            }).catch(err => {
                console.error("Exam: finishExam failed during revocation:", err);
                // Fallback: reload page to kill session
                window.location.reload();
            });
        } else if (this.integrityScore < 70) {
            if (status) {
                status.textContent = "Critical";
                status.style.color = "var(--error)";
            }
        } else if (this.integrityScore < 90) {
            if (status) {
                status.textContent = "Warning";
                status.style.color = "var(--warning)";
            }
        } else {
            if (status) {
                status.textContent = "Excellent";
                status.style.color = "var(--success)";
            }
        }
    },

    async requestFullScreen() {
        console.log("Exam: Requesting Fullscreen...");
        const doc = document.documentElement;
        try {
            if (doc.requestFullscreen) {
                await doc.requestFullscreen();
            } else if (doc.mozRequestFullScreen) { // Firefox
                await doc.mozRequestFullScreen();
            } else if (doc.webkitRequestFullscreen) { // Chrome, Safari and Opera
                await doc.webkitRequestFullscreen();
            } else if (doc.msRequestFullscreen) { // IE/Edge
                await doc.msRequestFullscreen();
            }
            console.log("Exam: Fullscreen request SUCCESS");
            return true;
        } catch (err) {
            console.warn("Exam: Fullscreen request failed:", err);
            return false;
        }
    },

    logTimelineEvent(type, score) {
        const timeline = document.getElementById('timeline');
        if (!timeline) return;

        const now = new Date();
        const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        
        const eventMap = {
            'face_missing': 'User Not Visible',
            'multiple_faces': 'Extra Person Detected',
            'looking_away': 'Gaze Deviation',
            'tab_switch': 'Navigation Violation',
            'speaking_detected': 'Speech Activity',
            'speech_detected': 'Voice Detected',
            'confirmed_user_speech': 'Verbal Communication',
            'environment_noise': 'Background Noise',
            'external_voice_detected': 'Secondary Voice',
            'prohibited_hardware': 'Prohibited Device',
            'person_mismatch': 'Identity Warning',
            'fullscreen_exit': 'Security: Mode Exited',
            'identity_mismatch': 'Identity Lock (Imposter Detected)',
            'identity_restored': 'Identity Verified',
            'init': 'Session Started'
        };

        const scorePenalties = {
            'tab_switch': '-5%',
            'face_missing': '-2%',
            'multiple_faces': '-5%',
            'looking_away': '-2%',
            'speaking_detected': '-2%',
            'speech_detected': '-2%',
            'confirmed_user_speech': '-2%',
            'external_voice_detected': '-8%',
            'potential_whispering': '-2%',
            'prohibited_hardware': '-15%',
            'person_mismatch': '-5%',
            'fullscreen_exit': '-5%',
            'identity_mismatch': '-5%',
            'init': 'None'
        };

        const eventName = eventMap[type] || 'Activity Logged'; 
        const penalty = scorePenalties[type] || '-1%'; 

        const row = document.createElement('div');
        row.className = 'timeline-row';
        row.innerHTML = `
            <div class="timeline-time">${timeStr}</div>
            <div class="timeline-event">${eventName}</div>
            <div class="timeline-penalty ${penalty === 'None' ? 'none' : ''}">${penalty === 'None' ? 'Verified' : penalty}</div>
        `;

        timeline.prepend(row);
        console.log(`Timeline: Added ${eventName}`);
    },

    async finishExam() {
        console.log("Exam: finishExam called. Initializing backend completion...");
        
        // 1. Backend Notification
        if (window.examSessionId) {
            try {
                await fetch('/api/finish_exam', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ session_id: window.examSessionId })
                });
                console.log("Exam: Backend session completed.");
            } catch (err) {
                console.error("Exam: Failed to notify backend of completion:", err);
            }
        }

        // 2. Stop Monitoring and Logic
        window.isExamActive = false;
        this.isTerminated = true;
        
        if (this.timerInterval) clearInterval(this.timerInterval);
        if (this.fsCheckInterval) clearInterval(this.fsCheckInterval);
        
        if (window.monitoring) {
            window.monitoring.stopMonitoring();
            console.log("Exam: Monitoring stopped.");
        }
        
        // 3. UI Transition
        console.log("Exam: Switching sections...");
        const examSec = document.getElementById('exam-section');
        const successSec = document.getElementById('success-section');
        const overlay = document.getElementById('critical-warning-overlay');
        
        if (overlay) overlay.remove();

        if (examSec) {
            examSec.classList.remove('active');
            examSec.style.display = 'none';
        }
        
        if (successSec) {
            successSec.classList.add('active');
            successSec.style.display = 'flex'; 
            
            // Explicitly show Failure/Revoked UI if score is 0
            if (this.integrityScore !== undefined && this.integrityScore <= 0) {
                const title = successSec.querySelector('h2');
                const p = successSec.querySelector('p');
                const icon = successSec.querySelector('.v-icon');
                if (title) { title.textContent = "EXAM REVOKED"; title.style.color = "var(--error)"; }
                if (icon) { icon.textContent = "🚨"; }
                if (p) { p.textContent = "Your exam session was forcefully terminated due to critical integrity violations."; p.style.color = "var(--error)"; }
            } else {
                console.log("Exam: Success section activated.");
            }
        }

        // 4. Cleanup Environment
        try {
            if (document.fullscreenElement || document.webkitFullscreenElement) {
                if (document.exitFullscreen) document.exitFullscreen();
                else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
            }
        } catch (e) {
            console.warn("Exam: exitFullscreen error:", e);
        }

        if (window.assistant) {
            window.assistant.handleEvent('exam_completed');
        }
    }
};

console.log("Exam Logic Loaded");

// Global Event Listeners
document.getElementById('login-btn').onclick = async () => {
    const btn = document.getElementById('login-btn');
    const name = document.getElementById('student-name').value;
    const password = document.getElementById('student-password').value;
    
    if (!name || !password) return focusModal.warn("Please enter your ID and Password.", "Missing Credentials");
    
    // Phase 1: Identity Verification
    btn.disabled = true;
    btn.textContent = "Verifying Credentials...";
    
    try {
        const res = await fetch('/api/start_exam', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ student_id: name, password: password })
        });
        
        if (res.status === 401) {
             throw new Error("Unauthorized access. Please refresh.");
        }

        const data = await res.json();
        
        if (data.session_id) {
            window.examSessionId = data.session_id;
            window.refGeometry = data.face_geometry; // Link to backend JSON rename
            
            const userNameEl = document.querySelector('.user-name');
            const userIdEl = document.querySelector('.user-id');
            if (userNameEl) userNameEl.textContent = data.student_name || name;
            if (userIdEl) userIdEl.textContent = `ID: ${data.session_id.slice(0, 8)}`;
            
            // Phase 2: Move to System Check
            document.getElementById('login-section').classList.remove('active');
            if (document.getElementById('check-section')) {
                document.getElementById('check-section').classList.add('active');
            }
            
            if (window.assistant) {
                window.assistant.say('welcome');
            }
            if (typeof window.startSystemCheck === 'function') {
                window.startSystemCheck();
            }
        } else if (data.reentry_required) {
            btn.disabled = false;
            btn.textContent = "Initialize Session";
            const sendReq = await focusModal.confirm(
                data.error + "\n\nSend a re-entry request to the administrator?",
                { title: "Re-Entry Permission Required", confirmText: "Send Request", cancelText: "Cancel" }
            );
            if (sendReq) {
                await fetch('/api/request_reentry', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ student_id: data.student_id || studentName })
                });
                focusModal.success("Re-entry request sent! Wait for administrator approval, then log in again.", "Request Sent");
            }
            return;
        } else {
            throw new Error(data.error || "Invalid Student ID or session could not start.");
        }
    } catch (err) {
        console.error("Login failed:", err);
        btn.disabled = false;
        btn.textContent = "Initialize Session";
        focusModal.error(err.message, "Identity Verification Failed");
    }
};

async function initLoginGate() {
    console.log("Auth Gate: Bypassed as per simplification request.");
}

// Expose to window immediately
window.initLoginGate = initLoginGate;

window.addEventListener('load', () => {
    if (document.getElementById('login-section').classList.contains('active')) {
        initLoginGate();
    }
});

window.startSystemCheck = async function() {
    const aiCheck = document.getElementById('ai-check');
    const webcamCheck = document.getElementById('webcam-check');
    const micCheck = document.getElementById('mic-check');
    const browserCheck = document.getElementById('browser-check');
    const box = document.getElementById('verification-box');
    const video = document.getElementById('check-video');
    const successState = document.getElementById('verify-success');
    const failState = document.getElementById('verify-fail');
    const voiceStatus = document.getElementById('voice-status');

    // Reset Verification Flags
    window.isVerified = false;
    window.voiceVerified = false;
    
    // Reset Box State
    box.classList.add('scanning');
    video.classList.remove('hidden');
    successState.classList.add('hidden');
    failState.classList.add('hidden');
    if (voiceStatus) voiceStatus.classList.add('hidden');

    // 1. AI Backend Ping
    aiCheck.querySelector('p').textContent = "Pinging AI proctor...";
    const aiOnline = await monitoring.ping();
    const aiIndicator = aiCheck.querySelector('.status-indicator');
    aiIndicator.className = `status-indicator ${aiOnline ? 'success' : 'fail'}`;
    aiCheck.querySelector('p').textContent = aiOnline ? "AI Engine Online" : "Connection Failed";

    // 2. Webcam & Mic Test
    webcamCheck.querySelector('p').textContent = "Initializing camera...";
    const videoReady = await monitoring.initWebcam('check-video');
    const camIndicator = webcamCheck.querySelector('.status-indicator');
    camIndicator.className = `status-indicator ${videoReady ? 'success' : 'fail'}`;
    webcamCheck.querySelector('p').textContent = videoReady ? "Camera Ready" : "Webcam Not Found/Blocked";
    
    // Mic is part of getUserMedia
    setTimeout(() => {
        const micIndicator = micCheck.querySelector('.status-indicator');
        micIndicator.className = `status-indicator ${videoReady ? 'success' : 'fail'}`;
        micCheck.querySelector('p').textContent = videoReady ? "Audio Connected" : "Mic Check Failed";
    }, 1000);

    // 3. Hardware & Secure Environment Check (all microphone types allowed)
    await monitoring.validateAudioHardware();

    setTimeout(() => {
        const isSecure = document.hasFocus();
        const indicator = browserCheck.querySelector('.status-indicator');
        indicator.className = `status-indicator ${isSecure ? 'success' : 'fail'}`;
        browserCheck.querySelector('p').textContent = isSecure ? "Secure Environment" : "Tab Out of Focus";
        
        // Final gate for Step 2: Hardware Verified
        if (videoReady && aiOnline && isSecure) {
            // Success - Proceed automatically to Face Recognition
            box.classList.remove('scanning');
            // video.classList.add('hidden'); // No, keep video for face scan
            console.log("System Check: Hardware verified. Proceeding to Face Recognition...");
            performFaceInit();
        } else {
            const failureReason = !aiOnline ? "AI Ping failed." : (!videoReady ? "Webcam Access denied." : "Browser not in focus.");
            assistant.say('face_failed', `Hardware check failed: ${failureReason} Please resolve and refresh.`);
        }
    }, 2000);
}

// Audio Mode Selection removed as per user request

window.isVerified = false;
let faceInitRetryCount = 0;
const MAX_FACE_INIT_RETRIES = 5;

async function performFaceInit() {
    const box = document.getElementById('verification-box');
    const video = document.getElementById('check-video');
    const successState = document.getElementById('verify-success');
    const failState = document.getElementById('verify-fail');
    const idCheck = document.getElementById('identity-check');

    if (!video || !idCheck) return;

    // Reset visibility
    successState.classList.add('hidden');
    failState.classList.add('hidden');
    idCheck.querySelector('.status-indicator').className = "status-indicator";
    idCheck.querySelector('p').textContent = "Scanning face...";

    console.log(`Exam: Starting face-api.js verification (attempt ${faceInitRetryCount + 1})...`);
    
    try {
        // 1. Ensure face-api models are loaded (idempotent)
        const MODEL_URL = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model';
        if (!faceapi.nets.tinyFaceDetector.params) {
            await Promise.all([
                faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
                faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
                faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL)
            ]);
        }

        // 2. Detect face and compute descriptor
        const detection = await faceapi.detectSingleFace(
            video, 
            new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 })
        ).withFaceLandmarks().withFaceDescriptor();

        if (!detection) {
            faceInitRetryCount++;
            if (faceInitRetryCount < MAX_FACE_INIT_RETRIES) {
                idCheck.querySelector('p').textContent = `Face not found. Retrying... (${faceInitRetryCount})`;
                setTimeout(() => performFaceInit(), 1500);
            } else {
                idCheck.querySelector('p').textContent = "Face not detected.";
                idCheck.querySelector('.status-indicator').className = "status-indicator fail";
                failState.classList.remove('hidden'); // Show the Retry button
                if (box) box.classList.remove('scanning');
            }
            return;
        }

        console.log("Exam: Face detected. Comparing with reference...");

        let isMatch = true; // Default to true if no reference

        // 3. Biometric Comparison (if reference descriptor exists)
        if (window.refGeometry) {
            try {
                // Ensure refGeometry is a Float32Array for face-api.js
                const refDescriptor = new Float32Array(Object.values(window.refGeometry));
                const faceMatcher = new faceapi.FaceMatcher(
                    new faceapi.LabeledFaceDescriptors("user", [refDescriptor]), 
                    0.48 // Tightened threshold for high security (User Feedback)
                );
                const bestMatch = faceMatcher.findBestMatch(detection.descriptor);
                isMatch = bestMatch.label !== 'unknown';
                console.log(`Exam: Comparison result: ${bestMatch.toString()}`);
            } catch (cmpErr) {
                console.error("Exam: Biometric comparison error:", cmpErr);
                isMatch = false; 
            }
        }

        if (isMatch) {
            console.log("Exam: ✅ Identity Confirmed.");
            window.isVerified = true;
            idCheck.querySelector('p').textContent = "Identity Matched";
            idCheck.querySelector('.status-indicator').className = "status-indicator success";
            if (window.assistant) window.assistant.handleEvent('face_verified');
            if (box) box.classList.remove('scanning');
            
            // Proceed to Audio verification
            performVoiceInit();
        } else {
            console.warn("Exam: ❌ Identity mismatch.");
            window.isVerified = false;
            idCheck.querySelector('p').textContent = "Mismatch Detected";
            idCheck.querySelector('.status-indicator').className = "status-indicator fail";
            failState.classList.remove('hidden');
            if (box) box.classList.remove('scanning');
        }

    } catch (err) {
        console.error("Exam: Face Init System Error:", err);
        idCheck.querySelector('p').textContent = "System Error";
        idCheck.querySelector('.status-indicator').className = "status-indicator fail";
        if (box) box.classList.remove('scanning');
        focusModal.error("Verification system failed to initialize: " + err.message, "System Error");
    }
}


let voiceVerified = false;
async function performVoiceInit() {
    const box = document.getElementById('verification-box');
    const voiceStatus = document.getElementById('voice-status');
    const successState = document.getElementById('verify-success');
    const voiceBar = document.getElementById('voice-bar');
    
    voiceStatus.classList.remove('hidden');
    if (window.assistant) assistant.say('voice_init');
    
    let sttSamples = 0;
    let sttSuccess = false; // Fix: Local variable declaration
    const REQUIRED_STT_SAMPLES = 1; // Just one phrase is enough now

    // Enable WebKit Speech Recognition (VAD) for the System Check
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
        console.log("Exam: Initializing Web Speech API for human VAD check...");
        const recognition = new SpeechRecognition();
        recognition.continuous = true; // Changed to match ProctoringEngine VAD behavior
        recognition.interimResults = true;
        recognition.lang = window.navigator.language || 'en-US'; 
        
        const voicePrompt = voiceStatus.querySelector('p');
        if (voicePrompt) voicePrompt.innerHTML = "<strong>Please say something...</strong> (Any Language)";

        recognition.onresult = (event) => {
            if (sttSuccess) return;
            const transcript = Array.from(event.results)
                .map(result => result[0])
                .map(result => result.transcript)
                .join('').toLowerCase();
            
            console.log("Exam: Transcribed Speech:", transcript);
            
            if (transcript.trim().length >= 2) {
                sttSamples++;
                console.log(`Exam: Human Speech segment detected (${sttSamples}/${REQUIRED_STT_SAMPLES})`);
                
                if (voiceBar) {
                    const percentage = (sttSamples / REQUIRED_STT_SAMPLES) * 100;
                    voiceBar.style.width = `${percentage}%`;
                }

                if (sttSamples >= REQUIRED_STT_SAMPLES) {
                    sttSuccess = true;
                    if (voicePrompt) voicePrompt.textContent = "Voice Verified!";
                    completeVoiceCheck();
                    try { recognition.stop(); } catch(e) {}
                }
            }
        };

        recognition.onerror = (e) => {
            console.warn("Exam: Speech Recognition Error, falling back to volume:", e.error);
            fallbackToVolumeCheck();
        };

        try {
            recognition.start();
        } catch(e) {
            console.warn("Exam: Failed to start recognition:", e);
            fallbackToVolumeCheck();
        }
        
        // Timeout to fallback if no speech detected
        setTimeout(() => {
            if (!sttSuccess) {
                console.log("Exam: STT timeout, falling back to volume check...");
                try { recognition.stop(); } catch(e) {}
                fallbackToVolumeCheck();
            }
        }, 3500); 
    } else {
        console.warn("Exam: Web Speech API not supported, using volume fallback.");
        fallbackToVolumeCheck();
    }

    function fallbackToVolumeCheck() {
        if (sttSuccess) return;
        let samples = 0;
        const voicePrompt = voiceStatus.querySelector('p');
        if (voicePrompt) voicePrompt.innerHTML = "<strong>System check: Speak loudly into your microphone!</strong>";
        
        const checkInterval = setInterval(async () => {
            const audioLevel = await window.monitoring.checkNoiseLevel();
            console.log("Exam: Mic level:", audioLevel);
            if (audioLevel > 2) samples++;
            
            if (voiceBar) {
                const percentage = Math.min(100, (samples / 1) * 100);
                voiceBar.style.width = `${percentage}%`;
            }
            if (samples >= 1) {
                sttSuccess = true;
                clearInterval(checkInterval);
                completeVoiceCheck();
            }
        }, 250);

        setTimeout(() => {
            if (!sttSuccess && samples < 1) {
                clearInterval(checkInterval);
                showVoiceFailure();
            }
        }, 15000); 
    }

    function showVoiceFailure() {
        console.error("Exam: Voice verification failed.");
        const voicePrompt = voiceStatus.querySelector('p');
        if (voicePrompt) voicePrompt.innerHTML = "<strong style='color:var(--error)'>Verification Failed. Please speak more clearly or louder.</strong>";
        
        setTimeout(() => {
            voiceStatus.classList.add('hidden');
            const failState = document.getElementById('verify-fail');
            if (failState) {
                failState.querySelector('h3').textContent = "Voice Verification Failed";
                failState.classList.remove('hidden');
            }
        }, 3000);
    }

    function completeVoiceCheck() {
        console.log("Exam: Voice verification complete.");
        sttSuccess = true;
        window.voiceVerified = true;
        window.isVerified = true; 
        
        if (voiceStatus) voiceStatus.classList.add('hidden');
        if (successState) successState.classList.remove('hidden');
        
        const video = document.getElementById('check-video');
        if (video) video.classList.add('hidden');
        
        const micP = document.getElementById('mic-check')?.querySelector('p');
        if (micP) micP.textContent = "Human Voice Verified";
        
        if (window.assistant) window.assistant.say('voice_verified');

        const btn = document.getElementById('box-start-btn');
        if (btn) {
            btn.classList.remove('disabled');
            btn.disabled = false;
        }
    }
}

async function startExam() {
    if (!window.isVerified) {
        focusModal.warn("Verification required before entering.", "Access Denied");
        return;
    }
    console.log("startExam: Starting transition...");
    
    // Switch Section First
    document.getElementById('check-section').classList.remove('active');
    document.getElementById('exam-section').classList.add('active');
    
    // Enforce Fullscreen (Handled by the click handler already)
    // await window.exam.requestFullScreen();

    console.log("startExam: Section switched to exam.");
    
    const video = document.getElementById('monitor-video') || document.getElementById('webcam');
    if (video && window.stream) {
        video.srcObject = window.stream;
    } else {
        console.warn("startExam: Monitor video or stream not found.");
    }
    
    window.isExamActive = true;
    console.log("startExam: Initializing exam logic...");
    
    try {
        window.exam.init();
        if (window.monitoring) {
            window.monitoring.startMonitoringLoop();
        }
    } catch (err) {
        console.error("startExam: Initialization error:", err);
    }
    
    if (window.assistant) {
        window.assistant.say('encouragement', "Monitoring active. Good luck with your exam!");
    }

    if (window.simulation) {
        window.simulation.show();
    }
    console.log("startExam: Flow complete.");
}

document.getElementById('retry-btn').onclick = () => {
    console.log("Exam: Retry button clicked.");
    document.getElementById('verify-fail').classList.add('hidden');
    faceInitRetryCount = 0;
    startSystemCheck(); // Restart the whole check sequence
};

document.getElementById('box-start-btn').onclick = async () => {
    if (!window.isVerified) {
        console.warn("Attempted to enter exam room without biometric verification.");
        focusModal.warn("Please complete the face scan first.", "🔒 Identity Verification Required");
        return;
    }

    const btn = document.getElementById('box-start-btn');
    if (window.monitoring && window.monitoring.startScreenShare && !window._screenStream) {
        btn.disabled = true;
        btn.textContent = "Starting Screen Share...";
        await window.monitoring.startScreenShare();
        btn.disabled = false;
        btn.textContent = "Enter Examination Room";
    }

    startExam();
};

// Initial binding for buttons that exist at load time
window.addEventListener('load', () => {
    if (window.exam && typeof window.exam.setupButtons === 'function') {
        window.exam.setupButtons();
    }
});

// Duplicate visibilitychange/fullscreenchange block removed (handled by monitoring.js)
