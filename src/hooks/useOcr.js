import { useRef, useState, useCallback, useEffect } from 'react';

/**
 * Normalize image orientation using a canvas.
 * iOS camera stores pixels in sensor orientation but writes EXIF rotation.
 * Tesseract ignores EXIF → reads image sideways.
 * createImageBitmap() respects EXIF, so drawing to canvas gives upright pixels.
 */
async function normalizeOrientation(file) {
  try {
    const bitmap = await createImageBitmap(file);
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    canvas.getContext('2d').drawImage(bitmap, 0, 0);
    bitmap.close();
    return await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
  } catch {
    return file; // fallback: pass original if canvas fails
  }
}

/**
 * Hook that manages a Tesseract.js worker lifecycle.
 *
 * Usage:
 *   const { recognize, progress, isReady, error } = useOcr();
 *   const text = await recognize(imageFile);
 *
 * The worker is created on first call to recognize() and terminated when the
 * component unmounts. Tesseract.js is dynamically imported so it doesn't
 * bloat the initial bundle.
 */
export default function useOcr() {
  const workerRef = useRef(null);
  const [progress, setProgress] = useState(0);   // 0-100
  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState(null);

  // Terminate worker on unmount
  useEffect(() => {
    return () => {
      if (workerRef.current) {
        workerRef.current.terminate().catch(() => {});
        workerRef.current = null;
      }
    };
  }, []);

  const getWorker = useCallback(async () => {
    if (workerRef.current) return workerRef.current;

    // Dynamic import — only loaded when OCR is actually used
    const { createWorker } = await import('tesseract.js');

    const worker = await createWorker('eng', 1, {
      // Use the bundled/CDN assets — no need for local tessdata copy with v5
      logger: (m) => {
        if (m.status === 'recognizing text') {
          setProgress(Math.round((m.progress || 0) * 100));
        }
      },
    });

    workerRef.current = worker;
    setIsReady(true);
    return worker;
  }, []);

  const recognize = useCallback(
    async (imageFile) => {
      setError(null);
      setProgress(0);
      try {
        const worker = await getWorker();
        const normalized = await normalizeOrientation(imageFile);
        const { data } = await worker.recognize(normalized);
        setProgress(100);
        return data.text;
      } catch (err) {
        setError(err?.message || 'OCR failed');
        throw err;
      }
    },
    [getWorker]
  );

  return { recognize, progress, isReady, error };
}
