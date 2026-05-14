import { useState, useCallback } from 'react';
import useGeminiOcr, { getGeminiApiKey } from './useGeminiOcr';
import useOcr from './useOcr';

/**
 * Online-first OCR hook.
 *
 * 1. If a Gemini API key is configured, tries Gemini first (AI vision).
 * 2. On any Gemini failure (network, quota, bad JSON), falls back to Tesseract (local).
 * 3. If no API key, goes straight to Tesseract.
 *
 * Returns:
 *   recognize(file) → Promise<{ parsed?, rawText?, method: 'gemini' | 'tesseract' }>
 *   progress          0-100  (unified across both engines)
 *   method            null | 'gemini' | 'tesseract'  (set after success)
 *   lastBase64        base64 JPEG from last Gemini scan (for verification reuse)
 */
export default function useOcrWithFallback() {
  const gemini = useGeminiOcr();
  const tesseract = useOcr();

  const [progress, setProgress] = useState(0);
  const [method, setMethod] = useState(null);

  const recognize = useCallback(async (file) => {
    setMethod(null);
    setProgress(0);

    const hasKey = !!getGeminiApiKey();

    // ── Try Gemini first ──
    if (hasKey) {
      // When a Gemini key is configured, NEVER fall back to Tesseract.
      // Tesseract produces garbage on Indian pharmacy invoices.
      // Any failure surfaces as a user-visible error so they can retry.
      const result = await gemini.recognize(file);
      const { _base64: base64, ...parsed } = result;
      setProgress(100);
      setMethod('gemini');
      return { parsed, method: 'gemini', base64 };
    }

    // ── Tesseract (only used when no Gemini key is configured) ──
    const rawText = await tesseract.recognize(file);
    setProgress(100);
    setMethod('tesseract');
    return { rawText, method: 'tesseract' };
  }, [gemini, tesseract]);

  // Blend progress from whichever engine is active
  const blendedProgress = method
    ? progress
    : Math.max(progress, gemini.progress > 0 ? Math.round(gemini.progress * 0.5) : 0,
        tesseract.progress > 0 ? 50 + Math.round(tesseract.progress * 0.5) : 0);

  return { recognize, progress: blendedProgress, method, lastBase64: gemini.lastBase64 };
}
