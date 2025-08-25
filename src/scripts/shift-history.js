// --- Global State ---
let shiftsCache = [];
let currentPage = 1;
const ITEMS_PER_PAGE = 10; // تم التعديل إلى 10
let flatpickrInstance = null;
let appSettingsCache = null;
let searchTimeout;

// --- DOM Elements ---
let shiftsTableBody, shiftDetailsModal, searchInput, paginationControls, filterButtons, dateRangePicker;
let modalCloseButtons, detailUsername, detailStartTime, detailEndTime, detailStartingCash, detailEndingCash, detailTotalSales, modalShiftId;
let shiftSalesTableBody, shiftExpensesTableBody, printShiftDetailsBtn;

export function init(appSettings) {
    appSettingsCache = appSettings;
    cleanup(); 
    
    if (!setupDOMReferences()) {
        console.error("Shift History page setup failed: one or more critical elements are missing.");
        return;
    }
    
    attachEventListeners();
    initializeDatepicker();
    loadClosedShifts({ filter: 'today' });
}

function setupDOMReferences() {
    shiftsTableBody = document.getElementById('shifts-table-body');
    shiftDetailsModal = document.getElementById('shiftDetailsModal');
    searchInput = document.getElementById('search-input');
    paginationControls = document.getElementById('pagination-container');
    filterButtons = document.querySelectorAll('.filter-btn');
    dateRangePicker = document.getElementById('date-range-picker');
    
    modalCloseButtons = shiftDetailsModal.querySelectorAll('.close-btn, #cancel-shift-modal-btn');
    detailUsername = document.getElementById('detailUsername');
    detailStartTime = document.getElementById('detailStartTime');
    detailEndTime = document.getElementById('detailEndTime');
    detailStartingCash = document.getElementById('detailStartingCash');
    detailEndingCash = document.getElementById('detailEndingCash');
    detailTotalSales = document.getElementById('detailTotalSales');
    modalShiftId = document.getElementById('modalShiftId');
    shiftSalesTableBody = document.getElementById('shift-sales-table-body');
    shiftExpensesTableBody = document.getElementById('shift-expenses-table-body');
    printShiftDetailsBtn = document.getElementById('print-shift-details-btn');

    return shiftsTableBody && shiftDetailsModal && searchInput && paginationControls && filterButtons.length > 0;
}

function attachEventListeners() {
    filterButtons.forEach(button => {
        button.addEventListener('click', () => {
            filterButtons.forEach(btn => btn.classList.remove('active'));
            button.classList.add('active');
            if (flatpickrInstance) flatpickrInstance.clear();
            loadClosedShifts({ filter: button.dataset.filter, searchTerm: searchInput.value.trim() });
        });
    });

    // --- START: Auto Search Event Listener ---
    searchInput.addEventListener('keyup', () => {
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(() => {
            refreshCurrentView();
        }, 300); // 300ms delay
    });
    // --- END: Auto Search Event Listener ---

    shiftsTableBody.addEventListener('click', (event) => {
        const button = event.target.closest('.view-details-btn');
        if (button) {
            showShiftDetails(button.dataset.shiftId);
        }
    });
    
    modalCloseButtons.forEach(btn => btn.addEventListener('click', () => shiftDetailsModal.style.display = 'none'));
    window.addEventListener('click', (event) => {
        if (event.target === shiftDetailsModal) {
            shiftDetailsModal.style.display = 'none';
        }
    });

    paginationControls.addEventListener('click', (e) => {
        const target = e.target.closest('button');
        if (target && !target.disabled) {
            renderPage(parseInt(target.dataset.page));
        }
    });
    
    printShiftDetailsBtn.addEventListener('click', () => {
        const contentToPrint = shiftDetailsModal.querySelector('.modal-body').innerHTML;
        window.api.printContent(contentToPrint);
    });
}


