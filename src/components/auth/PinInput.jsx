import { useRef, useEffect } from 'react';

export default function PinInput({
  length = 4,
  value = '',
  onChange,
  onComplete,
  error,
  disabled = false,
  autoFocus = true,
}) {
  const inputRefs = useRef([]);

  useEffect(() => {
    if (autoFocus && inputRefs.current[0]) {
      inputRefs.current[0].focus();
    }
  }, [autoFocus]);

  const digits = value.split('').concat(Array(length).fill('')).slice(0, length);

  const focusInput = (index) => {
    if (index >= 0 && index < length && inputRefs.current[index]) {
      inputRefs.current[index].focus();
    }
  };

  const handleChange = (e, index) => {
    const char = e.target.value;
    if (char && !/^\d$/.test(char)) return;

    const newDigits = [...digits];
    newDigits[index] = char;
    const newValue = newDigits.join('').replace(/\s/g, '');
    onChange?.(newValue);

    if (char && index < length - 1) {
      focusInput(index + 1);
    }

    if (newValue.length === length) {
      onComplete?.(newValue);
    }
  };

  const handleKeyDown = (e, index) => {
    if (e.key === 'Backspace') {
      if (!digits[index] && index > 0) {
        const newDigits = [...digits];
        newDigits[index - 1] = '';
        onChange?.(newDigits.join('').replace(/\s/g, ''));
        focusInput(index - 1);
        e.preventDefault();
      }
    } else if (e.key === 'ArrowLeft') {
      focusInput(index - 1);
    } else if (e.key === 'ArrowRight') {
      focusInput(index + 1);
    }
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, length);
    if (pasted) {
      onChange?.(pasted);
      focusInput(Math.min(pasted.length, length - 1));
      if (pasted.length === length) {
        onComplete?.(pasted);
      }
    }
  };

  return (
    <div>
      <div className="flex gap-3 justify-center">
        {Array.from({ length }).map((_, i) => (
          <input
            key={i}
            ref={(el) => (inputRefs.current[i] = el)}
            type="tel"
            inputMode="numeric"
            maxLength={1}
            value={digits[i] ? '\u2022' : ''}
            onChange={(e) => handleChange(e, i)}
            onKeyDown={(e) => handleKeyDown(e, i)}
            onPaste={i === 0 ? handlePaste : undefined}
            onFocus={(e) => e.target.select()}
            disabled={disabled}
            className={`w-14 h-14 text-center text-2xl font-mono rounded-lg border-2 outline-none transition-colors ${
              error
                ? 'border-danger'
                : 'border-neutral-border focus:border-primary'
            } ${disabled ? 'opacity-50 cursor-not-allowed bg-neutral-surface' : 'bg-white'}`}
          />
        ))}
      </div>
      {error && (
        <p className="text-danger text-sm text-center mt-2">{error}</p>
      )}
    </div>
  );
}
