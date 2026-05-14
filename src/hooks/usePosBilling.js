import { useMemo, useCallback } from 'react';
import usePosStore from '@/stores/posStore';
import usePharmacyStore from '@/stores/pharmacyStore';
import useAuthStore from '@/stores/authStore';
import salesService from '@/services/sales.service';
import { calculateLineItem } from '@/utils/gst-calculator';
import { roundToNearestRupee } from '@/utils/money';
import { daysUntilExpiry } from '@/utils/date';
import { SCHEDULE_TYPES_REQUIRING_INFO } from '@/constants/sales-options';

export default function usePosBilling() {
  const items = usePosStore((s) => s.items);
  const customerName = usePosStore((s) => s.customerName);
  const customerId = usePosStore((s) => s.customerId);
  const customerCreditLimit = usePosStore((s) => s.customerCreditLimit);
  const paymentMode = usePosStore((s) => s.paymentMode);
  const billDiscountPercent = usePosStore((s) => s.billDiscountPercent);
  const notes = usePosStore((s) => s.notes);
  const isSaving = usePosStore((s) => s.isSaving);
  const prescriberName = usePosStore((s) => s.prescriberName);
  const prescriberAddress = usePosStore((s) => s.prescriberAddress);
  const prescriberRegNo = usePosStore((s) => s.prescriberRegNo);
  const patientName = usePosStore((s) => s.patientName);
  const patientAddress = usePosStore((s) => s.patientAddress);

  const addItem = usePosStore((s) => s.addItem);
  const removeItem = usePosStore((s) => s.removeItem);
  const updateItemQty = usePosStore((s) => s.updateItemQty);
  const updateItemDiscount = usePosStore((s) => s.updateItemDiscount);
  const updateItemBatch = usePosStore((s) => s.updateItemBatch);
  const setBillDiscountPercent = usePosStore((s) => s.setBillDiscountPercent);
  const setPaymentMode = usePosStore((s) => s.setPaymentMode);
  const setCustomer = usePosStore((s) => s.setCustomer);
  const setNotes = usePosStore((s) => s.setNotes);
  const setPrescriberInfo = usePosStore((s) => s.setPrescriberInfo);
  const setSaving = usePosStore((s) => s.setSaving);
  const resetBill = usePosStore((s) => s.resetBill);

  const pharmacy = usePharmacyStore((s) => s.pharmacy);
  const pharmacyState = pharmacy?.state || '';
  const user = useAuthStore((s) => s.user);

  // Compute totals
  const totals = useMemo(() => {
    let subtotal = 0;
    let totalDiscount = 0;
    let totalCGST = 0;
    let totalSGST = 0;
    let totalIGST = 0;

    for (const item of items) {
      if (!item.medicineId || !item.sellingRate || !item.qty) continue;

      const calc = calculateLineItem(
        item.sellingRate,
        item.qty,
        item.discountPercent || 0,
        item.gstPercent || 0,
        pharmacyState,
        null
      );

      subtotal += calc.gross;
      totalDiscount += calc.discountAmount;
      totalCGST += calc.cgst;
      totalSGST += calc.sgst;
      totalIGST += calc.igst;
    }

    const totalGST = totalCGST + totalSGST + totalIGST;
    const preBillNet = subtotal - totalDiscount + totalGST;
    const billDiscountAmount = billDiscountPercent > 0
      ? Math.round(preBillNet * billDiscountPercent / 100)
      : 0;
    const rawNet = preBillNet - billDiscountAmount;
    const { rounded, roundOff } = roundToNearestRupee(rawNet);

    return {
      subtotal,
      totalDiscount: totalDiscount + billDiscountAmount,
      billDiscountAmount,
      totalCGST,
      totalSGST,
      totalIGST,
      totalGST,
      roundOff,
      netPayable: rounded,
      itemCount: items.length,
    };
  }, [items, pharmacyState, billDiscountPercent]);

  // Check for schedule drugs
  const hasScheduleDrugs = useMemo(
    () => items.some((i) => SCHEDULE_TYPES_REQUIRING_INFO.includes(i.scheduleType)),
    [items]
  );

  // Search medicines for POS
  const searchMedicine = useCallback(async (query) => {
    return salesService.searchMedicinesForPOS(query);
  }, []);

  // Add medicine by FIFO batch selection
  const addMedicineByFIFO = useCallback(
    async (medicine) => {
      const batch = await salesService.getFIFOBatch(medicine.id);
      if (!batch) throw new Error('outOfStock');

      const days = daysUntilExpiry(batch.expiry_date);
      if (days <= 0) throw new Error('expired');

      const item = {
        medicineId: medicine.id,
        medicineName: medicine.name,
        genericName: medicine.generic_name || '',
        batchId: batch.id,
        batchNo: batch.batch_no,
        expiryDate: batch.expiry_date,
        mrp: batch.mrp,
        // Cap selling rate so the GST-inclusive total never exceeds the printed MRP.
        // batch.mrp is the GST-inclusive sticker price; selling_rate is ex-GST.
        // Max ex-GST rate = round(mrp / (1 + gst%)) ensures total <= mrp.
        sellingRate: (() => {
          const gstFactor = 1 + (batch.gst_percent || 0) / 100;
          // Use the stored selling_rate (set from invoice S.Rate or derived from MRP at purchase).
          // Fallback: derive ex-GST rate from MRP only when selling_rate is missing entirely.
          const rate = batch.selling_rate > 0
            ? batch.selling_rate
            : (batch.mrp > 0 ? Math.round(batch.mrp / gstFactor) : 0);
          // Cap: ensure GST-inclusive total never exceeds MRP
          const mrpCap = batch.mrp > 0 ? Math.round(batch.mrp / gstFactor) : rate;
          return Math.min(rate, mrpCap);
        })(),
        gstPercent: batch.gst_percent ?? medicine.gst_percent ?? 12,
        scheduleType: batch.schedule_type || medicine.schedule_type || 'NONE',
        hsnCode: batch.hsn_code || medicine.hsn_code || '',
        maxQty: batch.stock_qty,
        discountPercent: 0,
      };

      addItem(item);
      return { item, expiryWarning: days <= 90, days };
    },
    [addItem]
  );

  // Save bill
  const saveBill = useCallback(async () => {
    setSaving(true);
    try {
      const billData = {
        customerId: customerId || null,
        customerName: customerName || 'Walk-in',
        paymentMode,
        billDiscountPercent,
        notes: notes || null,
        prescriberName: prescriberName || null,
        prescriberAddress: prescriberAddress || null,
        prescriberRegNo: prescriberRegNo || null,
        patientName: patientName || null,
        patientAddress: patientAddress || null,
        createdBy: user?.id || null,
        deviceId: null,
      };

      const saleLineItems = items.map((item) => ({
        medicineId: item.medicineId,
        batchId: item.batchId,
        medicineName: item.medicineName,
        batchNo: item.batchNo,
        expiryDate: item.expiryDate,
        hsnCode: item.hsnCode,
        scheduleType: item.scheduleType,
        qty: item.qty,
        mrp: item.mrp,
        sellingRate: item.sellingRate,
        discountPercent: item.discountPercent || 0,
        gstPercent: item.gstPercent || 0,
      }));

      const result = await salesService.createSale(billData, saleLineItems, pharmacyState);
      resetBill();
      return result;
    } finally {
      setSaving(false);
    }
  }, [
    items, customerName, customerId, paymentMode, billDiscountPercent, notes, pharmacyState,
    prescriberName, prescriberAddress, prescriberRegNo, patientName, patientAddress,
    user, setSaving, resetBill,
  ]);

  // Credit limit check: returns true if over limit (caller can warn)
  const isCreditLimitExceeded = useMemo(() => {
    if (!customerId || !customerCreditLimit || customerCreditLimit <= 0) return false;
    if (paymentMode === 'cash') return false;
    return totals.netPayable > customerCreditLimit;
  }, [customerId, customerCreditLimit, paymentMode, totals.netPayable]);

  return {
    items,
    customerName,
    customerId,
    customerCreditLimit,
    isCreditLimitExceeded,
    paymentMode,
    billDiscountPercent,
    notes,
    isSaving,
    prescriberName,
    prescriberAddress,
    prescriberRegNo,
    patientName,
    patientAddress,
    ...totals,
    hasScheduleDrugs,
    searchMedicine,
    addMedicineByFIFO,
    addItem,
    removeItem,
    updateItemQty,
    updateItemDiscount,
    updateItemBatch,
    setBillDiscountPercent,
    setPaymentMode,
    setCustomer,
    setNotes,
    setPrescriberInfo,
    resetBill,
    saveBill,
  };
}
