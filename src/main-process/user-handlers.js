const { ipcMain } = require('electron');
const db = require('../../database');
const bcrypt = require('bcryptjs'); // تم إضافة هذه المكتبة

function initializeUserHandlers() {
    /**
     * معدل: جلب المستخدمين مع دعم تقسيم الصفحات والبحث.
     * @param {object} options - (اختياري) خيارات الجلب.
     * @param {number} options.page - رقم الصفحة الحالي.
     * @param {number} options.limit - عدد العناصر في الصفحة.
     * @param {string} options.searchTerm - مصطلح البحث.
     * @returns {Array|object} - يرجع مصفوفة من المستخدمين إذا لم يتم توفير خيارات، أو كائن يحتوي على المستخدمين والعدد الإجمالي.
     */
    ipcMain.handle('users:get', (event, options) => {
        try {
            // START: FIX - Handle the old call from login.js which sends no options and expects an array
            if (!options) {
                const allUsers = db.prepare('SELECT id, username, role, permissions, avatar FROM users').all();
                return allUsers;
            }
            const { page = 1, limit = 10, searchTerm = '' } = options;
            const offset = (page - 1) * limit;
            let whereClause = '';
            const params = [];
            const countParams = [];

            if (searchTerm) {
                whereClause = 'WHERE username LIKE ?';
                const searchTermParam = `%${searchTerm}%`;
                params.push(searchTermParam);
                countParams.push(searchTermParam);
            }

            // استعلام لجلب العدد الإجمالي للمستخدمين (مع الفلترة)
            const countQuery = `SELECT COUNT(id) as total FROM users ${whereClause}`;
            const { total } = db.prepare(countQuery).get(...countParams);

            // استعلام لجلب بيانات الصفحة الحالية
            const dataQuery = `
                SELECT id, username, role, permissions, avatar 
                FROM users 
                ${whereClause} 
                ORDER BY id DESC 
                LIMIT ? OFFSET ?
            `;
            params.push(limit, offset);
            const users = db.prepare(dataQuery).all(...params);
            
            return { users, total };
        } catch (error) {
            console.error('Failed to get users:', error);
            // Return the correct format based on the call type in case of an error
            if (!options) {
                return [];
            }
            return { users: [], total: 0 };
        }
    });

    // دالة جديدة لجلب المستخدمين المحفوظين (الذين لديهم صور رمزية)
    ipcMain.handle('users:getSaved', () => {
        try {
            // جلب المستخدمين الذين لديهم قيمة في حقل الصورة الرمزية (avatar is NOT NULL)
            const savedUsers = db.prepare('SELECT id, username, avatar FROM users WHERE avatar IS NOT NULL').all();
            return savedUsers;
        } catch (error) {
            console.error('Failed to get saved users:', error);
            return [];
        }
    });

    ipcMain.handle('users:add', (event, user) => {
        try {
            // تشفير كلمة المرور قبل إضافتها
            const hashedPassword = bcrypt.hashSync(user.password, 10);
            
            const query = 'INSERT INTO users (username, password, role, permissions, avatar) VALUES (?, ?, ?, ?, ?)';
            const permissions = JSON.stringify(user.permissions);
            const info = db.prepare(query).run(user.username, hashedPassword, user.role, permissions, user.avatar);
            return { success: true, id: info.lastInsertRowid };
        } catch (error) {
            console.error('Failed to add user:', error);
            return { success: false, message: error.message };
        }
    });

    ipcMain.handle('users:update', (event, user) => {
        try {
            // التأكد من أن المستخدم الذي يتم تحديثه ليس المالك
            const userToUpdate = db.prepare('SELECT role FROM users WHERE id = ?').get(user.id);
            if (userToUpdate && userToUpdate.role === 'Owner') {
                // المالك يمكنه تغيير بياناته، ولكن لا يمكن تغيير دوره
                if (user.role !== 'Owner') {
                    return { success: false, message: 'لا يمكن تغيير دور المالك.' };
                }
            }
            
            const permissions = JSON.stringify(user.permissions);
            if (user.password) {
                // تشفير كلمة المرور الجديدة
                const hashedPassword = bcrypt.hashSync(user.password, 10);
                const query = 'UPDATE users SET username = ?, password = ?, role = ?, permissions = ?, avatar = ? WHERE id = ?';
                db.prepare(query).run(user.username, hashedPassword, user.role, permissions, user.avatar, user.id);
            } else {
                // التحديث بدون تغيير كلمة المرور
                const query = 'UPDATE users SET username = ?, role = ?, permissions = ?, avatar = ? WHERE id = ?';
                db.prepare(query).run(user.username, user.role, permissions, user.avatar, user.id);
            }
            return { success: true };
        } catch (error) {
            console.error('Failed to update user:', error);
            return { success: false, message: error.message };
        }
    });

    // جديد: معالج لتحديث أذونات مستخدم محدد
    ipcMain.handle('users:updatePermissions', (event, userId, newPermissions) => {
        try {
            // التحقق إذا كان المستخدم هو المالك
            const user = db.prepare('SELECT role FROM users WHERE id = ?').get(userId);
            if (user && user.role === 'Owner') {
                return { success: false, message: 'صلاحيات المالك كاملة ولا يمكن تغييرها.' };
            }

            const permissions = JSON.stringify(newPermissions);
            const query = 'UPDATE users SET permissions = ? WHERE id = ?';
            db.prepare(query).run(permissions, userId);
            return { success: true };
        } catch (error) {
            console.error(`Failed to update permissions for user ${userId}:`, error);
            return { success: false, message: error.message };
        }
    });

    ipcMain.handle('users:delete', (event, id) => {
        try {
            // جلب المستخدم للتحقق من دوره قبل الحذف
            const user = db.prepare('SELECT role FROM users WHERE id = ?').get(id);

            // منع حذف المالك
            if (user && user.role === 'Owner') {
                return { success: false, message: 'لا يمكن حذف حساب المالك الرئيسي.' };
            }
            
            db.prepare('DELETE FROM users WHERE id = ?').run(id);
            return { success: true };
        } catch (error) {
            console.error('Failed to delete user:', error);
            return { success: false, message: error.message };
        }
    });
}

module.exports = initializeUserHandlers;