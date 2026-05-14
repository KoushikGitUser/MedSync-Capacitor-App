-- ============================================================================
-- PHARMACY SaaS - Phase 1 Local SQLite Schema
-- For: Capacitor + Vue 3 + @capacitor-community/sqlite
-- Version: 1.0.0
-- Date: February 2026
-- ============================================================================
-- 
-- USAGE:
-- This schema runs on the LOCAL device (Android phone/tablet).
-- Execute all statements via capacitor-community/sqlite on first app launch.
-- The server MySQL schema mirrors this structure with additional tenant fields.
--
-- DESIGN PRINCIPLES:
-- 1. Every record has a UUID (client-generated) for conflict-free sync
-- 2. Every record has sync_status: 0=pending, 1=synced, 2=failed
-- 3. Timestamps use ISO 8601 format (TEXT in SQLite)
-- 4. Soft deletes (is_deleted flag) - never hard delete billing data
-- 5. entity_type on pharmacy table is future-ready for distributor/CNF expansion
-- 6. All monetary values stored as INTEGER in paise (₹1 = 100 paise) to avoid float errors
-- ============================================================================

PRAGMA journal_mode = WAL;          -- Write-Ahead Logging for concurrent reads during billing
PRAGMA foreign_keys = ON;
PRAGMA encoding = 'UTF-8';

-- ============================================================================
-- 1. PHARMACY (LOCAL CONFIG - Single row on each device)
-- ============================================================================
CREATE TABLE IF NOT EXISTS pharmacy (
    id                  TEXT PRIMARY KEY,                    -- UUID
    name                TEXT NOT NULL,
    owner_name          TEXT,
    drug_license_no     TEXT,                                -- DL number (mandatory for compliance)
    drug_license_expiry TEXT,                                -- ISO date
    gstin               TEXT,                                -- 15-char GSTIN
    pan                 TEXT,
    phone               TEXT,
    email               TEXT,
    address_line1       TEXT,
    address_line2       TEXT,
    city                TEXT,
    district            TEXT,
    state               TEXT NOT NULL,                       -- For CGST/SGST vs IGST determination
    state_code          TEXT,                                -- 2-digit GST state code
    pincode             TEXT,
    entity_type         TEXT NOT NULL DEFAULT 'retailer',    -- 'retailer' | 'distributor' | 'cnf' | 'wholesaler' (future)
    financial_year      TEXT DEFAULT '2025-2026',
    invoice_prefix      TEXT DEFAULT 'INV',
    invoice_counter     INTEGER DEFAULT 0,                   -- Local counter, server assigns final number
    created_at          TEXT NOT NULL,
    updated_at          TEXT NOT NULL
);

-- ============================================================================
-- 2. USERS & ACCESS CONTROL
-- ============================================================================
CREATE TABLE IF NOT EXISTS users (
    id                  TEXT PRIMARY KEY,                    -- UUID
    pharmacy_id         TEXT NOT NULL,
    name                TEXT NOT NULL,
    phone               TEXT NOT NULL,
    email               TEXT,
    password_hash       TEXT NOT NULL,
    role                TEXT NOT NULL DEFAULT 'staff',       -- 'owner' | 'manager' | 'staff'
    is_active           INTEGER NOT NULL DEFAULT 1,
    last_login_at       TEXT,
    created_at          TEXT NOT NULL,
    updated_at          TEXT NOT NULL,
    sync_status         INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (pharmacy_id) REFERENCES pharmacy(id)
);

CREATE INDEX idx_users_phone ON users(phone);
CREATE INDEX idx_users_role ON users(role);

-- ============================================================================
-- 3. MEDICINE MASTER
-- ============================================================================
-- Pre-loaded national drug database (~50K records, ~5-10MB)
-- Pharmacy adds their own medicines on top
-- ============================================================================
CREATE TABLE IF NOT EXISTS medicines (
    id                  TEXT PRIMARY KEY,                    -- UUID
    name                TEXT NOT NULL,                       -- e.g., "Paracetamol 650mg"
    generic_name        TEXT,                                -- e.g., "Paracetamol"
    manufacturer        TEXT,
    composition         TEXT,                                -- Salt composition
    hsn_code            TEXT,                                -- HSN code for GST
    gst_percent         REAL NOT NULL DEFAULT 12.0,          -- GST rate: 0, 5, 12, 18
    schedule_type       TEXT DEFAULT 'NONE',                 -- 'NONE' | 'H' | 'H1' | 'X'
    category            TEXT,                                -- 'tablet' | 'capsule' | 'syrup' | 'injection' | 'ointment' etc.
    unit                TEXT DEFAULT 'strip',                -- 'strip' | 'bottle' | 'tube' | 'vial' | 'box'
    pack_size           INTEGER DEFAULT 10,                  -- Units per strip/pack (e.g., 10 tablets per strip)
    is_active           INTEGER NOT NULL DEFAULT 1,
    is_deleted          INTEGER NOT NULL DEFAULT 0,
    is_from_master_db   INTEGER NOT NULL DEFAULT 0,          -- 1 = from pre-loaded national DB, 0 = pharmacy-added
    created_at          TEXT NOT NULL,
    updated_at          TEXT NOT NULL,
    sync_status         INTEGER NOT NULL DEFAULT 0
);

