import Link from "next/link";
import { CompareButton, FavButton, LS, StoredIdsLink } from "@/components/concursos/LocalTools";
import { CompatTag, Disclaimer, natureLabel, salaryRange, StageTag, UfMap } from "@/components/concursos/shared";
import { DateText, DaysLeft, Empty, Notice, PageHeader, Pagination } from "@/components/ui";
import { CAREERS, EDUCATION, INSTITUTION_TYPES, NATURES, REGIMES, REGIONS, SPHERES, STAGES, STANDARD_PROFILES, TAGS, UF_NAME, UFS } from "@/lib/concursos/catalog";
import { filtersQuery, parseConcursoFilters } from "@/lib/concursos/filters";
import { bumpUsage, concursoFacets, searchConcursos } from "@/lib/concursos/queries";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Concursos e carreiras",
  description: "Monitoramento nacional de concursos públicos e processos seletivos para estudantes, mestres, doutores e egressos de Administração, com filtros por estado, carreira, escolaridade e compatibilidade de formação.",
};

type SP = Promise<Record<string, string | string[] | undefined>>;
const PER_PAGE = 25;

export default async function ConcursosPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const f = parseConcursoFilters(sp);
  // O mapa mostra a contagem por UF com todos os filtros exceto a própria UF
  const [rows, rowsAllUf, facets] = await Promise.all([searchConcursos(f), f.uf?.length ? searchConcursos({ ...f, uf: [] }) : null, concursoFacets()]);
  void bumpUsage("concursos:listagem");
  const counts: Record<string, number> = {};
  for (const r of rowsAllUf ?? rows) if (r.uf) counts[r.uf] = (counts[r.uf] ?? 0) + 1;
  const page = Math.max(1, Number(typeof sp.pagina === "string" ? sp.pagina : 1) || 1);
  const pages = Math.max(1, Math.ceil(rows.length / PER_PAGE));
  const shown = rows.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const href = (extra: Record<string, string | null>, drop?: string[]) => `/concursos?${filtersQuery(sp, extra, drop)}`;
  const exportQs = filtersQuery(sp, {}, ["pagina"]);
  const sel = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");

  return (
    <>
      <PageHeader
        title="Concursos e carreiras"
        crumbs={[{ label: "Concursos e carreiras" }]}
        lead="Concursos públicos, processos seletivos e outras oportunidades profissionais para estudantes, mestres, doutores e egressos de Administração e áreas afins, em todo o Brasil."
      >
        <nav className="subtabs" aria-label="Seções de concursos">
          <Link href="/concursos" aria-current="page">
            Oportunidades
          </Link>
          <Link href="/concursos/meu-perfil">Oportunidades para meu perfil</Link>
          <Link href="/concursos/acompanhamento">Favoritos e acompanhamento</Link>
          <Link href="/concursos/comparar">Comparar</Link>
          <Link href="/concursos/como-funciona">Como funciona</Link>
        </nav>
      </PageHeader>
      <div className="container layout-sidebar-left">
        <form className="filters" method="get" aria-label="Filtros de concursos">
          <h2>Filtros</h2>
          <div className="field">
            <label htmlFor="f-q">Palavra-chave</label>
            <input id="f-q" name="q" type="search" defaultValue={f.q ?? ""} placeholder="Cargo, instituição, área" />
          </div>
          <div className="field">
            <label htmlFor="f-sit">Situação</label>
            <select id="f-sit" name="situacao" defaultValue={f.situacao}>
              <option value="abertas">Com inscrições abertas ou a abrir</option>
              <option value="todas">Todas as publicadas</option>
              <option value="previstos">Previstos e autorizados (sem edital)</option>
              <option value="encerrados">Encerrados, suspensos ou cancelados</option>
              <option value="arquivados">Histórico de editais (arquivados)</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="f-perfil">Compatível com o perfil</label>
            <select id="f-perfil" name="perfil" defaultValue={f.perfil ?? ""}>
              <option value="">Qualquer perfil</option>
              {Object.entries(STANDARD_PROFILES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="f-compat">Relação com Administração</label>
            <select id="f-compat" name="compat" defaultValue={f.compat ?? ""}>
              <option value="">Indiferente</option>
              <option value="adm">Compatível ou possivelmente compatível</option>
              <option value="compativel">Somente compatível</option>
              <option value="possivel">Somente possivelmente compatível</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="f-uf">Estado</label>
            <select id="f-uf" name="uf" defaultValue={f.uf?.[0] ?? ""}>
              <option value="">Todos</option>
              {UFS.map((u) => (
                <option key={u.uf} value={u.uf}>
                  {u.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="f-reg">Região</label>
            <select id="f-reg" name="regiao" defaultValue={f.regiao ?? ""}>
              <option value="">Todas</option>
              {Object.entries(REGIONS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="f-mun">Município</label>
            <input id="f-mun" name="municipio" defaultValue={f.municipio ?? ""} />
          </div>
          <div className="field">
            <label htmlFor="f-esf">Esfera</label>
            <select id="f-esf" name="esfera" defaultValue={f.esfera ?? ""}>
              <option value="">Todas</option>
              {Object.entries(SPHERES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="f-tipo">Tipo de instituição</label>
            <select id="f-tipo" name="tipo" defaultValue={f.tipo ?? ""}>
              <option value="">Todos</option>
              {Object.entries(INSTITUTION_TYPES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <label className="check">
            <input type="checkbox" name="federal_ensino" value="1" defaultChecked={f.federal_ensino} />
            <span>Somente instituições federais de ensino</span>
          </label>
          <div className="field">
            <label htmlFor="f-car">Carreira</label>
            <select id="f-car" name="carreira" defaultValue={f.carreira ?? ""}>
              <option value="">Todas</option>
              {Object.entries(CAREERS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="f-nat">Tipo de seleção</label>
            <select id="f-nat" name="natureza" defaultValue={f.natureza ?? ""}>
              <option value="">Todos</option>
              {Object.entries(NATURES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="f-esc">Escolaridade exigida</label>
            <select id="f-esc" name="escolaridade" defaultValue={f.escolaridade ?? ""}>
              <option value="">Qualquer</option>
              {Object.entries(EDUCATION).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="f-tag">Formação aceita</label>
            <select id="f-tag" name="tag" defaultValue={f.tag ?? ""}>
              <option value="">Qualquer</option>
              {Object.entries(TAGS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="f-etapa">Etapa</label>
            <select id="f-etapa" name="etapa" defaultValue={f.etapa ?? ""}>
              <option value="">Todas</option>
              {Object.entries(STAGES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="f-sal">Remuneração básica mínima (R$)</label>
            <input id="f-sal" name="salario" type="number" min={0} step={500} defaultValue={f.salario ?? ""} />
          </div>
          <div className="field">
            <label htmlFor="f-prazo">Inscrições terminam em</label>
            <select id="f-prazo" name="prazo" defaultValue={sel("prazo")}>
              <option value="">Qualquer prazo</option>
              <option value="7">Até 7 dias</option>
              <option value="15">Até 15 dias</option>
              <option value="30">Até 30 dias</option>
              <option value="60">Até 60 dias</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="f-banca">Banca organizadora</label>
            <select id="f-banca" name="banca" defaultValue={f.banca ?? ""}>
              <option value="">Todas</option>
              {facets.organizers.map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="f-reg2">Vínculo</label>
            <select id="f-reg2" name="regime" defaultValue={f.regime ?? ""}>
              <option value="">Todos</option>
              {Object.entries(REGIMES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <label className="check">
            <input type="checkbox" name="de" value="1" defaultChecked={f.de} />
            <span>Dedicação exclusiva</span>
          </label>
          <label className="check">
            <input type="checkbox" name="confirmados" value="1" defaultChecked={f.confirmados} />
            <span>Somente com edital oficial conferido</span>
          </label>
          <div className="field">
            <label htmlFor="f-ordem">Ordenar por</label>
            <select id="f-ordem" name="ordem" defaultValue={f.ordem}>
              <option value="prazo">Prazo de inscrição</option>
              <option value="remuneracao">Remuneração básica</option>
              <option value="publicacao">Publicação mais recente</option>
              <option value="compatibilidade">Compatibilidade</option>
            </select>
          </div>
          <div className="btn-row">
            <button className="btn" type="submit">
              Filtrar
            </button>
            <Link className="btn btn-quiet" href="/concursos">
              Limpar
            </Link>
          </div>
        </form>

        <div>
          <UfMap counts={counts} selected={f.uf ?? []} makeHref={(uf) => href({ uf }, ["pagina", "uf"])} />
          <div className="result-bar">
            <p className="small" role="status">
              {rows.length} oportunidade(s){f.uf?.length ? ` em ${f.uf.map((u) => UF_NAME[u] ?? u).join(", ")}` : ""}
              {f.regiao ? ` na região ${REGIONS[f.regiao]}` : ""}.
            </p>
            <div className="btn-row">
              <StoredIdsLink storeKey={LS.comparar} href="/concursos/comparar" label="Comparar selecionados" />
              <a className="btn btn-quiet btn-small" href={`/api/concursos?formato=csv&${exportQs}`}>
                CSV
              </a>
              <a className="btn btn-quiet btn-small" href={`/api/concursos?formato=xlsx&${exportQs}`}>
                Excel
              </a>
              <a className="btn btn-quiet btn-small" href={`/api/concursos?formato=pdf&${exportQs}`}>
                PDF
              </a>
              <a className="btn btn-quiet btn-small" href={`/api/calendario/ics?cat=concursos`}>
                Prazos no calendário (.ics)
              </a>
            </div>
          </div>
          {f.situacao === "previstos" && (
            <Notice kind="warn">
              Concursos previstos ou autorizados ainda não têm edital. Datas, vagas e requisitos podem mudar ou não se confirmar; não se inscreva com base nestas informações.
            </Notice>
          )}
          {rows.length === 0 ? (
            <Empty>
              Nenhuma oportunidade encontrada com esses filtros. Os editais são incluídos depois da conferência pela equipe; veja <Link href="/concursos/como-funciona">como funciona o monitoramento</Link>.
            </Empty>
          ) : (
            <div className="table-wrap">
              <table className="data-table concursos-table">
                <thead>
                  <tr>
                    <th scope="col">Instituição e seleção</th>
                    <th scope="col">Local</th>
                    <th scope="col">Vagas</th>
                    <th scope="col">Remuneração básica</th>
                    <th scope="col">Inscrições até</th>
                    <th scope="col">{f.perfil ? "Seu perfil" : "Administração"}</th>
                    <th scope="col">
                      <span className="visually-hidden">Ações</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <Link href={`/concursos/${c.slug}`}>
                          <strong>{c.institution}</strong>
                        </Link>
                        <div className="small">{c.title}</div>
                        <div className="small muted">
                          {natureLabel(c.nature)}
                          {c.editalNumber ? ` · Edital ${c.editalNumber}${c.editalYear ? `/${c.editalYear}` : ""}` : ""}
                          {c.organizer ? ` · ${c.organizer}` : ""}
                        </div>
                        {(c.stage !== "edital_publicado" || !c.confirmedOfficial) && (
                          <div>
                            <StageTag stage={c.stage} confirmed={c.confirmedOfficial} />
                          </div>
                        )}
                      </td>
                      <td>
                        {c.municipality ? `${c.municipality}${c.uf ? `/${c.uf}` : ""}` : c.uf ?? <span className="muted">Não informado</span>}
                        {c.sphere ? <div className="small muted">{SPHERES[c.sphere]}</div> : null}
                      </td>
                      <td>
                        {c.vacancies ?? (c.reserveList ? "Cadastro de reserva" : <span className="muted">Não informado</span>)}
                        {c.vacancies && c.reserveList ? <div className="small muted">+ cadastro de reserva</div> : null}
                      </td>
                      <td>{salaryRange(c.salaryMin, c.salaryMax) ?? <span className="muted">Não informado</span>}</td>
                      <td>
                        <DateText iso={c.registrationEnd} />
                        {c.open && c.registrationEnd ? (
                          <div className="small">
                            <DaysLeft iso={c.registrationEnd} />
                          </div>
                        ) : null}
                      </td>
                      <td>
                        <CompatTag level={f.perfil ? c.profileLevel : c.admLevel} />
                      </td>
                      <td>
                        <div className="btn-col">
                          <FavButton id={c.id} />
                          <CompareButton id={c.id} />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pagination page={page} pages={pages} makeHref={(p) => href({ pagina: String(p) }, [])} />
          <Disclaimer />
        </div>
      </div>
    </>
  );
}
