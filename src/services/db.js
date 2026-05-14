import { Capacitor } from '@capacitor/core';
import { CapacitorSQLite, SQLiteConnection } from '@capacitor-community/sqlite';

const sqlite = new SQLiteConnection(CapacitorSQLite);
let dbConnection = null;
let available = false;
let initPromise = null;

export const db = {
  /**
   * Initialize the database connection.
   * On native: opens real SQLite database with WAL mode.
   * On browser: sets fallback mode — logs warnings, no crashes.
   *
   * Idempotent: a second call (e.g. React StrictMode double-mount) returns the
   * first init's promise instead of trying to recreate the connection.
   */
  async init() {
    if (initPromise) return initPromise;
    initPromise = this._doInit();
    return initPromise;
  },

  async _doInit() {
    if (Capacitor.isNativePlatform()) {
      try {
        // If an earlier init left a connection behind (e.g. hot-reload), reuse it.
        const exists = await sqlite.isConnection('pharmacy', false);
        if (exists?.result) {
          dbConnection = await sqlite.retrieveConnection('pharmacy', false);
        } else {
          dbConnection = await sqlite.createConnection(
            'pharmacy',
            false,
            'no-encryption',
            1,
            false
          );
        }
        const isOpen = await dbConnection.isDBOpen();
        if (!isOpen?.result) {
          await dbConnection.open();
        }
        // PRAGMAs return a value, so they must go through query() (not execute()),
        // otherwise the Android SQLite plugin throws:
        //   "Queries can be performed using SQLiteDatabase query or rawQuery methods only"
        await dbConnection.query('PRAGMA journal_mode = WAL;');
        await dbConnection.query('PRAGMA foreign_keys = ON;');
        await dbConnection.query("PRAGMA encoding = 'UTF-8';");
        available = true;
      } catch (err) {
        console.error('[DB] Failed to initialize SQLite:', err);
        available = false;
      }
    } else {
      // Web: try jeep-sqlite (IndexedDB-backed SQLite).
      // initWebStore() can hang forever if the <jeep-sqlite> element never finishes
      // its internal IndexedDB setup, so race the whole sequence against a 5s timeout.
      // On timeout or any error, available stays false and adapters use localStorage.
      const _initJeepSqlite = async () => {
        await customElements.whenDefined('jeep-sqlite');
        await CapacitorSQLite.initWebStore();
        dbConnection = await sqlite.createConnection('pharmacy', false, 'no-encryption', 1, false);
        await dbConnection.open();
        await dbConnection.query('PRAGMA foreign_keys = ON;');
        available = true;
        console.info('[DB] jeep-sqlite initialized (web mode)');
      };
      const _timeout = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('jeep-sqlite init timed out after 2s')), 2000)
      );
      try {
        await Promise.race([_initJeepSqlite(), _timeout]);
      } catch (err) {
        console.warn('[DB] jeep-sqlite unavailable, falling back to localStorage:', err.message);
        available = false;
      }
    }
  },

  /**
   * Check if the database is ready for operations.
   * @returns {boolean}
   */
  isReady() {
    return available;
  },

  /**
   * Execute a SELECT query and return rows as an array of objects.
   * @param {string} sql
   * @param {Array} params
   * @returns {Promise<Array<Object>>}
   */
  async query(sql, params = []) {
    if (!available) {
      console.warn('[DB] Query skipped (browser mode):', sql.slice(0, 80));
      return [];
    }
    const result = await dbConnection.query(sql, params);
    return result.values || [];
  },

  /**
   * Execute an INSERT/UPDATE/DELETE statement.
   * @param {string} sql
   * @param {Array} params
   * @returns {Promise<{ changes: number, lastId: number }>}
   */
  async run(sql, params = []) {
    if (!available) {
      console.warn('[DB] Run skipped (browser mode):', sql.slice(0, 80));
      return { changes: 0, lastId: 0 };
    }
    const result = await dbConnection.run(sql, params);
    return {
      changes: result.changes?.changes || 0,
      lastId: result.changes?.lastId || 0,
    };
  },

  /**
   * Execute multiple statements in a single transaction.
   * Automatically wraps in BEGIN/COMMIT with ROLLBACK on error.
   * Critical for bill save atomicity.
   *
   * @param {Array<{ statement: string, values: Array }>} statements
   */
  async executeTransaction(statements) {
    if (!available) {
      console.warn('[DB] Transaction skipped (browser mode)');
      return;
    }
    const stmtArray = statements.map((s) => ({
      statement: s.statement,
      values: s.values || [],
    }));
    await dbConnection.executeSet(stmtArray, true);
  },

  /**
   * Execute raw SQL (multiple statements allowed).
   * Used for schema initialization.
   * @param {string} sql
   */
  async execute(sql) {
    if (!available) {
      console.warn('[DB] Execute skipped (browser mode)');
      return;
    }
    await dbConnection.execute(sql);
  },

  /**
   * Load and execute the full schema from phase1-sqlite-schema.sql.
   * Called on first launch only.
   */
  async initializeSchema() {
    if (!available) return;

    try {
      // Check if schema already initialized (pharmacy table exists)
      const tables = await this.query(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='pharmacy'"
      );
      if (tables.length > 0) {
        // Run incremental migrations for tables added after Phase 1
        await this.runWholesaleMigrations();
        return;
      }

      const response = await fetch('/assets/phase1-sqlite-schema.sql');
      let schema = await response.text();
      // The plugin's execute() splits on every `;` and chokes on:
      //   - PRAGMAs (return values, rejected by execSQL — already set in _doInit)
      //   - CREATE TRIGGER ... BEGIN ... END; blocks (internal `;` isn't a terminator)
      //   - trailing whitespace/comments after the last statement (returns
      //     misleading "Execute: not an error (code 0)")
      // So: strip PRAGMAs and `--` comments, extract triggers, then split into
      // discrete statements ourselves and submit them via executeSet — which
      // treats each `statement` as opaque and skips naïve splitting.
      schema = schema.replace(/^\s*PRAGMA\b[^;]*;[^\n]*$/gim, '');
      schema = schema.replace(/--[^\n]*\n/g, '\n');

      const triggers = [];
      schema = schema.replace(
        /CREATE\s+TRIGGER[\s\S]*?END;/gi,
        (match) => { triggers.push(match.trim()); return ''; }
      );

      const statements = schema
        .split(/;\s*(?:\n|$)/)
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => (s.endsWith(';') ? s : s + ';'));

      // Run each statement individually so a single "already exists" error
      // (left over from a previous partial run) doesn't abort the whole init.
      for (const statement of [...statements, ...triggers]) {
        try {
          await dbConnection.execute(statement, false);
        } catch (err) {
          const msg = err?.message || '';
          if (/already exists|duplicate column/i.test(msg)) continue;
          throw err;
        }
      }
      await this.runWholesaleMigrations();
    } catch (err) {
      console.error('[DB] Schema initialization failed:', err);
      throw err;
    }
  },

  /**
   * Create wholesale tables if they do not yet exist.
   * Safe to run on every boot — all statements use IF NOT EXISTS.
   */
  async runWholesaleMigrations() {
    if (!available) return;
    const sql = `
      CREATE TABLE IF NOT EXISTS parties (
        id                TEXT PRIMARY KEY,
        name              TEXT NOT NULL,
        contact_person    TEXT,
        phone             TEXT,
        email             TEXT,
        drug_license_no   TEXT NOT NULL,
        gstin             TEXT,
        state             TEXT,
        state_code        TEXT,
        address           TEXT,
        city              TEXT,
        pincode           TEXT,
        category          TEXT DEFAULT 'B',
        credit_limit      INTEGER DEFAULT 0,
        credit_days       INTEGER DEFAULT 30,
        salesman_id       TEXT,
        beat_id           TEXT,
        outstanding_amount INTEGER DEFAULT 0,
        is_active         INTEGER NOT NULL DEFAULT 1,
        is_deleted        INTEGER NOT NULL DEFAULT 0,
        created_at        TEXT NOT NULL,
        updated_at        TEXT NOT NULL,
        sync_status       INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS idx_parties_name ON parties(name);
      CREATE INDEX IF NOT EXISTS idx_parties_phone ON parties(phone);

      CREATE TABLE IF NOT EXISTS wholesale_invoices (
        id                TEXT PRIMARY KEY,
        invoice_no        TEXT,
        local_invoice_no  TEXT NOT NULL,
        party_id          TEXT NOT NULL,
        invoice_date      TEXT NOT NULL,
        total_amount      INTEGER NOT NULL DEFAULT 0,
        discount_amount   INTEGER NOT NULL DEFAULT 0,
        gst_amount        INTEGER NOT NULL DEFAULT 0,
        cgst_amount       INTEGER NOT NULL DEFAULT 0,
        sgst_amount       INTEGER NOT NULL DEFAULT 0,
        igst_amount       INTEGER NOT NULL DEFAULT 0,
        net_amount        INTEGER NOT NULL DEFAULT 0,
        payment_mode      TEXT NOT NULL DEFAULT 'credit',
        payment_status    TEXT NOT NULL DEFAULT 'unpaid',
        payment_amount    INTEGER NOT NULL DEFAULT 0,
        eway_bill_no      TEXT,
        notes             TEXT,
        is_credit_note    INTEGER NOT NULL DEFAULT 0,
        original_invoice_id TEXT,
        return_reason     TEXT,
        is_deleted        INTEGER NOT NULL DEFAULT 0,
        created_by        TEXT,
        created_at        TEXT NOT NULL,
        updated_at        TEXT NOT NULL,
        sync_status       INTEGER NOT NULL DEFAULT 0,
        FOREIGN KEY (party_id) REFERENCES parties(id)
      );
      CREATE INDEX IF NOT EXISTS idx_wi_party_id ON wholesale_invoices(party_id);
      CREATE INDEX IF NOT EXISTS idx_wi_invoice_date ON wholesale_invoices(invoice_date);
      CREATE INDEX IF NOT EXISTS idx_wi_payment_status ON wholesale_invoices(payment_status);

      CREATE TABLE IF NOT EXISTS wholesale_invoice_items (
        id                TEXT PRIMARY KEY,
        invoice_id        TEXT NOT NULL,
        medicine_id       TEXT NOT NULL,
        medicine_name     TEXT NOT NULL,
        batch_id          TEXT NOT NULL,
        batch_no          TEXT NOT NULL,
        expiry_date       TEXT,
        hsn_code          TEXT,
        qty               INTEGER NOT NULL DEFAULT 0,
        free_qty          INTEGER NOT NULL DEFAULT 0,
        mrp               INTEGER NOT NULL DEFAULT 0,
        selling_rate      INTEGER NOT NULL DEFAULT 0,
        trade_discount    INTEGER NOT NULL DEFAULT 0,
        gst_percent       INTEGER NOT NULL DEFAULT 0,
        cgst_amount       INTEGER NOT NULL DEFAULT 0,
        sgst_amount       INTEGER NOT NULL DEFAULT 0,
        igst_amount       INTEGER NOT NULL DEFAULT 0,
        total_amount      INTEGER NOT NULL DEFAULT 0,
        created_at        TEXT NOT NULL,
        sync_status       INTEGER NOT NULL DEFAULT 0,
        FOREIGN KEY (invoice_id) REFERENCES wholesale_invoices(id),
        FOREIGN KEY (medicine_id) REFERENCES medicines(id)
      );
      CREATE INDEX IF NOT EXISTS idx_wii_invoice_id ON wholesale_invoice_items(invoice_id);

      -- W3: Collections
      CREATE TABLE IF NOT EXISTS receipts (
        id                TEXT PRIMARY KEY,
        receipt_no        TEXT,
        party_id          TEXT NOT NULL,
        receipt_date      TEXT NOT NULL,
        amount            INTEGER NOT NULL DEFAULT 0,
        payment_mode      TEXT NOT NULL DEFAULT 'cash',
        reference_no      TEXT,
        notes             TEXT,
        created_by        TEXT,
        created_at        TEXT NOT NULL,
        updated_at        TEXT NOT NULL,
        sync_status       INTEGER NOT NULL DEFAULT 0,
        FOREIGN KEY (party_id) REFERENCES parties(id)
      );
      CREATE INDEX IF NOT EXISTS idx_receipts_party_id ON receipts(party_id);
      CREATE INDEX IF NOT EXISTS idx_receipts_date ON receipts(receipt_date);

      CREATE TABLE IF NOT EXISTS receipt_allocations (
        id                TEXT PRIMARY KEY,
        receipt_id        TEXT NOT NULL,
        invoice_id        TEXT NOT NULL,
        amount            INTEGER NOT NULL DEFAULT 0,
        created_at        TEXT NOT NULL,
        FOREIGN KEY (receipt_id) REFERENCES receipts(id),
        FOREIGN KEY (invoice_id) REFERENCES wholesale_invoices(id)
      );
      CREATE INDEX IF NOT EXISTS idx_ra_receipt_id ON receipt_allocations(receipt_id);
      CREATE INDEX IF NOT EXISTS idx_ra_invoice_id ON receipt_allocations(invoice_id);

      -- W4: Sales Orders
      CREATE TABLE IF NOT EXISTS sales_orders (
        id                TEXT PRIMARY KEY,
        order_no          TEXT NOT NULL,
        party_id          TEXT NOT NULL,
        order_date        TEXT NOT NULL,
        expected_delivery TEXT,
        salesman_id       TEXT,
        status            TEXT NOT NULL DEFAULT 'draft',
        total_amount      INTEGER NOT NULL DEFAULT 0,
        notes             TEXT,
        created_by        TEXT,
        created_at        TEXT NOT NULL,
        updated_at        TEXT NOT NULL,
        sync_status       INTEGER NOT NULL DEFAULT 0,
        FOREIGN KEY (party_id) REFERENCES parties(id)
      );
      CREATE INDEX IF NOT EXISTS idx_so_party_id ON sales_orders(party_id);
      CREATE INDEX IF NOT EXISTS idx_so_order_date ON sales_orders(order_date);
      CREATE INDEX IF NOT EXISTS idx_so_status ON sales_orders(status);

      CREATE TABLE IF NOT EXISTS sales_order_items (
        id                TEXT PRIMARY KEY,
        order_id          TEXT NOT NULL,
        medicine_id       TEXT NOT NULL,
        medicine_name     TEXT NOT NULL,
        qty               INTEGER NOT NULL DEFAULT 0,
        invoiced_qty      INTEGER NOT NULL DEFAULT 0,
        selling_rate      INTEGER NOT NULL DEFAULT 0,
        gst_percent       INTEGER NOT NULL DEFAULT 0,
        total_amount      INTEGER NOT NULL DEFAULT 0,
        created_at        TEXT NOT NULL,
        sync_status       INTEGER NOT NULL DEFAULT 0,
        FOREIGN KEY (order_id) REFERENCES sales_orders(id),
        FOREIGN KEY (medicine_id) REFERENCES medicines(id)
      );
      CREATE INDEX IF NOT EXISTS idx_soi_order_id ON sales_order_items(order_id);

      -- W5: Schemes
      CREATE TABLE IF NOT EXISTS schemes (
        id                TEXT PRIMARY KEY,
        name              TEXT NOT NULL,
        type              TEXT NOT NULL DEFAULT 'free_qty',
        scope             TEXT NOT NULL DEFAULT 'medicine',
        medicine_id       TEXT,
        manufacturer      TEXT,
        category          TEXT,
        party_category    TEXT,
        min_qty           INTEGER NOT NULL DEFAULT 0,
        free_qty          INTEGER NOT NULL DEFAULT 0,
        discount_percent  INTEGER NOT NULL DEFAULT 0,
        valid_from        TEXT NOT NULL,
        valid_to          TEXT NOT NULL,
        is_active         INTEGER NOT NULL DEFAULT 1,
        created_at        TEXT NOT NULL,
        updated_at        TEXT NOT NULL,
        sync_status       INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS idx_schemes_medicine_id ON schemes(medicine_id);
      CREATE INDEX IF NOT EXISTS idx_schemes_valid_to ON schemes(valid_to);

      -- W6: Salesmen & Beats
      CREATE TABLE IF NOT EXISTS salesmen (
        id                TEXT PRIMARY KEY,
        name              TEXT NOT NULL,
        phone             TEXT,
        email             TEXT,
        target_amount     INTEGER DEFAULT 0,
        is_active         INTEGER NOT NULL DEFAULT 1,
        created_at        TEXT NOT NULL,
        updated_at        TEXT NOT NULL,
        sync_status       INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS beats (
        id                TEXT PRIMARY KEY,
        name              TEXT NOT NULL,
        salesman_id       TEXT,
        day_of_week       INTEGER,
        area              TEXT,
        is_active         INTEGER NOT NULL DEFAULT 1,
        created_at        TEXT NOT NULL,
        updated_at        TEXT NOT NULL,
        sync_status       INTEGER NOT NULL DEFAULT 0,
        FOREIGN KEY (salesman_id) REFERENCES salesmen(id)
      );
      CREATE INDEX IF NOT EXISTS idx_beats_salesman_id ON beats(salesman_id);

      -- W7: Deliveries
      CREATE TABLE IF NOT EXISTS deliveries (
        id                TEXT PRIMARY KEY,
        invoice_id        TEXT NOT NULL,
        challan_no        TEXT,
        dispatch_date     TEXT NOT NULL,
        dispatch_mode     TEXT NOT NULL DEFAULT 'own_vehicle',
        vehicle_no        TEXT,
        driver_name       TEXT,
        lr_no             TEXT,
        courier_name      TEXT,
        tracking_no       TEXT,
        contact_person    TEXT,
        expected_delivery TEXT,
        status            TEXT NOT NULL DEFAULT 'dispatched',
        delivered_at      TEXT,
        notes             TEXT,
        created_by        TEXT,
        created_at        TEXT NOT NULL,
        updated_at        TEXT NOT NULL,
        sync_status       INTEGER NOT NULL DEFAULT 0,
        FOREIGN KEY (invoice_id) REFERENCES wholesale_invoices(id)
      );
      CREATE INDEX IF NOT EXISTS idx_deliveries_invoice_id ON deliveries(invoice_id);
      CREATE INDEX IF NOT EXISTS idx_deliveries_status ON deliveries(status);

      -- W7b: Delivery Items (for partial dispatch tracking)
      CREATE TABLE IF NOT EXISTS delivery_items (
        id            TEXT PRIMARY KEY,
        delivery_id   TEXT NOT NULL,
        invoice_item_id TEXT NOT NULL,
        medicine_name TEXT NOT NULL,
        dispatched_qty INTEGER NOT NULL DEFAULT 0,
        created_at    TEXT NOT NULL,
        FOREIGN KEY (delivery_id) REFERENCES deliveries(id)
      );
      CREATE INDEX IF NOT EXISTS idx_di_delivery_id ON delivery_items(delivery_id);

      -- B2B: Pharmacy connections (paired installations)
      CREATE TABLE IF NOT EXISTS pharmacy_connections (
        id                  TEXT PRIMARY KEY,
        connection_code     TEXT NOT NULL,
        partner_pharmacy_id TEXT NOT NULL,
        partner_name        TEXT NOT NULL,
        relationship        TEXT NOT NULL,
        status              TEXT DEFAULT 'pending',
        created_at          TEXT NOT NULL,
        updated_at          TEXT NOT NULL
      );

      -- B2B: Shared invoice transactions
      CREATE TABLE IF NOT EXISTS b2b_transactions (
        id                   TEXT PRIMARY KEY,
        connection_id        TEXT NOT NULL,
        direction            TEXT NOT NULL,
        type                 TEXT NOT NULL DEFAULT 'invoice',
        status               TEXT DEFAULT 'pending',
        source_ref_id        TEXT,
        source_ref_no        TEXT,
        source_pharmacy_name TEXT NOT NULL,
        transaction_date     TEXT NOT NULL,
        total_amount         INTEGER DEFAULT 0,
        notes                TEXT,
        rejection_reason     TEXT,
        converted_ref_id     TEXT,
        converted_ref_no     TEXT,
        synced_at            TEXT,
        created_at           TEXT NOT NULL,
        updated_at           TEXT NOT NULL,
        FOREIGN KEY (connection_id) REFERENCES pharmacy_connections(id)
      );
      CREATE INDEX IF NOT EXISTS idx_b2bt_connection_id ON b2b_transactions(connection_id);
      CREATE INDEX IF NOT EXISTS idx_b2bt_direction_status ON b2b_transactions(direction, status);

      -- B2B: Line items of shared transactions
      CREATE TABLE IF NOT EXISTS b2b_transaction_items (
        id             TEXT PRIMARY KEY,
        transaction_id TEXT NOT NULL,
        medicine_id    TEXT,
        medicine_name  TEXT NOT NULL,
        batch_no       TEXT,
        expiry_date    TEXT,
        hsn_code       TEXT,
        qty            INTEGER NOT NULL DEFAULT 0,
        free_qty       INTEGER DEFAULT 0,
        rate           INTEGER NOT NULL DEFAULT 0,
        mrp            INTEGER DEFAULT 0,
        gst_percent    INTEGER DEFAULT 0,
        total_amount   INTEGER NOT NULL DEFAULT 0,
        FOREIGN KEY (transaction_id) REFERENCES b2b_transactions(id)
      );
      CREATE INDEX IF NOT EXISTS idx_b2bti_transaction_id ON b2b_transaction_items(transaction_id);
    `;
    try {
      await dbConnection.execute(sql);
    } catch (err) {
      console.error('[DB] Wholesale migrations failed:', err);
      throw err;
    }

    // Schema version tracking
    await dbConnection.execute(`
      CREATE TABLE IF NOT EXISTS schema_version (
        version  INTEGER NOT NULL,
        applied_at TEXT NOT NULL
      );
    `);
    const vRows = await dbConnection.query('SELECT version FROM schema_version ORDER BY version DESC LIMIT 1', []);
    const currentVersion = vRows?.values?.[0]?.version || 0;
    const TARGET_VERSION = 2;
    if (currentVersion < 1) {
      await dbConnection.run('INSERT INTO schema_version (version, applied_at) VALUES (?, ?)', [1, new Date().toISOString()]);
    }
    if (currentVersion < 2) {
      const v2Alters = [
        "ALTER TABLE wholesale_invoice_items ADD COLUMN qty_unit TEXT DEFAULT 'piece'",
        "ALTER TABLE wholesale_invoice_items ADD COLUMN original_qty INTEGER",
        "ALTER TABLE wholesale_invoice_items ADD COLUMN pack_size INTEGER DEFAULT 1",
        "ALTER TABLE b2b_transaction_items ADD COLUMN qty_unit TEXT DEFAULT 'piece'",
        "ALTER TABLE b2b_transaction_items ADD COLUMN original_qty INTEGER",
        "ALTER TABLE b2b_transaction_items ADD COLUMN pack_size INTEGER DEFAULT 1",
        "ALTER TABLE purchase_items ADD COLUMN qty_unit TEXT DEFAULT 'piece'",
        "ALTER TABLE purchase_items ADD COLUMN original_qty INTEGER",
        "ALTER TABLE purchase_items ADD COLUMN pack_size INTEGER DEFAULT 1",
      ];
      for (const stmt of v2Alters) {
        try { await dbConnection.execute(stmt); } catch { /* already exists */ }
      }
      await dbConnection.run('INSERT INTO schema_version (version, applied_at) VALUES (?, ?)', [2, new Date().toISOString()]);
    }

    // Add new delivery columns to existing installs (safe to ignore if already present)
    const alterStatements = [
      "ALTER TABLE deliveries ADD COLUMN dispatch_mode TEXT NOT NULL DEFAULT 'own_vehicle'",
      'ALTER TABLE deliveries ADD COLUMN courier_name TEXT',
      'ALTER TABLE deliveries ADD COLUMN tracking_no TEXT',
      'ALTER TABLE deliveries ADD COLUMN contact_person TEXT',
      'ALTER TABLE deliveries ADD COLUMN expected_delivery TEXT',
      // Customer credit limit (gap #6)
      'ALTER TABLE customers ADD COLUMN credit_limit INTEGER NOT NULL DEFAULT 0',
      // Medicine barcode (gap #11)
      'ALTER TABLE medicines ADD COLUMN barcode TEXT',
      // HSN code on purchase items (GST compliance)
      'ALTER TABLE purchase_items ADD COLUMN hsn_code TEXT',
      // Invoice branding fields on pharmacy
      'ALTER TABLE pharmacy ADD COLUMN logo TEXT',
      'ALTER TABLE pharmacy ADD COLUMN bank_name TEXT',
      'ALTER TABLE pharmacy ADD COLUMN bank_account_no TEXT',
      'ALTER TABLE pharmacy ADD COLUMN bank_ifsc TEXT',
      'ALTER TABLE pharmacy ADD COLUMN bank_branch TEXT',
      'ALTER TABLE pharmacy ADD COLUMN upi_id TEXT',
      'ALTER TABLE pharmacy ADD COLUMN payment_qr TEXT',
      // Purchase Order two-stage workflow
      'ALTER TABLE purchase_order_items ADD COLUMN received_qty INTEGER NOT NULL DEFAULT 0',
      'ALTER TABLE purchases ADD COLUMN po_id TEXT',
      // Payment mode for purchases (cash / upi / cheque / credit)
      "ALTER TABLE purchases ADD COLUMN payment_mode TEXT NOT NULL DEFAULT 'cash'",
      // Supplier OCR invoice template (JSON blob of per-column keyword aliases)
      'ALTER TABLE suppliers ADD COLUMN ocr_template TEXT',
      // B2B: link suppliers and parties to pharmacy connections
      'ALTER TABLE suppliers ADD COLUMN connection_id TEXT',
      'ALTER TABLE parties ADD COLUMN connection_id TEXT',
      // B2B: link wholesale invoices and purchases to b2b transactions
      'ALTER TABLE wholesale_invoices ADD COLUMN b2b_transaction_id TEXT',
      'ALTER TABLE purchases ADD COLUMN b2b_transaction_id TEXT',
      // Opening balance owed to supplier before app was set up (in paise)
      'ALTER TABLE suppliers ADD COLUMN opening_balance INTEGER NOT NULL DEFAULT 0',
      // Flag for opening stock entries (historical stock before app was set up)
      'ALTER TABLE purchases ADD COLUMN is_opening_stock INTEGER NOT NULL DEFAULT 0',
    ];
    for (const stmt of alterStatements) {
      try { await dbConnection.execute(stmt); } catch { /* column already exists */ }
    }
  },
};
