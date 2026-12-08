import Link from "next/link";
import { DemoTag, Empty, PageHeader } from "@/components/ui";
import { formatDateTime } from "@/lib/dates";
import { listNews } from "@/lib/queries";

export const metadata = { title: "Notícias e comunicados", description: "Notícias e comunicados da representação discente e da comunidade do PPGADM/UFV." };

export default async function NewsPage() {
  const rows = await listNews(200);
  return (
    <>
      <PageHeader title="Notícias e comunicados" crumbs={[{ href: "/sobre", label: "Sobre" }, { label: "Notícias e comunicados" }]} />
      <div className="container prose">
        {rows.length === 0 ? (
          <Empty>Nenhuma notícia publicada.</Empty>
        ) : (
          <ul className="item-list">
            {rows.map((n) => (
              <li key={n.id}>
                <p className="item-title">
                  <Link href={`/noticias/${n.slug}`}>{n.title}</Link> {n.isDemo && <DemoTag />}
                </p>
                <p className="item-meta">
                  <span>{n.kind === "comunicado" ? "Comunicado" : "Notícia"}</span>
                  {n.publishedAt && <time dateTime={n.publishedAt.toISOString()}>{formatDateTime(n.publishedAt, { time: false })}</time>}
                </p>
                {n.summary && <p style={{ margin: "0.3rem 0 0" }}>{n.summary}</p>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
