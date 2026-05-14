import usePharmacyStore from '@/stores/pharmacyStore';
import { paiseToRupee } from './money';
import { formatDate } from './date';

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
    const cgst    = paiseToRupee(item.cgst_amount || 0);
    const sgst    = paiseToRupee(item.sgst_amount || 0);
    const igst    = paiseToRupee(item.igst_amount || 0);
    groups[rate].taxable += totalAmt - cgst - sgst - igst;
    groups[rate].cgst    += cgst;
    groups[rate].sgst    += sgst;
    groups[rate].igst    += igst;
  }
  return groups;
}

// ── Main PDF generator ────────────────────────────────────────────────────────

/**
 * Generate and download a professional GST-compliant A4 tax invoice PDF.
 * @param {object} invoice  - Invoice record
 * @param {Array}  items    - Invoice line items
 * @param {object} party    - Full party record
 */
async function buildWholesaleInvoicePDF(invoice, items, party) {
  const pharmacy = usePharmacyStore.getState().pharmacy;

  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.width;   // 210
  const pageH = doc.internal.pageSize.height;  // 297
  const margin = 12;
  const usableW = pageW - 2 * margin;           // 186
  const blue = [30, 100, 200];
  const lightBlue = [235, 242, 255];
  const grey = [180, 180, 180];
  let y = margin;

  // ── HEADER ─────────────────────────────────────────────────────────────────
  // Logo (top-left, if available)
  const logoH = 16;
  const logoW = 40;
  if (pharmacy?.logo) {
    try {
      doc.addImage(pharmacy.logo, margin, y, logoW, logoH);
    } catch { /* ignore invalid image */ }
  }

  // Company name (centered bold)
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(20, 20, 20);
  doc.text(pharmacy?.name || 'WHOLESALER', pageW / 2, y + 7, { align: 'center' });

  // "GST INVOICE" badge (top-right)
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...blue);
  doc.text('GST INVOICE', pageW - margin, y + 4, { align: 'right' });
  doc.setTextColor(20, 20, 20);

  y += logoH + 2;

  // Address line
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'normal');
  const addrParts = [pharmacy?.address_line1, pharmacy?.city, pharmacy?.state, pharmacy?.pincode].filter(Boolean);
  if (addrParts.length) {
    doc.text(addrParts.join(', '), pageW / 2, y, { align: 'center' });
    y += 4.5;
  }

  // Contact line
  const contactParts = [];
  if (pharmacy?.phone) contactParts.push(`Ph: ${pharmacy.phone}`);
  if (pharmacy?.email) contactParts.push(`Email: ${pharmacy.email}`);
  if (contactParts.length) {
    doc.text(contactParts.join('  |  '), pageW / 2, y, { align: 'center' });
    y += 4.5;
  }

  // License line
  const licenseParts = [];
  if (pharmacy?.drug_license_no) licenseParts.push(`DL No: ${pharmacy.drug_license_no}`);
  if (pharmacy?.pan)             licenseParts.push(`PAN: ${pharmacy.pan}`);
  if (pharmacy?.gstin)           licenseParts.push(`GSTIN: ${pharmacy.gstin}`);
  if (licenseParts.length) {
    doc.text(licenseParts.join('  |  '), pageW / 2, y, { align: 'center' });
    y += 4.5;
  }

  // Divider
  doc.setDrawColor(...blue);
  doc.setLineWidth(0.6);
  doc.line(margin, y, pageW - margin, y);
  y += 5;

  // ── BILL TO + INVOICE META (two-column box) ────────────────────────────────
  const boxH = 30;
  const halfW = usableW / 2;

  doc.setDrawColor(...grey);
  doc.setLineWidth(0.3);
  doc.rect(margin, y, usableW, boxH);
  // vertical divider
  doc.line(margin + halfW, y, margin + halfW, y + boxH);

  // — LEFT: Bill To —
  doc.setFontSize(6.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(100, 100, 100);
  doc.text('BILL TO', margin + 2, y + 5);
  doc.setTextColor(20, 20, 20);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text(party?.name || invoice.party_name || '', margin + 2, y + 11);

  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'normal');
  const partyAddr = [party?.address, party?.city, party?.state, party?.pincode].filter(Boolean).join(', ');
  if (partyAddr) {
    doc.text(partyAddr, margin + 2, y + 16.5);
  }
  const partyInfo = [];
  if (party?.gstin)           partyInfo.push(`GSTIN: ${party.gstin}`);
  if (party?.drug_license_no) partyInfo.push(`DL: ${party.drug_license_no}`);
  if (partyInfo.length) {
    doc.text(partyInfo.join('  |  '), margin + 2, y + 22);
  }
  if (party?.phone) {
    doc.text(`Ph: ${party.phone}`, margin + 2, y + 27);
  }

  // — RIGHT: Invoice meta —
  const rx = margin + halfW + 3;
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'bold');
  doc.text(`Invoice No: ${invoice.local_invoice_no || invoice.invoice_no || '-'}`, rx, y + 6);
  doc.setFont('helvetica', 'normal');
  doc.text(`Date: ${formatDate(invoice.invoice_date)}`, rx, y + 11);
  doc.text(`Payment: ${(invoice.payment_mode || 'credit').toUpperCase()}`, rx, y + 16);
  if (invoice.eway_bill_no) {
    doc.text(`E-way Bill: ${invoice.eway_bill_no}`, rx, y + 21);
  }
  if (invoice.due_date) {
    doc.text(`Due Date: ${formatDate(invoice.due_date)}`, rx, y + 26);
  }

  y += boxH + 6;

  // ── LINE ITEMS TABLE ───────────────────────────────────────────────────────
  const tableHead = [[
    '#', 'Product / Medicine', 'HSN',
    'Qty', 'Free', 'Batch', 'Exp',
    'MRP', 'PTR', 'Disc%', 'GST%', 'Amount (₹)',
  ]];

  const tableBody = items.map((item, i) => [
    i + 1,
    item.medicine_name || '-',
    item.hsn_code || '-',
    item.qty,
    item.free_qty > 0 ? item.free_qty : '-',
    item.batch_no || '-',
    item.expiry_date ? formatDate(item.expiry_date) : '-',
    paiseToRupee(item.mrp || 0).toFixed(2),
    paiseToRupee(item.selling_rate || 0).toFixed(2),
    item.trade_discount > 0 ? item.trade_discount + '%' : '-',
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
      fontSize: 6.5,
      fontStyle: 'bold',
      cellPadding: 1.5,
    },
    bodyStyles: { fontSize: 6.5, cellPadding: 1.5 },
    alternateRowStyles: { fillColor: lightBlue },
    columnStyles: {
      0:  { cellWidth: 6,  halign: 'center' },
      1:  { cellWidth: 50 },
      2:  { cellWidth: 16 },
      3:  { cellWidth: 10, halign: 'right' },
      4:  { cellWidth: 10, halign: 'right' },
      5:  { cellWidth: 18 },
      6:  { cellWidth: 14 },
      7:  { cellWidth: 17, halign: 'right' },
      8:  { cellWidth: 16, halign: 'right' },
      9:  { cellWidth: 11, halign: 'right' },
      10: { cellWidth: 10, halign: 'right' },
      11: { cellWidth: 14, halign: 'right' },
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
        5: { cellWidth: 47, halign: 'right' },
      },
      margin: { left: margin, right: margin },
    });

    y = doc.lastAutoTable.finalY + 5;
  }

  // ── FINANCIAL SUMMARY (right-aligned block) ────────────────────────────────
  const summaryLabelX = pageW - margin - 66;
  const summaryValueX = pageW - margin;

  const summaryRows = [
    ['Subtotal', paiseToRupee(invoice.total_amount || 0).toFixed(2)],
  ];
  if ((invoice.discount_amount || 0) > 0) {
    summaryRows.push(['Discount', `-${paiseToRupee(invoice.discount_amount).toFixed(2)}`]);
  }
  if ((invoice.cgst_amount || 0) > 0) summaryRows.push(['CGST', paiseToRupee(invoice.cgst_amount).toFixed(2)]);
  if ((invoice.sgst_amount || 0) > 0) summaryRows.push(['SGST', paiseToRupee(invoice.sgst_amount).toFixed(2)]);
  if ((invoice.igst_amount || 0) > 0) summaryRows.push(['IGST', paiseToRupee(invoice.igst_amount).toFixed(2)]);

  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(50, 50, 50);
  summaryRows.forEach(([label, value]) => {
    doc.text(label, summaryLabelX, y);
    doc.text(`₹ ${value}`, summaryValueX, y, { align: 'right' });
    y += 5;
  });

  // Grand total line
  doc.setDrawColor(...blue);
  doc.setLineWidth(0.4);
  doc.line(summaryLabelX, y, summaryValueX, y);
  y += 4;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(20, 20, 20);
  doc.text('Grand Total', summaryLabelX, y);
  doc.text(`₹ ${paiseToRupee(invoice.net_amount || 0).toFixed(2)}`, summaryValueX, y, { align: 'right' });
  y += 8;

  // ── AMOUNT IN WORDS ────────────────────────────────────────────────────────
  const rupees = Math.floor(paiseToRupee(invoice.net_amount || 0));
  const paise  = Math.round((paiseToRupee(invoice.net_amount || 0) - rupees) * 100);
  let amountWords = `Rupees ${numberToWords(rupees)}`;
  if (paise > 0) amountWords += ` and ${numberToWords(paise)} Paise`;
  amountWords += ' Only';

  doc.setFontSize(8);
  doc.setFont('helvetica', 'italic');
  doc.setTextColor(60, 60, 60);
  doc.text(amountWords, margin, y, { maxWidth: usableW });
  doc.setTextColor(20, 20, 20);
  y += 10;

  // ── BOTTOM SECTION: Bank details (left) | QR + Signature (right) ──────────
  const bottomH = 28;
  const bankW = usableW * 0.55;
  const sigW  = usableW - bankW;

  doc.setDrawColor(...grey);
  doc.setLineWidth(0.3);
  doc.rect(margin, y, usableW, bottomH);
  doc.line(margin + bankW, y, margin + bankW, y + bottomH);

  // Bank details (left box)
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
  }

  // QR code + signature (right box)
  const sigX = margin + bankW;
  const qrSize = 22;
  if (pharmacy?.payment_qr) {
    try {
      doc.addImage(pharmacy.payment_qr, sigX + 2, y + 2, qrSize, qrSize);
    } catch { /* ignore invalid QR image */ }
  }

  const sigTextX = sigX + sigW / 2 + (pharmacy?.payment_qr ? qrSize / 2 + 2 : 0);
  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(60, 60, 60);
  doc.text(`For ${pharmacy?.name || ''}`, sigX + 2 + (pharmacy?.payment_qr ? qrSize + 3 : 0), y + 6, { maxWidth: sigW - qrSize - 6 });
  doc.setFont('helvetica', 'bold');
  doc.text('Authorised Signatory', sigX + sigW / 2, y + bottomH - 4, { align: 'center' });

  y += bottomH + 4;

  // ── FOOTER ─────────────────────────────────────────────────────────────────
  doc.setDrawColor(...grey);
  doc.line(margin, pageH - 12, pageW - margin, pageH - 12);
  doc.setFontSize(6.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(130, 130, 130);
  doc.text('This is a computer generated invoice.', pageW / 2, pageH - 7, { align: 'center' });

  const filename = `Invoice-${invoice.local_invoice_no || invoice.invoice_no}.pdf`;
  return { doc, filename };
}

export async function downloadWholesaleInvoicePDF(invoice, items, party) {
  const { doc, filename } = await buildWholesaleInvoicePDF(invoice, items, party);
  const { sharePdf } = await import('./pdf-share');
  await sharePdf(doc, filename);
}

export async function viewWholesaleInvoicePDF(invoice, items, party) {
  const { doc, filename } = await buildWholesaleInvoicePDF(invoice, items, party);
  const { sharePdf } = await import('./pdf-share');
  await sharePdf(doc, filename);
}
