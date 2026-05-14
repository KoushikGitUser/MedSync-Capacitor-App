import usePharmacyStore from '@/stores/pharmacyStore';
import { paiseToRupee } from './money';
import { formatDate, formatDateTime, formatExpiry } from './date';

// ── Number to words (Indian system) ──────────────────────────────────────────
const ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
  'Seventeen', 'Eighteen', 'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigits(n) {
  if (n < 20) return ONES[n];
  return TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : '');
}

function threeDigits(n) {
  if (n >= 100) return ONES[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' ' + twoDigits(n % 100) : '');
  return twoDigits(n);
}

function numberToWords(n) {
  if (!n || n === 0) return 'Zero';
  let result = '';
  if (n >= 10000000) { result += threeDigits(Math.floor(n / 10000000)) + ' Crore '; n %= 10000000; }
  if (n >= 100000)   { result += twoDigits(Math.floor(n / 100000)) + ' Lakh '; n %= 100000; }
  if (n >= 1000)     { result += twoDigits(Math.floor(n / 1000)) + ' Thousand '; n %= 1000; }
  if (n > 0)          result += threeDigits(n);
  return result.trim();
}

// ── HSN tax summary ────────────────────────────────────────────────────────────
function buildHsnSummary(items) {
  const groups = {};
  for (const item of items) {
    const rate = item.gst_percent || 0;
    if (!groups[rate]) groups[rate] = { taxable: 0, cgst: 0, sgst: 0, igst: 0 };
    const totalAmt = paiseToRupee(item.total_amount || 0);
    const cgst     = paiseToRupee(item.cgst_amount || 0);
    const sgst     = paiseToRupee(item.sgst_amount || 0);
    const igst     = paiseToRupee(item.igst_amount || 0);
    groups[rate].taxable += totalAmt - cgst - sgst - igst;
    groups[rate].cgst    += cgst;
    groups[rate].sgst    += sgst;
    groups[rate].igst    += igst;
  }
  return groups;
}

// ── Main PDF generator ────────────────────────────────────────────────────────

/**
 * Generate and download an A4 retail sales invoice / tax bill PDF.
 * @param {object} sale   - Sale record
 * @param {Array}  items  - Sale line items (with medicine_name, hsn_code, etc.)
 */
