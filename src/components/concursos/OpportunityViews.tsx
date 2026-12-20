import Link from "next/link";
import type { ReactNode } from "react";
import { DaysLeft } from "@/components/ui";
import { googleCalendarUrl } from "@/lib/calendar/ics";
import { concursoItems } from "@/lib/calendar/items";
import { EDUCATION, REGIMES } from "@/lib/concursos/catalog";
import { badgesFor, type Badge, type Opportunity } from "@/lib/concursos/opportunities";
import { formatDateIso } from "@/lib/dates";
import { siteUrl } from "@/lib/site";
import { CompareButton, FavButton } from "./LocalTools";
import { brl, natureLabel } from "./shared";

const TONE: Record<Badge["tone"], string> = { ok: "tag tag-ok", review: "tag tag-review", closed: "tag tag-closed", "": "tag" };
const none = <span className="muted">Não informado</span>;

export function Badges({ o }: { o: Parameters<typeof badgesFor>[0] }) {
  return (
    <span className="opp-badges">
      {badgesFor(o).map((b) => (
        <span key={b.label} className={TONE[b.tone]}>
          {b.label}
        </span>
      ))}
    </span>
  );
}

export const editalLabel = (c: Opportunity["c"]) => (c.editalNumber ? `Edital ${c.editalNumber}${c.editalYear ? `/${c.editalYear}` : ""}` : null);
const href = (o: Opportunity) => `/concursos/${o.c.slug}${o.undetailed ? "" : `#cargo-${o.index + 1}`}`;

/** Titulação exigida para a posse, separada da que só aumenta a remuneração ou pontua na prova de títulos. */
function titleText(o: Opportunity): ReactNode {
  const { minimum, raisesPay, scores } = o.title;
  const extra = [raisesPay && "eleva a remuneração", scores && "pontua na prova de títulos"].filter(Boolean).join(" e ");
  const rank = minimum && ["mestrado", "doutorado"].includes(minimum);
  return (
    <>
      {minimum ? `${EDUCATION[minimum]}${rank ? " (obrigatório)" : ""}` : none}
      {extra && !rank ? <span className="muted"> · titulação superior não é exigida, mas {extra}</span> : null}
    </>
  );
}

function vacancies(o: Opportunity) {
  return o.vacancies == null ? none : o.vacancies;
}
function reserve(o: Opportunity) {
  return o.reserve ? (o.reserveCount ? `${o.reserveCount}` : "Sim, sem quantidade informada") : o.p.reserve === false ? "Não" : none;
}

function Fact({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={wide ? "wide" : undefined}>
      <dt>{label}</dt>
      <dd>{children ?? none}</dd>
    </div>
  );
}

function OfficialLinks({ o }: { o: Opportunity }) {
  const { c } = o;
  const links = [
    [c.editalUrl, "Edital"],
    [c.officialUrl, "Página oficial"],
    [c.registrationUrl, "Inscrição"],
  ].filter((l): l is [string, string] => !!l[0]);
  if (!links.length) return <span className="muted">Sem link oficial cadastrado</span>;
  return (
    <>
      {links.map(([u, label]) => (
        <a key={label} href={u} target="_blank" rel="noopener noreferrer">
          {label}
          <span className="visually-hidden">
            {" "}
            de {o.p.title}, {c.institutionAcronym ?? c.institution} (abre em nova aba)
          </span>
        </a>
      ))}
    </>
  );
}

function Tools({ o }: { o: Opportunity }) {
  const site = siteUrl().replace(/\/$/, "");
  const { c } = o;
  const live = o.phase === "aberta" || o.phase === "em_breve";
  const cal = live ? concursoItems(c).find((i) => i.uid === `concurso-fim-${c.id}`) : undefined;
  const text = `${o.p.title}, ${c.institution}${editalLabel(c) ? ` (${editalLabel(c)})` : ""}. ${c.registrationEnd ? `Inscrições até ${formatDateIso(c.registrationEnd)}. ` : ""}${site}${href(o)}`;
  const ctx = <span className="visually-hidden"> de {o.p.title} (abre em nova aba)</span>;
  return (
    <div className="opp-tools no-print">
      <FavButton id={c.id} />
      <CompareButton id={c.id} />
      {cal && (
        <>
          <a className="btn btn-quiet btn-small" href={googleCalendarUrl(cal, site)} target="_blank" rel="noopener noreferrer">
            Google Agenda{ctx}
          </a>
          <a className="btn btn-quiet btn-small" href={`/api/calendario/ics?uid=${encodeURIComponent(cal.uid)}`}>
            Prazo em .ics
          </a>
        </>
      )}
      <a className="btn btn-quiet btn-small" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">
        WhatsApp{ctx}
      </a>
    </div>
  );
}

