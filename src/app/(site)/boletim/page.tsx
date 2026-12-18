import { desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { concursos, newsletterEditions } from "@/db/schema";
import { PUBLIC_EDITION_STATUS } from "@/lib/newsletter/generate";
import { Notice, PageHeader } from "@/components/ui";
import { getCategories } from "@/lib/calendar/items";
import { THEMATIC_AREAS } from "@/lib/catalog";
import { formatDateIso } from "@/lib/dates";
import { emailConfigured } from "@/lib/newsletter/email";
import { SubscribeForm } from "./forms";

export const metadata = {
  title: "Boletim PPGADM em Agenda",
  description: "Receba semanalmente ou mensalmente as próximas atividades, defesas, prazos de chamadas, congressos e editais de interesse da comunidade do PPGADM/UFV.",
};

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function NewsletterPage({ searchParams }: { searchParams: SP }) {
  const enabled = emailConfigured();
  const seguir = Number((await searchParams).seguir);
  const follow =
    Number.isInteger(seguir) && seguir > 0
      ? (await db.select({ id: concursos.id, title: concursos.title, institution: concursos.institution }).from(concursos).where(eq(concursos.id, seguir))).map((c) => ({ id: c.id, title: `${c.institution}: ${c.title}` }))
      : [];
  const [categories, editions] = await Promise.all([
    getCategories(),
    db.select({ id: newsletterEditions.id, subject: newsletterEditions.subject, period: newsletterEditions.period, start: newsletterEditions.periodStart, end: newsletterEditions.periodEnd }).from(newsletterEditions).where(inArray(newsletterEditions.status, PUBLIC_EDITION_STATUS)).orderBy(desc(newsletterEditions.id)).limit(12),
  ]);
  return (
    <>
      <PageHeader
        title="Boletim PPGADM em Agenda"
        crumbs={[{ href: "/sobre", label: "Sobre" }, { label: "Boletim" }]}
        lead="Resumo das próximas atividades, defesas, prazos de submissão, congressos, editais e cursos, no seu e-mail, com a frequência e os temas que você escolher."
      />
      <div className="container layout-2col">
        <div>
          {!enabled && (
            <Notice kind="warn">
              <p>
                <strong>Inscrições temporariamente indisponíveis.</strong> O envio de e-mails depende da configuração de um serviço de e-mail pela equipe do portal. Enquanto isso, as edições do
                boletim podem ser lidas nesta página.
              </p>
            </Notice>
          )}
          <h2>Inscrição</h2>
          <p className="small">Você receberá uma mensagem para confirmar a inscrição. O boletim só é enviado depois dessa confirmação.</p>
          <SubscribeForm areas={THEMATIC_AREAS.map((a) => ({ slug: a.slug, name: a.name }))} categories={categories.map((c) => ({ slug: c.slug, name: c.name }))} enabled={enabled} follow={follow} />
        </div>
        <aside>
          <section className="section">
            <h2>Edições anteriores</h2>
            {editions.length ? (
              <ul className="item-list">
                {editions.map((e) => (
                  <li key={e.id}>
                    <a href={`/api/boletim/edicao/${e.id}`}>
                      {e.period === "semanal" ? "Semanal" : "Mensal"}: {formatDateIso(e.start)} a {formatDateIso(e.end)}
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="small muted">Nenhuma edição gerada ainda.</p>
            )}
          </section>
        </aside>
      </div>
    </>
  );
}
