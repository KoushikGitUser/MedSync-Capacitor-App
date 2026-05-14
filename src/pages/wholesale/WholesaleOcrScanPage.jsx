import { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import BackButton from '@/components/common/BackButton';
import useOcrWithFallback from '@/hooks/useOcrWithFallback';
import useToast from '@/hooks/useToast';
import medicineService from '@/services/medicine.service';
import { parseInvoice, fuzzyMatch } from '@/utils/invoice-parser';

const STEP_CAPTURE = 1;
const STEP_PROCESSING = 2;
const STEP_REVIEW = 3;

export default function WholesaleOcrScanPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { recognize, progress } = useOcrWithFallback();

  const fileInputRef = useRef(null);
  const galleryInputRef = useRef(null);

  const [step, setStep] = useState(STEP_CAPTURE);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [partyName, setPartyName] = useState('');
  const [items, setItems] = useState([]);

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    setStep(STEP_PROCESSING);

    try {
      const { medicines } = await medicineService.searchMedicines('', { page: 1, pageSize: 9999 });

      // recognize() tries Gemini first, falls back to Tesseract automatically
      const result = await recognize(file);

      let parsed;
      if (result.method === 'gemini') {
        // Gemini returns structured JSON directly
        parsed = result.parsed;
        if (!parsed.items) parsed.items = [];
      } else {
        // Tesseract returned raw text — run through invoice parser
        parsed = parseInvoice(result.rawText, medicines);
      }

      setPartyName(parsed.supplierName || '');

      const matched = parsed.items.map((item) => ({
        ...item,
        rate: item.sRate || item.rate || 0,
        matchedMedicine: fuzzyMatch(item.rawName, medicines),
      }));

      setItems(matched);
      setStep(STEP_REVIEW);

      if (matched.length === 0) {
        showToast({ message: t('wholesale.ocrNoItems'), type: 'info' });
      }
    } catch (err) {
      console.error('[WholesaleOcrScanPage] OCR error:', err);
      const msg = err?.message === 'GEMINI_KEY_MISSING'
        ? 'Add Gemini API key in Settings for accurate scanning'
        : err?.message === 'GEMINI_TIMEOUT'
        ? 'Gemini timed out — check your internet connection'
        : err?.message === 'GEMINI_RATE_LIMITED'
        ? 'Gemini rate limited — try again in a minute'
        : t('wholesale.ocrFailed');
      showToast({ message: msg, type: 'error' });
      setStep(STEP_CAPTURE);
    }
  };

  const handleRetake = () => {
    setStep(STEP_CAPTURE);
    setPreviewUrl(null);
    setItems([]);
    setPartyName('');
  };

  const handleUpdateItem = (index, field, value) => {
    setItems((prev) => prev.map((item, i) => (i === index ? { ...item, [field]: value } : item)));
  };

  const handleRemove = (index) => {
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const handleApply = () => {
    const matched = items.filter((item) => item.matchedMedicine);
    if (matched.length === 0) {
      showToast({ message: t('wholesale.ocrNoMatchedItems'), type: 'error' });
      return;
    }

    navigate('/wholesale/invoices/new', {
      state: {
        fromOcr: true,
        ocrData: {
          partyName,
          items: matched.map((item) => ({
            medicineId: item.matchedMedicine.id,
            medicineName: item.matchedMedicine.name,
            qty: item.qty,
            sellingRate: item.rate || 0,
          })),
        },
      },
    });
  };

  const matchedCount = items.filter((i) => i.matchedMedicine).length;
  const unmatchedCount = items.length - matchedCount;

  return (
    <div className="flex flex-col min-h-screen">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handleFileChange}
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileChange}
      />

      <div className="p-4 pb-2 flex-1">
        <BackButton className="mb-3" />

        <h1 className="text-lg font-semibold text-neutral-text mb-1">
          {t('wholesale.scanInvoice')}
        </h1>

        {/* Step progress */}
        <div className="flex items-center gap-1.5 mb-4">
          {[STEP_CAPTURE, STEP_PROCESSING, STEP_REVIEW].map((s) => (
            <div
              key={s}
              className={`flex-1 h-1 rounded-full transition-colors ${step >= s ? 'bg-primary' : 'bg-neutral-border'}`}
            />
          ))}
        </div>

        {/* Step 1: Capture */}
        {step === STEP_CAPTURE && (
          <div className="card p-8 flex flex-col items-center gap-4">
            <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center">
              <svg className="w-8 h-8 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0zM18.75 10.5h.008v.008h-.008V10.5z" />
              </svg>
            </div>
            <div className="text-center">
              <p className="text-sm font-medium text-neutral-text mb-1">{t('wholesale.ocrCapture')}</p>
              <p className="text-xs text-neutral-muted">{t('wholesale.ocrCaptureHint')}</p>
            </div>
            <div className="flex gap-3 w-full justify-center">
              <button
                onClick={() => fileInputRef.current?.click()}
                className="btn-primary text-sm px-6 py-2.5"
              >
                {t('wholesale.ocrOpenCamera')}
              </button>
              <button
                onClick={() => galleryInputRef.current?.click()}
                className="text-sm font-medium text-primary border border-primary rounded-xl px-6 py-2.5"
              >
                {t('wholesale.ocrUploadFile')}
              </button>
            </div>
          </div>
        )}

        {/* Step 2: Processing */}
        {step === STEP_PROCESSING && (
          <div className="flex flex-col items-center gap-4 pt-4">
            {previewUrl && (
              <img
                src={previewUrl}
                alt="Invoice preview"
                className="w-full max-w-xs rounded-xl object-cover shadow"
                style={{ maxHeight: '40vh' }}
              />
            )}
            <div className="w-full">
              <div className="flex justify-between text-xs text-neutral-muted mb-1.5">
                <span>{t('wholesale.ocrProcessing')}</span>
                <span>{progress}%</span>
              </div>
              <div className="h-2 bg-neutral-border rounded-full overflow-hidden">
                <div
                  className="h-full bg-primary rounded-full transition-all duration-300"
                  style={{ width: `${Math.max(progress, 5)}%` }}
                />
              </div>
            </div>
            <p className="text-xs text-neutral-muted text-center">{t('wholesale.ocrProcessingHint')}</p>
          </div>
        )}

        {/* Step 3: Review */}
        {step === STEP_REVIEW && (
          <div className="flex flex-col gap-4">
            {previewUrl && (
              <div className="flex items-center gap-3">
                <img
                  src={previewUrl}
                  alt="Invoice"
                  className="w-16 h-16 rounded-lg object-cover flex-shrink-0 border border-neutral-border"
                />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-neutral-text">{t('wholesale.ocrReview')}</p>
                  <p className="text-xs text-neutral-muted">
                    {items.length} {t('wholesale.ocrItemsFound')} · {matchedCount} {t('wholesale.ocrMatched')}
                    {unmatchedCount > 0 && (
                      <span className="text-warning"> · {unmatchedCount} {t('wholesale.ocrUnmatchedCount')}</span>
                    )}
                  </p>
                </div>
                <button
                  onClick={handleRetake}
                  className="ml-auto text-xs text-primary font-medium flex-shrink-0"
                >
                  {t('wholesale.ocrRetake')}
                </button>
              </div>
            )}

            {/* Party name from scan */}
            <div className="card p-3">
              <label className="block text-[10px] text-neutral-muted mb-0.5">
                {t('wholesale.ocrPartyName')}
              </label>
              <input
                type="text"
                value={partyName}
                onChange={(e) => setPartyName(e.target.value)}
                className="input-field text-sm"
                placeholder={t('wholesale.partyName')}
              />
            </div>

            {/* Line items */}
            {items.length === 0 ? (
              <div className="card p-6 flex flex-col items-center text-center gap-2">
                <p className="text-sm text-neutral-muted">{t('wholesale.ocrNoItems')}</p>
                <button onClick={handleRetake} className="text-sm text-primary font-medium">
                  {t('wholesale.ocrRetake')}
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <p className="text-xs font-semibold text-neutral-muted uppercase tracking-wide">
                  {t('purchases.lineItems')} ({items.length})
                </p>
                {items.map((item, index) => (
                  <div
                    key={index}
                    className={`card p-3 ${!item.matchedMedicine ? 'border border-warning/60' : ''}`}
                  >
                    <div className="flex items-start justify-between mb-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-[10px] text-neutral-muted mb-0.5">
                          {t('purchases.ocrRawName')}: <span className="italic">{item.rawName}</span>
                        </p>
                        {item.matchedMedicine ? (
                          <p className="text-sm font-medium text-success truncate">
                            {item.matchedMedicine.name}
                          </p>
                        ) : (
                          <p className="text-xs font-medium text-warning flex items-center gap-1">
                            <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
                            </svg>
                            {t('wholesale.ocrUnmatched')}
                          </p>
                        )}
                      </div>
                      <button
                        onClick={() => handleRemove(index)}
                        className="ml-2 text-xs text-danger font-medium flex-shrink-0 p-1"
                      >
                        {t('purchases.ocrDeleteRow')}
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] text-neutral-muted mb-0.5">{t('purchases.ocrQty')}</label>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={1}
                          value={item.qty}
                          onChange={(e) => handleUpdateItem(index, 'qty', parseInt(e.target.value) || 0)}
                          className="input-field text-xs py-1.5"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-neutral-muted mb-0.5">{t('wholesale.sellingRate')}</label>
                        <input
                          type="number"
                          inputMode="decimal"
                          min={0}
                          step="0.01"
                          value={item.rate}
                          onChange={(e) => handleUpdateItem(index, 'rate', parseFloat(e.target.value) || 0)}
                          className="input-field text-xs py-1.5"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Action bar */}
      {step === STEP_REVIEW && (
        <div className="flex gap-3 px-4 pt-3 pb-4 border-t border-neutral-border bg-white flex-shrink-0">
          <button
            type="button"
            onClick={handleRetake}
            className="flex-1 text-sm font-medium text-neutral-muted border border-neutral-border rounded-xl py-3"
          >
            {t('wholesale.ocrRetake')}
          </button>
          <button
            type="button"
            onClick={handleApply}
            disabled={matchedCount === 0}
            className="flex-1 btn-primary text-sm py-3 rounded-xl disabled:opacity-50"
          >
            {t('wholesale.ocrApply')} ({matchedCount})
          </button>
        </div>
      )}
    </div>
  );
}
