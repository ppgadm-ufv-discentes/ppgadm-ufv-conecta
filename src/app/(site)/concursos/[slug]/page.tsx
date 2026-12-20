import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { AddToCalendar } from "@/components/AddToCalendar";
import { ShareButtons } from "@/components/ShareButtons";
import { Checklist, CompareButton, FavButton, TitleSimulator, TrackPanel } from "@/components/concursos/LocalTools";
import { MyCompat } from "@/components/concursos/Profile";
import { Badges } from "@/components/concursos/OpportunityViews";
import { brl, CompatNote, CompatTag, Disclaimer, natureLabel, salaryRange } from "@/components/concursos/shared";
import { DateText, DaysLeft, Ext, Notice, PageHeader, V } from "@/components/ui";
import type { ConcursoEvidence } from "@/db/schema";
import { concursoItems } from "@/lib/calendar/items";
import { CAREERS, EDUCATION, INSTITUTION_TYPES, REGIMES, SPHERES, STAGES, STANDARD_PROFILES, UF_NAME, UNCONFIRMED_STAGES } from "@/lib/concursos/catalog";
import { standardCompat } from "@/lib/concursos/compat";
import { bumpUsage, compatInput, concursoHistory, getConcursoBySlug, isOpen } from "@/lib/concursos/queries";
import { toOpportunities } from "@/lib/concursos/opportunities";
import { formatDateIso } from "@/lib/dates";
import { siteUrl } from "@/lib/site";

export const dynamic = "force-dynamic";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }) {
  const c = await getConcursoBySlug((await params).slug);
  return c ? { title: `${c.institution}: ${c.title}`, description: c.summary ?? undefined } : { title: "Concurso não encontrado" };
}

const CHANGE_LABEL: Record<string, string> = {
  criada: "Incluído pelo monitoramento",
  prazo_alterado: "Prazo alterado",
  conteudo_alterado: "Dados do edital alterados",
  status_alterado: "Situação alterada",
  retificacao: "Retificação publicada",
  documento_novo: "Novo documento na página oficial",
  prorrogacao: "Inscrições prorrogadas",
  arquivado: "Arquivado",
  publicada: "Publicado após conferência",
  editada: "Corrigido pela equipe",
};

function Ev({ e }: { e: ConcursoEvidence | undefined | null }) {
  if (!e?.snippet) return null;
  return (
    <details className="evidence">
      <summary className="small">Trecho do edital{e.page ? ` (p. ${e.page})` : ""}</summary>
      <blockquote className="small">{e.snippet}</blockquote>
    </details>
  );
}

function Row({ label, children, ev }: { label: string; children: ReactNode; ev?: ConcursoEvidence | null }) {
  return (
    <>
      <dt>{label}</dt>
      <dd>
        {children}
        <Ev e={ev} />
      </dd>
    </>
  );
}

const yesNo = (v: boolean | null | undefined) => (v == null ? null : v ? "Sim" : "Não");

