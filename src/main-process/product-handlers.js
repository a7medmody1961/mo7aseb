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
        try {
            const { page = 1, limit = 10, searchTerm = '', sortBy = 'name', sortDirection = 'ASC' } = options;
            const searchPattern = `%${searchTerm}%`;
            const whereClause = `WHERE (p.name LIKE @searchPattern OR p.barcode LIKE @searchPattern)`;
            const countQuery = `SELECT COUNT(p.id) as count FROM products p ${whereClause}`;
            const totalCountResult = db.prepare(countQuery).get({ searchPattern });
            const totalCount = totalCountResult.count;
            const validSortColumns = { 'name': 'p.name', 'price': 'p.price', 'cost_price': 'p.cost_price', 'stock': 'p.stock' };
            const orderByColumn = validSortColumns[sortBy] || 'p.name';
            const direction = sortDirection.toUpperCase() === 'DESC' ? 'DESC' : 'ASC';
            let dataQuery = `
                SELECT p.*, c.name AS category_name
                FROM products p
                LEFT JOIN categories c ON p.category_id = c.id
                ${whereClause}
                ORDER BY ${orderByColumn} ${direction}`;
            
            const queryParams = { searchPattern };
            if (parseInt(limit, 10) > 0) {
                const offset = (parseInt(page, 10) - 1) * parseInt(limit, 10);
                dataQuery += ` LIMIT @limit OFFSET @offset`;
                queryParams.limit = parseInt(limit, 10);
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

    ipcMain.handle('products:get-by-id', (event, id) => {
        try {
            const product = db.prepare(`
                SELECT p.*, c.name AS category_name
                FROM products p
                LEFT JOIN categories c ON p.category_id = c.id
                WHERE p.id = ?
            `).get(id);

            if (product) {
                if (product.product_type === 'variant') {
                    const variants = db.prepare('SELECT * FROM product_variants WHERE product_id = ?').all(id);
                    product.variants = variants;
                }
                return { success: true, product };
            } else {
                return { success: false, message: 'لم يتم العثور على المنتج.' };
            }
        } catch (err) {
            console.error("Failed to get product by ID:", err);
            return { success: false, message: err.message };
        }
    });

    ipcMain.handle('products:get-variants', (event, productId) => {
        try {
            if (!productId) {
                return { success: true, variants: [] };
            }
            const variants = db.prepare('SELECT * FROM product_variants WHERE product_id = ?').all(productId);
            return { success: true, variants };
        } catch (err) {
            console.error("Failed to get product variants:", err);
            return { success: false, message: err.message };
        }
    });

    ipcMain.handle('products:add', (event, product) => {
        const addTransaction = db.transaction((prod) => {
            const productStmt = db.prepare(`
                INSERT INTO products (name, barcode, price, cost_price, stock, image_path, shortcut_key, icon_name, category_id, product_type) 
                VALUES (@name, @barcode, @price, @cost_price, @stock, @image_path, @shortcut_key, @icon_name, @category_id, @product_type)`);
            const info = productStmt.run(prod);
            const productId = info.lastInsertRowid;

            if (prod.product_type === 'variant' && prod.variants && prod.variants.length > 0) {
                const variantStmt = db.prepare('INSERT INTO product_variants (product_id, name, price, cost_price, barcode) VALUES (@product_id, @name, @price, @cost_price, @barcode)');
                for (const variant of prod.variants) {
                    variantStmt.run({
                        product_id: productId,
                        name: variant.name,
                        price: variant.price,
                        cost_price: variant.cost_price,
                        barcode: variant.barcode
                    });
                }
            }
            return { success: true, id: productId };
        });

        try {
            const result = addTransaction(product);
            getMainWindow()?.webContents.send('products-updated');
            return result;
        } catch (err) {
            console.error("Error adding product:", err);
            return { success: false, message: err.message };
        }
    });
    
    ipcMain.handle('products:update', (event, product) => {
        const updateTransaction = db.transaction((prod) => {
            const productStmt = db.prepare(`
                UPDATE products SET 
                name = @name, barcode = @barcode, price = @price, cost_price = @cost_price, stock = @stock, 
                image_path = @image_path, shortcut_key = @shortcut_key, icon_name = @icon_name, 
                category_id = @category_id, product_type = @product_type 
                WHERE id = @id`);
            productStmt.run(prod);

            if (prod.product_type === 'variant') {
                db.prepare('DELETE FROM product_variants WHERE product_id = ?').run(prod.id);
                
                const insertVariantStmt = db.prepare('INSERT INTO product_variants (product_id, name, price, cost_price, barcode) VALUES (@product_id, @name, @price, @cost_price, @barcode)');
                
                if (prod.variants && prod.variants.length > 0) {
                    for (const variant of prod.variants) {
                        insertVariantStmt.run({
                            product_id: prod.id,
                            name: variant.name,
                            price: variant.price,
                            cost_price: variant.cost_price,
                            barcode: variant.barcode
                        });
                    }
                }
            } else {
                db.prepare('DELETE FROM product_variants WHERE product_id = ?').run(prod.id);
            }
            return { success: true };
        });

        try {
            const result = updateTransaction(product);
            getMainWindow()?.webContents.send('products-updated');
            return result;
        } catch (err) {
            console.error("Error updating product:", err);
            return { success: false, message: err.message };
        }
    });

    ipcMain.handle('products:delete', (event, id) => {
        const deleteTransaction = db.transaction((productId) => {
            const product = db.prepare('SELECT image_path FROM products WHERE id = ?').get(productId);
            if (product && product.image_path) {
                const imageFile = path.join(IMAGES_PATH, product.image_path);
                if (fs.existsSync(imageFile)) fs.unlinkSync(imageFile);
            }
            db.prepare('DELETE FROM product_variants WHERE product_id = ?').run(productId);
            const info = db.prepare('DELETE FROM products WHERE id = ?').run(productId);
            return info.changes > 0;
        });

        try {
            const success = deleteTransaction(id);
            if (success) {
                getMainWindow()?.webContents.send('products-updated');
                return { success: true };
            }
            return { success: false, message: "Product not found or already deleted." };
        } catch (err) { 
            console.error("Failed to delete product:", err); 
            return { success: false, message: err.message }; 
        }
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