-- Critical indexes for <200ms search on 50K+ records
CREATE INDEX idx_medicines_name ON medicines(name COLLATE NOCASE);
CREATE INDEX idx_medicines_generic ON medicines(generic_name COLLATE NOCASE);
CREATE INDEX idx_medicines_manufacturer ON medicines(manufacturer);
CREATE INDEX idx_medicines_hsn ON medicines(hsn_code);
CREATE INDEX idx_medicines_schedule ON medicines(schedule_type);
CREATE INDEX idx_medicines_active ON medicines(is_active, is_deleted);

-- Full-Text Search for fast medicine lookup during billing
-- This is what makes <200ms search possible on 50K records
CREATE VIRTUAL TABLE IF NOT EXISTS medicines_fts USING fts5(
    name,
    generic_name,
    manufacturer,
    composition,
    content='medicines',
    content_rowid='rowid'
);

-- Triggers to keep FTS in sync
CREATE TRIGGER IF NOT EXISTS medicines_ai AFTER INSERT ON medicines BEGIN
    INSERT INTO medicines_fts(rowid, name, generic_name, manufacturer, composition)
    VALUES (new.rowid, new.name, new.generic_name, new.manufacturer, new.composition);
END;

CREATE TRIGGER IF NOT EXISTS medicines_ad AFTER DELETE ON medicines BEGIN
    INSERT INTO medicines_fts(medicines_fts, rowid, name, generic_name, manufacturer, composition)
    VALUES('delete', old.rowid, old.name, old.generic_name, old.manufacturer, old.composition);
END;

CREATE TRIGGER IF NOT EXISTS medicines_au AFTER UPDATE ON medicines BEGIN
    INSERT INTO medicines_fts(medicines_fts, rowid, name, generic_name, manufacturer, composition)
    VALUES('delete', old.rowid, old.name, old.generic_name, old.manufacturer, old.composition);
    INSERT INTO medicines_fts(rowid, name, generic_name, manufacturer, composition)
    VALUES (new.rowid, new.name, new.generic_name, new.manufacturer, new.composition);
END;


-- ============================================================================
-- 4. MEDICINE BATCHES (Stock tracking is here, not on medicines table)
-- ============================================================================
CREATE TABLE IF NOT EXISTS medicine_batches (
    id                  TEXT PRIMARY KEY,                    -- UUID
    medicine_id         TEXT NOT NULL,
    batch_no            TEXT NOT NULL,
    mfg_date            TEXT,                                -- ISO date
    expiry_date         TEXT NOT NULL,                       -- ISO date - CRITICAL for compliance
    mrp                 INTEGER NOT NULL,                    -- In paise (₹100.50 = 10050)
    purchase_rate       INTEGER NOT NULL,                    -- In paise
    selling_rate        INTEGER NOT NULL,                    -- In paise (usually = MRP for retail)
    stock_qty           INTEGER NOT NULL DEFAULT 0,          -- Current stock in individual units (tablets, bottles etc.)
    initial_qty         INTEGER NOT NULL DEFAULT 0,          -- Original qty when batch was created
    is_active           INTEGER NOT NULL DEFAULT 1,          -- 0 when fully consumed or expired
    is_deleted          INTEGER NOT NULL DEFAULT 0,
    created_at          TEXT NOT NULL,
    updated_at          TEXT NOT NULL,
    sync_status         INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (medicine_id) REFERENCES medicines(id)
);

CREATE INDEX idx_batches_medicine ON medicine_batches(medicine_id);
CREATE INDEX idx_batches_expiry ON medicine_batches(expiry_date);
CREATE INDEX idx_batches_batch_no ON medicine_batches(batch_no);
CREATE INDEX idx_batches_active_stock ON medicine_batches(medicine_id, is_active, stock_qty);
-- FIFO query index: get nearest-expiry batch with stock > 0
CREATE INDEX idx_batches_fifo ON medicine_batches(medicine_id, is_active, expiry_date ASC, stock_qty);


