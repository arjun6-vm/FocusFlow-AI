/**
 * FocusFlow Global Modal & Toast System
 * Replaces native alert() and confirm() with premium custom UI.
 */
window.focusModal = {
    show(options) {
        const { title = 'Notice', message = '', icon = 'ℹ️', type = 'info', buttons = [] } = options;

        const overlay = document.createElement('div');
        overlay.className = 'ff-modal-overlay';
        overlay.innerHTML = `
            <div class="ff-modal-card">
                <div class="ff-modal-icon">${icon}</div>
                <h2 class="ff-modal-title">${title}</h2>
                <p class="ff-modal-text">${message}</p>
                <div class="ff-modal-actions">
                    ${buttons.map((b, i) => `
                        <button class="nav-btn ${b.class || 'secondary'}" data-idx="${i}" style="${b.style || ''}">${b.label}</button>
                    `).join('')}
                </div>
            </div>
        `;

        document.body.appendChild(overlay);

        // Bind button actions
        overlay.querySelectorAll('.ff-modal-actions button').forEach(btn => {
            btn.addEventListener('click', () => {
                const idx = parseInt(btn.dataset.idx);
                overlay.remove();
                if (buttons[idx] && buttons[idx].action) buttons[idx].action();
            });
        });

        // Close on backdrop click (only for info modals)
        if (type === 'info') {
            overlay.addEventListener('click', (e) => {
                if (e.target === overlay) overlay.remove();
            });
        }

        return overlay;
    },

    /** Simple info alert replacement */
    alert(message, icon = 'ℹ️', title = 'Notice') {
        return new Promise(resolve => {
            this.show({
                title, message, icon, type: 'info',
                buttons: [{ label: 'OK', class: 'primary', action: resolve }]
            });
        });
    },

    /** Success alert */
    success(message, title = 'Success') {
        return this.alert(message, '✅', title);
    },

    /** Error alert */
    error(message, title = 'Error') {
        return this.alert(message, '❌', title);
    },

    /** Warning alert */
    warn(message, title = 'Warning') {
        return this.alert(message, '⚠️', title);
    },

    /** Confirm dialog replacement — returns a Promise<boolean> */
    confirm(message, options = {}) {
        const { title = 'Are you sure?', icon = '⚠️', confirmLabel = 'Confirm', cancelLabel = 'Cancel', confirmStyle = 'background: #ef4444;' } = options;
        return new Promise(resolve => {
            this.show({
                title, message, icon, type: 'confirm',
                buttons: [
                    { label: cancelLabel, class: 'secondary', action: () => resolve(false) },
                    { label: confirmLabel, class: 'primary', style: confirmStyle, action: () => resolve(true) }
                ]
            });
        });
    },

    /** Non-blocking toast notification */
    toast(msg, isError = false) {
        let container = document.getElementById('ff-toast-container');
        if (!container) {
            container = document.createElement('div');
            container.id = 'ff-toast-container';
            container.style.cssText = 'position:fixed;bottom:20px;right:20px;z-index:30000;display:flex;flex-direction:column;gap:8px;';
            document.body.appendChild(container);
        }
        const el = document.createElement('div');
        el.className = 'ff-toast';
        el.style.cssText = `padding:12px 24px;background:${isError ? 'rgba(239,68,68,0.9)' : 'rgba(16,185,129,0.9)'};border-radius:10px;color:#fff;font-size:0.9rem;animation:slideUp 0.3s ease-out;backdrop-filter:blur(10px);`;
        el.textContent = msg;
        container.appendChild(el);
        setTimeout(() => el.remove(), 3000);
    }
};
