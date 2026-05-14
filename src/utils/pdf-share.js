// Cross-platform PDF share helper.
//
// Background: jspdf can produce a Blob, but `navigator.share({ files })` is
// unreliable on Android WebView — it silently no-ops or only offers text
// sharing. The fix is to write the PDF to the app's cache directory via
// Capacitor Filesystem and share its URI via Capacitor Share, which routes
// through Android FileProvider (already declared in AndroidManifest.xml).
//
// On the web (browser), we fall back to opening the PDF in a new tab.

/**
 * Share or open a generated jspdf document.
 * @param {jsPDF} doc — the jspdf instance
 * @param {string} filename — e.g. "Invoice-INV-00001.pdf"
 * @param {string} [title] — share-sheet title
 */
export async function sharePdf(doc, filename, title = filename) {
  const { Capacitor } = await import('@capacitor/core');

  if (!Capacitor.isNativePlatform()) {
    // Web: open blob URL in a new tab — works in browsers.
    window.open(doc.output('bloburl'), '_blank', 'noopener,noreferrer');
    return;
  }

  // Native: write to cache dir, then share via Capacitor Share plugin.
  const [{ Filesystem, Directory }, { Share }] = await Promise.all([
    import('@capacitor/filesystem'),
    import('@capacitor/share'),
  ]);

  // jspdf returns "data:application/pdf;filename=...;base64,XXXX" — strip prefix
  const dataUri = doc.output('datauristring', { filename });
  const base64 = dataUri.split(',', 2)[1];

  const writeResult = await Filesystem.writeFile({
    path: filename,
    data: base64,
    directory: Directory.Cache,
  });

  // Cache writes return a fully qualified file:// URI — use that directly.
  // (Some Capacitor Filesystem versions return only `uri`; some `path`. Try uri first.)
  const fileUri = writeResult?.uri || writeResult?.path;

  await Share.share({
    title,
    url: fileUri,
    dialogTitle: title,
  });
}
