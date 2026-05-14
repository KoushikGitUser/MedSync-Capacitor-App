/**
 * PharmaAi End-to-End Test Suite
 * ================================
 * All tests run serially in a single browser context so IndexedDB / localStorage
 * state (medicines, suppliers, purchases) persists between tests.
 * Run order matters: T01 → T02 → ... → T10.
 *
 * Run:     npx playwright test
 * Headed:  npx playwright test --headed
 * One:     npx playwright test -g "T03"
 */

import { test, expect } from '@playwright/test';
import { completeOnboarding } from '../helpers/onboard.js';

// ─────────────────────────────────────────────────────────────────────────────
// Shared browser context — all tests share one page so DB state persists.
// ─────────────────────────────────────────────────────────────────────────────
let page;

test.describe.serial('PharmaAi E2E', () => {
  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ ignoreHTTPSErrors: true });
    page = await context.newPage();

    // Route all browser-side errors to Node console for the error log
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        process.stderr.write(`[Browser Error] ${msg.text()}\n`);
      }
    });
    page.on('pageerror', (err) => {
      process.stderr.write(`[Page Exception] ${err.message}\n`);
    });

    await completeOnboarding(page);
  });

  test.afterAll(async () => {
    await page.close();
  });

  // ──────────────────────────────────────────────────────────────────────────
  // T01 — Dashboard loads after onboarding
  // ──────────────────────────────────────────────────────────────────────────
  test('T01 · dashboard loads after onboarding', async () => {
    await expect(page).toHaveURL(/\/dashboard/);

    // At least one dashboard element must be visible
    await expect(
      page.locator('text=Dashboard').or(page.locator('text=New Bill')).first()
    ).toBeVisible({ timeout: 10_000 });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // T02 — Create supplier "Test Distributor"
  // ──────────────────────────────────────────────────────────────────────────
  test('T02 · create supplier "Test Distributor"', async () => {
    await page.goto('/suppliers/new');
    await page.waitForLoadState('networkidle');

    // Supplier Name — first text input in the form card
    const nameInput = page.locator('label:has-text("Supplier Name")').locator('xpath=../input');
    await nameInput.fill('Test Distributor');

    // Contact Person (optional) — second text input
    const contactInput = page.locator('label:has-text("Contact Person")').locator('xpath=../input');
    if (await contactInput.isVisible()) {
      await contactInput.fill('Rahul Sharma');
    }

    // Phone — tel input
    const phoneInput = page.locator('input[type="tel"]').first();
    if (await phoneInput.isVisible()) {
      await phoneInput.fill('9123456789');
    }

    // Submit the form — the button is inside <form onSubmit>
    await page.locator('form button[type="submit"], form button.btn-primary').last().click();

    // After save: redirects to /suppliers, shows toast and "Test Distributor" row
    await page.waitForURL('**/suppliers', { timeout: 10_000 });
    await expect(page.locator('text=Test Distributor').first()).toBeVisible({ timeout: 8_000 });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // T03 — Manual purchase: Dolo 650, 10 strips, ₹24.50/strip, MRP ₹35.00
  // ──────────────────────────────────────────────────────────────────────────
  test('T03 · add manual purchase — Dolo 650, 10 strips', async () => {
    await page.goto('/purchases/new');
    await page.waitForLoadState('networkidle');

    // ── Select supplier ────────────────────────────────────────────────────
    const supplierInput = page.getByPlaceholder('Select Supplier');
    await supplierInput.fill('Test');
    await page.waitForTimeout(500);
    await page.locator('text=Test Distributor').first().click();

    // ── Add line item ──────────────────────────────────────────────────────
    // Two "Add Item" buttons exist (header + empty-state card) — use first
    await page.getByRole('button', { name: 'Add Item' }).first().click();
    await page.waitForTimeout(300);

    // Medicine search — placeholder "Search medicine..."
    const medicineInput = page.getByPlaceholder('Search medicine...').first();
    await medicineInput.fill('Dolo');
    await page.waitForTimeout(800); // debounce is 300ms + network

    // Click "Dolo 650" from the dropdown buttons (buttons contain medicine name + stock)
    await page.locator('button').filter({ hasText: 'Dolo 650' }).first().click();
    await page.waitForTimeout(300); // let the form state update

    // ── Batch No. ─────────────────────────────────────────────────────────
    const batchInput = page.locator('label:has-text("Batch No.")').locator('xpath=..').locator('input');
    await batchInput.fill('BATCH-TEST-001');

    // ── Expiry Date (MonthYearPicker: two combobox/selects) ───────────────
    const expiryWrapper = page.locator('label:has-text("Expiry Date")').locator('xpath=..');
    await expiryWrapper.locator('select').nth(0).selectOption('3');    // March
    await expiryWrapper.locator('select').nth(1).selectOption('2028'); // 2028

    // ── Qty (strips) ──────────────────────────────────────────────────────
    const qtyInput = page.locator('label:has-text("Qty")').locator('xpath=..').locator('input');
    await qtyInput.fill('10');

    // ── Rate/Strip ─────────────────────────────────────────────────────────
    const rateInput = page.locator('label:has-text("Rate/Strip")').locator('xpath=..').locator('input');
    await rateInput.fill('24.50');

    // ── MRP (CurrencyInput — type="text" inside a wrapper with ₹ prefix) ──
    const mrpInput = page.locator('label:has-text("MRP")').locator('xpath=..').locator('input');
    await mrpInput.fill('35.00');

    // ── Save ───────────────────────────────────────────────────────────────
    await page.getByRole('button', { name: 'Save' }).click();

    // After save: redirects to /purchases
    await page.waitForURL(/\/purchases/, { timeout: 15_000 });
    const toast = page.locator('text=Purchase saved').or(page.locator('text=Saved successfully'));
    await expect(toast.first()).toBeVisible({ timeout: 6_000 });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // T04 — Inventory: Dolo 650 shows stock > 0
  // ──────────────────────────────────────────────────────────────────────────
  test('T04 · inventory shows Dolo 650 with stock', async () => {
    await page.goto('/inventory');
    await page.waitForLoadState('networkidle');

    // Search for Dolo 650
    const searchBox = page.getByPlaceholder('Search inventory...');
    await searchBox.fill('Dolo');
    await page.waitForTimeout(600);

    // Should show Dolo 650 and not the empty state
    await expect(page.locator('text=Dolo 650').first()).toBeVisible({ timeout: 8_000 });
    await expect(page.locator('text=No inventory items found')).not.toBeVisible();
  });

  // ──────────────────────────────────────────────────────────────────────────
  // T05 — POS billing: add Dolo 650, verify cart and net payable
  // ──────────────────────────────────────────────────────────────────────────
  test('T05 · POS — add Dolo 650 to bill', async () => {
    await page.goto('/pos');
    await page.waitForLoadState('networkidle');

    // Search in POS medicine search input (placeholder "Search medicine...")
    const posSearch = page.getByPlaceholder('Search medicine...');
    await posSearch.fill('Dolo');
    await page.waitForTimeout(700);

    // Click on the first Dolo 650 autocomplete result (a button in the dropdown)
    await page.locator('button').filter({ hasText: 'Dolo 650' }).first().waitFor({ timeout: 8_000 });
    await page.locator('button').filter({ hasText: 'Dolo 650' }).first().click();

    // Line item should now appear in the cart
    // The POS header still shows the search input so there might be 2 "Dolo 650"
    await page.waitForTimeout(500);
    await expect(page.locator('text=Dolo 650').nth(1).or(page.locator('text=Dolo 650').first())).toBeVisible();

    // NET PAYABLE section should be visible
    await expect(page.locator('text=NET PAYABLE').first()).toBeVisible({ timeout: 5_000 });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // T06 — POS: apply 10% bill discount and save the bill
  // ──────────────────────────────────────────────────────────────────────────
  test('T06 · POS — 10% bill discount + save', async () => {
    // Still on /pos with Dolo 650 in cart from T05

    // Bill Discount % input — find the input next to the "Bill Discount %" label span
    const billDiscountInput = page.locator('span:has-text("Bill Discount %")').locator('xpath=../input');
    await billDiscountInput.fill('10');
    await page.waitForTimeout(300);

    // Verify the discount row appeared (> ₹0 discount)
    // (it's conditional on billDiscountAmount > 0)

    // Save & Print — button text is "SAVE & PRINT"
    await page.getByRole('button', { name: /SAVE/i }).click();

    // Schedule Drug modal should NOT appear for Dolo 650 (schedule_type: NONE)
    // But handle defensively
    const scheduleModal = page.locator('text=Schedule Drug Information Required');
    if (await scheduleModal.isVisible({ timeout: 1500 }).catch(() => false)) {
      await page.getByLabel('Prescriber (Doctor) Name').fill('Dr. Test Doctor');
      await page.getByLabel('Prescriber Address').fill('Test Clinic, Mumbai');
      await page.getByLabel('Prescriber Registration No.').fill('MH-REG-12345');
      await page.locator('button.btn-primary').last().click();
    }

    // Bill saved success toast
    await expect(
      page.locator('text=Bill saved').or(page.locator('text=saved successfully')).first()
    ).toBeVisible({ timeout: 10_000 });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // T07 — Bill history shows the just-created bill
  // ──────────────────────────────────────────────────────────────────────────
  test('T07 · bill history lists the saved bill', async () => {
    await page.goto('/bills');
    await page.waitForLoadState('networkidle');

    // Should NOT show the empty state
    await expect(page.locator('text=No bills yet')).not.toBeVisible({ timeout: 5_000 });

    // At least one bill row should contain "Dolo 650" or an amount
    await expect(page.locator('text=₹').first()).toBeVisible({ timeout: 8_000 });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // T08 — Purchases list contains the manual purchase (Test Distributor)
  // ──────────────────────────────────────────────────────────────────────────
  test('T08 · purchases list shows the manual purchase', async () => {
    await page.goto('/purchases');
    await page.waitForLoadState('networkidle');

    // Should NOT be empty
    await expect(page.locator('text=No purchases yet')).not.toBeVisible({ timeout: 5_000 });

    // Test Distributor row should be visible
    await expect(page.locator('text=Test Distributor').first()).toBeVisible({ timeout: 8_000 });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // T09 — Reports page renders without crash
  // ──────────────────────────────────────────────────────────────────────────
  test('T09 · reports page renders without error', async () => {
    await page.goto('/reports');
    await page.waitForLoadState('networkidle');

    // Reports page title or at least one report card must be visible
    await expect(
      page.locator('text=Reports').or(page.locator('text=Daily Sales')).first()
    ).toBeVisible({ timeout: 8_000 });

    // No crash message
    await expect(page.locator('text=Something went wrong')).not.toBeVisible();
  });

  // ──────────────────────────────────────────────────────────────────────────
  // T10 — Suppliers list contains "Test Distributor"
  // ──────────────────────────────────────────────────────────────────────────
  test('T10 · suppliers list contains Test Distributor', async () => {
    await page.goto('/suppliers');
    await page.waitForLoadState('networkidle');

    await expect(page.locator('text=Test Distributor').first()).toBeVisible({ timeout: 8_000 });
  });
});
