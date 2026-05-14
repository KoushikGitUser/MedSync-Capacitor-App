import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import BackButton from '@/components/common/BackButton';
import useToast from '@/hooks/useToast';
import partyService from '@/services/party.service';
import collectionService from '@/services/collection.service';
import { formatCurrency } from '@/utils/money';
import { formatDate } from '@/utils/date';
import CategoryBadge from '@/components/wholesale/CategoryBadge';

function InfoRow({ label, value }) {
  if (!value) return null;
  return (
    <div className="flex justify-between py-1.5 border-b border-neutral-border/50 last:border-0">
      <span className="text-xs text-neutral-muted">{label}</span>
      <span className="text-xs font-medium text-neutral-text">{value}</span>
    </div>
  );
}

const TABS = ['info', 'ledger'];

export default function PartyDetailPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [party, setParty] = useState(null);
  const [ledger, setLedger] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLedgerLoading, setIsLedgerLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('info');
  const [ledgerFrom, setLedgerFrom] = useState('');
  const [ledgerTo, setLedgerTo] = useState('');

  useEffect(() => {
    partyService.getPartyById(id).then((p) => {
      setParty(p);
      setIsLoading(false);
    });
  }, [id]);

  const fetchLedger = useCallback(() => {
    setIsLedgerLoading(true);
    collectionService.getPartyLedger(id, {
      dateFrom: ledgerFrom || undefined,
      dateTo: ledgerTo || undefined,
    }).then((rows) => {
      setLedger(rows || []);
      setIsLedgerLoading(false);
    }).catch(() => setIsLedgerLoading(false));
  }, [id, ledgerFrom, ledgerTo]);

  useEffect(() => {
    if (activeTab === 'ledger') {
      fetchLedger();
    }
  }, [activeTab, fetchLedger]);

  const handleDelete = async () => {
    if (!window.confirm(t('wholesale.deleteConfirmMsg', { name: party?.name }))) return;
    try {
      await partyService.deleteParty(id);
      showToast({ message: t('wholesale.partyDeleted'), type: 'success' });
      navigate('/wholesale/parties');
    } catch {
      showToast({ message: t('toast.saveFailed'), type: 'error' });
    }
  };

  if (isLoading) {
    return <div className="p-4 text-neutral-muted text-sm">{t('common.loading')}</div>;
  }

  if (!party) {
    return <div className="p-4 text-neutral-muted text-sm">{t('common.noData')}</div>;
  }

  return (
    <div className="p-4 pb-24">
      <BackButton className="mb-3" />

      {/* Header */}
      <div className="flex items-start justify-between mb-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-semibold text-neutral-text">{party.name}</h1>
            <CategoryBadge category={party.category} />
          </div>
          {party.drug_license_no && (
            <p className="text-xs text-neutral-muted mt-0.5">DL: {party.drug_license_no}</p>
          )}
        </div>
        <button
          onClick={() => navigate(`/wholesale/parties/${id}/edit`)}
          className="text-sm text-primary font-medium"
        >
          {t('common.edit')}
        </button>
      </div>

      {/* Outstanding */}
      {party.outstanding_amount > 0 && (
        <div className="card p-3 mb-4 bg-danger/5 border-danger/20">
          <p className="text-xs text-neutral-muted">Outstanding Amount</p>
          <p className="text-xl font-bold text-danger font-mono">{formatCurrency(party.outstanding_amount)}</p>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2 mb-4">
        {TABS.map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-1.5 rounded-full text-xs font-medium transition-colors ${
              activeTab === tab ? 'bg-primary text-white' : 'bg-neutral-100 text-neutral-muted'
            }`}
          >
            {t(`wholesale.tab_${tab}`)}
          </button>
        ))}
      </div>

      {/* Info Tab */}
      {activeTab === 'info' && (
        <div className="card p-3 mb-4">
          <h2 className="text-sm font-semibold text-neutral-text mb-2">{t('wholesale.partyDetail')}</h2>
          <InfoRow label="Contact Person" value={party.contact_person} />
          <InfoRow label={t('wholesale.phone')} value={party.phone} />
          <InfoRow label={t('wholesale.email')} value={party.email} />
          <InfoRow label={t('wholesale.gstin')} value={party.gstin} />
          <InfoRow label={t('wholesale.state')} value={party.state} />
          <InfoRow label={t('wholesale.address')} value={[party.address, party.city, party.pincode].filter(Boolean).join(', ')} />
          <InfoRow label={t('wholesale.creditLimit')} value={party.credit_limit > 0 ? formatCurrency(party.credit_limit) : null} />
          <InfoRow label={t('wholesale.creditDays')} value={party.credit_days ? `${party.credit_days} days` : null} />
        </div>
      )}

      {/* Ledger Tab */}
      {activeTab === 'ledger' && (
        <div className="mb-4">
          {/* Date range filter */}
          <div className="flex items-center gap-2 mb-3">
            <input
              type="date"
              value={ledgerFrom}
              onChange={(e) => setLedgerFrom(e.target.value)}
              className="input-field text-xs flex-1"
              placeholder="From"
            />
            <span className="text-xs text-neutral-muted">—</span>
            <input
              type="date"
              value={ledgerTo}
              onChange={(e) => setLedgerTo(e.target.value)}
              className="input-field text-xs flex-1"
              placeholder="To"
            />
            {(ledgerFrom || ledgerTo) && (
              <button
                onClick={() => { setLedgerFrom(''); setLedgerTo(''); }}
                className="text-xs text-primary font-medium whitespace-nowrap"
              >
                {t('common.clear')}
              </button>
            )}
          </div>
          {isLedgerLoading ? (
            <div className="text-xs text-neutral-muted py-4 text-center">{t('common.loading')}</div>
          ) : ledger.length === 0 ? (
            <div className="card p-6 text-center text-neutral-muted text-xs">{t('common.noData')}</div>
          ) : (
            <div className="card overflow-hidden">
              {/* Header */}
              <div className="grid grid-cols-4 gap-1 px-3 py-2 bg-neutral-50 border-b border-neutral-border/50 text-[10px] font-semibold text-neutral-muted">
                <span>Date</span>
                <span>Ref</span>
                <span className="text-right">Debit</span>
                <span className="text-right">Balance</span>
              </div>
              {ledger.map((row) => (
                <div
                  key={row.id}
                  onClick={() => (row.type === 'invoice' || row.type === 'credit_note') ? navigate(`/wholesale/invoices/${row.id}`) : null}
                  className={`grid grid-cols-4 gap-1 px-3 py-2 border-b border-neutral-border/50 last:border-0 text-[11px] ${row.type !== 'receipt' ? 'cursor-pointer hover:bg-neutral-surface/50' : ''}`}
                >
                  <span className="text-neutral-muted">{formatDate(row.entry_date)}</span>
                  <span className={`font-medium truncate ${row.type !== 'invoice' ? 'text-green-600' : 'text-neutral-text'}`}>
                    {row.ref_no || (row.type === 'receipt' ? 'Payment' : row.type === 'credit_note' ? 'Credit Note' : 'Invoice')}
                  </span>
                  <span className={`text-right font-mono ${row.type !== 'invoice' ? 'text-green-600' : ''}`}>
                    {row.type === 'invoice' ? formatCurrency(row.debit) : `-${formatCurrency(row.credit)}`}
                  </span>
                  <span className={`text-right font-mono font-semibold ${row.running_balance > 0 ? 'text-danger' : 'text-green-600'}`}>
                    {formatCurrency(Math.abs(row.running_balance))}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Actions */}
      <div className="flex gap-2">
        <button
          onClick={() => navigate(`/wholesale/invoices/new?partyId=${id}&partyName=${encodeURIComponent(party.name)}&partyState=${encodeURIComponent(party.state || '')}`)}
          className="btn-primary flex-1 text-sm"
        >
          + {t('wholesale.newInvoice')}
        </button>
        <button
          onClick={() => navigate(`/wholesale/receipts/new?partyId=${id}&partyName=${encodeURIComponent(party.name)}`)}
          className="flex-1 px-3 py-2.5 border border-primary rounded-lg text-sm font-medium text-primary bg-white"
        >
          {t('wholesale.recordPayment')}
        </button>
        <button
          onClick={handleDelete}
          className="btn-danger px-4 text-sm"
        >
          {t('common.delete')}
        </button>
      </div>
    </div>
  );
}
