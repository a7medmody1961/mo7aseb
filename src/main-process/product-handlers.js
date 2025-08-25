const { ipcMain, dialog, app } = require('electron');
const db = require('../../database');
const path = require('path');
const fs = require('fs');

const IMAGES_PATH = path.join(app.getPath('userData'), 'product_images');
if (!fs.existsSync(IMAGES_PATH)) {
    fs.mkdirSync(IMAGES_PATH, { recursive: true });
}

module.exports = (ipcMain, getMainWindow) => {
    ipcMain.handle('products:get', (event, options = {}) => {
        // --- خطوة تتبع مهمة ---
        // هذا السطر سيطبع الخيارات المستلمة في الطرفية التي تشغل البرنامج
        // سيساعدنا هذا على التأكد من أن رقم الصفحة والحد الأقصى يصلان بشكل صحيح
        console.log('[Main Process] Received request for products with options:', options);

        try {
            const {
                page = 1,
                limit = 10,
                searchTerm = '',
                sortBy = 'name',
                sortDirection = 'ASC'
            } = options;

            const searchPattern = `%${searchTerm}%`;
            const whereClause = `WHERE (p.name LIKE @searchPattern OR p.barcode LIKE @searchPattern)`;

            const countQuery = `SELECT COUNT(p.id) as count FROM products p ${whereClause}`;
            const totalCountResult = db.prepare(countQuery).get({ searchPattern });
            const totalCount = totalCountResult.count;

            const validSortColumns = { 'name': 'p.name', 'price': 'p.price', 'cost_price': 'p.cost_price', 'stock': 'p.stock' };
            const orderByColumn = validSortColumns[sortBy] || 'p.name';
            const direction = sortDirection.toUpperCase() === 'DESC' ? 'DESC' : 'ASC';

            let dataQuery = `
                SELECT 
                    p.*,
                    c.name AS category_name
                FROM products p
                LEFT JOIN categories c ON p.category_id = c.id
                ${whereClause}
                ORDER BY ${orderByColumn} ${direction}
            `;
            
            const queryParams = { searchPattern };
            
            // التأكد من أن القيم رقمية
            const limitInt = parseInt(limit, 10);
            const pageInt = parseInt(page, 10);

            // إضافة جزء الـ LIMIT و OFFSET فقط إذا كان limit أكبر من صفر
            if (limitInt > 0) {
                const offset = (pageInt - 1) * limitInt;
                dataQuery += ` LIMIT @limit OFFSET @offset`;
                queryParams.limit = limitInt;
                queryParams.offset = offset;
            }
            
            const products = db.prepare(dataQuery).all(queryParams);

            const mappedProducts = products.map(p => ({ 
                ...p, 
                image_path: p.image_path ? `file://${path.join(IMAGES_PATH, p.image_path)}` : null 
            }));

            return { success: true, products: mappedProducts, totalCount };

        } catch (err) {
            console.error("Failed to get products:", err);
            return { success: false, message: err.message, products: [], totalCount: 0 };
        }
    });

    ipcMain.handle('products:add', (event, product) => {
        try {
            const info = db.prepare('INSERT INTO products (name, barcode, price, cost_price, stock, image_path, shortcut_key, icon_name, category_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(product.name, product.barcode, product.price, product.cost_price, product.stock, product.image_path, product.shortcut_key, product.icon_name || null, product.category_id);
            getMainWindow()?.webContents.send('products-updated');
            return { success: true, id: info.lastInsertRowid };
        } catch (err) { console.error(err); return { success: false, message: err.message }; }
    });
    
    ipcMain.handle('products:update', (event, product) => {
        try {
            const info = db.prepare('UPDATE products SET name = ?, barcode = ?, price = ?, cost_price = ?, stock = ?, image_path = ?, shortcut_key = ?, icon_name = ?, category_id = ? WHERE id = ?').run(product.name, product.barcode, product.price, product.cost_price, product.stock, product.image_path, product.shortcut_key, product.icon_name || null, product.category_id, product.id);
            getMainWindow()?.webContents.send('products-updated');
            return { success: true, changes: info.changes };
        } catch (err) { console.error(err); return { success: false, message: err.message }; }
    });

    ipcMain.handle('products:delete', (event, id) => {
        try {
            const product = db.prepare('SELECT image_path FROM products WHERE id = ?').get(id);
            if (product && product.image_path) {
                const imageFile = path.join(IMAGES_PATH, product.image_path);
                if (fs.existsSync(imageFile)) fs.unlinkSync(imageFile);
            }
            db.prepare('DELETE FROM products WHERE id = ?').run(id);
            getMainWindow()?.webContents.send('products-updated');
            return { success: true };
        } catch (err) { console.error(err); return { success: false, message: err.message }; }
    });

    ipcMain.handle('products:select-image', async () => {
        const { canceled, filePaths } = await dialog.showOpenDialog({ 
            properties: ['openFile'], 
            filters: [{ name: 'Images', extensions: ['jpg', 'png', 'jpeg'] }] 
        });
        if (canceled) return { success: false };
        
        const filePath = filePaths[0];
        const fileName = `${Date.now()}-${path.basename(filePath)}`;
        const newPath = path.join(IMAGES_PATH, fileName);
        fs.copyFileSync(filePath, newPath);
        return { success: true, path: fileName, fullPath: `file://${newPath}` };
    });

    ipcMain.handle('categories:get', (event, { page, limit } = {}) => {
        try {
            if (!page || !limit || limit === 0) {
                const allCategories = db.prepare('SELECT * FROM categories ORDER BY name ASC').all();
                return { success: true, categories: allCategories, totalCount: allCategories.length };
            }
            const offset = (page - 1) * limit;
            const totalCountResult = db.prepare('SELECT COUNT(id) as count FROM categories').get();
            const totalCount = totalCountResult.count;
            const categories = db.prepare('SELECT * FROM categories ORDER BY name ASC LIMIT @limit OFFSET @offset').all({ limit, offset });
            return { success: true, categories, totalCount };
        } catch (err) {
            console.error("Failed to get categories:", err);
            return { success: false, message: err.message, categories: [], totalCount: 0 };
        }
    });

    ipcMain.handle('categories:add', (event, name) => {
        try {
            const info = db.prepare('INSERT INTO categories (name) VALUES (?)').run(name);
            getMainWindow()?.webContents.send('categories-updated');
            return { success: true, id: info.lastInsertRowid };
        } catch (err) { console.error(err); return { success: false, message: err.message }; }
    });

    ipcMain.handle('categories:update', (event, category) => {
        try {
            const info = db.prepare('UPDATE categories SET name = ? WHERE id = ?').run(category.name, category.id);
            getMainWindow()?.webContents.send('categories-updated');
            return { success: true, changes: info.changes };
        } catch (err) { console.error(err); return { success: false, message: err.message }; }
    });

    ipcMain.handle('categories:delete', (event, id) => {
        try {
            const productCount = db.prepare('SELECT COUNT(id) as count FROM products WHERE category_id = ?').get(id);
            if (productCount.count > 0) {
                return { success: false, message: 'لا يمكن حذف الفئة لأنها مرتبطة بمنتجات.' };
            }
            const info = db.prepare('DELETE FROM categories WHERE id = ?').run(id);
            getMainWindow()?.webContents.send('categories-updated');
            return { success: true, changes: info.changes };
        } catch (err) { console.error(err); return { success: false, message: err.message }; }
    });
};