export default async function ConcursoPage({ params }: { params: Params }) {
  const c = await getConcursoBySlug((await params).slug);
  if (!c) notFound();
  void bumpUsage("concursos:detalhe");
  const ev = c.evidence?.fields ?? {};
  const hist = await concursoHistory(c.id);
  const compat = standardCompat(compatInput(c));
  const cal = concursoItems(c);
  const open = isOpen(c);
  const ops = toOpportunities(c);
  const unconfirmed = UNCONFIRMED_STAGES.has(c.stage);

  return (
    <>
      <PageHeader
        title={c.title}
        crumbs={[{ href: "/concursos", label: "Concursos e carreiras" }, { label: c.institutionAcronym ?? c.institution }]}
        lead={
          <>
            {c.institution}
            {c.municipality || c.uf ? ` · ${[c.municipality, c.uf].filter(Boolean).join("/")}` : ""} · {natureLabel(c.nature)}
          </>
        }
      />
      <div className="container layout-2col">
        <article>
          <p>
            <Badges o={{ c, phase: ops[0].phase, vacancies: c.vacancies, reserve: !!c.reserveList }} />
          </p>
          {unconfirmed && <Notice kind="warn">Este concurso está {STAGES[c.stage].toLowerCase()}. Ainda não há edital: datas, vagas e requisitos podem mudar ou não se confirmar.</Notice>}
          {!c.confirmedOfficial && !unconfirmed && (
            <Notice kind="warn">
              As informações abaixo vieram de uma fonte de descoberta (site agregador ou trecho de diário oficial) e ainda não foram conferidas no edital oficial. Consulte a página da instituição
              antes de qualquer decisão.
            </Notice>
          )}
          {["suspenso", "cancelado"].includes(c.stage) && <Notice kind="error">Concurso {STAGES[c.stage].toLowerCase()} segundo publicação oficial. Confira o histórico abaixo.</Notice>}

          {c.summary && (
            <section aria-labelledby="h-resumo">
              <h2 id="h-resumo">Observações</h2>
              <p>{c.summary}</p>
            </section>
          )}

          <section aria-labelledby="h-dados">
            <h2 id="h-dados">Dados do edital</h2>
            <dl className="dl-grid">
              <Row label="Instituição">
                {c.institution}
                {c.institutionAcronym ? ` (${c.institutionAcronym})` : ""}
                <div className="small muted">
                  {INSTITUTION_TYPES[c.institutionType] ?? c.institutionType}
                  {c.sphere ? ` · esfera ${SPHERES[c.sphere]?.toLowerCase()}` : ""}
                </div>
              </Row>
              <Row label="Edital" ev={ev.edital}>
                <V value={c.editalNumber ? `Nº ${c.editalNumber}${c.editalYear ? `/${c.editalYear}` : ""}` : null} />
              </Row>
              <Row label="Tipo de seleção">{natureLabel(c.nature)}</Row>
              <Row label="Carreira">{c.careers.map((k) => CAREERS[k] ?? k).join("; ") || <V value={null} />}</Row>
              <Row label="Local" ev={ev.local}>
                <V value={[c.municipality, c.uf ? UF_NAME[c.uf] : null].filter(Boolean).join(" — ") || null} />
              </Row>
              <Row label="Banca organizadora">
                <V value={c.organizer} />
              </Row>
              {unconfirmed && (
                <Row label="Situação da autorização">
                  <V value={c.authorizationText} />
                </Row>
              )}
              <Row label="Vagas imediatas" ev={ev.vagas}>
                <V value={c.vacancies} />
                {c.positions?.length ? <div className="small muted">Soma dos cargos listados abaixo, sem cadastro de reserva.</div> : null}
              </Row>
              <Row label="Cadastro de reserva" ev={ev.cadastroReserva}>
                <V value={yesNo(c.reserveList)} />
              </Row>
              <Row label="Reserva de vagas">
                <V value={c.quotas} />
              </Row>
              <Row label="Escolaridade mínima">
                <V value={c.minEducation ? EDUCATION[c.minEducation] : null} />
              </Row>
              <Row label="Requisitos de formação" ev={ev.requisitos}>
                <V value={c.requirementsText ? <span className="small">{c.requirementsText}</span> : null} />
              </Row>
              <Row label="Experiência exigida" ev={ev.experiencia}>
                <V value={c.experienceRequired} />
              </Row>
              <Row label="Vínculo">
                <V value={c.regime ? REGIMES[c.regime] : null} />
              </Row>
              <Row label="Carga horária semanal" ev={ev.cargaHoraria}>
                <V value={c.weeklyHours ? `${c.weeklyHours} horas` : null} />
              </Row>
              <Row label="Dedicação exclusiva" ev={ev.dedicacaoExclusiva}>
                <V value={yesNo(c.exclusiveDedication)} />
              </Row>
              <Row label="Remuneração básica inicial" ev={ev.remuneracao}>
                <V value={salaryRange(c.salaryMin, c.salaryMax)} />
                {c.salaryMin != null && <div className="small muted">Vencimento básico informado no edital, sem somar gratificações ou benefícios.</div>}
              </Row>
              <Row label="Retribuição por titulação" ev={ev.retribuicaoTitulacao}>
                <V value={c.titleBonusText} />
              </Row>
              <Row label="Incentivo à qualificação" ev={ev.incentivoQualificacao}>
                <V value={c.qualificationIncentive} />
              </Row>
              <Row label="Benefícios" ev={ev.beneficios}>
                <V value={c.benefits} />
              </Row>
              <Row label="Taxa de inscrição" ev={ev.taxa}>
                <V value={c.feeText} />
              </Row>
              <Row label="Pedido de isenção até" ev={ev.isencao}>
                <DateText iso={c.exemptionEnd} />
              </Row>
              <Row label="Inscrições" ev={ev.prorrogacao ?? ev.inscricoes}>
                {c.registrationStart || c.registrationEnd ? (
                  <>
                    {c.registrationStart ? <>de {formatDateIso(c.registrationStart)} </> : null}
                    {c.registrationEnd ? (
                      <>
                        até {formatDateIso(c.registrationEnd)}
                        {c.registrationEndTime ? `, ${c.registrationEndTime}` : ""}
                      </>
                    ) : null}
                    {open && c.registrationEnd ? (
                      <>
                        {" "}
                        · <DaysLeft iso={c.registrationEnd} />
                      </>
                    ) : null}
                  </>
                ) : (
                  <V value={null} />
                )}
              </Row>
              <Row label="Data das provas" ev={ev.provas}>
                <DateText iso={c.examDate} />
              </Row>
              {(c.otherDates ?? []).map((d, i) => (
                <Row key={i} label={d.label}>
                  <DateText iso={d.date} />
                  {d.page ? <span className="small muted"> (edital, p. {d.page})</span> : null}
                </Row>
              ))}
              <Row label="Etapas">
                <V value={c.stagesText} />
              </Row>
              <Row label="Modalidade das provas">
                <V value={c.examModality} />
              </Row>
              <Row label="Edital completo">
                <Ext href={c.editalUrl}>Abrir edital{c.evidence?.pageCount ? ` (PDF, ${c.evidence.pageCount} p.)` : ""}</Ext>
              </Row>
              <Row label="Página oficial">
                <Ext href={c.officialUrl}>Página da instituição ou da banca</Ext>
              </Row>
              <Row label="Inscrição">
                <Ext href={c.registrationUrl}>Página de inscrição</Ext>
              </Row>
              <Row label="Retificações e aditivos">
                {c.rectifications?.length ? (
                  <ul className="plain-list">
                    {c.rectifications.map((r) => (
                      <li key={r.url}>
                        <Ext href={r.url}>{r.label}</Ext>
                        {r.date ? <span className="small muted"> (detectada em {formatDateIso(r.date)})</span> : null}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <span className="muted">Nenhuma localizada</span>
                )}
              </Row>
              <Row label="Última verificação">
                {c.lastVerifiedAt ? c.lastVerifiedAt.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }) : <V value={null} />}
              </Row>
            </dl>
          </section>

          {c.positions?.length > 0 && (
            <section aria-labelledby="h-cargos">
              <h2 id="h-cargos">Cargos identificados</h2>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">Cargo</th>
                      <th scope="col">Área ou lotação</th>
                      <th scope="col">Vagas imediatas</th>
                      <th scope="col">Cadastro de reserva</th>
                      <th scope="col">Taxa</th>
                      <th scope="col">Remuneração básica</th>
                      <th scope="col">Requisitos (trecho do edital)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {c.positions.map((p, i) => (
                      <tr key={i} id={`cargo-${i + 1}`} className="anchor-target">
                        <td>
                          {p.title}
                          {p.code ? <span className="small muted"> (cód. {p.code})</span> : null}
                          {ops[i]?.title.minimum ? <div className="small muted">Mínimo: {EDUCATION[ops[i].title.minimum!]}</div> : null}
                        </td>
                        <td>
                          <V value={[p.area, p.location].filter(Boolean).join(" · ") || null} />
                        </td>
                        <td>
                          <V value={p.vacancies} />
                        </td>
                        <td>
                          <V value={p.reserve ? p.reserveCount ?? "Sim" : p.reserve === false ? "Não" : null} />
                        </td>
                        <td>
                          <V value={p.fee === 0 ? "Gratuita" : brl(p.fee)} />
                        </td>
                        <td>
                          <V value={brl(p.salaryBase)} />
                          {p.titleBonus ? <div className="small">Com titulação: {p.titleBonus}</div> : null}
                        </td>
                        <td className="small">
                          <V value={[p.requiredDegree, p.requiredTitle].filter(Boolean).join(" — ") || null} />
                          {p.requirementsPage ? <span className="muted"> (p. {p.requirementsPage})</span> : null}
                          {p.note ? <div className="muted">{p.note}</div> : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <section aria-labelledby="h-compat">
            <h2 id="h-compat">Compatibilidade de formação</h2>
            <h3>Com o seu perfil</h3>
            <MyCompat concurso={{ positions: c.positions ?? [], requirementsText: c.requirementsText, minEducation: c.minEducation, evidence: c.evidence }} />
            <h3>Com perfis de referência</h3>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Perfil</th>
                    <th scope="col">Resultado</th>
                    <th scope="col">Motivo e evidência</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(STANDARD_PROFILES).map(([k, label]) => {
                    const r = compat[k];
                    return (
                      <tr key={k}>
                        <th scope="row">{label}</th>
                        <td>
                          <CompatTag level={r.level} />
                          {c.positions?.length > 1 && <div className="small muted">{r.position}</div>}
                        </td>
                        <td className="small">
                          {r.reasons.join("; ")}
                          {r.evidence?.snippet && (
                            <div className="evidence">
                              “{r.evidence.snippet}”{r.evidence.page ? ` (edital, p. ${r.evidence.page})` : ""}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <CompatNote />
          </section>

          {c.syllabus && (
            <section aria-labelledby="h-prog">
              <h2 id="h-prog">Conteúdo programático</h2>
              <details>
                <summary>Ver trecho extraído do edital{ev.conteudoProgramatico?.page ? ` (a partir da p. ${ev.conteudoProgramatico.page})` : ""}</summary>
                <pre className="prewrap small">{c.syllabus}</pre>
              </details>
              <p className="small muted">Extração automática, possivelmente incompleta. O edital oficial prevalece.</p>
            </section>
          )}

          <section aria-labelledby="h-titulos">
            <h2 id="h-titulos">Prova de títulos</h2>
            {c.titlesCriteria ? (
              <details>
                <summary>Critérios extraídos do edital{ev.titulos?.page ? ` (p. ${ev.titulos.page})` : ""}</summary>
                <pre className="prewrap small">{c.titlesCriteria}</pre>
              </details>
            ) : (
              <p className="muted">Não localizada no edital.</p>
            )}
            {c.titlesCriteria && <TitleSimulator rules={c.titleRules ?? []} />}
          </section>

          <section aria-labelledby="h-hist">
            <h2 id="h-hist">Histórico de alterações</h2>
            {hist.length === 0 ? (
              <p className="muted">Sem alterações registradas.</p>
            ) : (
              <ul className="plain-list">
                {hist.map((h) => (
                  <li key={h.id}>
                    <time dateTime={h.createdAt.toISOString()}>{h.createdAt.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}</time> — {CHANGE_LABEL[h.changeType] ?? h.changeType}
                    {h.note && h.changeType !== "criada" ? `: ${h.note}` : ""}
                  </li>
                ))}
              </ul>
            )}
          </section>
          <Disclaimer />
        </article>

        <aside aria-label="Ações">
          <section className="box">
            <h2 className="h-small">Salvar e comparar</h2>
            <div className="btn-col">
              <FavButton id={c.id} />
              <CompareButton id={c.id} />
            </div>
            <p className="small muted">Favoritos e comparações ficam guardados apenas neste navegador.</p>
          </section>
          <section className="box">
            <h2 className="h-small">Compartilhar</h2>
            <ShareButtons url={`${siteUrl().replace(/\/$/, "")}/concursos/${c.slug}`} title={`${c.title}, ${c.institution}`} />
          </section>
          {cal.length > 0 && (
            <section className="box">
              <h2 className="h-small">Datas no seu calendário</h2>
              {cal.map((it) => (
                <div key={it.uid} className="cal-entry">
                  <p className="small">
                    <strong>{it.title.split(" — ")[0]}</strong>: {formatDateIso(it.start.slice(0, 10))}
                  </p>
                  <AddToCalendar item={it} />
                </div>
              ))}
              <p className="small">
                <a href={`/api/calendario/ics?cat=concursos&alarme=1,7`}>Assinar todos os prazos de concursos (.ics, lembretes 7 e 1 dia antes)</a>
              </p>
            </section>
          )}
          <section className="box">
            <h2 className="h-small">Alertas por e-mail</h2>
            <p className="small">
              Receba avisos de retificações, prorrogações e fim de prazo pelo boletim PPGADM em Agenda. <Link href={`/boletim?seguir=${c.id}`}>Acompanhar este concurso por e-mail</Link>
            </p>
          </section>
          <section className="box">
            <h2 className="h-small">Meu acompanhamento</h2>
            <TrackPanel id={c.id} />
          </section>
          <section className="box">
            <h2 className="h-small">Checklist de documentos</h2>
            <Checklist id={c.id} items={c.requiredDocuments ?? []} />
          </section>
        </aside>
      </div>
    </>
  );
}
