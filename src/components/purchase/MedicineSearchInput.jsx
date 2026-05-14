import { useState, useEffect, useRef, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import medicineService from '@/services/medicine.service';

export default function MedicineSearchInput({ value, onSelect }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  // null = not editing (show value prop), string = user is typing
  const [editingQuery, setEditingQuery] = useState(null);
  const [results, setResults] = useState([]);
  const [synonymMatch, setSynonymMatch] = useState(null);
  const [isOpen, setIsOpen] = useState(false);
  const wrapperRef = useRef(null);
  const timerRef = useRef(null);

  const displayQuery = editingQuery !== null ? editingQuery : (value || '');
  const isSearching = editingQuery !== null && editingQuery.length >= 2;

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

  const debouncedSearch = useCallback((searchQuery) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (!searchQuery || searchQuery.length < 2) {
      setResults([]);
      setSynonymMatch(null);
      return;
    }
    timerRef.current = setTimeout(async () => {
      try {
        const result = await medicineService.searchMedicines(searchQuery, { page: 1 });
        setResults(result.medicines.slice(0, 10));
        setSynonymMatch(result.synonymMatch || null);
      } catch (err) {
        console.error('[MedicineSearchInput] Search error:', err);
      }
    }, 300);
  }, []);

  const handleChange = (e) => {
    const val = e.target.value;
    setEditingQuery(val);
    setIsOpen(true);
    debouncedSearch(val);
  };

  const handleSelect = (med) => {
    setEditingQuery(null);
    setIsOpen(false);
    setSynonymMatch(null);
    onSelect({
      medicineId: med.id,
      medicineName: med.name,
      gstPercent: med.gst_percent ?? 12,
      genericName: med.generic_name || '',
      hsnCode: med.hsn_code || '',
      packSize: med.pack_size || 10,
    });
  };

  const handleCreateNew = () => {
    const name = editingQuery || '';
    setIsOpen(false);
    setEditingQuery(null);
    navigate(`/medicines/new?name=${encodeURIComponent(name)}&from=search`);
  };

  const showDropdown = isOpen && isSearching;

  return (
    <div ref={wrapperRef} className="relative">
      <input
        type="text"
        value={displayQuery}
        onChange={handleChange}
        onFocus={() => displayQuery.length >= 2 && setIsOpen(true)}
        placeholder={t('purchases.selectMedicine')}
        className={`input-field text-sm ${editingQuery === null && value ? 'font-semibold' : ''}`}
      />

      {showDropdown && (
        <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-white border border-neutral-border rounded-lg shadow-lg max-h-48 overflow-y-auto">
          {synonymMatch && results.length > 0 && (
            <div className="px-3 py-1.5 bg-blue-50 text-xs text-blue-600 border-b border-blue-100">
              Showing results for "{synonymMatch}"
            </div>
          )}

          {results.map((med) => (
            <button
              key={med.id}
              type="button"
              onClick={() => handleSelect(med)}
              className="w-full text-left px-3 py-2 hover:bg-neutral-surface/50 text-sm border-b border-neutral-border/50 last:border-0"
            >
              <div className="font-semibold text-neutral-text truncate">{med.name}</div>
              <div className="text-xs text-neutral-muted flex items-center gap-2">
                {(() => {
                  const valid = (v) => v && v !== 'NA' && v.trim() !== '';
                  const g = valid(med.generic_name) ? med.generic_name : valid(med.composition) ? med.composition : null;
                  return g ? <span className="truncate max-w-[200px]">{g}</span> : null;
                })()}
                <span className="flex-shrink-0">Stock: {med.total_stock ?? 0}</span>
              </div>
            </button>
          ))}

          {results.length === 0 && (
            <>
              <p className="text-xs text-neutral-muted px-3 py-2">
                No results for &ldquo;{editingQuery}&rdquo;
              </p>
              <button
                type="button"
                onClick={handleCreateNew}
                className="w-full text-left px-3 py-2 text-sm text-primary font-medium hover:bg-primary/5 border-t border-neutral-border/50 flex items-center gap-1.5"
              >
                <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                </svg>
                Add &ldquo;{editingQuery}&rdquo; as new medicine
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
