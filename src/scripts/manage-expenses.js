export function init(appSettings) {
    // --- State Management ---
    let flatpickrInstance = null;
    let expensesCache = [];
    let currentPage = 1;
    const ITEMS_PER_PAGE = 10; // تم التعديل إلى 10
    let searchTimeout;

    // --- DOM Elements ---
    const expenseModal = document.getElementById('expense-modal');
    if (!expenseModal) return;

    // Main controls
    const filterButtons = document.querySelectorAll('.filter-btn');
    const dateRangePicker = document.getElementById('date-range-picker');
    const addExpenseBtn = document.getElementById('add-expense-btn');
    const printBtn = document.getElementById('print-expenses-btn');
    
    // Table and Search
    const expensesTableBody = document.querySelector('#expenses-table tbody');
    const searchInput = document.getElementById('search-input');
    const totalValueSpan = document.getElementById('total-expenses-value');
    const paginationContainer = document.getElementById('pagination-container');

    // Modal elements
    const modalCloseBtn = expenseModal.querySelector('.close-btn');
    const modalTitle = document.getElementById('modal-title');
    const expenseForm = document.getElementById('expense-form');
    const expenseIdInput = document.getElementById('expense-id');
    const descriptionInput = document.getElementById('description');
    const amountInput = document.getElementById('amount');
    const categoryInput = document.getElementById('category');

    // --- Initialization ---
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
                        end: toSQLiteString(selectedDates[1], true) // true to set to end of day
                    };
                    loadExpenses({ range });
                }
            }
        });
    }

    filterButtons.forEach(button => {
        button.addEventListener('click', () => {
            filterButtons.forEach(btn => btn.classList.remove('active'));
            button.classList.add('active');
            if (flatpickrInstance) flatpickrInstance.clear();
            loadExpenses({ filter: button.dataset.filter });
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

    // Modal listeners
    addExpenseBtn.addEventListener('click', () => openExpenseModal());
    modalCloseBtn.addEventListener('click', closeExpenseModal);
    window.addEventListener('click', (e) => {
        if (e.target === expenseModal) closeExpenseModal();
    });

    expenseForm.addEventListener('submit', handleFormSubmit);

    // Table action listeners
    expensesTableBody.addEventListener('click', handleTableActions);
    
    // Pagination listener
    paginationContainer.addEventListener('click', (e) => {
        const target = e.target.closest('button');
        if (target && !target.disabled) {
            const page = parseInt(target.dataset.page);
            renderPage(page);
        }
    });
    
    printBtn.addEventListener('click', printReport);


    // --- Data Loading and Rendering ---

    async function loadExpenses({ filter = null, range = null, searchTerm = '' } = {}) {
        const dateRange = range || getDateRange(filter);
        try {
            const allExpensesForPeriod = await window.api.getAllExpensesInRange(dateRange, searchTerm);
            
            expensesCache = allExpensesForPeriod;
            currentPage = 1;
            
            renderPage(currentPage);
            updateTotalAmount();

        } catch (error) {
            console.error("Failed to load expenses:", error);
            Swal.fire('خطأ!', 'فشل تحميل قائمة المصروفات.', 'error');
        }
    }
    
    function renderPage(page) {
        currentPage = page;
        const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
        const endIndex = startIndex + ITEMS_PER_PAGE;
        const pageItems = expensesCache.slice(startIndex, endIndex);

        renderTable(pageItems);
        renderPagination(expensesCache.length);
    }

    function renderTable(expenses) {
        expensesTableBody.innerHTML = '';
        if (!expenses || expenses.length === 0) {
            const colCount = expensesTableBody.closest('table').querySelector('thead th').length || 5;
            expensesTableBody.innerHTML = `<tr><td colspan="${colCount}" style="text-align: center;">لا توجد مصروفات تطابق البحث في الفترة المحددة.</td></tr>`;
            return;
        }
        expensesTableBody.innerHTML = expenses.map(expense => `
            <tr>
                <td>${expense.description}</td>
                <td>${formatCurrency(expense.amount)}</td>
                <td>${expense.category || '-'}</td>
                <td>${new Date(expense.created_at).toLocaleString('ar-EG')}</td>
                <td class="actions-cell">
                    <button class="btn btn-secondary edit-btn" data-id="${expense.id}"><i class="fas fa-edit"></i> تعديل</button>
                    <button class="btn btn-danger delete-btn" data-id="${expense.id}"><i class="fas fa-trash"></i> حذف</button>
                </td>
            </tr>
        `).join('');
    }

    // --- START: Updated Pagination Function ---
    function renderPagination(totalItems) {
        const totalPages = Math.ceil(totalItems / ITEMS_PER_PAGE);
        paginationContainer.innerHTML = '';
        if (totalPages <= 1) return;

        paginationContainer.innerHTML = `
            <button class="btn btn-secondary pagination-btn" data-page="${currentPage - 1}" ${currentPage === 1 ? 'disabled' : ''}>السابق</button>
            <span id="page-info">صفحة ${currentPage} من ${totalPages}</span>
            <button class="btn btn-secondary pagination-btn" data-page="${currentPage + 1}" ${currentPage >= totalPages ? 'disabled' : ''}>التالي</button>
        `;
    }
    // --- END: Updated Pagination Function ---
    
    function updateTotalAmount() {
        const total = expensesCache.reduce((sum, exp) => sum + exp.amount, 0);
        totalValueSpan.textContent = formatCurrency(total);
    }


    // --- Modal and Form Logic ---

    function openExpenseModal(expense = null) {
        expenseForm.reset();
        if (expense) {
            modalTitle.textContent = 'تعديل المصروف';
            expenseIdInput.value = expense.id;
            descriptionInput.value = expense.description;
            amountInput.value = expense.amount;
            categoryInput.value = expense.category || '';
        } else {
            modalTitle.textContent = 'إضافة مصروف جديد';
            expenseIdInput.value = '';
        }
        expenseModal.style.display = 'flex'; // Changed to flex for centering
    }

    function closeExpenseModal() {
        expenseModal.style.display = 'none';
    }

    async function handleFormSubmit(e) {
        e.preventDefault();
        const expenseData = {
            id: expenseIdInput.value ? parseInt(expenseIdInput.value) : null,
            description: descriptionInput.value,
            amount: parseFloat(amountInput.value),
            category: categoryInput.value.trim() || null,
        };

        if (!expenseData.description || isNaN(expenseData.amount) || expenseData.amount <= 0) {
            Swal.fire('خطأ', 'الرجاء ملء الوصف وإدخال مبلغ صحيح.', 'error');
            return;
        }

        try {
            await window.api.addExpense(expenseData);
            Swal.fire({ icon: 'success', title: 'تم حفظ المصروف بنجاح!', timer: 1500, showConfirmButton: false });
            
            closeExpenseModal();
            refreshCurrentView();
        } catch (error) {
            console.error("Error saving expense:", error);
            Swal.fire('خطأ!', 'حدث خطأ أثناء حفظ المصروف.', 'error');
        }
    }

    // --- Table Actions ---

    async function handleTableActions(e) {
        const target = e.target.closest('button');
        if (!target) return;
        
        const id = parseInt(target.dataset.id);
        const expense = expensesCache.find(exp => exp.id === id);

        if (target.classList.contains('edit-btn')) {
            openExpenseModal(expense);
        } else if (target.classList.contains('delete-btn')) {
            const result = await Swal.fire({
                title: 'هل أنت متأكد؟', text: "سيتم حذف هذا المصروف نهائياً!", icon: 'warning',
                showCancelButton: true, confirmButtonColor: '#d33',
                cancelButtonText: 'إلغاء', confirmButtonText: 'نعم، قم بالحذف'
            });

            if (result.isConfirmed) {
                try {
                    await window.api.deleteExpense(id);
                    Swal.fire('تم الحذف!', 'تم حذف المصروف بنجاح.', 'success');
                    refreshCurrentView();
                } catch (error) {
                    Swal.fire('خطأ!', 'فشل حذف المصروف.', 'error');
                }
            }
        }
    }


    // --- Helper Functions ---

    function getDateRange(filter) {
        const end = new Date();
        const start = new Date();
        
        switch (filter) {
            case 'today':
                start.setHours(0, 0, 0, 0);
                break;
            case 'last7days':
                start.setDate(start.getDate() - 6);
                start.setHours(0, 0, 0, 0);
                break;
            case 'thismonth':
                start.setDate(1);
                start.setHours(0, 0, 0, 0);
                break;
            case 'thisyear':
                start.setMonth(0, 1);
                start.setHours(0, 0, 0, 0);
                break;
        }
        
        return { start: toSQLiteString(start), end: toSQLiteString(end, true) };
    }

    function toSQLiteString(date, endOfDay = false) {
        if (endOfDay) date.setHours(23, 59, 59, 999);
        return date.toISOString().slice(0, 19).replace('T', ' ');
    };

    function formatCurrency(amount) {
        return new Intl.NumberFormat('ar-EG', { style: 'currency', currency: appSettings.currency || 'EGP' }).format(amount || 0);
    }
    
    function refreshCurrentView() {
        const activeButton = document.querySelector('.filter-btn.active');
        const searchTerm = searchInput.value.trim();
        
        if (activeButton) {
            loadExpenses({ filter: activeButton.dataset.filter, searchTerm });
        } else if (flatpickrInstance && flatpickrInstance.selectedDates.length === 2) {
            const range = {
                start: toSQLiteString(flatpickrInstance.selectedDates[0]),
                end: toSQLiteString(flatpickrInstance.selectedDates[1], true)
            };
            loadExpenses({ range, searchTerm });
        } else {
            // Default view if no filter is active
            loadExpenses({ filter: 'today', searchTerm });
        }
    }

    async function printReport() {
        const printWindow = window.open('', 'PRINT', 'height=600,width=800');
        printWindow.document.write('<html><head><title>تقرير المصروفات</title>');
        printWindow.document.write('<style>body{font-family: sans-serif; direction: rtl;} table{width: 100%; border-collapse: collapse;} th, td{border: 1px solid #ddd; padding: 8px; text-align: right;} th{background-color: #f2f2f2;}</style>');
        printWindow.document.write('</head><body>');
        
        const activeButton = document.querySelector('.filter-btn.active');
        let dateInfo = '';
        if (activeButton) {
            dateInfo = activeButton.textContent;
        } else if (flatpickrInstance && flatpickrInstance.selectedDates.length === 2) {
            const start = flatpickrInstance.selectedDates[0].toLocaleDateString('ar-EG');
            const end = flatpickrInstance.selectedDates[1].toLocaleDateString('ar-EG');
            dateInfo = `من ${start} إلى ${end}`;
        }
        
        printWindow.document.write(`<h1>تقرير المصروفات (${dateInfo})</h1>`);
        
        let tableHTML = '<table><thead><tr><th>الوصف</th><th>المبلغ</th><th>التصنيف</th><th>التاريخ</th></tr></thead><tbody>';
        expensesCache.forEach(expense => {
            tableHTML += `
                <tr>
                    <td>${expense.description}</td>
                    <td>${formatCurrency(expense.amount)}</td>
                    <td>${expense.category || '-'}</td>
                    <td>${new Date(expense.created_at).toLocaleString('ar-EG')}</td>
                </tr>
            `;
        });
        tableHTML += '</tbody></table>';
        printWindow.document.write(tableHTML);
        
        printWindow.document.write(`<h2>الإجمالي: ${totalValueSpan.textContent}</h2>`);
        printWindow.document.write('</body></html>');
        printWindow.document.close();
        printWindow.focus();
        setTimeout(() => { printWindow.print(); printWindow.close(); }, 250);
    }

    // --- Initial Load ---
    initializeDatepicker();
    loadExpenses({ filter: 'today' });
}