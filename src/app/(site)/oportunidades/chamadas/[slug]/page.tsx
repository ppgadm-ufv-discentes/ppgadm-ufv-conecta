import { and, desc, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AddToCalendar } from "@/components/AddToCalendar";
import { ClassificationBlock } from "@/components/ClassificationBlock";
import { Countdown } from "@/components/Countdown";
import { ShareButtons } from "@/components/ShareButtons";
import { CallStatusTag, DateText, DaysLeft, DemoTag, Ext, Notice, PageHeader, V } from "@/components/ui";
import { db } from "@/db";
import { history } from "@/db/schema";
import { APC_STATUS, AREA_NAME, CALL_TYPES, INDICATOR_BASES, LANGUAGE_NAMES } from "@/lib/catalog";
import { deadlineItem } from "@/lib/calendar/items";
import { getLegacyQualis } from "@/lib/classification/service";
import { formatDateIso, formatDateTime } from "@/lib/dates";
import { getCallBySlug, getLines, INDEX_LABEL } from "@/lib/queries";
import { siteUrl } from "@/lib/site";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }) {
  const r = await getCallBySlug((await params).slug);
  return r ? { title: r.call.titleOriginal, description: r.call.summaryPt?.slice(0, 160) ?? undefined } : { title: "Chamada não encontrada" };
}

const CHANGE: Record<string, string> = {
  criada: "Chamada localizada",
  prazo_alterado: "Prazo alterado",
  status_alterado: "Situação alterada",
  conteudo_alterado: "Texto da página oficial alterado",
  aprovada: "Conferida pela equipe",
  arquivada: "Arquivada",
};

