const db = require('../../database');

module.exports = (ipcMain) => {
    // --- START: MODIFICATION - إضافة وظيفة البحث عن العملاء ---
    // هذا هو المعالج الذي كانت الواجهة تبحث عنه
    ipcMain.handle('customers:search', (e, searchTerm) => {
        try {
            const query = db.prepare(`
                SELECT id, name, phone, loyalty_points 
                FROM customers 
                WHERE name LIKE ? OR phone LIKE ? 
                LIMIT 10
            `);
            const customers = query.all(`%${searchTerm}%`, `%${searchTerm}%`);
            return customers;
        } catch (error) {
            console.error('Error searching customers:', error);
            return []; // إرجاع مصفوفة فارغة في حالة حدوث خطأ
        }
    });
    // --- END: MODIFICATION ---

    /**
     * Handles fetching customers with pagination, searching, and sorting.
     */
    ipcMain.handle('customers:get', (e, { limit, offset, searchTerm, sortBy }) => {
        try {
            let whereClause = '';
            let params = [];

            if (searchTerm) {
                whereClause = ` WHERE c.name LIKE ? OR c.phone LIKE ?`;
                params.push(`%${searchTerm}%`, `%${searchTerm}%`);
            }

            const countQuery = db.prepare(`SELECT COUNT(*) AS count FROM customers c${whereClause}`);
            const totalCount = countQuery.get(...params).count;

            let orderByClause = '';
            switch (sortBy) {
                case 'name':
                    orderByClause = 'ORDER BY c.name COLLATE NOCASE ASC';
                    break;
                case 'creation_date':
                    orderByClause = 'ORDER BY c.created_at DESC';
                    break;
                case 'order_count':
                    orderByClause = 'ORDER BY c.order_count DESC';
                    break;
                case 'total_spent':
                    orderByClause = 'ORDER BY c.total_spent DESC';
                    break;
                default:
                    orderByClause = 'ORDER BY c.id DESC';
                    break;
            }

            const customersQuery = db.prepare(`
                SELECT 
                    c.*, 
                    ca.address AS default_address, 
                    c.loyalty_points, 
                    c.total_earned_loyalty_points, 
                    c.total_redeemed_loyalty_points 
                FROM customers c 
                LEFT JOIN customer_addresses ca ON c.id = ca.customer_id AND ca.is_default = 1
                ${whereClause}
                ${orderByClause}
                LIMIT ? OFFSET ?
            `);
            
            params.push(limit, offset);
            const customers = customersQuery.all(...params);

            return { customers, totalCount };
        } catch (error) {
            console.error('Failed to get customers with pagination:', error);
            throw error;
        }
    });

    ipcMain.handle('customers:get-by-id', (e, id) => {
        return db.prepare("SELECT * FROM customers WHERE id = ?").get(id);
    });

    ipcMain.handle('customers:add', (e, c) => {
        const addCustomer = db.transaction(() => {
            const info = db.prepare("INSERT INTO customers (name, phone) VALUES (?, ?)").run(c.name, c.phone);
            if (c.address) {
                db.prepare("INSERT INTO customer_addresses (customer_id, address, is_default) VALUES (?, ?, 1)").run(info.lastInsertRowid, c.address);
            }
            return info;
        });
        const result = addCustomer();
        return { success: true, id: result.lastInsertRowid };
    });

    ipcMain.handle('customers:update', (e, c) => db.prepare("UPDATE customers SET name = ?, phone = ? WHERE id = ?").run(c.name, c.phone, c.id));
    
    ipcMain.handle('customers:delete', (e, id) => {
        const deleteCustomer = db.transaction(() => {
            db.prepare("DELETE FROM customer_addresses WHERE customer_id = ?").run(id);
            const customerSales = db.prepare("SELECT id FROM sales WHERE customer_id = ?").all(id);
            customerSales.forEach(sale => {
                db.prepare("DELETE FROM sale_items WHERE sale_id = ?").run(sale.id);
            });
            db.prepare("DELETE FROM sales WHERE customer_id = ?").run(id);
            db.prepare("DELETE FROM customers WHERE id = ?").run(id);
        });
        deleteCustomer();
        return { success: true };
    });

    ipcMain.handle('customers:get-addresses', (e, id) => db.prepare("SELECT * FROM customer_addresses WHERE customer_id = ?").all(id));
    ipcMain.handle('customers:add-address', (e, d) => db.prepare("INSERT INTO customer_addresses (customer_id, address) VALUES (?, ?)").run(d.customerId, d.address));
    ipcMain.handle('customers:update-address', (e, d) => {
        db.prepare("UPDATE customer_addresses SET address = ? WHERE id = ?").run(d.address, d.id);
        const customer = db.prepare("SELECT customer_id FROM customer_addresses WHERE id = ?").get(d.id);
        if (customer) {
            const defaultAddress = db.prepare("SELECT address FROM customer_addresses WHERE customer_id = ? AND is_default = 1").get(customer.customer_id);
            if (defaultAddress && defaultAddress.address === d.address) {
                db.prepare("UPDATE customers SET default_address = ? WHERE id = ?").run(d.address, customer.customer_id);
            }
        }
        return { success: true };
    });
    ipcMain.handle('customers:delete-address', (e, id) => {
        const info = db.prepare("DELETE FROM customer_addresses WHERE id = ?").run(id);
        return { success: true };
    });

    ipcMain.handle('customers:get-transactions', (e, customerId) => {
        const sales = db.prepare(`
            SELECT 
                s.id AS sale_id, 
                s.total_amount, 
                s.created_at, 
                s.payment_method, 
                s.order_type,
                s.manual_discount_amount,
                s.manual_discount_type,
                s.loyalty_points
            FROM sales s
            WHERE s.customer_id = ?
            ORDER BY s.created_at DESC
        `).all(customerId);

        const salesWithItems = sales.map(sale => {
            const items = db.prepare(`
                SELECT 
                    si.product_name, 
                    si.quantity, 
                    si.price_per_item
                FROM sale_items si
                WHERE si.sale_id = ?
            `).all(sale.sale_id);
            return { ...sale, items };
        });
        return salesWithItems;
    });

    ipcMain.handle('customers:update-loyalty-points', (e, { customerId, pointsToAdd }) => {
        const updatePoints = db.transaction(() => {
            const customer = db.prepare("SELECT loyalty_points, total_earned_loyalty_points FROM customers WHERE id = ?").get(customerId);
            if (customer) {
                const newTotalPoints = customer.loyalty_points + pointsToAdd;
                const newTotalEarned = customer.total_earned_loyalty_points + pointsToAdd;
                db.prepare("UPDATE customers SET loyalty_points = ?, total_earned_loyalty_points = ? WHERE id = ?").run(newTotalPoints, newTotalEarned, customerId);
            }
        });
        updatePoints();
        return { success: true };
    });
};
