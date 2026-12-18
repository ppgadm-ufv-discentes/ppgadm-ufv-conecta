/**
 * Leitura de editais em PDF: texto separado por página (para citar a página da evidência).
 * Usa a biblioteca unpdf (pdf.js empacotado para servidor/serverless). PDFs digitalizados (só imagem)
 * não têm texto: nesse caso o edital fica para conferência manual.
 */
import type { PagedText } from "./extract";

export const MAX_PDF_PAGES = 120;

export async function pdfToPages(bytes: Uint8Array): Promise<PagedText & { totalPages: number; scanned: boolean }> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(bytes), { verbosity: 0 });
  try {
    const total = pdf.numPages;
    const { text } = await extractText(pdf, { mergePages: false });
    const pages = (Array.isArray(text) ? text : [text]).slice(0, MAX_PDF_PAGES).map((t) => t.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n"));
    const chars = pages.reduce((n, p) => n + p.trim().length, 0);
    return { pages, pdf: true, totalPages: total, scanned: chars < 200 };
  } finally {
    await pdf.cleanup().catch(() => {});
  }
}

export function looksLikePdf(bytes: Uint8Array, contentType = "") {
  return /pdf/i.test(contentType) || (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46);
}