const period = (c: Opportunity["c"]) =>
  c.registrationStart || c.registrationEnd ? `${c.registrationStart ? formatDateIso(c.registrationStart) : "início não informado"} a ${c.registrationEnd ? `${formatDateIso(c.registrationEnd)}${c.registrationEndTime ? `, ${c.registrationEndTime}` : ""}` : "fim não informado"}` : null;
const checked = (c: Opportunity["c"]) => (c.lastVerifiedAt ? c.lastVerifiedAt.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : null);

export function OpportunityList({ items }: { items: Opportunity[] }) {
  return (
    <ul className="item-list opp-list">
      {items.map((o) => {
        const { c, p } = o;
        return (
          <li key={o.key}>
            <div className="opp-head">
              <h3 className="item-title">
                <Link href={href(o)}>{p.title}</Link>
                {p.area && !p.title.includes(p.area) ? <span className="opp-area"> {p.area}</span> : null}
              </h3>
              <Badges o={o} />
            </div>
            <p className="item-meta">
              <span>
                {c.institution}
                {c.institutionAcronym ? ` (${c.institutionAcronym})` : ""}
              </span>
              <span>{editalLabel(c) ?? "Número do edital não informado"}</span>
              <span>{[c.municipality, c.uf].filter(Boolean).join("/") || "Local não informado"}</span>
              {c.nature !== "concurso_publico" && <span>{natureLabel(c.nature)}</span>}
            </p>
            <dl className="facts">
              <Fact label="Formação exigida" wide>
                {o.requirement}
              </Fact>
              <Fact label="Titulação mínima" wide>
                {titleText(o)}
              </Fact>
              <Fact label="Vagas imediatas">{vacancies(o)}</Fact>
              <Fact label="Cadastro de reserva">{reserve(o)}</Fact>
              <Fact label="Vencimento básico">{brl(o.salary)}</Fact>
              <Fact label="Remuneração com titulação">{p.titleBonus ?? c.titleBonusText}</Fact>
              <Fact label="Carga horária">{o.weeklyHours ? `${o.weeklyHours} h semanais${p.exclusiveDedication ? ", dedicação exclusiva" : ""}` : null}</Fact>
              <Fact label="Regime">{c.regime ? REGIMES[c.regime] : null}</Fact>
              <Fact label="Taxa de inscrição">{o.free ? "Gratuita" : brl(o.fee) ?? c.feeText}</Fact>
              <Fact label="Pedido de isenção até">{c.exemptionEnd ? formatDateIso(c.exemptionEnd) : null}</Fact>
              <Fact label="Inscrições">
                {period(c) ? (
                  <>
                    {period(c)}
                    {o.phase === "aberta" && c.registrationEnd ? (
                      <>
                        {" "}
                        (<DaysLeft iso={c.registrationEnd} />)
                      </>
                    ) : null}
                  </>
                ) : null}
              </Fact>
              <Fact label="Prova">{c.examDate ? formatDateIso(c.examDate) : null}</Fact>
              <Fact label="Banca">{c.organizer}</Fact>
              <Fact label="Última verificação">{checked(c)}</Fact>
              <Fact label="Benefícios" wide>
                {c.benefits}
              </Fact>
            </dl>
            <div className="opp-foot">
              <p className="opp-links">
                <OfficialLinks o={o} />
              </p>
              <Tools o={o} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function OpportunityTable({ items }: { items: Opportunity[] }) {
  return (
    <div className="table-wrap" tabIndex={0} role="region" aria-label="Tabela de oportunidades, com rolagem horizontal">
      <table className="data-table opp-table">
        <thead>
          <tr>
            <th scope="col">Cargo e instituição</th>
            <th scope="col">Situação</th>
            <th scope="col">Local</th>
            <th scope="col">Formação e titulação</th>
            <th scope="col">Vagas</th>
            <th scope="col">Reserva</th>
            <th scope="col">Vencimento básico</th>
            <th scope="col">Carga e regime</th>
            <th scope="col">Taxa</th>
            <th scope="col">Inscrições</th>
            <th scope="col">Isenção até</th>
            <th scope="col">Prova</th>
            <th scope="col">Verificado</th>
            <th scope="col">Links oficiais</th>
            <th scope="col">
              <span className="visually-hidden">Salvar</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((o) => {
            const { c, p } = o;
            return (
              <tr key={o.key}>
                <th scope="row" className="opp-c1">
                  <Link href={href(o)}>{p.title}</Link>
                  <div className="small">{c.institutionAcronym ?? c.institution}</div>
                  <div className="small muted">{[editalLabel(c), c.organizer].filter(Boolean).join(" · ")}</div>
                </th>
                <td>
                  <Badges o={o} />
                </td>
                <td>{[c.municipality, c.uf].filter(Boolean).join("/") || none}</td>
                <td className="opp-c4 small">
                  {o.requirement ?? none}
                  {o.title.minimum && ["mestrado", "doutorado"].includes(o.title.minimum) ? <div className="muted">Exige {EDUCATION[o.title.minimum].toLowerCase()}</div> : null}
                </td>
                <td className="num">{vacancies(o)}</td>
                <td className="num">{o.reserve ? o.reserveCount ?? "Sim" : o.p.reserve === false ? "Não" : none}</td>
                <td className="num">
                  {brl(o.salary) ?? none}
                  {p.titleBonus ? <div className="small muted opp-wrap">{p.titleBonus}</div> : null}
                </td>
                <td>
                  {o.weeklyHours ? `${o.weeklyHours} h` : none}
                  {c.regime ? <div className="small muted">{REGIMES[c.regime]}</div> : null}
                </td>
                <td className="num">{o.free ? "Gratuita" : brl(o.fee) ?? c.feeText ?? none}</td>
                <td className="nowrap">
                  {c.registrationStart ? formatDateIso(c.registrationStart) : none} a<br />
                  {c.registrationEnd ? formatDateIso(c.registrationEnd) : none}
                </td>
                <td>{c.exemptionEnd ? formatDateIso(c.exemptionEnd) : none}</td>
                <td>{c.examDate ? formatDateIso(c.examDate) : none}</td>
                <td>{checked(c) ?? none}</td>
                <td>
                  <span className="opp-links opp-links-col">
                    <OfficialLinks o={o} />
                  </span>
                </td>
                <td>
                  <div className="btn-col">
                    <FavButton id={c.id} />
                    <CompareButton id={c.id} />
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Previstos e autorizados: fora da lista de inscrições, com fonte e situação da autorização. */
export function ForecastSection({ items }: { items: Opportunity[] }) {
  const unique = [...new Map(items.map((o) => [o.c.id, o.c])).values()];
  return (
    <section className="section" aria-labelledby="previstos">
      <div className="section-head">
        <h2 id="previstos">Concursos previstos ou autorizados</h2>
      </div>
      <p className="small">Ainda sem edital. Datas, vagas e requisitos podem mudar ou não se confirmar.</p>
      {unique.length === 0 ? (
        <p className="empty">Nenhum concurso previsto com fonte conferida no momento.</p>
      ) : (
        <ul className="item-list">
          {unique.map((c) => {
            const src = c.officialUrl ?? c.evidence?.sourceUrl ?? null;
            return (
              <li key={c.id}>
                <p className="item-title">
                  <Link href={`/concursos/${c.slug}`}>{c.title}</Link>
                </p>
                <p className="item-meta">
                  <span>{c.institution}</span>
                  <span>{c.stage === "autorizado" ? "Autorizado" : "Previsto"}</span>
                  <span>Autorização: {c.authorizationText ?? "não informada"}</span>
                  <span>
                    {src ? (
                      <a href={src} target="_blank" rel="noopener noreferrer">
                        Fonte<span className="visually-hidden"> sobre {c.title} (abre em nova aba)</span>
                      </a>
                    ) : (
                      "Fonte não informada"
                    )}
                  </span>
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
