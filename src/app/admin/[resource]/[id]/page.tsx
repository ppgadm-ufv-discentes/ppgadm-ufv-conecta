import Link from "next/link";
import { and, desc, eq, getTableColumns } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { history, journalClassifications, monitorErrors } from "@/db/schema";
import { ConfirmSubmit } from "@/components/admin/ConfirmSubmit";
import { ResourceForm } from "@/components/admin/ResourceForm";
import { canEditRow, canPublish } from "@/lib/admin/access";
import { buildFormProps } from "@/lib/admin/form-props";
import { describeHistoryChange } from "@/lib/admin/history-format";
import { getResource } from "@/lib/admin/resources";
import { can } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";
import { formatDateIso, formatDateTime } from "@/lib/dates";
import { deleteResource } from "../actions";
import { applyDetectedDates, refreshJournal, runSourceNow } from "./extra-actions";

type Params = Promise<{ resource: string; id: string }>;
type SP = Promise<Record<string, string | string[] | undefined>>;

const DATE_LABEL: Record<string, string> = {
  submissionDeadline: "Prazo de submissão",
  resultsDate: "Resultados",
  registrationDeadline: "Inscrições",
  startDate: "Início",
  endDate: "Término",
};

export async function generateMetadata({ params }: { params: Params }) {
  const def = getResource((await params).resource);
  return { title: def ? `Editar ${def.singular}` : "Editar" };
}

export default async function EditResourcePage({ params, searchParams }: { params: Params; searchParams: SP }) {
  const user = await requireUser();
  const { resource, id: idRaw } = await params;
  const def = getResource(resource);
  const id = Number(idRaw);
  if (!def || !Number.isInteger(id)) notFound();
  const cols = getTableColumns(def.table) as unknown as Record<string, PgColumn>;
  const [row] = (await db.select().from(def.table).where(eq(cols.id, id))) as Record<string, unknown>[];
  if (!row) notFound();
  const sp = await searchParams;
  const editable = canEditRow(user, def, row);
  const props = await buildFormProps(def, user, row);
  const publicUrl = def.publicUrl?.(row) ?? null;
  const title = String(row.title ?? row.name ?? row.label ?? row.studentName ?? `#${id}`);

  const entityName = def.key === "congressos" ? "congress" : def.key === "oportunidades" ? "opportunity" : def.key === "periodicos" ? "journal" : def.key === "concursos" ? "concurso" : null;
  const hist = entityName ? await db.select().from(history).where(and(eq(history.entity, entityName), eq(history.entityId, id))).orderBy(desc(history.id)).limit(30) : [];

  return (
    <>
      <p className="small">
        <Link href={`/admin/${def.key}`}>← {def.label}</Link>
      </p>
      <div className="section-head">
        <h1 style={{ margin: 0 }}>{title}</h1>
        {publicUrl && (
          <Link className="btn btn-quiet btn-small" href={publicUrl} target="_blank">
            Ver no portal
          </Link>
        )}
      </div>
      {sp.salvo && <p className="notice notice-ok">Alterações salvas.</p>}
      {sp.erro === "permissao" && <p className="notice notice-error">Seu perfil não pode executar esta ação.</p>}
      {sp.erro === "exclusao" && <p className="notice notice-error">Não foi possível excluir: o registro pode estar vinculado a outros dados.</p>}
      {sp.executando && <p className="notice notice-ok">Verificação da fonte iniciada em segundo plano. Atualize a página em alguns instantes para ver o resultado.</p>}
      {typeof sp.metadados === "string" && (
        <p className={`notice ${sp.metadados === "falha" ? "notice-error" : "notice-ok"}`}>
          {sp.metadados === "falha" ? "Falha ao consultar as fontes abertas." : sp.metadados === "sem-alteracoes" ? "Metadados consultados: nada a atualizar." : `Metadados atualizados: ${sp.metadados.replace("atualizados:", "")}`}
        </p>
      )}

      {def.key === "congressos" && <CongressDetected row={row} id={id} canReview={can(user.role, "radar.review")} />}
      {def.key === "fontes" && <SourcePanel row={row} id={id} canRun={can(user.role, "monitor.run")} />}
      {def.key === "periodicos" && <JournalPanel id={id} />}

      {editable ? (
        <ResourceForm resource={def.key} id={id} submitLabel="Salvar alterações" {...props} />
      ) : (
        <p className="notice notice-warn">Seu perfil pode visualizar, mas não editar este registro (por exemplo, por já estar publicado ou pertencer a outra comissão).</p>
      )}

      {hist.length > 0 && (
        <section className="section" style={{ marginTop: "2rem" }}>
          <h2>Histórico</h2>
          <ul className="item-list small">
            {hist.map((h) => (
              <li key={h.id}>
                <strong>{formatDateTime(h.createdAt)}</strong> — {h.changeType.replace(/_/g, " ")}
                {h.note ? ` — ${h.note}` : ""}
                {describeHistoryChange(h.oldValue, h.newValue).map((line, i) => (
                  <div key={i} className="muted">
                    {line}
                  </div>
                ))}
              </li>
            ))}
          </ul>
        </section>
      )}

      {editable && canPublish(user, def) && def.canDelete !== false && !(user.role === "comissao" && def.key === "comissoes") && (
        <section className="section" style={{ marginTop: "2.5rem", borderTop: "1px solid var(--line)", paddingTop: "1rem" }}>
          <h2 style={{ fontSize: "1rem" }}>Excluir</h2>
          <p className="small muted">A exclusão é definitiva. {def.status ? "Para retirar do portal sem apagar, altere a situação para rascunho." : ""}</p>
          <form action={deleteResource}>
            <input type="hidden" name="__resource" value={def.key} />
            <input type="hidden" name="__id" value={id} />
            <ConfirmSubmit message={`Excluir definitivamente “${title}”? Esta ação não pode ser desfeita.`}>Excluir {def.singular}</ConfirmSubmit>
          </form>
        </section>
      )}
    </>
  );
}

