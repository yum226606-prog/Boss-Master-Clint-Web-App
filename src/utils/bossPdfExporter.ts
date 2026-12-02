/**
 * Zero-dependency Pure TypeScript PDF & Share Helper for Boss Aluminium & Glass.
 * Converts high-resolution HTML5 Canvas renders into valid A4 %PDF-1.4 files,
 * triggers native Capacitor Share / Web Share API with file objects (Step A),
 * falls back cleanly on Android APK WebView to auto-download + direct WhatsApp launch (Step B),
 * handles Blob downloads safely for explicit Download actions, and prints cleanly via hidden iframe.
 */
import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Printer } from '@bcyesil/capacitor-plugin-printer';

const asciiToBytes = (str: string): Uint8Array => {
  const bytes = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    bytes[i] = str.charCodeAt(i) & 0xff;
  }
  return bytes;
};

const dataUrlToJpegBytes = (dataUrl: string): Uint8Array => {
  const commaIdx = dataUrl.indexOf(',');
  const b64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
};

const blobToBase64 = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = res.indexOf(',');
      resolve(commaIdx >= 0 ? res.slice(commaIdx + 1) : res);
    };
    reader.onerror = () => reject(reader.error || new Error('Failed to encode file'));
    reader.readAsDataURL(blob);
  });

export interface PdfPageImage {
  jpegBytes: Uint8Array;
  widthPx: number;
  heightPx: number;
}

/**
 * Pure byte-level PDF builder for one or more JPEG page images mapped onto A4 (595.28 x 841.89 pt).
 */
