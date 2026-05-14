import { paiseToRupee } from './money';
import { formatDate } from './date';

function formatCell(value, type) {
  if (value === null || value === undefined) return '';
  switch (type) {
    case 'currency':
      return paiseToRupee(value).toFixed(2);
    case 'date':
      return formatDate(value);
    case 'number':
      return String(value);
    default:
      return String(value);
  }
}

/**
 * Generate and download an A4 PDF report.
 *
 * @param {string} filename - Download filename (without .pdf extension)
 * @param {Array<{ key: string, labelKey: string, type: string }>} columns
 * @param {Array<object>} rows
 * @param {object} options
 * @param {string} [options.title] - Report title
 * @param {string} [options.dateFrom] - Date range start (YYYY-MM-DD)
 * @param {string} [options.dateTo] - Date range end (YYYY-MM-DD)
 * @param {object|null} [options.pharmacy] - Pharmacy profile object
 * @param {Function} [options.t] - i18n translate function
 */
export async function exportPDF(filename, columns, rows, {
  title,
  dateFrom,
  dateTo,
  pharmacy,
  t,
} = {}) {
  // Dynamically import jsPDF so it's not in the initial bundle (~360KB saved)
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  let y = 14;

  // ── Pharmacy header ──
  const hasLogo = !!(pharmacy?.logo);
  const LOGO_W = 32;
  const LOGO_H = 16;
  const LOGO_X = 14;
  const TEXT_X = hasLogo ? LOGO_X + LOGO_W + 4 : 105;
  const textAlign = hasLogo ? 'left' : 'center';

  if (hasLogo) {
    try {
      const logoSrc = pharmacy.logo;
      const fmt = logoSrc.includes('data:image/png') ? 'PNG' : 'JPEG';
      doc.addImage(logoSrc, fmt, LOGO_X, y - 2, LOGO_W, LOGO_H);
    } catch {
      // logo render failed — continue without it
    }
  }

  if (pharmacy?.name) {
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text(pharmacy.name, TEXT_X, y, { align: textAlign });
    y += 7;
  }

  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');

  const subHeaderParts = [];
  if (pharmacy?.gstin) subHeaderParts.push(`GSTIN: ${pharmacy.gstin}`);
  if (pharmacy?.drug_license_no) subHeaderParts.push(`DL: ${pharmacy.drug_license_no}`);
  if (pharmacy?.phone) subHeaderParts.push(`Ph: ${pharmacy.phone}`);
  if (subHeaderParts.length > 0) {
    doc.text(subHeaderParts.join('  |  '), TEXT_X, y, { align: textAlign });
    y += 5;
  }

  if (pharmacy?.address_line1) {
    const addrParts = [pharmacy.address_line1, pharmacy.city, pharmacy.state, pharmacy.pincode]
      .filter(Boolean)
      .join(', ');
    doc.text(addrParts, TEXT_X, y, { align: textAlign });
    y += 5;
  }

  // If logo is taller than the text block, push y down enough to clear it
  if (hasLogo) {
    const logoBottom = 12 + LOGO_H; // y start (14-2=12) + height
    if (y < logoBottom) y = logoBottom;
  }

  // Divider line
  doc.setDrawColor(180, 180, 180);
  doc.line(14, y, 196, y);
  y += 6;

  // ── Report title ──
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text(title || filename, 14, y);
  y += 7;

  // ── Date range / subtitle ──
  if (dateFrom && dateTo) {
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    // If values already contain labels (e.g. "Supplier: X"), render as-is
    const hasLabel = dateFrom.includes(':') || dateTo.includes(':');
    if (hasLabel) {
      doc.text(`${dateFrom}     ${dateTo}`, 14, y);
    } else {
      const fromLabel = t ? t('reports.from') : 'From';
      const toLabel = t ? t('reports.to') : 'To';
      doc.text(`${fromLabel}: ${dateFrom}   ${toLabel}: ${dateTo}`, 14, y);
    }
    y += 7;
  }

  // ── Table ──
  const headers = columns.map((col) => (t ? t(col.labelKey) : col.labelKey));
  const tableRows = rows.map((row) =>
    columns.map((col) => formatCell(row[col.key], col.type))
  );

  autoTable(doc, {
    startY: y,
    head: [headers],
    body: tableRows,
    theme: 'striped',
    headStyles: {
      fillColor: [41, 128, 185],
      textColor: 255,
      fontSize: 8,
      fontStyle: 'bold',
    },
    bodyStyles: {
      fontSize: 7,
    },
    alternateRowStyles: {
      fillColor: [245, 248, 252],
    },
    margin: { left: 14, right: 14 },
  });

  // ── Page numbers ──
  const totalPages = doc.internal.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFontSize(7);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(120, 120, 120);
    doc.text(
      `Page ${i} of ${totalPages}`,
      196,
      doc.internal.pageSize.height - 8,
      { align: 'right' }
    );
  }

  doc.save(`${filename}.pdf`);
}
