import Link from "next/link";
import { LS, StoredIdsLink } from "@/components/concursos/LocalTools";
import { ForecastSection, OpportunityList, OpportunityTable } from "@/components/concursos/OpportunityViews";
import { CompatNote, Disclaimer, UfMap } from "@/components/concursos/shared";
import { Empty, PageHeader, Pagination } from "@/components/ui";
import { CAREERS, EDUCATION, INSTITUTION_TYPES, NATURES, REGIMES, REGIONS, SPHERES, STANDARD_PROFILES, TAGS, UF_NAME, UFS } from "@/lib/concursos/catalog";
import { activeAdvanced, filtersQuery, parseOpportunityFilters } from "@/lib/concursos/filters";
import { filterOpportunities, indicators, inTab, QUICK, sortOpportunities, TABS } from "@/lib/concursos/opportunities";
import { bumpUsage, concursoSourcesStatus, loadOpportunities } from "@/lib/concursos/queries";
import { formatDateTime } from "@/lib/dates";

export const dynamic = "force-dynamic";
const LEAD = "Oportunidades de ingresso e desenvolvimento profissional na administração pública, na educação superior e em organizações públicas brasileiras.";
export const metadata = { title: "Concursos e carreiras", description: LEAD };

type SP = Promise<Record<string, string | string[] | undefined>>;
const PER_PAGE = 20;
const nf = (n: number) => n.toLocaleString("pt-BR");

function Select({ id, name, label, value, empty, options }: { id: string; name: string; label: string; value?: string; empty: string; options: [string, string][] }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} name={name} defaultValue={value ?? ""}>
        <option value="">{empty}</option>
        {options.map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
    </div>
  );
}

function Input({ id, name, label, value, type = "text", ...rest }: { id: string; name: string; label: string; value?: string | number; type?: string; min?: number; step?: number; list?: string }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} name={name} type={type} defaultValue={value ?? ""} {...rest} />
    </div>
  );
}

