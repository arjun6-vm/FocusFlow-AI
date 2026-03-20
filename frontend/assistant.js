const ASSISTANT_MESSAGES = {
    'welcome': ["Hello. I'm Nova, your AI Focus Guide. I'll be monitoring this session for integrity.", "Welcome. I'm Nova. I'll be assisting you and monitoring the exam environment."],
    'init_check': ["Please look directly at the camera for biometric verification.", "Position your face clearly in the frame to begin."],
    'face_verified': ["Identity confirmed. Face verification successful.", "Biometric scan complete. Welcome back."],
    'face_failed': ["Face not recognized. Please ensure your face is well-lit and clearly visible.", "Verification failed. Please adjust your position or lighting."],
    'face_missing': ["I've lost visual of you. Please stay within the camera frame.", "Face not detected. Please return to your seat."],
    'multiple_faces': ["Multiple people detected! This is a serious integrity violation.", "Warning: More than one person is visible in the frame."],
    'looking_away': [
        "Please keep your eyes on the screen.", 
        "Concentrate on the exam. Looking away is prohibited.", 
        "Eye gaze deviation detected. Please maintain focus.",
        "I noticed you looking away. Please stay focused on the test.",
        "Your gaze has drifted. Please return your attention to the screen."
    ],
    'tab_switch': ["Unauthorized exit! Tab switching is strictly prohibited and has been recorded.", "Security alert: You have navigated away from the exam window."],
    'speaking_detected': [
        "Voice detected. Please maintain absolute silence.", 
        "Silence is required. Please stop talking.",
        "Verbal activity noted. Please remain quiet.",
        "I can hear you. Please keep silent for the duration of the exam."
    ],
    'noise_detected': [
        "High noise level detected. Please maintain a quiet environment.", 
        "Background noise is too loud. Please ensure a quiet space.",
        "I'm picking up significant ambient noise. Please reduce it."
    ],
    'exam_completed': ["Congratulations! You have completed the exam successfully.", "Exam submission received. Well done."],
    'encouragement': ["Everything looks perfect. Keep up the good work!", "You're doing great. Stay focused.", "Integrity score is excellent. Continue."],
    'voice_init': ["Face verified. Now, please say a few words to calibrate your microphone.", "Verification Step 2: Speak clearly to test your voice profile."],
    'voice_verified': ["Voice recognized. All systems are go. Good luck!", "Microphone calibrated. Identity fully confirmed. You may proceed."],
    'voice_failed': ["I couldn't hear you. Please speak up or check your microphone settings.", "Voice check failed. Please ensure you are speaking clearly."],
    'wireless_detected': ["Wireless audio detected. Please use wired earphones for compliance.", "Prohibited hardware: Please disconnect all Bluetooth audio devices."],
    'prohibited_hardware': ["Action Required: Bluetooth devices are not allowed. Switch to wired audio now.", "Security risk: Please remove wireless buds and use a wired headset."],
    'fullscreen_exit': ["Security Violation: Fullscreen mode is mandatory. Re-entering now.", "Protocol Alert: You must remain in fullscreen mode during the exam."],
    'recovery': [
        "Welcome back. Please stay focused.",
        "Thank you for returning your attention to the screen.",
        "Face detected. Continue with your exam.",
        "Environment stabilized. You may proceed.",
        "Good. Please maintain this focus."
    ]
};

class AssistantUI {
    constructor(containerId) {
        this.container = document.getElementById(containerId);
        if (this.container) {
            this.init();
        } else {
            console.error("Assistant container not found:", containerId);
        }
    }

    init() {
        this.container.innerHTML = `
            <svg viewBox="0 0 100 100" class="focus-guide-svg" style="width: 100%; height: 100%; filter: drop-shadow(0 0 10px rgba(56, 189, 248, 0.4));">
                <defs>
                    <linearGradient id="robotGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" style="stop-color:#F8FAFC;stop-opacity:1" />
                        <stop offset="100%" style="stop-color:#CBD5E1;stop-opacity:1" />
                    </linearGradient>
                    <linearGradient id="visorGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                        <stop offset="0%" style="stop-color:#1E293B;stop-opacity:1" />
                        <stop offset="100%" style="stop-color:#0F172A;stop-opacity:1" />
                    </linearGradient>
                    <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
                        <feGaussianBlur stdDeviation="3" result="blur" />
                        <feComposite in="SourceGraphic" in2="blur" operator="over" />
                    </filter>
                </defs>
                <g id="robot-avatar">
                    <rect x="20" y="10" width="60" height="70" rx="30" fill="url(#robotGrad)" />
                    <rect x="25" y="25" width="50" height="28" rx="14" fill="url(#visorGrad)" />
                    <g id="eyes" filter="url(#glow)">
                        <circle cx="40" cy="39" r="3" fill="#38BDF8" id="eye-l" />
                        <circle cx="60" cy="39" r="3" fill="#38BDF8" id="eye-r" />
                    </g>
                    <circle cx="50" cy="62" r="6" fill="none" stroke="#2563EB" stroke-width="2" id="mouth-ring" opacity="0.4" />
                    <circle cx="50" cy="62" r="2" fill="#2563EB" id="mouth-dot" opacity="0.4" />
                    <circle cx="50" cy="62" r="12" fill="none" stroke="#38BDF8" stroke-width="1" id="action-glow" opacity="0" />
                </g>
            </svg>
        `;
        this.startIdleAnimations();
    }

