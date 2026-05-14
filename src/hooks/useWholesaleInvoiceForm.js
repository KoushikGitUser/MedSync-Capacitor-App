import { useState, useMemo, useCallback, useEffect } from 'react';
import useWholesaleInvoiceStore from '@/stores/wholesaleInvoiceStore';
import usePharmacyStore from '@/stores/pharmacyStore';
import wholesaleService from '@/services/wholesale.service';
import schemeService from '@/services/scheme.service';
import partyService from '@/services/party.service';
import medicineService from '@/services/medicine.service';
import { calculateLineItem } from '@/utils/gst-calculator';
import { toPieces, safePackSize } from '@/utils/unit-conversion';

const EWAY_BILL_THRESHOLD = 5000000; // ₹50,000 in paise

export default function useWholesaleInvoiceForm() {
  const partyId = useWholesaleInvoiceStore((s) => s.partyId);
  const partyName = useWholesaleInvoiceStore((s) => s.partyName);
  const partyState = useWholesaleInvoiceStore((s) => s.partyState);
  const partyStateCode = useWholesaleInvoiceStore((s) => s.partyStateCode);
  const invoiceDate = useWholesaleInvoiceStore((s) => s.invoiceDate);
  const paymentMode = useWholesaleInvoiceStore((s) => s.paymentMode);
  const ewayBillNo = useWholesaleInvoiceStore((s) => s.ewayBillNo);
  const lineItems = useWholesaleInvoiceStore((s) => s.lineItems);
  const notes = useWholesaleInvoiceStore((s) => s.notes);
  const isSaving = useWholesaleInvoiceStore((s) => s.isSaving);

  const setParty = useWholesaleInvoiceStore((s) => s.setParty);
  const setInvoiceDate = useWholesaleInvoiceStore((s) => s.setInvoiceDate);
  const setPaymentMode = useWholesaleInvoiceStore((s) => s.setPaymentMode);
  const setEwayBillNo = useWholesaleInvoiceStore((s) => s.setEwayBillNo);
  const addLineItem = useWholesaleInvoiceStore((s) => s.addLineItem);
  const updateLineItem = useWholesaleInvoiceStore((s) => s.updateLineItem);
  const removeLineItem = useWholesaleInvoiceStore((s) => s.removeLineItem);
  const setNotes = useWholesaleInvoiceStore((s) => s.setNotes);
  const setSaving = useWholesaleInvoiceStore((s) => s.setSaving);
  const resetForm = useWholesaleInvoiceStore((s) => s.resetForm);

  const pharmacy = usePharmacyStore((s) => s.pharmacy);
  const pharmacyState = pharmacy?.state_code || pharmacy?.state || '';

  // Party credit limit tracking
  const [partyCreditLimit, setPartyCreditLimit] = useState(0);
  const [partyOutstanding, setPartyOutstanding] = useState(0);

  useEffect(() => {
    if (!partyId) {
      setPartyCreditLimit(0);
      setPartyOutstanding(0);
      return;
    }
    partyService.getPartyById(partyId).then((p) => {
      setPartyCreditLimit(p?.credit_limit || 0);
      setPartyOutstanding(p?.outstanding_amount || 0);
    }).catch(() => {});
  }, [partyId]);

  // Compute totals
  const totals = useMemo(() => {
    let subtotal = 0;
    let totalDiscount = 0;
    let totalCGST = 0;
    let totalSGST = 0;
    let totalIGST = 0;

    for (const line of lineItems) {
      if (!line.medicineId || !line.sellingRate || !line.qty) continue;

      const packSize = safePackSize(line);
      const unit = packSize > 1 ? 'strip' : 'piece';
      const { pieceQty } = toPieces(line.qty, line.sellingRate, packSize, unit);

      const calc = calculateLineItem(
        line.sellingRate,
        pieceQty,
        line.tradeDiscount || 0,
        line.gstPercent || 0,
        pharmacyState,
        partyState
      );

      subtotal += calc.gross;
      totalDiscount += calc.discountAmount;
      totalCGST += calc.cgst;
      totalSGST += calc.sgst;
      totalIGST += calc.igst;
    }

    const totalGST = totalCGST + totalSGST + totalIGST;
    const grandTotal = subtotal - totalDiscount + totalGST;
    const showEwayBill = grandTotal >= EWAY_BILL_THRESHOLD;

    let paymentStatus = 'unpaid';
    if (paymentMode !== 'credit') {
      paymentStatus = 'paid';
    }

    return {
      subtotal,
      totalDiscount,
      totalCGST,
      totalSGST,
      totalIGST,
      totalGST,
      grandTotal,
      paymentStatus,
      showEwayBill,
    };
  }, [lineItems, pharmacyState, partyState, paymentMode]);

  // Credit limit check
  const isCreditLimitExceeded = useMemo(() => {
    if (!partyId || !partyCreditLimit || partyCreditLimit <= 0) return false;
    if (paymentMode !== 'credit') return false;
    return (partyOutstanding + totals.grandTotal) > partyCreditLimit;
  }, [partyId, partyCreditLimit, partyOutstanding, paymentMode, totals.grandTotal]);

  const searchMedicineForSale = useCallback(async (query) => {
    if (!query || query.length < 2) return { medicines: [], synonymMatch: null };
    const result = await medicineService.searchMedicines(query, { page: 1 });
    return { medicines: result.medicines.slice(0, 10), synonymMatch: result.synonymMatch || null };
  }, []);

  const addMedicineByFIFO = useCallback(async (medicine) => {
    const batch = await wholesaleService.getFIFOBatch(medicine.id);
    if (!batch) return { error: 'No stock available' };

    // Check for applicable scheme (qty=1 initially; user can change qty)
    let freeQty = 0;
    let tradeDiscount = 0;
    try {
      const scheme = await schemeService.findSchemeForItem({
        medicineId: medicine.id,
        manufacturer: medicine.manufacturer,
        category: medicine.category,
        qty: 1,
      });
      if (scheme) {
        if (scheme.type === 'free_qty') freeQty = scheme.free_qty;
        else if (scheme.type === 'discount') tradeDiscount = scheme.discount_percent;
      }
    } catch {
      // scheme lookup is best-effort
    }

    const packSize = safePackSize(medicine);
    const lineItem = {
      medicineId: medicine.id,
      medicineName: medicine.name,
      hsnCode: medicine.hsn_code || '',
      gstPercent: medicine.gst_percent || 0,
      packSize,
      batchId: batch.id,
      batchNo: batch.batch_no,
      expiryDate: batch.expiry_date || '',
      mrp: batch.mrp || 0,
      sellingRate: batch.selling_rate || batch.mrp || 0,
      qty: 1,
      freeQty,
      tradeDiscount,
      stockBefore: batch.stock_qty,
      maxQty: packSize > 1 ? Math.floor(batch.stock_qty / packSize) : batch.stock_qty,
    };
    return { lineItem };
  }, []);

  // Re-check scheme when user changes qty on a line item
  const updateLineItemWithScheme = useCallback(async (index, field, value) => {
    updateLineItem(index, field, value);

    if (field !== 'qty') return;

    const line = lineItems[index];
    if (!line) return;

    try {
      const scheme = await schemeService.findSchemeForItem({
        medicineId: line.medicineId,
        manufacturer: line.manufacturer,
        category: line.category,
        qty: value,
      });
      if (scheme) {
        if (scheme.type === 'free_qty') updateLineItem(index, 'freeQty', scheme.free_qty);
        else if (scheme.type === 'discount') updateLineItem(index, 'tradeDiscount', scheme.discount_percent);
      }
    } catch {
      // best-effort
    }
  }, [lineItems, updateLineItem]);

  const saveInvoice = useCallback(async () => {
    setSaving(true);
    try {
      const headerData = {
        partyId,
        partyState,
        invoiceDate,
        paymentMode,
        ewayBillNo,
        paymentAmount: paymentMode !== 'credit' ? totals.grandTotal : 0,
        notes,
        createdBy: null,
      };

      const items = lineItems.map((line) => {
        const packSize = safePackSize(line);
        const unit = packSize > 1 ? 'strip' : 'piece';
        const { pieceQty } = toPieces(line.qty, line.sellingRate, packSize, unit);
        const { pieceQty: pieceFree } = toPieces(line.freeQty || 0, 0, packSize, unit);

        return {
          medicineId: line.medicineId,
          medicineName: line.medicineName,
          hsnCode: line.hsnCode,
          gstPercent: line.gstPercent,
          batchId: line.batchId,
          batchNo: line.batchNo,
          expiryDate: line.expiryDate,
          mrp: line.mrp,
          sellingRate: line.sellingRate, // already per-piece from batch
          qty: pieceQty,
          freeQty: pieceFree,
          tradeDiscount: line.tradeDiscount || 0,
          stockBefore: line.stockBefore || 0,
          // Unit conversion metadata
          qtyUnit: unit,
          originalQty: line.qty,
          packSize,
        };
      });

      const result = await wholesaleService.createInvoice(headerData, items, pharmacyState);
      resetForm();
      return result;
    } finally {
      setSaving(false);
    }
  }, [partyId, partyState, invoiceDate, paymentMode, ewayBillNo, lineItems, notes, pharmacyState, totals.grandTotal, setSaving, resetForm]);

  return {
    partyId,
    partyName,
    partyState,
    partyStateCode,
    invoiceDate,
    paymentMode,
    ewayBillNo,
    lineItems,
    notes,
    isSaving,
    ...totals,
    partyCreditLimit,
    partyOutstanding,
    isCreditLimitExceeded,

    setParty,
    setInvoiceDate,
    setPaymentMode,
    setEwayBillNo,
    addLineItem,
    updateLineItem,
    updateLineItemWithScheme,
    removeLineItem,
    setNotes,
    resetForm,
    searchMedicineForSale,
    addMedicineByFIFO,
    saveInvoice,
  };
}
