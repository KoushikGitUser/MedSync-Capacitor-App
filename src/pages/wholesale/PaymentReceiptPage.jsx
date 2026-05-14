import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import BackButton from '@/components/common/BackButton';
import useToast from '@/hooks/useToast';
import collectionService from '@/services/collection.service';
import partyService from '@/services/party.service';
import PartySearchDropdown from '@/components/wholesale/PartySearchDropdown';
import { formatCurrency } from '@/utils/money';
import { formatDate } from '@/utils/date';

const PAYMENT_MODES = ['cash', 'upi', 'cheque', 'neft'];

export default function PaymentReceiptPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { showToast } = useToast();

  const [partyId, setPartyId] = useState(searchParams.get('partyId') || '');
  const [partyName, setPartyName] = useState(searchParams.get('partyName') || '');
  const [receiptDate, setReceiptDate] = useState(new Date().toISOString().slice(0, 10));
  const [paymentMode, setPaymentMode] = useState('cash');
  const [referenceNo, setReferenceNo] = useState('');
  const [notes, setNotes] = useState('');
  const [unpaidInvoices, setUnpaidInvoices] = useState([]);
  const [allocations, setAllocations] = useState({});
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const loadUnpaid = useCallback(async (pid) => {
    if (!pid) return;
    setIsLoading(true);
    try {
      const invoices = await collectionService.getUnpaidInvoices(pid);
      setUnpaidInvoices(invoices);
      setAllocations({});
    } catch (err) {
      console.error('[PaymentReceiptPage] loadUnpaid:', err);
      showToast({ message: t('toast.loadFailed'), type: 'error' });
    } finally {
      setIsLoading(false);
    }
  }, [showToast, t]);

  useEffect(() => {
    if (partyId) loadUnpaid(partyId);
  }, [partyId, loadUnpaid]);

  const handlePartySelect = (id, name) => {
    setPartyId(id);
    setPartyName(name);
  };

  const handleAllocationChange = (invoiceId, value) => {
    const num = parseFloat(value) || 0;
    setAllocations((prev) => ({ ...prev, [invoiceId]: Math.round(num * 100) })); // convert rupees to paise
  };

  const totalAllocated = Object.values(allocations).reduce((s, v) => s + (v || 0), 0);

  const handleSave = async () => {
    if (!partyId) {
      showToast({ message: t('wholesale.partyRequired'), type: 'error' });
      return;
    }
    if (totalAllocated <= 0) {
      showToast({ message: 'Enter payment amount for at least one invoice', type: 'error' });
      return;
    }

    const allocationList = Object.entries(allocations)
      .filter(([, amt]) => amt > 0)
      .map(([invoice_id, amount]) => ({ invoice_id, amount }));

    setIsSaving(true);
    try {
      await collectionService.createReceipt({
        partyId,
        receiptDate,
        paymentMode,
        referenceNo,
        notes,
        allocations: allocationList,
      });
      showToast({ message: t('wholesale.receiptSaved'), type: 'success' });
      navigate(`/wholesale/parties/${partyId}`);
    } catch (err) {
      console.error('[PaymentReceiptPage]', err);
      showToast({ message: t('toast.saveFailed'), type: 'error' });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="p-4 pb-36">
      <BackButton className="mb-3" />

      <h1 className="text-lg font-semibold text-neutral-text mb-4">{t('wholesale.recordPayment')}</h1>

      {/* Party */}
      <div className="mb-3">
        <PartySearchDropdown value={partyName} onSelect={handlePartySelect} returnTo="/wholesale/receipts/new" />
      </div>

      {/* Date + Mode */}
      <div className="grid grid-cols-2 gap-3 mb-3">
        <div>
          <label className="block text-xs font-medium text-neutral-text mb-1">{t('wholesale.receiptDate')}</label>
          <input type="date" value={receiptDate} onChange={(e) => setReceiptDate(e.target.value)} className="input-field text-sm" />
        </div>
        <div>
          <label className="block text-xs font-medium text-neutral-text mb-1">{t('wholesale.referenceNo')}</label>
          <input type="text" value={referenceNo} onChange={(e) => setReferenceNo(e.target.value)} className="input-field text-sm" placeholder="Cheque/UTR No." />
        </div>
      </div>

      {/* Payment Mode */}
      <div className="mb-4">
        <p className="text-xs text-neutral-muted mb-1">{t('wholesale.paymentMode')}</p>
        <div className="flex gap-2">
          {PAYMENT_MODES.map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setPaymentMode(mode)}
              className={`flex-1 py-1.5 rounded text-xs font-medium border transition-colors ${
                paymentMode === mode ? 'bg-primary border-primary text-white' : 'border-neutral-border text-neutral-muted bg-white'
              }`}
            >
              {mode.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      {/* Unpaid Invoices */}
      {partyId && (
        <div className="mb-4">
          <h2 className="text-sm font-semibold text-neutral-text mb-2">{t('wholesale.allocatePayment')}</h2>
          {isLoading ? (
            <div className="text-xs text-neutral-muted">{t('common.loading')}</div>
          ) : unpaidInvoices.length === 0 ? (
            <div className="card p-4 text-center text-xs text-neutral-muted">{t('wholesale.noUnpaidInvoices')}</div>
          ) : (
            <div className="flex flex-col gap-2">
              {unpaidInvoices.map((inv) => (
                <div key={inv.id} className="card p-3">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-semibold text-neutral-text">{inv.local_invoice_no}</span>
                    <span className="text-xs text-neutral-muted">{formatDate(inv.invoice_date)}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex-1">
                      <p className="text-[10px] text-neutral-muted">Due: <span className="text-danger font-mono">{formatCurrency(inv.balance_due)}</span></p>
                    </div>
                    <div className="w-28">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        max={inv.balance_due / 100}
                        placeholder="₹ amount"
                        value={allocations[inv.id] ? allocations[inv.id] / 100 : ''}
                        onChange={(e) => handleAllocationChange(inv.id, e.target.value)}
                        className="input-field text-sm text-right py-1"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Notes */}
      <div className="mb-4">
        <label className="block text-xs font-medium text-neutral-text mb-1">Notes</label>
        <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} className="input-field text-sm" placeholder="Optional..." />
      </div>

      {/* Footer */}
      <div className="fixed bottom-16 left-0 right-0 bg-white border-t border-neutral-border p-3 flex items-center gap-3">
        <div>
          <p className="text-xs text-neutral-muted">{t('wholesale.totalPayment')}</p>
          <p className="text-base font-bold font-mono text-primary">{formatCurrency(totalAllocated)}</p>
        </div>
        <button
          onClick={handleSave}
          disabled={isSaving || totalAllocated <= 0}
          className="btn-primary flex-1 text-sm py-2.5 font-semibold"
        >
          {isSaving ? t('common.loading') : t('common.save')}
        </button>
      </div>
    </div>
  );
}