function initializeDatepicker() {
    flatpickrInstance = flatpickr(dateRangePicker, {
        mode: "range",
        dateFormat: "Y-m-d",
        locale: "ar",
        onChange: function(selectedDates) {
            if (selectedDates.length === 2) {
                filterButtons.forEach(btn => btn.classList.remove('active'));
                const range = {
                    start: toSQLiteString(selectedDates[0]),
                    end: toSQLiteString(selectedDates[1], true)
                };
                loadClosedShifts({ range, searchTerm: searchInput.value.trim() });
            }
        }
    });
}

async function loadClosedShifts({ filter = null, range = null, searchTerm = '' } = {}) {
    shiftsTableBody.innerHTML = `<tr><td colspan="9" style="text-align: center;">جارٍ تحميل الورديات...</td></tr>`;

    try {
        const result = await window.api.getAllClosedShifts({ dateRange: range || getDateRange(filter), searchTerm });
        shiftsCache = result.shifts;
        renderPage(1);
    } catch (error) {
        console.error('Failed to load closed shifts:', error);
        shiftsTableBody.innerHTML = `<tr><td colspan="9" style="text-align: center; color: var(--color-danger);">حدث خطأ أثناء تحميل الورديات.</td></tr>`;
        Swal.fire('خطأ', 'فشل تحميل سجل الورديات: ' + error.message, 'error');
    }
}


function renderPage(page) {
    currentPage = page;
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    const endIndex = startIndex + ITEMS_PER_PAGE;
    const pageItems = shiftsCache.slice(startIndex, endIndex);

    renderTable(pageItems);
    renderPagination(shiftsCache.length);
}


function renderTable(shifts) {
    shiftsTableBody.innerHTML = ''; 
    if (!shifts || shifts.length === 0) {
        const colCount = shiftsTableBody.closest('table').querySelector('thead th').length || 9;
        shiftsTableBody.innerHTML = `<tr><td colspan="${colCount}" style="text-align: center;">لا توجد ورديات تطابق البحث في الفترة المحددة.</td></tr>`;
        return;
    }

    shiftsTableBody.innerHTML = shifts.map(shift => `
        <tr>
            <td>${shift.id}</td>
            <td>${shift.username || 'غير معروف'}</td>
            <td>${new Date(shift.start_time).toLocaleString('ar-EG')}</td>
            <td>${shift.end_time ? new Date(shift.end_time).toLocaleString('ar-EG') : 'قيد العمل'}</td>
            <td>${formatCurrency(shift.starting_cash)}</td>
            <td>${shift.ending_cash ? formatCurrency(shift.ending_cash) : 'N/A'}</td>
            <td>${shift.total_sales ? formatCurrency(shift.total_sales) : 'N/A'}</td>
            <td><span class="status-badge status-active">مغلقة</span></td>
            <td class="actions-cell">
                <button class="btn btn-secondary view-details-btn" data-shift-id="${shift.id}">
                    <i class="fas fa-eye"></i> التفاصيل
                </button>
            </td>
        </tr>
    `).join('');
}

// --- START: Updated Pagination Function ---
function renderPagination(totalItems) {
    const totalPages = Math.ceil(totalItems / ITEMS_PER_PAGE);
    paginationControls.innerHTML = '';
    if (totalPages <= 1) return;

    paginationControls.innerHTML = `
        <button class="btn btn-secondary pagination-btn" data-page="${currentPage - 1}" ${currentPage === 1 ? 'disabled' : ''}>السابق</button>
        <span id="page-info">صفحة ${currentPage} من ${totalPages}</span>
        <button class="btn btn-secondary pagination-btn" data-page="${currentPage + 1}" ${currentPage >= totalPages ? 'disabled' : ''}>التالي</button>
    `;
}
// --- END: Updated Pagination Function ---

