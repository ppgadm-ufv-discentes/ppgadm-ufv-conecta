import Link from "next/link";
import { DemoTag, Empty, PageHeader } from "@/components/ui";
import { formatDateIso } from "@/lib/dates";
import { siteSearch } from "@/lib/queries";

export const metadata = { title: "Busca", robots: { index: false } };

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function SearchPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 100) : "";
  const hits = q ? await siteSearch(q) : [];
  const groups = [...new Set(hits.map((h) => h.kind))];
  return (
    <>
      <PageHeader title="Busca no portal" />
      <div className="container prose-wide">
        <form method="get" action="/busca" role="search" className="result-bar">
          <label htmlFor="bq" className="visually-hidden">
            Termo de busca
          </label>
          <input id="bq" name="q" type="search" defaultValue={q} placeholder="Evento, defesa, periódico, edital…" style={{ flex: 1, minWidth: 200 }} />
          <button className="btn btn-small" type="submit">
            Buscar
          </button>
        </form>
        {q.length > 0 && q.length < 2 && <p>Digite pelo menos 2 caracteres.</p>}
        {q.length >= 2 && (
          <p role="status">
            {hits.length} resultado(s) para <strong>“{q}”</strong>
            {hits.length >= 200 ? " (exibindo os 200 primeiros)" : ""}
          </p>
        )}
        {q.length >= 2 && hits.length === 0 && (
          <Empty>
            Nada encontrado. Tente outro termo ou consulte o <Link href="/calendario">calendário</Link> e o <Link href="/oportunidades/chamadas">radar de chamadas</Link>.
          </Empty>
        )}
        {groups.map((g) => (
          <section className="section" key={g}>
            <h2 style={{ fontSize: "1.1rem" }}>{g}</h2>
            <ul className="item-list">
              {hits
                .filter((h) => h.kind === g)
                .map((h, i) => (
                  <li key={i}>
                    <p className="item-title">
                      <Link href={h.url}>{h.title}</Link> {h.isDemo && <DemoTag />}
                    </p>
                    {h.meta && <p className="item-meta">{/^\d{4}-\d{2}-\d{2}$/.test(h.meta) ? formatDateIso(h.meta) : h.meta}</p>}
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
