const { ipcMain, app, dialog } = require('electron'); // تم إضافة dialog
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const sharp = require('sharp');

/**
 * دالة مساعدة لحفظ الصورة المرفوعة وتحسينها
 * @param {string} sourcePath - المسار الأصلي للصورة.
 * @param {string} destinationDir - المجلد الذي سيتم حفظ الصورة فيه.
 * @returns {Promise<string|null>} - المسار الكامل للصورة الجديدة بعد الحفظ أو null في حالة الفشل.
 */
async function saveAndOptimizeImage(sourcePath, destinationDir) {
    try {
        if (!fs.existsSync(destinationDir)) {
            fs.mkdirSync(destinationDir, { recursive: true });
        }

        const newFilename = `${crypto.randomUUID()}.webp`;
        const newPath = path.join(destinationDir, newFilename);

        await sharp(sourcePath)
            .resize(120, 120, {
                fit: sharp.fit.cover,
                position: sharp.strategy.entropy
            })
            .webp({ quality: 80 })
            .toFile(newPath);

        console.log(`Optimized image saved to: ${newPath}`);
        // إرجاع المسار الكامل للصورة المحفوظة
        return newPath;
    } catch (error) {
        console.error('Failed to save and optimize image:', error);
        return null;
    }
}

/**
 * Initializes IPC handlers for image-related operations.
 * @param {Electron.IpcMain} ipcMain The ipcMain instance.
 * @param {Function} getMainWindow A function that returns the main window instance.
 */
// --- بداية التعديل ---
// تم تعديل الدالة لتقبل getMainWindow
function initializeImageHandler(ipcMain, getMainWindow) {

    // معالج جديد لفتح نافذة حوار واختيار صورة للمستخدم وحفظها
    ipcMain.handle('upload-user-image', async () => {
        const mainWindow = getMainWindow();
        if (!mainWindow) {
            console.error("Main window is not available.");
            return null;
        }

        const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
            title: 'اختر صورة للمستخدم',
            properties: ['openFile'],
            filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg'] }]
        });

        if (canceled || !filePaths || filePaths.length === 0) {
            return null; // المستخدم ألغى العملية
        }

        const sourcePath = filePaths[0];
        const appDataPath = app.getPath('userData');
        const avatarsDir = path.join(appDataPath, 'user-avatars');
        
        // استخدام الدالة الموجودة لحفظ وتحسين الصورة
        const newImagePath = await saveAndOptimizeImage(sourcePath, avatarsDir);
        
        // إرجاع المسار الكامل حتى تتمكن الواجهة الأمامية من عرضه
        return newImagePath;
    });
// --- نهاية التعديل ---

    // Handler for saving product images (remains unchanged)
    ipcMain.handle('products:save-image', async (event, filePath) => {
        const appDataPath = app.getPath('userData');
        const imagesDir = path.join(appDataPath, 'product_images');
        const newFileName = await saveAndOptimizeImage(filePath, imagesDir);
        if (newFileName) {
            return newFileName; // Note: This might need to return the full path too depending on usage
        }
        return null;
    });
}

module.exports = initializeImageHandler;