export default async function ConcursosPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const f = parseOpportunityFilters(sp);
  const now = new Date();
  const [all, status] = await Promise.all([loadOpportunities(now), concursoSourcesStatus()]);
  void bumpUsage("concursos:listagem");
  const ind = indicators(all, now);
  const rows = sortOpportunities(filterOpportunities(all, f, now), f.ordem);
  // O mapa conta por estado com todos os filtros, exceto o próprio estado
  const counts: Record<string, number> = {};
  for (const o of f.uf.length ? filterOpportunities(all, { ...f, uf: [] }, now) : rows) if (o.c.uf) counts[o.c.uf] = (counts[o.c.uf] ?? 0) + 1;
  const forecasts = all.filter((o) => o.phase === "prevista");
  const organizers = [...new Set(all.map((o) => o.c.organizer).filter((x): x is string => !!x))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const institutions = [...new Set(all.map((o) => o.c.institution))].sort((a, b) => a.localeCompare(b, "pt-BR"));

  const table = sp.vista === "tabela";
  const pages = Math.max(1, Math.ceil(rows.length / PER_PAGE));
  const page = Math.min(pages, Math.max(1, Number(typeof sp.pagina === "string" ? sp.pagina : 1) || 1));
  const shown = rows.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const href = (extra: Record<string, string | null>, drop: string[] = ["pagina"]) => {
    const qs = filtersQuery(sp, extra, [...drop, "situacao"]);
    return `/concursos${qs ? `?${qs}` : ""}`;
  };
  const toggle = (k: string) => {
    const next = f.rapido.includes(k) ? f.rapido.filter((x) => x !== k) : [...f.rapido, k];
    return href({ rapido: next.length ? next.join(",") : null });
  };
  const exportQs = filtersQuery(sp, {}, ["pagina", "vista"]);
  const advanced = activeAdvanced(f);
  const filtered = advanced > 0 || !!f.q || f.uf.length > 0 || !!f.escolaridade || f.rapido.length > 0;
  const editais = new Set(rows.map((o) => o.c.id)).size;
  const tabName = TABS.find(([k]) => k === f.aba)?.[1] ?? "Previstos e autorizados";

  return (
    <>
      <PageHeader title="Concursos e carreiras" crumbs={[{ label: "Concursos e carreiras" }]} lead={LEAD}>
        <nav aria-label="Ferramentas de concursos">
          <ul className="inline-links small">
            <li>
              <Link href="/concursos/meu-perfil">Oportunidades para meu perfil</Link>
            </li>
            <li>
              <Link href="/concursos/acompanhamento">Favoritos e acompanhamento</Link>
            </li>
            <li>
              <Link href="/concursos/comparar">Comparar concursos</Link>
            </li>
            <li>
              <Link href="/calendario?cat=concursos">Prazos no calendário</Link>
            </li>
            <li>
              <Link href="/concursos/como-funciona">Fontes e funcionamento</Link>
            </li>
          </ul>
        </nav>
      </PageHeader>
      <div className="container opp-page">
        <dl className="indicators" aria-label="Indicadores">
          <div>
            <dt>Concursos com inscrições abertas</dt>
            <dd>{nf(ind.editaisAbertos)}</dd>
          </div>
          <div>
            <dt>Vagas imediatas</dt>
            <dd>{nf(ind.vagasImediatas)}</dd>
          </div>
          <div>
            <dt>Oportunidades para mestres</dt>
            <dd>{nf(ind.mestres)}</dd>
          </div>
          <div>
            <dt>Oportunidades para doutores</dt>
            <dd>{nf(ind.doutores)}</dd>
          </div>
          <div>
            <dt>Oportunidades em Minas Gerais</dt>
            <dd>{nf(ind.minasGerais)}</dd>
          </div>
          <div>
            <dt>Encerram em até 7 dias</dt>
            <dd>{nf(ind.encerrando)}</dd>
          </div>
        </dl>
        <p className="small muted">
          Vagas imediatas dos cargos listados em editais com inscrições abertas, sem cadastro de reserva. Mestres e doutores: cargos que exigem essa titulação, abertos ou com inscrições a abrir. Cada edital é contado uma vez.
        </p>

        <nav className="subtabs" aria-label="Categorias de oportunidades">
          {TABS.map(([k, label]) => (
            <Link key={k} href={href({ aba: k === "todos" ? null : k })} aria-current={f.aba === k ? "page" : undefined}>
              {label} <span className="tab-n">{all.filter((o) => inTab(o, k)).length}</span>
            </Link>
          ))}
        </nav>

        <form className="opp-filters" method="get" action="/concursos" role="search" aria-label="Busca e filtros de concursos">
          {f.aba !== "todos" && <input type="hidden" name="aba" value={f.aba} />}
          {table && <input type="hidden" name="vista" value="tabela" />}
          {f.rapido.length > 0 && <input type="hidden" name="rapido" value={f.rapido.join(",")} />}
          <div className="opp-search">
            <Input id="f-q" name="q" type="search" label="Palavra-chave" value={f.q} />
            <Select id="f-uf" name="uf" label="Estado" value={f.uf[0]} empty="Todos" options={UFS.map((u) => [u.uf, u.name])} />
            <Select id="f-esc" name="escolaridade" label="Escolaridade" value={f.escolaridade} empty="Todas" options={["fundamental", "medio", "tecnico", "superior"].map((k) => [k, EDUCATION[k]])} />
            <div className="field">
              <label htmlFor="f-ordem">Ordenar por</label>
              <select id="f-ordem" name="ordem" defaultValue={f.ordem}>
                <option value="prazo">Prazo de inscrição</option>
                <option value="publicacao">Inclusão mais recente</option>
                <option value="remuneracao">Vencimento básico</option>
                <option value="vagas">Vagas imediatas</option>
              </select>
            </div>
            <button className="btn" type="submit">
              Buscar
            </button>
          </div>
          <details className="opp-more" open={advanced > 0}>
            <summary>Mais filtros{advanced ? ` (${advanced} em uso)` : ""}</summary>
            <div className="opp-grid">
              <Input id="f-inst" name="instituicao" label="Instituição" value={f.instituicao} list="dl-inst" />
              <datalist id="dl-inst">
                {institutions.map((i) => (
                  <option key={i} value={i} />
                ))}
              </datalist>
              <Input id="f-cargo" name="cargo" label="Cargo" value={f.cargo} />
              <Input id="f-mun" name="municipio" label="Município" value={f.municipio} />
              <Select id="f-reg" name="regiao" label="Região" value={f.regiao} empty="Todas" options={Object.entries(REGIONS)} />
              <Select id="f-tit" name="titulacao" label="Titulação mínima exigida" value={f.titulacao} empty="Qualquer" options={["superior", "especializacao", "mestrado", "doutorado"].map((k) => [k, k === "superior" ? "Graduação" : EDUCATION[k]])} />
              <Select id="f-area" name="area" label="Área de formação aceita" value={f.area} empty="Qualquer" options={Object.entries(TAGS).filter(([k]) => k !== "valoriza-titulacao")} />
              <Select id="f-perfil" name="perfil" label="Compatível com o perfil" value={f.perfil} empty="Qualquer perfil" options={Object.entries(STANDARD_PROFILES)} />
              <Input id="f-sal" name="salario" label="Vencimento a partir de (R$)" type="number" min={0} step={500} value={f.salario} />
              <Input id="f-sal2" name="salario_ate" label="Vencimento até (R$)" type="number" min={0} step={500} value={f.salario_ate} />
              <Select id="f-jor" name="jornada" label="Jornada semanal" value={f.jornada ? String(f.jornada) : undefined} empty="Qualquer" options={["20", "30", "40"].map((h) => [h, `Até ${h} horas`])} />
              <Select id="f-esf" name="esfera" label="Esfera" value={f.esfera} empty="Todas" options={Object.entries(SPHERES)} />
              <Select id="f-tipo" name="tipo" label="Tipo de instituição" value={f.tipo} empty="Todos" options={Object.entries(INSTITUTION_TYPES)} />
              <Select id="f-vinc" name="regime" label="Tipo de vínculo" value={f.regime} empty="Todos" options={Object.entries(REGIMES)} />
              <Select id="f-nat" name="natureza" label="Tipo de seleção" value={f.natureza} empty="Todos" options={Object.entries(NATURES)} />
              <Select id="f-car" name="carreira" label="Carreira" value={f.carreira} empty="Todas" options={Object.entries(CAREERS)} />
              <Select id="f-banca" name="banca" label="Banca" value={f.banca} empty="Todas" options={organizers.map((o) => [o, o])} />
              <Select id="f-vagas" name="vagas" label="Vagas" value={f.vagas} empty="Imediatas ou reserva" options={[["imediatas", "Com vagas imediatas"], ["reserva", "Com cadastro de reserva"]]} />
              <Input id="f-de" name="inscricoes_de" label="Inscrições a partir de" type="date" value={f.inscricoes_de} />
              <Input id="f-ate" name="inscricoes_ate" label="Inscrições até" type="date" value={f.inscricoes_ate} />
            </div>
            <div className="opp-checks">
              <label className="check">
                <input type="checkbox" name="federal_ensino" value="1" defaultChecked={f.federal_ensino} />
                <span>Somente instituições federais de ensino</span>
              </label>
              <label className="check">
                <input type="checkbox" name="de" value="1" defaultChecked={f.de} />
                <span>Dedicação exclusiva</span>
              </label>
              <label className="check">
                <input type="checkbox" name="confirmados" value="1" defaultChecked={f.confirmados} />
                <span>Somente confirmados na fonte oficial</span>
              </label>
              <button className="btn btn-small" type="submit">
                Aplicar filtros
              </button>
            </div>
            <details className="opp-map">
              <summary>Mapa por estado</summary>
              <UfMap counts={counts} selected={f.uf} makeHref={(uf) => href({ uf }, ["pagina", "uf"])} />
            </details>
          </details>
        </form>

        <div className="quick" role="group" aria-label="Filtros rápidos">
          {QUICK.map(([k, label]) => (
            <Link key={k} href={toggle(k)} scroll={false} aria-current={f.rapido.includes(k) ? "true" : undefined}>
              {label}
              {f.rapido.includes(k) ? <span className="visually-hidden"> (ativo, selecione para remover)</span> : null}
            </Link>
          ))}
        </div>

        <section aria-labelledby="resultados">
          <h2 id="resultados" className="visually-hidden">
            {tabName}
          </h2>
          <div className="result-bar">
            <p className="small" role="status">
              {rows.length === 1 ? "1 cargo" : `${nf(rows.length)} cargos`} em {editais === 1 ? "1 edital" : `${nf(editais)} editais`}
              {f.uf.length ? `, ${f.uf.map((u) => UF_NAME[u] ?? u).join(", ")}` : ""}.{" "}
              {filtered && <Link href={f.aba === "todos" ? "/concursos" : `/concursos?aba=${f.aba}`}>Limpar filtros</Link>}
            </p>
            <div className="btn-row">
              <StoredIdsLink storeKey={LS.comparar} href="/concursos/comparar" label="Comparar selecionados" />
              <span className="seg" role="group" aria-label="Visualização">
                <Link href={href({ vista: null })} scroll={false} aria-current={table ? undefined : "true"}>
                  Lista
                </Link>
                <Link href={href({ vista: "tabela" })} scroll={false} aria-current={table ? "true" : undefined}>
                  Tabela
                </Link>
              </span>
              <a className="btn btn-quiet btn-small" href={`/api/concursos?formato=csv&${exportQs}`}>
                Exportar CSV
              </a>
              <a className="btn btn-quiet btn-small" href={`/api/concursos?formato=xlsx&${exportQs}`}>
                Excel
              </a>
              <a className="btn btn-quiet btn-small" href={`/api/concursos?formato=pdf&${exportQs}`}>
                PDF
              </a>
              <a className="btn btn-quiet btn-small" href="/api/calendario/ics?cat=concursos">
                Prazos em .ics
              </a>
            </div>
          </div>
          {f.aba === "previstos" ? null : rows.length === 0 ? (
            <Empty>
              Nenhuma oportunidade com esses critérios. {filtered ? <Link href="/concursos">Ver todas as oportunidades</Link> : "Os editais são publicados depois da conferência na fonte oficial."}
            </Empty>
          ) : table ? (
            <OpportunityTable items={shown} />
          ) : (
            <OpportunityList items={shown} />
          )}
          <Pagination page={page} pages={pages} makeHref={(p) => href({ pagina: String(p) }, [])} />
        </section>

        {(f.aba === "previstos" || (f.aba === "todos" && page === 1)) && <ForecastSection items={forecasts} />}

        <p className="small">
          {status.lastSuccessAt ? `Última consulta automática bem-sucedida: ${formatDateTime(status.lastSuccessAt)}. ` : "A consulta automática ainda não foi executada. "}
          {status.active} fontes monitoradas. <Link href="/concursos/como-funciona">Ver fontes e situação de cada uma</Link>.
        </p>
        <CompatNote />
        <Disclaimer />
      </div>
    </>
  );
}
