const simulation = {
    triggerEvent(event) {
        console.log(`[SIM] Triggering event: ${event}`);
        
        // Map simulation buttons to actual proctoring events
        const eventMap = {
            'gaze': 'looking_away',
            'tab': 'tab_switch',
            'noise': 'noise_detected',
            'multi': 'multiple_faces',
            'out': 'face_missing'
        };
        
        const monitorEvent = eventMap[event] || event;
        
        // Simulate backend penalty or interaction
        const scorePenalties = {
            'tab_switch': -8,
            'face_missing': -5,
            'multiple_faces': -10,
            'looking_away': -4,
            'noise_detected': -3
        };
        
        const penalty = scorePenalties[monitorEvent] || 0;
        
        // Send event to backend for authoritative logging
        if (window.monitoring && typeof window.monitoring.logManualEvent === 'function') {
            window.monitoring.logManualEvent(monitorEvent);
        }
        
        // Update Indicators for demo
        if (monitorEvent === 'looking_away') {
            monitoring.updateIndicator('gaze', 'warning');
            setTimeout(() => monitoring.updateIndicator('gaze', 'active'), 3000);
        } else if (monitorEvent === 'noise_detected') {
            monitoring.updateIndicator('audio', 'warning');
            setTimeout(() => monitoring.updateIndicator('audio', 'ok'), 3000);
        }
    },
    
    show() {
        const controls = document.querySelector('.sim-controls');
        if (controls) controls.style.display = 'flex';
    },

    hide() {
        const controls = document.querySelector('.sim-controls');
        if (controls) controls.style.display = 'none';
    },
    
    init() {
        const controls = document.createElement('div');
        controls.className = 'sim-controls';
        controls.innerHTML = `
            <button class="sim-btn" onclick="simulation.triggerEvent('gaze')">Gaze Away</button>
            <button class="sim-btn" onclick="simulation.triggerEvent('tab')">Switch Tab</button>
            <button class="sim-btn" onclick="simulation.triggerEvent('noise')">High Noise</button>
            <button class="sim-btn" onclick="simulation.triggerEvent('multi')">Multi-Person</button>
            <button class="sim-btn" onclick="simulation.triggerEvent('out')">Out of Screen</button>
        `;
        document.body.appendChild(controls);
        
        // Add specific styles for simulation panel to be visible
        const style = document.createElement('style');
        style.innerHTML = `
            .sim-controls {
                position: fixed;
                bottom: 25px;
                left: 50%;
                transform: translateX(-50%);
                display: none; /* Hidden by default */
                flex-direction: row;
                gap: 8px;
                z-index: 10000;
                background: rgba(10, 20, 35, 0.8);
                padding: 10px;
                border-radius: 12px;
                border: 1px solid var(--glass-border);
                backdrop-filter: blur(10px);
            }
            .sim-btn {
                background: rgba(30, 45, 65, 0.9);
                border: 1px solid var(--primary);
                color: var(--primary);
                padding: 6px 12px;
                border-radius: 6px;
                cursor: pointer;
                font-size: 0.75rem;
                backdrop-filter: blur(5px);
                transition: 0.2s;
            }
            .sim-btn:hover { background: var(--primary); color: #000; }
        `;
        document.head.appendChild(style);
    }
};

window.addEventListener('load', () => {
    // Check periodically or wait for a specific event to init simulation in demo
    // For this prototype, we'll just init it always since it appends to body
    simulation.init();
});
