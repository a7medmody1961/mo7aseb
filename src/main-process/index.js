const authHandlers = require('./auth-handlers');
const productHandlers = require('./product-handlers');
const saleHandlers = require('./sale-handlers');
const shiftHandlers = require('./shift-handlers');
const settingsHandlers = require('./settings-handlers');
const soundHandler = require('./sound-handler');
const userHandlers = require('./user-handlers');
const reportHandlers = require('./report-handlers');
const customerHandlers = require('./customer-handlers');
const licenseHandlers = require('./license-handler');
const expenseHandlers = require('./expense-handlers');
const salespersonHandlers = require('./salesperson-handlers'); 
const excelHandler = require('./excel-handler');
const hardwareHandler = require('./hardware-handler');
const imageHandler = require('./image-handler');

function initializeAllHandlers(ipcMain, getMainWindow) {
    console.log("Initializing all IPC handlers...");
    
    authHandlers(ipcMain);
    productHandlers(ipcMain, getMainWindow);
    saleHandlers(ipcMain, getMainWindow);
    shiftHandlers(ipcMain, getMainWindow);
    settingsHandlers(ipcMain);
    soundHandler(ipcMain);
    userHandlers(ipcMain);
    reportHandlers(ipcMain);
    customerHandlers(ipcMain);
    licenseHandlers(ipcMain);
    // This line correctly initializes our updated expense handlers
    expenseHandlers(ipcMain); 
    excelHandler(ipcMain, getMainWindow);
    hardwareHandler(ipcMain);
    salespersonHandlers(ipcMain); 
    
    // --- بداية التعديل ---
    // تم تمرير getMainWindow إلى معالج الصور
    // ليتمكن من فتح نوافذ الحوار المتعلقة بالنافذة الرئيسية
    imageHandler(ipcMain, getMainWindow);
    // --- نهاية التعديل ---

    console.log("...All handlers initialized successfully.");
}

module.exports = { initializeAllHandlers };
