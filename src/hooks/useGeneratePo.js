import { useState, useEffect, useCallback } from 'react';
import inventoryService from '@/services/inventory.service';
import useAuthStore from '@/stores/authStore';

export default function useGeneratePo() {
  // suggestions = all low-stock medicines (for the picker)
  const [suggestions, setSuggestions] = useState([]);
  const [isLoadingSuggestions, setIsLoadingSuggestions] = useState(true);
  const [supplierId, setSupplierId] = useState(null);
  const [supplierName, setSupplierName] = useState('');
  const [notes, setNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const user = useAuthStore((s) => s.user);

  useEffect(() => {
    (async () => {
      try {
        const lowStock = await inventoryService.getLowStockMedicines();
        const items = lowStock.map((item) => {
          const minQty = item.min_stock_qty || 10;
          const suggestedQty = item.auto_order_qty || Math.max(minQty * 2 - item.current_stock, 1);
          return {
            medicineId: item.medicine_id,
            name: item.name,
            manufacturer: item.manufacturer || '',
            currentStock: item.current_stock,
            minStockQty: minQty,
            suggestedQty,
            lastPurchaseRate: item.last_purchase_rate || 0,
          };
        });
        setSuggestions(items);
      } catch (err) {
        console.error('[useGeneratePo] Load error:', err);
      } finally {
        setIsLoadingSuggestions(false);
      }
    })();
  }, []);

  const selectSupplier = useCallback((id, name) => {
    setSupplierId(id);
    setSupplierName(name);
  }, []);

  // orderItems = final list the page has built; hook just saves them
  const createPo = useCallback(async (orderItems) => {
    if (!supplierId || !orderItems.length || isSaving) return;
    setIsSaving(true);
    try {
      const result = await inventoryService.createPurchaseOrder(
        supplierId,
        orderItems,
        notes,
        user?.id || 'system'
      );
      return result;
    } finally {
      setIsSaving(false);
    }
  }, [isSaving, supplierId, notes, user]);

  return {
    suggestions,
    isLoadingSuggestions,
    supplierId,
    supplierName,
    notes,
    isSaving,
    selectSupplier,
    setNotes,
    createPo,
  };
}
