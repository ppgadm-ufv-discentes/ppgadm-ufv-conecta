import Link from "next/link";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { concursos, subscribers } from "@/db/schema";
import { PageHeader } from "@/components/ui";
import { getCategories } from "@/lib/calendar/items";
import { THEMATIC_AREAS } from "@/lib/catalog";
import { PreferencesForm } from "../forms";

export const metadata = { title: "Preferências do boletim", robots: { index: false } };

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function PreferencesPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const token = String(sp.token ?? "").slice(0, 100);
  const [s] = token ? await db.select().from(subscribers).where(eq(subscribers.token, token)) : [];
  // Concursos acompanhados (e o que veio no link "Acompanhar este concurso por e-mail")
  const seguir = Number(sp.seguir);
  const followIds = [...new Set([...(s?.interests.concursos?.followed ?? []), ...(Number.isInteger(seguir) && seguir > 0 ? [seguir] : [])])];
  const follow = followIds.length
    ? (await db.select({ id: concursos.id, title: concursos.title, institution: concursos.institution }).from(concursos).where(inArray(concursos.id, followIds))).map((c) => ({ id: c.id, title: `${c.institution}: ${c.title}` }))
    : [];
  const categories = await getCategories();
  return (
    <>
      <PageHeader title="Preferências do boletim" crumbs={[{ href: "/boletim", label: "Boletim" }, { label: "Preferências" }]} />
      <div className="container prose">
        {!s || s.unsubscribedAt ? (
          <p>
            Link inválido ou inscrição cancelada. <Link href="/boletim">Fazer nova inscrição</Link>.
          </p>
        ) : (
          <>
            <p>
              Inscrição de <strong>{s.email}</strong>
              {s.confirmedAt ? "" : " (ainda não confirmada)"}.
            </p>
            <PreferencesForm
              token={token}
              areas={THEMATIC_AREAS.map((a) => ({ slug: a.slug, name: a.name }))}
              categories={categories.map((c) => ({ slug: c.slug, name: c.name }))}
              value={s.interests}
              frequency={s.frequency}
              name={s.name ?? ""}
              follow={follow}
            />
          </>
        )}
      </div>
    </>
  );
}
