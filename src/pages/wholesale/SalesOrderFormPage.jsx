import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import BackButton from '@/components/common/BackButton';
import useToast from '@/hooks/useToast';
import useSalesOrderForm from '@/hooks/useSalesOrderForm';
import PartySearchDropdown from '@/components/wholesale/PartySearchDropdown';
import { formatCurrency } from '@/utils/money';
import medicineService from '@/services/medicine.service';

export default function SalesOrderFormPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const {
    partyId, partyName, orderDate, expectedDelivery, salesmanId,
    lineItems, notes, isSaving, grandTotal,
    setParty, setOrderDate, setExpectedDelivery, setSalesmanId,
    addLineItem, updateLineItem, removeLineItem, setNotes, resetForm, saveOrder,
  } = useSalesOrderForm();

  const [medQuery, setMedQuery] = useState('');
  const [medResults, setMedResults] = useState([]);
  const [synonymMatch, setSynonymMatch] = useState(null);
  const medTimerRef = useRef(null);

  useEffect(() => { resetForm(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleMedSearch = useCallback((q) => {
    setMedQuery(q);
    if (medTimerRef.current) clearTimeout(medTimerRef.current);
    if (q.length < 2) { setMedResults([]); setSynonymMatch(null); return; }
    medTimerRef.current = setTimeout(async () => {
      try {
        const result = await medicineService.searchMedicines(q, { page: 1 });
        setMedResults(result.medicines.slice(0, 10));
        setSynonymMatch(result.synonymMatch || null);
      } catch (err) {
        console.error('[SalesOrderFormPage] med search:', err);
        setMedResults([]);
        setSynonymMatch(null);
      }
    }, 300);
  }, []);

  const handleAddMedicine = useCallback((med) => {
    setMedQuery('');
    setMedResults([]);
    addLineItem({
      medicineId: med.id,
      medicineName: med.name,
      gstPercent: med.gst_percent || 0,
      qty: 1,
      sellingRate: 0,
    });
  }, [addLineItem]);

  const validate = () => {
    if (!partyId) { showToast({ message: t('wholesale.partyRequired'), type: 'error' }); return false; }
    if (lineItems.length === 0) { showToast({ message: t('wholesale.addLine'), type: 'error' }); return false; }
    for (let i = 0; i < lineItems.length; i++) {
      if (!lineItems[i].qty || lineItems[i].qty <= 0) {
        showToast({ message: `Item #${i + 1}: Qty must be > 0`, type: 'error' }); return false;
      }
    }
    return true;
  };

  const handleSave = async () => {
    if (!validate()) return;
    try {
      const result = await saveOrder();
      showToast({ message: t('wholesale.orderSaved'), type: 'success' });
      navigate(`/wholesale/orders/${result.order.id}`, { replace: true });
    } catch (err) {
      console.error('[SalesOrderFormPage]', err);
      showToast({ message: t('toast.saveFailed'), type: 'error' });
    }
  };

  return (
    <div className="flex flex-col min-h-screen">
      <div className="p-4 pb-2 flex-1">
        <BackButton className="mb-3" />

        <h1 className="text-lg font-semibold text-neutral-text mb-3">{t('wholesale.newOrder')}</h1>

        <div className="flex flex-col gap-3 mb-4">
          <PartySearchDropdown value={partyName} onSelect={setParty} returnTo="/wholesale/orders/new" />

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-neutral-text mb-1">{t('wholesale.orderDate')}</label>
              <input type="date" value={orderDate} onChange={(e) => setOrderDate(e.target.value)} className="input-field text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-text mb-1">{t('wholesale.expectedDelivery')}</label>
              <input type="date" value={expectedDelivery} onChange={(e) => setExpectedDelivery(e.target.value)} className="input-field text-sm" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-neutral-text mb-1">Notes</label>
            <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} className="input-field text-sm" placeholder="Optional..." />
          </div>
        </div>

        {/* Medicine Search */}
        <div className="mb-3 relative">
          <input
            type="text"
            value={medQuery}
            onChange={(e) => handleMedSearch(e.target.value)}
            placeholder="Search medicine to add..."
            className="input-field text-sm"
          />
          {medQuery.length >= 2 && (
            <div className="mt-1 bg-white border border-neutral-border rounded-lg shadow max-h-48 overflow-y-auto z-40 relative">
              {synonymMatch && medResults.length > 0 && (
                <div className="px-3 py-1.5 bg-blue-50 text-xs text-blue-600 border-b border-blue-100">
                  Showing results for &ldquo;{synonymMatch}&rdquo;
                </div>
              )}
              {medResults.map((med) => (
                <button
                  key={med.id}
                  type="button"
                  onClick={() => handleAddMedicine(med)}
                  className="w-full text-left px-3 py-2 text-sm hover:bg-neutral-surface/50 border-b border-neutral-border/50 last:border-0"
                >
                  <span className="font-semibold text-neutral-text">{med.name}</span>
                  {med.generic_name && <span className="text-neutral-muted text-xs ml-2">{med.generic_name}</span>}
                </button>
              ))}
              {medResults.length === 0 && (
                <>
                  <p className="text-xs text-neutral-muted px-3 py-2">
                    No results for &ldquo;{medQuery}&rdquo;
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate(`/medicines/new?name=${encodeURIComponent(medQuery)}&from=search`)}
                    className="w-full text-left px-3 py-2 text-sm text-primary font-medium hover:bg-primary/5 border-t border-neutral-border/50 flex items-center gap-1.5"
                  >
                    <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                    </svg>
                    Add &ldquo;{medQuery}&rdquo; as new medicine
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Line Items */}
        <h2 className="text-sm font-semibold text-neutral-text mb-2">Items ({lineItems.length})</h2>
        <div className="flex flex-col gap-2 mb-32">
          {lineItems.map((item, index) => (
            <div key={index} className="card p-3">
              <div className="flex items-start justify-between mb-2">
                <div>
                  <p className="text-sm font-semibold text-neutral-text">{item.medicineName}</p>
                  <p className="text-[10px] text-neutral-muted">GST: {item.gstPercent}%</p>
                </div>
                <button onClick={() => removeLineItem(index)} className="text-danger text-xs px-2">Remove</button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] text-neutral-muted mb-0.5">Qty</label>
                  <input
                    type="number"
                    min="1"
                    value={item.qty}
                    onChange={(e) => updateLineItem(index, { qty: parseInt(e.target.value) || 1 })}
                    className="input-field text-sm py-1"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-neutral-muted mb-0.5">Rate (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={item.sellingRate ? (item.sellingRate / 100) : ''}
                    onChange={(e) => updateLineItem(index, { sellingRate: (parseFloat(e.target.value) || 0) * 100 })}
                    className="input-field text-sm py-1"
                    placeholder="0.00"
                  />
                </div>
              </div>
            </div>
          ))}
          {lineItems.length === 0 && (
            <div className="card p-6 flex flex-col items-center justify-center text-neutral-muted">
              <svg className="w-8 h-8 mb-1" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
              </svg>
              <span className="text-sm">Search and add medicines above</span>
            </div>
          )}
        </div>
      </div>

      {/* Footer */}
      <div className="sticky bottom-0 left-0 right-0 bg-white border-t border-neutral-border p-3 flex items-center gap-3 shadow-lg">
        <div>
          <p className="text-xs text-neutral-muted">{t('wholesale.grandTotal')}</p>
          <p className="text-base font-bold font-mono text-neutral-text">{formatCurrency(grandTotal)}</p>
        </div>
        <button
          type="button"
          onClick={handleSave}
          disabled={isSaving || lineItems.length === 0}
          className="btn-primary flex-1 text-sm font-semibold py-2.5"
        >
          {isSaving ? t('common.loading') : t('common.save')}
        </button>
      </div>
    </div>
  );
}
