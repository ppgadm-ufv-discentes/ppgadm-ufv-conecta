import { asc } from "drizzle-orm";
import { db } from "@/db";
import { commissions, users } from "@/db/schema";
import { CreateUserForm, ResetPasswordForm } from "@/components/admin/UserForms";
import { requirePermission } from "@/lib/auth/session";
import { ROLES } from "@/lib/catalog";
import { formatDateTime } from "@/lib/dates";
import { updateUserAction } from "./actions";

export const metadata = { title: "Usuários" };

const ERR: Record<string, string> = {
  "ultimo-admin": "Não é possível remover ou desativar o último administrador ativo.",
  proprio: "Você não pode desativar a própria conta.",
  comissao: "Escolha a comissão do responsável.",
};

const ROLE_HELP: Record<string, string> = {
  admin: "Acesso total, incluindo usuários, regras de classificação e configurações.",
  secretaria: "Publica conteúdo, valida sugestões e chamadas, importa listas, exporta dados e envia o boletim.",
  representacao: "Como a secretaria, e também gerencia fontes e agenda do monitoramento.",
  comissao: "Publica atividades, documentos e dados apenas da própria comissão.",
  colaborador: "Cria rascunhos, que precisam ser publicados por outro perfil.",
};

export default async function UsersPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requirePermission("users.manage");
  const sp = await searchParams;
  const list = await db.select().from(users).orderBy(asc(users.name));
  const comms = await db.select({ id: commissions.id, name: commissions.name }).from(commissions).orderBy(asc(commissions.name));
  const commOptions = Object.fromEntries(comms.map((c) => [String(c.id), c.name]));

  return (
    <>
      <h1>Usuários</h1>
      {sp.ok && <p className="notice notice-ok">Alterações salvas.</p>}
      {sp.erro && <p className="notice notice-error">{ERR[sp.erro] ?? "Não foi possível salvar."}</p>}

      <details className="box">
        <summary>Perfis de acesso</summary>
        <dl className="dl-grid small">
          {Object.entries(ROLES).map(([k, v]) => (
            <div key={k} style={{ display: "contents" }}>
              <dt>{v}</dt>
              <dd>{ROLE_HELP[k]}</dd>
            </div>
          ))}
        </dl>
      </details>

      <section className="section">
        <h2>Novo usuário</h2>
        <p className="small muted">Uma senha temporária é gerada e exibida uma única vez. No primeiro acesso, o usuário precisa definir uma senha própria.</p>
        <CreateUserForm roles={ROLES} commissions={commOptions} />
      </section>

      <section className="section">
        <h2>Usuários cadastrados</h2>
        <ul className="item-list">
          {list.map((u) => (
            <li key={u.id} id={`u${u.id}`} className="anchor-target">
              <div className="section-head" style={{ marginBottom: "0.3rem" }}>
                <div>
                  <strong>{u.name}</strong> {u.id === me.id && <span className="tag">você</span>} {!u.active && <span className="tag tag-closed">desativado</span>}{" "}
                  {u.email.endsWith("@exemplo.test") && <span className="tag tag-demo">demonstração</span>}
                  <div className="small muted">
                    {u.email} · último acesso: {u.lastLoginAt ? formatDateTime(u.lastLoginAt) : "nunca"}
                    {u.mustChangePassword ? " · senha temporária pendente de troca" : ""}
                  </div>
                </div>
              </div>
              <div className="admin-actions" style={{ alignItems: "flex-end" }}>
                <form action={updateUserAction} className="admin-filter" style={{ margin: 0 }}>
                  <input type="hidden" name="recordId" value={u.id} />
                  <div className="field">
                    <label htmlFor={`role-${u.id}`}>Perfil</label>
                    <select id={`role-${u.id}`} name="role" defaultValue={u.role}>
                      {Object.entries(ROLES).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor={`comm-${u.id}`}>Comissão</label>
                    <select id={`comm-${u.id}`} name="commissionId" defaultValue={u.commissionId ? String(u.commissionId) : ""}>
                      <option value="">—</option>
                      {comms.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <label className="check" style={{ margin: 0 }}>
                    <input type="checkbox" name="active" defaultChecked={u.active} /> <span>Ativo</span>
                  </label>
                  <button className="btn btn-quiet btn-small" type="submit">
                    Salvar
                  </button>
                </form>
                {u.id !== me.id && <ResetPasswordForm id={u.id} name={u.name} />}
              </div>
            </li>
          ))}
        </ul>
        <p className="small muted">Usuários não são excluídos, para preservar o registro de auditoria; desative quem deixar a equipe.</p>
      </section>
    </>
  );
}
