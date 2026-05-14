import { useState, useCallback } from 'react';
import inventoryService from '@/services/inventory.service';
import useAuthStore from '@/stores/authStore';

export default function useStockAdjustment() {
  const [selectedMedicine, setSelectedMedicineState] = useState(null);
  const [batches, setBatches] = useState([]);
  const [selectedBatch, setSelectedBatchState] = useState(null);
  const [newCount, setNewCount] = useState('');
  const [reason, setReason] = useState('');
  const [otherReason, setOtherReason] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isLoadingBatches, setIsLoadingBatches] = useState(false);

  const user = useAuthStore((s) => s.user);

  const selectMedicine = useCallback(async (med) => {
    const medicineId = med.medicineId || med.id;
    const medicineName = med.medicineName || med.name;

    setSelectedMedicineState({ id: medicineId, name: medicineName });
    setSelectedBatchState(null);
    setNewCount('');
    setReason('');
    setOtherReason('');
    setIsLoadingBatches(true);

    try {
      const result = await inventoryService.getBatchesForMedicine(medicineId);
      setBatches(result.filter((b) => b.is_active));
    } catch (err) {
      console.error('[useStockAdjustment] Load batches error:', err);
      setBatches([]);
    } finally {
      setIsLoadingBatches(false);
    }
  }, []);

  const selectBatch = useCallback((batch) => {
    setSelectedBatchState(batch);
    setNewCount(String(batch.stock_qty || 0));
    setReason('');
    setOtherReason('');
  }, []);

  const currentStock = selectedBatch?.stock_qty ?? 0;
  const parsedNewCount = parseInt(newCount) || 0;
  const difference = parsedNewCount - currentStock;

  const effectiveReason = reason === 'other' ? otherReason.trim() : reason;
  const canSave = selectedBatch && newCount !== '' && difference !== 0 && !!effectiveReason;

  const saveAdjustment = useCallback(async () => {
    if (!canSave || isSaving) return;

    setIsSaving(true);
    try {
      const result = await inventoryService.adjustStock(
        selectedBatch.id,
        parsedNewCount,
        effectiveReason,
        user?.id || 'system'
      );
      return result;
    } finally {
      setIsSaving(false);
    }
  }, [canSave, isSaving, selectedBatch, parsedNewCount, effectiveReason, user]);

  const resetForm = useCallback(() => {
    setSelectedMedicineState(null);
    setBatches([]);
    setSelectedBatchState(null);
    setNewCount('');
    setReason('');
    setOtherReason('');
  }, []);

  return {
    selectedMedicine,
    batches,
    selectedBatch,
    newCount,
    reason,
    otherReason,
    isSaving,
    isLoadingBatches,
    currentStock,
    difference,
    canSave,
    selectMedicine,
    selectBatch,
    setNewCount,
    setReason,
    setOtherReason,
    saveAdjustment,
    resetForm,
  };
}
