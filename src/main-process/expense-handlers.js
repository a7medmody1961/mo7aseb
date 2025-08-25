const db = require('../../database');

function initializeExpenseHandlers() {
    const { ipcMain } = require('electron');

    /**
     * جديد: جلب كل المصروفات ضمن نطاق تاريخ معين مع دعم البحث.
     * هذه الدالة لا تستخدم ترقيم الصفحات، بل تعيد كل النتائج.
     * @param {object} dateRange - نطاق التواريخ.
     * @param {string} dateRange.start - تاريخ البداية.
     * @param {string} dateRange.end - تاريخ النهاية.
     * @param {string} searchTerm - مصطلح البحث (اختياري).
     * @returns {Array} - مصفوفة تحتوي على كل المصروفات المطابقة.
     */
    ipcMain.handle('expenses:getAllInRange', (event, dateRange, searchTerm = '') => {
        try {
            if (!dateRange || !dateRange.start || !dateRange.end) {
                throw new Error("Date range is required to get expenses.");
            }

            let query = 'SELECT * FROM expenses WHERE created_at BETWEEN ? AND ?';
            const params = [dateRange.start, dateRange.end];
            
            if (searchTerm) {
                query += ' AND (description LIKE ? OR category LIKE ?)';
                const searchTermParam = `%${searchTerm}%`;
                params.push(searchTermParam, searchTermParam);
            }

            query += ' ORDER BY created_at DESC';
            
            const expenses = db.prepare(query).all(...params);
            return expenses;

        } catch (error) {
            console.error("Failed to get all expenses in range:", error);
            return []; // إرجاع مصفوفة فارغة في حالة الخطأ
        }
    });

    /**
     * معدل: إضافة أو تحديث مصروف.
     * إذا كان الكائن يحتوي على 'id'، سيتم تحديث المصروف الموجود.
     * وإلا، سيتم إضافة مصروف جديد.
     */
    ipcMain.handle('expenses:add', (event, expense) => {
        try {
            if (expense.id) {
                // عملية تحديث
                const query = "UPDATE expenses SET description = ?, amount = ?, category = ? WHERE id = ?";
                const info = db.prepare(query).run(expense.description, expense.amount, expense.category, expense.id);
                return { success: true, id: expense.id, changes: info.changes };
            } else {
                // عملية إضافة
                const query = "INSERT INTO expenses (description, amount, category) VALUES (?, ?, ?)";
                const info = db.prepare(query).run(expense.description, expense.amount, expense.category);
                return { success: true, id: info.lastInsertRowid };
            }
        } catch (error) {
            console.error("Failed to add/update expense:", error);
            return { success: false, message: error.message };
        }
    });
    
    ipcMain.handle('expenses:delete', (event, id) => {
        try {
            const info = db.prepare("DELETE FROM expenses WHERE id = ?").run(id);
            return { success: true, changes: info.changes };
        } catch (error) {
            console.error("Failed to delete expense:", error);
            return { success: false, message: error.message };
        }
    });

    // ملاحظة: تم حذف المعالج القديم 'expenses:get' لأنه لم يعد مستخدماً.
};

module.exports = initializeExpenseHandlers;
