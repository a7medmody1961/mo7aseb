const db = require('../../database');

module.exports = (ipcMain) => {
    ipcMain.handle('settings:get', () => {
        try {
            // هذا الجزء يعمل بشكل جيد ولا يحتاج لتعديل
            const settingsArray = db.prepare('SELECT * FROM settings').all();
            const settingsObject = settingsArray.reduce((obj, item) => {
                obj[item.key] = item.value;
                return obj;
            }, {});
            return settingsObject;
        } catch (error) {
            console.error("Failed to get settings:", error);
            return {}; // إرجاع كائن فارغ في حالة الخطأ
        }
    });

    ipcMain.handle('settings:update', (event, settings) => {
        try {
            // تم التغيير إلى 'INSERT OR REPLACE' لضمان إضافة الإعدادات الجديدة وتحديث القديمة
            const stmt = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');
            
            const updateMany = db.transaction(() => {
                for (const key in settings) {
                    // التأكد من أن القيمة ليست كائنًا معقدًا وتحويل القيم المنطقية إلى نص
                    const value = typeof settings[key] === 'boolean' ? String(settings[key]) : settings[key];
                    stmt.run(key, value);
                }
            });

            updateMany();
            return { success: true };
        } catch (error) {
            console.error("Failed to update settings:", error);
            return { success: false, message: error.message };
        }
    });
};