async function buildSalesInvoicePDF(sale, items) {
  const pharmacy = usePharmacyStore.getState().pharmacy;

  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.width;
  const pageH = doc.internal.pageSize.height;
  const margin = 12;
  const usableW = pageW - 2 * margin;
  const blue = [30, 100, 200];
  const lightBlue = [235, 242, 255];
  const grey = [180, 180, 180];
  const isReturn = sale.is_return === 1;
  let y = margin;

  // ── HEADER ─────────────────────────────────────────────────────────────────
  if (pharmacy?.logo) {
    try { doc.addImage(pharmacy.logo, margin, y, 40, 16); } catch { /* ignore */ }
  }

  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(20, 20, 20);
  doc.text(pharmacy?.name || 'PHARMACY', pageW / 2, y + 7, { align: 'center' });

  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...blue);
  doc.text(isReturn ? 'CREDIT NOTE' : 'TAX INVOICE', pageW - margin, y + 4, { align: 'right' });
  doc.setTextColor(20, 20, 20);

  y += 18;

  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'normal');

  const addrParts = [pharmacy?.address_line1, pharmacy?.city, pharmacy?.state, pharmacy?.pincode].filter(Boolean);
  if (addrParts.length) {
    doc.text(addrParts.join(', '), pageW / 2, y, { align: 'center' });
    y += 4.5;
  }

  const contactParts = [];
  if (pharmacy?.phone) contactParts.push(`Ph: ${pharmacy.phone}`);
  if (pharmacy?.email) contactParts.push(`Email: ${pharmacy.email}`);
  if (contactParts.length) {
    doc.text(contactParts.join('  |  '), pageW / 2, y, { align: 'center' });
    y += 4.5;
  }

  const licenseParts = [];
  if (pharmacy?.drug_license_no) licenseParts.push(`DL No: ${pharmacy.drug_license_no}`);
  if (pharmacy?.pan)             licenseParts.push(`PAN: ${pharmacy.pan}`);
  if (pharmacy?.gstin)           licenseParts.push(`GSTIN: ${pharmacy.gstin}`);
  if (licenseParts.length) {
    doc.text(licenseParts.join('  |  '), pageW / 2, y, { align: 'center' });
    y += 4.5;
  }

  doc.setDrawColor(...blue);
  doc.setLineWidth(0.6);
  doc.line(margin, y, pageW - margin, y);
  y += 5;

  // ── BILL TO + INVOICE META (two-column box) ────────────────────────────────
  const boxH = 28;
  const halfW = usableW / 2;

  doc.setDrawColor(...grey);
  doc.setLineWidth(0.3);
  doc.rect(margin, y, usableW, boxH);
  doc.line(margin + halfW, y, margin + halfW, y + boxH);

  // — LEFT: Bill To —
  doc.setFontSize(6.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(100, 100, 100);
  doc.text('BILL TO', margin + 2, y + 5);
  doc.setTextColor(20, 20, 20);

  const customerName = sale.customer_name || 'Walk-in (cash)';
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text(customerName, margin + 2, y + 11);

  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'normal');

  if (isReturn && sale.return_reason) {
    doc.setTextColor(200, 0, 0);
    doc.text(`Return — ${sale.return_reason}`, margin + 2, y + 17);
    doc.setTextColor(20, 20, 20);
  }

  // Schedule drug info in bill-to box if present
  if (sale.patient_name) {
    doc.setFontSize(7);
    doc.text(`Patient: ${sale.patient_name}`, margin + 2, y + 22);
  }
  if (sale.prescriber_name) {
    doc.setFontSize(7);
    doc.text(`Dr: ${sale.prescriber_name}${sale.prescriber_reg_no ? ` (Reg: ${sale.prescriber_reg_no})` : ''}`, margin + 2, y + 26);
  }

  // — RIGHT: Invoice meta —
  const rx = margin + halfW + 3;
  const invoiceNo = sale.local_invoice_no || sale.invoice_no || '-';
  const dateStr = formatDateTime(sale.sale_date || sale.created_at);

  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'bold');
  doc.text(`Invoice No: ${invoiceNo}`, rx, y + 6);
  doc.setFont('helvetica', 'normal');
  doc.text(`Date: ${dateStr}`, rx, y + 11);
  doc.text(`Payment: ${(sale.payment_mode || 'cash').toUpperCase()}`, rx, y + 16);
  if (sale.payment_status) {
    doc.text(`Status: ${sale.payment_status.toUpperCase()}`, rx, y + 21);
  }

  y += boxH + 6;

  // ── LINE ITEMS TABLE ───────────────────────────────────────────────────────
  const tableHead = [[
    '#', 'Medicine / Product', 'HSN', 'Batch', 'Expiry',
    'Qty', 'MRP', 'Rate (₹)', 'Disc%', 'GST%', 'Amount (₹)',
  ]];

  const tableBody = items.map((item, i) => [
    i + 1,
    item.medicine_name || '-',
    item.hsn_code || '-',
    item.batch_no || '-',
    item.expiry_date ? formatExpiry(item.expiry_date) : '-',
    item.qty,
    paiseToRupee(item.mrp || 0).toFixed(2),
    paiseToRupee(item.selling_rate || 0).toFixed(2),
    item.discount_percent > 0 ? item.discount_percent + '%' : '-',
    (item.gst_percent || 0) + '%',
    paiseToRupee(item.total_amount || 0).toFixed(2),
  ]);

  autoTable(doc, {
    startY: y,
    head: tableHead,
    body: tableBody,
    theme: 'striped',
    headStyles: {
      fillColor: blue,
      textColor: 255,
      fontSize: 7,
      fontStyle: 'bold',
      cellPadding: 1.5,
    },
    bodyStyles: { fontSize: 7, cellPadding: 1.5 },
    alternateRowStyles: { fillColor: lightBlue },
    columnStyles: {
      0:  { cellWidth: 6,  halign: 'center' },
      1:  { cellWidth: 48 },
      2:  { cellWidth: 15 },
      3:  { cellWidth: 18 },
      4:  { cellWidth: 14 },
      5:  { cellWidth: 8,  halign: 'right' },
      6:  { cellWidth: 18, halign: 'right' },
      7:  { cellWidth: 18, halign: 'right' },
      8:  { cellWidth: 12, halign: 'right' },
      9:  { cellWidth: 10, halign: 'right' },
      10: { cellWidth: 15, halign: 'right' },
    },
    margin: { left: margin, right: margin },
  });

  y = doc.lastAutoTable.finalY + 5;

  // ── HSN TAX SUMMARY ────────────────────────────────────────────────────────
  const hsnGroups = buildHsnSummary(items);
  const hsnRows = Object.entries(hsnGroups).map(([rate, totals]) => [
    `${rate}%`,
    totals.taxable.toFixed(2),
    totals.cgst.toFixed(2),
    totals.sgst.toFixed(2),
    totals.igst.toFixed(2),
    (totals.cgst + totals.sgst + totals.igst).toFixed(2),
  ]);

  if (hsnRows.length > 0) {
    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(50, 50, 50);
    doc.text('HSN / Tax Summary', margin, y);
    y += 3;

    autoTable(doc, {
      startY: y,
      head: [['GST%', 'Taxable (₹)', 'CGST (₹)', 'SGST (₹)', 'IGST (₹)', 'Total Tax (₹)']],
      body: hsnRows,
      theme: 'grid',
      headStyles: { fillColor: [230, 230, 230], textColor: 40, fontSize: 6.5, fontStyle: 'bold', cellPadding: 1.5 },
      bodyStyles: { fontSize: 6.5, cellPadding: 1.5 },
      columnStyles: {
        0: { cellWidth: 15, halign: 'center' },
        1: { cellWidth: 31, halign: 'right' },
        2: { cellWidth: 31, halign: 'right' },
        3: { cellWidth: 31, halign: 'right' },
        4: { cellWidth: 31, halign: 'right' },
        5: { cellWidth: 43, halign: 'right' },
      },
      margin: { left: margin, right: margin },
    });

    y = doc.lastAutoTable.finalY + 5;
  }

  // ── FINANCIAL SUMMARY (right-aligned) ─────────────────────────────────────
  const summaryLabelX = pageW - margin - 66;
  const summaryValueX = pageW - margin;

  const summaryRows = [
    ['Subtotal', paiseToRupee(sale.subtotal || 0).toFixed(2)],
  ];
  if ((sale.discount_amount || 0) > 0) {
    summaryRows.push(['Discount', `-${paiseToRupee(sale.discount_amount).toFixed(2)}`]);
  }
  if ((sale.cgst_amount || 0) > 0) summaryRows.push(['CGST', paiseToRupee(sale.cgst_amount).toFixed(2)]);
  if ((sale.sgst_amount || 0) > 0) summaryRows.push(['SGST', paiseToRupee(sale.sgst_amount).toFixed(2)]);
  if ((sale.igst_amount || 0) > 0) summaryRows.push(['IGST', paiseToRupee(sale.igst_amount).toFixed(2)]);
  if (sale.round_off && sale.round_off !== 0) {
    const sign = sale.round_off > 0 ? '+' : '';
    summaryRows.push(['Round Off', `${sign}${paiseToRupee(sale.round_off).toFixed(2)}`]);
  }

  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(50, 50, 50);
  summaryRows.forEach(([label, value]) => {
    doc.text(label, summaryLabelX, y);
    doc.text(`₹ ${value}`, summaryValueX, y, { align: 'right' });
    y += 5;
  });

  doc.setDrawColor(...blue);
  doc.setLineWidth(0.4);
  doc.line(summaryLabelX, y, summaryValueX, y);
  y += 4;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(20, 20, 20);
  doc.text('Net Payable', summaryLabelX, y);
  doc.text(`₹ ${paiseToRupee(sale.net_amount || 0).toFixed(2)}`, summaryValueX, y, { align: 'right' });
  y += 8;

  // ── AMOUNT IN WORDS ────────────────────────────────────────────────────────
  const rupees = Math.floor(paiseToRupee(sale.net_amount || 0));
  const paise  = Math.round((paiseToRupee(sale.net_amount || 0) - rupees) * 100);
  let amountWords = `Rupees ${numberToWords(rupees)}`;
  if (paise > 0) amountWords += ` and ${numberToWords(paise)} Paise`;
  amountWords += ' Only';

  doc.setFontSize(8);
  doc.setFont('helvetica', 'italic');
  doc.setTextColor(60, 60, 60);
  doc.text(amountWords, margin, y, { maxWidth: usableW });
  doc.setTextColor(20, 20, 20);
  y += 10;

  // ── BOTTOM SECTION: Bank/notes (left) | QR + Signature (right) ────────────
  const bottomH = 28;
  const bankW = usableW * 0.55;
  const sigW  = usableW - bankW;

  doc.setDrawColor(...grey);
  doc.setLineWidth(0.3);
  doc.rect(margin, y, usableW, bottomH);
  doc.line(margin + bankW, y, margin + bankW, y + bottomH);

  const hasBankDetails = pharmacy?.bank_name || pharmacy?.bank_account_no || pharmacy?.bank_ifsc;
  if (hasBankDetails) {
    doc.setFontSize(6.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(100, 100, 100);
    doc.text('BANK DETAILS', margin + 2, y + 5);
    doc.setTextColor(20, 20, 20);
    doc.setFont('helvetica', 'normal');
    let by = y + 10;
    if (pharmacy.bank_name) {
      doc.text(`Bank: ${pharmacy.bank_name}${pharmacy.bank_branch ? `, ${pharmacy.bank_branch}` : ''}`, margin + 2, by);
      by += 4.5;
    }
    if (pharmacy.bank_account_no) {
      doc.text(`A/C No: ${pharmacy.bank_account_no}`, margin + 2, by);
      by += 4.5;
    }
    if (pharmacy.bank_ifsc) {
      doc.text(`IFSC: ${pharmacy.bank_ifsc}`, margin + 2, by);
      by += 4.5;
    }
    if (pharmacy.upi_id) {
      doc.text(`UPI: ${pharmacy.upi_id}`, margin + 2, by);
    }
  } else if (sale.notes) {
    doc.setFontSize(7);
    doc.setFont('helvetica', 'italic');
    doc.setTextColor(80, 80, 80);
    doc.text(`Notes: ${sale.notes}`, margin + 2, y + 8, { maxWidth: bankW - 4 });
    doc.setTextColor(20, 20, 20);
  }

  // QR + signature (right)
  const sigX = margin + bankW;
  if (pharmacy?.payment_qr) {
    try { doc.addImage(pharmacy.payment_qr, sigX + 2, y + 2, 22, 22); } catch { /* ignore */ }
  }
  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(60, 60, 60);
  doc.text(`For ${pharmacy?.name || ''}`, sigX + 2 + (pharmacy?.payment_qr ? 25 : 0), y + 6, { maxWidth: sigW - 28 });
  doc.setFont('helvetica', 'bold');
  doc.text('Authorised Signatory', sigX + sigW / 2, y + bottomH - 4, { align: 'center' });

  // ── FOOTER ─────────────────────────────────────────────────────────────────
  doc.setDrawColor(...grey);
  doc.line(margin, pageH - 12, pageW - margin, pageH - 12);
  doc.setFontSize(6.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(130, 130, 130);
  doc.text('This is a computer generated invoice.', pageW / 2, pageH - 7, { align: 'center' });

  const filename = isReturn
    ? `CreditNote-${sale.local_invoice_no || sale.invoice_no || sale.id}.pdf`
    : `Invoice-${sale.local_invoice_no || sale.invoice_no || sale.id}.pdf`;
  return { doc, filename };
}

async function shareOrOpenPDF(doc, filename) {
  const { sharePdf } = await import('./pdf-share');
  await sharePdf(doc, filename);
}

export async function downloadSalesInvoicePDF(sale, items) {
  const { doc, filename } = await buildSalesInvoicePDF(sale, items);
  await shareOrOpenPDF(doc, filename);
}

export async function viewSalesInvoicePDF(sale, items) {
  const { doc, filename } = await buildSalesInvoicePDF(sale, items);
  await shareOrOpenPDF(doc, filename);
}
