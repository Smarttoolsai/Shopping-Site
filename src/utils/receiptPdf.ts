import type { OrderReceipt, ReceiptLanguage } from '../types/commerce';
import { buildReceiptPdfFilename, getReceiptLabels, toLocalizedDigits } from './receiptEngine';

const A4_WIDTH_MM = 210;
const A4_HEIGHT_MM = 297;
const MARGIN_X_MM = 10;
const MARGIN_TOP_MM = 10;
const MARGIN_BOTTOM_MM = 14;
const CONTENT_WIDTH_MM = A4_WIDTH_MM - MARGIN_X_MM * 2;
const CONTENT_HEIGHT_MM = A4_HEIGHT_MM - MARGIN_TOP_MM - MARGIN_BOTTOM_MM;

async function waitForAssets(element: HTMLElement): Promise<void> {
  if (typeof document !== 'undefined' && 'fonts' in document && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed even if font readiness rejects
    }
  }
  const images = Array.from(element.querySelectorAll('img'));
  await Promise.all(
    images.map(
      (img) =>
        new Promise<void>((resolve) => {
          if (img.complete && img.naturalWidth > 0) {
            resolve();
            return;
          }
          const done = () => resolve();
          img.addEventListener('load', done, { once: true });
          img.addEventListener('error', done, { once: true });
          setTimeout(done, 4000);
        })
    )
  );
  // Brief paint tick so webfonts settle inside HarfBuzz text shaping
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

/**
 * Generates and downloads a multi-page A4 PDF using browser-native Unicode Bengali
 * shaping (Hind Siliguri via HarfBuzz) captured at high DPI and sliced cleanly on
 * row boundaries so large orders never clip text across pages.
 * Lazy-loads html2canvas-pro and jspdf so initial storefront bundle size is unaffected.
 */
export async function downloadReceiptPdf(
  element: HTMLElement,
  receipt: OrderReceipt,
  displayLanguage: ReceiptLanguage
): Promise<string> {
  await waitForAssets(element);

  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import('html2canvas-pro'),
    import('jspdf'),
  ]);

  const targetRect = element.getBoundingClientRect();
  const baseWidthPx = Math.max(760, Math.round(targetRect.width || element.scrollWidth || 794));

  const scale = 2;
  const canvas = await html2canvas(element, {
    scale,
    useCORS: true,
    allowTaint: false,
    backgroundColor: '#FFFFFF',
    logging: false,
    width: baseWidthPx,
    windowWidth: baseWidthPx,
    scrollX: 0,
    scrollY: 0,
  });

  const pxPerMm = canvas.width / CONTENT_WIDTH_MM;
  const pageHeightPx = Math.floor(CONTENT_HEIGHT_MM * pxPerMm);

  // Collect vertical positions of safe page-break boundaries (table rows, sections, cards)
  const breakCandidatesPx: number[] = [];
  const rowElements = Array.from(element.querySelectorAll('[data-pdf-block="true"]'));
  for (const row of rowElements) {
    const r = row.getBoundingClientRect();
    const bottomRelPx = Math.round(((r.bottom - targetRect.top) / (targetRect.width || baseWidthPx)) * canvas.width);
    const topRelPx = Math.round(((r.top - targetRect.top) / (targetRect.width || baseWidthPx)) * canvas.width);
    if (topRelPx > 0 && topRelPx < canvas.height) {
      breakCandidatesPx.push(topRelPx);
    }
    if (bottomRelPx > 0 && bottomRelPx < canvas.height) {
      breakCandidatesPx.push(bottomRelPx);
    }
  }
  const uniqueBreaks = Array.from(new Set(breakCandidatesPx)).sort((a, b) => a - b);

  // Compute page slice ranges respecting block boundaries
  const slices: Array<{ startPx: number; endPx: number }> = [];
  let cursorPx = 0;
  while (cursorPx < canvas.height - 2) {
    const idealEndPx = cursorPx + pageHeightPx;
    if (idealEndPx >= canvas.height) {
      slices.push({ startPx: cursorPx, endPx: canvas.height });
      break;
    }

    // Find the last safe boundary strictly above idealEndPx (at least 45% down the page)
    const minAcceptPx = cursorPx + Math.floor(pageHeightPx * 0.45);
    let safeEndPx = idealEndPx;
    for (let i = uniqueBreaks.length - 1; i >= 0; i -= 1) {
      const candidate = uniqueBreaks[i];
      if (candidate <= idealEndPx && candidate >= minAcceptPx) {
        safeEndPx = candidate;
        break;
      }
    }

    slices.push({ startPx: cursorPx, endPx: Math.max(cursorPx + 100, safeEndPx) });
    cursorPx = slices[slices.length - 1].endPx;
  }

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const labels = getReceiptLabels(displayLanguage);
  const totalPages = slices.length;

  const sliceCanvas = document.createElement('canvas');
  const sliceCtx = sliceCanvas.getContext('2d');

  slices.forEach((slice, index) => {
    if (index > 0) {
      pdf.addPage();
    }
    const sliceHeightPx = slice.endPx - slice.startPx;
    sliceCanvas.width = canvas.width;
    sliceCanvas.height = sliceHeightPx;
    if (sliceCtx) {
      sliceCtx.fillStyle = '#FFFFFF';
      sliceCtx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
      sliceCtx.drawImage(
        canvas,
        0,
        slice.startPx,
        canvas.width,
        sliceHeightPx,
        0,
        0,
        canvas.width,
        sliceHeightPx
      );
    }

    const sliceDataUrl = sliceCanvas.toDataURL('image/jpeg', 0.94);
    const sliceHeightMm = sliceHeightPx / pxPerMm;
    pdf.addImage(sliceDataUrl, 'JPEG', MARGIN_X_MM, MARGIN_TOP_MM, CONTENT_WIDTH_MM, sliceHeightMm, undefined, 'FAST');

    // Subtle footer with receipt number & page count (ASCII-safe so jsPDF footer never corrupts glyphs)
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    pdf.setTextColor(100, 116, 139);
    const footerLeft = `${receipt.issuer.brandName} · ${receipt.receiptNumber} · ${receipt.orderNumber}`;
    const pageText =
      displayLanguage === 'bn'
        ? `Page ${index + 1} / ${totalPages}`
        : `${labels.pageLabel} ${toLocalizedDigits(String(index + 1), displayLanguage)} / ${toLocalizedDigits(
            String(totalPages),
            displayLanguage
          )}`;
    pdf.text(footerLeft, MARGIN_X_MM, A4_HEIGHT_MM - 6);
    pdf.text(pageText, A4_WIDTH_MM - MARGIN_X_MM, A4_HEIGHT_MM - 6, { align: 'right' });
  });

  const filename = buildReceiptPdfFilename(receipt, displayLanguage);
  pdf.save(filename);
  return filename;
}

/**
 * Triggers native browser printing for the active receipt modal, temporarily setting
 * document.title so Save-as-PDF uses a meaningful receipt filename.
 */
export function printActiveReceipt(receipt: OrderReceipt, displayLanguage: ReceiptLanguage): void {
  const prevTitle = document.title;
  const filenameBase = buildReceiptPdfFilename(receipt, displayLanguage).replace(/\.pdf$/i, '');
  document.title = filenameBase;
  document.body.classList.add('receipt-print-active');

  const cleanup = () => {
    document.title = prevTitle;
    document.body.classList.remove('receipt-print-active');
    window.removeEventListener('afterprint', cleanup);
  };

  window.addEventListener('afterprint', cleanup);
  window.print();
  // Safety cleanup for browsers where afterprint may not fire
  setTimeout(cleanup, 2000);
}
