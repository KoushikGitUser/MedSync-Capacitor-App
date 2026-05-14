import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { formatCurrency } from '@/utils/money';
import partyService from '@/services/party.service';

export default function PartySearchDropdown({ value, onSelect, returnTo }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [editingQuery, setEditingQuery] = useState(null);
  const [parties, setParties] = useState([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const wrapperRef = useRef(null);

  const displayQuery = editingQuery !== null ? editingQuery : (value || '');

  useEffect(() => {
    (async () => {
      const all = await partyService.getAllActiveParties();
      setParties(all);
      setIsLoaded(true);
    })();
  }, []);

  useEffect(() => {
    function handleClickOutside(e) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setIsOpen(false);
        setEditingQuery(null);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filtered = isLoaded
    ? parties.filter((p) => {
        if (!displayQuery) return true;
        const q = displayQuery.toLowerCase();
        return (
          p.name.toLowerCase().includes(q) ||
          (p.phone && p.phone.includes(q)) ||
          (p.drug_license_no && p.drug_license_no.toLowerCase().includes(q))
        );
      })
    : [];

  const handleSelect = (party) => {
    setEditingQuery(null);
    setIsOpen(false);
    onSelect(party.id, party.name, party.state, party.state_code);
  };

  return (
    <div ref={wrapperRef} className="relative">
      <label className="block text-xs font-medium text-neutral-text mb-1">
        {t('wholesale.parties')} <span className="text-danger">*</span>
      </label>
      <input
        type="text"
        value={displayQuery}
        onChange={(e) => {
          setEditingQuery(e.target.value);
          setIsOpen(true);
        }}
        onFocus={() => setIsOpen(true)}
        placeholder={t('wholesale.selectParty')}
        className="input-field text-sm"
      />

      {isOpen && (
        <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-white border border-neutral-border rounded-lg shadow-lg max-h-52 overflow-y-auto">
          {filtered.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => handleSelect(p)}
              className="w-full text-left px-3 py-2 hover:bg-neutral-surface/50 text-sm border-b border-neutral-border/50 last:border-0"
            >
              <div className="flex items-center justify-between">
                <span className="font-medium text-neutral-text">{p.name}</span>
                {p.outstanding_amount > 0 && (
                  <span className="text-xs text-danger font-mono">
                    {formatCurrency(p.outstanding_amount)}
                  </span>
                )}
              </div>
              <div className="flex gap-2 text-[11px] text-neutral-muted mt-0.5">
                {p.drug_license_no && <span>DL: {p.drug_license_no}</span>}
                {p.phone && <span>{p.phone}</span>}
              </div>
            </button>
          ))}
          {filtered.length === 0 && isLoaded && (
            <div className="px-3 py-2 text-sm text-neutral-muted">{t('wholesale.noResults')}</div>
          )}
          <button
            type="button"
            onClick={() =>
              navigate(`/wholesale/parties/new${returnTo ? `?returnTo=${encodeURIComponent(returnTo)}` : ''}`)
            }
            className="w-full text-left px-3 py-2 text-sm text-primary font-medium hover:bg-primary/5 border-t border-neutral-border"
          >
            + {t('wholesale.addParty')}
          </button>
        </div>
      )}
    </div>
  );
}
