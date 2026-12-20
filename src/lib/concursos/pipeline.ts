/**
 * Processamento de uma oportunidade encontrada (página oficial, edital em PDF, notícia de agregador ou
 * trecho de diário oficial): extração, classificação, deduplicação, detecção de alterações e histórico.
 *
 * Regras de publicação:
 * - Tudo o que é encontrado automaticamente entra como "pendente_revisao" (validação humana no painel).
 * - Itens descobertos em agregadores ficam marcados como não confirmados até que o edital oficial seja
 *   vinculado.
 * - Em itens já publicados, só prorrogações, retificações e suspensões/cancelamentos vindos de fonte oficial
 *   são aplicados automaticamente (sempre com histórico). Outras alterações ficam em "pendingChanges".
 */
import { and, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { concursos, history, type ConcursoEvidenceMap, type ConcursoLink, type sources } from "@/db/schema";
import { parseHtml } from "@/lib/monitor/extract";
import { FetchError, type PoliteFetcher } from "@/lib/monitor/http";
import { normalizeTitle, normalizeUrl, sha1, sha256, slugify, titleSimilarity, truncate } from "@/lib/text";
import { NATURES, UF_NAME } from "./catalog";
import { careersFor, classifyInstitution, classifyNature, isMainEditalLink, isRectificationLink, relevanceScore, sphereFor } from "./classify";
import { relevanceTags } from "./compat";
import { sameEdital, sameInstitution } from "./identity";
import { buildSummary, extractConcurso, type ExtractedConcurso, type PagedText } from "./extract";
import { institutionByHost, institutionOnOrganizerPage, isOrganizerUrl, teachingArea, UNKNOWN_INSTITUTION, yearFolder } from "./listing";
import { looksLikePdf, pdfToPages } from "./pdf";

type SourceRow = typeof sources.$inferSelect;
type ConcursoRow = typeof concursos.$inferSelect;

export type ConcursoCandidate = {
  url: string;
  titleHint?: string | null;
  html?: string | null;
  text?: string | null;
  source: SourceRow;
  /** Descoberto em agregador: os dados precisam ser confirmados no edital oficial. */
  aggregator?: boolean;
  hints?: { institution?: string | null; uf?: string | null; municipality?: string | null; note?: string | null; registrationStart?: string | null; registrationEnd?: string | null };
  /** Identificador estável alternativo (ex.: diário oficial + trecho), quando a URL não basta. */
  fingerprintKey?: string | null;
};

export type ConcursoContext = { fetcher: PoliteFetcher; runId: number | null; log?: (m: string) => void; minRelevance?: number };

/** Domínios oficiais (órgãos públicos e bancas organizadoras). */
const OFFICIAL_DOMAIN_RE =
  /\.(gov|edu|jus|mp|leg|mil|def)\.br$|(^|\.)ufv\.br$|cebraspe\.org\.br$|conhecimento\.fgv\.br$|institutoaocp\.org\.br$|ibfc\.org\.br$|vunesp\.com\.br$|fundatec\.org\.br$|quadrix\.org\.br$|cotec\.fadenor\.com\.br$|institutoconsulplan\.org\.br$|(^|\.)ieses\.org$|(^|\.)access\.org\.br$|(^|\.)acafe\.org\.br$|fumarc\.com\.br$|gestaodeconcursos\.com\.br$|idecan\.org\.br$|eloassessoriaeservicos\.com\.br$|iades\.com\.br$|concursosfcc\.com\.br$|cesgranrio\.org\.br$|in\.gov\.br$/i;

export function isOfficialUrl(url: string, source?: SourceRow | null) {
  try {
    const host = new URL(url).hostname;
    return OFFICIAL_DOMAIN_RE.test(host) || (!!source?.official && host === new URL(source.url).hostname);
  } catch {
    return false;
  }
}

const INSTITUTION_RE =
  /(universidade federal (?:rural )?(?:d[aeo]s? )?[A-ZÀ-Ú][\wÀ-ú ]{2,60}?|universidade estadual (?:d[aeo]s? )?[A-ZÀ-Ú][\wÀ-ú ]{2,50}?|instituto federal (?:de educa[cç][aã]o, ci[eê]ncia e tecnologia )?(?:d[aeo]s? )?[A-ZÀ-Ú][\wÀ-ú ]{2,50}?|centro federal de educa[cç][aã]o tecnol[oó]gica[\wÀ-ú ]{0,40}?|col[eé]gio pedro ii|prefeitura (?:municipal )?de [A-ZÀ-Ú][\wÀ-ú' ]{2,40}?|c[aâ]mara municipal de [A-ZÀ-Ú][\wÀ-ú' ]{2,40}?|tribunal [\wÀ-ú ]{4,60}?|minist[eé]rio (?:d[aeo]s? )?[A-ZÀ-Ú][\wÀ-ú ]{2,50}?|assembleia legislativa (?:d[aeo]s? )?[\wÀ-ú ]{3,40}?)(?=[,.;:\n(–—-]| para | torna | no uso | -|$)/i;

/** Nome da instituição responsável (dica da fonte > título > texto > nome da fonte). */
export function guessInstitution(title: string, text: string, sourceName: string, hint?: string | null): string {
  if (hint?.trim()) return hint.trim();
  const fromTitle = /^(?:concurso p[uú]blico|processo seletivo(?: simplificado)?|sele[cç][aã]o)\s+(?:para|d[aeo]s?)\s+(?:a |o |os |as )?(.{4,120}?)(?:\s+[-–—(]|$)/i.exec(title.trim());
  if (fromTitle && !/cargo|vaga|professor|t[eé]cnico/i.test(fromTitle[1])) return fromTitle[1].trim();
  const m = INSTITUTION_RE.exec(`${title}\n${text.slice(0, 4000)}`);
  if (m) return m[1].replace(/\s+/g, " ").trim().replace(/^./, (c) => c.toUpperCase());
  return sourceName.split(/ — | - /)[0].trim();
}

function diff(a: unknown, b: unknown) {
  return JSON.stringify(a ?? null) !== JSON.stringify(b ?? null);
}

/** Lê o edital principal (PDF) quando a página o oferece. */
async function readEdital(
  links: { text: string; href: string }[],
  ctx: ConcursoContext,
): Promise<{ doc: PagedText | null; pdfUrl: string | null; pageCount: number | null; scanned: boolean; error: string | null }> {
  const link = links.find((l) => isMainEditalLink(l.text, l.href) && /\.pdf($|\?)/i.test(l.href)) ?? links.find((l) => isMainEditalLink(l.text, l.href));
  if (!link) return { doc: null, pdfUrl: null, pageCount: null, scanned: false, error: null };
  try {
    const bin = await ctx.fetcher.getBinary(link.href);
    if (!looksLikePdf(bin.bytes, bin.contentType)) return { doc: null, pdfUrl: null, pageCount: null, scanned: false, error: null };
    const parsed = await pdfToPages(bin.bytes);
    return { doc: parsed.scanned ? null : parsed, pdfUrl: bin.finalUrl, pageCount: parsed.totalPages, scanned: parsed.scanned, error: null };
  } catch (err) {
    const msg = err instanceof FetchError ? err.message : `Falha ao ler o PDF do edital: ${(err as Error).message}`;
    ctx.log?.(`  ${msg}`);
    return { doc: null, pdfUrl: link.href, pageCount: null, scanned: false, error: msg };
  }
}

const TRACKED: (keyof ExtractedConcurso)[] = ["registrationStart", "registrationEnd", "exemptionEnd", "examDate", "salaryMin", "salaryMax", "vacancies", "requirementsText", "feeText"];

export async function processConcursoCandidate(c: ConcursoCandidate, ctx: ConcursoContext): Promise<{ created: boolean; updated: boolean; skipped?: string; id: number | null }> {
  const page = c.html ? parseHtml(c.html, c.url) : null;
  const hint = c.titleHint?.trim() ?? "";
  // O título da página costuma ser o nome do site ("Concursos"); o rótulo do link na listagem é mais específico.
  const pageTitle = page?.title?.trim() ?? "";
  const genericPage = !pageTitle || pageTitle.length < 15 || /^(concursos?|in[ií]cio|home|not[ií]cias?)$/i.test(pageTitle);
  let title = truncate((hint.length >= 15 || (hint && genericPage) ? hint : pageTitle || hint) || "Oportunidade", 300);
  const pageText = page ? page.mainText || page.text : c.text ?? "";
  const links = page?.links ?? [];

  // Relevância (evita encher a fila com concursos sem relação com a área, salvo instituições federais de ensino)
  const rel = relevanceScore(title, pageText);
  const known = institutionByHost(c.url);
  const onOrganizer = !c.aggregator && isOrganizerUrl(c.url);
  let instGuess = known?.name ?? (onOrganizer ? c.hints?.institution ?? institutionOnOrganizerPage(pageTitle, pageText) : null) ?? guessInstitution(title, pageText, c.source.name, c.hints?.institution);
  // O nome da banca nunca vira o nome da instituição
  if (onOrganizer && instGuess === c.source.name.split(/ — | - /)[0].trim()) instGuess = UNKNOWN_INSTITUTION;
  if (yearFolder(hint) !== null || yearFolder(title) !== null) return { created: false, updated: false, skipped: "página de menu", id: null };
  const instType = classifyInstitution(instGuess, `${title}\n${pageText}`);
  const fedEdu = ["universidade_federal", "instituto_federal", "cefet", "colegio_pedro_ii"].includes(instType);
  const minRel = ctx.minRelevance ?? 0;
  // Edital principal em PDF (somente em páginas oficiais; agregadores não são seguidos para arquivos)
  const official = !c.aggregator && isOfficialUrl(c.url, c.source);
  // Seleções de professor em área declarada sem relação com Administração não vão para a fila
  const area = fedEdu && /professor/i.test(`${title}\n${pageText.slice(0, 3000)}`) ? teachingArea(title, pageText) : null;
  if (area && relevanceScore(area).score === 0) return { created: false, updated: false, skipped: "docência em outra área", id: null };
  if (rel.score < minRel && !fedEdu && !official) return { created: false, updated: false, skipped: "baixa relevância", id: null };
  const ed = official ? await readEdital(links, ctx) : { doc: null, pdfUrl: null, pageCount: null, scanned: false, error: null };
  if (rel.score < minRel && !fedEdu) {
    // Página oficial curta: a relação com Administração costuma estar só no edital
    const full = relevanceScore(title, `${pageText}\n${(ed.doc?.pages ?? []).join("\n")}`);
    if (full.score < minRel) return { created: false, updated: false, skipped: "baixa relevância", id: null };
    rel.score = full.score;
    rel.matched = full.matched;
  }
  const htmlDoc: PagedText = { pages: [pageText], pdf: false };
  const x = extractConcurso(ed.doc ?? htmlDoc, title);
  if (ed.doc) {
    // Completa lacunas com a própria página (ex.: datas de cronograma publicadas fora do PDF)
    const y = extractConcurso(htmlDoc, title);
    for (const k of Object.keys(x) as (keyof ExtractedConcurso)[]) {
      const v = x[k] as unknown;
      if ((v === null || (Array.isArray(v) && !v.length)) && y[k] !== null && !(Array.isArray(y[k]) && !(y[k] as unknown[]).length)) (x as Record<string, unknown>)[k] = y[k];
    }
    for (const [k, v] of Object.entries(y.evidence)) x.evidence[k] ??= v;
  }

  // Datas informadas pela fonte de descoberta só preenchem lacunas (e o item segue marcado como não confirmado)
  if (!x.registrationEnd && c.hints?.registrationEnd) {
    x.registrationEnd = c.hints.registrationEnd;
    x.registrationStart ??= c.hints.registrationStart ?? null;
    x.evidence.inscricoes ??= { snippet: `Informado pela fonte de descoberta (${c.source.name}); confirme no edital oficial`, page: null };
  }
  const nature = classifyNature(title, pageText);
  // Página de menu ou de listagem: sem número de edital, sem datas e sem o edital em PDF
  if (!c.hints?.note && !x.editalNumber && !x.registrationStart && !x.registrationEnd && !x.examDate && !ed.pdfUrl && !x.stageSignal) return { created: false, updated: false, skipped: "sem dados de edital", id: null };
  // Título que só repete o nome do site ou da instituição
  const bare = normalizeTitle(title);
  if (!hint || /^(inscricoes abertas|concursos?( e selecoes)?|oportunidade)$/.test(bare) || onOrganizer) {
    const n = x.editalNumber ? `, edital ${x.editalNumber}${x.editalYear ? `/${x.editalYear}` : ""}` : "";
    if (title === pageTitle || bare.length < 15 || onOrganizer) title = truncate(`${NATURES[nature] ?? "Seleção"}${n}${area ? `: ${area}` : ""}`, 300);
  }
  const institution = instGuess;
  const sphere = sphereFor(instType, institution);
  const careers = careersFor(nature, x.positions, title, pageText);
  const rectifications: ConcursoLink[] = links
    .filter((l) => isRectificationLink(l.text))
    .slice(0, 20)
    .map((l) => ({ label: truncate(l.text, 160), url: l.href }));
  const registrationUrl = links.find((l) => /inscri[cç][aã]o|inscreva|inscri[cç][oõ]es/i.test(l.text) && !/resultado|homolog|relat|consulta/i.test(l.text))?.href ?? null;
  const uf = c.hints?.uf ?? known?.uf ?? (onOrganizer ? /\/\s*([A-Z]{2})\s*\n\s*(?:Edital|Inscri)/.exec(pageText.slice(0, 5000))?.[1] : null) ?? x.uf;
  const municipality = c.hints?.municipality ?? x.municipality;

  const stage = x.stageSignal ?? "edital_publicado";
  const tagsBase = relevanceTags({ positions: x.positions, requirementsText: x.requirementsText, minEducation: x.minEducation });
  const reviewReasons: string[] = [];
  if (c.aggregator) reviewReasons.push("Descoberto em site agregador: localize e vincule o edital oficial antes de publicar");
  if (c.hints?.note) reviewReasons.push(c.hints.note);
  if (institution === UNKNOWN_INSTITUTION) reviewReasons.push("Instituição responsável não identificada na página da banca");
  if (ed.scanned) reviewReasons.push("Edital em PDF sem texto (digitalizado): dados precisam ser preenchidos manualmente");
  if (ed.error) reviewReasons.push(ed.error);
  if (!x.registrationEnd && !["previsto", "autorizado"].includes(stage)) reviewReasons.push("Período de inscrições não identificado automaticamente");
  if (["previsto", "autorizado"].includes(stage)) reviewReasons.push("Sem edital publicado: manter como previsto/autorizado, nunca como confirmado");

  const evidence: ConcursoEvidenceMap = {
    sourceUrl: c.url,
    fetchedAt: new Date().toISOString(),
    pdfUrl: ed.pdfUrl,
    pageCount: ed.pageCount,
    aggregator: !!c.aggregator,
    discoveredAt: c.source.name,
    fields: x.evidence,
    contentHash: sha256(`${pageText}\n${(ed.doc?.pages ?? []).join("\n")}`),
  };
  const fingerprint = sha1(c.fingerprintKey ?? normalizeUrl(c.url));

  // Deduplicação: mesma URL; ou mesma instituição + mesmo número/ano de edital; ou título muito parecido na mesma instituição.
  let [existing] = await db.select().from(concursos).where(eq(concursos.fingerprint, fingerprint));
  const byUrl = normalizeUrl(c.url);
  const all = existing ? [] : await db.select().from(concursos).where(ne(concursos.status, "descartado"));
  // Mesma página oficial já vinculada a um registro (páginas iniciais de site são compartilhadas e não identificam o edital)
  if (!existing && new URL(c.url).pathname.length > 1)
    existing = all.find((r) => [r.officialUrl, r.evidence?.sourceUrl].some((u) => !!u && normalizeUrl(u) === byUrl) && (!x.editalNumber || !r.editalNumber || Number(r.editalNumber) === Number(x.editalNumber))) ?? (undefined as unknown as ConcursoRow);
  if (!existing && institution !== UNKNOWN_INSTITUTION) {
    const sameInst = await db.select().from(concursos).where(and(eq(concursos.institution, institution), ne(concursos.status, "descartado")));
    existing =
      sameInst.find((r) => x.editalNumber && r.editalNumber === x.editalNumber && r.editalYear === x.editalYear && r.nature === nature) ??
      sameInst.find((r) => (!x.editalNumber || !r.editalNumber || (r.editalNumber === x.editalNumber && r.editalYear === x.editalYear)) && titleSimilarity(normalizeTitle(r.title), normalizeTitle(title)) >= 0.85) ??
      (undefined as unknown as ConcursoRow);
    if (!existing) {
      // Grafias diferentes da mesma instituição ("Prefeitura de X" e "Prefeitura Municipal de X - MG")
      const ident = { institution, institutionAcronym: null, editalNumber: x.editalNumber, editalYear: x.editalYear, uf };
      const others = all;
      existing =
        others.find((r) => sameEdital(ident, r)) ??
        others.find((r) => !!x.registrationEnd && r.registrationEnd === x.registrationEnd && (!x.editalNumber || !r.editalNumber) && sameInstitution(ident, r)) ??
        (undefined as unknown as ConcursoRow);
    }
  }

  const natureLabel = NATURES[nature] ?? "Seleção";
  const summary = buildSummary({ institution, nature, x, natureLabel });

  if (!existing) {
    // Não cadastra seleções já encerradas (listagens oficiais costumam manter editais antigos)
    const today = new Date().toISOString().slice(0, 10);
    const lastDate = [x.registrationEnd, x.examDate, ...x.otherDates.map((d) => d.date)].filter((d): d is string => !!d).sort().pop() ?? null;
    if (x.registrationEnd ? x.registrationEnd < today : !!lastDate && lastDate < today) return { created: false, updated: false, skipped: "encerrado", id: null };
    if (!lastDate && x.editalYear && x.editalYear < Number(today.slice(0, 4)) - 1) return { created: false, updated: false, skipped: "edital antigo", id: null };
    const [row] = await db
      .insert(concursos)
      .values({
        slug: `${slugify(`${institution} ${title}`, 70)}-${fingerprint.slice(0, 6)}`,
        fingerprint,
        title,
        institution,
        institutionType: instType,
        sphere,
        editalNumber: x.editalNumber,
        editalYear: x.editalYear,
        nature,
        careers,
        tags: tagsBase,
        stage,
        status: "pendente_revisao",
        uf: uf && UF_NAME[uf] ? uf : null,
        municipality,
        organizer: x.organizer,
        vacancies: x.vacancies,
        reserveList: x.reserveList,
        quotas: x.quotas,
        minEducation: x.minEducation,
        positions: x.positions,
        salaryMin: x.salaryMin,
        salaryMax: x.salaryMax,
        salaryText: x.salaryText,
        titleBonusText: x.titleBonusText,
        qualificationIncentive: x.qualificationIncentive,
        benefits: x.benefits,
        feeText: x.feeText,
        exemptionEnd: x.exemptionEnd,
        registrationStart: x.registrationStart,
        registrationEnd: x.registrationEnd,
        examDate: x.examDate,
        otherDates: x.otherDates,
        stagesText: x.stagesText,
        examModality: x.examModality,
        syllabus: x.syllabus,
        titlesCriteria: x.titlesCriteria,
        titleRules: x.titleRules,
        requiredDocuments: x.requiredDocuments,
        weeklyHours: x.weeklyHours,
        exclusiveDedication: x.exclusiveDedication,
        regime: x.regime,
        experienceRequired: x.experienceRequired,
        summary,
        requirementsText: x.requirementsText,
        officialUrl: official ? c.url : null,
        editalUrl: ed.pdfUrl,
        registrationUrl: official ? registrationUrl : null,
        rectifications: official ? rectifications : [],
        evidence,
        confirmedOfficial: official,
        sourceId: c.source.id,
        reviewReasons,
        lastVerifiedAt: new Date(),
      })
      .returning({ id: concursos.id });
    await db.insert(history).values({ entity: "concurso", entityId: row.id, changeType: "criada", newValue: { stage, registrationEnd: x.registrationEnd, sourceUrl: c.url } as never, runId: ctx.runId, note: `Relevância ${rel.score} (${rel.matched.join(", ") || "sem termos da área"})` });
    return { created: true, updated: false, id: row.id };
  }

  // ---- Atualização de registro existente ----
  const locked = new Set(existing.lockedFields ?? []);
  const patch: Partial<typeof concursos.$inferInsert> = { lastVerifiedAt: new Date(), updatedAt: new Date() };
  const pending = { ...(existing.pendingChanges ?? {}) };
  let changed = false;
  const now = new Date().toISOString();
  const autoApply = existing.status !== "publicado" || official;

  // Registros importados trazem uma seleção de cargos conferida: vagas, remuneração e requisitos do edital
  // inteiro não são comparáveis. Só as datas são acompanhadas.
  const tracked = existing.evidence?.importKey ? TRACKED.filter((k) => ["registrationStart", "registrationEnd", "exemptionEnd", "examDate"].includes(k)) : TRACKED;
  for (const k of tracked) {
    const nv = x[k] as unknown;
    const ov = (existing as Record<string, unknown>)[k];
    if (nv === null || nv === undefined || !diff(ov, nv) || locked.has(k)) continue;
    const isExtension = k === "registrationEnd" && typeof ov === "string" && typeof nv === "string" && nv > ov && x.prorrogacao;
    const changeType = k === "registrationEnd" || k === "registrationStart" || k === "examDate" || k === "exemptionEnd" ? "prazo_alterado" : "conteudo_alterado";
    const evKey = { registrationEnd: x.prorrogacao ? "prorrogacao" : "inscricoes", registrationStart: "inscricoes", examDate: "provas", exemptionEnd: "isencao", salaryMin: "remuneracao", salaryMax: "remuneracao", vacancies: "vagas", requirementsText: "requisitos", feeText: "taxa" }[k as string] ?? k;
    const evd = x.evidence[evKey as string];
    if (existing.status !== "publicado" || (autoApply && (isExtension || ov === null))) {
      (patch as Record<string, unknown>)[k] = nv;
      if (isExtension) patch.extended = true;
      await db.insert(history).values({ entity: "concurso", entityId: existing.id, changeType, oldValue: ov as never, newValue: { [k]: nv, snippet: evd?.snippet ?? null, page: evd?.page ?? null } as never, runId: ctx.runId, note: isExtension ? "Prorrogação de inscrições detectada" : null });
    } else {
      pending[k] = { old: ov, new: nv, snippet: evd?.snippet ?? null, page: evd?.page ?? null, at: now };
      await db.insert(history).values({ entity: "concurso", entityId: existing.id, changeType: "alteracao_detectada", oldValue: ov as never, newValue: { [k]: nv, snippet: evd?.snippet ?? null } as never, runId: ctx.runId, note: "Aguardando conferência no painel" });
    }
    changed = true;
  }

  // Suspensão / cancelamento (sinal no título ou no início do texto)
  if (x.stageSignal && ["suspenso", "cancelado"].includes(x.stageSignal) && existing.stage !== x.stageSignal && !locked.has("stage")) {
    if (official || existing.status !== "publicado") patch.stage = x.stageSignal;
    else pending.stage = { old: existing.stage, new: x.stageSignal, at: now };
    await db.insert(history).values({ entity: "concurso", entityId: existing.id, changeType: "status_alterado", oldValue: existing.stage as never, newValue: x.stageSignal as never, runId: ctx.runId, note: `Indicação de ${x.stageSignal} no texto oficial` });
    changed = true;
  }

  // Novas retificações
  if (official && !locked.has("rectifications")) {
    const known = new Set((existing.rectifications ?? []).map((r) => r.url));
    const fresh = rectifications.filter((r) => !known.has(r.url));
    if (fresh.length) {
      patch.rectifications = [...(existing.rectifications ?? []), ...fresh.map((r) => ({ ...r, date: now.slice(0, 10) }))];
      await db.insert(history).values({ entity: "concurso", entityId: existing.id, changeType: "retificacao", newValue: fresh as never, runId: ctx.runId, note: `${fresh.length} retificação(ões) publicada(s)` });
      changed = true;
    }
  }

  // Confirmação oficial de item descoberto em agregador
  if (official && !existing.confirmedOfficial) {
    patch.confirmedOfficial = true;
    patch.officialUrl = c.url;
    patch.editalUrl = ed.pdfUrl ?? existing.editalUrl;
    changed = true;
  }
  if (!existing.positions?.length && x.positions.length && !locked.has("positions")) patch.positions = x.positions;
  if (changed) {
    patch.lastChangedAt = new Date();
    patch.pendingChanges = pending;
    patch.evidence = { ...existing.evidence, ...evidence, fields: { ...(existing.evidence?.fields ?? {}), ...x.evidence } };
    if (Object.keys(pending).length) patch.reviewReasons = [...new Set([...(existing.reviewReasons ?? []), "Alterações detectadas pelo monitoramento aguardam conferência"])];
  }
  await db.update(concursos).set(patch).where(eq(concursos.id, existing.id));
  return { created: false, updated: changed, id: existing.id };
}
