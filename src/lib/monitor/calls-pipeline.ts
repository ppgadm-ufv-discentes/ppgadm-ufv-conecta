/**
 * Pipeline de uma chamada candidata: extração → (IA opcional) → validação → deduplicação →
 * registro de histórico. Uma chamada só fica "confirmada" com evidência suficiente de existência,
 * origem oficial e prazo; o restante vai para revisão humana.
 */
import { and, eq, ne, or } from "drizzle-orm";
import { db } from "@/db";
import { calls, history, journals, sources, type CallEvidence } from "@/db/schema";
import { todayIso } from "@/lib/dates";
import { normalizeTitle, normalizeUrl, registrableDomain, sha1, sha256, slugify, titleSimilarity, truncate, extractIssns, isValidIssn } from "@/lib/text";
import { aiEnabled, aiExtractCall, type AiExtraction } from "./ai";
import { classifyAreas, extractCall, lineAdherence, type LineDef } from "./extract";
import type { PoliteFetcher } from "./http";

export type Decision = { status: "confirmada" | "pendente_revisao" | "encerrada"; reasons: string[] };

/** Regra de decisão (função pura, testada). */
export function decideStatus(input: {
  official: boolean;
  deadline: string | null;
  ambiguous: boolean;
  callType: string;
  isCall: boolean;
  journalIdentified: boolean;
  today?: string;
}): Decision {
  const today = input.today ?? todayIso();
  const reasons: string[] = [];
  if (!input.isCall) reasons.push("A página não apresenta claramente uma chamada para submissão");
  if (!input.official) reasons.push("A informação não foi confirmada no site oficial do periódico ou da editora");
  if (!input.journalIdentified) reasons.push("Periódico não identificado automaticamente");
  if (input.callType === "fluxo_continuo") {
    return { status: reasons.length ? "pendente_revisao" : "confirmada", reasons };
  }
  if (!input.deadline) reasons.push("Prazo de submissão não identificado na página oficial");
  else if (input.deadline < today) return { status: "encerrada", reasons: ["Prazo encerrado"] };
  if (input.ambiguous) reasons.push("Mais de um prazo encontrado na página; confirme o prazo final");
  return { status: reasons.length ? "pendente_revisao" : "confirmada", reasons };
}

export type Candidate = {
  url: string;
  titleHint?: string | null;
  html?: string;
  text?: string;
  source: typeof sources.$inferSelect;
  httpStatus?: number;
  /** Observação que obriga revisão humana (ex.: dados vindos só do resumo de um buscador). */
  note?: string;
};

export type PipelineContext = {
  runId: number | null;
  lines: LineDef[];
  fetcher: PoliteFetcher;
  log: (msg: string) => void;
  /** Permite desativar IA em testes. */
  useAi?: boolean;
};

async function resolveJournal(candidate: Candidate, pageText: string, ctx: PipelineContext) {
  if (candidate.source.journalId) {
    const [j] = await db.select().from(journals).where(eq(journals.id, candidate.source.journalId));
    if (j) return j;
  }
  // Procura ISSN válido no texto da página e tenta casar com periódicos cadastrados.
  const issns = extractIssns(pageText.slice(0, 30000)).filter(isValidIssn);
  for (const issn of issns) {
    const [j] = await db.select().from(journals).where(or(eq(journals.issn, issn), eq(journals.eissn, issn)));
    if (j) return j;
  }
  // Cadastra periódico novo a partir do OpenAlex (fonte verificável), se houver ISSN.
  for (const issn of issns.slice(0, 2)) {
    try {
      const oa = await ctx.fetcher.getJson<{ display_name: string; issn?: string[]; host_organization_name?: string; country_code?: string; homepage_url?: string; id: string }>(
        `https://api.openalex.org/sources/issn:${issn}?select=id,display_name,issn,host_organization_name,country_code,homepage_url`,
      );
      if (oa?.display_name) {
        const now = new Date().toISOString();
        const url = oa.id.replace("https://openalex.org/", "https://api.openalex.org/sources/");
        const [created] = await db
          .insert(journals)
          .values({
            title: oa.display_name,
            titleNormalized: normalizeTitle(oa.display_name),
            issn,
            publisher: oa.host_organization_name ?? null,
            country: oa.country_code === "BR" ? "Brasil" : oa.country_code ?? null,
            homepageUrl: oa.homepage_url ?? null,
            openalexId: oa.id,
            monitored: false,
            provenance: { title: { source: "OpenAlex", url, fetchedAt: now }, issn: { source: "página da chamada", url: candidate.url, fetchedAt: now } },
          })
          .returning();
        ctx.log(`Periódico cadastrado via OpenAlex: ${oa.display_name} (${issn})`);
        return created;
      }
    } catch {
      /* segue sem periódico */
    }
  }
  return null;
}

