/**
 * Shared print action bar — Thermal | PDF | View
 *
 * Props:
 *   onThermal       — handler for BT thermal print (or browser preview if no printer)
 *   onPdf           — handler for PDF download
 *   onView          — handler for in-browser view/preview
 *   thermalLoading  — boolean, disables thermal button while busy
 *   pdfLoading      — boolean, disables PDF button while busy
 *   viewLoading     — boolean, disables view button while busy
 *   className       — extra class on the wrapper
 */
export default function PrintOptions({
  onThermal,
  onPdf,
  onView,
  thermalLoading = false,
  pdfLoading = false,
  viewLoading = false,
  className = '',
}) {
  return (
    <div className={`flex gap-2 ${className}`}>
      {/* Thermal */}
      <button
        type="button"
        onClick={onThermal}
        disabled={thermalLoading}
        className="flex-1 flex flex-col items-center justify-center gap-1 py-2.5 rounded-lg border border-primary text-primary bg-white disabled:opacity-50 active:scale-95 transition-transform"
      >
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
        </svg>
        <span className="text-[10px] font-semibold">{thermalLoading ? '…' : 'Thermal'}</span>
      </button>

      {/* PDF */}
      <button
        type="button"
        onClick={onPdf}
        disabled={pdfLoading}
        className="flex-1 flex flex-col items-center justify-center gap-1 py-2.5 rounded-lg border border-neutral-border text-neutral-text bg-white disabled:opacity-50 active:scale-95 transition-transform"
      >
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
        <span className="text-[10px] font-semibold">{pdfLoading ? '…' : 'PDF'}</span>
      </button>

      {/* View */}
      <button
        type="button"
        onClick={onView}
        disabled={viewLoading}
        className="flex-1 flex flex-col items-center justify-center gap-1 py-2.5 rounded-lg border border-neutral-border text-neutral-text bg-white disabled:opacity-50 active:scale-95 transition-transform"
      >
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
        </svg>
        <span className="text-[10px] font-semibold">{viewLoading ? '…' : 'View'}</span>
      </button>
    </div>
  );
}
