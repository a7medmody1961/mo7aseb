export function init() {
    // --- State Variables for Pagination & Data ---
    const itemsPerPage = 20;
    let currentPage = 1;
    let totalPages = 0;
    
    // --- Pagination Elements ---
    const prevPageBtn = document.getElementById('prev-page-btn');
    const nextPageBtn = document.getElementById('next-page-btn');
    const pageInfoSpan = document.getElementById('page-info');
    
    // --- Modal Elements for Add/Edit Customer ---
    const customerModal = document.getElementById('customer-modal');
    if (!customerModal) return; // Exit if the main modal is not on the page

    const addCustomerBtn = document.getElementById('add-customer-btn');
    const customerForm = document.getElementById('customer-form');
    const modalTitle = document.getElementById('modal-title');
    const customerIdInput = document.getElementById('customer-id');
    const customerNameInput = document.getElementById('customer-name');
    const customerPhoneInput = document.getElementById('customer-phone');
    const customerAddressInput = document.getElementById('customer-address');
    const customerModalCloseBtn = customerModal.querySelector('.close-btn');

    // --- Other Page Elements ---
    const customersTableBody = document.querySelector('#customers-table tbody');
    const addressModal = document.getElementById('address-modal');
    const addressModalCloseBtn = addressModal.querySelector('.close-btn');
    const modalCustomerName = document.getElementById('modal-customer-name');
    const modalCustomerIdInput = document.getElementById('modal-customer-id');
    const addressesList = document.getElementById('addresses-list');
    const addAddressForm = document.getElementById('add-address-form');
    const newAddressInput = document.getElementById('new-address');
    
    const customerTransactionsModal = document.getElementById('customer-transactions-modal');
    const transactionsModalCloseBtn = customerTransactionsModal.querySelector('.close-btn');
    const transactionsCustomerName = document.getElementById('transactions-customer-name');
    const transactionsTableBody = document.getElementById('transactions-table-body');

    const importCustomersBtn = document.getElementById('import-customers-btn');
    const exportCustomersBtn = document.getElementById('export-customers-btn');
    const downloadCustomersTemplateBtn = document.getElementById('download-customers-template-btn');

    const customerSearchInput = document.getElementById('customer-search');
    const sortBySelect = document.getElementById('sort-by');

    /**
     * Fetches customers from the main process with pagination, search, and sort parameters,
     * and then renders the table and pagination controls.
     */
    async function fetchAndRenderCustomers() {
        try {
            const searchTerm = customerSearchInput.value.toLowerCase().trim();
            const sortBy = sortBySelect.value;
            const offset = (currentPage - 1) * itemsPerPage;
            
            // Assuming the main process handler will be updated to accept these parameters.
            const { customers, totalCount } = await window.api.getCustomers({
                limit: itemsPerPage,
                offset: offset,
                searchTerm: searchTerm,
                sortBy: sortBy
            });
            
            // Calculate total pages and update state
            totalPages = Math.ceil(totalCount / itemsPerPage);
            
            // Render the table with the fetched customers
            renderTable(customers);
            
            // Render the pagination controls
            renderPaginationControls();
            
        } catch (error) {
            console.error('Failed to load customers:', error);
            Swal.fire('خطأ', 'فشل تحميل قائمة العملاء.', 'error');
        }
    }

    /**
     * Renders the table with a given array of customer data.
     * @param {Array} customers - The array of customer objects to display.
     */
    function renderTable(customers) {
        customersTableBody.innerHTML = customers.map(c => `
            <tr>
                <td>${c.name}</td>
                <td>${c.phone}</td>
                <td>${c.default_address || 'لا يوجد'}</td>
                <td>${new Intl.NumberFormat('ar-EG', { style: 'currency', currency: 'EGP' }).format(c.total_spent || 0)}</td>
                <td>${c.order_count || 0}</td>
                <td>${c.total_earned_loyalty_points || 0}</td>
                <td>${c.loyalty_points || 0}</td>
                <td>${c.total_redeemed_loyalty_points || 0}</td>
                <td class="actions-cell">
                    <button class="btn btn-warning edit-btn" data-id="${c.id}">تعديل</button>
                    <button class="btn btn-secondary manage-addr-btn" data-id="${c.id}" data-name="${c.name}">إدارة العناوين</button>
                    <button class="btn btn-info view-transactions-btn" data-id="${c.id}" data-name="${c.name}">عرض المعاملات</button>
                    <button class="btn btn-danger delete-btn" data-id="${c.id}">حذف</button>
                </td>
            </tr>
        `).join('');
    }

    /**
     * Dynamically renders the pagination info.
     */
    function renderPaginationControls() {
        pageInfoSpan.textContent = `صفحة ${currentPage} من ${totalPages}`;
        
        // Update button states
        prevPageBtn.disabled = currentPage === 1;
        nextPageBtn.disabled = currentPage === totalPages || totalPages === 0;
    }

    // --- Modal Logic ---
    function openCustomerModal(customer = null) {
        customerForm.reset();
        if (customer) {
            modalTitle.textContent = 'تعديل بيانات العميل';
            customerIdInput.value = customer.id;
            customerNameInput.value = customer.name;
            customerPhoneInput.value = customer.phone;
            customerAddressInput.value = customer.default_address || '';
        } else {
            modalTitle.textContent = 'إضافة عميل جديد';
            customerIdInput.value = '';
        }
        customerModal.style.display = 'flex';
    }

    function closeCustomerModal() {
        customerModal.style.display = 'none';
    }

    customerForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = customerIdInput.value;
        const customerData = {
            name: customerNameInput.value,
            phone: customerPhoneInput.value,
            address: customerAddressInput.value
        };

        try {
            if (id) {
                await window.api.updateCustomer({ id, ...customerData });
                Swal.fire('تم التحديث!', 'تم تحديث بيانات العميل بنجاح.', 'success');
            } else {
                await window.api.addCustomer(customerData);
                Swal.fire('تم بنجاح!', 'تمت إضافة العميل بنجاح.', 'success');
            }
            closeCustomerModal();
            fetchAndRenderCustomers();
        } catch (error) {
            console.error('Failed to save customer:', error);
            Swal.fire('خطأ', error.message || 'فشلت عملية حفظ العميل. قد يكون رقم الهاتف مسجل من قبل.', 'error');
        }
    });

    customersTableBody.addEventListener('click', async (e) => {
        const target = e.target.closest('button');
        if (!target) return;
        
        const id = target.dataset.id;
        // Fetch a single customer to ensure we have the most up-to-date data before editing.
        const customer = await window.api.getCustomerById(id);

        if (target.classList.contains('edit-btn')) {
            if (customer) {
                openCustomerModal(customer);
            }
        } else if (target.classList.contains('delete-btn')) {
            const result = await Swal.fire({
                title: 'هل أنت متأكد؟',
                text: "سيتم حذف العميل وكل بياناته المرتبطة به!",
                icon: 'warning',
                showCancelButton: true,
                confirmButtonColor: '#d33',
                cancelButtonText: 'إلغاء',
                confirmButtonText: 'نعم، قم بالحذف!'
            });
            if (result.isConfirmed) {
                try {
                    await window.api.deleteCustomer(id);
                    Swal.fire('تم الحذف!', 'تم حذف العميل بنجاح.', 'success');
                    fetchAndRenderCustomers();
                } catch (error) {
                    Swal.fire('خطأ', 'فشل حذف العميل.', 'error');
                }
            }
        } else if (target.classList.contains('manage-addr-btn')) {
            openAddressModal(id, target.dataset.name);
        } else if (target.classList.contains('view-transactions-btn')) {
            showCustomerTransactions(id, target.dataset.name);
        }
    });
    
    // --- Event Listeners for Modals and Controls ---
    addCustomerBtn.addEventListener('click', () => openCustomerModal());
    customerModalCloseBtn.addEventListener('click', closeCustomerModal);
    window.addEventListener('click', (e) => {
        if (e.target === customerModal) closeCustomerModal();
        if (e.target === addressModal) closeAddressModal();
        if (e.target === customerTransactionsModal) closeTransactionsModal();
    });

    customerSearchInput.addEventListener('input', () => {
        currentPage = 1; // Reset to first page on new search
        fetchAndRenderCustomers();
    });
    sortBySelect.addEventListener('change', () => {
        currentPage = 1; // Reset to first page on new sort
        fetchAndRenderCustomers();
    });

    // Pagination button event listeners
    prevPageBtn.addEventListener('click', () => {
        if (currentPage > 1) {
            currentPage--;
            fetchAndRenderCustomers();
        }
    });
    nextPageBtn.addEventListener('click', () => {
        if (currentPage < totalPages) {
            currentPage++;
            fetchAndRenderCustomers();
        }
    });


    // --- Address Modal Logic (largely unchanged) ---
    function openAddressModal(customerId, customerName) {
        modalCustomerName.textContent = `عناوين العميل: ${customerName}`;
        modalCustomerIdInput.value = customerId;
        loadAddressesForModal(customerId);
        addressModal.style.display = 'flex';
    }

    function closeAddressModal() {
        addressModal.style.display = 'none';
    }

    async function loadAddressesForModal(customerId) {
        const addresses = await window.api.getCustomerAddresses(customerId);
        addressesList.innerHTML = addresses.map(addr => `
            <li>
                <span class="address-text" data-id="${addr.id}" contenteditable="false">${addr.address}</span>
                <div class="address-actions">
                    <button class="btn btn-warning edit-addr-btn" data-id="${addr.id}">تعديل</button>
                    <button class="btn btn-success save-addr-btn" data-id="${addr.id}" style="display:none;">حفظ</button>
                    <button class="btn btn-danger delete-addr-btn" data-id="${addr.id}" data-customer-id="${customerId}">حذف</button>
                </div>
            </li>
        `).join('');
    }

    addressModalCloseBtn.addEventListener('click', closeAddressModal);

    addAddressForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const customerId = modalCustomerIdInput.value;
        const address = newAddressInput.value;
        await window.api.addCustomerAddress({ customerId, address });
        newAddressInput.value = '';
        loadAddressesForModal(customerId);
        fetchAndRenderCustomers();
    });

    addressesList.addEventListener('click', async (e) => {
        const target = e.target;
        const addressId = target.dataset.id;
        const customerId = modalCustomerIdInput.value;
        const addressTextElement = addressesList.querySelector(`span[data-id='${addressId}']`);
        const editBtn = addressesList.querySelector(`.edit-addr-btn[data-id='${addressId}']`);
        const saveBtn = addressesList.querySelector(`.save-addr-btn[data-id='${addressId}']`);

        if (target.classList.contains('delete-addr-btn')) {
            const result = await Swal.fire({
                title: 'هل أنت متأكد؟', text: 'سيتم حذف هذا العنوان نهائياً.', icon: 'warning',
                showCancelButton: true, confirmButtonColor: '#d33', cancelButtonText: 'إلغاء', confirmButtonText: 'نعم، قم بالحذف'
            });
            if (result.isConfirmed) {
                await window.api.deleteCustomerAddress(addressId);
                loadAddressesForModal(customerId);
                fetchAndRenderCustomers();
            }
        } else if (target.classList.contains('edit-addr-btn')) {
            if (addressTextElement) {
                addressTextElement.contentEditable = 'true';
                addressTextElement.focus();
                editBtn.style.display = 'none';
                saveBtn.style.display = 'inline-block';
            }
        } else if (target.classList.contains('save-addr-btn')) {
            if (addressTextElement) {
                addressTextElement.contentEditable = 'false';
                const newAddress = addressTextElement.textContent.trim();
                await window.api.updateCustomerAddress({ id: addressId, address: newAddress });
                editBtn.style.display = 'inline-block';
                saveBtn.style.display = 'none';
                Swal.fire('تم الحفظ!', 'تم تحديث العنوان بنجاح.', 'success');
                fetchAndRenderCustomers();
            }
        }
    });

    // --- Transactions Modal Logic (largely unchanged) ---
    function closeTransactionsModal() {
        customerTransactionsModal.style.display = 'none';
        transactionsTableBody.innerHTML = '';
    }
    
    async function showCustomerTransactions(customerId, customerName) {
        transactionsCustomerName.textContent = `سجل معاملات العميل: ${customerName}`;
        customerTransactionsModal.style.display = 'flex';

        try {
            const transactions = await window.api.getCustomerTransactions(customerId);
            renderTransactionsTable(transactions);
        } catch (error) {
            console.error('Failed to load customer transactions:', error);
            Swal.fire('خطأ', 'فشل تحميل سجل معاملات العميل.', 'error');
            transactionsTableBody.innerHTML = '<tr><td colspan="8">فشل تحميل البيانات.</td></tr>';
        }
    }

    function renderTransactionsTable(transactions) {
        if (transactions.length === 0) {
            transactionsTableBody.innerHTML = '<tr><td colspan="8">لا توجد معاملات لهذا العميل.</td></tr>';
            return;
        }
        const paymentMethodMap = { 'cash': 'نقدي', 'card': 'بطاقة' };
        const orderTypeMap = { 'dine_in': 'صالة', 'dine-in': 'صالة', 'takeaway': 'خارجي', 'delivery': 'توصيل' };
        transactionsTableBody.innerHTML = transactions.map(sale => {
            const saleDate = new Date(sale.created_at).toLocaleString('ar-EG', {
                year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit'
            });
            const paymentMethodDisplay = paymentMethodMap[(sale.payment_method || '').toLowerCase().trim()] || sale.payment_method;
            const orderTypeDisplay = orderTypeMap[(sale.order_type || '').toLowerCase().trim()] || sale.order_type;
            const productsList = sale.items.map(item => `<li>${item.product_name} (${item.quantity} x ${new Intl.NumberFormat('ar-EG', { style: 'currency', currency: 'EGP' }).format(item.price_per_item)})</li>`).join('');
            const discountDisplay = sale.manual_discount_amount > 0 ? `${new Intl.NumberFormat('ar-EG', { style: 'currency', currency: 'EGP' }).format(sale.manual_discount_amount)} (${sale.manual_discount_type === 'percentage' ? '%' : ''})` : 'لا يوجد';
            return `
                <tr>
                    <td>${sale.sale_id}</td>
                    <td>${saleDate}</td>
                    <td>${orderTypeDisplay}</td>
                    <td>${paymentMethodDisplay}</td>
                    <td>${discountDisplay}</td>
                    <td>${new Intl.NumberFormat('ar-EG', { style: 'currency', currency: 'EGP' }).format(sale.total_amount)}</td>
                    <td>${sale.loyalty_points || 0} نقطة</td>
                    <td><ul>${productsList}</ul></td>
                </tr>
            `;
        }).join('');
    }

    transactionsModalCloseBtn.addEventListener('click', closeTransactionsModal);

    // --- Import/Export Logic (unchanged) ---
    importCustomersBtn.addEventListener('click', async () => {
        const result = await window.api.importCustomersFromExcel();
        if (result.success) {
            Swal.fire('تم الاستيراد!', `تم استيراد ${result.count} عميل بنجاح.`, 'success');
            fetchAndRenderCustomers();
        } else {
            Swal.fire('خطأ في الاستيراد', result.message || 'فشل استيراد العملاء من Excel.', 'error');
        }
    });

    exportCustomersBtn.addEventListener('click', async () => {
        const result = await window.api.exportCustomersToExcel();
        if (result.success) {
            Swal.fire('تم التصدير!', `تم تصدير العملاء إلى: ${result.path}`, 'success');
        } else {
            Swal.fire('خطأ في التصدير', result.message || 'فشل تصدير العملاء إلى Excel.', 'error');
        }
    });

    if (downloadCustomersTemplateBtn) {
        downloadCustomersTemplateBtn.addEventListener('click', async () => {
            const result = await window.api.downloadCustomersTemplate();
            if (result.success) {
                Swal.fire('تم التحميل!', `تم تحميل قالب العملاء إلى: ${result.path}`, 'success');
            } else {
                Swal.fire('خطأ في التحميل', result.message || 'فشل تحميل قالب العملاء.', 'error');
            }
        });
    }

    // --- Initial Load ---
    fetchAndRenderCustomers();
    window.api.onCustomersUpdate(() => {
        currentPage = 1;
        fetchAndRenderCustomers();
    });
}