export default async function CallPage({ params }: { params: Params }) {
  const r = await getCallBySlug((await params).slug);
  if (!r) notFound();
  const { call, journal, classification, ruleset, bases } = r;
  const [lines, hist, legacy] = await Promise.all([
    getLines(),
    db.select().from(history).where(and(eq(history.entity, "call"), eq(history.entityId, call.id))).orderBy(desc(history.createdAt)).limit(20),
    journal ? getLegacyQualis(journal.id) : Promise.resolve([]),
  ]);
  const lineName = new Map(lines.map((l) => [l.slug, l.name]));
  const url = `${siteUrl()}/oportunidades/chamadas/${call.slug}`;
  const ev = call.evidence ?? {};
  const langs = call.languages.length ? call.languages : journal?.languages ?? [];
  const metrics = Object.entries(journal?.metrics ?? {});

  return (
    <>
      <PageHeader title={call.titleOriginal} crumbs={[{ href: "/oportunidades", label: "Oportunidades científicas" }, { href: "/oportunidades/chamadas", label: "Chamadas" }, { label: call.titleOriginal }]}>
        <p className="item-meta" style={{ marginTop: "0.4rem" }}>
          <CallStatusTag status={call.status} />
          <span>{CALL_TYPES[call.callType] ?? call.callType}</span>
          {call.extended && <span className="tag tag-strong">Prazo prorrogado</span>}
          {call.isDemo && <DemoTag />}
        </p>
      </PageHeader>
      <div className="container layout-2col">
        <article>
          {call.status === "pendente_revisao" && (
            <Notice kind="warn">
              <p>
                <strong>Em verificação.</strong> Esta chamada foi encontrada automaticamente, mas ainda não foi confirmada: {call.reviewReasons.join("; ").toLowerCase() || "aguarda conferência da equipe"}. Confira as informações no link oficial.
              </p>
            </Notice>
          )}
          {(call.status === "encerrada" || call.status === "arquivada") && <Notice kind="error">Prazo encerrado. Registro mantido para histórico.</Notice>}

          <section className="section" aria-labelledby="periodico">
            <h2 id="periodico">Periódico</h2>
            <dl className="dl-grid">
              <dt>Nome do periódico</dt>
              <dd>{journal ? <Link href={`/oportunidades/periodicos/${journal.id}`}>{journal.title}</Link> : <span className="muted">Não identificado</span>}</dd>
              <dt>ISSN / e-ISSN</dt>
              <dd>
                <V value={journal?.issn} /> / <V value={journal?.eissn} />
              </dd>
              <dt>Instituição editora</dt>
              <dd>
                <V value={journal?.publisher} />
              </dd>
              <dt>País</dt>
              <dd>
                <V value={journal?.country} />
              </dd>
              <dt>Indexação verificável</dt>
              <dd>{bases.length ? bases.map((b) => INDEX_LABEL[b] ?? b).join(", ") : <span className="muted">Não localizado nas bases importadas</span>}</dd>
              <dt>Indicadores bibliométricos</dt>
              <dd>
                {metrics.length ? (
                  <ul style={{ margin: 0, paddingLeft: "1.1rem" }}>
                    {metrics.map(([k, m]) => (
                      <li key={k}>
                        {m.source}: <strong>{String(m.value)}</strong>
                        {m.year ? ` (${m.year})` : ""} {m.url && <Ext href={m.url}>fonte</Ext>}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <span className="muted">Não informado</span>
                )}
              </dd>
            </dl>
          </section>

          <section className="section" aria-labelledby="chamada">
            <h2 id="chamada">Chamada</h2>
            <dl className="dl-grid">
              <dt>Título original</dt>
              <dd lang={call.pageLanguage && call.pageLanguage !== "pt" ? call.pageLanguage : undefined}>{call.titleOriginal}</dd>
              <dt>Resumo da proposta</dt>
              <dd>
                {call.summaryPt ? (
                  <>
                    {call.summaryPt}
                    <span className="small muted">
                      {" "}
                      ({call.summarySource === "ia" ? "resumo em português gerado com auxílio de IA a partir do texto oficial" : call.summarySource === "manual" ? "redigido pela equipe" : "trecho extraído da página oficial"})
                    </span>
                  </>
                ) : (
                  <span className="muted">Não informado</span>
                )}
              </dd>
              <dt>Temas e eixos temáticos</dt>
              <dd>
                {call.themes.length ? (
                  <ul style={{ margin: 0, paddingLeft: "1.1rem" }}>
                    {call.themes.map((t, i) => (
                      <li key={i}>{t}</li>
                    ))}
                  </ul>
                ) : (
                  <span className="muted">Não informado</span>
                )}
              </dd>
              <dt>Área de conhecimento</dt>
              <dd>
                <V value={call.areas.map((a) => AREA_NAME[a] ?? a).join(", ")} fallback="Não classificada" />
              </dd>
              <dt>Aderência às linhas do PPGADM</dt>
              <dd>
                {call.lineAdherence.length ? (
                  <ul style={{ margin: 0, paddingLeft: "1.1rem" }}>
                    {call.lineAdherence.map((l) => (
                      <li key={l.line}>
                        {lineName.get(l.line) ?? l.line}: <strong>{l.score}%</strong>
                        {l.matched.length ? <span className="small muted"> — termos: {l.matched.slice(0, 6).join(", ")}</span> : null}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <span className="muted">Sem correspondência com as linhas</span>
                )}
                <span className="small muted" style={{ display: "block" }}>
                  Indicador automático, baseado em termos das linhas de pesquisa; serve apenas como orientação.
                </span>
              </dd>
              <dt>Data de abertura</dt>
              <dd>
                <DateText iso={call.openingDate} />
              </dd>
              <dt>Prazo final de submissão</dt>
              <dd>{call.callType === "fluxo_continuo" ? "Fluxo contínuo (sem prazo final)" : <DateText iso={call.deadline} />}</dd>
              <dt>Dias restantes</dt>
              <dd>{call.callType === "fluxo_continuo" ? "—" : <DaysLeft iso={call.deadline} />}</dd>
              <dt>Ano previsto de publicação</dt>
              <dd>
                <V value={call.publicationYear} />
              </dd>
              <dt>Idiomas aceitos</dt>
              <dd>
                <V value={langs.map((l) => LANGUAGE_NAMES[l] ?? l).join(", ")} />
                {!call.languages.length && langs.length ? <span className="small muted"> (idiomas do periódico)</span> : null}
              </dd>
              <dt>Taxas de publicação</dt>
              <dd>
                {APC_STATUS[call.apcStatus] ?? call.apcStatus}
                {call.apcDetails ? <span className="small muted"> — {call.apcDetails}</span> : null}
                {journal?.apcSourceUrl && call.apcStatus !== "nao_informado" ? (
                  <>
                    {" "}
                    <Ext href={journal.apcSourceUrl}>(fonte)</Ext>
                  </>
                ) : null}
              </dd>
              <dt>Link oficial da chamada</dt>
              <dd>
                <Ext href={call.callUrl} />
              </dd>
              <dt>Link oficial para submissão</dt>
              <dd>
                <Ext href={call.submissionUrl} />
              </dd>
              <dt>Última verificação</dt>
              <dd>{call.lastVerifiedAt ? formatDateTime(call.lastVerifiedAt) : <span className="muted">Não informado</span>}</dd>
              <dt>Status</dt>
              <dd>
                <CallStatusTag status={call.status} />
              </dd>
            </dl>
          </section>

          <ClassificationBlock
            classification={classification}
            ruleset={ruleset}
            legacy={legacy.map((q) => ({ value: q.value, category: q.category, referenceYear: q.referenceYear, sourceUrl: q.sourceUrl ?? INDICATOR_BASES.QUALIS.officialUrl }))}
          />

          <section className="section" aria-labelledby="evidencias">
            <h2 id="evidencias">Evidências e histórico</h2>
            <dl className="dl-grid">
              <dt>Fonte da informação</dt>
              <dd>
                <Ext href={ev.sourceUrl ?? call.callUrl} /> {ev.sourceOfficial ? <span className="tag tag-ok">site oficial</span> : <span className="tag tag-review">fonte não oficial</span>}
              </dd>
              <dt>Trecho com o prazo</dt>
              <dd>{ev.deadlineSnippet ? <blockquote className="snippet">{ev.deadlineSnippet}</blockquote> : <span className="muted">Não localizado</span>}</dd>
              <dt>Coleta</dt>
              <dd>
                {ev.fetchedAt ? formatDateTime(new Date(ev.fetchedAt)) : "—"}
                {ev.aiUsed ? <span className="small muted"> — IA usada apenas para {ev.aiFields?.join(", ") || "apoio"}; dados conferidos no texto oficial</span> : null}
              </dd>
            </dl>
            {hist.length > 0 && (
              <ul className="small">
                {hist.map((h) => (
                  <li key={h.id}>
                    {formatDateTime(h.createdAt)} — {CHANGE[h.changeType] ?? h.changeType}
                    {h.changeType === "prazo_alterado" ? `: de ${h.oldValue ? formatDateIso(String(h.oldValue)) : "não informado"} para ${formatDateIso(String(h.newValue))}` : ""}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </article>
        <aside>
          {call.deadline && call.status === "confirmada" && (
            <>
              <Countdown target={`${call.deadline}T23:59:59-03:00`} label="Prazo encerra em" />
              <h2 style={{ fontSize: "1rem" }}>Lembrete na agenda</h2>
              <AddToCalendar
                item={deadlineItem({
                  uid: `chamada-${call.id}`,
                  title: `Prazo: ${call.titleOriginal}${journal ? ` (${journal.acronym || journal.title})` : ""}`,
                  category: "prazos-artigos",
                  date: call.deadline,
                  url: `/oportunidades/chamadas/${call.slug}`,
                  externalUrl: call.callUrl,
                  description: call.summaryPt,
                  isDemo: call.isDemo,
                })}
              />
            </>
          )}
          <div className="btn-row" style={{ margin: "1rem 0" }}>
            <a className="btn" href={call.callUrl} target="_blank" rel="noopener noreferrer">
              Abrir chamada oficial<span className="visually-hidden"> (abre em nova aba)</span>
            </a>
            {call.submissionUrl && (
              <a className="btn btn-secondary" href={call.submissionUrl} target="_blank" rel="noopener noreferrer">
                Submeter<span className="visually-hidden"> (abre em nova aba)</span>
              </a>
            )}
          </div>
          <h2 style={{ fontSize: "1rem" }}>Compartilhar</h2>
          <ShareButtons url={url} title={call.titleOriginal} />
          <p className="small muted" style={{ marginTop: "1rem" }}>
            Encontrou um erro? <Link href={`/sugerir?tipo=chamada&url=${encodeURIComponent(call.callUrl)}`}>Avise a equipe</Link>.
          </p>
        </aside>
      </div>
    </>
  );
}