export async function processCandidate(candidate: Candidate, ctx: PipelineContext): Promise<{ created: boolean; updated: boolean; callId: number | null }> {
  const ex = extractCall({ html: candidate.html, text: candidate.text, url: candidate.url, titleHint: candidate.titleHint });
  const body = ex.page.mainText || ex.page.text;
  const contentHash = sha256(body);
  const fingerprint = sha1(normalizeUrl(candidate.url));

  const [existingByUrl] = await db.select().from(calls).where(eq(calls.fingerprint, fingerprint));
  const journal = await resolveJournal(candidate, body, ctx);

  // Deduplicação por título semelhante no mesmo periódico
  let existing: typeof calls.$inferSelect | null = existingByUrl ?? null;
  if (!existing && journal) {
    const sameJournal = await db.select().from(calls).where(and(eq(calls.journalId, journal.id), ne(calls.status, "descartada")));
    existing = sameJournal.find((c) => titleSimilarity(c.titleOriginal, ex.title) >= 0.8) ?? null;
  }
  if (existing?.status === "descartada") {
    await db.update(calls).set({ lastVerifiedAt: new Date() }).where(eq(calls.id, existing.id));
    return { created: false, updated: false, callId: existing.id };
  }

  // IA: apenas quando agrega (texto estrangeiro ou prazo incerto) e o conteúdo mudou desde a última leitura
  let ai: AiExtraction | null = null;
  const needsAi = ex.pageLanguage !== "pt" || !ex.deadline.deadline || ex.deadline.ambiguous;
  const contentChanged = !existing || existing.evidence?.contentHash !== contentHash;
  if ((ctx.useAi ?? true) && aiEnabled() && needsAi && contentChanged) {
    try {
      ai = await aiExtractCall({ url: candidate.url, title: ex.title, text: body });
      if (ai.rejected.length) ctx.log(`IA: campos descartados por falta de evidência: ${ai.rejected.join("; ")}`);
    } catch (e) {
      ctx.log(`IA indisponível para ${candidate.url}: ${(e as Error).message}`);
    }
  }

  const deadline = ex.deadline.deadline ?? ai?.deadline ?? null;
  const deadlineSnippet = ex.deadline.deadline ? ex.deadline.deadlineSnippet : ai?.deadlineQuote ?? null;
  const opening = ex.deadline.opening ?? ai?.opening ?? null;
  const callType = ex.callType !== "outro" ? ex.callType : ai?.callType ?? "outro";
  const ambiguous = ex.deadline.ambiguous && !(ai?.deadline && ai.deadline === ex.deadline.deadline);

  const sourceDomain = registrableDomain(candidate.url);
  const journalDomain = journal?.homepageUrl ? registrableDomain(journal.homepageUrl) : null;
  const official = candidate.source.official && (!journalDomain || journalDomain === sourceDomain || registrableDomain(candidate.source.url) === sourceDomain);

  const decision = decideStatus({
    official,
    deadline,
    ambiguous,
    callType,
    isCall: ex.isCall || !!ai?.isCall,
    journalIdentified: !!journal,
  });
  if (candidate.note && decision.status !== "encerrada") {
    decision.status = "pendente_revisao";
    decision.reasons.unshift(candidate.note);
  }

  const areas = classifyAreas(ex.title, body);
  const adherence = lineAdherence(ex.title, body, ctx.lines);
  const adherenceScore = adherence[0]?.score ?? 0;
  const isPt = ex.pageLanguage === "pt";
  const summaryPt = ai?.summaryPt ?? (ex.excerpt || null);
  const summarySource = ai?.summaryPt ? "ia" : "extraido";
  const scope = journal?.country ? (journal.country === "Brasil" ? "nacional" : "internacional") : sourceDomain?.endsWith(".br") ? "nacional" : isPt ? null : "internacional";

  const evidence: CallEvidence = {
    sourceUrl: candidate.url,
    sourceOfficial: official,
    fetchedAt: new Date().toISOString(),
    httpStatus: candidate.httpStatus,
    contentHash,
    deadlineSnippet,
    openingSnippet: ex.deadline.openingSnippet ?? ai?.openingQuote ?? null,
    deadlineCandidates: ex.deadline.candidates.map((c) => `${c.iso} (pontuação ${c.score})`),
    aiUsed: !!ai,
    aiModel: ai?.model ?? null,
    aiFields: ai ? [ai.summaryPt ? "resumo" : "", ai.themes.length ? "temas" : "", !ex.deadline.deadline && ai.deadline ? "prazo (validado)" : ""].filter(Boolean) : [],
    altUrls: existing?.evidence?.altUrls ?? [],
    excerpt: truncate(body.slice(0, 1200), 1200),
  };

  const values = {
    journalId: journal?.id ?? null,
    sourceId: candidate.source.id,
    titleOriginal: ex.title,
    summaryPt,
    summarySource,
    themes: ex.themes.length ? ex.themes : ai?.themes ?? [],
    areas,
    lineAdherence: adherence,
    adherenceScore,
    callType,
    scope,
    languages: ex.acceptedLanguages.length ? ex.acceptedLanguages : ai?.languages ?? [],
    pageLanguage: ex.pageLanguage,
    openingDate: opening,
    deadline,
    publicationYear: ex.deadline.publicationYear,
    callUrl: candidate.url,
    submissionUrl: ex.submissionUrl ?? journal?.submissionUrl ?? null,
    apcStatus: ex.apc.status !== "nao_informado" ? ex.apc.status : journal?.apcStatus ?? "nao_informado",
    apcDetails: ex.apc.detail ?? journal?.apcDetails ?? null,
    status: decision.status,
    reviewReasons: decision.reasons,
    evidence,
  };

  if (!existing) {
    const [row] = await db
      .insert(calls)
      .values({ ...values, slug: `${slugify(ex.title, 60)}-${fingerprint.slice(0, 6)}`, fingerprint, lastVerifiedAt: new Date(), lastChangedAt: new Date() })
      .returning({ id: calls.id });
    await db.insert(history).values({ entity: "call", entityId: row.id, changeType: "criada", newValue: { status: decision.status, deadline }, runId: ctx.runId, note: decision.reasons.join("; ") || null });
    ctx.log(`Nova chamada: ${ex.title} — ${decision.status}`);
    return { created: true, updated: false, callId: row.id };
  }

  // Atualização respeitando campos travados manualmente
  const locked = new Set(existing.lockedFields ?? []);
  const patch: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(values)) if (!locked.has(k)) patch[k] = v;
  if (!existingByUrl && existing.callUrl !== candidate.url) {
    evidence.altUrls = [...new Set([...(existing.evidence?.altUrls ?? []), candidate.url])];
    patch.callUrl = existing.callUrl; // mantém a URL original
  }

  const changes: { type: string; old: unknown; new: unknown }[] = [];
  const newDeadline = locked.has("deadline") ? existing.deadline : deadline;
  if (existing.deadline !== newDeadline && newDeadline) {
    changes.push({ type: "prazo_alterado", old: existing.deadline, new: newDeadline });
    if (existing.deadline && newDeadline > existing.deadline) patch.extended = true;
  }
  // Chamada aprovada por humano: mantém confirmada se nada essencial mudou
  const humanApproved = !!existing.approvedBy;
  if (humanApproved && locked.has("status")) delete patch.status;
  else if (humanApproved && decision.status === "pendente_revisao" && existing.status === "confirmada" && !changes.length && existing.deadline) {
    patch.status = "confirmada";
    patch.reviewReasons = [];
  }
  const newStatus = (patch.status as string | undefined) ?? existing.status;
  if (newStatus !== existing.status) changes.push({ type: "status_alterado", old: existing.status, new: newStatus });
  if (existing.evidence?.contentHash && existing.evidence.contentHash !== contentHash) changes.push({ type: "conteudo_alterado", old: null, new: null });

  patch.lastVerifiedAt = new Date();
  patch.updatedAt = new Date();
  if (changes.length) patch.lastChangedAt = new Date();
  await db.update(calls).set(patch).where(eq(calls.id, existing.id));
  // Verificações sem alteração atualizam apenas last_verified_at (evita histórico repetitivo).
  for (const c of changes) {
    await db.insert(history).values({ entity: "call", entityId: existing.id, changeType: c.type, oldValue: c.old as never, newValue: c.new as never, runId: ctx.runId });
  }
  return { created: false, updated: changes.length > 0, callId: existing.id };
}
