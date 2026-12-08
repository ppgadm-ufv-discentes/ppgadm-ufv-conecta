/**
 * Geração do calendário mensal em PDF (A4 paisagem) com pdf-lib — sem dependências nativas.
 */
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";
import { monthNamePt, zonedParts } from "@/lib/dates";
import type { CalendarItem } from "./items";

const WINANSI_EXTRA = new Set("€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ");

export function pdfSafe(s: string): string {
  let out = "";
  for (const ch of s.normalize("NFC")) {
    const c = ch.charCodeAt(0);
    if ((c >= 32 && c <= 126) || (c >= 160 && c <= 255) || WINANSI_EXTRA.has(ch)) out += ch;
    else if (ch === "\n" || ch === "\t") out += " ";
    else out += "?";
  }
  return out;
}

function hexToRgb(hex: string) {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex) ?? ["", "44", "44", "44"];
  return rgb(parseInt(m[1], 16) / 255, parseInt(m[2], 16) / 255, parseInt(m[3], 16) / 255);
}

function fit(font: PDFFont, text: string, size: number, maxWidth: number): string {
  let t = pdfSafe(text);
  if (font.widthOfTextAtSize(t, size) <= maxWidth) return t;
  while (t.length > 1 && font.widthOfTextAtSize(t + "…", size) > maxWidth) t = t.slice(0, -1);
  return t + "…";
}

