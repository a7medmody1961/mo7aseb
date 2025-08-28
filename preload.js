// =================================================================
// START DEBUGGING PRELOAD.JS
console.log("!!! PRELOAD SCRIPT IS RUNNING - VERSION: NEW-DEBUG-001 !!!");
// =================================================================

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
    // --- DEBUGGING LOG ---
    _debug_message: "API Bridge is being created! Version: NEW-DEBUG-001",

    // --- General & Auth ---
    getAppPath: () => ipcRenderer.invoke('get-app-path'),
    getCurrentUser: () => ipcRenderer.invoke('get-current-user'),
    login: (credentials) => ipcRenderer.invoke('login', credentials),
    loginSuccess: (user) => ipcRenderer.send('login-successful', user),
    logout: () => ipcRenderer.send('app:logout'),
    getMachineId: () => ipcRenderer.invoke('license:get-machine-id'),
    activateLicense: (key) => ipcRenderer.invoke('license:activate', key),
    getPageHtml: (pageName) => ipcRenderer.invoke('get-page-html', pageName),

    // --- Shifts ---
    startShift: (shiftData) => ipcRenderer.invoke('shift:start', shiftData),
    endShift: (shiftData) => ipcRenderer.invoke('shift:end', shiftData),
    getActiveShift: () => ipcRenderer.invoke('shift:getActive'),
    getAllClosedShifts: (options) => ipcRenderer.invoke('shift:getAllClosed', options),
    getShiftDetails: (shiftId) => ipcRenderer.invoke('shift:getDetails', shiftId),

    // --- Products ---
    getProducts: (options) => ipcRenderer.invoke('products:get', options),
    getProductById: (id) => ipcRenderer.invoke('products:get-by-id', id), // <-- [تمت الإضافة هنا]
    getImagesPath: () => ipcRenderer.invoke('get-images-path'), // <-- [تمت الإضافة هنا]
    addProduct: (product) => ipcRenderer.invoke('products:add', product),
    updateProduct: (product) => ipcRenderer.invoke('products:update', product),
    deleteProduct: (id) => ipcRenderer.invoke('products:delete', id),
    selectImage: () => ipcRenderer.invoke('products:select-image'),
    exportProductsToExcel: () => ipcRenderer.invoke('products:export-excel'),
    importProductsFromExcel: () => ipcRenderer.invoke('products:import-excel'),
    getProductVariants: (productId) => ipcRenderer.invoke('products:get-variants'),
    downloadProductsTemplate: () => ipcRenderer.invoke('products:download-template'),

    // --- Categories ---
    getCategories: (options) => ipcRenderer.invoke('categories:get', options),
    addCategory: (name) => ipcRenderer.invoke('categories:add', name),
    updateCategory: (category) => ipcRenderer.invoke('categories:update', category),
    deleteCategory: (id) => ipcRenderer.invoke('categories:delete', id),

    // --- Users ---
    getUsers: (options) => ipcRenderer.invoke('users:get', options),
    addUser: (user) => ipcRenderer.invoke('users:add', user),
    updateUser: (user) => ipcRenderer.invoke('users:update', user),
    deleteUser: (id) => ipcRenderer.invoke('users:delete', id),
    updateUserPermissions: (userId, permissions) => ipcRenderer.invoke('users:updatePermissions', userId, permissions),
    uploadUserImage: () => ipcRenderer.invoke('upload-user-image'),

    // --- Salespersons ---
    getSalespersons: (options) => ipcRenderer.invoke('salespersons:get', options),
    getAllSalespersons: () => ipcRenderer.invoke('get-all-salespersons'),
    addSalesperson: (salespersonData) => ipcRenderer.invoke('add-salesperson', salespersonData),
    updateSalesperson: (salespersonData) => ipcRenderer.invoke('update-salesperson', salespersonData),
    deleteSalesperson: (id) => ipcRenderer.invoke('delete-salesperson', id),

    // --- Sales ---
    finalizeSale: (saleData) => ipcRenderer.invoke('sales:finalize', saleData),
    getSales: (dateRange) => ipcRenderer.invoke('sales:get', dateRange),
    getSalesById: (invoiceId) => ipcRenderer.invoke('sales:get-by-id', invoiceId),
    getSaleDetails: (saleId) => ipcRenderer.invoke('sales:get-details', saleId),
    processRefund: (data) => ipcRenderer.invoke('sales:process-refund', data),
    processPartialRefund: (data) => ipcRenderer.invoke('sales:process-partial-refund', data),

    // --- Reports ---
    getAnalytics: (dateRange) => ipcRenderer.invoke('reports:get-analytics', dateRange),

    // --- Customers ---
    getCustomers: (options) => ipcRenderer.invoke('customers:get', options),
    searchCustomers: (query) => ipcRenderer.invoke('customers:search', query),
    addCustomer: (customer) => ipcRenderer.invoke('customers:add', customer),
    updateCustomer: (customer) => ipcRenderer.invoke('customers:update', customer),
    deleteCustomer: (id) => ipcRenderer.invoke('customers:delete', id),
    getCustomerAddresses: (customerId) => ipcRenderer.invoke('customers:get-addresses', customerId),

    // --- Expenses (MODIFIED SECTION) ---
    getAllExpensesInRange: (dateRange, searchTerm) => ipcRenderer.invoke('expenses:getAllInRange', dateRange, searchTerm),
    addExpense: (expense) => ipcRenderer.invoke('expenses:add', expense),
    deleteExpense: (id) => ipcRenderer.invoke('expenses:delete', id),

    // --- Settings ---
    getSettings: () => ipcRenderer.invoke('settings:get'),
    updateSettings: (settings) => ipcRenderer.invoke('settings:update', settings),

    // --- Hardware & System ---
    playSound: (soundName) => ipcRenderer.send('play-sound', soundName),
    printContent: (html) => ipcRenderer.invoke('hardware:print', html),
    openCashDrawer: () => ipcRenderer.send('cash-drawer:open'),

    // --- App State ---
    AppState: {
        getCurrentUser: () => ipcRenderer.invoke('app-state:get-user'),
        getActiveShift: () => ipcRenderer.invoke('app-state:get-shift'),
    },

    // --- Listeners ---
    onTriggerSound: (callback) => ipcRenderer.on('trigger-sound', (event, soundName) => callback(soundName)),
    onProductsUpdate: (callback) => ipcRenderer.on('products-updated', () => callback()),
    onCategoriesUpdate: (callback) => ipcRenderer.on('categories-updated', () => callback()),
    onSalesUpdate: (callback) => ipcRenderer.on('sales-updated', () => callback()),
    onCustomersUpdate: (callback) => ipcRenderer.on('customers-updated', () => callback()),

    on: (channel, callback) => {
        const subscription = (event, ...args) => callback(...args);
        ipcRenderer.on(channel, subscription);
        return () => {
            ipcRenderer.removeListener(channel, subscription);
        };
    },

    removeListener: (channel, handler) => {
        ipcRenderer.removeListener(channel, handler);
    },
});