-- ============================================================================
-- 5. SUPPLIERS (Distributors)
-- ============================================================================
CREATE TABLE IF NOT EXISTS suppliers (
    id                  TEXT PRIMARY KEY,                    -- UUID
    name                TEXT NOT NULL,
    contact_person      TEXT,
    phone               TEXT,
    email               TEXT,
    gstin               TEXT,
    drug_license_no     TEXT,
    address             TEXT,
    city                TEXT,
    state               TEXT,
    outstanding_amount  INTEGER NOT NULL DEFAULT 0,          -- In paise (what pharmacy owes)
    entity_type         TEXT NOT NULL DEFAULT 'distributor', -- 'distributor' | 'cnf' | 'company' (future)
    is_active           INTEGER NOT NULL DEFAULT 1,
    is_deleted          INTEGER NOT NULL DEFAULT 0,
    created_at          TEXT NOT NULL,
    updated_at          TEXT NOT NULL,
    sync_status         INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX idx_suppliers_name ON suppliers(name COLLATE NOCASE);
CREATE INDEX idx_suppliers_gstin ON suppliers(gstin);


-- ============================================================================
-- 6. PURCHASES (Invoices from distributors)
-- ============================================================================
CREATE TABLE IF NOT EXISTS purchases (
    id                  TEXT PRIMARY KEY,                    -- UUID
    supplier_id         TEXT NOT NULL,
    invoice_no          TEXT NOT NULL,                       -- Distributor's invoice number
    invoice_date        TEXT NOT NULL,                       -- ISO date
    total_amount        INTEGER NOT NULL DEFAULT 0,          -- In paise
    discount_amount     INTEGER NOT NULL DEFAULT 0,
    gst_amount          INTEGER NOT NULL DEFAULT 0,
    cgst_amount         INTEGER NOT NULL DEFAULT 0,
    sgst_amount         INTEGER NOT NULL DEFAULT 0,
    igst_amount         INTEGER NOT NULL DEFAULT 0,
    net_amount          INTEGER NOT NULL DEFAULT 0,          -- Total payable
    payment_status      TEXT NOT NULL DEFAULT 'unpaid',      -- 'unpaid' | 'partial' | 'paid'
    payment_amount      INTEGER NOT NULL DEFAULT 0,
    notes               TEXT,
    is_return           INTEGER NOT NULL DEFAULT 0,          -- 1 = debit note / return to distributor
    return_reason       TEXT,                                -- For debit notes
    original_purchase_id TEXT,                               -- If this is a return, link to original purchase
    is_deleted          INTEGER NOT NULL DEFAULT 0,
    created_by          TEXT,                                -- user_id
    created_at          TEXT NOT NULL,
    updated_at          TEXT NOT NULL,
    sync_status         INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (supplier_id) REFERENCES suppliers(id),
    FOREIGN KEY (original_purchase_id) REFERENCES purchases(id)
);

CREATE INDEX idx_purchases_supplier ON purchases(supplier_id);
CREATE INDEX idx_purchases_date ON purchases(invoice_date);
CREATE INDEX idx_purchases_sync ON purchases(sync_status);


-- ============================================================================
-- 7. PURCHASE ITEMS (Line items in each purchase invoice)
-- ============================================================================
CREATE TABLE IF NOT EXISTS purchase_items (
    id                  TEXT PRIMARY KEY,                    -- UUID
    purchase_id         TEXT NOT NULL,
    medicine_id         TEXT NOT NULL,
    batch_id            TEXT,                                -- Links to medicine_batches (created during purchase entry)
    batch_no            TEXT NOT NULL,
    expiry_date         TEXT NOT NULL,
    mfg_date            TEXT,
    qty                 INTEGER NOT NULL,                    -- Quantity purchased (in individual units)
    free_qty            INTEGER NOT NULL DEFAULT 0,          -- Scheme/bonus quantity
    mrp                 INTEGER NOT NULL,                    -- In paise
    purchase_rate       INTEGER NOT NULL,                    -- In paise (per unit)
    discount_percent    REAL NOT NULL DEFAULT 0,
    gst_percent         REAL NOT NULL,
    cgst_amount         INTEGER NOT NULL DEFAULT 0,          -- In paise
    sgst_amount         INTEGER NOT NULL DEFAULT 0,
    igst_amount         INTEGER NOT NULL DEFAULT 0,
    total_amount        INTEGER NOT NULL,                    -- Line total in paise
    created_at          TEXT NOT NULL,
    sync_status         INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (purchase_id) REFERENCES purchases(id),
    FOREIGN KEY (medicine_id) REFERENCES medicines(id),
    FOREIGN KEY (batch_id) REFERENCES medicine_batches(id)
);

CREATE INDEX idx_purchase_items_purchase ON purchase_items(purchase_id);
CREATE INDEX idx_purchase_items_medicine ON purchase_items(medicine_id);


-- ============================================================================
-- 8. CUSTOMERS (Optional - for return handling and credit)
-- ============================================================================
CREATE TABLE IF NOT EXISTS customers (
    id                  TEXT PRIMARY KEY,                    -- UUID
    name                TEXT NOT NULL,
    phone               TEXT,
    address             TEXT,
    outstanding_amount  INTEGER NOT NULL DEFAULT 0,          -- Credit (udhar) in paise
    is_deleted          INTEGER NOT NULL DEFAULT 0,
    created_at          TEXT NOT NULL,
    updated_at          TEXT NOT NULL,
    sync_status         INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX idx_customers_name ON customers(name COLLATE NOCASE);
CREATE INDEX idx_customers_phone ON customers(phone);


-- ============================================================================
-- 9. SALES (Invoices to customers)
-- ============================================================================
CREATE TABLE IF NOT EXISTS sales (
    id                  TEXT PRIMARY KEY,                    -- UUID (client-generated, conflict-free)
    invoice_no          TEXT,                                -- NULL until server assigns sequential number on sync
    local_invoice_no    TEXT NOT NULL,                       -- Device-generated: "DEV01-00001" for local reference
    customer_id         TEXT,                                -- NULL for walk-in customers
    customer_name       TEXT,                                -- Stored directly for walk-in (no customer record needed)
    sale_date           TEXT NOT NULL,                       -- ISO datetime
    subtotal            INTEGER NOT NULL DEFAULT 0,          -- In paise (before tax)
    discount_amount     INTEGER NOT NULL DEFAULT 0,
    gst_amount          INTEGER NOT NULL DEFAULT 0,
    cgst_amount         INTEGER NOT NULL DEFAULT 0,
    sgst_amount         INTEGER NOT NULL DEFAULT 0,
    igst_amount         INTEGER NOT NULL DEFAULT 0,
    round_off           INTEGER NOT NULL DEFAULT 0,          -- Rounding adjustment in paise
    net_amount          INTEGER NOT NULL DEFAULT 0,          -- Final payable in paise
    payment_mode        TEXT NOT NULL DEFAULT 'cash',        -- 'cash' | 'upi' | 'card' | 'credit'
    payment_status      TEXT NOT NULL DEFAULT 'paid',        -- 'paid' | 'partial' | 'credit'
    payment_amount      INTEGER NOT NULL DEFAULT 0,          -- Amount actually paid
    is_return           INTEGER NOT NULL DEFAULT 0,          -- 1 = sales return / credit note
    original_sale_id    TEXT,                                -- If return, link to original sale
    return_reason       TEXT,
    has_schedule_h1     INTEGER NOT NULL DEFAULT 0,          -- Flag: contains Schedule H1 drugs
    has_schedule_x      INTEGER NOT NULL DEFAULT 0,          -- Flag: contains Schedule X drugs
    prescriber_name     TEXT,                                -- Required if schedule H1/X drugs present
    prescriber_address  TEXT,
    prescriber_reg_no   TEXT,                                -- Doctor registration number
    patient_name        TEXT,                                -- Required for Schedule H1/X
    patient_address     TEXT,
    notes               TEXT,
    is_deleted          INTEGER NOT NULL DEFAULT 0,
    is_edited           INTEGER NOT NULL DEFAULT 0,          -- Flag for audit trail
    created_by          TEXT,                                -- user_id
    device_id           TEXT,                                -- Which device created this bill
    created_at          TEXT NOT NULL,
    updated_at          TEXT NOT NULL,
    sync_status         INTEGER NOT NULL DEFAULT 0,          -- 0=pending, 1=synced, 2=failed
    synced_at           TEXT,                                -- When this was last synced
    FOREIGN KEY (customer_id) REFERENCES customers(id),
    FOREIGN KEY (original_sale_id) REFERENCES sales(id)
);

CREATE INDEX idx_sales_date ON sales(sale_date);
CREATE INDEX idx_sales_customer ON sales(customer_id);
CREATE INDEX idx_sales_invoice ON sales(invoice_no);
CREATE INDEX idx_sales_local_invoice ON sales(local_invoice_no);
CREATE INDEX idx_sales_sync ON sales(sync_status);
CREATE INDEX idx_sales_schedule ON sales(has_schedule_h1, has_schedule_x);
CREATE INDEX idx_sales_return ON sales(is_return, original_sale_id);


-- ============================================================================
-- 10. SALE ITEMS (Line items in each sale)
-- ============================================================================
CREATE TABLE IF NOT EXISTS sale_items (
    id                  TEXT PRIMARY KEY,                    -- UUID
    sale_id             TEXT NOT NULL,
    medicine_id         TEXT NOT NULL,
    batch_id            TEXT NOT NULL,
    medicine_name       TEXT NOT NULL,                       -- Denormalized for offline receipt printing
    batch_no            TEXT NOT NULL,                       -- Denormalized
    expiry_date         TEXT NOT NULL,                       -- Denormalized
    hsn_code            TEXT,                                -- Denormalized for GST invoice
    schedule_type       TEXT DEFAULT 'NONE',                 -- Denormalized
    qty                 INTEGER NOT NULL,                    -- Quantity sold (individual units)
    mrp                 INTEGER NOT NULL,                    -- In paise
    selling_rate        INTEGER NOT NULL,                    -- In paise (actual rate charged, may differ from MRP if discount)
    discount_percent    REAL NOT NULL DEFAULT 0,
    discount_amount     INTEGER NOT NULL DEFAULT 0,          -- In paise
    gst_percent         REAL NOT NULL,
    cgst_amount         INTEGER NOT NULL DEFAULT 0,
    sgst_amount         INTEGER NOT NULL DEFAULT 0,
    igst_amount         INTEGER NOT NULL DEFAULT 0,
    total_amount        INTEGER NOT NULL,                    -- Line total in paise
    created_at          TEXT NOT NULL,
    sync_status         INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (sale_id) REFERENCES sales(id),
    FOREIGN KEY (medicine_id) REFERENCES medicines(id),
    FOREIGN KEY (batch_id) REFERENCES medicine_batches(id)
);

CREATE INDEX idx_sale_items_sale ON sale_items(sale_id);
CREATE INDEX idx_sale_items_medicine ON sale_items(medicine_id);
CREATE INDEX idx_sale_items_batch ON sale_items(batch_id);


-- ============================================================================
-- 11. STOCK LOGS (Every stock movement tracked)
-- ============================================================================
CREATE TABLE IF NOT EXISTS stock_logs (
    id                  TEXT PRIMARY KEY,                    -- UUID
    medicine_id         TEXT NOT NULL,
    batch_id            TEXT NOT NULL,
    log_type            TEXT NOT NULL,                       -- 'purchase' | 'sale' | 'return_in' | 'return_out' | 'adjustment' | 'expired'
    reference_type      TEXT,                                -- 'purchase_item' | 'sale_item' | 'adjustment'
    reference_id        TEXT,                                -- ID of the purchase_item/sale_item/adjustment
    qty_change          INTEGER NOT NULL,                    -- Positive = stock in, Negative = stock out
    stock_before        INTEGER NOT NULL,                    -- Stock before this transaction
    stock_after         INTEGER NOT NULL,                    -- Stock after this transaction
    reason              TEXT,                                -- For adjustments: 'breakage' | 'theft' | 'sample' | 'expired' | 'count_correction'
    created_by          TEXT,
    created_at          TEXT NOT NULL,
    sync_status         INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (medicine_id) REFERENCES medicines(id),
    FOREIGN KEY (batch_id) REFERENCES medicine_batches(id)
);

CREATE INDEX idx_stock_logs_medicine ON stock_logs(medicine_id);
CREATE INDEX idx_stock_logs_batch ON stock_logs(batch_id);
CREATE INDEX idx_stock_logs_type ON stock_logs(log_type);
CREATE INDEX idx_stock_logs_date ON stock_logs(created_at);


-- ============================================================================
-- 12. STOCK ALERTS (Low stock + Expiry alerts)
-- ============================================================================
CREATE TABLE IF NOT EXISTS stock_alert_settings (
    id                  TEXT PRIMARY KEY,
    medicine_id         TEXT NOT NULL,
    min_stock_qty       INTEGER NOT NULL DEFAULT 10,         -- Alert when stock falls below this
    expiry_alert_days   INTEGER NOT NULL DEFAULT 90,         -- Alert X days before expiry
    auto_order_qty      INTEGER,                             -- Suggested PO quantity (for auto-PO feature)
    created_at          TEXT NOT NULL,
    updated_at          TEXT NOT NULL,
    sync_status         INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (medicine_id) REFERENCES medicines(id)
);

CREATE UNIQUE INDEX idx_alert_settings_medicine ON stock_alert_settings(medicine_id);


-- ============================================================================
-- 13. PURCHASE ORDERS (Generated POs - for WhatsApp/PDF sharing)
-- ============================================================================
CREATE TABLE IF NOT EXISTS purchase_orders (
    id                  TEXT PRIMARY KEY,                    -- UUID
    supplier_id         TEXT NOT NULL,
    po_number           TEXT NOT NULL,
    po_date             TEXT NOT NULL,
    status              TEXT NOT NULL DEFAULT 'draft',       -- 'draft' | 'sent' | 'confirmed' | 'received'
    total_amount        INTEGER NOT NULL DEFAULT 0,          -- Estimated total in paise
    notes               TEXT,
    is_deleted          INTEGER NOT NULL DEFAULT 0,
    created_by          TEXT,
    created_at          TEXT NOT NULL,
    updated_at          TEXT NOT NULL,
    sync_status         INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (supplier_id) REFERENCES suppliers(id)
);

CREATE TABLE IF NOT EXISTS purchase_order_items (
    id                  TEXT PRIMARY KEY,
    po_id               TEXT NOT NULL,
    medicine_id         TEXT NOT NULL,
    required_qty        INTEGER NOT NULL,
    current_stock       INTEGER NOT NULL DEFAULT 0,          -- Snapshot at time of PO creation
    estimated_rate      INTEGER,                             -- Last purchase rate in paise
    notes               TEXT,
    created_at          TEXT NOT NULL,
    FOREIGN KEY (po_id) REFERENCES purchase_orders(id),
    FOREIGN KEY (medicine_id) REFERENCES medicines(id)
);

CREATE INDEX idx_po_items_po ON purchase_order_items(po_id);


-- ============================================================================
-- 14. GST SUMMARY (Pre-calculated for report generation)
-- ============================================================================
CREATE TABLE IF NOT EXISTS gst_summary (
    id                  TEXT PRIMARY KEY,
    period_type         TEXT NOT NULL,                       -- 'daily' | 'monthly'
    period_key          TEXT NOT NULL,                       -- '2026-02-22' or '2026-02'
    total_sales         INTEGER NOT NULL DEFAULT 0,
    total_taxable       INTEGER NOT NULL DEFAULT 0,
    total_cgst          INTEGER NOT NULL DEFAULT 0,
    total_sgst          INTEGER NOT NULL DEFAULT 0,
    total_igst          INTEGER NOT NULL DEFAULT 0,
    total_purchases     INTEGER NOT NULL DEFAULT 0,
    input_cgst          INTEGER NOT NULL DEFAULT 0,
    input_sgst          INTEGER NOT NULL DEFAULT 0,
    input_igst          INTEGER NOT NULL DEFAULT 0,
    created_at          TEXT NOT NULL,
    updated_at          TEXT NOT NULL,
    sync_status         INTEGER NOT NULL DEFAULT 0
);

CREATE UNIQUE INDEX idx_gst_summary_period ON gst_summary(period_type, period_key);


-- ============================================================================
-- 15. AUDIT LOG (Every edit tracked - compliance requirement)
-- ============================================================================
CREATE TABLE IF NOT EXISTS audit_logs (
    id                  TEXT PRIMARY KEY,                    -- UUID
    table_name          TEXT NOT NULL,                       -- Which table was changed
    record_id           TEXT NOT NULL,                       -- UUID of changed record
    action              TEXT NOT NULL,                       -- 'create' | 'update' | 'delete'
    field_name          TEXT,                                -- Which field changed
    old_value           TEXT,                                -- Previous value
    new_value           TEXT,                                -- New value
    user_id             TEXT,
    user_name           TEXT,                                -- Denormalized for quick audit display
    device_id           TEXT,
    created_at          TEXT NOT NULL,
    sync_status         INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX idx_audit_table ON audit_logs(table_name, record_id);
CREATE INDEX idx_audit_date ON audit_logs(created_at);
CREATE INDEX idx_audit_user ON audit_logs(user_id);


-- ============================================================================
-- 16. SYNC QUEUE (Pending sync operations)
-- ============================================================================
CREATE TABLE IF NOT EXISTS sync_queue (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    table_name          TEXT NOT NULL,                       -- Which table
    record_id           TEXT NOT NULL,                       -- UUID of record to sync
    operation           TEXT NOT NULL,                       -- 'insert' | 'update' | 'delete'
    payload             TEXT,                                -- JSON of the record data
    priority            INTEGER NOT NULL DEFAULT 5,          -- 1=highest (sales), 10=lowest (logs)
    retry_count         INTEGER NOT NULL DEFAULT 0,
    max_retries         INTEGER NOT NULL DEFAULT 10,
    last_error          TEXT,
    status              TEXT NOT NULL DEFAULT 'pending',     -- 'pending' | 'processing' | 'synced' | 'failed'
    created_at          TEXT NOT NULL,
    processed_at        TEXT
);

CREATE INDEX idx_sync_queue_status ON sync_queue(status, priority, created_at);
CREATE INDEX idx_sync_queue_table ON sync_queue(table_name, record_id);


-- ============================================================================
-- 17. SYNC LOG (History of sync operations)
-- ============================================================================
CREATE TABLE IF NOT EXISTS sync_logs (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    sync_type           TEXT NOT NULL,                       -- 'push' | 'pull' | 'full'
    records_pushed      INTEGER NOT NULL DEFAULT 0,
    records_pulled      INTEGER NOT NULL DEFAULT 0,
    records_failed      INTEGER NOT NULL DEFAULT 0,
    started_at          TEXT NOT NULL,
    completed_at        TEXT,
    status              TEXT NOT NULL DEFAULT 'in_progress', -- 'in_progress' | 'completed' | 'failed' | 'partial'
    error_details       TEXT
);

CREATE INDEX idx_sync_logs_date ON sync_logs(started_at);


-- ============================================================================
-- 18. APP SETTINGS (Device-specific configuration)
-- ============================================================================
CREATE TABLE IF NOT EXISTS app_settings (
    key                 TEXT PRIMARY KEY,
    value               TEXT NOT NULL,
    updated_at          TEXT NOT NULL
);

-- Default settings
INSERT OR IGNORE INTO app_settings (key, value, updated_at) VALUES
    ('device_id', '', ''),                                   -- Set on first launch
    ('last_sync_at', '', ''),
    ('printer_name', '', ''),
    ('printer_address', '', ''),                             -- Bluetooth MAC address
    ('printer_width', '58', ''),                             -- 58mm or 80mm
    ('auto_sync_enabled', 'true', ''),
    ('sync_interval_minutes', '15', ''),
    ('language', 'en', ''),                                  -- 'en' | 'as' | 'bn' | 'hi'
    ('theme', 'light', ''),
    ('fifo_enabled', 'true', ''),                            -- Auto batch selection
    ('expiry_alert_days', '90', ''),
    ('low_stock_alert_enabled', 'true', ''),
    ('backup_enabled', 'true', ''),
    ('last_backup_at', '', '');


-- ============================================================================
-- 19. LOCAL BACKUP METADATA
-- ============================================================================
CREATE TABLE IF NOT EXISTS backup_history (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    backup_type         TEXT NOT NULL,                       -- 'auto' | 'manual'
    file_path           TEXT NOT NULL,                       -- Path on device storage
    file_size_bytes     INTEGER,
    records_count       INTEGER,
    created_at          TEXT NOT NULL,
    status              TEXT NOT NULL DEFAULT 'completed'    -- 'completed' | 'failed'
);


-- ============================================================================
-- VIEWS (Pre-built queries for common operations)
-- ============================================================================

-- View: Medicines with current total stock
CREATE VIEW IF NOT EXISTS v_medicine_stock AS
SELECT
    m.id,
    m.name,
    m.generic_name,
    m.manufacturer,
    m.hsn_code,
    m.gst_percent,
    m.schedule_type,
    m.category,
    m.unit,
    m.pack_size,
    COALESCE(SUM(CASE WHEN mb.is_active = 1 THEN mb.stock_qty ELSE 0 END), 0) AS total_stock,
    COUNT(CASE WHEN mb.is_active = 1 THEN 1 END) AS active_batches,
    MIN(CASE WHEN mb.is_active = 1 AND mb.stock_qty > 0 THEN mb.expiry_date END) AS nearest_expiry
FROM medicines m
LEFT JOIN medicine_batches mb ON m.id = mb.medicine_id AND mb.is_deleted = 0
WHERE m.is_active = 1 AND m.is_deleted = 0
GROUP BY m.id;

-- View: Batches expiring within alert window
CREATE VIEW IF NOT EXISTS v_expiring_batches AS
SELECT
    mb.id AS batch_id,
    m.name AS medicine_name,
    m.manufacturer,
    mb.batch_no,
    mb.expiry_date,
    mb.stock_qty,
    mb.mrp,
    CAST(julianday(mb.expiry_date) - julianday('now') AS INTEGER) AS days_until_expiry
FROM medicine_batches mb
JOIN medicines m ON mb.medicine_id = m.id
WHERE mb.is_active = 1
  AND mb.is_deleted = 0
  AND mb.stock_qty > 0
  AND julianday(mb.expiry_date) - julianday('now') <= 90
ORDER BY mb.expiry_date ASC;

-- View: Low stock medicines
CREATE VIEW IF NOT EXISTS v_low_stock AS
SELECT
    m.id AS medicine_id,
    m.name,
    m.manufacturer,
    COALESCE(SUM(CASE WHEN mb.is_active = 1 THEN mb.stock_qty ELSE 0 END), 0) AS current_stock,
    COALESCE(sas.min_stock_qty, 10) AS min_stock_qty,
    COALESCE(sas.auto_order_qty, 0) AS suggested_order_qty
FROM medicines m
LEFT JOIN medicine_batches mb ON m.id = mb.medicine_id AND mb.is_deleted = 0
LEFT JOIN stock_alert_settings sas ON m.id = sas.medicine_id
WHERE m.is_active = 1 AND m.is_deleted = 0
GROUP BY m.id
HAVING current_stock <= COALESCE(sas.min_stock_qty, 10);

-- View: Daily sales summary
CREATE VIEW IF NOT EXISTS v_daily_sales AS
SELECT
    DATE(sale_date) AS sale_date,
    COUNT(*) AS total_bills,
    SUM(CASE WHEN is_return = 0 THEN net_amount ELSE 0 END) AS total_sales,
    SUM(CASE WHEN is_return = 1 THEN net_amount ELSE 0 END) AS total_returns,
    SUM(CASE WHEN is_return = 0 THEN net_amount ELSE -net_amount END) AS net_sales,
    SUM(cgst_amount + sgst_amount + igst_amount) AS total_gst,
    SUM(CASE WHEN payment_mode = 'cash' THEN net_amount ELSE 0 END) AS cash_sales,
    SUM(CASE WHEN payment_mode = 'upi' THEN net_amount ELSE 0 END) AS upi_sales,
    SUM(CASE WHEN payment_mode = 'credit' THEN net_amount ELSE 0 END) AS credit_sales
FROM sales
WHERE is_deleted = 0
GROUP BY DATE(sale_date);

-- View: Schedule H1 drug register (compliance report)
CREATE VIEW IF NOT EXISTS v_schedule_h1_register AS
SELECT
    s.sale_date,
    s.invoice_no,
    s.local_invoice_no,
    si.medicine_name,
    si.batch_no,
    si.qty,
    s.patient_name,
    s.patient_address,
    s.prescriber_name,
    s.prescriber_address,
    s.prescriber_reg_no,
    si.schedule_type
FROM sales s
JOIN sale_items si ON s.id = si.sale_id
WHERE si.schedule_type IN ('H1', 'X')
  AND s.is_deleted = 0
ORDER BY s.sale_date DESC;

-- View: Pending sync items
CREATE VIEW IF NOT EXISTS v_sync_pending AS
SELECT
    table_name,
    COUNT(*) AS pending_count,
    MIN(created_at) AS oldest_pending
FROM sync_queue
WHERE status = 'pending'
GROUP BY table_name;


-- ============================================================================
-- FIFO BATCH SELECTION QUERY (Use this in billing)
-- ============================================================================
-- To get the best batch for a medicine during billing:
--
-- SELECT id, batch_no, expiry_date, stock_qty, mrp, selling_rate
-- FROM medicine_batches
-- WHERE medicine_id = ?
--   AND is_active = 1
--   AND is_deleted = 0
--   AND stock_qty > 0
--   AND expiry_date > date('now')        -- Exclude expired batches
-- ORDER BY expiry_date ASC               -- FIFO: nearest expiry first
-- LIMIT 1;
--
-- ============================================================================


-- ============================================================================
-- MEDICINE SEARCH QUERY (Use this in POS billing screen)
-- ============================================================================
-- Fast fuzzy search using FTS5:
--
-- SELECT m.id, m.name, m.generic_name, m.manufacturer, m.gst_percent,
--        m.schedule_type, m.hsn_code,
--        COALESCE(SUM(mb.stock_qty), 0) AS total_stock,
--        MIN(mb.expiry_date) AS nearest_expiry,
--        MIN(mb.selling_rate) AS min_rate
-- FROM medicines m
-- JOIN medicines_fts ON medicines_fts.rowid = m.rowid
-- LEFT JOIN medicine_batches mb ON m.id = mb.medicine_id
--        AND mb.is_active = 1 AND mb.stock_qty > 0
-- WHERE medicines_fts MATCH ?            -- FTS5 query: 'para*' matches 'Paracetamol'
--   AND m.is_active = 1
-- GROUP BY m.id
-- ORDER BY rank                          -- FTS5 relevance ranking
-- LIMIT 20;
--
-- ============================================================================
