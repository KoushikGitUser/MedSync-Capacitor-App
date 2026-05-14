/**
 * generate-error-log.mjs
 * ─────────────────────
 * Reads test-results/results.json (Playwright JSON reporter output) and
 * writes a human-readable test-results/error-log.md with:
 *  - CRITICAL failures (assertion errors, crashes)
 *  - MODERATE issues (flaky retries, slow tests)
 *  - PASS summary
 *
 * Usage:  node tests/generate-error-log.mjs
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Results are written relative to playwright.config.js (medsync-app/)
// which puts them at PharmaAi/test-results/
const resultsPath = path.join(__dirname, '../../test-results/results.json');
const logPath = path.join(__dirname, '../../test-results/error-log.md');
const now = new Date().toISOString().split('T')[0];

if (!fs.existsSync(resultsPath)) {
  console.error('No results.json found — run `npx playwright test` first.');
  process.exit(1);
}

const results = JSON.parse(fs.readFileSync(resultsPath, 'utf8'));

const lines = [
  `# Error Log — ${now}`,
  '',
  `> Generated from Playwright test run`,
  '',
];

const suites = results.suites || [];

let totalTests = 0;
let passed = 0;
let failed = 0;
let skipped = 0;

const failures = [];

function processSpec(spec) {
  for (const test of (spec.tests || [])) {
    totalTests++;
    const status = test.results?.[0]?.status || 'unknown';
    const title = test.title;
    const file = spec.file || '';

    if (status === 'passed') {
      passed++;
    } else if (status === 'failed' || status === 'timedOut') {
      failed++;
      const result = test.results?.[0] || {};
      const errorMsg = result.error?.message || result.error?.value || 'No error message';
      const errorSnippet = errorMsg.split('\n').slice(0, 5).join('\n');
      const duration = result.duration || 0;

      // Classify severity
      const isCrash = errorMsg.includes('crashed') || errorMsg.includes('Page crashed');
      const isTimeout = status === 'timedOut';
      const severity = isCrash ? 'CRITICAL' : isTimeout ? 'MODERATE' : 'CRITICAL';

      failures.push({ severity, title, file, errorSnippet, duration, status });
    } else {
      skipped++;
    }
  }
}

function processSuite(suite) {
  for (const spec of (suite.specs || [])) {
    processSpec(spec);
  }
  for (const child of (suite.suites || [])) {
    processSuite(child);
  }
}

for (const suite of suites) {
  processSuite(suite);
}

// Summary
lines.push(`## Summary`);
lines.push('');
lines.push(`| Status | Count |`);
lines.push(`|--------|-------|`);
lines.push(`| ✅ Passed | ${passed} |`);
lines.push(`| ❌ Failed | ${failed} |`);
lines.push(`| ⏭️ Skipped | ${skipped} |`);
lines.push(`| Total | ${totalTests} |`);
lines.push('');

if (failures.length === 0) {
  lines.push('## 🎉 All tests passed! No errors to report.');
} else {
  // Group by severity
  const critical = failures.filter((f) => f.severity === 'CRITICAL');
  const moderate = failures.filter((f) => f.severity === 'MODERATE');

  if (critical.length > 0) {
    lines.push('---');
    lines.push('');
    lines.push(`## CRITICAL Failures (${critical.length})`);
    lines.push('');
    for (const f of critical) {
      lines.push(`### ❌ ${f.title}`);
      lines.push(`- **File:** \`${f.file}\``);
      lines.push(`- **Status:** ${f.status}`);
      lines.push(`- **Duration:** ${(f.duration / 1000).toFixed(1)}s`);
      lines.push(`- **Error:**`);
      lines.push('```');
      lines.push(f.errorSnippet);
      lines.push('```');
      lines.push('');
    }
  }

  if (moderate.length > 0) {
    lines.push('---');
    lines.push('');
    lines.push(`## MODERATE Failures (${moderate.length})`);
    lines.push('');
    for (const f of moderate) {
      lines.push(`### ⚠️ ${f.title}`);
      lines.push(`- **File:** \`${f.file}\``);
      lines.push(`- **Status:** ${f.status} (timeout)`);
      lines.push(`- **Error:**`);
      lines.push('```');
      lines.push(f.errorSnippet);
      lines.push('```');
      lines.push('');
    }
  }
}

const logContent = lines.join('\n');
fs.mkdirSync(path.dirname(logPath), { recursive: true });
fs.writeFileSync(logPath, logContent, 'utf8');

console.log(`\n✅ Error log written to: ${logPath}`);
console.log(`   ${passed} passed, ${failed} failed, ${skipped} skipped`);

if (failed > 0) {
  process.exit(1);
}
