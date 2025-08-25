export function init(appSettings) {
    console.log("Salesperson management script initialized.");

    // --- DOM Elements ---
    const salespersonModal = document.getElementById('salesperson-modal');
    if (!salespersonModal) return;
    const addSalespersonBtn = document.getElementById('add-salesperson-btn');
    const modalCloseBtn = salespersonModal.querySelector('.close-btn');
    const modalTitle = document.getElementById('modal-title');
    const salespersonForm = document.getElementById('salesperson-form');
    const salespersonIdInput = document.getElementById('salesperson-id');
    const salespersonNameInput = document.getElementById('salesperson-name');
    const salespersonPhoneInput = document.getElementById('salesperson-phone');
    const salespersonIsActiveInput = document.getElementById('salesperson-is-active');
    const salespersonsTableBody = document.querySelector('#salespersons-table tbody');
    const searchInput = document.getElementById('search-input');
    const paginationContainer = document.getElementById('pagination-container');

    // --- State Management ---
    let salespersonsCache = [];
    let currentPage = 1;
    const ITEMS_PER_PAGE = 10;
    let totalSalespersons = 0;
    let currentSearchTerm = '';
    let searchTimeout;

    // --- Modal Control ---
    function openSalespersonModal(salesperson = null) {
        salespersonForm.reset();
        if (salesperson) {
            modalTitle.textContent = 'تعديل بيانات البائع';
            salespersonIdInput.value = salesperson.id;
            salespersonNameInput.value = salesperson.name;
            salespersonPhoneInput.value = salesperson.phone || '';
            salespersonIsActiveInput.checked = !!salesperson.is_active;
        } else {
            modalTitle.textContent = 'إضافة بائع جديد';
            salespersonIdInput.value = '';
            salespersonIsActiveInput.checked = true; // Default to active
        }
        salespersonModal.style.display = 'flex';
    }

    function closeSalespersonModal() {
        salespersonModal.style.display = 'none';
    }

    // --- Data & Rendering ---
    function formatCurrency(amount) {
        return new Intl.NumberFormat('ar-EG', { style: 'currency', currency: appSettings.currency || 'EGP' }).format(amount || 0);
    }

    async function loadSalespersons(page = 1, searchTerm = '') {
        currentPage = page;
        currentSearchTerm = searchTerm;
        try {
            const response = await window.api.getSalespersons({
                page: currentPage,
                limit: ITEMS_PER_PAGE,
                searchTerm: currentSearchTerm
            });

            if (response.success) {
                salespersonsCache = response.data.salespersons;
                totalSalespersons = response.data.total;
                renderTable();
                renderPagination();
            } else {
                console.error("Failed to load salespersons:", response.message);
                Swal.fire('خطأ', response.message || 'فشل تحميل قائمة البائعين.', 'error');
            }
        } catch (error) {
            console.error("Error loading salespersons:", error);
            Swal.fire('خطأ', 'حدث خطأ أثناء تحميل قائمة البائعين.', 'error');
        }
    }

    function renderTable() {
        if (!salespersonsTableBody) return;
        salespersonsTableBody.innerHTML = '';
        if (!salespersonsCache || salespersonsCache.length === 0) {
            const colCount = salespersonsTableBody.closest('table').querySelector('thead th').length || 6;
            salespersonsTableBody.innerHTML = `<tr><td colspan="${colCount}" style="text-align: center;">لا يوجد بائعون لعرضهم</td></tr>`;
            return;
        }

        salespersonsTableBody.innerHTML = salespersonsCache.map(sp => `
            <tr>
                <td>${sp.name}</td>
                <td>${sp.phone || 'لا يوجد'}</td>
                <td>${sp.total_sales_count}</td>
                <td>${formatCurrency(sp.total_sales_amount)}</td>
                <td>${sp.is_active ? '<span class="status-badge status-active">نشط</span>' : '<span class="status-badge status-inactive">غير نشط</span>'}</td>
                <td class="actions-cell">
                    <button class="btn btn-secondary edit-btn" data-id="${sp.id}"><i class="fas fa-edit"></i> تعديل</button>
                    <button class="btn btn-danger delete-btn" data-id="${sp.id}"><i class="fas fa-trash"></i> حذف</button>
                </td>
            </tr>
        `).join('');
    }

    function renderPagination() {
        if (!paginationContainer) return;
        const totalPages = Math.ceil(totalSalespersons / ITEMS_PER_PAGE);
        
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

    // --- Event Listeners ---
    salespersonForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const salespersonData = {
            id: salespersonIdInput.value ? parseInt(salespersonIdInput.value) : null,
            name: salespersonNameInput.value.trim(),
            phone: salespersonPhoneInput.value.trim() || null,
            is_active: salespersonIsActiveInput.checked ? 1 : 0
        };

        if (!salespersonData.name) {
            Swal.fire('خطأ!', 'اسم البائع مطلوب.', 'error');
            return;
        }

        try {
            let response;
            if (salespersonData.id) {
                response = await window.api.updateSalesperson(salespersonData);
            } else {
                response = await window.api.addSalesperson(salespersonData);
            }

            if (response.success) {
                Swal.fire('تم الحفظ!', 'تم حفظ بيانات البائع بنجاح.', 'success');
                closeSalespersonModal();
                loadSalespersons(salespersonData.id ? currentPage : 1, '');
            } else {
                Swal.fire('خطأ!', response.message, 'error');
            }
        } catch (error) {
            console.error("Error saving salesperson:", error);
            Swal.fire('خطأ!', 'حدث خطأ أثناء حفظ بيانات البائع.', 'error');
        }
    });

    salespersonsTableBody.addEventListener('click', async (e) => {
        const target = e.target.closest('button');
        if (!target) return;
        const id = parseInt(target.dataset.id);

        if (target.classList.contains('edit-btn')) {
            const salesperson = salespersonsCache.find(s => s.id === id);
            if (salesperson) {
                openSalespersonModal(salesperson);
            }
        } else if (target.classList.contains('delete-btn')) {
            const result = await Swal.fire({
                title: 'هل أنت متأكد؟', text: "سيتم حذف هذا البائع نهائياً!", icon: 'warning',
                showCancelButton: true, confirmButtonColor: '#d33',
                cancelButtonText: 'إلغاء', confirmButtonText: 'نعم، قم بالحذف'
            });

            if (result.isConfirmed) {
                try {
                    const response = await window.api.deleteSalesperson(id);
                    if (response.success) {
                        Swal.fire('تم الحذف!', 'تم حذف البائع بنجاح.', 'success');
                        if (salespersonsCache.length === 1 && currentPage > 1) {
                            currentPage--;
                        }
                        loadSalespersons(currentPage, currentSearchTerm);
                    } else {
                        Swal.fire('خطأ!', response.message, 'error');
                    }
                } catch (error) {
                    console.error('Failed to delete salesperson:', error);
                    Swal.fire('خطأ!', 'فشل حذف البائع.', 'error');
                }
            }
        }
    });

    searchInput.addEventListener('keyup', () => {
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(() => {
            loadSalespersons(1, searchInput.value);
        }, 300);
    });

    paginationContainer.addEventListener('click', (e) => {
        const target = e.target.closest('.pagination-btn');
        if (target && !target.disabled) {
            const page = parseInt(target.dataset.page);
            loadSalespersons(page, currentSearchTerm);
        }
    });

    addSalespersonBtn.addEventListener('click', () => openSalespersonModal());
    modalCloseBtn.addEventListener('click', closeSalespersonModal);
    window.addEventListener('click', (e) => {
        if (e.target === salespersonModal) {
            closeSalespersonModal();
        }
    });

    // --- Initial Load ---
    loadSalespersons();
}