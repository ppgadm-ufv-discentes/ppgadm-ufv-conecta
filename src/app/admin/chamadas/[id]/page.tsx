import Link from "next/link";
import { and, desc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { calls, history, journals, sources } from "@/db/schema";
import { CallForm } from "@/components/admin/CallForm";
import { ConfirmSubmit } from "@/components/admin/ConfirmSubmit";
import { CallStatusTag, Ext } from "@/components/ui";
import { callFormOptions, callToFormValues } from "@/lib/admin/call-form-data";
import { describeHistoryChange } from "@/lib/admin/history-format";
import { requirePermission } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/dates";
import { setCallStatus } from "../actions";

export const metadata = { title: "Revisar chamada" };

const OK_MSG: Record<string, string> = {
  confirmada: "Chamada confirmada e publicada no radar e no calendário.",
  descartada: "Chamada descartada. O monitoramento não voltará a sugeri-la.",
  arquivada: "Chamada arquivada.",
  pendente_revisao: "Chamada devolvida para verificação.",
  criada: "Chamada cadastrada.",
};

export default async function CallReviewPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePermission("radar.review");
  const id = Number((await params).id);
  const sp = await searchParams;
  const [row] = await db
    .select({ c: calls, j: journals, s: sources })
    .from(calls)
    .leftJoin(journals, eq(journals.id, calls.journalId))
    .leftJoin(sources, eq(sources.id, calls.sourceId))
    .where(eq(calls.id, id));
  if (!row) notFound();
  const { c, j, s } = row;
  const hist = await db.select().from(history).where(and(eq(history.entity, "call"), eq(history.entityId, id))).orderBy(desc(history.id)).limit(30);
  const opts = await callFormOptions();
  const ev = c.evidence ?? {};

  return (
    <>
      <p className="small">
        <Link href="/admin/chamadas">← Chamadas</Link>
      </p>
      <div className="section-head">
        <h1 style={{ margin: 0 }}>{c.titleOriginal}</h1>
        <CallStatusTag status={c.status} />
      </div>
      {sp.ok && <p className="notice notice-ok">{OK_MSG[sp.ok] ?? "Feito."}</p>}
      {sp.erro === "prazo" && <p className="notice notice-error">Informe e salve o prazo final antes de confirmar (exceto chamadas em fluxo contínuo).</p>}

      <div className="layout-2col">
        <div>
          {c.reviewReasons.length > 0 && (
            <div className="notice notice-warn">
              <strong>Pontos a verificar:</strong>
              <ul style={{ margin: "0.3rem 0 0", paddingLeft: "1.1rem" }}>
                {c.reviewReasons.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>
          )}
          <section className="section">
            <h2>Evidências da coleta</h2>
            <dl className="dl-grid small">
              <dt>Link de origem</dt>
              <dd>
                <Ext href={ev.sourceUrl ?? c.callUrl} /> {ev.sourceOfficial ? <span className="tag tag-ok">site oficial</span> : <span className="tag tag-review">fonte não oficial</span>}
              </dd>
              <dt>Fonte monitorada</dt>
              <dd>{s ? <Link href={`/admin/fontes/${s.id}`}>{s.name}</Link> : "Cadastro manual"}</dd>
              <dt>Coletado em</dt>
              <dd>{ev.fetchedAt ? formatDateTime(new Date(ev.fetchedAt)) : "—"}</dd>
              <dt>Trecho do prazo</dt>
              <dd>{ev.deadlineSnippet ? <span className="snippet">{ev.deadlineSnippet}</span> : <span className="muted">Nenhum trecho com data e ano</span>}</dd>
              {ev.deadlineCandidates && ev.deadlineCandidates.length > 1 && (
                <>
                  <dt>Datas candidatas</dt>
                  <dd>{ev.deadlineCandidates.join("; ")}</dd>
                </>
              )}
              <dt>Trecho de abertura</dt>
              <dd>{ev.openingSnippet ? <span className="snippet">{ev.openingSnippet}</span> : "—"}</dd>
              <dt>Assistência de IA</dt>
              <dd>{ev.aiUsed ? `Sim (${ev.aiModel ?? "modelo"}): ${ev.aiFields?.join(", ") || "sem campos aceitos"}` : "Não"}</dd>
              {ev.altUrls && ev.altUrls.length > 0 && (
                <>
                  <dt>Outros endereços</dt>
                  <dd>
                    {ev.altUrls.map((u) => (
                      <div key={u}>
                        <Ext href={u} />
                      </div>
                    ))}
                  </dd>
                </>
              )}
              <dt>Periódico</dt>
              <dd>{j ? <Link href={`/admin/periodicos/${j.id}`}>{j.title}</Link> : <span className="muted">Não identificado</span>}</dd>
            </dl>
            {ev.excerpt && (
              <details className="box">
                <summary>Trecho do texto coletado</summary>
                <p className="small" style={{ whiteSpace: "pre-wrap" }}>
                  {ev.excerpt}
                </p>
              </details>
            )}
          </section>

          <section className="section">
            <h2>Editar informações</h2>
            <p className="small muted">Campos alterados aqui ficam travados: o monitoramento não os sobrescreve nas próximas verificações.</p>
            <CallForm mode="edit" id={c.id} values={callToFormValues(c)} locked={c.lockedFields ?? []} {...opts} />
          </section>
        </div>
        <aside>
          <section className="section box">
            <h2 style={{ fontSize: "1.05rem" }}>Decisão</h2>
            <form action={setCallStatus} className="form">
              <input type="hidden" name="recordId" value={c.id} />
              <div className="field">
                <label htmlFor="note">Observação (opcional)</label>
                <textarea id="note" name="note" rows={2} />
              </div>
              <div className="btn-row" style={{ flexDirection: "column", alignItems: "stretch" }}>
                {c.status !== "confirmada" && (
                  <button className="btn btn-small" type="submit" name="status" value="confirmada">
                    Confirmar e publicar
                  </button>
                )}
                {c.status !== "pendente_revisao" && (
                  <button className="btn btn-quiet btn-small" type="submit" name="status" value="pendente_revisao">
                    Devolver para verificação
                  </button>
                )}
                {c.status !== "arquivada" && (
                  <button className="btn btn-quiet btn-small" type="submit" name="status" value="arquivada">
                    Arquivar
                  </button>
                )}
                {c.status !== "descartada" && (
                  <ConfirmSubmit message="Descartar esta chamada? Ela deixará de aparecer e o monitoramento não a sugerirá novamente." name="status" value="descartada">
                    Descartar (não é chamada válida)
                  </ConfirmSubmit>
                )}
              </div>
            </form>
            {c.status === "confirmada" && (
              <p className="small">
                <Link href={`/oportunidades/chamadas/${c.slug}`} target="_blank">
                  Ver no portal
                </Link>
              </p>
            )}
          </section>
          <section className="section">
            <h2 style={{ fontSize: "1.05rem" }}>Histórico</h2>
            <ul className="item-list small">
              {hist.map((h) => (
                <li key={h.id}>
                  <strong>{formatDateTime(h.createdAt)}</strong> — {h.changeType.replace(/_/g, " ")}
                  {h.userId ? " (equipe)" : h.runId ? ` (execução #${h.runId})` : ""}
                  {h.note ? `: ${h.note}` : ""}
                  {describeHistoryChange(h.oldValue, h.newValue).map((line, i) => (
                    <div key={i} className="muted">
                      {line}
                    </div>
                  ))}
                </li>
              ))}
            </ul>
            <p className="small muted">
              Primeira coleta: {formatDateTime(c.firstSeenAt)}. Última verificação: {formatDateTime(c.lastVerifiedAt)}.
            </p>
          </section>
        </aside>
      </div>
    </>
  );
}
