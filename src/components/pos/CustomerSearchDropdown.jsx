import { useState, useEffect, useRef, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import salesService from '@/services/sales.service';

export default function CustomerSearchDropdown({ value, onSelect }) {
  const { t } = useTranslation();
  const [editingQuery, setEditingQuery] = useState(null);
  const [results, setResults] = useState([]);
  const [isOpen, setIsOpen] = useState(false);
  const [showNewForm, setShowNewForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const wrapperRef = useRef(null);
  const timerRef = useRef(null);

  const displayQuery = editingQuery !== null ? editingQuery : (value || '');

  useEffect(() => {
    function handleClickOutside(e) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setIsOpen(false);
        setEditingQuery(null);
        setShowNewForm(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const debouncedSearch = useCallback((searchQuery) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (!searchQuery || searchQuery.length < 2) {
      setResults([]);
      return;
    }
    timerRef.current = setTimeout(async () => {
      try {
        const customers = await salesService.searchCustomers(searchQuery);
        setResults(customers);
      } catch (err) {
        console.error('[CustomerSearchDropdown] Search error:', err);
      }
    }, 300);
  }, []);

  const handleChange = (e) => {
    const val = e.target.value;
    setEditingQuery(val);
    setIsOpen(true);
    setShowNewForm(false);
    debouncedSearch(val);
  };

  const handleSelectWalkIn = () => {
    setEditingQuery(null);
    setIsOpen(false);
    onSelect('', null);
  };

  const handleSelectCustomer = (customer) => {
    setEditingQuery(null);
    setIsOpen(false);
    onSelect(customer.name, customer.id, customer.credit_limit || 0);
  };

  const handleCreateCustomer = async () => {
    if (!newName.trim()) return;
    try {
      const customer = await salesService.createCustomer({
        name: newName.trim(),
        phone: newPhone.trim() || null,
      });
      setShowNewForm(false);
      setEditingQuery(null);
      setIsOpen(false);
      setNewName('');
      setNewPhone('');
      onSelect(customer.name, customer.id, customer.credit_limit || 0);
    } catch (err) {
      console.error('[CustomerSearchDropdown] Create error:', err);
    }
  };

  return (
    <div ref={wrapperRef} className="relative">
      <div className="flex items-center gap-2">
        <span className="text-xs font-medium text-neutral-muted whitespace-nowrap">
          {t('pos.customer')}:
        </span>
        <input
          type="text"
          value={displayQuery}
          onChange={handleChange}
          onFocus={() => setIsOpen(true)}
          placeholder={t('pos.walkIn')}
          className="input-field text-sm flex-1"
        />
      </div>

      {isOpen && (
        <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-white border border-neutral-border rounded-lg shadow-lg max-h-48 overflow-y-auto">
          {/* Walk-in option (always first) */}
          <button
            type="button"
            onClick={handleSelectWalkIn}
            className="w-full text-left px-3 py-2 hover:bg-neutral-surface/50 text-sm border-b border-neutral-border/50"
          >
            <span className="text-neutral-muted">{t('pos.walkIn')}</span>
          </button>

          {/* Search results */}
          {results.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => handleSelectCustomer(c)}
              className="w-full text-left px-3 py-2 hover:bg-neutral-surface/50 text-sm border-b border-neutral-border/50 last:border-0"
            >
              <span className="font-medium text-neutral-text">{c.name}</span>
              {c.phone && (
                <span className="text-neutral-muted text-xs ml-2">{c.phone}</span>
              )}
            </button>
          ))}

          {/* Add new customer */}
          {!showNewForm ? (
            <button
              type="button"
              onClick={() => setShowNewForm(true)}
              className="w-full text-left px-3 py-2 text-sm text-primary font-medium hover:bg-primary/5 border-t border-neutral-border"
            >
              + {t('pos.addCustomer')}
            </button>
          ) : (
            <div className="px-3 py-2 flex flex-col gap-1.5 border-t border-neutral-border">
              <span className="text-xs font-medium text-neutral-text">{t('pos.newCustomer')}</span>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={t('pos.customer')}
                className="input-field text-xs"
                autoFocus
              />
              <input
                type="tel"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                placeholder={t('pos.customerPhone')}
                className="input-field text-xs"
              />
              <button
                type="button"
                onClick={handleCreateCustomer}
                disabled={!newName.trim()}
                className="btn-primary text-xs py-1.5 disabled:opacity-50"
              >
                {t('common.save')}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
