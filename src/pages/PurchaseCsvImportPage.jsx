import { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import BackButton from '@/components/common/BackButton';
import useToast from '@/hooks/useToast';
import medicineService from '@/services/medicine.service';

const EXPECTED_COLUMNS = [
  'medicine_name',
  'batch_no',
  'expiry_date',
  'qty',
  'free_qty',
  'mrp',
  'purchase_rate',
  'discount_percent',
];

function parseCSV(text) {
  const lines = text.split('\n').filter((l) => l.trim());
  if (lines.length < 2) return { headers: [], rows: [] };
  const headers = lines[0].split(',').map((h) => h.trim().replace(/^"|"$/g, ''));
  const rows = lines.slice(1).map((line) => {
    const values = line.split(',').map((v) => v.trim().replace(/^"|"$/g, ''));
    const row = {};
    headers.forEach((h, i) => { row[h] = values[i] || ''; });
    return row;
  });
  return { headers, rows };
}

function fuzzyMatch(name, medicines) {
  if (!name) return null;
  const q = name.toLowerCase();
  return medicines.find(
    (m) =>
      m.name.toLowerCase().includes(q) ||
      q.includes(m.name.toLowerCase()) ||
      (m.generic_name && m.generic_name.toLowerCase().includes(q))
  ) || null;
}

export default function PurchaseCsvImportPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const fileRef = useRef(null);

  const [step, setStep] = useState(1); // 1=upload, 2=mapColumns, 3=preview+match, 4=confirm
  const [csvData, setCsvData] = useState({ headers: [], rows: [] });
  const [columnMap, setColumnMap] = useState({});
  const [matchedRows, setMatchedRows] = useState([]);

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      const text = evt.target?.result;
      if (typeof text === 'string') {
        const parsed = parseCSV(text);
        setCsvData(parsed);

        // Auto-map columns by matching header names
        const autoMap = {};
        for (const col of EXPECTED_COLUMNS) {
          const match = parsed.headers.find(
            (h) => h.toLowerCase().replace(/[_\s]/g, '') === col.toLowerCase().replace(/[_\s]/g, '')
          );
          if (match) autoMap[col] = match;
        }
        setColumnMap(autoMap);
        setStep(2);
      }
    };
    reader.readAsText(file);
  };

  const handleColumnMap = (expectedCol, csvHeader) => {
    setColumnMap((prev) => ({ ...prev, [expectedCol]: csvHeader }));
  };

  const handleProceedToMatch = async () => {
    // Load all medicines for matching
    try {
      // Get all medicines for matching - simplified for browser mode
      const allResult = await medicineService.searchMedicines('', { page: 1 });

      // Match rows
      const matched = csvData.rows.map((row) => {
        const medicineName = row[columnMap.medicine_name] || '';
        const match = fuzzyMatch(medicineName, allResult.medicines);
        return {
          csvRow: row,
          medicineName,
          matchedMedicine: match,
          batchNo: row[columnMap.batch_no] || '',
          expiryDate: row[columnMap.expiry_date] || '',
          qty: parseInt(row[columnMap.qty]) || 0,
          freeQty: parseInt(row[columnMap.free_qty]) || 0,
          mrp: row[columnMap.mrp] || '',
          purchaseRate: row[columnMap.purchase_rate] || '',
          discountPercent: parseFloat(row[columnMap.discount_percent]) || 0,
        };
      });

      setMatchedRows(matched);
      setStep(3);
    } catch (err) {
      console.error('[PurchaseCsvImportPage] Match error:', err);
      showToast({ message: t('toast.saveFailed'), type: 'error' });
    }
  };

  const unmatchedCount = matchedRows.filter((r) => !r.matchedMedicine).length;
  const matchedCount = matchedRows.filter((r) => r.matchedMedicine).length;

  const handleConfirmImport = () => {
    // Build line items from matched rows and navigate to purchase form with pre-filled data
    // For now, show success and navigate to new purchase
    showToast({
      message: `${matchedCount} items matched. Navigate to New Purchase to complete.`,
      type: 'info',
    });
    navigate('/purchases/new', { replace: true });
  };

  return (
    <div className="p-4 pb-8">
      <BackButton className="mb-3" />

      <h1 className="text-lg font-semibold text-neutral-text mb-3">
        {t('purchases.import')}
      </h1>

      {/* Step indicators */}
      <div className="flex items-center gap-2 mb-4">
        {[1, 2, 3].map((s) => (
          <div
            key={s}
            className={`flex-1 h-1 rounded-full ${step >= s ? 'bg-primary' : 'bg-neutral-border'}`}
          />
        ))}
      </div>

      {/* Step 1: Upload */}
      {step === 1 && (
        <div className="card p-6 flex flex-col items-center gap-4">
          <svg className="w-12 h-12 text-neutral-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
          </svg>
          <p className="text-sm text-neutral-muted text-center">
            Upload a CSV file with medicine name, batch, expiry, quantity, MRP, and purchase rate columns.
          </p>
          <input
            ref={fileRef}
            type="file"
            accept=".csv"
            onChange={handleFileUpload}
            className="hidden"
          />
          <button
            onClick={() => fileRef.current?.click()}
            className="btn-primary text-sm px-6 py-2"
          >
            Select CSV File
          </button>
        </div>
      )}

      {/* Step 2: Map Columns */}
      {step === 2 && (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-neutral-muted">
            {t('purchases.csvMapColumns')} — {csvData.rows.length} rows found
          </p>

          <div className="card p-4 flex flex-col gap-2">
            {EXPECTED_COLUMNS.map((col) => (
              <div key={col} className="flex items-center gap-2">
                <span className="text-xs font-medium text-neutral-text w-28 flex-shrink-0">
                  {col.replace(/_/g, ' ')}
                </span>
                <select
                  value={columnMap[col] || ''}
                  onChange={(e) => handleColumnMap(col, e.target.value)}
                  className="input-field text-sm flex-1"
                >
                  <option value="">-- skip --</option>
                  {csvData.headers.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          <button
            onClick={handleProceedToMatch}
            disabled={!columnMap.medicine_name}
            className="btn-primary text-sm py-2 disabled:opacity-50"
          >
            {t('purchases.csvPreview')}
          </button>
        </div>
      )}

      {/* Step 3: Preview + Match */}
      {step === 3 && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between text-sm">
            <span className="text-neutral-muted">
              {t('purchases.fuzzyMatch')}: {matchedCount} / {matchedRows.length}
            </span>
            {unmatchedCount > 0 && (
              <span className="text-danger text-xs font-medium">
                {unmatchedCount} {t('purchases.unmatchedItems')}
              </span>
            )}
          </div>

          <div className="flex flex-col gap-2 max-h-96 overflow-y-auto">
            {matchedRows.map((row, idx) => (
              <div
                key={idx}
                className={`card p-3 ${!row.matchedMedicine ? 'border-danger/50' : ''}`}
              >
                <div className="flex justify-between items-start mb-1">
                  <div className="min-w-0 flex-1">
                    <span className="text-xs text-neutral-muted">CSV: {row.medicineName}</span>
                    {row.matchedMedicine ? (
                      <p className="text-sm font-medium text-success truncate">
                        {row.matchedMedicine.name}
                      </p>
                    ) : (
                      <p className="text-sm font-medium text-danger">No match found</p>
                    )}
                  </div>
                  <span className="text-xs text-neutral-muted ml-2">
                    Qty: {row.qty}
                  </span>
                </div>
                <div className="text-xs text-neutral-muted">
                  Batch: {row.batchNo} | Rate: {row.purchaseRate}
                </div>
              </div>
            ))}
          </div>

          <button
            onClick={handleConfirmImport}
            disabled={matchedCount === 0}
            className="btn-primary text-sm py-2 disabled:opacity-50"
          >
            {t('purchases.csvConfirm')} ({matchedCount} items)
          </button>
        </div>
      )}
    </div>
  );
}
