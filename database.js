const { app } = require('electron');
const path = require('path');
const Database = require('better-sqlite3');
const fs = require('fs');
const { machineIdSync } = require('node-machine-id');
const bcrypt = require('bcryptjs');

const userDataPath = app.getPath('userData');
const dbPath = path.join(userDataPath, 'Mo7aseb_v4.db');

const imagesPath = path.join(userDataPath, 'product_images');
if (!fs.existsSync(imagesPath)) {
    fs.mkdirSync(imagesPath, { recursive: true });
}

const db = new Database(dbPath, { verbose: console.log });
console.log('Successfully connected to SQLite database using better-sqlite3.');

db.pragma('foreign_keys = ON');

function initializeDatabase() {
    console.log("Initializing database schema...");

    const createTablesStmts = [
        `CREATE TABLE IF NOT EXISTS categories (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE);`,
        `CREATE TABLE IF NOT EXISTS products (
            id INTEGER PRIMARY KEY AUTOINCREMENT, 
            barcode TEXT UNIQUE, 
            name TEXT NOT NULL, 
            price REAL NOT NULL DEFAULT 0, 
            cost_price REAL DEFAULT 0, 
            stock INTEGER, 
            image_path TEXT, 
            shortcut_key TEXT UNIQUE, 
            icon_name TEXT, 
            category_id INTEGER, 
            product_type TEXT NOT NULL DEFAULT 'standard', 
            FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
        );`,
        `CREATE TABLE IF NOT EXISTS product_variants (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            product_id INTEGER NOT NULL,
            name TEXT NOT NULL,
            price REAL NOT NULL,
            cost_price REAL DEFAULT 0,
            barcode TEXT UNIQUE,
            FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
        );`,
        `CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL UNIQUE, password TEXT NOT NULL, role TEXT NOT NULL, permissions TEXT, avatar TEXT);`,
        `CREATE TABLE IF NOT EXISTS customers (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, phone TEXT UNIQUE NOT NULL, order_count INTEGER DEFAULT 0, total_spent REAL DEFAULT 0, loyalty_points INTEGER DEFAULT 0, total_earned_loyalty_points INTEGER DEFAULT 0, total_redeemed_loyalty_points INTEGER DEFAULT 0);`,
        `CREATE TABLE IF NOT EXISTS customer_addresses (id INTEGER PRIMARY KEY AUTOINCREMENT, customer_id INTEGER NOT NULL, address TEXT NOT NULL, is_default BOOLEAN DEFAULT 0, FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE CASCADE);`,
        `CREATE TABLE IF NOT EXISTS salespersons (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, phone TEXT UNIQUE, created_at DATETIME DEFAULT (datetime('now', 'localtime')), is_active BOOLEAN DEFAULT 1);`,
        `CREATE TABLE IF NOT EXISTS sales (
            id INTEGER PRIMARY KEY AUTOINCREMENT, customer_id INTEGER, user_id INTEGER, shift_id INTEGER, salesperson_id INTEGER, order_type TEXT NOT NULL, total_amount REAL NOT NULL, sub_total REAL, vat_amount REAL, service_amount REAL, delivery_fee_amount REAL, payment_method TEXT, transaction_ref TEXT, status TEXT NOT NULL DEFAULT 'completed' CHECK(status IN ('completed', 'refunded')), original_sale_id INTEGER, refunded_by_user_id INTEGER, refunded_at DATETIME, delivery_address TEXT, invoice_manual_discount_amount REAL DEFAULT 0, invoice_manual_discount_type TEXT, loyalty_points INTEGER DEFAULT 0, created_at DATETIME DEFAULT (datetime('now', 'localtime')), 
            FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE SET NULL, FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL, FOREIGN KEY (shift_id) REFERENCES shifts (id) ON DELETE SET NULL, FOREIGN KEY (salesperson_id) REFERENCES salespersons (id) ON DELETE SET NULL, FOREIGN KEY (original_sale_id) REFERENCES sales (id) ON DELETE SET NULL, FOREIGN KEY (refunded_by_user_id) REFERENCES users (id) ON DELETE SET NULL
        );`,
        `CREATE TABLE IF NOT EXISTS sale_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT, sale_id INTEGER NOT NULL, product_id INTEGER, product_name TEXT, quantity REAL NOT NULL, price_per_item REAL NOT NULL, item_manual_discount_amount REAL DEFAULT 0, item_manual_discount_type TEXT, variant_name TEXT,
            FOREIGN KEY (sale_id) REFERENCES sales (id) ON DELETE CASCADE, FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE SET NULL
        );`,
        `CREATE TABLE IF NOT EXISTS expenses (id INTEGER PRIMARY KEY AUTOINCREMENT, description TEXT NOT NULL, amount REAL NOT NULL, category TEXT, created_at DATETIME DEFAULT (datetime('now', 'localtime')));`,
        `CREATE TABLE IF NOT EXISTS shifts (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, start_time DATETIME NOT NULL, end_time DATETIME, starting_cash REAL DEFAULT 0, ending_cash REAL, total_sales REAL, status TEXT NOT NULL CHECK(status IN ('open', 'closed')), FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE);`,
        `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);`
    ];

    const createAllTables = db.transaction(() => {
        for (const stmt of createTablesStmts) {
            db.exec(stmt);
        }
    });
    createAllTables();
    console.log("...All tables created or already exist.");

    function applySchemaUpdate(tableName, columnName, alterStatement) {
        const tableInfo = db.prepare(`PRAGMA table_info(${tableName})`).all();
        if (!tableInfo.some(column => column.name === columnName)) {
            db.prepare(alterStatement).run();
            console.log(`Updated '${tableName}' table: ${columnName} added.`);
        }
    }
    
    // NOTE: For existing databases, changing a column type like from INTEGER to REAL is complex in SQLite
    // and typically requires a data migration (rename table, create new, copy data).
    // For simplicity in development, we're changing the CREATE statement directly.
    // The `applySchemaUpdate` below will add the new column to existing tables.

    applySchemaUpdate('sales', 'invoice_manual_discount_amount', 'ALTER TABLE sales ADD COLUMN invoice_manual_discount_amount REAL DEFAULT 0;');
    applySchemaUpdate('sales', 'invoice_manual_discount_type', 'ALTER TABLE sales ADD COLUMN invoice_manual_discount_type TEXT;');
    applySchemaUpdate('sale_items', 'item_manual_discount_amount', 'ALTER TABLE sale_items ADD COLUMN item_manual_discount_amount REAL DEFAULT 0;');
    applySchemaUpdate('sale_items', 'item_manual_discount_type', 'ALTER TABLE sale_items ADD COLUMN item_manual_discount_type TEXT;');
    applySchemaUpdate('sale_items', 'variant_name', 'ALTER TABLE sale_items ADD COLUMN variant_name TEXT;'); // New column
    applySchemaUpdate('products', 'category_id', 'ALTER TABLE products ADD COLUMN category_id INTEGER;');
    applySchemaUpdate('users', 'avatar', 'ALTER TABLE users ADD COLUMN avatar TEXT;');
    applySchemaUpdate('products', 'product_type', "ALTER TABLE products ADD COLUMN product_type TEXT NOT NULL DEFAULT 'standard';");
    
    applySchemaUpdate('product_variants', 'cost_price', "ALTER TABLE product_variants ADD COLUMN cost_price REAL DEFAULT 0;");

    const machineId = machineIdSync({ original: true });
    const settings = [
        { key: 'storeName', value: 'متجر برو' }, { key: 'storePhone', value: '0123456789' },
        { key: 'language', value: 'ar' }, { key: 'currency', value: 'EGP' },
        { key: 'storeType', value: 'both' },
        { key: 'productType', value: 'standard' },
        { key: 'enableDineInTaxes', value: 'true' }, { key: 'enableDeliveryTaxes', value: 'true' },
        { key: 'enableLoyaltyPoints', value: 'true' },
        { key: 'vatValueDineIn', value: '14' }, { key: 'vatTypeDineIn', value: 'percentage' },
        { key: 'serviceValueDineIn', value: '12' }, { key: 'serviceTypeDineIn', value: 'percentage' },
        { key: 'deliveryFee', value: '20' }, { key: 'vatValueDelivery', value: '14' },
        { key: 'vatTypeDelivery', value: 'percentage' }, { key: 'serviceValueDelivery', value: '0' },
        { key: 'serviceTypeDelivery', value: 'percentage' },
        { key: 'pointsEarnRate', value: '10' }, { key: 'pointsRedeemValue', value: '0.10' },
        { key: 'licenseKey', value: '' }, { key: 'licenseStatus', value: 'UNLICENSED' },
        { key: 'machineId', value: machineId }
    ];

    const insertSetting = db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)");
    const insertManySettings = db.transaction(() => {
        for (const setting of settings) {
            insertSetting.run(setting.key, setting.value);
        }
    });
    insertManySettings();

    const userCount = db.prepare("SELECT COUNT(id) as count FROM users").get().count;
    if (userCount === 0) {
        const ownerPermissions = JSON.stringify({
            "pos": true, "manage-products": true, "manage-customers": true,
            "manage-expenses": true, "reports": true, "manage-users": true,
            "settings": true, "shift-history": true, "manage-salespersons": true
        });
        const hashedPassword = bcrypt.hashSync('@A7med196Mody', 10); 
        db.prepare("INSERT INTO users (username, password, role, permissions, avatar) VALUES (?, ?, ?, ?, ?)")
          .run('Ahmed Badawy', hashedPassword, 'Owner', ownerPermissions, 'owner-avatar.png');
        console.log("Default Owner user 'Ahmed Badawy' created.");
    }
    
    const categoryCount = db.prepare("SELECT COUNT(id) as count FROM categories").get().count;
    if (categoryCount === 0) {
        db.prepare("INSERT INTO categories (name) VALUES (?)").run('غير مصنف');
        console.log("Default category 'غير مصنف' created.");
    }

    console.log("...Database initialization checks complete.");
}

initializeDatabase();

module.exports = db;