import { useState, useEffect } from 'react';
import { paiseToRupee, rupeeToPaise } from '@/utils/money';

export default function CurrencyInput({ value = 0, onChange, label, required = false, disabled = false }) {
  const [displayValue, setDisplayValue] = useState('');

  useEffect(() => {
    setDisplayValue(value ? paiseToRupee(value).toFixed(2) : '');
  }, [value]);

  const handleChange = (e) => {
    const raw = e.target.value;
    // Allow only numbers and one decimal point
    if (raw !== '' && !/^\d*\.?\d{0,2}$/.test(raw)) return;
    setDisplayValue(raw);
  };

  const handleBlur = () => {
    if (!displayValue || displayValue === '.') {
      setDisplayValue('');
      onChange?.(0);
      return;
    }
    const rupees = parseFloat(displayValue) || 0;
    const paise = rupeeToPaise(rupees);
    setDisplayValue(paiseToRupee(paise).toFixed(2));
    onChange?.(paise);
  };

  return (
    <div>
      {label && (
        <label className="block text-sm font-medium text-neutral-text mb-1">
          {label}
          {required && <span className="text-danger ml-0.5">*</span>}
        </label>
      )}
      <div className="relative">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-muted font-mono">
          ₹
        </span>
        <input
          type="text"
          inputMode="decimal"
          value={displayValue}
          onChange={handleChange}
          onBlur={handleBlur}
          placeholder="0.00"
          disabled={disabled}
          className={`input-field pl-8 font-mono text-right ${disabled ? 'opacity-50 cursor-not-allowed bg-neutral-surface' : ''}`}
        />
      </div>
    </div>
  );
}
