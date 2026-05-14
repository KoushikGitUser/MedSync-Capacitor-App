/**
 * Shared onboarding helper.
 * Completes the 4-step onboarding flow and returns to the dashboard.
 * Call this in beforeAll inside a test.describe.serial block.
 *
 * @param {import('@playwright/test').Page} page
 */
export async function completeOnboarding(page) {
  // ── Block WASM so app falls back to localStorage mode immediately ────────
  // jeep-sqlite tries to load a WASM binary; when it fails it throws an
  // Aborted() exception that crashes the browser tab. We intercept and abort
  // the WASM request before it gets there — the 2s timeout + try-catch in
  // db.js then gracefully falls back to localStorage storage.
  await page.route('**/*.wasm', (route) => route.abort());
  await page.route('**/*wasm*', (route) => route.abort());

  await page.goto('/onboarding');
  await page.waitForLoadState('domcontentloaded');
  // Give the app's bootstrap (React + i18n + init) time to render
  await page.waitForTimeout(2000);

  // ── Step 1: Pharmacy Details ──────────────────────────────────────────────
  // Labels use class-based styling without htmlFor — use parent-sibling selectors
  await page.locator('label:has-text("Pharmacy Name")').locator('xpath=../input').fill('Test Pharmacy');
  await page.locator('label:has-text("Owner Name")').locator('xpath=../input').first().fill('Test Owner');
  // Phone — the input has placeholder "9876543210"
  await page.getByPlaceholder('9876543210').fill('9876543210');
  // Password — placeholder "Min 6 chars"
  await page.getByPlaceholder('Min 6 chars').fill('test1234');
  // Confirm Password — placeholder "Re-enter"
  await page.getByPlaceholder('Re-enter').fill('test1234');
  // Drug License No.
  await page.locator('label:has-text("Drug License Number")').locator('xpath=../input').fill('MH-123456');
  // State — select dropdown
  await page.locator('label:has-text("State")').locator('xpath=../select').selectOption('Maharashtra');
  // Entity type defaults to "Retailer" — leave as-is
  // Click Next
  await page.getByRole('button', { name: 'Next' }).click();

  // ── Step 2: Device Setup ──────────────────────────────────────────────────
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'Next' }).click();

  // ── Step 3: Printer Setup ─────────────────────────────────────────────────
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'Skip for now' }).click();

  // ── Step 4: Medicine Database ─────────────────────────────────────────────
  await page.waitForTimeout(500);
  // Load 50 sample medicines (creates batches with stock)
  await page.getByRole('button', { name: 'Load 50 Sample Medicines' }).click();

  // Wait for seeding to complete — button text changes to "X medicines loaded"
  await page.waitForFunction(
    () => {
      const btns = [...document.querySelectorAll('button:disabled')];
      return btns.some((b) => b.textContent.includes('loaded'));
    },
    { timeout: 30_000 }
  );

  // Click "Start Using MedSync Pro" (finish button)
  await page.getByRole('button', { name: 'Start Using MedSync Pro' }).click();

  // ── Wait for dashboard ────────────────────────────────────────────────────
  await page.waitForURL('**/dashboard', { timeout: 20_000 });

  // Handle PIN setup modal if it appears — click "Skip for now"
  try {
    const skipPin = page.getByRole('button', { name: 'Skip for now' });
    if (await skipPin.isVisible({ timeout: 3000 })) {
      await skipPin.click();
    }
  } catch {
    // Modal didn't appear — that's fine
  }

  await page.waitForLoadState('networkidle');
}
