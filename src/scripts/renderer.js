import AppState from './core/app-state.js';
import { initClock } from './ui/clock.js';
import { initTheme } from './ui/theme.js';
import { initPageLoader } from './core/page-loader.js';
import { initSidebar } from './ui/sidebar.js';
import { initializeCustomDropdowns, updateCustomDropdownValue } from './ui/custom-dropdown.js';

export function showLoadingIndicator() {
    const loadingOverlay = document.getElementById('loading-overlay');
    if (loadingOverlay) {
        loadingOverlay.classList.add('visible');
        setTimeout(() => {
            loadingOverlay.classList.add('opaque');
        }, 10);
    }
}


export function hideLoadingIndicator() {
    const loadingOverlay = document.getElementById('loading-overlay');
    if (loadingOverlay) {
        loadingOverlay.classList.remove('opaque');
        loadingOverlay.addEventListener('transitionend', function handler() {
            loadingOverlay.classList.remove('visible');
            loadingOverlay.removeEventListener('transitionend', handler);
        }, { once: true });
    }
}

export function formatCurrency(amount) {
    const appSettings = AppState.getSettings();
    const currency = appSettings?.currency || 'EGP';
    return new Intl.NumberFormat('ar-EG', { style: 'currency', currency: currency }).format(amount || 0);
}