export const buildPdfFromJpegPages = (pages: PdfPageImage[]): Blob => {
  const pageWidthPt = 595.28;
  const pageHeightPt = 841.89;

  const pageObjIds: number[] = [];
  const objects: { id: number; chunks: Uint8Array[] }[] = [];

  for (let i = 0; i < pages.length; i++) {
    const p = pages[i];
    const pageId = 3 + i * 3;
    const contentId = 4 + i * 3;
    const imgId = 5 + i * 3;
    pageObjIds.push(pageId);

    const drawW = pageWidthPt;
    const drawH = Math.min(pageHeightPt, (p.heightPx / p.widthPx) * pageWidthPt);
    const drawY = pageHeightPt - drawH;

    const contentStream = `q\n${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} 0 ${drawY.toFixed(2)} cm\n/Im0 Do\nQ\n`;
    const contentBytes = asciiToBytes(contentStream);

    objects.push({
      id: pageId,
      chunks: [
        asciiToBytes(
          `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidthPt.toFixed(2)} ${pageHeightPt.toFixed(
            2
          )}] /Resources << /XObject << /Im0 ${imgId} 0 R >> >> /Contents ${contentId} 0 R >>`
        ),
      ],
    });

    objects.push({
      id: contentId,
      chunks: [
        asciiToBytes(`<< /Length ${contentBytes.length} >>\nstream\n`),
        contentBytes,
        asciiToBytes(`\nendstream`),
      ],
    });

    objects.push({
      id: imgId,
      chunks: [
        asciiToBytes(
          `<< /Type /XObject /Subtype /Image /Width ${p.widthPx} /Height ${p.heightPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpegBytes.length} >>\nstream\n`
        ),
        p.jpegBytes,
        asciiToBytes(`\nendstream`),
      ],
    });
  }

  const catalogObj = {
    id: 1,
    chunks: [asciiToBytes(`<< /Type /Catalog /Pages 2 0 R >>`)],
  };
  const pagesObj = {
    id: 2,
    chunks: [
      asciiToBytes(
        `<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${
          pageObjIds.length
        } >>`
      ),
    ],
  };

  const allObjects = [catalogObj, pagesObj, ...objects].sort((a, b) => a.id - b.id);
  const parts: Uint8Array[] = [];
  let offset = 0;

  const pushBytes = (arr: Uint8Array) => {
    parts.push(arr);
    offset += arr.length;
  };

  pushBytes(asciiToBytes('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n'));

  const offsets: number[] = [0];
  for (const obj of allObjects) {
    offsets[obj.id] = offset;
    pushBytes(asciiToBytes(`${obj.id} 0 obj\n`));
    for (const c of obj.chunks) {
      pushBytes(c);
    }
    pushBytes(asciiToBytes('\nendobj\n'));
  }

  const xrefOffset = offset;
  const totalObjs = allObjects.length + 1;
  let xrefStr = `xref\n0 ${totalObjs}\n0000000000 65535 f \n`;
  for (let id = 1; id < totalObjs; id++) {
    xrefStr += `${String(offsets[id] || 0).padStart(10, '0')} 00000 n \n`;
  }
  xrefStr += `trailer\n<< /Size ${totalObjs} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  pushBytes(asciiToBytes(xrefStr));

  const blobParts: BlobPart[] = parts.map((chunk) => {
    const copy = new Uint8Array(chunk.length);
    copy.set(chunk);
    return copy.buffer;
  });

  return new Blob(blobParts, { type: 'application/pdf' });
};

/**
 * Slices a rendered HTMLCanvasElement cleanly into A4 page segments and produces a real %PDF-1.4 Blob.
 */
export const canvasToPdfBlob = (sourceCanvas: HTMLCanvasElement, bgFill = '#0B132B'): Blob => {
  const pageWidthPx = sourceCanvas.width;
  const maxPageHeightPx = Math.max(900, Math.floor(pageWidthPx * (841.89 / 595.28)));
  const totalHeight = sourceCanvas.height;
  const pageCount = Math.max(1, Math.ceil(totalHeight / maxPageHeightPx));

  const pages: PdfPageImage[] = [];

  for (let pageIdx = 0; pageIdx < pageCount; pageIdx++) {
    const sy = pageIdx * maxPageHeightPx;
    const sliceH = Math.min(maxPageHeightPx, totalHeight - sy);
    const outHeightPx = pageCount === 1 ? Math.max(sliceH, maxPageHeightPx) : maxPageHeightPx;

    const pageCanvas = document.createElement('canvas');
    pageCanvas.width = pageWidthPx;
    pageCanvas.height = outHeightPx;
    const pCtx = pageCanvas.getContext('2d');
    if (!pCtx) continue;

    pCtx.fillStyle = bgFill;
    pCtx.fillRect(0, 0, pageWidthPx, outHeightPx);
    pCtx.drawImage(sourceCanvas, 0, sy, pageWidthPx, sliceH, 0, 0, pageWidthPx, sliceH);

    const jpegDataUrl = pageCanvas.toDataURL('image/jpeg', 0.92);
    pages.push({
      jpegBytes: dataUrlToJpegBytes(jpegDataUrl),
      widthPx: pageWidthPx,
      heightPx: outHeightPx,
    });
  }

  return buildPdfFromJpegPages(pages);
};

/**
 * Converts an ordered array of A4 HTMLCanvasElements into a multi-page %PDF-1.4 Blob
 * without slicing mid-row.
 */
export const canvasesToPdfBlob = (canvases: HTMLCanvasElement[]): Blob => {
  const pages: PdfPageImage[] = [];
  for (const pageCanvas of canvases) {
    if (!pageCanvas) continue;
    const jpegDataUrl = pageCanvas.toDataURL('image/jpeg', 0.92);
    pages.push({
      jpegBytes: dataUrlToJpegBytes(jpegDataUrl),
      widthPx: pageCanvas.width,
      heightPx: pageCanvas.height,
    });
  }
  return buildPdfFromJpegPages(pages);
};

export const downloadBlobFile = (blob: Blob, filename: string): void => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 25000);
};

export const dataUrlToFile = (dataUrl: string, filename: string): File => {
  const commaIdx = dataUrl.indexOf(',');
  const header = commaIdx >= 0 ? dataUrl.slice(0, commaIdx) : '';
  const b64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const mimeMatch = header.match(/data:([^;]+);/);
  const mime = mimeMatch?.[1] || 'image/png';
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new File([bytes], filename, { type: mime });
};

export const downloadFilesSequentially = async (
  files: File[],
  delayMs = 420
): Promise<void> => {
  const valid = files.filter(Boolean);
  for (let idx = 0; idx < valid.length; idx++) {
    downloadBlobFile(valid[idx], valid[idx].name);
    if (idx < valid.length - 1) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
};

/**
 * Shares one or multiple PNG/PDF File objects via native Android Share Sheet (Capacitor Filesystem + Share)
 * or Browser/Desktop native navigator.share({ files }) WITHOUT blocking on strict canShare checks.
 * Falls back cleanly to sequential multi-file Downloads if OS multi-file share is unavailable.
 */
export const shareOrDownloadFiles = async ({
  files,
  title,
  alsoDownloadOnFallback = true,
}: {
  files: File[];
  title?: string;
  text?: string;
  alsoDownloadOnFallback?: boolean;
}): Promise<'shared' | 'downloaded' | 'cancelled'> => {
  const validFiles = files.filter(Boolean);
  if (validFiles.length === 0) return 'cancelled';
  const shareTitle =
    validFiles.length === 1
      ? validFiles[0].name || title || 'BOSS Quotation'
      : `${title || 'BOSS Quotation'} (${validFiles.length} Pages)`;

  // Step 1: Native Android / iOS Capacitor Share Sheet (when running inside Capacitor APK)
  if (Capacitor.isNativePlatform()) {
    try {
      const uris: string[] = [];
      for (const f of validFiles) {
        const base64Data = await blobToBase64(f);
        const safeName = f.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const written = await Filesystem.writeFile({
          path: safeName,
          data: base64Data,
          directory: Directory.Cache,
        });
        const fileUri = await Filesystem.getUri({
          path: safeName,
          directory: Directory.Cache,
        });
        uris.push(fileUri?.uri || written.uri);
      }
      await Share.share({
        title: shareTitle,
        files: uris,
        url: uris.length === 1 ? uris[0] : undefined,
        dialogTitle: 'Share Quotation via',
      });
      return 'shared';
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message.toLowerCase() : String(err || '').toLowerCase();
      if (msg.includes('cancel') || msg.includes('abort')) {
        return 'cancelled';
      }
      // Fall through cleanly to Web Share API / file download
    }
  }

  // Step 2: Windows .exe & Web Browser — call navigator.share directly with all File objects
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        files: validFiles,
        title: shareTitle,
      });
      return 'shared';
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') {
        return 'cancelled';
      }
      const msg = err instanceof Error ? err.message.toLowerCase() : String(err || '').toLowerCase();
      if (msg.includes('cancel') || msg.includes('abort')) {
        return 'cancelled';
      }
      // Older OS / WebView without multi-file share support -> fall through cleanly to auto-download
    }
  }

  // Step 3: Clean sequential file download fallback
  if (alsoDownloadOnFallback) {
    await downloadFilesSequentially(validFiles, 420);
    return 'downloaded';
  }

  return 'cancelled';
};

export const shareOrDownloadFile = async ({
  file,
  title,
  text,
  alsoDownloadOnFallback = true,
}: {
  file: File;
  title?: string;
  text?: string;
  alsoDownloadOnFallback?: boolean;
}): Promise<'shared' | 'downloaded' | 'cancelled'> =>
  shareOrDownloadFiles({
    files: [file],
    title,
    text,
    alsoDownloadOnFallback,
  });

/**
 * Generates strict multi-page A4 Portrait print HTML so each canvas prints cleanly on its own A4 sheet.
 */
export const buildMultiPageA4PrintHtml = (imageDataUrls: string[], title: string): string => {
  const safeTitle = String(title || 'Boss Aluminium & Glass')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const validUrls = imageDataUrls.filter(Boolean);
  const pagesHtml = validUrls
    .map(
      (url, idx) =>
        `<div class="a4-page"><img src="${url}" alt="${safeTitle} - Page ${idx + 1}" /></div>`
    )
    .join('\n');

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${safeTitle}</title>
<style>
  @page { size: A4 portrait; margin: 0; }
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    width: 100%;
    background: #0D1118;
  }
  .a4-page {
    width: 210mm;
    height: 297mm;
    margin: 0 auto;
    padding: 0;
    background: #0D1118;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    page-break-inside: avoid;
    break-inside: avoid;
    page-break-after: always;
    break-after: page;
  }
  .a4-page:last-child {
    page-break-after: auto;
    break-after: auto;
  }
  .a4-page img {
    width: 100%;
    height: 100%;
    max-width: 210mm;
    max-height: 297mm;
    object-fit: contain;
    display: block;
  }
</style>
</head>
<body>
  ${pagesHtml}
</body>
</html>`;
};

