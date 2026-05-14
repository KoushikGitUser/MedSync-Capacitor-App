import { useMemo, useCallback } from 'react';
import useSalesOrderStore from '@/stores/salesOrderStore';
import orderService from '@/services/order.service';

export default function useSalesOrderForm() {
  const partyId = useSalesOrderStore((s) => s.partyId);
  const partyName = useSalesOrderStore((s) => s.partyName);
  const partyState = useSalesOrderStore((s) => s.partyState);
  const orderDate = useSalesOrderStore((s) => s.orderDate);
  const expectedDelivery = useSalesOrderStore((s) => s.expectedDelivery);
  const salesmanId = useSalesOrderStore((s) => s.salesmanId);
  const lineItems = useSalesOrderStore((s) => s.lineItems);
  const notes = useSalesOrderStore((s) => s.notes);
  const isSaving = useSalesOrderStore((s) => s.isSaving);

  const setParty = useSalesOrderStore((s) => s.setParty);
  const setOrderDate = useSalesOrderStore((s) => s.setOrderDate);
  const setExpectedDelivery = useSalesOrderStore((s) => s.setExpectedDelivery);
  const setSalesmanId = useSalesOrderStore((s) => s.setSalesmanId);
  const addLineItem = useSalesOrderStore((s) => s.addLineItem);
  const updateLineItem = useSalesOrderStore((s) => s.updateLineItem);
  const removeLineItem = useSalesOrderStore((s) => s.removeLineItem);
  const setNotes = useSalesOrderStore((s) => s.setNotes);
  const setSaving = useSalesOrderStore((s) => s.setSaving);
  const resetForm = useSalesOrderStore((s) => s.resetForm);

  const totals = useMemo(() => {
    const grandTotal = lineItems.reduce((s, l) => s + (l.sellingRate || 0) * (l.qty || 0), 0);
    return { grandTotal };
  }, [lineItems]);

  const saveOrder = useCallback(async () => {
    setSaving(true);
    try {
      const items = lineItems.map((l) => ({
        medicineId: l.medicineId,
        medicineName: l.medicineName,
        qty: l.qty,
        sellingRate: l.sellingRate || 0,
        gstPercent: l.gstPercent || 0,
        totalAmount: (l.sellingRate || 0) * (l.qty || 0),
      }));
      const result = await orderService.createOrder(
        { partyId, orderDate, expectedDelivery, salesmanId, notes },
        items
      );
      resetForm();
      return result;
    } finally {
      setSaving(false);
    }
  }, [partyId, orderDate, expectedDelivery, salesmanId, lineItems, notes, setSaving, resetForm]);

  return {
    partyId, partyName, partyState, orderDate, expectedDelivery, salesmanId,
    lineItems, notes, isSaving, ...totals,
    setParty, setOrderDate, setExpectedDelivery, setSalesmanId,
    addLineItem, updateLineItem, removeLineItem, setNotes, resetForm, saveOrder,
  };
}