document.addEventListener('DOMContentLoaded', () => {
    let clickSynth = null;
    let isSoundEnabled = localStorage.getItem('isSoundEnabled') !== 'false';

    // --- بداية التعديل ---
    let appPath = ''; // متغير لتخزين المسار الرئيسي

    /**
     * دالة لتحويل اسم ملف الصورة أو المسار الكامل إلى مسار URL صحيح
     * @param {string} avatarIdentifier - اسم الملف أو مسار كامل
     * @returns {string} - مسار URL صالح للعرض
     */
    function resolveAvatarPath(avatarIdentifier) {
        if (!avatarIdentifier) {
            avatarIdentifier = 'default-avatar.png';
        }
        
        if (avatarIdentifier.includes('/') || avatarIdentifier.includes('\\')) {
            // هذا مسار كامل من صورة مرفوعة
            return `file://${avatarIdentifier.replace(/\\/g, '/')}`;
        } else {
            // هذا اسم ملف من الصور الافتراضية
            return `file://${appPath}/src/assets/avatars/${avatarIdentifier}`.replace(/\\/g, '/');
        }
    }
    // --- نهاية التعديل ---

    async function main() {
        console.log("Starting main application initialization...");
        
        showLoadingIndicator(); 
        
        // --- بداية التعديل ---
        // جلب المسار الرئيسي للتطبيق أولاً
        try {
            appPath = await window.api.getAppPath();
        } catch (error) {
            console.error("Renderer - Fatal: Could not get app path.", error);
        }
        // --- نهاية التعديل ---

        const appSettings = await window.api.getSettings();
        AppState.setSettings(appSettings); 

        initClock();
        initTheme(); 

        const currentUser = await window.api.getCurrentUser();

        if (!currentUser) {
            console.error("No logged-in user found. Forcing logout.");
            window.api.logout();
            return;
        }

        AppState.setCurrentUser(currentUser);
        
        updateUserInfoSidebar(currentUser); 
        buildSidebarNav(JSON.parse(currentUser.permissions));

        const pageLoader = initPageLoader(appSettings, currentUser);
        
        initSidebar(appSettings, currentUser);

        await pageLoader.navigateTo('pos');
        console.log("Application initialization complete.");
    }

    function buildSidebarNav(permissions) {
        const navContainer = document.getElementById('main-nav');
        const availablePages = [
            { id: 'pos', icon: 'fa-cash-register', label: 'نقطة البيع' },
            { id: 'manage-products', icon: 'fa-boxes-stacked', label: 'المنتجات' },
            { id: 'manage-customers', icon: 'fa-users', label: 'العملاء' },
            { id: 'manage-salespersons', icon: 'fa-user-tie', label: 'البائعين' },
            { id: 'manage-expenses', icon: 'fa-file-invoice-dollar', label: 'المصروفات' },
            { id: 'reports', icon: 'fa-chart-line', label: 'المبيعات والفواتير' },
            { id: 'manage-users', icon: 'fa-user-gear', label: 'المستخدمين' },
            { id: 'shift-history', icon: 'fa-history', label: 'سجل الورديات' },
            { id: 'settings', icon: 'fa-gear', label: 'الإعدادات' },
        ];

        if (!navContainer) {
            console.error("Navigation container #main-nav not found.");
            return;
        }
        navContainer.innerHTML = '';

        availablePages.forEach(page => {
            if (permissions && permissions[page.id]) {
                const link = document.createElement('a');
                link.className = 'nav-btn';
                link.dataset.view = page.id;
                link.innerHTML = `<i class="fa-solid ${page.icon} icon"></i> <span>${page.label}</span>`;
                navContainer.appendChild(link);
            }
        });
    }

    /**
     * Updates the user information in the sidebar.
     * @param {object} user - The logged-in user object.
     */
    function updateUserInfoSidebar(user) {
        const userNameEl = document.querySelector('.sidebar-header #user-name');
        const userRoleEl = document.querySelector('.sidebar-header #user-role');
        const userAvatarEl = document.querySelector('.sidebar-header #user-avatar');

        if (!userNameEl || !userRoleEl || !userAvatarEl || !user) {
            console.warn('User info elements in sidebar or user object not found.');
            return;
        }

        // --- بداية التعديل ---
        // استخدام الدالة الجديدة لتحديد المسار الصحيح للصورة
        const avatarPath = resolveAvatarPath(user.avatar);
        const defaultAvatarPath = resolveAvatarPath('default-avatar.png');
        // --- نهاية التعديل ---
        
        let roleText = 'كاشير';
        if (user.role === 'Admin') { // تم تصحيح 'admin' إلى 'Admin' لتطابق قاعدة البيانات
            roleText = 'مدير';
        } else if (user.role === 'supervisor') {
            roleText = 'مشرف';
        }

        userNameEl.textContent = user.username;
        userRoleEl.textContent = roleText;
        userAvatarEl.src = avatarPath;
        userAvatarEl.onerror = () => {
            userAvatarEl.src = defaultAvatarPath;
        };
    }

    main().then(() => {
        document.getElementById('app-loader').style.display = 'none';
        document.querySelector('.app-layout').style.display = 'flex';
        initializeAudio();
        hideLoadingIndicator();
    }).catch(error => {
        console.error("Fatal error during application startup:", error);
        const loader = document.getElementById('app-loader');
        if (loader) {
            loader.innerHTML = `
                <div class="error-message-container">
                    <h1>حدث خطأ فادح</h1>
                    <p>لا يمكن تشغيل التطبيق. يرجى إعادة المحاولة.</p>
                    <p style="color: red; text-align: left; direction: ltr;">${error.message}</p>
                    <button class="btn btn-primary" onclick="window.location.reload()">إعادة تحميل التطبيق</button>
                </div>
            `;
            loader.style.display = 'flex';
        }
        hideLoadingIndicator();
    });

    async function initializeAudio() {
        try {
            if (typeof Tone !== 'undefined') {
                if (Tone.context.state !== 'running') {
                    await Tone.start();
                    console.log("Audio context started.");
                } else {
                    console.log("Audio context already running.");
                }

                if (!clickSynth) {
                    clickSynth = new Tone.PolySynth(Tone.Synth, {
                        oscillator: { type: "triangle" },
                        envelope: { attack: 0.005, decay: 0.1, sustain: 0.05, release: 0.2 }
                    }).toDestination();
                    console.log("clickSynth initialized.");
                }
            } else {
                console.warn("Tone.js is not loaded. Sound effects will be disabled.");
                isSoundEnabled = false;
            }
            updateSoundToggleButton();
        } catch (error) {
            console.error("Error initializing Tone.js:", error);
            isSoundEnabled = false;
            updateSoundToggleButton();
        }
    }

    function playSoundEffect(soundName) {
        if (!isSoundEnabled || !clickSynth) return;
        switch (soundName) {
            case 'add-to-cart': clickSynth.triggerAttackRelease("C5", "8n"); break;
            case 'sale-complete': clickSynth.triggerAttackRelease(["C4", "E4", "G4"], "4n"); break;
            case 'error': clickSynth.triggerAttackRelease("C3", "8n"); break;
            case 'shift-start': clickSynth.triggerAttackRelease("C4", "16n"); break;
            case 'shift-end': clickSynth.triggerAttackRelease("G3", "16n"); break;
            default: console.warn("Unknown sound effect:", soundName);
        }
    }

    function updateSoundToggleButton() {
        const soundToggleButton = document.getElementById('sound-toggle-btn');
        if (soundToggleButton) {
            soundToggleButton.innerHTML = isSoundEnabled ? '<i class="fa-solid fa-volume-high"></i>' : '<i class="fa-solid fa-volume-xmark"></i>';
        }
    }

    window.api.onTriggerSound((soundName) => {
        playSoundEffect(soundName);
    });

    document.addEventListener('click', (event) => {
        if (event.target.closest('#sound-toggle-btn')) {
            isSoundEnabled = !isSoundEnabled;
            localStorage.setItem('isSoundEnabled', isSoundEnabled);
            updateSoundToggleButton();
            if (isSoundEnabled) initializeAudio();
        }
    });
    
    updateSoundToggleButton();
});
