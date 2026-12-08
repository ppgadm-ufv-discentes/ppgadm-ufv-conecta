import Link from "next/link";
import { notFound } from "next/navigation";
import { AddToCalendar } from "@/components/AddToCalendar";
import { Countdown } from "@/components/Countdown";
import { ShareButtons } from "@/components/ShareButtons";
import { DateText, DemoTag, Ext, Notice, PageHeader, V } from "@/components/ui";
import { MODALITIES } from "@/lib/catalog";
import { deadlineItem, type CalendarItem } from "@/lib/calendar/items";
import { CONGRESS_DATE_FIELDS, CONGRESS_STATUS } from "@/lib/congress-labels";
import { addDaysIso, daysUntil, describeDaysLeft, formatDateTime, startOfDayUtc, todayIso } from "@/lib/dates";
import { getCongress } from "@/lib/queries";
import { siteUrl } from "@/lib/site";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }) {
  const c = await getCongress((await params).slug);
  return c ? { title: [c.acronym, c.edition].filter(Boolean).join(" ") || c.name, description: c.name } : { title: "Evento não encontrado" };
}

export default async function CongressPage({ params }: { params: Params }) {
  const c = await getCongress((await params).slug);
  if (!c) notFound();
  const st = CONGRESS_STATUS[c.status] ?? CONGRESS_STATUS.aguardando_divulgacao;
  const confirmed = c.status === "confirmado";
  const name = [c.acronym || c.name, c.edition].filter(Boolean).join(" ");
  const today = todayIso();
  const url = `/congressos/${c.slug}`;
  const nextDeadline = confirmed ? [c.submissionDeadline, c.registrationDeadline].filter((d): d is string => !!d && d >= today).sort()[0] : undefined;

  const calItems: { label: string; item: CalendarItem }[] = [];
  if (confirmed) {
    const common = { category: "congressos", url, externalUrl: c.officialUrl, organizer: c.organizer, isDemo: c.isDemo };
    if (c.submissionDeadline) calItems.push({ label: "Prazo de submissão", item: deadlineItem({ ...common, uid: `congresso-sub-${c.id}`, title: `Submissões: ${name}`, date: c.submissionDeadline }) });
    if (c.registrationDeadline) calItems.push({ label: "Prazo de inscrição", item: deadlineItem({ ...common, uid: `congresso-insc-${c.id}`, title: `Inscrições: ${name}`, date: c.registrationDeadline }) });
    if (c.startDate)
      calItems.push({
        label: "Período do evento",
        item: {
          ...deadlineItem({ ...common, uid: `congresso-${c.id}`, title: name, date: c.startDate }),
          isDeadline: false,
          end: startOfDayUtc(addDaysIso(c.endDate ?? c.startDate, 1)).toISOString(),
          location: [c.city, c.country].filter(Boolean).join(", ") || null,
        },
      });
  }

  return (
    <>
      <PageHeader title={name} crumbs={[{ href: "/congressos", label: "Congressos e eventos" }, { label: c.acronym ?? c.name }]} lead={c.acronym ? c.name : undefined}>
        <p className="item-meta">
          <span className={`tag ${st.cls}`}>{st.label}</span>
          {c.isDemo && <DemoTag />}
        </p>
      </PageHeader>
      <div className="container layout-2col">
        <div>
          {!confirmed && (
            <Notice kind={c.status === "pendente_revisao" ? "warn" : "info"}>
              <p>
                {st.help} Consulte o <Ext href={c.officialUrl}>site oficial</Ext> para informações atualizadas.
              </p>
            </Notice>
          )}
          <section className="section">
            <h2>Informações do evento</h2>
            <dl className="dl-grid">
              <dt>Nome</dt>
              <dd>{c.name}</dd>
              <dt>Edição</dt>
              <dd>
                <V value={c.edition} />
              </dd>
              <dt>Instituição organizadora</dt>
              <dd>
                <V value={c.organizer} />
              </dd>
              <dt>Local</dt>
              <dd>
                <V value={[c.city, c.country].filter(Boolean).join(", ")} />
              </dd>
              <dt>Modalidade</dt>
              <dd>
                <V value={c.modality ? MODALITIES[c.modality] ?? c.modality : null} />
              </dd>
              <dt>Abrangência</dt>
              <dd>
                <V value={c.scope === "internacional" ? "Internacional" : c.scope === "nacional" ? "Nacional" : null} />
              </dd>
              <dt>Áreas temáticas</dt>
              <dd>
                <V value={c.themes.join("; ")} />
              </dd>
              {CONGRESS_DATE_FIELDS.map(([field, label]) => (
                <div key={field} style={{ display: "contents" }}>
                  <dt>{label}</dt>
                  <dd>{confirmed ? <DateText iso={c[field]} /> : <span className="muted">Não confirmado</span>}</dd>
                </div>
              ))}
              <dt>Valores de inscrição</dt>
              <dd>
                <V value={c.fees} />
              </dd>
              <dt>Possibilidades de publicação</dt>
              <dd>
                <V value={c.publicationOptions} />
              </dd>
              <dt>Site oficial</dt>
              <dd>
                <Ext href={c.officialUrl} />
              </dd>
              <dt>Última verificação</dt>
              <dd>{c.lastVerifiedAt ? formatDateTime(c.lastVerifiedAt) : <span className="muted">Ainda não verificado</span>}</dd>
              {c.verificationNotes && (
                <>
                  <dt>Observações da equipe</dt>
                  <dd>{c.verificationNotes}</dd>
                </>
              )}
            </dl>
          </section>
          {confirmed && calItems.length > 0 && (
            <section className="section no-print">
              <h2>Adicionar à agenda</h2>
              {calItems.map((x) => (
                <div key={x.item.uid} style={{ marginBottom: "0.8rem" }}>
                  <p style={{ margin: "0 0 0.3rem" }}>
                    <strong>{x.label}</strong>
                  </p>
                  <AddToCalendar item={x.item} />
                </div>
              ))}
            </section>
          )}
        </div>
        <aside>
          {nextDeadline && (
            <section className="section">
              <h2>Próximo prazo</h2>
              <p>
                <DateText iso={nextDeadline} /> — {describeDaysLeft(daysUntil(nextDeadline))}
              </p>
              <Countdown target={`${nextDeadline}T23:59:59-03:00`} />
            </section>
          )}
          <section className="section">
            <h2>Compartilhar</h2>
            <ShareButtons url={`${siteUrl()}${url}`} title={name} />
          </section>
          <section className="section">
            <p className="small">
              Encontrou uma informação desatualizada? <Link href={`/sugerir?tipo=congresso&url=${encodeURIComponent(c.officialUrl ?? "")}`}>Avise a equipe</Link>.
            </p>
          </section>
        </aside>
      </div>
    </>
  );
}
