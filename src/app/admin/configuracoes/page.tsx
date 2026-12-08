import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { calls, commissions, congresses, defenses, documents, events, labs, news, opportunities, representatives, researchGroups, users } from "@/db/schema";
import { requirePermission } from "@/lib/auth/session";
import { DEMO_EMAIL_DOMAIN } from "@/lib/demo";
import { aiEnabled } from "@/lib/monitor/ai";
import { searchConfigured } from "@/lib/monitor/runner";
import { emailConfigured } from "@/lib/newsletter/email";
import { contactEmail, siteUrl } from "@/lib/site";
import { clearDemoAction } from "./actions";

export const metadata = { title: "Configurações" };

type Check = { name: string; ok: boolean; detail: string; required?: boolean };

export default async function SettingsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePermission("settings.manage");
  const sp = await searchParams;
  const dbUrl = process.env.DATABASE_URL ?? "";
  const checks: Check[] = [
    { name: "Banco de dados", ok: true, detail: dbUrl.startsWith("pglite:") || !dbUrl ? "PGlite local (adequado para desenvolvimento e testes)" : "PostgreSQL (DATABASE_URL)", required: true },
    { name: "Endereço público (SITE_URL)", ok: !!process.env.SITE_URL, detail: process.env.SITE_URL ? siteUrl() : "Não definido: links do boletim e do calendário usarão http://localhost:3000", required: true },
    { name: "Chave do agendador (CRON_SECRET)", ok: (process.env.CRON_SECRET ?? "").length >= 16, detail: (process.env.CRON_SECRET ?? "").length >= 16 ? "Configurada" : "Não configurada (mínimo de 16 caracteres): buscas agendadas e boletim automático desativados", required: true },
    { name: "Serviço de e-mail", ok: emailConfigured(), detail: emailConfigured() ? `Ativo (${process.env.EMAIL_PROVIDER})` : "Desativado: boletim e avisos não são enviados" },
    { name: "Avisos à equipe (NOTIFY_EMAIL)", ok: !!process.env.NOTIFY_EMAIL, detail: process.env.NOTIFY_EMAIL ? "Configurado" : "Não configurado: novas sugestões não geram aviso por e-mail" },
    { name: "E-mail de contato (CONTACT_EMAIL)", ok: !!process.env.CONTACT_EMAIL, detail: contactEmail() ?? "Não configurado: o rodapé e a página de privacidade não exibem contato" },
    { name: "Contato do robô (MONITOR_CONTACT_EMAIL)", ok: !!process.env.MONITOR_CONTACT_EMAIL, detail: process.env.MONITOR_CONTACT_EMAIL ? "Informado no User-Agent do robô" : "Recomendado: permite que sites monitorados contatem a equipe" },
    { name: "Assistência de IA (ANTHROPIC_API_KEY)", ok: aiEnabled(), detail: aiEnabled() ? "Ativa para extração de campos de chamadas" : "Desativada (extração por regras; opcional)" },
    { name: "Busca na web (BRAVE_SEARCH_API_KEY)", ok: searchConfigured(), detail: searchConfigured() ? "Ativa" : "Desativada (opcional)" },
    {
      name: "Chave de anonimização (SESSION_SECRET)",
      ok: (process.env.SESSION_SECRET ?? "").length >= 32,
      detail: (process.env.SESSION_SECRET ?? "").length >= 32 ? "Configurada (usada para gravar endereços IP apenas na forma de hash)" : "Defina um valor aleatório com 32+ caracteres em produção (protege o hash dos endereços IP)",
      required: true,
    },
    { name: "Backup criptografado (BACKUP_PASSPHRASE)", ok: !!process.env.BACKUP_PASSPHRASE, detail: process.env.BACKUP_PASSPHRASE ? "Configurada neste servidor" : "Defina no agendador de backups (GitHub Actions); não é necessária no servidor web" },
  ];

  const demoTables = { Eventos: events, Defesas: defenses, Comissões: commissions, Representantes: representatives, Documentos: documents, Notícias: news, Grupos: researchGroups, Laboratórios: labs, Chamadas: calls, Congressos: congresses, Oportunidades: opportunities };
  const demoCounts = await Promise.all(
    Object.entries(demoTables).map(async ([label, t]) => {
      const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(t).where(eq(t.isDemo, true));
      return { label, n: r?.n ?? 0 };
    }),
  );
  const [demoUsers] = await db.select({ n: sql<number>`count(*)::int` }).from(users).where(sql`${users.email} like ${"%" + DEMO_EMAIL_DOMAIN}`);
  const demoTotal = demoCounts.reduce((a, b) => a + b.n, 0) + (demoUsers?.n ?? 0);

  return (
    <>
      <h1>Configurações</h1>
      <p className="small muted">
        Credenciais e chaves ficam em variáveis de ambiente do servidor e nunca são exibidas aqui. Para alterá-las, edite o arquivo <code>.env</code> (servidor próprio) ou as variáveis do provedor
        de hospedagem e reinicie a aplicação.
      </p>
      {sp.ok === "demo" && <p className="notice notice-ok">Dados demonstrativos e contas de demonstração removidos.</p>}
      {sp.ok === "demo-sem-conta" && (
        <p className="notice notice-warn">Dados demonstrativos removidos. A conta de demonstração foi mantida porque não há outro administrador ativo: crie sua conta em Usuários e repita.</p>
      )}
      {sp.erro === "confirmacao" && <p className="notice notice-error">Digite REMOVER para confirmar.</p>}

      <section className="section">
        <h2>Situação da configuração</h2>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Item</th>
                <th scope="col">Situação</th>
                <th scope="col">Detalhe</th>
              </tr>
            </thead>
            <tbody>
              {checks.map((c) => (
                <tr key={c.name}>
                  <td>
                    {c.name}
                    {c.required && <span className="small muted"> (essencial)</span>}
                  </td>
                  <td>{c.ok ? <span className="tag tag-ok">ok</span> : <span className={`tag ${c.required ? "tag-closed" : "tag-review"}`}>{c.required ? "pendente" : "opcional"}</span>}</td>
                  <td className="small">{c.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="section" id="demo">
        <h2>Dados demonstrativos</h2>
        {demoTotal === 0 ? (
          <p>Não há dados demonstrativos no banco.</p>
        ) : (
          <>
            <p>
              Registros marcados como demonstrativos aparecem no portal com a etiqueta “demonstrativo”. Remova-os antes da divulgação do portal:
            </p>
            <ul className="small">
              {demoCounts
                .filter((d) => d.n > 0)
                .map((d) => (
                  <li key={d.label}>
                    {d.label}: {d.n}
                  </li>
                ))}
              {(demoUsers?.n ?? 0) > 0 && <li>Contas de demonstração ({DEMO_EMAIL_DOMAIN}): {demoUsers?.n}</li>}
            </ul>
            <form action={clearDemoAction} className="form" style={{ maxWidth: "26rem" }}>
              <div className="field">
                <label htmlFor="confirm">Digite REMOVER para confirmar</label>
                <input id="confirm" name="confirm" autoComplete="off" />
              </div>
              <button className="btn btn-danger btn-small" type="submit">
                Remover todos os dados demonstrativos
              </button>
            </form>
            <p className="small muted">A remoção é definitiva. Dados reais cadastrados pela equipe não são afetados.</p>
          </>
        )}
      </section>
    </>
  );
}
