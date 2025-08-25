document.addEventListener('DOMContentLoaded', async () => { // تم إضافة async

    let appPath = '';
    try {
        // جلب المسار الرئيسي للتطبيق فور بدء تشغيل الصفحة
        appPath = await window.api.getAppPath();
    } catch (error) {
        console.error("Fatal: Could not get app path.", error);
        // يمكنك إضافة تنبيه للمستخدم هنا إذا لزم الأمر
    }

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

    const userListContainer = document.getElementById('saved-users-container');
    const passwordInput = document.getElementById('password');
    const loginForm = document.getElementById('login-form');
    const errorMessage = document.getElementById('error-message');
    let selectedUserCard = null;
    async function loadUsers() {
        try {
            // استدعاء الدالة لجلب كل المستخدمين
            const result = await window.api.getUsers({ page: 1, limit: 100, searchTerm: '' }); // جلب عدد كبير من المستخدمين
            const users = result.users || [];
            userListContainer.innerHTML = ''; // مسح المحتوى القديم

            users.forEach(user => {
                const userCard = document.createElement('div');
                userCard.classList.add('user-card');
                userCard.dataset.username = user.username;

                // --- بداية التعديل ---
                // استخدام الدالة الجديدة لبناء المسار الصحيح
                const avatarPath = resolveAvatarPath(user.avatar);
                const defaultAvatarPath = resolveAvatarPath('default-avatar.png');
                // --- نهاية التعديل ---

                userCard.innerHTML = `
                    <div class="user-avatar">
                        <img src="${avatarPath}" alt="${user.username}" onerror="this.onerror=null;this.src='${defaultAvatarPath}';" loading="lazy">
                    </div>
                    <span class="user-name">${user.username}</span>
                `;

                userCard.addEventListener('click', () => {
                    if (selectedUserCard) {
                        selectedUserCard.classList.remove('selected');
                    }
                    selectedUserCard = userCard;
                    selectedUserCard.classList.add('selected');
                    passwordInput.focus();
                    if(errorMessage) errorMessage.textContent = '';
                });

                userListContainer.appendChild(userCard);
            });

        } catch (error) {
            console.error('Failed to load users:', error);
            if(errorMessage) errorMessage.textContent = 'فشل في تحميل قائمة المستخدمين.';
        }
    }

    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        if (!selectedUserCard) {
            Swal.fire({
                icon: 'warning',
                title: 'تنبيه',
                text: 'الرجاء اختيار مستخدم أولاً.',
                confirmButtonText: 'حسناً'
            });
            return;
        }

        const username = selectedUserCard.dataset.username;
        const password = passwordInput.value;
        const submitButton = loginForm.querySelector('button[type="submit"]');

        submitButton.disabled = true;
        submitButton.textContent = 'جاري الدخول...';

        try {
            const result = await window.api.login({ username, password });

            if (result.success) {
                window.api.loginSuccess(result.user);
            } else {
                Swal.fire({
                    icon: 'error',
                    title: 'خطأ في تسجيل الدخول',
                    text: result.message || 'كلمة المرور غير صحيحة.',
                    confirmButtonText: 'حسناً'
                });
                passwordInput.value = '';
                passwordInput.focus();
            }
        } catch (error) {
            console.error('Login request failed:', error);
            Swal.fire({
                icon: 'error',
                title: 'خطأ فني',
                text: 'حدث خطأ غير متوقع. يرجى التأكد من تشغيل الخادم.',
                confirmButtonText: 'حسناً'
            });
        } finally {
            submitButton.disabled = false;
            submitButton.textContent = 'تسجيل الدخول';
        }
    });

    // استدعاء دالة تحميل المستخدمين عند بدء تشغيل الصفحة
    loadUsers();
});
