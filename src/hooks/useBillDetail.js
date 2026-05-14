import { useState, useEffect, useCallback } from 'react';
import salesService from '@/services/sales.service';

export default function useBillDetail(id) {
  const [sale, setSale] = useState(null);
  const [items, setItems] = useState([]);
  const [isLoading, setIsLoading] = useState(!!id);

  const fetch = useCallback(async () => {
    if (!id) return;
    setIsLoading(true);
    try {
      const detail = await salesService.getSaleDetail(id);
      if (detail) {
        setSale(detail.sale);
        setItems(detail.items);
      }
    } catch (err) {
      console.error('[useBillDetail] Fetch error:', err);
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetch();
  }, [fetch]);

  return { sale, items, isLoading, refresh: fetch };
}
