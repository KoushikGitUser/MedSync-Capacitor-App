import { useState, useEffect, useRef, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import salesService from '@/services/sales.service';

export default function PosMedicineSearch({ onAddMedicine }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [synonymMatch, setSynonymMatch] = useState(null);
  const [isOpen, setIsOpen] = useState(false);
  const wrapperRef = useRef(null);
  const inputRef = useRef(null);
  const timerRef = useRef(null);

  // Auto-focus on mount
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    function handleClickOutside(e) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const debouncedSearch = useCallback((searchQuery) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (!searchQuery || searchQuery.length < 1) {
      setResults([]);
      setSynonymMatch(null);
      return;
    }
    timerRef.current = setTimeout(async () => {
      try {
        const { medicines, synonymMatch: syn } = await salesService.searchMedicinesForPOS(searchQuery);
        setResults(medicines);
        setSynonymMatch(syn || null);
      } catch (err) {
        console.error('[PosMedicineSearch] Search error:', err);
        setResults([]);
        setSynonymMatch(null);
      }
    }, 300);
  }, []);

  const handleChange = (e) => {
    const val = e.target.value;
    setQuery(val);
    setIsOpen(true);
    debouncedSearch(val);
  };

  const handleSelect = (medicine) => {
    setQuery('');
    setResults([]);
    setSynonymMatch(null);
    setIsOpen(false);
    onAddMedicine(medicine);
    // Re-focus for next medicine
    inputRef.current?.focus();
  };

  const handleCreateNew = () => {
    setIsOpen(false);
    navigate(`/medicines/new?name=${encodeURIComponent(query)}&from=search`);
  };

  const showDropdown = isOpen && query.length >= 1;

  return (
    <div ref={wrapperRef} className="relative">
      <input
        ref={inputRef}
        type="text"
        value={query}
        onChange={handleChange}
        onFocus={() => query.length >= 1 && setIsOpen(true)}
        placeholder={t('pos.searchMedicine')}
        className="input-field text-sm"
      />

      {showDropdown && (
        <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-white border border-neutral-border rounded-lg shadow-lg max-h-56 overflow-y-auto">
          {synonymMatch && results.length > 0 && (
            <div className="px-3 py-1.5 bg-blue-50 text-xs text-blue-600 border-b border-blue-100">
              Showing results for &ldquo;{synonymMatch}&rdquo;
            </div>
          )}

          {results.map((med) => {
            const stock = med.total_stock ?? 0;
            const isOutOfStock = stock <= 0;

            return (
              <button
                key={med.id}
                type="button"
                onClick={() => !isOutOfStock && handleSelect(med)}
                disabled={isOutOfStock}
                className={`w-full text-left px-3 py-2 text-sm border-b border-neutral-border/50 last:border-0 ${
                  isOutOfStock ? 'opacity-50 cursor-not-allowed' : 'hover:bg-neutral-surface/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-neutral-text truncate">{med.name}</span>
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    {med.schedule_type && med.schedule_type !== 'NONE' && (
                      <span className="text-[10px] font-bold text-white bg-danger px-1 rounded">
                        {med.schedule_type}
                      </span>
                    )}
                    {isOutOfStock ? (
                      <span className="text-[10px] font-medium text-danger">{t('pos.outOfStock')}</span>
                    ) : (
                      <span className="text-[10px] text-neutral-muted">Stk: {stock}</span>
                    )}
                  </div>
                </div>
                {med.generic_name && (
                  <span className="text-xs text-neutral-muted">{med.generic_name}</span>
                )}
              </button>
            );
          })}

          {results.length === 0 && (
            <>
              <p className="text-xs text-neutral-muted px-3 py-2">
                No results for &ldquo;{query}&rdquo;
              </p>
              <button
                type="button"
                onClick={handleCreateNew}
                className="w-full text-left px-3 py-2 text-sm text-primary font-medium hover:bg-primary/5 border-t border-neutral-border/50 flex items-center gap-1.5"
              >
                <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                </svg>
                Add &ldquo;{query}&rdquo; as new medicine
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
