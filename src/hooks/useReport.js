import { useState, useEffect, useCallback } from 'react';
import { getReportConfig } from '@/constants/report-types';
import { reportService } from '@/services/report.service';

function getDefaultDates() {
  const today = new Date();
  const from = new Date(today);
  from.setDate(from.getDate() - 30);
  return {
    dateTo: today.toISOString().slice(0, 10),
    dateFrom: from.toISOString().slice(0, 10),
  };
}

/**
 * Hook that manages state for a single report type.
 * @param {string} reportType - The report key from REPORT_TYPES.
 */
export default function useReport(reportType) {
  const config = getReportConfig(reportType);
  const defaults = getDefaultDates();

  const [dateFrom, setDateFrom] = useState(defaults.dateFrom);
  const [dateTo, setDateTo] = useState(defaults.dateTo);
  const [partyId, setPartyId] = useState(null);
  const [rows, setRows] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [generatedAt, setGeneratedAt] = useState(null);

  const fetchReport = useCallback(async () => {
    if (!config) return;
    // Don't fetch party-statement until a party is chosen
    if (config.needsPartySelect && !partyId) {
      setRows([]);
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const result = await reportService.generateReport(reportType, dateFrom, dateTo, partyId);
      setRows(result.rows);
      setGeneratedAt(result.generatedAt);
    } catch (err) {
      console.error('[useReport] Error generating report:', err);
      setError(err);
      setRows([]);
    } finally {
      setIsLoading(false);
    }
  }, [reportType, dateFrom, dateTo, partyId, config]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  return {
    config,
    columns: config?.columns ?? [],
    dateFrom,
    dateTo,
    setDateFrom,
    setDateTo,
    partyId,
    setPartyId,
    rows,
    isLoading,
    error,
    generatedAt,
    refresh: fetchReport,
  };
}
