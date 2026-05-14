import { useMemo, useCallback } from 'react';
import usePurchaseStore from '@/stores/purchaseStore';
import usePharmacyStore from '@/stores/pharmacyStore';
import purchaseService from '@/services/purchase.service';
import { calculateLineItem } from '@/utils/gst-calculator';
import { toPieces, safePackSize } from '@/utils/unit-conversion';

export default function usePurchaseForm() {
  const supplierId = usePurchaseStore((s) => s.supplierId);
  const supplierName = usePurchaseStore((s) => s.supplierName);
  const supplierState = usePurchaseStore((s) => s.supplierState);
  const invoiceNo = usePurchaseStore((s) => s.invoiceNo);
  const invoiceDate = usePurchaseStore((s) => s.invoiceDate);
  const lineItems = usePurchaseStore((s) => s.lineItems);
  const paymentAmount = usePurchaseStore((s) => s.paymentAmount);
  const paymentMode = usePurchaseStore((s) => s.paymentMode);
  const notes = usePurchaseStore((s) => s.notes);
  const isSaving = usePurchaseStore((s) => s.isSaving);

  const linkedPoId = usePurchaseStore((s) => s.linkedPoId);
  const linkedPoNumber = usePurchaseStore((s) => s.linkedPoNumber);
  const billDiscountType = usePurchaseStore((s) => s.billDiscountType);
  const billDiscountValue = usePurchaseStore((s) => s.billDiscountValue);

  const setSupplier = usePurchaseStore((s) => s.setSupplier);
  const setLinkedPo = usePurchaseStore((s) => s.setLinkedPo);
  const setInvoiceNo = usePurchaseStore((s) => s.setInvoiceNo);
  const setInvoiceDate = usePurchaseStore((s) => s.setInvoiceDate);
  const addLineItem = usePurchaseStore((s) => s.addLineItem);
  const updateLineItem = usePurchaseStore((s) => s.updateLineItem);
  const removeLineItem = usePurchaseStore((s) => s.removeLineItem);
  const setPaymentAmount = usePurchaseStore((s) => s.setPaymentAmount);
  const setPaymentMode = usePurchaseStore((s) => s.setPaymentMode);
  const setNotes = usePurchaseStore((s) => s.setNotes);
  const setBillDiscount = usePurchaseStore((s) => s.setBillDiscount);
  const isOpeningStock = usePurchaseStore((s) => s.isOpeningStock);
  const setIsOpeningStock = usePurchaseStore((s) => s.setIsOpeningStock);
  const setSaving = usePurchaseStore((s) => s.setSaving);
  const resetForm = usePurchaseStore((s) => s.resetForm);

  const pharmacy = usePharmacyStore((s) => s.pharmacy);
  const pharmacyState = pharmacy?.state || '';

  // Compute totals from line items
  const totals = useMemo(() => {
    let subtotal = 0;
    let totalDiscount = 0;
    let totalCGST = 0;
    let totalSGST = 0;
    let totalIGST = 0;
    const gstSlabMap = {}; // slab% → taxableAmount (paise)

    for (const line of lineItems) {
      if (!line.medicineId || !line.purchaseRate || !line.qty) continue;

      const packSize = safePackSize(line);
      const unit = packSize > 1 ? (line.qtyUnit || 'strip') : 'piece';
      const { pieceQty } = toPieces(line.qty, line.purchaseRate, packSize, unit);

      const calc = calculateLineItem(
        line.purchaseRate,
        pieceQty,
        line.discountPercent || 0,
        line.gstPercent || 0,
        pharmacyState,
        supplierState
      );

      subtotal += calc.gross;
      totalDiscount += calc.discountAmount;
      totalCGST += calc.cgst;
      totalSGST += calc.sgst;
      totalIGST += calc.igst;

      // Accumulate taxable base per GST slab
      const slab = line.gstPercent || 0;
      if (slab > 0) {
        gstSlabMap[slab] = (gstSlabMap[slab] || 0) + calc.taxableAmount;
      }
    }

    // GST breakdown by slab (amounts in paise)
    const gstBreakdown = Object.entries(gstSlabMap)
      .sort(([a], [b]) => Number(a) - Number(b))
      .map(([slab, base]) => ({
        slab: Number(slab),
        base,
        amount: Math.round(base * Number(slab) / 100),
      }));

    const totalGST = totalCGST + totalSGST + totalIGST;
    const taxableTotal = subtotal - totalDiscount;
    const invoiceBeforeBillDisc = taxableTotal + totalGST;

    // Bill-level discount applied after per-item totals + GST
    const billDiscountAmount = billDiscountType === 'percent'
      ? Math.round(invoiceBeforeBillDisc * (billDiscountValue || 0) / 100)
      : Math.round((billDiscountValue || 0) * 100); // flat entered in rupees → paise

    const grandTotal = invoiceBeforeBillDisc - billDiscountAmount;

    let paymentStatus = 'unpaid';
    if (paymentAmount >= grandTotal && grandTotal > 0) paymentStatus = 'paid';
    else if (paymentAmount > 0) paymentStatus = 'partial';

    return {
      subtotal,
      totalDiscount,
      taxableTotal,
      totalCGST,
      totalSGST,
      totalIGST,
      totalGST,
      gstBreakdown,
      billDiscountAmount,
      grandTotal,
      paymentStatus,
    };
  }, [lineItems, paymentAmount, pharmacyState, supplierState, billDiscountType, billDiscountValue]);

  const loadPurchaseForEdit = useCallback(async (purchaseId) => {
    const data = await purchaseService.getPurchaseDetail(purchaseId);
    if (!data) throw new Error('Purchase not found');
    const { purchase, items } = data;

    resetForm();
    setSupplier(purchase.supplier_id, purchase.supplier_name || '', purchase.supplier_state || '');
    setInvoiceNo(purchase.invoice_no);
    setInvoiceDate(purchase.invoice_date);
    if (purchase.notes) setNotes(purchase.notes);
    if (purchase.payment_amount) setPaymentAmount(purchase.payment_amount);
    if (purchase.payment_mode) setPaymentMode(purchase.payment_mode);
    if (purchase.bill_discount_amount) {
      // Restore as flat (rupees) since original type is not stored
      setBillDiscount('flat', purchase.bill_discount_amount / 100);
    }

    for (const item of items) {
      const packSize = item.pack_size || 1;
      const qtyUnit = item.qty_unit || 'piece';
      const isStrip = packSize > 1 && qtyUnit !== 'piece';
      addLineItem({
        medicineId: item.medicine_id,
        medicineName: item.medicine_name || '',
        genericName: item.generic_name || '',
        hsnCode: item.hsn_code || '',
        packSize,
        qtyUnit,
        batchNo: item.batch_no,
        expiryDate: item.expiry_date || '',
        mfgDate: item.mfg_date || '',
        // original_qty is the strip qty the user entered; qty is pieces
        qty: item.original_qty != null ? item.original_qty : item.qty,
        freeQty: isStrip ? Math.round((item.free_qty || 0) / packSize) : (item.free_qty || 0),
        mrp: isStrip ? item.mrp * packSize : item.mrp,
        purchaseRate: item.purchase_rate,
        discountPercent: item.discount_percent || 0,
        gstPercent: item.gst_percent || 0,
      });
    }

    return data;
  }, [resetForm, setSupplier, setInvoiceNo, setInvoiceDate, setNotes, setPaymentAmount, setPaymentMode, setBillDiscount, addLineItem]);

  // purchaseId: pass when editing (update); omit when creating (insert)
  const savePurchase = useCallback(async (purchaseId) => {
    setSaving(true);
    try {
      // Recompute totals inline so savePurchase has the latest values even if
      // the memoised `totals` object hasn't flushed yet.
      let _subtotal = 0, _totalDiscount = 0, _totalCGST = 0, _totalSGST = 0, _totalIGST = 0;
      for (const line of lineItems) {
        if (!line.medicineId || !line.purchaseRate || !line.qty) continue;
        const packSize = safePackSize(line);
        const unit = packSize > 1 ? (line.qtyUnit || 'strip') : 'piece';
        const { pieceQty } = toPieces(line.qty, line.purchaseRate, packSize, unit);
        const calc = calculateLineItem(
          line.purchaseRate,
          pieceQty,
          line.discountPercent || 0,
          line.gstPercent || 0,
          pharmacyState,
          supplierState
        );
        _subtotal += calc.gross;
        _totalDiscount += calc.discountAmount;
        _totalCGST += calc.cgst;
        _totalSGST += calc.sgst;
        _totalIGST += calc.igst;
      }
      const _totalGST = _totalCGST + _totalSGST + _totalIGST;
      const _taxableTotal = _subtotal - _totalDiscount;
      const _invoiceBeforeBillDisc = _taxableTotal + _totalGST;
      const _billDiscountAmount = billDiscountType === 'percent'
        ? Math.round(_invoiceBeforeBillDisc * (billDiscountValue || 0) / 100)
        : Math.round((billDiscountValue || 0) * 100);
      const _grandTotal = _invoiceBeforeBillDisc - _billDiscountAmount;

      const headerData = {
        supplierId,
        supplierState,
        invoiceNo,
        invoiceDate,
        paymentAmount,
        paymentMode,
        notes,
        poId: linkedPoId || null,
        createdBy: null,
        isOpeningStock: isOpeningStock || false,
        billDiscountAmount: _billDiscountAmount,
        grandTotal: _grandTotal,
      };

      const items = lineItems.map((line) => {
        const packSize = safePackSize(line);
        const unit = packSize > 1 ? (line.qtyUnit || 'strip') : 'piece';
        const { pieceQty } = toPieces(line.qty, line.purchaseRate, packSize, unit);
        const { pieceQty: pieceFree } = toPieces(line.freeQty || 0, 0, packSize, unit);

        return {
          medicineId: line.medicineId,
          batchNo: line.batchNo,
          expiryDate: line.expiryDate,
          mfgDate: line.mfgDate || null,
          qty: pieceQty,
          freeQty: pieceFree,
          mrp: (() => {
            // MRP entered per-strip in UI — convert to per-piece like purchaseRate
            if (packSize > 1 && unit !== 'piece' && line.mrp > 0) {
              return Math.round(line.mrp / packSize);
            }
            return line.mrp;
          })(),
          purchaseRate: line.purchaseRate, // already per-piece (strip rate conversion in UI)
          sellingRate: line.sellingRate || 0, // per-piece paise from invoice; 0 = derive from MRP
          discountPercent: line.discountPercent || 0,
          gstPercent: line.gstPercent || 0,
          hsnCode: line.hsnCode || '',
          // Unit conversion metadata
          qtyUnit: unit,
          originalQty: line.qty,
          packSize,
        };
      });

      let result;
      if (purchaseId) {
        result = await purchaseService.updatePurchase(purchaseId, headerData, items, pharmacyState);
      } else {
        result = await purchaseService.createPurchase(headerData, items, pharmacyState);
        resetForm();
      }
      return result;
    } finally {
      setSaving(false);
    }
  }, [supplierId, supplierState, invoiceNo, invoiceDate, lineItems, paymentAmount, paymentMode, notes, linkedPoId, pharmacyState, billDiscountType, billDiscountValue, isOpeningStock, setSaving, resetForm]);

  return {
    // Form state
    supplierId,
    supplierName,
    supplierState,
    invoiceNo,
    invoiceDate,
    lineItems,
    paymentAmount,
    paymentMode,
    notes,
    isSaving,
    linkedPoId,
    linkedPoNumber,

    // Computed
    ...totals,

    // Bill discount
    billDiscountType,
    billDiscountValue,
    setBillDiscount,

    // Opening stock mode
    isOpeningStock,
    setIsOpeningStock,

    // Actions
    setSupplier,
    setLinkedPo,
    setInvoiceNo,
    setInvoiceDate,
    addLineItem,
    updateLineItem,
    removeLineItem,
    setPaymentAmount,
    setPaymentMode,
    setNotes,
    resetForm,
    loadPurchaseForEdit,
    savePurchase,
  };
}
