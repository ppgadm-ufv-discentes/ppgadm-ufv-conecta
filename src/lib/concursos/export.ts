import Papa from "papaparse";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import { pdfSafe } from "@/lib/calendar/pdf";
import { buildXlsx } from "@/lib/xlsx";
import { CAREERS, COMPAT_LEVELS, EDUCATION, NATURES, REGIMES, SPHERES, STAGES } from "./catalog";
import type { Opportunity } from "./opportunities";
import { badgesFor } from "./opportunities";
import type { ConcursoListItem } from "./queries";

const br = (iso: string | null) => (iso ? iso.split("-").reverse().join("/") : "");

export const EXPORT_HEADER = [
  "Instituição",
  "Seleção",
  "Tipo",
  "Esfera",
  "UF",
  "Município",
  "Edital",
  "Etapa",
  "Confirmado no edital oficial",
  "Carreiras",
  "Escolaridade mínima",
  "Vagas",
  "Cadastro de reserva",
  "Remuneração básica mínima (R$)",
  "Remuneração básica máxima (R$)",
  "Taxa",
  "Isenção até",
  "Inscrições de",
  "Inscrições até",
  "Provas",
  "Banca",
  "Compatibilidade com Administração",
  "Edital (URL)",
  "Página oficial",
  "Página no portal",
  "Última verificação",
];

export function exportRows(rows: ConcursoListItem[], site: string) {
  return rows.map((c) => [
    c.institution,
    c.title,
    NATURES[c.nature] ?? c.nature,
    c.sphere ? SPHERES[c.sphere] : "",
    c.uf ?? "",
    c.municipality ?? "",
    c.editalNumber ? `${c.editalNumber}${c.editalYear ? `/${c.editalYear}` : ""}` : "",
    STAGES[c.stage] ?? c.stage,
    c.confirmedOfficial ? "Sim" : "Não",
    c.careers.map((k) => CAREERS[k] ?? k).join("; "),
    c.minEducation ? EDUCATION[c.minEducation] : "",
    c.vacancies ?? "",
    c.reserveList == null ? "" : c.reserveList ? "Sim" : "Não",
    c.salaryMin ?? "",
    c.salaryMax ?? "",
    c.feeText ?? "",
    br(c.exemptionEnd),
    br(c.registrationStart),
    br(c.registrationEnd),
    br(c.examDate),
    c.organizer ?? "",
    c.admLevel ? COMPAT_LEVELS[c.admLevel] : "Sem relação identificada",
    c.editalUrl ?? "",
    c.officialUrl ?? "",
    `${site}/concursos/${c.slug}`,
    c.lastVerifiedAt ? c.lastVerifiedAt.toISOString().slice(0, 10) : "",
  ]);
}

export function toCsv(rows: ConcursoListItem[], site: string) {
  return "\ufeff" + Papa.unparse([EXPORT_HEADER, ...exportRows(rows, site).map((r) => r.map((v) => (v === "" ? "" : String(v))))], { delimiter: ";" });
}

export function toXlsx(rows: ConcursoListItem[], site: string) {
  return buildXlsx("Concursos", EXPORT_HEADER, exportRows(rows, site));
}

