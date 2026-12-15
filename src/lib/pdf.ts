import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export { pdfjsLib };

const bytesCache = new Map<string, Uint8Array>();

export async function loadPdfBytes(paperId: string, force = false): Promise<Uint8Array> {
  if (!force && bytesCache.has(paperId)) return bytesCache.get(paperId)!;
  const raw = await window.lumen.files.readPdf(paperId);
  const bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw);
  bytesCache.set(paperId, bytes);
  return bytes;
}

export async function openPdfDocument(paperId: string) {
  const bytes = await loadPdfBytes(paperId);
  const task = pdfjsLib.getDocument({
    data: bytes.slice(),
    useSystemFonts: true,
    isEvalSupported: false,
    disableFontFace: false,
  });
  return task.promise;
}

export function clearPaperPdfCache(paperId: string) {
  bytesCache.delete(paperId);
}
