import { create } from 'zustand';
import { generateUUID } from '@/utils/uuid';

const usePosStore = create((set, get) => ({
  // ── Bill line items ──
  items: [],

  addItem: (item) => {
    const { items } = get();
    const existing = items.find(
      (i) => i.medicineId === item.medicineId && i.batchId === item.batchId
    );
    if (existing) {
      const newQty = Math.min(existing.qty + 1, existing.maxQty);
      set({
        items: items.map((i) =>
          i.lineId === existing.lineId ? { ...i, qty: newQty } : i
        ),
      });
    } else {
      set({ items: [...items, { ...item, lineId: generateUUID(), qty: 1 }] });
    }
  },

  removeItem: (lineId) => {
    set({ items: get().items.filter((i) => i.lineId !== lineId) });
  },

  updateItemQty: (lineId, qty) => {
    set({
      items: get().items.map((i) =>
        i.lineId === lineId ? { ...i, qty: Math.min(Math.max(1, qty), i.maxQty) } : i
      ),
    });
  },

  updateItemDiscount: (lineId, discountPercent) => {
    set({
      items: get().items.map((i) =>
        i.lineId === lineId ? { ...i, discountPercent } : i
      ),
    });
  },

  updateItemBatch: (lineId, batchData) => {
    set({
      items: get().items.map((i) =>
        i.lineId === lineId ? { ...i, ...batchData, qty: Math.min(i.qty, batchData.maxQty) } : i
      ),
    });
  },

  // ── Customer ──
  customerName: '',
  customerId: null,
  customerCreditLimit: 0,
  setCustomer: (name, id, creditLimit = 0) => set({ customerName: name, customerId: id, customerCreditLimit: creditLimit }),

  // ── Payment ──
  paymentMode: 'cash',
  setPaymentMode: (mode) => set({ paymentMode: mode }),

  // ── Bill-level discount ──
  billDiscountPercent: 0,
  setBillDiscountPercent: (pct) => set({ billDiscountPercent: Math.min(100, Math.max(0, pct)) }),

  // ── Notes ──
  notes: '',
  setNotes: (notes) => set({ notes }),

  // ── Schedule drug prescriber info ──
  prescriberName: '',
  prescriberAddress: '',
  prescriberRegNo: '',
  patientName: '',
  patientAddress: '',

  setPrescriberInfo: (info) =>
    set({
      prescriberName: info.prescriberName || '',
      prescriberAddress: info.prescriberAddress || '',
      prescriberRegNo: info.prescriberRegNo || '',
      patientName: info.patientName || '',
      patientAddress: info.patientAddress || '',
    }),

  // ── Saving state ──
  isSaving: false,
  setSaving: (isSaving) => set({ isSaving }),

  // ── Reset bill ──
  resetBill: () =>
    set({
      items: [],
      customerName: '',
      customerId: null,
      customerCreditLimit: 0,
      billDiscountPercent: 0,
      paymentMode: 'cash',
      notes: '',
      prescriberName: '',
      prescriberAddress: '',
      prescriberRegNo: '',
      patientName: '',
      patientAddress: '',
      isSaving: false,
    }),

  // ── Bill History state ──
  bills: [],
  totalBillCount: 0,
  billCurrentPage: 1,
  billTotalPages: 1,
  billSearchQuery: '',
  billActiveFilter: 'all',
  isBillsLoading: false,

  setBillSearchQuery: (q) => set({ billSearchQuery: q, billCurrentPage: 1 }),
  setBillActiveFilter: (f) => set({ billActiveFilter: f, billCurrentPage: 1 }),
  setBillPage: (p) => set({ billCurrentPage: p }),
  setBills: (bills, totalBillCount, billTotalPages) =>
    set({ bills, totalBillCount, billTotalPages }),
  setBillsLoading: (v) => set({ isBillsLoading: v }),
}));

export default usePosStore;
