const db = require('../../database');

module.exports = (ipcMain, getMainWindow) => {
    ipcMain.handle('shift:start', (event, { startingCash, userId }) => {
        try {
            const sql = `INSERT INTO shifts (user_id, start_time, starting_cash, status) VALUES (?, datetime('now', 'localtime'), ?, ?)`;
            const result = db.prepare(sql).run(userId, startingCash, 'open');
            const shift = db.prepare("SELECT s.*, u.username FROM shifts s JOIN users u ON s.user_id = u.id WHERE s.id = ?").get(result.lastInsertRowid);
            getMainWindow()?.webContents.send('shift-updated', shift);
            return shift;
        } catch (error) {
            console.error("Error starting shift:", error);
            throw error;
        }
    });

    ipcMain.handle('shift:getActive', () => {
        try {
            return db.prepare("SELECT s.*, u.username FROM shifts s JOIN users u ON s.user_id = u.id WHERE s.status = 'open' LIMIT 1").get();
        } catch (error) {
            console.error("Error getting active shift:", error);
            return null;
        }
    });

    ipcMain.handle('shift:end', (event, { shiftId, endingCash }) => {
        try {
            const shift = db.prepare("SELECT * FROM shifts WHERE id = ?").get(shiftId);
            if (!shift) throw new Error("Shift not found.");

            // --- بداية التعديل ---
            // تم تصحيح اسم العمود من manual_discount_amount إلى invoice_manual_discount_amount
            const sales = db.prepare("SELECT total_amount, payment_method, invoice_manual_discount_amount FROM sales WHERE shift_id = ? AND status = 'completed'").all(shiftId);
            // --- نهاية التعديل ---
            
            const refunds = db.prepare("SELECT total_amount FROM sales WHERE shift_id = ? AND status = 'refunded'").all(shiftId);

            const totalSales = sales.reduce((sum, s) => sum + s.total_amount, 0);
            const totalRefunds = refunds.reduce((sum, r) => sum + r.total_amount, 0);
            const netSales = totalSales + totalRefunds; 
            const totalCashSales = sales.filter(s => s.payment_method === 'Cash').reduce((sum, s) => sum + s.total_amount, 0);
            const totalCardSales = sales.filter(s => s.payment_method === 'Card').reduce((sum, s) => sum + s.total_amount, 0);
            
            // --- بداية التعديل ---
            // تم تصحيح اسم الخاصية هنا أيضًا
            const totalManualDiscount = sales.reduce((sum, s) => sum + (s.invoice_manual_discount_amount || 0), 0);
            // --- نهاية التعديل ---

            const updateQuery = `UPDATE shifts SET end_time = datetime('now', 'localtime'), ending_cash = ?, total_sales = ?, status = 'closed' WHERE id = ?`;
            db.prepare(updateQuery).run(endingCash, netSales, shiftId);

            getMainWindow()?.webContents.send('shift-updated', null);

            return {
                success: true,
                summary: {
                    shiftId: shift.id, startTime: shift.start_time, endTime: new Date().toISOString(),
                    startingCash: shift.starting_cash, endingCash: endingCash, totalSales: totalSales,
                    totalRefunds: Math.abs(totalRefunds), netSales: netSales, totalCashSales: totalCashSales,
                    totalCardSales: totalCardSales,
                    cashDifference: endingCash - (shift.starting_cash + totalCashSales + totalRefunds),
                    totalManualDiscount: totalManualDiscount 
                }
            };
        } catch (error) {
            console.error("Error ending shift:", error);
            throw error;
        }
    });

    /**
     * معدل: جلب كل الورديات المغلقة ضمن نطاق تاريخ معين مع دعم البحث.
     * @param {object} options - خيارات الجلب.
     * @param {object} options.dateRange - نطاق التواريخ.
     * @param {string} options.searchTerm - مصطلح البحث (اسم المستخدم).
     * @returns {object} - كائن يحتوي على قائمة الورديات.
     */
    ipcMain.handle('shift:getAllClosed', (event, { dateRange, searchTerm = '' }) => {
        try {
            if (!dateRange || !dateRange.start || !dateRange.end) {
                throw new Error("Date range is required to get shifts.");
            }

            let baseQuery = `
                SELECT 
                    s.id, s.user_id, u.username, s.start_time, s.end_time, 
                    s.starting_cash, s.ending_cash, s.total_sales, s.status
                FROM shifts s
                JOIN users u ON s.user_id = u.id
            `;
            
            const params = [];
            const whereClauses = ["s.status = 'closed'", "s.end_time BETWEEN ? AND ?"];
            params.push(dateRange.start, dateRange.end);

            if (searchTerm) {
                whereClauses.push('u.username LIKE ?');
                params.push(`%${searchTerm}%`);
            }
            
            baseQuery += ` WHERE ${whereClauses.join(' AND ')} ORDER BY s.end_time DESC`;

            const shifts = db.prepare(baseQuery).all(...params);
            
            return { shifts }; // لا حاجة لإرجاع total لأن التقسيم يتم في الواجهة الأمامية
        } catch (error) {
            console.error("Error getting all closed shifts:", error);
            return { shifts: [] };
        }
    });

    ipcMain.handle('shift:getDetails', (event, shiftId) => {
        try {
            const shift = db.prepare("SELECT s.*, u.username FROM shifts s JOIN users u ON s.user_id = u.id WHERE s.id = ?").get(shiftId);
            if (!shift) throw new Error("Shift not found.");

            const sales = db.prepare("SELECT s.*, c.name as customer_name FROM sales s LEFT JOIN customers c ON s.customer_id = c.id WHERE s.shift_id = ? ORDER BY s.created_at DESC").all(shiftId);
            
            // جلب المصروفات التي حدثت خلال فترة الوردية
            const expenses = db.prepare("SELECT * FROM expenses WHERE created_at BETWEEN ? AND ? ORDER BY created_at DESC").all(shift.start_time, shift.end_time);

            return { shift, sales, expenses };
        } catch (error) {
            console.error(`Error getting details for shift ID ${shiftId}:`, error);
            throw error;
        }
    });
};
