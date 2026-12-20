import Link from "next/link";
import { DeadlineTabs } from "@/components/DeadlineTabs";
import { CategoryTag, DateBlock, DateText, DaysLeft, DemoTag, Empty, LevelTag, SectionHead } from "@/components/ui";
import { CALL_TYPES, DEFENSE_KINDS, INTERNATIONAL_KINDS, MODALITIES, OPPORTUNITY_KINDS, TRAINING_TYPES } from "@/lib/catalog";
import { formatDateIso, formatDateTime, formatTime, relativeTimePt } from "@/lib/dates";
import { Badges, editalLabel } from "@/components/concursos/OpportunityViews";
import { homeHighlights } from "@/lib/concursos/opportunities";
import { loadOpportunities } from "@/lib/concursos/queries";
import { getCategories } from "@/lib/calendar/items";
import { getSchedule } from "@/lib/monitor/schedule";
import {
  activeSourceCount,
  lastMonitorRun,
  latestNews,
  listCongresses,
  listOpportunities,
  radarCounts,
  searchCalls,
  upcomingDeadlines,
  upcomingDefenses,
  upcomingEvents,
} from "@/lib/queries";
import { SITE_DESCRIPTION } from "@/lib/site";

export const metadata = { title: { absolute: "PPGADM UFV Conecta" }, description: SITE_DESCRIPTION };

