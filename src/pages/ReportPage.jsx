import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import useReport from '@/hooks/useReport';
import usePermissions from '@/hooks/usePermissions';
import usePharmacyStore from '@/stores/pharmacyStore';
import { PERMISSIONS } from '@/constants/permissions';
import ReportDateRange from '@/components/reports/ReportDateRange';
import ReportTable from '@/components/reports/ReportTable';
import { exportCSV } from '@/utils/csv-export';
import { exportPDF } from '@/utils/pdf-export';
import partyService from '@/services/party.service';

export default function ReportPage() {
  const { reportType } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { can } = usePermissions();

  const pharmacy = usePharmacyStore((s) => s.pharmacy);
  const [isPdfLoading, setIsPdfLoading] = useState(false);
  const [parties, setParties] = useState([]);

  const {
    config,
    columns,
    dateFrom,
    dateTo,
    setDateFrom,
    setDateTo,
    partyId,
    setPartyId,
    rows,
    isLoading,
  } = useReport(reportType);

  useEffect(() => {
    if (config?.needsPartySelect) {
      partyService.getAllActiveParties().then(setParties).catch(() => {});
    }
  }, [config?.needsPartySelect]);

  if (!config) {
    return (
      <div className="p-4">
        <p className="text-neutral-muted">{t('common.noData')}</p>
      </div>
    );
  }

  function handleDateChange(from, to) {
    setDateFrom(from);
    setDateTo(to);
  }

  function handleDownloadCSV() {
    const filename = `${reportType}-${dateFrom}-${dateTo}`;
    exportCSV(filename, columns, rows, t);
  }

  async function handleDownloadPDF() {
    setIsPdfLoading(true);
    try {
      const filename = `${reportType}-${dateFrom}-${dateTo}`;
      await exportPDF(filename, columns, rows, {
        title: t(config.labelKey),
        dateFrom,
        dateTo,
        pharmacy,
        t,
      });
    } finally {
      setIsPdfLoading(false);
    }
  }

  return (
    <div className="p-4 pb-safe-bottom">
      {/* Header */}
      <div className="flex items-center gap-3 mb-4">
        <button
          onClick={() => navigate('/reports')}
          className="p-1.5 rounded-lg hover:bg-neutral-100 transition-colors"
          aria-label={t('common.back')}
        >
          <svg
            className="w-5 h-5 text-neutral-text"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M15 19l-7-7 7-7"
            />
          </svg>
        </button>
        <div>
          <h1 className="text-lg font-semibold text-neutral-text leading-tight">
            {t(config.labelKey)}
          </h1>
        </div>
      </div>

      {/* Party selector (party-statement only) */}
      {config.needsPartySelect && (
        <div className="mb-4">
          <select
            value={partyId || ''}
            onChange={(e) => setPartyId(e.target.value || null)}
            className="w-full border border-neutral-border rounded-lg px-3 py-2 text-sm text-neutral-text bg-white focus:outline-none focus:ring-2 focus:ring-primary/40"
          >
            <option value="">{t('wholesale.selectParty')}</option>
            {parties.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>
      )}

      {/* Date range picker */}
      {config.needsDateRange && (
        <div className="mb-4">
          <ReportDateRange
            dateFrom={dateFrom}
            dateTo={dateTo}
            onChange={handleDateChange}
          />
        </div>
      )}

      {/* Action bar */}
      <div className="flex items-center gap-2 mb-3">
        {can(PERMISSIONS.EXPORT_REPORTS) && (
          <button
            onClick={handleDownloadCSV}
            disabled={isLoading || rows.length === 0}
            className="btn-secondary flex items-center gap-1.5 text-sm disabled:opacity-40"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
              />
            </svg>
            {t('reports.downloadCSV')}
          </button>
        )}
        <button
          onClick={handleDownloadPDF}
          disabled={isLoading || isPdfLoading || rows.length === 0}
          className="btn-secondary flex items-center gap-1.5 text-sm disabled:opacity-40"
        >
          {isPdfLoading ? (
            <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
          ) : (
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"
              />
            </svg>
          )}
          {t('reports.exportPDF')}
        </button>
      </div>

      {/* Party statement: prompt to pick a party before rendering table */}
      {config.needsPartySelect && !partyId ? (
        <div className="card p-8 text-center">
          <p className="text-sm text-neutral-muted">{t('wholesale.selectParty')}</p>
        </div>
      ) : (
        <ReportTable
          columns={columns}
          rows={rows}
          isLoading={isLoading}
        />
      )}
    </div>
  );
}
