import { generateInvoiceHTML } from './invoice-template.js';
import { showPreviewModal } from './ui/modal-helpers.js';

export function init(appSettings) {
    let peakHoursChartInstance = null;
    let flatpickrInstance = null;
    let salesDataCache = [];
    let currentPage = 1;
    const itemsPerPage = 10; // تم التعديل إلى 10
    let searchTimeout;

    // --- DOM Elements ---
    const filterButtons = document.querySelectorAll('.filter-btn');
    const dateRangePicker = document.getElementById('date-range-picker');
    
    // KPIs
    const totalRevenueEl = document.getElementById('total-revenue');
    const totalInvoicesEl = document.getElementById('total-invoices');
    const totalExpensesEl = document.getElementById('total-expenses');
    const costOfGoodsSoldEl = document.getElementById('cost-of-goods-sold');
    const grossProfitEl = document.getElementById('gross-profit');
    const netProfitAfterExpensesEl = document.getElementById('net-profit-after-expenses');

    // Tables & Charts
    const salesTableBody = document.querySelector('#sales-table tbody');
    const bestSellersTableBody = document.querySelector('#best-sellers-table tbody');
    const cashierPerformanceTableBody = document.querySelector('#cashier-performance-table tbody');
    const peakHoursChartCanvas = document.getElementById('peak-hours-chart')?.getContext('2d');
    const paginationControls = document.getElementById('pagination-container');

    // Search
    const invoiceSearchInput = document.getElementById('invoice-search-input');

    // Refund Modal
    const partialRefundModal = document.getElementById('partial-refund-modal');
    const closeRefundModalBtn = document.getElementById('close-refund-modal');
    const cancelPartialRefundBtn = document.getElementById('cancel-partial-refund-btn');
    const confirmPartialRefundBtn = document.getElementById('confirm-partial-refund-btn');
    const confirmFullRefundBtn = document.getElementById('confirm-full-refund-btn');
    const refundModalInvoiceIdEl = document.getElementById('refund-modal-invoice-id');
    const refundModalTotalAmountEl = document.getElementById('refund-modal-total-amount');
    const refundModalRefundAmountEl = document.getElementById('refund-modal-refund-amount');
    const refundItemsTableBody = document.getElementById('refund-items-table-body');
    let currentSaleDetails = null;

    if (!filterButtons.length || !peakHoursChartCanvas) return;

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
                    loadAllReports(null, null, range);
                }
            }
        });
    }

    filterButtons.forEach(button => {
        button.addEventListener('click', () => {
            filterButtons.forEach(btn => btn.classList.remove('active'));
            button.classList.add('active');
            invoiceSearchInput.value = '';
            if (flatpickrInstance) flatpickrInstance.clear();
            loadAllReports(button.dataset.filter);
        });
    });

    invoiceSearchInput.addEventListener('keyup', () => {
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(() => {
            const searchTerm = invoiceSearchInput.value.trim();
            if (searchTerm) {
                filterButtons.forEach(btn => btn.classList.remove('active'));
                if (flatpickrInstance) flatpickrInstance.clear();
                loadAllReports(null, searchTerm);
            } else {
                refreshCurrentView();
            }
        }, 300);
    });

    salesTableBody.addEventListener('click', async (e) => {
        const target = e.target.closest('button');
        if (!target) return;
        const saleId = parseInt(target.dataset.id);
        if (target.classList.contains('refund-btn')) {
            try {
                const { saleDetails, saleItems, partialRefunds } = await window.api.getSaleDetails(saleId);
                openPartialRefundModal(saleDetails, saleItems, partialRefunds);
            } catch (error) {
                Swal.fire('خطأ!', error.message || 'فشل جلب تفاصيل الفاتورة.', 'error');
            }
        }
        if (target.classList.contains('details-btn')) {
            try {
                const { saleDetails, saleItems } = await window.api.getSaleDetails(saleId);
                const invoiceHtml = generateInvoiceHTML(saleDetails, saleItems, appSettings);
                showPreviewModal(`تفاصيل الفاتورة رقم ${saleId}`, invoiceHtml);
            } catch (error) {
                Swal.fire('خطأ!', 'فشل عرض تفاصيل الفاتورة.', 'error');
            }
        }
    });
    
    paginationControls.addEventListener('click', (e) => {
        const target = e.target.closest('button');
        if (target && !target.disabled) {
            currentPage = parseInt(target.dataset.page);
            renderSalesPage();
        }
    });

    function closePartialRefundModal() {
        partialRefundModal.style.display = 'none';
        refundItemsTableBody.innerHTML = '';
        currentSaleDetails = null;
    }
    closeRefundModalBtn.addEventListener('click', closePartialRefundModal);
    cancelPartialRefundBtn.addEventListener('click', closePartialRefundModal);

    confirmFullRefundBtn.addEventListener('click', async () => {
        const saleId = currentSaleDetails.id;
        const result = await Swal.fire({
            title: 'هل أنت متأكد؟', text: "سيتم إرجاع هذه الفاتورة بالكامل!", icon: 'warning',
            showCancelButton: true, confirmButtonColor: '#dc3545',
            cancelButtonText: 'إلغاء', confirmButtonText: 'نعم، قم بالإرجاع'
        });
        if (result.isConfirmed) {
            try {
                const currentUser = window.AppState.getCurrentUser();
                await window.api.processRefund({ saleId, userId: currentUser.id });
                Swal.fire('تم!', 'تمت عملية الإرجاع بنجاح.', 'success');
                closePartialRefundModal();
                refreshCurrentView();
            } catch (error) {
                Swal.fire('خطأ!', error.message || 'فشلت عملية الإرجاع.', 'error');
            }
        }
    });
    
    confirmPartialRefundBtn.addEventListener('click', async () => {
        const itemsToRefund = [];
        let totalRefundAmount = 0;
        let isInputValid = true;
        refundItemsTableBody.querySelectorAll('tr').forEach(row => {
            const quantityInput = row.querySelector('input[type="number"]');
            const originalQuantity = parseFloat(quantityInput.dataset.originalQuantity);
            const returnedQuantity = parseFloat(quantityInput.dataset.returnedQuantity || 0);
            const refundQuantity = parseFloat(quantityInput.value);
            const pricePerItem = parseFloat(quantityInput.dataset.price);
            if (refundQuantity > 0) {
                if (refundQuantity + returnedQuantity > originalQuantity) {
                    isInputValid = false;
                    Swal.fire('خطأ!', `الكمية المرتجعة لمنتج ${row.dataset.productName} لا يمكن أن تتجاوز الكمية المتبقية (${originalQuantity - returnedQuantity}).`, 'error');
                    return;
                }
                itemsToRefund.push({
                    product_id: parseInt(row.dataset.productId), quantity: refundQuantity,
                    price_per_item: pricePerItem, product_name: row.dataset.productName,
                    original_sale_item_id: parseInt(row.dataset.originalSaleItemId)
                });
                totalRefundAmount += refundQuantity * pricePerItem;
            }
        });
        if (!isInputValid) return;
        if (itemsToRefund.length === 0) {
            Swal.fire('تنبيه!', 'الرجاء إدخال كمية واحدة على الأقل للإرجاع.', 'warning');
            return;
        }
        const originalSaleTotal = currentSaleDetails.total_amount;
        const refundPercentage = totalRefundAmount / originalSaleTotal;
        const manualDiscountAmount = (currentSaleDetails.manual_discount_amount || 0) * refundPercentage;
        const pointsToDeduct = (currentSaleDetails.loyalty_points || 0) * refundPercentage;
        const result = await Swal.fire({
            title: 'هل أنت متأكد؟',
            html: `سيتم إرجاع منتجات بقيمة إجمالية قدرها <span class="text-danger font-weight-bold">${formatCurrency(totalRefundAmount)}</span>.`,
            icon: 'warning', showCancelButton: true, confirmButtonColor: '#dc3545',
            cancelButtonText: 'إلغاء', confirmButtonText: 'نعم، قم بالإرجاع'
        });
        if (result.isConfirmed) {
            try {
                const currentUser = window.AppState.getCurrentUser();
                await window.api.processPartialRefund({
                    saleId: currentSaleDetails.id, userId: currentUser.id, itemsToRefund,
                    totalRefundAmount, manualDiscountAmount, pointsToDeduct, originalSaleTotal
                });
                Swal.fire('تم!', 'تمت عملية الإرجاع بنجاح.', 'success');
                closePartialRefundModal();
                refreshCurrentView();
            } catch (error) {
                Swal.fire('خطأ!', error.message || 'فشلت عملية الإرجاع.', 'error');
            }
        }
    });

    function openPartialRefundModal(saleDetails, saleItems, existingRefunds) {
        currentSaleDetails = saleDetails;
        refundModalInvoiceIdEl.textContent = saleDetails.id;
        refundModalTotalAmountEl.textContent = formatCurrency(saleDetails.total_amount);
        refundModalRefundAmountEl.textContent = formatCurrency(0);
        renderRefundItems(saleItems, existingRefunds);
        partialRefundModal.style.display = 'flex';
    }

    function renderRefundItems(saleItems, existingRefunds) {
        const returnedQuantities = {};
        existingRefunds.forEach(refund => {
            if (refund.original_sale_id === currentSaleDetails.id) {
                refund.saleItems.forEach(item => {
                    returnedQuantities[item.product_id] = (returnedQuantities[item.product_id] || 0) + Math.abs(item.quantity);
                });
            }
        });
        refundItemsTableBody.innerHTML = saleItems.map(item => {
            const returnedQuantity = returnedQuantities[item.product_id] || 0;
            const remainingQuantity = item.quantity - returnedQuantity;
            if (remainingQuantity <= 0) return '';
            return `<tr data-product-id="${item.product_id}" data-original-sale-item-id="${item.id}" data-product-name="${item.product_name}">
                        <td>${item.product_name}</td>
                        <td>${item.quantity}</td>
                        <td>${formatCurrency(item.price_per_item)}</td>
                        <td>
                            <input type="number" class="form-control" style="width: 80px; text-align: center; border-radius: 5px; padding: 5px;" min="0" max="${remainingQuantity}" value="0"
                                   data-price="${item.price_per_item}" data-original-quantity="${item.quantity}" data-returned-quantity="${returnedQuantity}">
                        </td>
                    </tr>`;
        }).join('');
        refundItemsTableBody.querySelectorAll('input[type="number"]').forEach(input => {
            input.addEventListener('input', calculateRefundAmount);
        });
    }

    function calculateRefundAmount() {
        let total = 0;
        refundItemsTableBody.querySelectorAll('tr').forEach(row => {
            const quantityInput = row.querySelector('input[type="number"]');
            const refundQuantity = parseFloat(quantityInput.value);
            const pricePerItem = parseFloat(quantityInput.dataset.price);
            if (refundQuantity > 0) total += refundQuantity * pricePerItem;
        });
        refundModalRefundAmountEl.textContent = formatCurrency(total);
    }
    
    async function loadAllReports(filter = null, searchTerm = null, range = null) {
        try {
            let salesData;
            let analyticsData;
            let dateRange = range || getDateRange(filter);
            if (searchTerm) {
                salesData = await window.api.getSalesByTerm(searchTerm);
                const currentFilter = document.querySelector('.filter-btn.active')?.dataset.filter || 'today';
                const analyticsRange = getDateRange(currentFilter);
                analyticsData = await window.api.getAnalytics(analyticsRange);
            } else {
                [salesData, analyticsData] = await Promise.all([
                    window.api.getSales(dateRange),
                    window.api.getAnalytics(dateRange)
                ]);
            }
            salesDataCache = salesData;
            currentPage = 1;
            renderKpis(salesData, analyticsData);
            renderSalesPage();
            if (analyticsData.success && !searchTerm) {
                renderBestSellers(analyticsData.bestSellers);
                renderCashierPerformance(analyticsData.cashierPerformance);
                renderPeakHoursChart(analyticsData.peakHours);
            }
        } catch (error) {
            Swal.fire('خطأ', 'فشل تحميل بيانات التقارير.', 'error');
        }
    }
    
    function renderKpis(sales, analyticsData) {
        // حساب إجمالي الإيرادات من قائمة المبيعات التي تم جلبها
        const totalRevenue = sales.reduce((sum, s) => sum + s.total_amount, 0);
        
        // استخدام عدد الفواتير مباشرة من بيانات التحليلات
        const completedInvoicesCount = analyticsData.order_count;
        
        const totalExpenses = analyticsData.totalExpenses || 0;
        const totalCostOfGoodsSold = analyticsData.totalCostOfGoodsSold || 0;
        
        // حساب صافي الربح الإجمالي
        const grossProfit = totalRevenue - totalCostOfGoodsSold;
        
        // حساب صافي الربح بعد المصروفات
        const netProfitAfterExpenses = grossProfit - totalExpenses;
        
        totalInvoicesEl.textContent = completedInvoicesCount;
        totalRevenueEl.textContent = formatCurrency(totalRevenue);
        costOfGoodsSoldEl.textContent = formatCurrency(totalCostOfGoodsSold);
        grossProfitEl.textContent = formatCurrency(grossProfit);
        totalExpensesEl.textContent = formatCurrency(totalExpenses);
        netProfitAfterExpensesEl.textContent = formatCurrency(netProfitAfterExpenses);
    }

    function renderSalesPage() {
        const startIndex = (currentPage - 1) * itemsPerPage;
        const endIndex = startIndex + itemsPerPage;
        const pageItems = salesDataCache.slice(startIndex, endIndex);
        renderSalesTable(pageItems, salesDataCache);
        renderPagination(salesDataCache.length);
    }

    // --- START: Updated Pagination Function ---
    function renderPagination(totalItems) {
        const totalPages = Math.ceil(totalItems / itemsPerPage);
        paginationControls.innerHTML = '';
        if (totalPages <= 1) return;
        paginationControls.innerHTML = `
            <button class="btn btn-secondary pagination-btn" data-page="${currentPage - 1}" ${currentPage === 1 ? 'disabled' : ''}>السابق</button>
            <span id="page-info">صفحة ${currentPage} من ${totalPages}</span>
            <button class="btn btn-secondary pagination-btn" data-page="${currentPage + 1}" ${currentPage >= totalPages ? 'disabled' : ''}>التالي</button>
        `;
    }
    // --- END: Updated Pagination Function ---

    function renderSalesTable(sales, allSalesData) {
        const salesToDisplay = sales.filter(s => !(s.status === 'refunded' && s.original_sale_id === null));
        salesTableBody.innerHTML = salesToDisplay.map(s => {
            let rowClass = '', statusText = 'مكتملة', refundButton = '', detailsButton = `<button class="btn btn-secondary details-btn" data-id="${s.id}"><i class="fas fa-eye"></i> التفاصيل</button>`;
            const relatedRefunds = allSalesData.filter(refund => refund.original_sale_id === s.id);
            if (s.status === 'refunded') {
                rowClass = 'refunded-original-sale'; statusText = 'مرتجع بالكامل'; refundButton = '';
            } else if (relatedRefunds.length > 0) {
                rowClass = 'partial-refund-sale'; statusText = 'مرتجع جزئي';
                refundButton = `<button class="btn btn-danger refund-btn" data-id="${s.id}"><i class="fas fa-undo"></i> إرجاع</button>`;
            } else {
                statusText = 'مكتملة';
                refundButton = `<button class="btn btn-danger refund-btn" data-id="${s.id}"><i class="fas fa-undo"></i> إرجاع</button>`;
            }
            return `<tr class="${rowClass}">
                        <td>${s.id}</td>
                        <td>${s.username || 'N/A'}</td>
                        <td>${s.customer_name || 'بدون اسم'}</td>
                        <td><span class="status ${s.status}">${statusText}</span></td>
                        <td>${formatCurrency(s.total_amount)}</td>
                        <td>${s.payment_method}</td>
                        <td>${new Date(s.created_at).toLocaleString('ar-EG')}</td>
                        <td class="actions-cell">${detailsButton}${refundButton}</td>
                    </tr>`;
        }).join('');
    }

    function renderBestSellers(data) {
        bestSellersTableBody.innerHTML = data.map(item => `<tr><td>${item.product_name}</td><td>${item.total_quantity}</td></tr>`).join('');
    }

    function renderCashierPerformance(data) {
        cashierPerformanceTableBody.innerHTML = data.map(item => `<tr><td>${item.username}</td><td>${item.invoice_count}</td><td>${formatCurrency(item.total_sales)}</td></tr>`).join('');
    }

    function renderPeakHoursChart(peakHours) {
        function formatHour12(hour) {
            const h = parseInt(hour, 10); if (h === 0) return '12 ص'; if (h < 12) return `${h} ص`;
            if (h === 12) return '12 م'; return `${h - 12} م`;
        }
        const labels = Array.from({ length: 24 }, (_, i) => formatHour12(i));
        const data = Array(24).fill(0);
        if (peakHours) peakHours.forEach(h => { data[parseInt(h.hour, 10)] = h.sales_count; });
        if (peakHoursChartInstance) peakHoursChartInstance.destroy();
        const gradient = peakHoursChartCanvas.createLinearGradient(0, 0, 0, 400);
        gradient.addColorStop(0, 'rgba(37, 99, 235, 0.6)');
        gradient.addColorStop(1, 'rgba(37, 99, 235, 0.1)');
        peakHoursChartInstance = new Chart(peakHoursChartCanvas, {
            type: 'bar',
            data: { labels: labels, datasets: [{
                label: 'عدد الفواتير', data: data, backgroundColor: gradient,
                borderColor: 'rgba(37, 99, 235, 1)', borderWidth: 1, borderRadius: 5,
                hoverBackgroundColor: 'rgba(37, 99, 235, 0.9)' }]
            },
            options: { responsive: true, maintainAspectRatio: false,
                scales: {
                    y: { beginAtZero: true, ticks: { stepSize: 1, color: '#6b7280' }, grid: { color: 'rgba(200, 200, 200, 0.1)' } },
                    x: { ticks: { color: '#6b7280' }, grid: { display: false } }
                },
                plugins: { legend: { display: false },
                    tooltip: { backgroundColor: '#1f2937', titleColor: '#ffffff', bodyColor: '#e5e7eb', padding: 10, cornerRadius: 5,
                        callbacks: {
                            title: (context) => `الساعة: ${context[0].label}`,
                            label: (context) => `عدد الفواتير: ${context.raw}`
                        }
                    }
                }
            }
        });
    }

    function getDateRange(filter) {
        const end = new Date(), start = new Date();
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
        const pad = (num) => num.toString().padStart(2, '0');
        return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
    }

    function formatCurrency(amount) {
        return new Intl.NumberFormat('ar-EG', { style: 'currency', currency: appSettings.currency || 'EGP' }).format(amount || 0);
    }
    
    function refreshCurrentView() {
        const activeButton = document.querySelector('.filter-btn.active');
        const searchTerm = invoiceSearchInput.value.trim();
        if (searchTerm) {
             loadAllReports(null, searchTerm);
        } else if (activeButton) {
            loadAllReports(activeButton.dataset.filter);
        } else if (flatpickrInstance && flatpickrInstance.selectedDates.length === 2) {
            const range = {
                start: toSQLiteString(flatpickrInstance.selectedDates[0]),
                end: toSQLiteString(flatpickrInstance.selectedDates[1], true)
            };
            loadAllReports(null, null, range);
        } else {
            loadAllReports('today');
        }
    }

    window.api.onSalesUpdate(refreshCurrentView);
    initializeDatepicker();
    loadAllReports('today');
}