    startIdleAnimations() {
        const body = document.getElementById('robot-avatar');
        setInterval(() => {
            const eyeL = document.getElementById('eye-l');
            const eyeR = document.getElementById('eye-r');
            if (eyeL && eyeR) {
                eyeL.style.transformOrigin = "41% 42%";
                eyeR.style.transformOrigin = "59% 42%";
                eyeL.style.transition = "transform 0.1s";
                eyeR.style.transition = "transform 0.1s";
                eyeL.style.transform = "scaleY(0.1)";
                eyeR.style.transform = "scaleY(0.1)";
                setTimeout(() => {
                    eyeL.style.transform = "scaleY(1)";
                    eyeR.style.transform = "scaleY(1)";
                }, 100);
            }
        }, 6000);

        if (body) {
            body.style.transformOrigin = "50% 50%";
            body.style.transition = "transform 4s ease-in-out";
            let up = true;
            setInterval(() => {
                body.style.transform = up ? "translateY(-3px) rotate(1deg)" : "translateY(2px) rotate(-1deg)";
                up = !up;
            }, 4000);
        }
    }

    setAnimationState(state) {
        const ring = document.getElementById('mouth-ring');
        const eyeL = document.getElementById('eye-l');
        const eyeR = document.getElementById('eye-r');
        const glow = document.getElementById('action-glow');
        
        if (!ring || !eyeL || !eyeR) return;

        // Reset
        glow.style.transition = "opacity 0.5s";
        glow.style.opacity = "0";
        eyeL.style.fill = "#38BDF8";
        eyeR.style.fill = "#38BDF8";

        switch(state) {
            case 'attention':
                ring.setAttribute('r', '6');
                ring.style.opacity = '1';
                break;
            case 'success':
                glow.style.opacity = '0.3';
                glow.setAttribute('stroke', '#10B981');
                ring.setAttribute('r', '5');
                break;
            case 'warning':
                eyeL.style.fill = "#F59E0B";
                eyeR.style.fill = "#F59E0B";
                ring.setAttribute('r', '3');
                ring.style.opacity = '1';
                break;
            case 'talking':
                this.animateTalking();
                break;
            default:
                ring.setAttribute('r', '4');
                ring.style.opacity = '0.4';
                break;
        }
    }

    animateTalking() {
        let step = 0;
        const interval = setInterval(() => {
            const ring = document.getElementById('mouth-ring');
            const dot = document.getElementById('mouth-dot');
            if (!ring || step > 20) {
                clearInterval(interval);
                this.setAnimationState('normal');
                return;
            }
            ring.setAttribute('r', step % 2 === 0 ? '7' : '5');
            if (dot) dot.style.opacity = step % 2 === 0 ? '1' : '0.4';
            step++;
        }, 120);
    }
}

class AssistantController {
    constructor() {
        this.ui = new AssistantUI('assistant-container');
        this.msgElement = document.getElementById('assistant-message');
        this.currentWait = null;
    }

    say(type, overrideText = null) {
        let text = overrideText;
        if (!text) {
            const variants = ASSISTANT_MESSAGES[type];
            if (Array.isArray(variants)) {
                text = variants[Math.floor(Math.random() * variants.length)];
            } else {
                text = variants;
            }
        }
        
        if (!text || !this.msgElement) return;

        this.msgElement.textContent = text;
        if (this.ui.container) this.ui.setAnimationState('talking');

        if (this.currentWait) clearTimeout(this.currentWait);
        this.currentWait = setTimeout(() => {
            if (this.ui.container) this.ui.setAnimationState('normal');
        }, 3000);
    }

    warn(type) {
        this.say(type);
        this.ui.setAnimationState('warning');
        
        // Prominent visual warning for critical events
        if (['tab_switch', 'multiple_faces', 'person_mismatch'].includes(type)) {
            this.showCriticalWarning(type);
        }
    }

    showCriticalWarning(type) {
        const warningBox = document.createElement('div');
        warningBox.id = 'critical-warning-overlay';
        warningBox.className = 'critical-proctor-warning';
        warningBox.style.zIndex = "10000"; // Ensure it's above everything
        warningBox.innerHTML = `
            <div class="warning-overlay-content">
                <div class="warning-header">
                    <span class="warning-icon">⚠️</span>
                    <h2>INTEGRITY ALERT</h2>
                </div>
                <p class="warning-text">${ASSISTANT_MESSAGES[type]}</p>
                <div class="warning-footer">
                    <p>This incident has been logged and reported to the proctoring server.</p>
                    <button class="nav-btn primary large-btn" id="return-exam-btn">Return to Exam</button>
                </div>
            </div>
        `;
        document.body.appendChild(warningBox);
        
        document.getElementById('return-exam-btn').onclick = async () => {
            if (window.exam && window.exam.requestFullScreen) {
                await window.exam.requestFullScreen();
            }
            warningBox.remove();
        };
        
        // Auto-remove after 30 seconds if not clicked (longer than before to ensure it's seen)
        setTimeout(() => {
            if (warningBox.parentElement) warningBox.remove();
        }, 30000);
    }

    success(type) {
        this.say(type);
        this.ui.setAnimationState('success');
    }

    handleEvent(event) {
        console.log(`Nova: Handling event: ${event}`);
        if (['face_missing', 'multiple_faces', 'looking_away', 'tab_switch', 'speaking_detected', 'fullscreen_exit'].includes(event)) {
            this.warn(event);
        } else if (event === 'exam_completed') {
            this.success(event);
        } else {
            this.say(event);
        }
    }
}

const assistant = window.assistant = new AssistantController();