/**
 * Generates strict single-page A4 Portrait print HTML so single-page documents never split onto 2 pages.
 */
export const buildSinglePageA4PrintHtml = (imageDataUrl: string, title: string): string =>
  buildMultiPageA4PrintHtml([imageDataUrl], title);

/**
 * Triggers a clean single- or multi-page A4 print dialog via a dedicated hidden iframe.
 * Returns true if the browser actually opened the print dialog (`beforeprint` fired), false otherwise.
 */
export const triggerIframePrint = (
  imageDataUrlOrPages: string | string[],
  title: string
): Promise<boolean> =>
  new Promise((resolve) => {
    const pages = Array.isArray(imageDataUrlOrPages)
      ? imageDataUrlOrPages.filter(Boolean)
      : imageDataUrlOrPages
      ? [imageDataUrlOrPages]
      : [];
    if (typeof document === 'undefined' || pages.length === 0) {
      resolve(false);
      return;
    }

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.opacity = '0';
    iframe.style.pointerEvents = 'none';
    iframe.setAttribute('aria-hidden', 'true');

    let settled = false;
    const cleanup = (didPrint: boolean) => {
      if (settled) return;
      settled = true;
      setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 2500);
      resolve(didPrint);
    };

    iframe.onload = () => {
      const win = iframe.contentWindow;
      if (!win) {
        cleanup(false);
        return;
      }
      let beforePrintFired = false;
      const onBeforePrint = () => {
        beforePrintFired = true;
      };
      try {
        win.addEventListener('beforeprint', onBeforePrint, { once: true });
        win.focus();
        win.print();
      } catch {
        cleanup(false);
        return;
      }
      setTimeout(() => {
        cleanup(beforePrintFired);
      }, 350);
    };

    iframe.srcdoc = buildMultiPageA4PrintHtml(pages, title);

    document.body.appendChild(iframe);
    setTimeout(() => cleanup(false), 3000);
  });

