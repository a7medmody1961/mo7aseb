// تم حذف السطر التالي لأنه لم يعد مستخدماً
// import { updateCustomDropdownValue } from './ui/custom-dropdown.js';

export async function init(appSettings, currentUser, addListener) {
    // متغير لتخزين المسار الرئيسي للتطبيق
    let appPath = '';
    try {
        // جلب المسار الرئيسي للتطبيق فور بدء تشغيل الصفحة
        appPath = await window.api.getAppPath();
    } catch (error) {
        console.error("Fatal: Could not get app path.", error);
        Swal.fire('خطأ فادح!', 'لا يمكن تحديد مسار التطبيق الرئيسي.', 'error');
        return; // إيقاف تنفيذ الكود إذا لم نتمكن من الحصول على المسار
    }

    // --- Elements ---
    const userModal = document.getElementById('user-modal');
    if (!userModal) {
        console.error("Critical element #user-modal not found. Aborting script.");
        return;
    }
    const addUserBtn = document.getElementById('add-user-btn');
    const userModalCloseBtn = userModal.querySelector('.close-btn');
    const modalTitle = document.getElementById('modal-title');
    const userForm = document.getElementById('user-form');
    const userIdInput = document.getElementById('user-id');
    const usernameInput = document.getElementById('username');
    const passwordInput = document.getElementById('password');
    const roleInput = document.getElementById('role'); // الآن هو حقل نصي
    const permissionsGrid = document.getElementById('permissions-grid');
    const userAvatarInput = document.getElementById('user-avatar'); // هذا حقل مخفي لتخزين مسار الصورة
    const avatarPreview = document.getElementById('avatar-preview');
    const avatarOptionsWrapper = document.getElementById('avatar-options-wrapper');
    const uploadAvatarBtn = document.getElementById('upload-avatar-btn');
    const usersTableBody = document.querySelector('#users-table tbody');
    const searchInput = document.getElementById('search-input');
    const paginationContainer = document.getElementById('pagination-container');

    // --- State Management ---
    let usersCache = [];
    let lastSelectedAvatarElement = null;
    let currentPage = 1;
    const ITEMS_PER_PAGE = 10; // عدد العناصر في كل صفحة
    let totalUsers = 0;
    let currentSearchTerm = '';
    let searchTimeout;

    const predefinedAvatars = [
        'default-avatar.png',
        'avatar-male-1.png',
        'avatar-male-2.png',
        'avatar-female-1.png',
        'avatar-female-2.png'
    ];

    /**
     * دالة جديدة لتحويل اسم ملف الصورة أو المسار الكامل إلى مسار URL صحيح يمكن للمتصفح عرضه
     */
    function resolveAvatarPath(avatarIdentifier) {
        if (!avatarIdentifier) {
            avatarIdentifier = 'default-avatar.png';
        }
        
        if (avatarIdentifier.includes('/') || avatarIdentifier.includes('\\')) {
            return `file://${avatarIdentifier.replace(/\\/g, '/')}`;
        } else {
            return `file://${appPath}/src/assets/avatars/${avatarIdentifier}`.replace(/\\/g, '/');
        }
    }
    
    // --- START: Smart Role Suggestion (COMPLETE DICTIONARY VERSION) ---
    function suggestRoleName() {
        const selectedPerms = new Set();
        permissionsGrid.querySelectorAll('input[type="checkbox"]:checked').forEach(checkbox => {
            selectedPerms.add(checkbox.dataset.page);
        });

        const allPermsCount = permissionsGrid.querySelectorAll('input[type="checkbox"]').length;

        const hasExactPermissions = (requiredPerms) => {
            return selectedPerms.size === requiredPerms.length && requiredPerms.every(p => selectedPerms.has(p));
        };

        const suggestionRules = [
            // :: 9 Permissions ::
            { name: 'مدير عام', condition: () => selectedPerms.size === allPermsCount },
            // :: 8 Permissions ::
            { name: 'نائب المدير العام', condition: () => selectedPerms.size === 8 },
            // :: 7 Permissions ::
            { name: 'مدير تنفيذي', condition: () => selectedPerms.size === 7 },
            // :: 6 Permissions ::
            { name: 'مدير تشغيل', condition: () => hasExactPermissions(['pos', 'manage-products', 'manage-salespersons', 'manage-users', 'reports', 'shift-history']) },
            { name: 'مدير إداري', condition: () => hasExactPermissions(['manage-customers', 'manage-expenses', 'manage-users', 'reports', 'settings', 'shift-history']) },
            { name: 'مدير عمليات', condition: () => selectedPerms.size === 6 },
            // :: 5 Permissions ::
            { name: 'مدير فرع', condition: () => hasExactPermissions(['pos', 'manage-products', 'manage-expenses', 'reports', 'shift-history']) },
            { name: 'مدير مالي وإداري', condition: () => hasExactPermissions(['manage-expenses', 'reports', 'settings', 'manage-users', 'shift-history']) },
            { name: 'رئيس قسم', condition: () => selectedPerms.size === 5 },
            // :: 4 Permissions ::
            { name: 'مدير مبيعات', condition: () => hasExactPermissions(['manage-products', 'manage-customers', 'manage-salespersons', 'reports']) },
            { name: 'مدير موارد بشرية', condition: () => hasExactPermissions(['manage-users', 'manage-salespersons', 'shift-history', 'reports']) },
            { name: 'مشرف عام', condition: () => selectedPerms.size === 4 },
            // :: 3 Permissions ::
            { name: 'مشرف وردية', condition: () => hasExactPermissions(['pos', 'reports', 'shift-history']) },
            { name: 'مراقب جودة', condition: () => hasExactPermissions(['manage-products', 'reports', 'shift-history']) },
            { name: 'منسق إداري', condition: () => hasExactPermissions(['manage-users', 'settings', 'reports']) },
            { name: 'عضو فريق متخصص', condition: () => selectedPerms.size === 3 },
            // :: 2 Permissions ::
            { name: 'محاسب', condition: () => hasExactPermissions(['manage-expenses', 'reports']) },
            { name: 'كاشير رئيسي', condition: () => hasExactPermissions(['pos', 'shift-history']) },
            { name: 'مسؤول النظام', condition: () => hasExactPermissions(['settings', 'manage-users']) },
            { name: 'مسؤول مخزن ومشتريات', condition: () => hasExactPermissions(['manage-products', 'manage-expenses']) },
            { name: 'مسؤول إدخال بيانات', condition: () => hasExactPermissions(['manage-products', 'manage-customers']) },
            { name: 'موظف متعدد المهام', condition: () => selectedPerms.size === 2 },
            // :: 1 Permission ::
            { name: 'كاشير', condition: () => hasExactPermissions(['pos']) },
            { name: 'مسؤول مخزن', condition: () => hasExactPermissions(['manage-products']) },
            { name: 'خدمة عملاء', condition: () => hasExactPermissions(['manage-customers']) },
            { name: 'مدخل مصروفات', condition: () => hasExactPermissions(['manage-expenses']) },
            { name: 'محلل بيانات', condition: () => hasExactPermissions(['reports']) },
            { name: 'مسؤول توظيف', condition: () => hasExactPermissions(['manage-users']) },
            { name: 'منسق مبيعات', condition: () => hasExactPermissions(['manage-salespersons']) },
            { name: 'فني دعم', condition: () => hasExactPermissions(['settings']) },
            { name: 'مراقب ورديات', condition: () => hasExactPermissions(['shift-history']) },
        ];

        for (const rule of suggestionRules) {
            if (rule.condition()) {
                roleInput.value = rule.name;
                return;
            }
        }
        roleInput.value = '';
    }
    // --- END: Smart Role Suggestion ---

    function openUserModal(user = null) {
        userForm.reset();
        permissionsGrid.querySelectorAll('input[type="checkbox"]').forEach(checkbox => {
            checkbox.checked = false;
        });
        
        if (user) {
            modalTitle.textContent = 'تعديل بيانات المستخدم';
            userIdInput.value = user.id;
            usernameInput.value = user.username;
            roleInput.value = user.role;
            passwordInput.value = '';
            passwordInput.placeholder = 'اتركه فارغاً لعدم التغيير';
            const userPermissions = user.permissions ? JSON.parse(user.permissions) : {};
            permissionsGrid.querySelectorAll('input[type="checkbox"]').forEach(checkbox => {
                const page = checkbox.dataset.page;
                checkbox.checked = !!userPermissions[page];
            });
            selectAvatar(user.avatar || predefinedAvatars[0]);
        } else {
            modalTitle.textContent = 'إضافة مستخدم جديد';
            userIdInput.value = '';
            passwordInput.placeholder = 'كلمة المرور مطلوبة';
            roleInput.value = '';
            selectAvatar(predefinedAvatars[0]);
        }
        userModal.style.display = 'flex';
    }

    function closeUserModal() {
        userModal.style.display = 'none';
    }

    function setupPredefinedAvatars() {
        if (!avatarOptionsWrapper) return;
        avatarOptionsWrapper.innerHTML = predefinedAvatars.map(fileName => {
            const fullUrl = resolveAvatarPath(fileName);
            return `
                <div class="avatar-icon" data-path="${fileName}">
                    <img src="${fullUrl}" alt="${fileName}" />
                </div>`;
        }).join('');
    }

    function selectAvatar(pathIdentifier) {
        if (lastSelectedAvatarElement) {
            lastSelectedAvatarElement.classList.remove('selected');
            lastSelectedAvatarElement = null;
        }
        if (!pathIdentifier.includes('/') && !pathIdentifier.includes('\\')) {
            const selectedIcon = avatarOptionsWrapper.querySelector(`div[data-path='${pathIdentifier}']`);
            if (selectedIcon) {
                selectedIcon.classList.add('selected');
                lastSelectedAvatarElement = selectedIcon;
            }
        }
        const displayUrl = resolveAvatarPath(pathIdentifier);
        avatarPreview.innerHTML = `<img src="${displayUrl}" alt="Avatar Preview" />`;
        userAvatarInput.value = pathIdentifier;
    }

    async function loadUsers(page = 1, searchTerm = '') {
        currentPage = page;
        currentSearchTerm = searchTerm;
        try {
            const result = await window.api.getUsers({ 
                page: currentPage, 
                limit: ITEMS_PER_PAGE, 
                searchTerm: currentSearchTerm 
            });

            if (result && result.users && typeof result.total !== 'undefined') {
                usersCache = result.users;
                totalUsers = result.total;
            } else {
                console.error("Unexpected data format from getUsers:", result);
                usersCache = [];
                totalUsers = 0;
            }
            renderTable();
            renderPagination();
        } catch (error) {
            console.error("Failed to load users:", error);
            usersCache = [];
            totalUsers = 0;
            renderTable();
            renderPagination();
            Swal.fire('خطأ!', 'فشل تحميل قائمة المستخدمين.', 'error');
        }
    }

    // --- START: renderTable() MODIFIED ---
    function renderTable() {
        if (!usersTableBody) return;
        if (!usersCache || usersCache.length === 0) {
            const colCount = usersTableBody.closest('table').querySelector('thead th').length || 4;
            usersTableBody.innerHTML = `<tr><td colspan="${colCount}" style="text-align: center;">لا يوجد مستخدمون لعرضهم</td></tr>`;
            return;
        }
        usersTableBody.innerHTML = usersCache.map(user => {
            const avatarUrl = resolveAvatarPath(user.avatar);
            const defaultAvatarUrl = resolveAvatarPath('default-avatar.png');
            // تحويل الدور إلى صيغة مناسبة للـ class
            const roleClass = user.role.toLowerCase().replace(/\s+/g, '-');
            
            return `
                <tr class="role-row role-${roleClass}">
                    <td><img src="${avatarUrl}" alt="Avatar" class="table-avatar" loading="lazy" onerror="this.src='${defaultAvatarUrl}'"></td>
                    <td>${user.username}</td>
                    <td><span class="table-role-badge">${user.role}</span></td> 
                    <td class="actions-cell">
                        <button class="btn btn-secondary edit-btn" data-id="${user.id}"><i class="fas fa-edit"></i> تعديل</button>
                        <button class="btn btn-danger delete-btn" data-id="${user.id}"><i class="fas fa-trash"></i> حذف</button>
                    </td>
                </tr>
            `;
        }).join('');
    }
    // --- END: renderTable() MODIFIED ---

    function renderPagination() {
        if (!paginationContainer) return;
        const totalPages = Math.ceil(totalUsers / ITEMS_PER_PAGE);
        
        if (totalPages <= 1) {
            paginationContainer.innerHTML = '';
            return;
        }
        paginationContainer.innerHTML = `
            <button class="btn btn-secondary pagination-btn" data-page="${currentPage - 1}" ${currentPage === 1 ? 'disabled' : ''}>السابق</button>
            <span id="page-info">صفحة ${currentPage} من ${totalPages}</span>
            <button class="btn btn-secondary pagination-btn" data-page="${currentPage + 1}" ${currentPage >= totalPages ? 'disabled' : ''}>التالي</button>
        `;
    }

    permissionsGrid.addEventListener('change', suggestRoleName);

    userForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const permissions = {};
        permissionsGrid.querySelectorAll('input[type="checkbox"]').forEach(checkbox => {
            permissions[checkbox.dataset.page] = checkbox.checked;
        });
        
        const userData = {
            id: userIdInput.value ? parseInt(userIdInput.value) : null,
            username: usernameInput.value,
            password: passwordInput.value,
            permissions: permissions,
            role: roleInput.value,
            avatar: userAvatarInput.value
        };

        try {
            let result;
            if (userData.id) {
                result = await window.api.updateUser(userData);
            } else {
                if (!userData.password) {
                    Swal.fire('خطأ', 'يجب إدخال كلمة مرور للمستخدم الجديد.', 'error');
                    return;
                }
                result = await window.api.addUser(userData);
            }
            if (result.success) {
                Swal.fire('تم الحفظ!', 'تم حفظ بيانات المستخدم بنجاح.', 'success');
                closeUserModal();
                loadUsers(userData.id ? currentPage : 1, '');
            } else {
                throw new Error(result.message || 'اسم المستخدم موجود بالفعل.');
            }
        } catch (error) {
            console.error("Error saving user:", error);
            Swal.fire('خطأ!', error.message, 'error');
        }
    });

    usersTableBody.addEventListener('click', async (e) => {
        const target = e.target.closest('button');
        if (!target) return;
        const id = parseInt(target.dataset.id);

        if (target.classList.contains('edit-btn')) {
            const user = usersCache.find(u => u.id === id);
            if(user) openUserModal(user);
        } else if (target.classList.contains('delete-btn')) {
            const result = await Swal.fire({
                title: 'هل أنت متأكد؟', text: "سيتم حذف هذا المستخدم نهائياً!", icon: 'warning',
                showCancelButton: true, confirmButtonColor: '#dc3545',
                cancelButtonText: 'إلغاء', confirmButtonText: 'نعم، قم بالحذف'
            });
            if (result.isConfirmed) {
                try {
                    const deleteResult = await window.api.deleteUser(id);
                    if (deleteResult.success) {
                        Swal.fire('تم الحذف!', 'تم حذف المستخدم بنجاح.', 'success');
                        if (usersCache.length === 1 && currentPage > 1) {
                            currentPage--;
                        }
                        loadUsers(currentPage, currentSearchTerm);
                    } else {
                        Swal.fire('خطأ!', deleteResult.message, 'error');
                    }
                } catch (error) {
                    Swal.fire('خطأ!', 'فشل حذف المستخدم.', 'error');
                }
            }
        }
    });

    paginationContainer.addEventListener('click', (e) => {
        const target = e.target.closest('.pagination-btn');
        if (target && !target.disabled) {
            const page = parseInt(target.dataset.page);
            loadUsers(page, currentSearchTerm);
        }
    });

    searchInput.addEventListener('keyup', () => {
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(() => {
            loadUsers(1, searchInput.value);
        }, 300);
    });

    addUserBtn.addEventListener('click', () => openUserModal());
    userModalCloseBtn.addEventListener('click', closeUserModal);
    window.addEventListener('click', (e) => {
        if (e.target === userModal) {
            closeUserModal();
        }
    });
    
    avatarOptionsWrapper.addEventListener('click', (e) => {
        const target = e.target.closest('.avatar-icon');
        if (target) {
            selectAvatar(target.dataset.path);
        }
    });

    uploadAvatarBtn.addEventListener('click', async () => {
        try {
            const newImagePath = await window.api.uploadUserImage();
            if (newImagePath) {
                selectAvatar(newImagePath);
            }
        } catch (error) {
            console.error("Error uploading user image:", error);
            Swal.fire('خطأ!', 'فشل رفع الصورة.', 'error');
        }
    });

    // --- Initializations ---
    setupPredefinedAvatars();
    loadUsers(1);
}