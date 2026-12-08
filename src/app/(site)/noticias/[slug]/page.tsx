import Link from "next/link";
import { notFound } from "next/navigation";
import { RichText } from "@/components/RichText";
import { ShareButtons } from "@/components/ShareButtons";
import { DemoTag, PageHeader } from "@/components/ui";
import { formatDateTime } from "@/lib/dates";
import { getNews } from "@/lib/queries";
import { siteUrl } from "@/lib/site";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }) {
  const n = await getNews((await params).slug);
  return n ? { title: n.title, description: n.summary ?? undefined } : { title: "Notícia não encontrada" };
}

export default async function NewsItemPage({ params }: { params: Params }) {
  const n = await getNews((await params).slug);
  if (!n) notFound();
  return (
    <>
      <PageHeader title={n.title} crumbs={[{ href: "/noticias", label: "Notícias e comunicados" }, { label: n.title }]}>
        <p className="item-meta">
          <span>{n.kind === "comunicado" ? "Comunicado" : "Notícia"}</span>
          {n.publishedAt && <time dateTime={n.publishedAt.toISOString()}>Publicado em {formatDateTime(n.publishedAt)}</time>}
          {n.isDemo && <DemoTag />}
        </p>
      </PageHeader>
      <div className="container prose">
        {n.summary && <p className="lead">{n.summary}</p>}
        <RichText text={n.body} />
        <div className="section" style={{ marginTop: "2rem" }}>
          <ShareButtons url={`${siteUrl()}/noticias/${n.slug}`} title={n.title} />
        </div>
        <p>
          <Link href="/noticias">Todas as notícias</Link>
        </p>
      </div>
    </>
  );
}