function CongressDetected({ row, id, canReview }: { row: Record<string, unknown>; id: number; canReview: boolean }) {
  const detected = (row.detected as Record<string, { date: string; snippet: string }> | null) ?? {};
  const keys = Object.keys(detected).filter((k) => DATE_LABEL[k]);
  return (
    <section className="section box">
      <h2 style={{ fontSize: "1.1rem" }}>Datas detectadas pelo monitoramento</h2>
      {keys.length === 0 ? (
        <p className="small muted">
          Nenhuma data detectada na página oficial{row.detectedAt ? ` (última leitura em ${formatDateTime(row.detectedAt as Date)})` : ""}. Se a página divulgar as datas em PDF ou imagem, preencha manualmente abaixo após conferir.
        </p>
      ) : (
        <form action={applyDetectedDates}>
          <input type="hidden" name="recordId" value={id} />
          <p className="small">Confira cada trecho no site oficial antes de aplicar. Detecção em {row.detectedAt ? formatDateTime(row.detectedAt as Date) : "data não registrada"}.</p>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Aplicar</th>
                  <th scope="col">Campo</th>
                  <th scope="col">Detectado</th>
                  <th scope="col">Atual</th>
                  <th scope="col">Trecho da fonte</th>
                </tr>
              </thead>
              <tbody>
                {keys.map((k) => (
                  <tr key={k}>
                    <td>
                      <input type="checkbox" name={`apply_${k}`} aria-label={`Aplicar ${DATE_LABEL[k]}`} defaultChecked={row[k] !== detected[k].date} />
                    </td>
                    <td>{DATE_LABEL[k]}</td>
                    <td>{formatDateIso(detected[k].date)}</td>
                    <td>{row[k] ? formatDateIso(String(row[k])) : "—"}</td>
                    <td>
                      <span className="snippet">{detected[k].snippet}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {canReview && (
            <>
              <label className="check">
                <input type="checkbox" name="confirm" /> <span>Conferi as datas no site oficial: marcar o congresso como “datas confirmadas” (entra no calendário)</span>
              </label>
              <button className="btn btn-small" type="submit">
                Aplicar datas selecionadas
              </button>
            </>
          )}
        </form>
      )}
    </section>
  );
}

async function SourcePanel({ row, id, canRun }: { row: Record<string, unknown>; id: number; canRun: boolean }) {
  const errors = await db.select().from(monitorErrors).where(eq(monitorErrors.sourceId, id)).orderBy(desc(monitorErrors.id)).limit(5);
  return (
    <section className="section box">
      <h2 style={{ fontSize: "1.1rem" }}>Situação da fonte</h2>
      <dl className="dl-grid small">
        <dt>Última consulta</dt>
        <dd>{row.lastCheckedAt ? formatDateTime(row.lastCheckedAt as Date) : "Nunca"}</dd>
        <dt>Último sucesso</dt>
        <dd>{row.lastSuccessAt ? formatDateTime(row.lastSuccessAt as Date) : "Nunca"}</dd>
        <dt>Último status HTTP</dt>
        <dd>{String(row.lastStatus ?? "—")}</dd>
        <dt>Falhas consecutivas</dt>
        <dd>{String(row.consecutiveFailures ?? 0)}</dd>
        <dt>Itens encontrados (última consulta)</dt>
        <dd>{String(row.itemsFound ?? 0)}</dd>
        {row.lastError ? (
          <>
            <dt>Último erro</dt>
            <dd>{String(row.lastError)}</dd>
          </>
        ) : null}
      </dl>
      {errors.length > 0 && (
        <details>
          <summary className="small">Erros recentes</summary>
          <ul className="small">
            {errors.map((e) => (
              <li key={e.id}>
                {formatDateTime(e.createdAt)} — {e.errorType}
                {e.httpStatus ? ` ${e.httpStatus}` : ""}: {e.message}
              </li>
            ))}
          </ul>
        </details>
      )}
      {canRun && (
        <form action={runSourceNow} style={{ marginTop: "0.6rem" }}>
          <input type="hidden" name="recordId" value={id} />
          <button className="btn btn-secondary btn-small" type="submit">
            Verificar esta fonte agora
          </button>
        </form>
      )}
    </section>
  );
}

async function JournalPanel({ id }: { id: number }) {
  const [cls] = await db.select().from(journalClassifications).where(eq(journalClassifications.journalId, id)).orderBy(desc(journalClassifications.id)).limit(1);
  return (
    <section className="section box">
      <h2 style={{ fontSize: "1.1rem" }}>Classificação estimada e metadados</h2>
      <p className="small">
        Estrato estimado atual: <strong>{cls?.level ?? "não calculado"}</strong>
        {cls ? ` (calculado em ${formatDateTime(cls.computedAt)})` : ""}. <Link href={`/oportunidades/periodicos/${id}`}>Ver evidências na página pública</Link>.
      </p>
      <form action={refreshJournal}>
        <input type="hidden" name="recordId" value={id} />
        <button className="btn btn-secondary btn-small" type="submit">
          Consultar OpenAlex, DOAJ e Crossref
        </button>
      </form>
      <p className="small muted">Campos editados manualmente não são sobrescritos pela consulta automática.</p>
    </section>
  );
}