export default async function HomePage() {
  const [deadlines, calls, events, training, defenses, congresses, opportunities, newsItems, run, sourcesN, counts, categories, schedule, careerOps] = await Promise.all([
    upcomingDeadlines(30),
    searchCalls({ ordem: "classificacao" }),
    upcomingEvents({ limit: 6 }),
    upcomingEvents({ limit: 4, training: true }),
    upcomingDefenses(5),
    listCongresses(),
    listOpportunities(),
    latestNews(4),
    lastMonitorRun(),
    activeSourceCount(),
    radarCounts(),
    getCategories(),
    getSchedule(),
    loadOpportunities(),
  ]);
  const careers = homeHighlights(careerOps, 5);
  const hoursText = schedule.hours.map((h) => `${h}h`).join(", ").replace(/, ([^,]*)$/, " e $1");
  const timesPerDay = schedule.hours.length === 1 ? "uma vez ao dia" : schedule.hours.length === 2 ? "duas vezes ao dia" : schedule.hours.length === 3 ? "três vezes ao dia" : `${schedule.hours.length} vezes ao dia`;
  const cat = new Map(categories.map((c) => [c.slug, c]));
  // Radar: prioriza MB e B, mantendo as demais disponíveis na página do radar
  const topCalls = [...calls.filter((c) => ["MB", "B"].includes(c.classification?.level ?? "")), ...calls.filter((c) => !["MB", "B"].includes(c.classification?.level ?? ""))].slice(0, 6);
  const upcomingCongresses = congresses.filter((c) => c.status === "confirmado").slice(0, 5);
  const awaiting = congresses.filter((c) => c.status !== "confirmado" && c.status !== "encerrado").length;

  return (
    <>
      <section className="home-intro" aria-labelledby="home-titulo">
        <div className="container">
          <div>
            <h1 id="home-titulo">Agenda acadêmica e oportunidades científicas do PPGADM/UFV</h1>
            <p>
              Calendário do programa, defesas, chamadas de periódicos, congressos, editais e formação discente reunidos em um só lugar. {schedule.enabled ? `As chamadas e os congressos são verificados automaticamente em sites oficiais ${timesPerDay}.` : "As chamadas e os congressos são verificados automaticamente em sites oficiais."}
            </p>
          </div>
          <div className="btn-row">
            <Link className="btn" href="/sugerir">
              Sugerir atividade ou oportunidade
            </Link>
            <Link className="btn btn-secondary" href="/calendario">
              Calendário integrado
            </Link>
          </div>
        </div>
      </section>

      <div className="container">
        <ul className="quick-links section" aria-label="Acesso rápido">
          <li>
            <Link href="/oportunidades">
              <strong>Radar científico</strong>
              <span>{counts.confirmed} chamada(s) confirmada(s){counts.continuous ? `, ${counts.continuous} em fluxo contínuo` : ""}</span>
            </Link>
          </li>
          <li>
            <Link href="/defesas">
              <strong>Defesas e qualificações</strong>
              <span>{defenses.length ? `${defenses.length} banca(s) agendada(s)` : "Nenhuma banca agendada"}</span>
            </Link>
          </li>
          <li>
            <Link href="/congressos">
              <strong>Congressos e eventos</strong>
              <span>
                {upcomingCongresses.length} com datas confirmadas{awaiting ? `, ${awaiting} aguardando divulgação` : ""}
              </span>
            </Link>
          </li>
          <li>
            <Link href="/editais">
              <strong>Editais e bolsas</strong>
              <span>{opportunities.length} oportunidade(s) publicada(s)</span>
            </Link>
          </li>
        </ul>

        <div className="layout-2col">
          <div>
            <section className="section" aria-labelledby="prazos">
              <SectionHead title="Prazos próximos" id="prazos" more={{ href: "/calendario?vista=lista", label: "Ver no calendário" }} />
              <DeadlineTabs items={deadlines} />
            </section>

            <section className="section" aria-labelledby="chamadas">
              <SectionHead title="Chamadas de artigos abertas" id="chamadas" more={{ href: "/oportunidades/chamadas", label: "Todas as chamadas" }} />
              {topCalls.length === 0 ? (
                <Empty>
                  Nenhuma chamada confirmada no momento.{" "}
                  {counts.review ? (
                    <>
                      Há {counts.review} chamada(s) encontrada(s) pelo monitoramento aguardando verificação da equipe.
                    </>
                  ) : null}
                </Empty>
              ) : (
                <ul className="item-list">
                  {topCalls.map(({ call, journal, classification }) => (
                    <li key={call.id}>
                      <p className="item-title">
                        <Link href={`/oportunidades/chamadas/${call.slug}`}>{call.titleOriginal}</Link> {call.isDemo && <DemoTag />}
                      </p>
                      <p className="item-meta">
                        <span>{journal ? journal.acronym || journal.title : "Periódico não identificado"}</span>
                        <span>
                          Área 27 (estimada): <LevelTag level={classification?.level} />
                        </span>
                        <span>{CALL_TYPES[call.callType] ?? call.callType}</span>
                        <span>{call.deadline ? <>prazo {formatDateIso(call.deadline)} — <DaysLeft iso={call.deadline} /></> : "Prazo não informado"}</span>
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="section" aria-labelledby="concursos">
              <SectionHead title="Concursos em destaque" id="concursos" more={{ href: "/concursos", label: "Todos os concursos" }} />
              {careers.length === 0 ? (
                <Empty>Nenhum concurso com inscrições abertas ou previstas no momento.</Empty>
              ) : (
                <ul className="item-list">
                  {careers.map(({ o, others }) => (
                    <li key={o.key}>
                      <p className="item-title">
                        <Link href={`/concursos/${o.c.slug}`}>{o.p.title}</Link>
                        {others > 0 && <span className="small muted"> e mais {others} {others === 1 ? "cargo" : "cargos"}</span>} <Badges o={o} />
                      </p>
                      <p className="item-meta">
                        <span>{o.c.institution}</span>
                        {editalLabel(o.c) && <span>{editalLabel(o.c)}</span>}
                        {o.location && <span>{o.location}</span>}
                        <span>{o.phase === "em_breve" ? `inscrições a partir de ${formatDateIso(o.c.registrationStart!)}` : o.c.registrationEnd ? `inscrições até ${formatDateIso(o.c.registrationEnd)}` : "Prazo não informado"}</span>
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="section" aria-labelledby="atividades">
              <SectionHead title="Próximas atividades do programa" id="atividades" more={{ href: "/calendario", label: "Calendário completo" }} />
              {events.length === 0 ? (
                <Empty>Nenhuma atividade publicada para os próximos dias.</Empty>
              ) : (
                <ul className="item-list">
                  {events.map((e) => {
                    const c = cat.get(e.categorySlug);
                    return (
                      <li key={e.id} className="agenda-item">
                        <DateBlock date={e.startsAt} />
                        <div>
                          <p className="item-title">
                            <Link href={`/calendario/evento/${e.slug}`}>{e.title}</Link> {e.isDemo && <DemoTag />}
                          </p>
                          <p className="item-meta">
                            <span>{e.allDay ? "Dia inteiro" : formatTime(e.startsAt)}</span>
                            {e.modality && <span>{MODALITIES[e.modality] ?? e.modality}</span>}
                            {e.location && <span>{e.location}</span>}
                            {c && <CategoryTag name={c.name} color={c.color} />}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <div className="grid-2">
              <section className="section" aria-labelledby="congressos">
                <SectionHead title="Congressos" id="congressos" more={{ href: "/congressos", label: "Todos" }} />
                {upcomingCongresses.length === 0 ? (
                  <Empty>
                    Nenhum congresso com datas confirmadas. {awaiting} evento(s) monitorado(s) aguardam a divulgação das próximas edições.
                  </Empty>
                ) : (
                  <ul className="item-list">
                    {upcomingCongresses.map((c) => (
                      <li key={c.id}>
                        <p className="item-title">
                          <Link href={`/congressos/${c.slug}`}>{[c.acronym || c.name, c.edition].filter(Boolean).join(" ")}</Link> {c.isDemo && <DemoTag />}
                        </p>
                        <p className="item-meta">
                          <span>{c.scope === "internacional" ? "Internacional" : "Nacional"}</span>
                          {c.submissionDeadline && <span>submissões até {formatDateIso(c.submissionDeadline)}</span>}
                          {c.startDate && <span>realização {formatDateIso(c.startDate)}</span>}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              <section className="section" aria-labelledby="editais">
                <SectionHead title="Editais e oportunidades" id="editais" more={{ href: "/editais", label: "Todos" }} />
                {opportunities.length === 0 ? (
                  <Empty>Nenhum edital publicado no momento. Novos editais localizados pelo monitoramento são publicados após conferência.</Empty>
                ) : (
                  <ul className="item-list">
                    {opportunities.slice(0, 5).map((o) => (
                      <li key={o.id}>
                        <p className="item-title">
                          <Link href={o.international || INTERNATIONAL_KINDS.has(o.kind) ? `/internacionalizacao#oportunidade-${o.id}` : `/editais#edital-${o.id}`}>{o.title}</Link> {o.isDemo && <DemoTag />}
                        </p>
                        <p className="item-meta">
                          <span>{OPPORTUNITY_KINDS[o.kind] ?? o.kind}</span>
                          {o.funder && <span>{o.funder}</span>}
                          <span>prazo <DateText iso={o.deadline} /></span>
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>

            <section className="section" aria-labelledby="cursos">
              <SectionHead title="Cursos e capacitações" id="cursos" more={{ href: "/formacao", label: "Formação discente" }} />
              {training.length === 0 ? (
                <Empty>Nenhum curso ou oficina com inscrições previstas.</Empty>
              ) : (
                <ul className="item-list">
                  {training.map((e) => (
                    <li key={e.id} className="agenda-item">
                      <DateBlock date={e.startsAt} />
                      <div>
                        <p className="item-title">
                          <Link href={`/calendario/evento/${e.slug}`}>{e.title}</Link> {e.isDemo && <DemoTag />}
                        </p>
                        <p className="item-meta">
                          {e.trainingType && <span>{TRAINING_TYPES[e.trainingType] ?? e.trainingType}</span>}
                          <span>{formatDateTime(e.startsAt, { weekday: true })}</span>
                          {e.registrationUrl && <span>inscrições abertas</span>}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <aside aria-label="Destaques">
            <section className="section" aria-labelledby="bancas">
              <SectionHead title="Próximas defesas e qualificações" id="bancas" />
              {defenses.length === 0 ? (
                <Empty>Nenhuma banca agendada.</Empty>
              ) : (
                <ul className="item-list">
                  {defenses.map((d) => (
                    <li key={d.id}>
                      <p className="item-title">
                        <Link href={`/defesas/${d.slug}`}>{d.studentName}</Link> {d.isDemo && <DemoTag />}
                      </p>
                      <p className="item-meta">
                        <span>{DEFENSE_KINDS[d.kind]?.label ?? d.kind}</span>
                        <span>{formatDateTime(d.startsAt)}</span>
                      </p>
                    </li>
                  ))}
                </ul>
              )}
              <p className="small" style={{ marginTop: "0.6rem" }}>
                <Link href="/defesas">Todas as bancas</Link>
              </p>
            </section>

            <section className="section" aria-labelledby="calendario-acesso">
              <SectionHead title="Calendário integrado" id="calendario-acesso" />
              <p className="small">Visualização mensal, semanal, anual e em lista, com filtros por categoria, exportação ICS e PDF mensal.</p>
              <ul className="small" style={{ paddingLeft: "1.1rem" }}>
                <li>
                  <Link href="/calendario">Abrir o calendário</Link>
                </li>
                <li>
                  <a href="/api/calendario/ics">Assinar o calendário (ICS)</a>
                </li>
                <li>
                  <a href="/api/calendario/pdf">Calendário do mês em PDF</a>
                </li>
              </ul>
            </section>

            <section className="section" aria-labelledby="noticias">
              <SectionHead title="Notícias e comunicados" id="noticias" more={{ href: "/noticias", label: "Todas" }} />
              {newsItems.length === 0 ? (
                <Empty>Nenhuma notícia publicada.</Empty>
              ) : (
                <ul className="item-list">
                  {newsItems.map((n) => (
                    <li key={n.id}>
                      <p className="item-title">
                        <Link href={`/noticias/${n.slug}`}>{n.title}</Link> {n.isDemo && <DemoTag />}
                      </p>
                      <p className="item-meta">
                        <span>{n.kind === "comunicado" ? "Comunicado" : "Notícia"}</span>
                        {n.publishedAt && <span>{formatDateTime(n.publishedAt, { time: false })}</span>}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="section" aria-labelledby="boletim">
              <SectionHead title="PPGADM em Agenda" id="boletim" />
              <p className="small">Boletim semanal ou mensal com novas chamadas, prazos, bancas, cursos e editais, filtrado pelos seus interesses.</p>
              <Link className="btn btn-secondary btn-small" href="/boletim">
                Assinar o boletim
              </Link>
            </section>

            <section className="section" aria-labelledby="monitor">
              <SectionHead title="Monitoramento automático" id="monitor" />
              <p className="small">
                {run ? (
                  <>
                    Última verificação {relativeTimePt(run.finishedAt ?? run.startedAt)} ({formatDateTime(run.finishedAt ?? run.startedAt)}): {run.sourcesChecked} fontes consultadas.
                  </>
                ) : (
                  <>O monitoramento ainda não foi executado neste ambiente.</>
                )}{" "}
                {sourcesN} fontes ativas; {schedule.enabled ? `execuções programadas às ${hoursText} (Brasília).` : "agendamento automático pausado pela equipe."}
              </p>
              <p className="small">
                <Link href="/sobre#monitoramento">Como funciona e quais fontes são consultadas</Link>
              </p>
            </section>
          </aside>
        </div>
      </div>
    </>
  );
}
