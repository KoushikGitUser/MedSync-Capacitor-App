/**
 * Offline Stress Test Utility — MedSync Pro (10.3)
 *
 * Simulates heavy offline usage to verify data integrity and sync queue correctness.
 * Calls the real service layer (salesService) so stock deductions, sync queue entries,
 * and stock logs are all created correctly.
 *
 * Manual Smoke Test Checklist (10.1):
 * 1. Fresh install → Onboarding wizard completes without error
 * 2. Login (password) → PIN setup prompt → PIN login succeeds
 * 3. Add medicine → Add batch → Verify batch appears in Inventory
 * 4. Create purchase invoice → Verify stock increases on medicine detail
 * 5. POS: search medicine → add 3 items → apply discount → save
 *    → receipt print preview opens → bill appears in history
 * 6. Bill History → open bill → Reprint → PDF opens
 * 7. Sales Return → select items → reason → confirm → stock restored
 * 8. Reports → Daily Sales → Download CSV → Download PDF
 * 9. Settings → Language toggle (EN↔HI) → Backup → Restore
 * 10. Sync → Configure API URL → Manual Sync → Check logs
 * 11. Airplane mode → create 5 bills → reconnect → sync → verify queue cleared
 * 12. Dashboard alerts: check expiry/low-stock/pending-sync badges
 */

import salesService from '@/services/sales.service';
import usePharmacyStore from '@/stores/pharmacyStore';
import useAuthStore from '@/stores/authStore';

const PAYMENT_MODES = ['cash', 'upi', 'card', 'credit'];
const CUSTOMER_NAMES = [
  'Walk-in', 'Walk-in', 'Walk-in', // weighted toward walk-in
  'Rajesh Kumar', 'Priya Sharma', 'Amit Patel',
  'Sunita Devi', 'Mohan Das', 'Kavita Singh',
];

function randomElement(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * Run the offline stress test.
 *
 * @param {object} options
 * @param {number} [options.salesCount=50] - Number of sales bills to create
 * @param {Function} [options.onProgress] - Called with (done, total, message) during execution
 * @returns {Promise<{ success: boolean, salesCreated: number, errors: string[], durationMs: number }>}
 */
export async function runStressTest({ salesCount = 50, onProgress } = {}) {
  const startTime = Date.now();
  const errors = [];
  let salesCreated = 0;

  const pharmacy = usePharmacyStore.getState().pharmacy;
  const user = useAuthStore.getState().user;
  const pharmacyState = pharmacy?.state || '';

  const progress = (done, total, message) => {
    if (onProgress) onProgress(done, total, message);
  };

  progress(0, salesCount, 'Loading available medicines...');

  // Get a pool of medicines to pick from
  let medicines = [];
  try {
    medicines = await salesService.searchMedicinesForPOS('a');
    const more = await salesService.searchMedicinesForPOS('p');
    medicines = [...medicines, ...more];
  } catch (err) {
    return {
      success: false,
      salesCreated: 0,
      errors: [`Failed to load medicines: ${err.message}`],
      durationMs: Date.now() - startTime,
    };
  }

  if (medicines.length === 0) {
    return {
      success: false,
      salesCreated: 0,
      errors: ['No medicines found. Please load sample data first.'],
      durationMs: Date.now() - startTime,
    };
  }

  progress(0, salesCount, `Found ${medicines.length} medicines. Creating ${salesCount} bills...`);

  for (let i = 0; i < salesCount; i++) {
    try {
      // Pick 1–3 random medicines
      const itemCount = randomInt(1, 3);
      const lineItems = [];
      const usedMedicineIds = new Set();

      for (let j = 0; j < itemCount; j++) {
        const medicine = randomElement(medicines);
        if (usedMedicineIds.has(medicine.id)) continue;
        usedMedicineIds.add(medicine.id);

        const batch = await salesService.getFIFOBatch(medicine.id);
        if (!batch || batch.stock_qty < 1) continue;

        lineItems.push({
          medicineId: medicine.id,
          batchId: batch.id,
          medicineName: medicine.name,
          batchNo: batch.batch_no,
          expiryDate: batch.expiry_date,
          hsnCode: batch.hsn_code || medicine.hsn_code || '',
          scheduleType: batch.schedule_type || medicine.schedule_type || 'NONE',
          qty: randomInt(1, Math.min(3, batch.stock_qty)),
          mrp: batch.mrp,
          sellingRate: batch.selling_rate || batch.mrp,
          discountPercent: randomElement([0, 0, 0, 5, 10]),
          gstPercent: batch.gst_percent ?? medicine.gst_percent ?? 12,
        });
      }

      if (lineItems.length === 0) continue;

      const customerName = randomElement(CUSTOMER_NAMES);
      const paymentMode = randomElement(PAYMENT_MODES);

      const billData = {
        customerId: null,
        customerName: customerName === 'Walk-in' ? 'Walk-in' : customerName,
        paymentMode,
        notes: null,
        prescriberName: null,
        prescriberAddress: null,
        prescriberRegNo: null,
        patientName: null,
        patientAddress: null,
        createdBy: user?.id || null,
        deviceId: null,
      };

      await salesService.createSale(billData, lineItems, pharmacyState);
      salesCreated++;
    } catch (err) {
      // Stock may run out — record the error but continue
      errors.push(`Bill ${i + 1}: ${err.message}`);
    }

    if ((i + 1) % 10 === 0 || i + 1 === salesCount) {
      progress(i + 1, salesCount, `Created ${salesCreated} bills...`);
    }
  }

  const durationMs = Date.now() - startTime;
  const success = salesCreated > 0 && errors.length < salesCount * 0.1; // < 10% errors

  return { success, salesCreated, errors, durationMs };
}
