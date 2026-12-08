import Link from "next/link";
import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { suggestions, users } from "@/db/schema";
import { ConfirmSubmit } from "@/components/admin/ConfirmSubmit";
import { Ext } from "@/components/ui";
import { conversionHref } from "@/lib/admin/suggestion-convert";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { SUGGESTION_KINDS } from "@/lib/catalog";
import { formatDateTime } from "@/lib/dates";
import { deleteSuggestion, reviewSuggestion } from "../actions";

export const metadata = { title: "Sugestão" };

const STATUS_LABEL: Record<string, string> = { pendente: "Pendente", aprovada: "Aprovada", rejeitada: "Rejeitada" };
const ROLE_LABEL: Record<string, string> = { docente: "Docente", discente: "Discente", "grupo-pesquisa": "Grupo de pesquisa", secretaria: "Secretaria", outro: "Outro" };
const OK_MSG: Record<string, string> = {
  aprovada: "Sugestão marcada como aprovada.",
  rejeitada: "Sugestão rejeitada.",
  pendente: "Sugestão reaberta.",
};
const ENTITY_PATH: Record<string, string> = { chamadas: "/admin/chamadas" };

export default async function SuggestionPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requirePermission("suggestions.review");
  const id = Number((await params).id);
  const sp = await searchParams;
  if (!Number.isInteger(id)) notFound();
  const [s] = await db.select().from(suggestions).where(eq(suggestions.id, id));
  if (!s) notFound();
  const [reviewer] = s.reviewedBy ? await db.select({ name: users.name }).from(users).where(eq(users.id, s.reviewedBy)) : [];
  const conv = conversionHref(s);
  const canConvert = can(user.role, conv.perm === "content" ? "content.publish" : conv.perm) || (conv.perm === "content" && can(user.role, "content.draft"));
  const anonymized = s.submitterEmail.endsWith("@anonimizado.invalid");
  const mailto = `mailto:${s.submitterEmail}?subject=${encodeURIComponent(`Sua sugestão ao PPGADM UFV Conecta: ${s.title}`)}`;
  const createdHref = s.createdEntity && s.createdEntityId ? `${ENTITY_PATH[s.createdEntity] ?? `/admin/${s.createdEntity}`}/${s.createdEntityId}` : null;

  return (
    <>
      <p className="small">
        <Link href="/admin/sugestoes">← Sugestões</Link>
      </p>
      <div className="section-head">
        <h1 style={{ margin: 0 }}>{s.title}</h1>
        <span className="tag">{STATUS_LABEL[s.status] ?? s.status}</span>
      </div>
      {sp.ok && <p className="notice notice-ok">{OK_MSG[sp.ok] ?? "Feito."}</p>}

      <div className="layout-2col">
        <div>
          <dl className="dl-grid">
            <dt>Tipo</dt>
            <dd>{SUGGESTION_KINDS[s.kind] ?? s.kind}</dd>
            <dt>Descrição</dt>
            <dd style={{ whiteSpace: "pre-wrap" }}>{s.description || <span className="muted">Não informada</span>}</dd>
            <dt>Datas informadas</dt>
            <dd>
              {s.startsAt ? formatDateTime(s.startsAt) : null}
              {s.startsAt && s.dateText ? " · " : null}
              {s.dateText ? `“${s.dateText}”` : null}
              {!s.startsAt && !s.dateText && <span className="muted">Não informadas</span>}
            </dd>
            <dt>Link</dt>
            <dd>{s.url ? <Ext href={s.url} /> : <span className="muted">Não informado</span>}</dd>
            <dt>Enviada por</dt>
            <dd>
              {s.submitterName}
              {s.submitterRole ? ` (${ROLE_LABEL[s.submitterRole] ?? s.submitterRole})` : ""}
              {!anonymized && (
                <>
                  {" · "}
                  <a href={mailto}>{s.submitterEmail}</a>
                </>
              )}
            </dd>
            <dt>Recebida em</dt>
            <dd>{formatDateTime(s.createdAt)}</dd>
            <dt>Consentimento</dt>
            <dd>{s.consent ? "Sim, aceitou o uso dos dados para análise da sugestão" : "Não registrado"}</dd>
            {s.reviewedAt && (
              <>
                <dt>Análise</dt>
                <dd>
                  {formatDateTime(s.reviewedAt)}
                  {reviewer ? ` por ${reviewer.name}` : ""}
                  {s.reviewNote ? ` — ${s.reviewNote}` : ""}
                </dd>
              </>
            )}
            {createdHref && (
              <>
                <dt>Registro criado</dt>
                <dd>
                  <Link href={createdHref}>Abrir registro</Link>
                </dd>
              </>
            )}
          </dl>
          <p className="small muted">
            Confira as informações na fonte oficial antes de publicar. Dados pessoais de quem enviou ficam visíveis apenas para a equipe e são anonimizados automaticamente após o prazo da política de
            privacidade.
          </p>
        </div>

        <aside>
          <section className="section box">
            <h2 style={{ fontSize: "1.05rem" }}>Aprovar</h2>
            {canConvert ? (
              <>
                <p className="small">Abre o formulário de {conv.target.toLowerCase()} pré-preenchido. A sugestão é marcada como aprovada quando o registro é salvo.</p>
                <Link className="btn btn-small" href={conv.href}>
                  Criar registro a partir da sugestão
                </Link>
              </>
            ) : (
              <p className="small">Seu perfil não pode criar registros do tipo “{conv.target}”. Encaminhe para a representação ou secretaria.</p>
            )}
          </section>

          <section className="section box">
            <h2 style={{ fontSize: "1.05rem" }}>Outras decisões</h2>
            <form action={reviewSuggestion} className="form">
              <input type="hidden" name="recordId" value={s.id} />
              <div className="field">
                <label htmlFor="note">Observação interna</label>
                <textarea id="note" name="note" rows={2} defaultValue={s.reviewNote ?? ""} />
                <p className="hint">Ex.: duplicada, fora do escopo, informação não confirmada.</p>
              </div>
              <div className="btn-row" style={{ flexDirection: "column", alignItems: "stretch" }}>
                {s.status !== "aprovada" && (
                  <button className="btn btn-quiet btn-small" type="submit" name="status" value="aprovada">
                    Marcar como aprovada (já publicada)
                  </button>
                )}
                {s.status !== "rejeitada" && (
                  <button className="btn btn-quiet btn-small" type="submit" name="status" value="rejeitada">
                    Rejeitar
                  </button>
                )}
                {s.status !== "pendente" && (
                  <button className="btn btn-quiet btn-small" type="submit" name="status" value="pendente">
                    Reabrir
                  </button>
                )}
              </div>
            </form>
            {!anonymized && (
              <p className="small">
                <a href={mailto}>Responder a quem enviou (abre seu programa de e-mail)</a>
              </p>
            )}
          </section>

          <section className="section">
            <form action={deleteSuggestion}>
              <input type="hidden" name="recordId" value={s.id} />
              <ConfirmSubmit message="Excluir definitivamente esta sugestão e os dados de quem a enviou? Esta ação não pode ser desfeita.">Excluir definitivamente</ConfirmSubmit>
            </form>
            <p className="small muted">Use para pedidos de exclusão de dados (LGPD) ou mensagens indevidas.</p>
          </section>
        </aside>
      </div>
    </>
  );
}
