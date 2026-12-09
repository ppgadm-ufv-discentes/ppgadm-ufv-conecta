import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AddToCalendar } from "@/components/AddToCalendar";
import { Countdown } from "@/components/Countdown";
import { ShareButtons } from "@/components/ShareButtons";
import { CategoryTag, DemoTag, Ext, Notice, PageHeader, V } from "@/components/ui";
import { db } from "@/db";
import { commissions, events, labs } from "@/db/schema";
import { MODALITIES, TRAINING_TYPES } from "@/lib/catalog";
import { eventItem, getCategories } from "@/lib/calendar/items";
import { formatDateTime, formatLongDate, formatTime, toIsoDate } from "@/lib/dates";
import { siteUrl } from "@/lib/site";

type Params = Promise<{ slug: string }>;

async function load(slug: string) {
  const [e] = await db.select().from(events).where(eq(events.slug, slug));
  return e && e.status !== "rascunho" ? e : null;
}

export async function generateMetadata({ params }: { params: Params }) {
  const e = await load((await params).slug);
  return e ? { title: e.title, description: e.description?.slice(0, 160) ?? undefined } : { title: "Atividade não encontrada" };
}

export default async function EventPage({ params }: { params: Params }) {
  const e = await load((await params).slug);
  if (!e) notFound();
  const cats = await getCategories();
  const cat = cats.find((c) => c.slug === e.categorySlug);
  const [commission] = e.commissionId ? await db.select().from(commissions).where(eq(commissions.id, e.commissionId)) : [];
  const [lab] = e.labId ? await db.select().from(labs).where(eq(labs.id, e.labId)) : [];
  const item = eventItem(e);
  const url = `${siteUrl()}/calendario/evento/${e.slug}`;
  const future = e.startsAt.getTime() > Date.now();
  // Dia inteiro: o término é exclusivo (meia-noite do dia seguinte), como no calendário e no arquivo ICS
  const lastDayCandidate = e.allDay && e.endsAt ? new Date(e.endsAt.getTime() - 1) : null;
  const lastDay = lastDayCandidate && toIsoDate(lastDayCandidate) > toIsoDate(e.startsAt) ? lastDayCandidate : null;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Event",
    name: e.title,
    startDate: e.startsAt.toISOString(),
    endDate: e.endsAt?.toISOString(),
    eventAttendanceMode:
      e.modality === "online" ? "https://schema.org/OnlineEventAttendanceMode" : e.modality === "hibrida" ? "https://schema.org/MixedEventAttendanceMode" : "https://schema.org/OfflineEventAttendanceMode",
    eventStatus: e.status === "cancelado" ? "https://schema.org/EventCancelled" : "https://schema.org/EventScheduled",
    location: e.location ? { "@type": "Place", name: e.location } : undefined,
    description: e.description ?? undefined,
    organizer: e.organizer ? { "@type": "Organization", name: e.organizer } : undefined,
    url,
  };

  return (
    <>
      <PageHeader title={e.title} crumbs={[{ href: "/calendario", label: "Calendário" }, { label: e.title }]}>
        <p className="item-meta" style={{ marginTop: "0.4rem" }}>
          {cat && <CategoryTag name={cat.name} color={cat.color} />}
          {e.trainingType && <span>{TRAINING_TYPES[e.trainingType] ?? e.trainingType}</span>}
          {e.isDemo && <DemoTag />}
        </p>
      </PageHeader>
      <div className="container layout-2col">
        <article>
          {e.status === "cancelado" && <Notice kind="error">Esta atividade foi cancelada.</Notice>}
          {e.isDemo && <Notice kind="warn">Registro demonstrativo (fictício), usado apenas para apresentar o funcionamento do portal.</Notice>}
          <dl className="dl-grid">
            <dt>Data</dt>
            <dd>
              {formatLongDate(e.startsAt)}
              {!e.allDay && (
                <>
                  , {formatTime(e.startsAt)}
                  {e.endsAt && <> às {formatTime(e.endsAt)}</>}
                </>
              )}
              {lastDay && <> até {formatDateTime(lastDay, { time: false })}</>}
            </dd>
            <dt>Modalidade</dt>
            <dd>
              <V value={e.modality ? MODALITIES[e.modality] ?? e.modality : null} />
            </dd>
            <dt>Local</dt>
            <dd>
              <V value={e.location} />
              {e.onlineUrl && (
                <>
                  {e.location ? " — " : ""}
                  <Ext href={e.onlineUrl}>link da sala virtual</Ext>
                </>
              )}
            </dd>
            <dt>Responsável</dt>
            <dd>
              <V value={e.responsible} />
            </dd>
            <dt>Instituição organizadora</dt>
            <dd>
              <V value={e.organizer} />
            </dd>
            {commission && (
              <>
                <dt>Comissão</dt>
                <dd>
                  <Link href={`/representacao/${commission.slug}`}>{commission.name}</Link>
                </dd>
              </>
            )}
            {lab && (
              <>
                <dt>Laboratório</dt>
                <dd>
                  <Link href={`/laboratorios#${lab.slug}`}>{lab.acronym ?? lab.name}</Link>
                </dd>
              </>
            )}
            <dt>Inscrição</dt>
            <dd>{e.registrationUrl ? <Ext href={e.registrationUrl}>Fazer inscrição</Ext> : <span className="muted">Não exige inscrição ou link não informado</span>}</dd>
            {e.workloadHours != null && (
              <>
                <dt>Carga horária</dt>
                <dd>{e.workloadHours} h</dd>
              </>
            )}
            {e.certification && (
              <>
                <dt>Certificação</dt>
                <dd>{e.certification}</dd>
              </>
            )}
          </dl>
          {e.description && (
            <section className="section prose">
              <h2>Descrição</h2>
              {e.description.split(/\n{2,}/).map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </section>
          )}
          {e.program && (
            <section className="section prose">
              <h2>Programação</h2>
              <ul>
                {e.program.split("\n").filter(Boolean).map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
              </ul>
            </section>
          )}
          {(e.materials.length > 0 || e.links.length > 0) && (
            <section className="section">
              <h2>Links e materiais</h2>
              <ul>
                {[...e.links, ...e.materials].map((l, i) => (
                  <li key={i}>
                    <Ext href={l.url}>{l.label || l.url}</Ext>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </article>
        <aside>
          {future && e.status !== "cancelado" && <Countdown target={e.startsAt.toISOString()} label="Começa em" />}
          <h2 className="h3" style={{ fontSize: "1rem" }}>
            Salvar na agenda
          </h2>
          <AddToCalendar item={item} />
          <h2 style={{ fontSize: "1rem", marginTop: "1.4rem" }}>Compartilhar</h2>
          <ShareButtons url={url} title={e.title} />
        </aside>
      </div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
    </>
  );
}
