import { useEffect, useCallback } from 'react';
import useMedicineStore from '@/stores/medicineStore';
import medicineService from '@/services/medicine.service';

export default function useMedicineDetail(medicineId) {
  const selectedMedicine = useMedicineStore((s) => s.selectedMedicine);
  const selectedBatches = useMedicineStore((s) => s.selectedBatches);
  const stockSummary = useMedicineStore((s) => s.stockSummary);
  const isLoading = useMedicineStore((s) => s.isLoading);
  const setSelectedMedicine = useMedicineStore((s) => s.setSelectedMedicine);
  const clearSelectedMedicine = useMedicineStore((s) => s.clearSelectedMedicine);
  const setLoading = useMedicineStore((s) => s.setLoading);

  const fetchDetail = useCallback(async () => {
    if (!medicineId) return;
    setLoading(true);
    try {
      const result = await medicineService.getMedicineDetail(medicineId);
      if (result) {
        setSelectedMedicine(result.medicine, result.batches, result.stockSummary);
      }
    } catch (err) {
      console.error('[useMedicineDetail] Fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, [medicineId, setSelectedMedicine, setLoading]);

  useEffect(() => {
    fetchDetail();
    return () => clearSelectedMedicine();
  }, [fetchDetail, clearSelectedMedicine]);

  return {
    medicine: selectedMedicine,
    batches: selectedBatches,
    stockSummary,
    isLoading,
    refresh: fetchDetail,
  };
}
