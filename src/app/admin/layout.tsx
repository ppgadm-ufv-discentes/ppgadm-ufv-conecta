import Link from "next/link";
import { eq, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { calls, concursos, congresses, opportunities, suggestions } from "@/db/schema";
import { AdminNavToggle } from "@/components/admin/AdminNavToggle";
import { canAccess } from "@/lib/admin/access";
import { getResource } from "@/lib/admin/resources";
import { can, type Permission } from "@/lib/auth/permissions";
import { requireUser, type CurrentUser } from "@/lib/auth/session";
import { ROLES } from "@/lib/catalog";
import { logoutAction } from "./session-actions";

export const metadata = { title: { default: "Painel", template: "%s — Painel PPGADM Conecta" }, robots: { index: false, follow: false } };

type Item = { href: string; label: string; count?: number; show: (u: CurrentUser) => boolean };

const res = (key: string) => (u: CurrentUser) => {
  const d = getResource(key);
  return !!d && canAccess(u, d);
};
const perm = (p: Permission) => (u: CurrentUser) => can(u.role, p);

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const pathname = (await headers()).get("x-pathname") ?? "/admin";
  if (user.mustChangePassword && !pathname.startsWith("/admin/conta")) redirect("/admin/conta?trocar=1");

  const n = sql<number>`count(*)::int`;
  const [[sug], [cal], [con], [opp], [conc]] = await Promise.all([
    db.select({ n }).from(suggestions).where(eq(suggestions.status, "pendente")),
    db.select({ n }).from(calls).where(eq(calls.status, "pendente_revisao")),
    db.select({ n }).from(congresses).where(eq(congresses.status, "pendente_revisao")),
    db.select({ n }).from(opportunities).where(eq(opportunities.status, "pendente_revisao")),
    db.select({ n }).from(concursos).where(eq(concursos.status, "pendente_revisao")),
  ]);
  const counts = { sug: sug?.n ?? 0, cal: cal?.n ?? 0, con: con?.n ?? 0, opp: opp?.n ?? 0, conc: conc?.n ?? 0 };

  const sections: { title: string; items: Item[] }[] = [
    { title: "Visão geral", items: [{ href: "/admin", label: "Painel", show: () => true }] },
    {
      title: "Revisão",
      items: [
        { href: "/admin/sugestoes", label: "Sugestões recebidas", count: counts?.sug, show: perm("suggestions.review") },
        { href: "/admin/chamadas", label: "Chamadas encontradas", count: counts?.cal, show: perm("radar.review") },
        { href: "/admin/congressos", label: "Congressos", count: counts?.con, show: res("congressos") },
        { href: "/admin/oportunidades", label: "Editais e oportunidades", count: counts?.opp, show: res("oportunidades") },
        { href: "/admin/concursos?situacao=pendente_revisao", label: "Concursos e carreiras", count: counts?.conc, show: res("concursos") },
      ],
    },
    {
      title: "Conteúdo",
      items: [
        { href: "/admin/eventos", label: "Eventos e atividades", show: res("eventos") },
        { href: "/admin/defesas", label: "Defesas e qualificações", show: res("defesas") },
        { href: "/admin/noticias", label: "Notícias", show: res("noticias") },
        { href: "/admin/instagram", label: "Importar post do Instagram", show: perm("content.draft") },
        { href: "/admin/comissoes", label: "Comissões", show: res("comissoes") },
        { href: "/admin/documentos", label: "Documentos", show: res("documentos") },
        { href: "/admin/representantes", label: "Representantes", show: res("representantes") },
        { href: "/admin/grupos", label: "Grupos de pesquisa", show: res("grupos") },
        { href: "/admin/laboratorios", label: "Laboratórios", show: res("laboratorios") },
      ],
    },
    {
      title: "Radar científico",
      items: [
        { href: "/admin/periodicos", label: "Periódicos", show: res("periodicos") },
        { href: "/admin/classificacao", label: "Classificação e listas", show: (u) => can(u.role, "rules.manage") || can(u.role, "indicators.import") },
        { href: "/admin/criterios", label: "Critérios adicionais", show: res("criterios") },
      ],
    },
    {
      title: "Monitoramento",
      items: [
        { href: "/admin/monitoramento", label: "Execuções e agenda", show: perm("monitor.run") },
        { href: "/admin/fontes", label: "Fontes", show: res("fontes") },
        { href: "/admin/concursos-monitor", label: "Concursos: coleta e indicadores", show: perm("radar.review") },
      ],
    },
    { title: "Comunicação", items: [{ href: "/admin/boletim", label: "Boletim PPGADM em Agenda", show: perm("newsletter.manage") }] },
    {
      title: "Administração",
      items: [
        { href: "/admin/usuarios", label: "Usuários", show: perm("users.manage") },
        { href: "/admin/categorias", label: "Categorias do calendário", show: res("categorias") },
        { href: "/admin/linhas", label: "Linhas de pesquisa", show: res("linhas") },
        { href: "/admin/exportar", label: "Exportar e backup", show: perm("data.export") },
        { href: "/admin/auditoria", label: "Registro de auditoria", show: perm("users.manage") },
        { href: "/admin/configuracoes", label: "Configurações", show: perm("settings.manage") },
      ],
    },
  ];

  const isCurrent = (href: string) => (href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(href + "/"));

  return (
    <div className="admin-shell">
      <a className="skip-link" href="#painel-conteudo">
        Ir para o conteúdo
      </a>
      <aside className="admin-side">
        <Link className="admin-brand" href="/admin">
          PPGADM UFV Conecta
          <small>Painel administrativo</small>
        </Link>
        <AdminNavToggle>
        <nav aria-label="Menu do painel">
          {sections.map((s) => {
            const items = s.items.filter((i) => i.show(user));
            if (!items.length) return null;
            return (
              <div key={s.title}>
                <h2>{s.title}</h2>
                <ul>
                  {items.map((i) => (
                    <li key={i.href}>
                      <Link href={i.href} aria-current={isCurrent(i.href) ? "page" : undefined}>
                        <span>{i.label}</span>
                        {i.count ? (
                          <span className="count" aria-label={`${i.count} pendente(s)`}>
                            {i.count}
                          </span>
                        ) : null}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </nav>
        </AdminNavToggle>
      </aside>
      <div className="admin-main">
        <div className="admin-top">
          <span>
            <strong>{user.name}</strong> — {ROLES[user.role] ?? user.role}
          </span>
          <span className="admin-actions">
            <Link href="/" className="btn btn-quiet btn-small">
              Ver portal
            </Link>
            <Link href="/admin/conta" className="btn btn-quiet btn-small">
              Minha conta
            </Link>
            <form action={logoutAction}>
              <button className="btn btn-quiet btn-small" type="submit">
                Sair
              </button>
            </form>
          </span>
        </div>
        <main id="painel-conteudo" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}
