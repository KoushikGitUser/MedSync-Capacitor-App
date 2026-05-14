import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import supplierService from '@/services/supplier.service';
import { CASH_SUPPLIER_ID } from '@/constants/defaultSupplier';

export default function SupplierSearchDropdown({ value, onSelect, returnTo, suggestName }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  // null = not editing (show value prop), string = user is typing
  const [editingQuery, setEditingQuery] = useState(null);
  const [suppliers, setSuppliers] = useState([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const wrapperRef = useRef(null);

  // When suggestName is provided and no supplier is selected yet, open dropdown with that name
  useEffect(() => {
    if (suggestName && !value) {
      setEditingQuery(suggestName);
      setIsOpen(true);
    }
  }, [suggestName, value]);

  const displayQuery = editingQuery !== null ? editingQuery : (value || '');

  useEffect(() => {
    (async () => {
      const all = await supplierService.getAllActiveSuppliers();
      // Pin "Cash / Local Purchase" as the first entry for quick one-tap selection
      const cash = all.find((s) => s.id === CASH_SUPPLIER_ID);
      const rest = all.filter((s) => s.id !== CASH_SUPPLIER_ID);
      setSuppliers(cash ? [cash, ...rest] : rest);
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
    ? suppliers.filter((s) => {
        if (!displayQuery) return true;
        const q = displayQuery.toLowerCase();
        return (
          s.name.toLowerCase().includes(q) ||
          (s.phone && s.phone.includes(q))
        );
      })
    : [];

  const handleSelect = (supplier) => {
    setEditingQuery(null);
    setIsOpen(false);
    onSelect(supplier.id, supplier.name, supplier.state);
  };

  return (
    <div ref={wrapperRef} className="relative">
      <label className="block text-xs font-medium text-neutral-text mb-1">
        {t('purchases.supplier')} <span className="text-danger">*</span>
      </label>
      <input
        type="text"
        value={displayQuery}
        onChange={(e) => {
          setEditingQuery(e.target.value);
          setIsOpen(true);
        }}
        onFocus={() => setIsOpen(true)}
        placeholder={t('purchases.selectSupplier')}
        className="input-field text-sm"
      />

      {isOpen && (
        <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-white border border-neutral-border rounded-lg shadow-lg max-h-48 overflow-y-auto">
          {filtered.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => handleSelect(s)}
              className="w-full text-left px-3 py-2 hover:bg-neutral-surface/50 text-sm border-b border-neutral-border/50 last:border-0"
            >
              <span className="font-medium text-neutral-text">{s.name}</span>
              {s.phone && (
                <span className="text-neutral-muted text-xs ml-2">{s.phone}</span>
              )}
            </button>
          ))}
          {filtered.length === 0 && isLoaded && (
            <div className="px-3 py-2 text-sm text-neutral-muted">{t('suppliers.noResults')}</div>
          )}
          {filtered.length === 0 && isLoaded && displayQuery && (
            <button
              type="button"
              onClick={async () => {
                try {
                  const created = await supplierService.createSupplier({ name: displayQuery.trim() });
                  handleSelect(created);
                } catch { /* ignore */ }
              }}
              className="w-full text-left px-3 py-2 text-sm text-success font-medium hover:bg-success/5 border-t border-neutral-border"
            >
              + Create &quot;{displayQuery.trim()}&quot;
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate(`/suppliers/new${returnTo ? `?returnTo=${encodeURIComponent(returnTo)}` : ''}`)}
            className="w-full text-left px-3 py-2 text-sm text-primary font-medium hover:bg-primary/5 border-t border-neutral-border"
          >
            + {t('suppliers.addNew')}
          </button>
        </div>
      )}
    </div>
  );
}
