const { ipcMain } = require('electron');
const db = require('../../database');
const bcrypt = require('bcryptjs'); // تم إضافة هذه المكتبة

function initializeAuthHandlers() {
    ipcMain.handle('login', async (event, credentials) => { // تم إضافة async هنا
        try {
            const user = db.prepare('SELECT * FROM users WHERE username = ?').get(credentials.username);

            if (user) {
                // مقارنة كلمة المرور المدخلة مع الكلمة المشفرة في قاعدة البيانات
                const isPasswordValid = await bcrypt.compare(credentials.password, user.password);
                
                if (isPasswordValid) {
                    const { password, ...userWithoutPassword } = user; // إزالة كلمة المرور قبل إرسالها للواجهة
                    return { success: true, user: userWithoutPassword };
                }
            }
            // في حالة فشل العثور على المستخدم أو عدم تطابق كلمة المرور
            return { success: false, message: 'اسم المستخدم أو كلمة المرور غير صحيحة' };
        } catch (error) {
            console.error('Login error:', error);
            return { success: false, message: 'حدث خطأ أثناء تسجيل الدخول' };
        }
    });
}

module.exports = initializeAuthHandlers;