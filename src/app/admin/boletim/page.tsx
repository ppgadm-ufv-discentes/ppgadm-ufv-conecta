import { desc, sql } from "drizzle-orm";
import { db } from "@/db";
import { newsletterEditions, subscribers } from "@/db/schema";
import { ConfirmSubmit } from "@/components/admin/ConfirmSubmit";
import { requirePermission } from "@/lib/auth/session";
import { formatDateIso, formatDateTime } from "@/lib/dates";
import { emailConfigured } from "@/lib/newsletter/email";
import { deleteEditionAction, generatePreviewAction, sendNowAction, sendTestAction } from "./actions";

export const metadata = { title: "Boletim PPGADM em Agenda" };

const OK: Record<string, string> = {
  gerada: "Prévia gerada. Confira o conteúdo antes de enviar.",
  enviando: "Envio iniciado em segundo plano. Atualize a página em alguns minutos para ver o total de destinatários.",
  teste: "Edição de teste enviada para o seu e-mail.",
  excluida: "Prévia excluída.",
};
const ERR: Record<string, string> = {
  email: "O envio está desativado: configure um serviço de e-mail (variáveis EMAIL_PROVIDER, EMAIL_FROM e credenciais).",
  teste: "Não foi possível enviar o teste. Verifique a configuração do serviço de e-mail.",
};
const STATUS: Record<string, string> = { gerado: "Prévia", enviado: "Enviada", envio_desativado: "Gerada (envio desativado)" };

export default async function NewsletterAdminPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requirePermission("newsletter.manage");
  const sp = await searchParams;
  const mail = emailConfigured();
  const [stats] = await db
    .select({
      semanal: sql<number>`count(*) filter (where ${subscribers.confirmedAt} is not null and ${subscribers.unsubscribedAt} is null and ${subscribers.frequency} = 'semanal')::int`,
      mensal: sql<number>`count(*) filter (where ${subscribers.confirmedAt} is not null and ${subscribers.unsubscribedAt} is null and ${subscribers.frequency} = 'mensal')::int`,
      pendentes: sql<number>`count(*) filter (where ${subscribers.confirmedAt} is null and ${subscribers.unsubscribedAt} is null)::int`,
      cancelados: sql<number>`count(*) filter (where ${subscribers.unsubscribedAt} is not null)::int`,
    })
    .from(subscribers);
  const editions = await db.select().from(newsletterEditions).orderBy(desc(newsletterEditions.id)).limit(30);

  return (
    <>
      <h1>Boletim “PPGADM em Agenda”</h1>
      {sp.ok && <p className="notice notice-ok">{OK[sp.ok] ?? "Feito."}</p>}
      {sp.erro && <p className="notice notice-error">{ERR[sp.erro] ?? "Não foi possível concluir."}</p>}
      {!mail && (
        <div className="notice notice-warn">
          Nenhum serviço de e-mail configurado: as edições são geradas e publicadas no site, mas não são enviadas. Para ativar, configure Resend (plano gratuito) ou o SMTP institucional — veja a
          documentação de hospedagem.
        </div>
      )}

      <section className="section">
        <h2>Inscritos</h2>
        <ul className="kpi-row">
          <li>
            <strong>{stats?.semanal ?? 0}</strong> edição semanal
          </li>
          <li>
            <strong>{stats?.mensal ?? 0}</strong> edição mensal
          </li>
          <li>
            <strong>{stats?.pendentes ?? 0}</strong> aguardando confirmação
          </li>
          <li>
            <strong>{stats?.cancelados ?? 0}</strong> cancelaram
          </li>
        </ul>
        <p className="small muted">
          Só recebem o boletim pessoas que confirmaram a inscrição pelo link enviado por e-mail (dupla confirmação). Inscrições não confirmadas em 7 dias são apagadas automaticamente.
        </p>
      </section>

      <section className="section">
        <h2>Gerar e enviar</h2>
        <p className="small">
          O envio automático acontece às segundas-feiras (semanal) e no dia 1º de cada mês (mensal), pelo agendador. Use os botões abaixo para conferir uma prévia ou fazer um envio extraordinário.
        </p>
        <div className="admin-actions">
          {(["semanal", "mensal"] as const).map((p) => (
            <form key={p} action={generatePreviewAction}>
              <input type="hidden" name="period" value={p} />
              <button className="btn btn-quiet btn-small" type="submit">
                Gerar prévia {p}
              </button>
            </form>
          ))}
          {mail &&
            (["semanal", "mensal"] as const).map((p) => (
              <form key={`s-${p}`} action={sendNowAction}>
                <input type="hidden" name="period" value={p} />
                <ConfirmSubmit
                  className="btn btn-small"
                  message={`Gerar e enviar agora a edição ${p} para ${p === "semanal" ? stats?.semanal ?? 0 : stats?.mensal ?? 0} inscrito(s) confirmados? O envio não pode ser desfeito.`}
                >
                  Enviar edição {p} agora
                </ConfirmSubmit>
              </form>
            ))}
        </div>
      </section>

      <section className="section">
        <h2>Edições</h2>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Período</th>
                <th scope="col">Assunto</th>
                <th scope="col">Situação</th>
                <th scope="col">Destinatários</th>
                <th scope="col">
                  <span className="visually-hidden">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {editions.map((e) => (
                <tr key={e.id} className={sp.edicao === String(e.id) ? "row-highlight" : undefined}>
                  <td>{e.id}</td>
                  <td className="small">
                    {e.period} · {formatDateIso(e.periodStart)} a {formatDateIso(e.periodEnd)}
                  </td>
                  <td className="small">
                    <a href={`/api/boletim/edicao/${e.id}`} target="_blank" rel="noopener">
                      {e.subject}
                    </a>
                  </td>
                  <td className="small">
                    {STATUS[e.status] ?? e.status}
                    <div className="muted">{e.sentAt ? formatDateTime(e.sentAt) : formatDateTime(e.generatedAt)}</div>
                  </td>
                  <td>{e.recipients}</td>
                  <td>
                    <div className="admin-actions">
                      {mail && (
                        <form action={sendTestAction}>
                          <input type="hidden" name="recordId" value={e.id} />
                          <button className="btn btn-quiet btn-small" type="submit" title={`Envia somente para ${user.email}`}>
                            Teste para mim
                          </button>
                        </form>
                      )}
                      {e.status === "gerado" && (
                        <form action={deleteEditionAction}>
                          <input type="hidden" name="recordId" value={e.id} />
                          <ConfirmSubmit message="Excluir esta prévia?">Excluir</ConfirmSubmit>
                        </form>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {editions.length === 0 && <p className="muted">Nenhuma edição gerada ainda.</p>}
      </section>
    </>
  );
}
