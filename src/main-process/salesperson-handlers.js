const db = require('../../database');

/**
 * تهيئة معالجات IPC للبائعين (Salespersons).
 * @param {Electron.IpcMain} ipcMain - كائن IPC الرئيسي من Electron.
 */
function initializeSalespersonHandlers(ipcMain) {
    console.log("Initializing Salesperson IPC handlers...");

    /**
     * معدل: جلب البائعين مع إحصائياتهم ودعم تقسيم الصفحات والبحث (لصفحة الإدارة).
     */
    ipcMain.handle('salespersons:get', async (event, { page = 1, limit = 10, searchTerm = '' }) => {
        try {
            const offset = (page - 1) * limit;
            let whereClause = '';
            const params = [];
            const countParams = [];

            if (searchTerm) {
                whereClause = 'WHERE s.name LIKE ? OR s.phone LIKE ?';
                const searchTermParam = `%${searchTerm}%`;
                params.push(searchTermParam, searchTermParam);
                countParams.push(searchTermParam, searchTermParam);
            }

            const countQuery = `SELECT COUNT(s.id) as total FROM salespersons s ${whereClause}`;
            const { total } = db.prepare(countQuery).get(...countParams);

            const dataQuery = `
                SELECT 
                    s.id, s.name, s.phone, s.is_active,
                    COALESCE(SUM(CASE WHEN sa.status = 'completed' THEN sa.total_amount ELSE 0 END), 0) as total_sales_amount,
                    COALESCE(COUNT(CASE WHEN sa.status = 'completed' THEN sa.id END), 0) as total_sales_count
                FROM salespersons s
                LEFT JOIN sales sa ON s.id = sa.salesperson_id
                ${whereClause}
                GROUP BY s.id, s.name, s.phone, s.is_active
                ORDER BY s.name ASC
                LIMIT ? OFFSET ?
            `;
            params.push(limit, offset);
            const salespersons = db.prepare(dataQuery).all(...params);

            return { success: true, data: { salespersons, total } };
        } catch (error) {
            console.error('Failed to get salespersons with stats:', error.message);
            return { success: false, message: error.message, data: { salespersons: [], total: 0 } };
        }
    });

    /**
     * START: FIX - Re-added handler for the POS view dropdown.
     * هذه الدالة تجلب كل البائعين النشطين لاستخدامهم في قائمة نقطة البيع.
     */
    ipcMain.handle('get-all-salespersons', async () => {
        try {
            const salespersons = db.prepare("SELECT id, name FROM salespersons WHERE is_active = 1 ORDER BY name ASC").all();
            return { success: true, data: salespersons };
        } catch (error) {
            console.error('Failed to get active salespersons for dropdown:', error.message);
            return { success: false, message: error.message };
        }
    });
    // END: FIX

    ipcMain.handle('add-salesperson', async (event, salespersonData) => {
        try {
            const { name, phone } = salespersonData;
            if (!name) {
                return { success: false, message: 'اسم البائع مطلوب.' };
            }
            const stmt = db.prepare("INSERT INTO salespersons (name, phone) VALUES (?, ?)");
            const info = stmt.run(name, phone || null);
            return { success: true, data: { id: info.lastInsertRowid, ...salespersonData } };
        } catch (error) {
            console.error('Failed to add salesperson:', error.message);
            if (error.message.includes('UNIQUE constraint failed')) {
                return { success: false, message: 'يوجد بائع بنفس الاسم أو رقم الهاتف.' };
            }
            return { success: false, message: error.message };
        }
    });

    ipcMain.handle('update-salesperson', async (event, salespersonData) => {
        try {
            const { id, name, phone, is_active } = salespersonData;
            if (!id || !name) {
                return { success: false, message: 'معرف البائع واسمه مطلوبان للتحديث.' };
            }
            const stmt = db.prepare("UPDATE salespersons SET name = ?, phone = ?, is_active = ? WHERE id = ?");
            const info = stmt.run(name, phone || null, is_active, id);
            if (info.changes === 0) {
                return { success: false, message: 'لم يتم العثور على البائع أو لم يتم إجراء أي تغيير.' };
            }
            return { success: true, data: salespersonData };
        } catch (error) {
            console.error('Failed to update salesperson:', error.message);
            if (error.message.includes('UNIQUE constraint failed')) {
                return { success: false, message: 'يوجد بائع آخر بنفس الاسم أو رقم الهاتف.' };
            }
            return { success: false, message: error.message };
        }
    });

    ipcMain.handle('delete-salesperson', async (event, salespersonId) => {
        try {
            const stmt = db.prepare("DELETE FROM salespersons WHERE id = ?");
            const info = stmt.run(salespersonId);
            if (info.changes === 0) {
                return { success: false, message: 'لم يتم العثور على البائع.' };
            }
            return { success: true, message: 'تم حذف البائع بنجاح.' };
        } catch (error) {
            console.error('Failed to delete salesperson:', error.message);
            return { success: false, message: error.message };
        }
    });

    ipcMain.handle('get-salesperson-by-id', async (event, id) => {
        try {
            const salesperson = db.prepare("SELECT * FROM salespersons WHERE id = ?").get(id);
            if (!salesperson) {
                return { success: false, message: 'لم يتم العثور على البائع.' };
            }
            return { success: true, data: salesperson };
        } catch (error) {
            console.error('Failed to get salesperson by ID:', error.message);
            return { success: false, message: error.message };
        }
    });

    console.log("...Salesperson IPC handlers initialized.");
}

module.exports = initializeSalespersonHandlers;