/** Lista em PDF (A4 retrato), com os campos principais. */
export async function toPdf(rows: ConcursoListItem[], site: string, subtitle: string) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const W = 595,
    H = 842,
    M = 40;
  let page = doc.addPage([W, H]);
  let y = H - M;
  const wrap = (text: string, size: number, f = font, width = W - 2 * M) => {
    const words = pdfSafe(text).split(/\s+/);
    const lines: string[] = [];
    let cur = "";
    for (const w of words) {
      const t = cur ? `${cur} ${w}` : w;
      if (f.widthOfTextAtSize(t, size) > width && cur) {
        lines.push(cur);
        cur = w;
      } else cur = t;
    }
    if (cur) lines.push(cur);
    return lines;
  };
  const draw = (text: string, size: number, f = font, color = rgb(0.1, 0.1, 0.1)) => {
    for (const line of wrap(text, size, f)) {
      if (y < M + size) {
        page = doc.addPage([W, H]);
        y = H - M;
      }
      page.drawText(line, { x: M, y: y - size, size, font: f, color });
      y -= size * 1.35;
    }
  };
  draw("PPGADM UFV Conecta — Concursos e carreiras", 14, bold);
  draw(`${subtitle} · gerado em ${new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })} · ${rows.length} oportunidade(s)`, 9, font, rgb(0.35, 0.35, 0.35));
  draw("Iniciativa da representação discente. Confira sempre o edital oficial; dados não confirmados estão indicados.", 8, font, rgb(0.35, 0.35, 0.35));
  y -= 6;
  for (const c of rows.slice(0, 300)) {
    if (y < M + 70) {
      page = doc.addPage([W, H]);
      y = H - M;
    }
    page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.5, color: rgb(0.8, 0.8, 0.8) });
    y -= 4;
    draw(`${c.institution} — ${c.title}`, 10, bold);
    const sal = c.salaryMin ? `R$ ${c.salaryMin.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}${c.salaryMax && c.salaryMax !== c.salaryMin ? ` a R$ ${c.salaryMax.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}` : ""}` : "Não informado";
    draw(
      [
        NATURES[c.nature] ?? c.nature,
        [c.municipality, c.uf].filter(Boolean).join("/") || "Local não informado",
        `Vagas: ${c.vacancies ?? (c.reserveList ? "cadastro de reserva" : "não informado")}`,
        `Remuneração básica: ${sal}`,
        `Inscrições até: ${br(c.registrationEnd) || "não informado"}`,
        `Etapa: ${STAGES[c.stage] ?? c.stage}${c.confirmedOfficial ? "" : " (não confirmado no edital oficial)"}`,
      ].join(" · "),
      8.5,
    );
    draw(`${site}/concursos/${c.slug}`, 8, font, rgb(0.12, 0.35, 0.6));
    y -= 4;
  }
  if (rows.length > 300) draw(`… e mais ${rows.length - 300} oportunidade(s). Use os filtros para reduzir a lista.`, 9);
  return doc.save();
}

/** Exportação por cargo: uma linha por cargo, com as vagas imediatas separadas do cadastro de reserva. */
export const OPPORTUNITY_HEADER = [
  "Instituição", "Sigla", "Cargo", "Código", "Área", "Edital", "Tipo de seleção", "Esfera", "UF", "Município", "Lotação", "Situação", "Formação exigida", "Titulação mínima exigida", "Vagas imediatas", "Cadastro de reserva", "Vagas em cadastro de reserva", "Vencimento básico (R$)", "Remuneração com titulação", "Benefícios", "Carga horária semanal", "Vínculo", "Taxa (R$)", "Isenção até", "Inscrições de", "Inscrições até", "Provas", "Banca", "Edital (URL)", "Página oficial", "Página de inscrição", "Página no portal", "Última verificação",
];

export function opportunityRows(items: Opportunity[], site: string) {
  return items.map((o) => {
    const { c, p } = o;
    return [
      c.institution,
      c.institutionAcronym ?? "",
      p.title,
      p.code ?? "",
      p.area ?? "",
      c.editalNumber ? `${c.editalNumber}${c.editalYear ? `/${c.editalYear}` : ""}` : "",
      NATURES[c.nature] ?? c.nature,
      c.sphere ? SPHERES[c.sphere] : "",
      c.uf ?? "",
      c.municipality ?? "",
      p.location ?? "",
      badgesFor(o).map((b) => b.label).join("; "),
      o.requirement ?? "",
      o.title.minimum ? EDUCATION[o.title.minimum] : "",
      o.vacancies ?? "",
      o.reserve ? "Sim" : p.reserve === false ? "Não" : "",
      o.reserveCount ?? "",
      o.salary ?? "",
      p.titleBonus ?? c.titleBonusText ?? "",
      c.benefits ?? "",
      o.weeklyHours ?? "",
      c.regime ? REGIMES[c.regime] : "",
      o.free ? 0 : o.fee ?? "",
      br(c.exemptionEnd),
      br(c.registrationStart),
      br(c.registrationEnd),
      br(c.examDate),
      c.organizer ?? "",
      c.editalUrl ?? "",
      c.officialUrl ?? "",
      c.registrationUrl ?? "",
      `${site}/concursos/${c.slug}`,
      c.lastVerifiedAt ? c.lastVerifiedAt.toISOString().slice(0, 10) : "",
    ];
  });
}

/** Números com vírgula decimal e textos neutralizados contra fórmulas de planilha. */
const csvCell = (v: string | number) => (typeof v === "number" ? String(v).replace(".", ",") : /^[=+\-@\t\r]/.test(v) ? `'${v}` : v);

export function opportunitiesCsv(items: Opportunity[], site: string) {
  return "\ufeff" + Papa.unparse([OPPORTUNITY_HEADER, ...opportunityRows(items, site).map((r) => r.map(csvCell))], { delimiter: ";" });
}

export function opportunitiesXlsx(items: Opportunity[], site: string) {
  return buildXlsx("Concursos", OPPORTUNITY_HEADER, opportunityRows(items, site));
}