export async function buildMonthPdf(opts: {
  year: number;
  month: number; // 1-12
  items: CalendarItem[];
  categories: { slug: string; name: string; color: string }[];
  siteUrl: string;
}): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Calendário ${monthNamePt(opts.month - 1)} de ${opts.year} — PPGADM UFV Conecta`);
  pdf.setCreator("PPGADM UFV Conecta");
  pdf.setLanguage("pt-BR");
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const W = 842;
  const H = 595;
  const M = 28;
  const ink = rgb(0.13, 0.13, 0.13);
  const muted = rgb(0.38, 0.38, 0.38);
  const line = rgb(0.82, 0.82, 0.82);
  const teal = hexToRgb("#00756A");
  const colorOf = new Map(opts.categories.map((c) => [c.slug, hexToRgb(c.color)]));
  const nameOf = new Map(opts.categories.map((c) => [c.slug, c.name]));

  const page = pdf.addPage([W, H]);
  const header = (p: PDFPage, subtitle: string) => {
    p.drawRectangle({ x: 0, y: H - 6, width: W, height: 6, color: teal });
    p.drawText(pdfSafe("PPGADM UFV Conecta"), { x: M, y: H - 32, size: 10, font: bold, color: teal });
    p.drawText(pdfSafe(subtitle), { x: M, y: H - 52, size: 17, font: bold, color: ink });
    p.drawText(pdfSafe("Iniciativa da representação discente do PPGADM/UFV — não é canal oficial da UFV. Horários de Brasília."), {
      x: M,
      y: H - 67,
      size: 7.5,
      font,
      color: muted,
    });
  };
  header(page, `Calendário — ${monthNamePt(opts.month - 1)} de ${opts.year}`);

  // Grade mensal
  const top = H - 82;
  const bottom = 46;
  const colW = (W - 2 * M) / 7;
  const first = new Date(Date.UTC(opts.year, opts.month - 1, 1));
  const daysInMonth = new Date(Date.UTC(opts.year, opts.month, 0)).getUTCDate();
  const offset = first.getUTCDay();
  const rows = Math.ceil((offset + daysInMonth) / 7);
  const headH = 14;
  const rowH = (top - bottom - headH) / rows;
  const weekdays = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
  weekdays.forEach((wd, i) => {
    page.drawText(pdfSafe(wd), { x: M + i * colW + 4, y: top - 10, size: 8, font: bold, color: muted });
  });

  const byDay = new Map<number, CalendarItem[]>();
  for (const it of opts.items) {
    const p = zonedParts(new Date(it.start));
    if (p.year === opts.year && p.month === opts.month) {
      if (!byDay.has(p.day)) byDay.set(p.day, []);
      byDay.get(p.day)!.push(it);
    }
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < 7; c++) {
      const x = M + c * colW;
      const y = top - headH - (r + 1) * rowH;
      page.drawRectangle({ x, y, width: colW, height: rowH, borderColor: line, borderWidth: 0.6 });
      const day = r * 7 + c - offset + 1;
      if (day < 1 || day > daysInMonth) continue;
      page.drawText(String(day), { x: x + 4, y: y + rowH - 11, size: 8.5, font: bold, color: ink });
      const list = byDay.get(day) ?? [];
      const maxLines = Math.max(1, Math.floor((rowH - 16) / 9));
      list.slice(0, list.length > maxLines ? maxLines - 1 : maxLines).forEach((it, i) => {
        const ly = y + rowH - 22 - i * 9;
        page.drawRectangle({ x: x + 4, y: ly + 1, width: 4, height: 4, color: colorOf.get(it.category) ?? muted });
        const time = it.allDay ? "" : `${String(zonedParts(new Date(it.start)).hour).padStart(2, "0")}h `;
        page.drawText(fit(font, time + it.title, 6.3, colW - 14), { x: x + 11, y: ly, size: 6.3, font, color: ink });
      });
      if (list.length > maxLines) {
        page.drawText(pdfSafe(`+${list.length - maxLines + 1} atividade(s) — ver lista`), { x: x + 11, y: y + 3, size: 6, font, color: muted });
      }
    }
  }
  page.drawText(pdfSafe(`Gerado em ${new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })} • ${opts.siteUrl}/calendario`), {
    x: M,
    y: 24,
    size: 7,
    font,
    color: muted,
  });

  // Lista detalhada
  if (opts.items.length) {
    let p = pdf.addPage([W, H]);
    header(p, `Atividades de ${monthNamePt(opts.month - 1)} de ${opts.year}`);
    let y = H - 92;
    for (const it of opts.items) {
      if (y < 50) {
        p = pdf.addPage([W, H]);
        header(p, `Atividades de ${monthNamePt(opts.month - 1)} de ${opts.year} (continuação)`);
        y = H - 92;
      }
      const z = zonedParts(new Date(it.start));
      const when = `${String(z.day).padStart(2, "0")}/${String(z.month).padStart(2, "0")}${it.allDay ? "" : ` ${String(z.hour).padStart(2, "0")}h${String(z.minute).padStart(2, "0")}`}`;
      p.drawRectangle({ x: M, y: y + 1, width: 5, height: 5, color: colorOf.get(it.category) ?? muted });
      p.drawText(pdfSafe(when), { x: M + 10, y, size: 8, font: bold, color: ink });
      p.drawText(fit(font, it.title + (it.isDemo ? " [demonstrativo]" : ""), 8, 470), { x: M + 80, y, size: 8, font, color: ink });
      p.drawText(fit(font, nameOf.get(it.category) ?? it.category, 7, 160), { x: M + 560, y, size: 7, font, color: muted });
      const loc = [it.modality, it.location].filter(Boolean).join(" — ");
      if (loc) p.drawText(fit(font, loc, 7, 120), { x: M + 680, y, size: 7, font, color: muted });
      y -= 14;
    }
  }

  // Legenda de categorias
  const last = pdf.getPages()[pdf.getPageCount() - 1];
  let lx = M;
  const ly = 38;
  for (const c of opts.categories) {
    const label = pdfSafe(c.name);
    const w = font.widthOfTextAtSize(label, 6.5) + 14;
    if (lx + w > W - M) break;
    last.drawRectangle({ x: lx, y: ly + 1, width: 5, height: 5, color: hexToRgb(c.color) });
    last.drawText(label, { x: lx + 8, y: ly, size: 6.5, font, color: muted });
    lx += w;
  }
  return pdf.save();
}
