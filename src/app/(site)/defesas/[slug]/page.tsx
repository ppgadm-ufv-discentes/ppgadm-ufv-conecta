import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { AddToCalendar } from "@/components/AddToCalendar";
import { Countdown } from "@/components/Countdown";
import { ShareButtons } from "@/components/ShareButtons";
import { DemoTag, Ext, Notice, PageHeader, V } from "@/components/ui";
import { db } from "@/db";
import { defenses, researchLines } from "@/db/schema";
import { DEFENSE_KINDS, MODALITIES } from "@/lib/catalog";
import { defenseItem } from "@/lib/calendar/items";
import { formatLongDate, formatTime } from "@/lib/dates";
import { siteUrl } from "@/lib/site";

type Params = Promise<{ slug: string }>;

async function load(slug: string) {
  const [d] = await db.select().from(defenses).where(eq(defenses.slug, slug));
  return d && ["aprovada", "realizada", "cancelada"].includes(d.status) ? d : null;
}

export async function generateMetadata({ params }: { params: Params }) {
  const d = await load((await params).slug);
  return d ? { title: `${DEFENSE_KINDS[d.kind]?.label ?? "Banca"}: ${d.studentName}`, description: d.title } : { title: "Banca não encontrada" };
}

export default async function DefensePage({ params }: { params: Params }) {
  const d = await load((await params).slug);
  if (!d) notFound();
  const [line] = d.researchLine ? await db.select().from(researchLines).where(eq(researchLines.slug, d.researchLine)) : [];
  const kind = DEFENSE_KINDS[d.kind]?.label ?? d.kind;
  const url = `${siteUrl()}/defesas/${d.slug}`;
  return (
    <>
      <PageHeader title={d.title} crumbs={[{ href: "/defesas", label: "Defesas e qualificações" }, { label: d.studentName }]}>
        <p className="item-meta" style={{ marginTop: "0.4rem" }}>
          <span>{kind}</span>
          {d.isDemo && <DemoTag />}
        </p>
      </PageHeader>
      <div className="container layout-2col">
        <article>
          {d.status === "cancelada" && <Notice kind="error">Esta banca foi cancelada.</Notice>}
          {d.isDemo && <Notice kind="warn">Registro demonstrativo (fictício), usado apenas para apresentar o funcionamento do portal.</Notice>}
          <dl className="dl-grid">
            <dt>Discente</dt>
            <dd>{d.studentName}</dd>
            <dt>Tipo de banca</dt>
            <dd>{kind}</dd>
            <dt>Linha de pesquisa</dt>
            <dd>
              <V value={line?.name ?? d.researchLine} />
            </dd>
            <dt>Orientação</dt>
            <dd>
              <V value={d.advisor} />
            </dd>
            {d.coAdvisor && (
              <>
                <dt>Coorientação</dt>
                <dd>{d.coAdvisor}</dd>
              </>
            )}
            <dt>Composição da banca</dt>
            <dd>
              {d.committee.length ? (
                <ul style={{ margin: 0, paddingLeft: "1.1rem" }}>
                  {d.committee.map((m, i) => (
                    <li key={i}>
                      {m.name}
                      {m.institution ? ` (${m.institution})` : ""}
                      {m.role ? ` — ${m.role}` : ""}
                    </li>
                  ))}
                </ul>
              ) : (
                <span className="muted">Não informado</span>
              )}
            </dd>
            <dt>Data e horário</dt>
            <dd>
              {formatLongDate(d.startsAt)}, {formatTime(d.startsAt)} (Brasília)
            </dd>
            <dt>Modalidade</dt>
            <dd>
              <V value={d.modality ? MODALITIES[d.modality] ?? d.modality : null} />
            </dd>
            <dt>Local</dt>
            <dd>
              <V value={d.location} />
            </dd>
            <dt>Transmissão</dt>
            <dd>{d.streamUrl ? <Ext href={d.streamUrl}>Assistir à transmissão</Ext> : <span className="muted">Não informado</span>}</dd>
            {d.invitationUrl && (
              <>
                <dt>Convite</dt>
                <dd>
                  <Ext href={d.invitationUrl}>Convite / material de divulgação</Ext>
                </dd>
              </>
            )}
          </dl>
          <section className="section prose">
            <h2>Resumo</h2>
            {d.abstract ? d.abstract.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>) : <p className="muted">Resumo não informado.</p>}
          </section>
        </article>
        <aside>
          {d.startsAt.getTime() > Date.now() && d.status === "aprovada" && <Countdown target={d.startsAt.toISOString()} label="Começa em" />}
          <h2 style={{ fontSize: "1rem" }}>Salvar na agenda</h2>
          <AddToCalendar item={defenseItem(d)} />
          <h2 style={{ fontSize: "1rem", marginTop: "1.4rem" }}>Compartilhar</h2>
          <ShareButtons url={url} title={`${kind}: ${d.studentName}`} />
        </aside>
      </div>
    </>
  );
}
