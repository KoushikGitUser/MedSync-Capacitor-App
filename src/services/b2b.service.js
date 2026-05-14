import { b2bStorageAdapter } from './b2b-storage-adapter';
import { db } from './db';
import { generateUUID } from '@/utils/uuid';
import { nowISO } from '@/utils/date';
import { API_URL, API_SECRET } from '@/config/api';

function b2bHeaders() {
  const headers = { 'Content-Type': 'application/json' };
  if (API_SECRET) headers['Authorization'] = `Bearer ${API_SECRET}`;
  return headers;
}

const b2bService = {

  // ── Connection Management ──

  async generateConnectionCode(pharmacyId, pharmacyName) {
    const res = await fetch(`${API_URL}/api/b2b/connections/generate`, {
      method: 'POST',
      headers: b2bHeaders(),
      body: JSON.stringify({ pharmacy_id: pharmacyId, pharmacy_name: pharmacyName }),
    });
    if (!res.ok) throw new Error(`generateConnectionCode: ${res.status}`);
    const data = await res.json();
    // { connection_id, code }

    const now = nowISO();
    await b2bStorageAdapter.insertConnection({
      id: data.connection_id,
      connection_code: data.code,
      partner_pharmacy_id: pharmacyId,
      partner_name: pharmacyName,
      relationship: 'customer',
      status: 'pending',
      created_at: now,
      updated_at: now,
    });

    return data;
  },

  async connectByCode(code, myPharmacyId, myPharmacyName) {
    const res = await fetch(`${API_URL}/api/b2b/connections/accept`, {
      method: 'POST',
      headers: b2bHeaders(),
      body: JSON.stringify({ code, pharmacy_id: myPharmacyId, pharmacy_name: myPharmacyName }),
    });
    if (!res.ok) {
      const msg = await res.text().catch(() => res.statusText);
      throw new Error(msg || `connectByCode: ${res.status}`);
    }
    const data = await res.json();
    // { partner_pharmacy_id, partner_name, connection_id }

    const now = nowISO();
    await b2bStorageAdapter.insertConnection({
      id: data.connection_id,
      connection_code: code,
      partner_pharmacy_id: data.partner_pharmacy_id,
      partner_name: data.partner_name,
      relationship: 'supplier',
      status: 'active',
      created_at: now,
      updated_at: now,
    });

    return data;
  },

  async getConnections() {
    return b2bStorageAdapter.getConnections();
  },

  // ── Incoming Transactions ──

  async getPendingIncoming() {
    return b2bStorageAdapter.getPendingIncoming();
  },

  async getTransactionDetail(id) {
    return b2bStorageAdapter.getTransactionById(id);
  },

  // ── Share Invoice (Wholesaler → Retailer) ──

  async shareInvoice(invoiceId, connectionId) {
    // Load the wholesale invoice + items from local DB
    let invoice, items;
    if (db.isReady()) {
      const rows = await db.query('SELECT * FROM wholesale_invoices WHERE id = ?', [invoiceId]);
      invoice = rows[0];
      if (!invoice) throw new Error('Invoice not found');
      items = await db.query('SELECT * FROM wholesale_invoice_items WHERE invoice_id = ?', [invoiceId]);
    } else {
      const all = JSON.parse(localStorage.getItem('medsync:wholesale_invoices') || '[]');
      invoice = all.find((i) => i.id === invoiceId);
      if (!invoice) throw new Error('Invoice not found');
      const allItems = JSON.parse(localStorage.getItem('medsync:wholesale_invoice_items') || '[]');
      items = allItems.filter((i) => i.invoice_id === invoiceId);
    }

    // Load the connection to get receiver's pharmacy_id
    const connection = await b2bStorageAdapter.getConnectionById(connectionId);
    if (!connection) throw new Error('Connection not found');

    // Build the request payload
    const payload = {
      sender_pharmacy_id: connection.partner_pharmacy_id,
      receiver_pharmacy_id: null, // resolved server-side from connection_id
      connection_id: connectionId,
      source_ref_no: invoice.local_invoice_no,
      transaction_date: invoice.invoice_date,
      total_amount: invoice.net_amount,
      notes: invoice.notes || null,
      items: items.map((item) => ({
        medicine_name: item.medicine_name,
        batch_no: item.batch_no,
        expiry_date: item.expiry_date || null,
        hsn_code: item.hsn_code || null,
        qty: item.qty,
        free_qty: item.free_qty || 0,
        rate: item.selling_rate,
        mrp: item.mrp,
        gst_percent: item.gst_percent || 0,
        total_amount: item.total_amount,
        qty_unit: item.qty_unit || 'piece',
        original_qty: item.original_qty || item.qty,
        pack_size: item.pack_size || 1,
      })),
    };

    const res = await fetch(`${API_URL}/api/b2b/transactions/share`, {
      method: 'POST',
      headers: b2bHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`shareInvoice: ${res.status}`);
    const data = await res.json();
    // { id: server_transaction_id }

    const now = nowISO();
    const localTxnId = data.id || generateUUID();

    // Insert outgoing transaction locally
    await b2bStorageAdapter.insertTransaction({
      id: localTxnId,
      connection_id: connectionId,
      direction: 'outgoing',
      type: 'invoice',
      status: 'pending',
      source_ref_id: invoiceId,
      source_ref_no: invoice.local_invoice_no,
      source_pharmacy_name: connection.partner_name,
      transaction_date: invoice.invoice_date,
      total_amount: invoice.net_amount,
      notes: invoice.notes || null,
      rejection_reason: null,
      converted_ref_id: null,
      converted_ref_no: null,
      synced_at: now,
      created_at: now,
      updated_at: now,
    });

    // Insert items
    const txnItems = items.map((item) => ({
      id: generateUUID(),
      transaction_id: localTxnId,
      medicine_id: item.medicine_id,
      medicine_name: item.medicine_name,
      batch_no: item.batch_no,
      expiry_date: item.expiry_date || null,
      hsn_code: item.hsn_code || null,
      qty: item.qty,
      free_qty: item.free_qty || 0,
      rate: item.selling_rate,
      mrp: item.mrp,
      gst_percent: item.gst_percent || 0,
      total_amount: item.total_amount,
      qty_unit: item.qty_unit || 'piece',
      original_qty: item.original_qty || item.qty,
      pack_size: item.pack_size || 1,
    }));
    await b2bStorageAdapter.insertTransactionItems(txnItems);

    // Link the wholesale invoice to this transaction
    if (db.isReady()) {
      await db.run(
        'UPDATE wholesale_invoices SET b2b_transaction_id = ?, updated_at = ? WHERE id = ?',
        [localTxnId, now, invoiceId]
      );
    } else {
      const all = JSON.parse(localStorage.getItem('medsync:wholesale_invoices') || '[]');
      const idx = all.findIndex((i) => i.id === invoiceId);
      if (idx !== -1) {
        all[idx].b2b_transaction_id = localTxnId;
        all[idx].updated_at = now;
        localStorage.setItem('medsync:wholesale_invoices', JSON.stringify(all));
      }
    }

    return { transactionId: localTxnId };
  },

  // ── Approve Incoming (auto-create GRN purchase) ──

  async approveIncoming(transactionId) {
    // Duplicate guard
    const alreadyConverted = await b2bStorageAdapter.purchaseExistsForTransaction(transactionId);
    if (alreadyConverted) {
      // Return the existing purchase reference
      const detail = await b2bStorageAdapter.getTransactionById(transactionId);
      return { purchaseId: detail?.transaction?.converted_ref_id };
    }

    const detail = await b2bStorageAdapter.getTransactionById(transactionId);
    if (!detail) throw new Error('Transaction not found');
    const { transaction, items } = detail;

    // Find the supplier linked via connection
    const supplier = await b2bStorageAdapter.findSupplierByConnectionId(transaction.connection_id);

    const now = nowISO();
    const purchaseId = generateUUID();

    // Build purchase items — match medicines by name
    const purchaseItems = [];
    const batchStatements = [];
    const stockLogStatements = [];
    let itemsTotalAmount = 0;

    for (const item of items) {
      const medicine = await b2bStorageAdapter.findMedicineByName(item.medicine_name);
      if (!medicine) continue; // skip unmatched medicines

      const totalQty = (item.qty || 0) + (item.free_qty || 0);
      const itemId = generateUUID();
      const batchId = generateUUID();
      const batchNo = item.batch_no || `B2B-${Date.now()}`;

      purchaseItems.push({
        id: itemId,
        purchase_id: purchaseId,
        medicine_id: medicine.id,
        batch_id: batchId,
        batch_no: batchNo,
        expiry_date: item.expiry_date || null,
        mfg_date: null,
        qty: item.qty,
        free_qty: item.free_qty || 0,
        mrp: item.mrp || 0,
        purchase_rate: item.rate || 0,
        discount_percent: 0,
        gst_percent: item.gst_percent || 0,
        cgst_amount: 0,
        sgst_amount: 0,
        igst_amount: 0,
        total_amount: item.total_amount || 0,
        hsn_code: item.hsn_code || null,
        created_at: now,
        sync_status: 0,
      });
      itemsTotalAmount += item.total_amount || 0;

      batchStatements.push({
        id: batchId,
        medicine_id: medicine.id,
        batch_no: batchNo,
        expiry_date: item.expiry_date || null,
        mrp: item.mrp || 0,
        purchase_rate: item.rate || 0,
        selling_rate: item.mrp || 0,
        stock_qty: totalQty,
        initial_qty: totalQty,
        is_active: 1,
        is_deleted: 0,
        created_at: now,
        updated_at: now,
        sync_status: 0,
      });

      stockLogStatements.push({
        id: generateUUID(),
        medicine_id: medicine.id,
        batch_id: batchId,
        log_type: 'purchase',
        reference_type: 'purchase_item',
        reference_id: itemId,
        qty_change: totalQty,
        stock_before: 0,
        stock_after: totalQty,
        reason: `B2B GRN from ${transaction.source_pharmacy_name}`,
        created_by: null,
        created_at: now,
        sync_status: 0,
      });
    }

    const invoiceNo = `GRN-${transaction.source_ref_no || transactionId.slice(0, 8).toUpperCase()}`;

    const purchase = {
      id: purchaseId,
      supplier_id: supplier?.id || null,
      invoice_no: invoiceNo,
      invoice_date: transaction.transaction_date,
      total_amount: transaction.total_amount,
      discount_amount: 0,
      gst_amount: 0,
      cgst_amount: 0,
      sgst_amount: 0,
      igst_amount: 0,
      net_amount: transaction.total_amount,
      payment_status: 'unpaid',
      payment_amount: 0,
      payment_mode: 'credit',
      notes: `Auto-created from B2B invoice ${transaction.source_ref_no} (${transaction.source_pharmacy_name})`,
      is_return: 0,
      return_reason: null,
      original_purchase_id: null,
      po_id: null,
      b2b_transaction_id: transactionId,
      is_deleted: 0,
      created_by: null,
      created_at: now,
      updated_at: now,
      sync_status: 0,
    };

    // Execute in a transaction
    if (db.isReady()) {
      const statements = [];

      // Insert purchase
      const pFields = [
        'id', 'supplier_id', 'invoice_no', 'invoice_date', 'total_amount',
        'discount_amount', 'gst_amount', 'cgst_amount', 'sgst_amount', 'igst_amount',
        'net_amount', 'payment_status', 'payment_amount', 'payment_mode', 'notes', 'is_return',
        'return_reason', 'original_purchase_id', 'po_id', 'b2b_transaction_id', 'is_deleted',
        'created_by', 'created_at', 'updated_at', 'sync_status',
      ];
      statements.push({
        statement: `INSERT INTO purchases (${pFields.join(', ')}) VALUES (${pFields.map(() => '?').join(', ')})`,
        values: pFields.map((f) => purchase[f] ?? null),
      });

      // Insert batches
      for (const batch of batchStatements) {
        const bFields = [
          'id', 'medicine_id', 'batch_no', 'expiry_date', 'mrp',
          'purchase_rate', 'selling_rate', 'stock_qty', 'initial_qty',
          'is_active', 'is_deleted', 'created_at', 'updated_at', 'sync_status',
        ];
        statements.push({
          statement: `INSERT INTO medicine_batches (${bFields.join(', ')}) VALUES (${bFields.map(() => '?').join(', ')})`,
          values: bFields.map((f) => batch[f] ?? null),
        });
      }

      // Insert purchase items
      for (const item of purchaseItems) {
        const iFields = [
          'id', 'purchase_id', 'medicine_id', 'batch_id', 'batch_no',
          'expiry_date', 'mfg_date', 'qty', 'free_qty', 'mrp',
          'purchase_rate', 'discount_percent', 'gst_percent', 'cgst_amount',
          'sgst_amount', 'igst_amount', 'total_amount', 'hsn_code', 'created_at', 'sync_status',
        ];
        statements.push({
          statement: `INSERT INTO purchase_items (${iFields.join(', ')}) VALUES (${iFields.map(() => '?').join(', ')})`,
          values: iFields.map((f) => item[f] ?? null),
        });
      }

      // Insert stock logs
      for (const log of stockLogStatements) {
        const sFields = [
          'id', 'medicine_id', 'batch_id', 'log_type', 'reference_type',
          'reference_id', 'qty_change', 'stock_before', 'stock_after',
          'reason', 'created_by', 'created_at', 'sync_status',
        ];
        statements.push({
          statement: `INSERT INTO stock_logs (${sFields.join(', ')}) VALUES (${sFields.map(() => '?').join(', ')})`,
          values: sFields.map((f) => log[f] ?? null),
        });
      }

      // Update supplier outstanding if linked
      if (supplier?.id) {
        statements.push({
          statement: 'UPDATE suppliers SET outstanding_amount = outstanding_amount + ?, updated_at = ?, sync_status = 0 WHERE id = ?',
          values: [purchase.net_amount, now, supplier.id],
        });
      }

      await db.executeTransaction(statements);

      // Update b2b_transaction status
      await db.run(
        "UPDATE b2b_transactions SET status = 'converted', converted_ref_id = ?, converted_ref_no = ?, updated_at = ? WHERE id = ?",
        [purchaseId, invoiceNo, now, transactionId]
      );
    } else {
      // Browser fallback
      const purchases = JSON.parse(localStorage.getItem('medsync:purchases') || '[]');
      purchases.push(purchase);
      localStorage.setItem('medsync:purchases', JSON.stringify(purchases));

      const existingItems = JSON.parse(localStorage.getItem('medsync:purchase_items') || '[]');
      existingItems.push(...purchaseItems);
      localStorage.setItem('medsync:purchase_items', JSON.stringify(existingItems));

      const batches = JSON.parse(localStorage.getItem('medsync:medicine_batches') || '[]');
      batches.push(...batchStatements);
      localStorage.setItem('medsync:medicine_batches', JSON.stringify(batches));

      await b2bStorageAdapter.updateTransaction(transactionId, {
        status: 'converted',
        converted_ref_id: purchaseId,
        converted_ref_no: invoiceNo,
        updated_at: now,
      });
    }

    // Notify server
    const serverTxnId = transaction.id;
    try {
      await fetch(`${API_URL}/api/b2b/transactions/${serverTxnId}/status`, {
        method: 'PATCH',
        headers: b2bHeaders(),
        body: JSON.stringify({ status: 'approved', converted_ref_no: invoiceNo }),
      });
    } catch (err) {
      console.warn('[b2bService] Failed to notify server of approval:', err.message);
    }

    return { purchaseId };
  },

  // ── Reject Incoming ──

  async rejectIncoming(transactionId, reason) {
    const now = nowISO();
    await b2bStorageAdapter.updateTransaction(transactionId, {
      status: 'rejected',
      rejection_reason: reason || null,
      updated_at: now,
    });

    const detail = await b2bStorageAdapter.getTransactionById(transactionId);
    const serverTxnId = detail?.transaction?.id;
    try {
      await fetch(`${API_URL}/api/b2b/transactions/${serverTxnId}/status`, {
        method: 'PATCH',
        headers: b2bHeaders(),
        body: JSON.stringify({ status: 'rejected', rejection_reason: reason || null }),
      });
    } catch (err) {
      console.warn('[b2bService] Failed to notify server of rejection:', err.message);
    }
  },

  // ── Pull incoming from server ──

  async pullFromServer(myPharmacyId) {
    if (!API_URL) return;
    if (!myPharmacyId) return;
    try {
      const res = await fetch(`${API_URL}/api/b2b/incoming?pharmacy_id=${encodeURIComponent(myPharmacyId)}`, {
        method: 'GET',
        headers: b2bHeaders(),
      });
      if (!res.ok) return;
      const incoming = await res.json();
      // incoming: [{ id, source_ref_no, source_pharmacy_name, transaction_date,
      //              total_amount, status, rejection_reason, connection_id, notes, items: [...] }]

      const now = nowISO();
      for (const txn of incoming) {
        const items = (txn.items || []).map((item) => ({
          id: generateUUID(),
          transaction_id: txn.id,
          medicine_id: null,
          medicine_name: item.medicine_name,
          batch_no: item.batch_no || null,
          expiry_date: item.expiry_date || null,
          hsn_code: item.hsn_code || null,
          qty: item.qty,
          free_qty: item.free_qty || 0,
          rate: item.rate,
          mrp: item.mrp || 0,
          gst_percent: item.gst_percent || 0,
          total_amount: item.total_amount,
          qty_unit: item.qty_unit || 'piece',
          original_qty: item.original_qty || item.qty,
          pack_size: item.pack_size || 1,
        }));

        await b2bStorageAdapter.upsertIncomingTransaction({
          id: txn.id,
          connection_id: txn.connection_id,
          direction: 'incoming',
          type: 'invoice',
          status: txn.status || 'pending',
          source_ref_id: null,
          source_ref_no: txn.source_ref_no,
          source_pharmacy_name: txn.source_pharmacy_name,
          transaction_date: txn.transaction_date,
          total_amount: txn.total_amount,
          notes: txn.notes || null,
          rejection_reason: txn.rejection_reason || null,
          converted_ref_id: null,
          converted_ref_no: null,
          synced_at: now,
          created_at: now,
          updated_at: now,
        }, items);
      }
    } catch (err) {
      console.warn('[b2bService] pullFromServer failed:', err.message);
    }
  },

  // ── Status polling for outgoing (wholesaler side) ──

  async pollOutgoingStatus(myPharmacyId) {
    if (!API_URL) return;
    try {
      const res = await fetch(`${API_URL}/api/b2b/outgoing/status?pharmacy_id=${encodeURIComponent(myPharmacyId)}`, {
        method: 'GET',
        headers: b2bHeaders(),
      });
      if (!res.ok) return;
      const statuses = await res.json();
      const now = nowISO();
      for (const s of statuses) {
        await b2bStorageAdapter.updateTransaction(s.id, {
          status: s.status,
          rejection_reason: s.rejection_reason || null,
          converted_ref_no: s.converted_ref_no || null,
          updated_at: now,
        });
      }
    } catch (err) {
      console.warn('[b2bService] pollOutgoingStatus failed:', err.message);
    }
  },
};

export default b2bService;