async function showShiftDetails(shiftId) {
    try {
        const { shift, sales, expenses } = await window.api.getShiftDetails(shiftId);
        if (shift) {
            modalShiftId.textContent = shift.id;
            detailUsername.textContent = shift.username || 'غير معروف';
            detailStartTime.textContent = new Date(shift.start_time).toLocaleString('ar-EG');
            detailEndTime.textContent = shift.end_time ? new Date(shift.end_time).toLocaleString('ar-EG') : 'قيد العمل';
            detailStartingCash.textContent = formatCurrency(shift.starting_cash);
            detailEndingCash.textContent = shift.ending_cash ? formatCurrency(shift.ending_cash) : 'N/A';
            detailTotalSales.textContent = shift.total_sales ? formatCurrency(shift.total_sales) : 'N/A';

            shiftSalesTableBody.innerHTML = sales && sales.length > 0 ? sales.map(sale => `
                <tr>
                    <td>${sale.id}</td>
                    <td>${sale.customer_name || 'بدون اسم'}</td>
                    <td>${formatCurrency(sale.total_amount)}</td>
                    <td>${sale.payment_method}</td>
                    <td>${new Date(sale.created_at).toLocaleString('ar-EG')}</td>
                </tr>
            `).join('') : '<tr><td colspan="5" style="text-align: center;">لا توجد مبيعات لهذه الوردية.</td></tr>';

            shiftExpensesTableBody.innerHTML = expenses && expenses.length > 0 ? expenses.map(expense => `
                <tr>
                    <td>${expense.description}</td>
                    <td>${formatCurrency(expense.amount)}</td>
                    <td>${expense.category || 'عام'}</td>
                    <td>${new Date(expense.created_at).toLocaleString('ar-EG')}</td>
                </tr>
            `).join('') : '<tr><td colspan="4" style="text-align: center;">لا توجد مصروفات لهذه الوردية.</td></tr>';
            
            shiftDetailsModal.style.display = 'flex';
        } else {
            Swal.fire('لم يتم العثور', 'لم يتم العثور على تفاصيل الوردية المطلوبة.', 'warning');
        }
    } catch (error) {
        console.error(`Failed to load shift details for ID ${shiftId}:`, error);
        Swal.fire('خطأ', 'فشل تحميل تفاصيل الوردية: ' + error.message, 'error');
    }
}

// --- Helper Functions ---

function getDateRange(filter) {
    const end = new Date();
    const start = new Date();
    switch (filter) {
        case 'today': start.setHours(0, 0, 0, 0); break;
        case 'last7days': start.setDate(start.getDate() - 6); start.setHours(0, 0, 0, 0); break;
        case 'thismonth': start.setDate(1); start.setHours(0, 0, 0, 0); break;
        case 'thisyear': start.setMonth(0, 1); start.setHours(0, 0, 0, 0); break;
    }
    return { start: toSQLiteString(start), end: toSQLiteString(end, true) };
}

function toSQLiteString(date, endOfDay = false) {
    if (endOfDay) date.setHours(23, 59, 59, 999);
    return date.toISOString().slice(0, 19).replace('T', ' ');
}

function formatCurrency(amount) {
    return new Intl.NumberFormat('ar-EG', { style: 'currency', currency: appSettingsCache?.currency || 'EGP' }).format(amount || 0);
}

function refreshCurrentView() {
    const activeButton = document.querySelector('.filter-btn.active');
    const searchTerm = searchInput.value.trim();
    if (activeButton) {
        loadClosedShifts({ filter: activeButton.dataset.filter, searchTerm });
    } else if (flatpickrInstance && flatpickrInstance.selectedDates.length === 2) {
        const range = {
            start: toSQLiteString(flatpickrInstance.selectedDates[0]),
            end: toSQLiteString(flatpickrInstance.selectedDates[1], true)
        };
        loadClosedShifts({ range, searchTerm });
    } else {
        loadClosedShifts({ filter: 'today', searchTerm });
    }
}

export function cleanup() {
    // This function can be expanded to remove specific listeners if this script is re-initialized multiple times
}