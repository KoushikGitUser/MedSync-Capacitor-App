import { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import BackButton from '@/components/common/BackButton';
import useOcrWithFallback from '@/hooks/useOcrWithFallback';
import { verifyItems, getGeminiApiKey } from '@/hooks/useGeminiOcr';
import useToast from '@/hooks/useToast';
import medicineService from '@/services/medicine.service';
import supplierService from '@/services/supplier.service';
import { parseInvoice, fuzzyMatch } from '@/utils/invoice-parser';
import OcrLineItemCard from '@/components/purchase/OcrLineItemCard';
import { gstRateFromHsn } from '@/utils/hsn-gst-lookup';

// Steps
const STEP_CAPTURE = 1;
const STEP_PROCESSING = 2;
const STEP_REVIEW = 3;

// Rotating loader messages to keep user engaged
const LOADER_MESSAGES = [
  'Reading invoice details...',
  'Detecting medicine names...',
  'Extracting batch numbers...',
  'Parsing quantities & prices...',
  'Matching with your inventory...',
  'Identifying HSN codes...',
  'Verifying totals with invoice...',
  'Cross-checking line items...',
  'Almost done, finalising data...',
];

export default function PurchaseOcrScanPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { recognize, progress, method: ocrMethod } = useOcrWithFallback();

  const fileInputRef = useRef(null);
  const cancelledRef = useRef(false);

  const [step, setStep] = useState(STEP_CAPTURE);
  const [previewUrl, setPreviewUrl] = useState(null);

  // Parsed + editable header fields
  const [supplierName, setSupplierName] = useState('');
  const [invoiceNo, setInvoiceNo] = useState('');
  const [invoiceDate, setInvoiceDate] = useState('');

  // Parsed + editable line items
  const [items, setItems] = useState([]);

  // Invoice printed total (from Gemini) & verification state
  const [invoiceTotal, setInvoiceTotal] = useState(0);
  const [verifyStatus, setVerifyStatus] = useState(null); // null | 'matched' | 'mismatch'
  const [isRechecking, setIsRechecking] = useState(false);
  // Keep base64 for manual re-check — set after each successful scan
  const lastBase64Ref = useRef(null);

  // Rotating loader message
  const [loaderMsgIndex, setLoaderMsgIndex] = useState(0);
  useEffect(() => {
    if (step !== STEP_PROCESSING) return;
    setLoaderMsgIndex(0);
    const interval = setInterval(() => {
      setLoaderMsgIndex((prev) => (prev + 1) % LOADER_MESSAGES.length);
    }, 2500);
    return () => clearInterval(interval);
  }, [step]);


  // NOTE: No auto-open on mount — programmatic .click() on file inputs
  // is blocked by WKWebView unless triggered directly from a user gesture.

  // Compute GST-inclusive total from items array (matches invoice grand total format)
  const calcItemsTotal = (itemsList) =>
    itemsList.reduce((s, i) => {
      const gross = (i.qty || 0) * (i.rate || 0);
      const disc = gross * (i.discountPercent || 0) / 100;
      const taxable = gross - disc;
      const gst = taxable * (i.gstPercent || 0) / 100;
      return s + taxable + gst;
    }, 0);

  // Tolerance for total matching.
  // ₹50 because invoice grand total often includes complex GST/freight/round-off
  // that we don't reconstruct from qty×rate alone — verification fires only on
  // large discrepancies where OCR likely mis-read a value.
  const MATCH_TOLERANCE = 50;

  const openFilePicker = () => {
    // Reset value before opening so onChange fires even for the same file
    if (fileInputRef.current) fileInputRef.current.value = '';
    fileInputRef.current?.click();
  };

  const handleCancel = useCallback(() => {
    cancelledRef.current = true;
    navigate(-1);
  }, [navigate]);

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    cancelledRef.current = false;

    // Show preview
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    setStep(STEP_PROCESSING);
    setVerifyStatus(null);
    lastBase64Ref.current = null;

    try {
      // Load medicines for fuzzy matching
      const { medicines } = await medicineService.searchMedicines('', { page: 1, pageSize: 9999 });
      if (cancelledRef.current) return;

      // recognize() tries Gemini first, falls back to Tesseract automatically
      const result = await recognize(file);
      if (cancelledRef.current) return;

      let parsed;

      if (result.method === 'gemini') {
        // Gemini returns structured JSON directly
        parsed = result.parsed;
        if (!parsed.items) parsed.items = [];
      } else {
        // Tesseract returned raw text — run through invoice parser
        parsed = parseInvoice(result.rawText, medicines);

        // Try supplier aliases if available
        try {
          const allSuppliers = await supplierService.getAllActiveSuppliers();
          const detectedName = (parsed.supplierName || '').toLowerCase();
          const matchedSupplier = detectedName
            ? allSuppliers.find((s) => {
                const sn = s.name.toLowerCase();
                return sn.includes(detectedName.slice(0, 6)) || detectedName.includes(sn.slice(0, 6));
              })
            : null;
          if (matchedSupplier?.ocr_template) {
            const tmpl = JSON.parse(matchedSupplier.ocr_template);
            const aliases = {};
            for (const key of Object.keys(tmpl)) {
              if (tmpl[key]) aliases[key] = tmpl[key].split(',').map((v) => v.trim()).filter(Boolean);
            }
            if (Object.keys(aliases).length > 0) {
              parsed = parseInvoice(result.rawText, medicines, aliases);
            }
          }
        } catch { /* ignore */ }
      }

      setSupplierName(parsed.supplierName || '');
      setInvoiceNo(parsed.invoiceNo || '');
      setInvoiceDate(parsed.invoiceDate || '');

      const invTotal = parsed.grandTotal || 0;
      setInvoiceTotal(invTotal);

      // Fuzzy-match each item against medicine DB and resolve GST%
      let matched = parsed.items.map((item) => {
        const med = fuzzyMatch(item.rawName, medicines);
        // GST priority: OCR-extracted → HSN lookup → medicine DB → default 12
        const gstPercent = item.gstPercent > 0
          ? item.gstPercent
          : (gstRateFromHsn(item.hsnCode) !== null
            ? gstRateFromHsn(item.hsnCode)
            : (med?.gst_percent ?? 12));
        return { ...item, matchedMedicine: med, gstPercent };
      });

      // ── Compare totals (no automatic second Gemini call — use manual Re-check button) ──
      if (invTotal > 0) {
        const ourTotal = calcItemsTotal(matched);
        setVerifyStatus(Math.abs(ourTotal - invTotal) <= MATCH_TOLERANCE ? 'matched' : 'mismatch');
      }

      // Store base64 for manual re-check
      if (result.base64) lastBase64Ref.current = result.base64;

      setItems(matched);
      setStep(STEP_REVIEW);

      if (matched.length === 0) {
        showToast({ message: t('purchases.ocrNoItems'), type: 'info' });
      }
    } catch (err) {
      console.error('[PurchaseOcrScanPage] OCR error:', err?.message, err);
      if (err.message === 'GEMINI_RATE_LIMITED') {
        showToast({ message: 'Daily scan limit reached — please contact your administrator or try again tomorrow.', type: 'error', duration: 6000 });
      } else if (err.message === 'GEMINI_TIMEOUT') {
        showToast({ message: 'Scan timed out — please try again.', type: 'error' });
      } else {
        showToast({ message: t('purchases.ocrFailed'), type: 'error' });
      }
      setStep(STEP_CAPTURE);
    }
  };

  const handleRecheck = async () => {
    const base64 = lastBase64Ref.current;
    if (!base64 || isRechecking) return;
    setIsRechecking(true);
    try {
      const { medicines } = await medicineService.searchMedicines('', { page: 1, pageSize: 9999 });
      const ourTotal = calcItemsTotal(items);
      const corrected = await verifyItems(
        base64,
        items.map(({ matchedMedicine, _corrected, _flagged, ...rest }) => rest),
        invoiceTotal,
        ourTotal
      );
      if (corrected?.items?.length > 0) {
        const updated = corrected.items.map((cItem) => ({
          ...cItem,
          matchedMedicine: fuzzyMatch(cItem.rawName, medicines),
          _corrected: cItem.corrected === true,
        }));
        setItems(updated);
        const newTotal = calcItemsTotal(updated);
        setVerifyStatus(Math.abs(newTotal - invoiceTotal) <= MATCH_TOLERANCE ? 'matched' : 'mismatch');
      }
    } catch (err) {
      if (err.message === 'GEMINI_RATE_LIMITED') {
        showToast({ message: 'Scan limit reached — please wait 1–2 minutes and try again.', type: 'error' });
      } else {
        showToast({ message: 'Re-check failed — try again.', type: 'error' });
      }
    } finally {
      setIsRechecking(false);
    }
  };

  const handleRetake = () => {
    setStep(STEP_CAPTURE);
    setPreviewUrl(null);
    setItems([]);
    setSupplierName('');
    setInvoiceNo('');
    setInvoiceDate('');
    setInvoiceTotal(0);
    setVerifyStatus(null);
    lastBase64Ref.current = null;
    setTimeout(() => openFilePicker(), 100);
  };

  const handleUpdateItem = (index, field, value) => {
    setItems((prev) =>
      prev.map((item, i) => (i === index ? { ...item, [field]: value } : item))
    );
  };

  const handleRemoveItem = (index) => {
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const [isApplying, setIsApplying] = useState(false);
  const [viewMode, setViewMode] = useState('table'); // 'card' | 'table'

  const handleApply = async () => {
    if (items.length === 0) {
      showToast({ message: t('purchases.ocrNoItems'), type: 'error' });
      return;
    }

    setIsApplying(true);
    try {
      // Auto-create unmatched medicines as new entries
      const finalItems = [];
      for (const item of items) {
        let med = item.matchedMedicine;
        if (!med) {
          // Create medicine on-the-fly from OCR data
          const created = await medicineService.createMedicine({
            name: item.rawName,
            generic_name: '',
            manufacturer: '',
            composition: '',
            hsn_code: item.hsnCode || '3004',
            gst_percent: 12,
            schedule_type: 'NONE',
            category: 'tablet',
            unit: 'strip',
            pack_size: parsePackSize(item.pack) || 10,
          });
          med = { id: created.id, name: created.name };
        }
        // Determine pack size: prefer medicine DB value, then parse from OCR pack string
        const packSizeNum = (med.pack_size || med.packSize) || parsePackSize(item.pack) || 1;
        // purchaseRate must be per-piece paise (OCR rate is per-strip rupees)
        const ratePerPiece = packSizeNum > 1
          ? Math.round((item.rate || 0) * 100 / packSizeNum)
          : Math.round((item.rate || 0) * 100);

        // sellingRate: OCR sRate is per-strip rupees → convert to per-piece paise
        const sellingRatePerPiece = item.sRate > 0
          ? (packSizeNum > 1
            ? Math.round(item.sRate * 100 / packSizeNum)
            : Math.round(item.sRate * 100))
          : 0;

        finalItems.push({
          medicineId: med.id,
          medicineName: med.name,
          // Use OCR/HSN-resolved gstPercent; fall back to medicine DB value
          gstPercent: item.gstPercent > 0 ? item.gstPercent : (med.gst_percent || med.gstPercent || 0),
          hsnCode: item.hsnCode || med.hsn_code || '',
          packSize: packSizeNum,
          batchNo: item.batchNo,
          expiryDate: item.expiryDate,
          qty: item.qty,
          freeQty: item.freeQty || 0,
          purchaseRate: ratePerPiece,
          sellingRate: sellingRatePerPiece,
          mrp: Math.round((item.mrp || 0) * 100), // per-strip paise; usePurchaseForm divides by packSize
          discountPercent: item.discountPercent || 0,
        });
      }

      navigate('/purchases/new', {
        state: {
          fromOcr: true,
          ocrData: {
            supplierName,
            invoiceNo,
            invoiceDate,
            items: finalItems,
          },
        },
      });
    } catch (err) {
      console.error('[PurchaseOcrScanPage] Apply error:', err);
      showToast({ message: 'Failed to create medicines', type: 'error' });
    } finally {
      setIsApplying(false);
    }
  };

  // Parse pack string like "10*15" → 150, "225ML" → 1, "1*30" → 30
  function parsePackSize(packStr) {
    if (!packStr) return null;
    const mult = packStr.match(/(\d+)\s*[*xX×]\s*(\d+)/);
    if (mult) return parseInt(mult[1]) * parseInt(mult[2]);
    return null;
  }

  const matchedCount = items.filter((i) => i.matchedMedicine).length;
  const unmatchedCount = items.length - matchedCount;

  // Compute totals for review
  // Row level: qty × rate (gross). Discount and GST applied at footer level.
  const totalQty = items.reduce((s, i) => s + (i.qty || 0), 0);
  const totalFreeQty = items.reduce((s, i) => s + (i.freeQty || 0), 0);
  const grossTotal = items.reduce((s, i) => s + (i.qty || 0) * (i.rate || 0), 0);
  const totalDiscountAmt = items.reduce((s, i) => {
    const gross = (i.qty || 0) * (i.rate || 0);
    return s + gross * (i.discountPercent || 0) / 100;
  }, 0);
  const taxableTotal = grossTotal - totalDiscountAmt;
  // Group GST by slab (0, 5, 12, 18, 28)
  const gstSlabs = items.reduce((acc, i) => {
    const gross = (i.qty || 0) * (i.rate || 0);
    const disc = gross * (i.discountPercent || 0) / 100;
    const taxable = gross - disc;
    const slab = i.gstPercent || 0;
    acc[slab] = (acc[slab] || 0) + taxable;
    return acc;
  }, {});
  const gstBreakdown = Object.entries(gstSlabs)
    .filter(([slab]) => Number(slab) > 0)
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([slab, base]) => ({ slab: Number(slab), base, amount: base * Number(slab) / 100 }));
  const totalGstAmount = gstBreakdown.reduce((s, g) => s + g.amount, 0);
  const totalAmount = taxableTotal + totalGstAmount;

  return (
    <div className="flex flex-col min-h-screen">
      {/* Hidden file input — capture="environment" opens rear camera on Android */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileChange}
      />

      <div className="p-4 pb-2 flex-1">
        <BackButton className="mb-3" />

        <h1 className="text-lg font-semibold text-neutral-text mb-1">
          {t('purchases.scanInvoice')}
        </h1>

        {/* Step progress bar */}
        <div className="flex items-center gap-1.5 mb-4">
          {[STEP_CAPTURE, STEP_PROCESSING, STEP_REVIEW].map((s) => (
            <div
              key={s}
              className={`flex-1 h-1 rounded-full transition-colors ${
                step >= s ? 'bg-primary' : 'bg-neutral-border'
              }`}
            />
          ))}
        </div>

        {/* ── Step 1: Capture ── */}
        {step === STEP_CAPTURE && (
          <div className="flex flex-col gap-3">
            {/* Warn if Gemini key is missing — scanning would fall back to useless Tesseract */}
            {!getGeminiApiKey() && (
              <div className="rounded-xl border border-warning/60 bg-warning/10 p-3 flex gap-2 items-start">
                <svg className="w-4 h-4 text-warning flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126z" />
                </svg>
                <div>
                  <p className="text-xs font-semibold text-warning">AI Scanner not configured</p>
                  <p className="text-[11px] text-neutral-muted mt-0.5">
                    Scanning without a key uses basic OCR which cannot read pharmacy invoices accurately.
                    Go to <button onClick={() => navigate('/settings')} className="underline text-primary font-medium">Settings → AI Invoice Scanner</button> to add your key first.
                  </p>
                </div>
              </div>
            )}
            <div className="card p-8 flex flex-col items-center gap-4">
              <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center">
                <svg className="w-8 h-8 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0zM18.75 10.5h.008v.008h-.008V10.5z" />
                </svg>
              </div>
              <div className="text-center">
                <p className="text-sm font-medium text-neutral-text mb-1">{t('purchases.ocrCapture')}</p>
                <p className="text-xs text-neutral-muted">{t('purchases.ocrCaptureHint')}</p>
              </div>
              <button
                onClick={openFilePicker}
                className="btn-primary text-sm px-8 py-2.5"
              >
                {t('purchases.ocrOpenCamera')}
              </button>
            </div>
          </div>
        )}

        {/* ── Step 2: Processing ── */}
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
                <span>{t('purchases.ocrProcessing')}</span>
                <span>{progress}%</span>
              </div>
              <div className="h-2 bg-neutral-border rounded-full overflow-hidden">
                <div
                  className="h-full bg-primary rounded-full transition-all duration-300"
                  style={{ width: `${Math.max(progress, 5)}%` }}
                />
              </div>
            </div>

            <p className="text-sm font-medium text-neutral-text text-center animate-pulse">
              {LOADER_MESSAGES[loaderMsgIndex]}
            </p>
            <p className="text-[10px] text-neutral-muted text-center">
              {t('purchases.ocrProcessingHint')}
            </p>

            <button
              type="button"
              onClick={handleCancel}
              className="mt-2 text-sm font-medium text-danger border border-danger rounded-xl px-8 py-2.5"
            >
              Cancel Scan
            </button>
          </div>
        )}

        {/* ── Step 3: Review ── */}
        {step === STEP_REVIEW && (
          <div className="flex flex-col gap-4">

            {/* Image thumbnail */}
            {previewUrl && (
              <div className="flex items-center gap-3">
                <img
                  src={previewUrl}
                  alt="Invoice"
                  className="w-16 h-16 rounded-lg object-cover flex-shrink-0 border border-neutral-border"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="text-sm font-medium text-neutral-text">{t('purchases.ocrReview')}</p>
                    {ocrMethod && (
                      <span className={`text-[9px] font-semibold px-1.5 py-0.5 rounded-full ${
                        ocrMethod === 'gemini' ? 'bg-success/10 text-success' : 'bg-neutral-border text-neutral-muted'
                      }`}>
                        {ocrMethod === 'gemini' ? 'AI' : 'Basic'}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-neutral-muted">
                    {items.length} {t('purchases.ocrItemsFound')} · {matchedCount} {t('purchases.ocrMatched')}
                    {unmatchedCount > 0 && (
                      <span className="text-warning"> · {unmatchedCount} {t('purchases.ocrUnmatchedCount')}</span>
                    )}
                  </p>
                </div>
                <button
                  onClick={handleRetake}
                  className="ml-auto text-xs text-primary font-medium flex-shrink-0"
                >
                  {t('purchases.ocrRetake')}
                </button>
              </div>
            )}

            {/* Editable header fields */}
            <div className="card p-3 flex flex-col gap-2">
              <p className="text-xs font-semibold text-neutral-muted uppercase tracking-wide">
                {t('purchases.ocrInvoiceHeader')}
              </p>
              <div>
                <label className="block text-[10px] text-neutral-muted mb-0.5">{t('purchases.ocrHeaderSupplier')}</label>
                <input
                  type="text"
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                  className="input-field text-sm"
                  placeholder={t('purchases.ocrHeaderSupplier')}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] text-neutral-muted mb-0.5">{t('purchases.ocrHeaderInvoiceNo')}</label>
                  <input
                    type="text"
                    value={invoiceNo}
                    onChange={(e) => setInvoiceNo(e.target.value)}
                    className="input-field text-sm"
                    placeholder="INV-001"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-neutral-muted mb-0.5">{t('purchases.ocrHeaderDate')}</label>
                  <input
                    type="date"
                    value={invoiceDate}
                    onChange={(e) => setInvoiceDate(e.target.value)}
                    className="input-field text-sm"
                  />
                </div>
              </div>
            </div>

            {/* Line items */}
            {items.length === 0 ? (
              <div className="card p-6 flex flex-col items-center text-center gap-2">
                <p className="text-sm text-neutral-muted">{t('purchases.ocrNoItems')}</p>
                <button onClick={handleRetake} className="text-sm text-primary font-medium">
                  {t('purchases.ocrRetake')}
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {/* Section header + toggle */}
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-neutral-muted uppercase tracking-wide">
                    {t('purchases.lineItems')} ({items.length})
                  </p>
                  <div className="flex rounded-lg border border-neutral-border overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setViewMode('card')}
                      className={`px-2.5 py-1 text-xs font-medium transition-colors ${viewMode === 'card' ? 'bg-primary text-white' : 'text-neutral-muted bg-white'}`}
                    >
                      Card
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('table')}
                      className={`px-2.5 py-1 text-xs font-medium transition-colors ${viewMode === 'table' ? 'bg-primary text-white' : 'text-neutral-muted bg-white'}`}
                    >
                      Table
                    </button>
                  </div>
                </div>

                {viewMode === 'card' ? (
                  items.map((item, index) => (
                    <OcrLineItemCard
                      key={index}
                      item={item}
                      index={index}
                      onUpdate={handleUpdateItem}
                      onRemove={handleRemoveItem}
                    />
                  ))
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-neutral-border">
                    <table className="w-full text-xs border-collapse" style={{ minWidth: 740 }}>
                      <thead>
                        <tr className="bg-neutral-surface text-neutral-muted">
                          <th className="px-2 py-2 text-left font-semibold">#</th>
                          <th className="px-2 py-2 text-left font-semibold">Medicine</th>
                          <th className="px-2 py-2 text-left font-semibold">Batch</th>
                          <th className="px-2 py-2 text-left font-semibold">Expiry</th>
                          <th className="px-2 py-2 text-right font-semibold">Qty</th>
                          <th className="px-2 py-2 text-right font-semibold">Free</th>
                          <th className="px-2 py-2 text-right font-semibold">Rate</th>
                          <th className="px-2 py-2 text-right font-semibold">MRP</th>
                          <th className="px-2 py-2 text-right font-semibold">GST%</th>
                          <th className="px-2 py-2 text-right font-semibold">Disc%</th>
                          <th className="px-2 py-2 text-right font-semibold">Amt</th>
                          <th className="px-2 py-2"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {items.map((item, index) => {
                          const isUnmatched = !item.matchedMedicine;
                          const needsVerify = item._corrected || item._flagged;
                          return (
                            <tr key={index} className={`border-t border-neutral-border/50 ${isUnmatched ? 'bg-warning/5' : ''}`}>
                              <td className="px-2 py-1.5 text-neutral-muted">{index + 1}</td>
                              <td className="px-2 py-1.5 max-w-[160px]">
                                <p className={`font-bold truncate ${isUnmatched ? 'text-warning' : 'text-neutral-text'}`}>
                                  {item.matchedMedicine?.name || item.rawName}
                                </p>
                                {needsVerify && (
                                  <p className="text-[9px] text-warning">⚠ verify</p>
                                )}
                              </td>
                              <td className="px-2 py-1.5">
                                <input
                                  type="text"
                                  value={item.batchNo || ''}
                                  onChange={(e) => handleUpdateItem(index, 'batchNo', e.target.value)}
                                  className="w-20 border border-neutral-border rounded px-1 py-0.5 text-xs"
                                />
                              </td>
                              <td className="px-2 py-1.5">
                                <input
                                  type="month"
                                  value={item.expiryDate || ''}
                                  onChange={(e) => handleUpdateItem(index, 'expiryDate', e.target.value)}
                                  className="w-28 border border-neutral-border rounded px-1 py-0.5 text-xs"
                                />
                              </td>
                              <td className="px-2 py-1.5 text-right">
                                <input
                                  type="number"
                                  value={item.qty}
                                  onChange={(e) => handleUpdateItem(index, 'qty', parseInt(e.target.value) || 0)}
                                  className="w-12 border border-neutral-border rounded px-1 py-0.5 text-xs text-right"
                                />
                              </td>
                              <td className="px-2 py-1.5 text-right">
                                <input
                                  type="number"
                                  value={item.freeQty || ''}
                                  onChange={(e) => handleUpdateItem(index, 'freeQty', parseInt(e.target.value) || 0)}
                                  className="w-12 border border-neutral-border rounded px-1 py-0.5 text-xs text-right"
                                  placeholder="0"
                                />
                              </td>
                              <td className="px-2 py-1.5 text-right">
                                <input
                                  type="number"
                                  value={item.rate}
                                  onChange={(e) => handleUpdateItem(index, 'rate', parseFloat(e.target.value) || 0)}
                                  className="w-16 border border-neutral-border rounded px-1 py-0.5 text-xs text-right"
                                />
                              </td>
                              <td className="px-2 py-1.5 text-right">
                                <input
                                  type="number"
                                  value={item.mrp}
                                  onChange={(e) => handleUpdateItem(index, 'mrp', parseFloat(e.target.value) || 0)}
                                  className="w-16 border border-neutral-border rounded px-1 py-0.5 text-xs text-right"
                                />
                              </td>
                              <td className="px-2 py-1.5 text-right">
                                <input
                                  type="number"
                                  value={item.gstPercent ?? ''}
                                  onChange={(e) => handleUpdateItem(index, 'gstPercent', parseFloat(e.target.value) || 0)}
                                  className="w-10 border border-neutral-border rounded px-1 py-0.5 text-xs text-right"
                                  placeholder="12"
                                />
                              </td>
                              <td className="px-2 py-1.5 text-right">
                                <input
                                  type="number"
                                  value={item.discountPercent || ''}
                                  onChange={(e) => handleUpdateItem(index, 'discountPercent', parseFloat(e.target.value) || 0)}
                                  className="w-12 border border-neutral-border rounded px-1 py-0.5 text-xs text-right"
                                  placeholder="0"
                                />
                              </td>
                              <td className="px-2 py-1.5 text-right font-semibold text-neutral-text whitespace-nowrap">
                                ₹{((item.qty || 0) * (item.rate || 0)).toFixed(2)}
                              </td>
                              <td className="px-2 py-1.5">
                                <button
                                  onClick={() => handleRemoveItem(index)}
                                  className="text-danger text-xs font-medium"
                                >
                                  ✕
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* Totals summary */}
            {items.length > 0 && (
              <div className="card p-3 text-xs">
                {/* Qty */}
                <div className="flex justify-between text-neutral-muted mb-1">
                  <span>Total Qty</span>
                  <span className="font-medium text-neutral-text">
                    {totalQty}{totalFreeQty > 0 ? ` + ${totalFreeQty} free` : ''}
                  </span>
                </div>
                {/* Gross */}
                <div className="flex justify-between text-neutral-muted mb-1">
                  <span>Gross Amount</span>
                  <span className="font-medium text-neutral-text">₹{grossTotal.toFixed(2)}</span>
                </div>
                {/* Discount */}
                {totalDiscountAmt > 0 && (
                  <div className="flex justify-between text-neutral-muted mb-1">
                    <span>Less: Discount</span>
                    <span className="font-medium text-danger">− ₹{totalDiscountAmt.toFixed(2)}</span>
                  </div>
                )}
                {/* Taxable */}
                <div className="flex justify-between text-neutral-muted mb-1 pb-1 border-b border-neutral-border/50">
                  <span>Taxable Amount</span>
                  <span className="font-medium text-neutral-text">₹{taxableTotal.toFixed(2)}</span>
                </div>
                {/* GST slabs */}
                {gstBreakdown.map((g) => (
                  <div key={g.slab} className="flex justify-between text-neutral-muted mb-1">
                    <span>GST @ {g.slab}%</span>
                    <span className="font-medium text-neutral-text">+ ₹{g.amount.toFixed(2)}</span>
                  </div>
                ))}
                {gstBreakdown.length === 0 && (
                  <div className="flex justify-between text-neutral-muted mb-1">
                    <span className="italic">GST (no HSN codes — set GST % per item)</span>
                    <span>₹0.00</span>
                  </div>
                )}
                {/* Grand total */}
                <div className={`flex justify-between text-sm font-semibold pt-1 mt-0.5 border-t border-neutral-border/50 ${
                  verifyStatus === 'matched' ? 'text-success' : verifyStatus === 'mismatch' ? 'text-warning' : 'text-neutral-text'
                }`}>
                  <span>Total (incl. GST)</span>
                  <span>₹{totalAmount.toFixed(2)}</span>
                </div>
                {/* Invoice printed total */}
                {invoiceTotal > 0 && (
                  <div className={`flex justify-between mt-1 pt-1 border-t border-neutral-border/30 ${
                    verifyStatus === 'matched' ? 'text-success' : 'text-neutral-muted'
                  }`}>
                    <span>Invoice Total</span>
                    <span className="font-medium">₹{invoiceTotal.toFixed(2)}</span>
                  </div>
                )}
                {verifyStatus === 'matched' && (
                  <p className="text-[10px] text-success mt-1 flex items-center gap-1">
                    <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                    </svg>
                    Totals verified — matches invoice
                  </p>
                )}
                {verifyStatus === 'mismatch' && (
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <p className="text-[10px] text-warning flex items-center gap-1">
                      <svg className="w-3 h-3 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126z" />
                      </svg>
                      Diff ₹{Math.abs(totalAmount - invoiceTotal).toFixed(2)} — check values above
                    </p>
                    <button
                      type="button"
                      onClick={handleRecheck}
                      disabled={isRechecking}
                      className="text-[10px] font-semibold text-primary border border-primary/40 rounded px-2 py-0.5 disabled:opacity-50 flex-shrink-0"
                    >
                      {isRechecking ? 'Checking…' : 'AI Re-check'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Sticky action bar — only visible in review step */}
      {step === STEP_REVIEW && (
        <div className="px-4 pt-3 pb-4 border-t border-neutral-border bg-white flex-shrink-0">
          {items.length > 0 && (
            <div className="flex justify-between items-center mb-2">
              <span className="text-xs text-neutral-muted">{items.length} items</span>
              <span className="text-sm font-bold text-primary">{totalAmount.toFixed(2)}</span>
            </div>
          )}
          <div className="flex gap-3">
            <button
              type="button"
              onClick={handleRetake}
              className="flex-1 text-sm font-medium text-neutral-muted border border-neutral-border rounded-xl py-3"
            >
              {t('purchases.ocrRetake')}
            </button>
            <button
              type="button"
              onClick={handleApply}
              disabled={items.length === 0 || isApplying}
              className="flex-1 btn-primary text-sm py-3 rounded-xl disabled:opacity-50"
            >
              {isApplying ? 'Creating...' : `${t('purchases.ocrApply')} (${items.length})`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
