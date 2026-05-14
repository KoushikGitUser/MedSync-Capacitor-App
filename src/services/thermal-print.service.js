import { Capacitor } from '@capacitor/core';
import { formatReceipt } from '@/utils/receipt-formatter';
import { buildEscPosBuffer } from '@/utils/escpos-commands';
import useSettingsStore from '@/stores/settingsStore';
import usePharmacyStore from '@/stores/pharmacyStore';

function getPrinterWidth() {
  const config = useSettingsStore.getState().printerConfig;
  return config?.paperWidth === '80mm' ? 48 : 32;
}

function getPharmacy() {
  return usePharmacyStore.getState().pharmacy;
}

const thermalPrintService = {
  /**
   * Returns true when running on a native device with a printer address configured.
   */
  isAvailable() {
    const config = useSettingsStore.getState().printerConfig;
    return Capacitor.isNativePlatform() && !!config?.address;
  },

  /**
   * Print a bill. Sends ESC/POS bytes to Bluetooth printer when available,
   * falls back to a styled print-preview window otherwise.
   *
   * @param {object} sale
   * @param {Array<object>} items
   */
  async printBill(sale, items) {
    const pharmacy = getPharmacy();
    const width = getPrinterWidth();
    const lines = formatReceipt(sale, items, pharmacy, { width });

    if (this.isAvailable()) {
      try {
        const buffer = buildEscPosBuffer(lines, { cut: true });
        await this._sendToPrinter(buffer);
        return;
      } catch {
        // Fall through to browser preview
      }
    }

    return this.printPreview(lines, width);
  },

  /**
   * Open a styled monospace print-preview window (browser fallback).
   *
   * @param {string[]} lines
   * @param {number} width - 32 or 48
   */
  async printPreview(lines, width = 32) {
    const receiptText = lines.join('\n');

    // On native iOS, use Web Share API (supported in WKWebView iOS 15+)
    if (Capacitor.isNativePlatform() && navigator.share) {
      await navigator.share({ title: 'Receipt', text: receiptText });
      return;
    }

    // Browser fallback
    const maxWidth = width >= 48 ? '380px' : '260px';
    const win = window.open('', '_blank', 'width=440,height=680');
    if (!win) return;

    const escaped = receiptText
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

    win.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Receipt</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { background: #fff; padding: 16px; }
    pre {
      font-family: 'Courier New', Courier, monospace;
      font-size: 12px;
      line-height: 1.45;
      white-space: pre-wrap;
      word-break: break-all;
      max-width: ${maxWidth};
      margin: 0 auto;
    }
    @media print {
      body { padding: 0; }
      pre { font-size: 10px; max-width: 100%; }
    }
  </style>
</head>
<body>
  <pre>${escaped}</pre>
  <script>window.onload = function() { window.print(); }<\/script>
</body>
</html>`);
    win.document.close();
  },

  /**
   * Print a short test receipt to verify printer is working.
   */
  async testPrint() {
    const pharmacy = getPharmacy();
    const width = getPrinterWidth();
    const testSale = {
      local_invoice_no: 'TEST-001',
      sale_date: new Date().toISOString(),
      customer_name: 'Test Customer',
      subtotal: 10000,
      discount_amount: 0,
      cgst_amount: 600,
      sgst_amount: 600,
      igst_amount: 0,
      round_off: 0,
      net_amount: 11200,
      payment_mode: 'cash',
    };
    const testItems = [
      {
        medicine_name: 'Paracetamol 500mg',
        batch_no: 'B001',
        expiry_date: '2026-12-31T00:00:00.000Z',
        qty: 10,
        selling_rate: 1000,
        total_amount: 11200,
        cgst_amount: 600,
        sgst_amount: 600,
        igst_amount: 0,
        discount_percent: 0,
        hsn_code: '3004',
      },
    ];
    const lines = formatReceipt(testSale, testItems, pharmacy, { width });
    return this.printPreview(lines, width);
  },

  /**
   * Connect to a Bluetooth thermal printer.
   * Requires @capacitor-community/bluetooth-serial plugin.
   *
   * @param {string} address - Bluetooth device MAC address
   */
  async connectPrinter(address) {
    const { BluetoothSerial } = await import('@capacitor-community/bluetooth-serial');
    await BluetoothSerial.connect({ address });
    const existing = useSettingsStore.getState().printerConfig || {};
    useSettingsStore.getState().setPrinterConfig({ ...existing, address });
  },

  /**
   * Disconnect from the current Bluetooth printer.
   */
  async disconnectPrinter() {
    try {
      const { BluetoothSerial } = await import('@capacitor-community/bluetooth-serial');
      await BluetoothSerial.disconnect();
    } catch {
      // Ignore errors on disconnect
    }
  },

  async _sendToPrinter(buffer) {
    const { BluetoothSerial } = await import('@capacitor-community/bluetooth-serial');
    // Convert Uint8Array to base64 string for the BT plugin
    const base64 = btoa(String.fromCharCode(...buffer));
    await BluetoothSerial.write({ value: base64 });
  },
};

export default thermalPrintService;