/**
 * Executes real OS Print dialog from the Chrome-Style Print Preview modal:
 * - Android APK: uses @bcyesil/capacitor-plugin-printer native Android PrintManager dialog.
 * - Windows .exe / Web: uses dedicated A4 hidden iframe print, falling back to window.print().
 */
export const triggerNativeOrIframePrint = async (
  imageDataUrlOrPages: string | string[],
  title: string
): Promise<'printed' | 'fallback_needed'> => {
  const pages = Array.isArray(imageDataUrlOrPages)
    ? imageDataUrlOrPages.filter(Boolean)
    : imageDataUrlOrPages
    ? [imageDataUrlOrPages]
    : [];
  if (pages.length === 0) return 'fallback_needed';

  if (Capacitor.isNativePlatform()) {
    try {
      await Printer.print({
        content: buildMultiPageA4PrintHtml(pages, title),
        name: title || 'BOSS Quotation',
        orientation: 'portrait',
      });
      return 'printed';
    } catch {
      // Fall back to iframe / window print below
    }
  }

  const iframePrinted = await triggerIframePrint(pages, title);
  if (iframePrinted) {
    return 'printed';
  }

  if (typeof window !== 'undefined' && typeof window.print === 'function') {
    let nativeFired = false;
    const onBeforePrint = () => {
      nativeFired = true;
    };
    try {
      window.addEventListener('beforeprint', onBeforePrint, { once: true });
      window.print();
    } catch {
      // ignore
    } finally {
      window.removeEventListener('beforeprint', onBeforePrint);
    }
    if (nativeFired) {
      return 'printed';
    }
  }

  return 'fallback_needed';
};
