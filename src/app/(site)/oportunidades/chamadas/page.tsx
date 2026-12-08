import Link from "next/link";
import { CallList } from "@/components/CallList";
import { Empty, PageHeader, Pagination } from "@/components/ui";
import { APC_STATUS, CALL_TYPES, LANGUAGE_NAMES, LEVELS, THEMATIC_AREAS } from "@/lib/catalog";
import { callFacetValues, getLines, INDEX_LABEL, searchCalls, type CallFilters } from "@/lib/queries";

export const metadata = { title: "Chamadas de artigos", description: "Chamadas abertas de periódicos com filtros por área, linha de pesquisa, classificação estimada, idioma, prazo, indexação e taxas." };

type SP = Promise<Record<string, string | string[] | undefined>>;
const PER_PAGE = 20;

export default async function CallsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : Array.isArray(sp[k]) ? (sp[k] as string[])[0] : undefined) || undefined;
  const many = (k: string) => (Array.isArray(sp[k]) ? (sp[k] as string[]) : typeof sp[k] === "string" ? [sp[k] as string] : []);
  const filters: CallFilters = {
    q: one("q"),
    area: one("area"),
    linha: one("linha"),
    nivel: many("nivel").filter((n) => LEVELS[n]),
    escopo: one("escopo"),
    idioma: one("idioma"),
    prazo: one("prazo"),
    indexacao: one("indexacao"),
    taxa: one("taxa"),
    tipo: one("tipo"),
    ano: one("ano"),
    periodico: one("periodico"),
    status: (one("status") as CallFilters["status"]) ?? "confirmadas",
    ordem: (one("ordem") as CallFilters["ordem"]) ?? "prazo",
    fluxo: (one("fluxo") as CallFilters["fluxo"]) ?? (one("tipo") === "fluxo_continuo" ? "somente" : "incluir"),
  };
  const [rows, lines, facets] = await Promise.all([searchCalls(filters), getLines(), callFacetValues()]);
  const page = Math.max(1, Number(one("pagina") ?? 1) || 1);
  const pages = Math.max(1, Math.ceil(rows.length / PER_PAGE));
  const shown = rows.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const qs = (extra: Record<string, string>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) {
      if (k === "pagina") continue;
      for (const x of Array.isArray(v) ? v : v ? [v] : []) p.append(k, x);
    }
    for (const [k, v] of Object.entries(extra)) p.set(k, v);
    return `/oportunidades/chamadas?${p}`;
  };
  const title = filters.fluxo === "somente" ? "Chamadas em fluxo contínuo" : "Chamadas de artigos";

  return (
    <>
      <PageHeader
        title={title}
        crumbs={[{ href: "/oportunidades", label: "Oportunidades científicas" }, { label: title }]}
        lead="Use os filtros para encontrar chamadas por área, linha de pesquisa, classificação estimada (Área 27), idioma, prazo, indexação e cobrança de taxas."
      />
      <div className="container layout-sidebar-left">
        <form className="filters" method="get" aria-label="Filtros de chamadas">
          <h2>Filtros</h2>
          <div className="field">
            <label htmlFor="f-q">Palavra-chave</label>
            <input id="f-q" name="q" type="search" defaultValue={filters.q ?? ""} />
          </div>
          <div className="field">
            <label htmlFor="f-area">Área temática</label>
            <select id="f-area" name="area" defaultValue={filters.area ?? ""}>
              <option value="">Todas</option>
              {THEMATIC_AREAS.map((a) => (
                <option key={a.slug} value={a.slug}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="f-linha">Linha de pesquisa do PPGADM</label>
            <select id="f-linha" name="linha" defaultValue={filters.linha ?? ""}>
              <option value="">Todas</option>
              {lines.map((l) => (
                <option key={l.slug} value={l.slug}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>
          <fieldset>
            <legend>Classificação estimada (Área 27)</legend>
            {Object.entries(LEVELS).map(([k, v]) => (
              <label key={k} className="check">
                <input type="checkbox" name="nivel" value={k} defaultChecked={filters.nivel?.includes(k)} />
                <span>
                  {k === "NC" ? v.label : `${k} — ${v.label} (${v.points} pts)`}
                </span>
              </label>
            ))}
          </fieldset>
          <div className="field">
            <label htmlFor="f-escopo">Abrangência</label>
            <select id="f-escopo" name="escopo" defaultValue={filters.escopo ?? ""}>
              <option value="">Nacional e internacional</option>
              <option value="nacional">Nacional</option>
              <option value="internacional">Internacional</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="f-idioma">Idioma</label>
            <select id="f-idioma" name="idioma" defaultValue={filters.idioma ?? ""}>
              <option value="">Todos</option>
              {facets.languages.map((l) => (
                <option key={l} value={l}>
                  {LANGUAGE_NAMES[l] ?? l}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="f-prazo">Prazo de submissão</label>
            <select id="f-prazo" name="prazo" defaultValue={filters.prazo ?? ""}>
              <option value="">Qualquer prazo</option>
              <option value="7">Próximos 7 dias</option>
              <option value="15">Próximos 15 dias</option>
              <option value="30">Próximos 30 dias</option>
              <option value="90">Próximos 90 dias</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="f-index">Indexação</label>
            <select id="f-index" name="indexacao" defaultValue={filters.indexacao ?? ""}>
              <option value="">Qualquer</option>
              {["SCIELO", "SPELL", "DOAJ", "SJR", "JCR", "ABDC", "AJG"].map((b) => (
                <option key={b} value={b}>
                  {INDEX_LABEL[b]}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="f-taxa">Taxas de publicação</label>
            <select id="f-taxa" name="taxa" defaultValue={filters.taxa ?? ""}>
              <option value="">Indiferente</option>
              {Object.entries(APC_STATUS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="f-tipo">Tipo de chamada</label>
            <select id="f-tipo" name="tipo" defaultValue={filters.tipo ?? ""}>
              <option value="">Todos</option>
              {Object.entries(CALL_TYPES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="f-ano">Ano de publicação previsto</label>
            <select id="f-ano" name="ano" defaultValue={filters.ano ?? ""}>
              <option value="">Qualquer</option>
              {facets.years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="f-fluxo">Fluxo contínuo</label>
            <select id="f-fluxo" name="fluxo" defaultValue={filters.fluxo}>
              <option value="incluir">Incluir</option>
              <option value="excluir">Excluir</option>
              <option value="somente">Somente fluxo contínuo</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="f-status">Situação</label>
            <select id="f-status" name="status" defaultValue={filters.status}>
              <option value="confirmadas">Somente confirmadas</option>
              <option value="todas">Incluir em verificação</option>
              <option value="encerradas">Encerradas (histórico)</option>
            </select>
          </div>
          <input type="hidden" name="ordem" value={filters.ordem} />
          <div className="btn-row">
            <button className="btn btn-small" type="submit">
              Aplicar filtros
            </button>
            <Link className="btn btn-quiet btn-small" href="/oportunidades/chamadas">
              Limpar
            </Link>
          </div>
        </form>

        <div>
          <div className="result-bar">
            <p style={{ margin: 0 }} role="status">
              <strong>{rows.length}</strong> chamada(s) encontrada(s)
            </p>
            <form method="get">
              {Object.entries(sp)
                .filter(([k]) => k !== "ordem" && k !== "pagina")
                .flatMap(([k, v]) => (Array.isArray(v) ? v : v ? [v] : []).map((x, i) => <input key={`${k}${i}`} type="hidden" name={k} value={x} />))}
              <label htmlFor="ordem" className="small">
                Ordenar por
              </label>
              <select id="ordem" name="ordem" defaultValue={filters.ordem}>
                <option value="prazo">Prazo (mais próximo)</option>
                <option value="cadastro">Data de cadastro (mais recente)</option>
                <option value="classificacao">Classificação estimada</option>
                <option value="relevancia">Relevância temática para o PPGADM</option>
              </select>
              <button className="btn btn-quiet btn-small" type="submit">
                Ordenar
              </button>
            </form>
          </div>
          {filters.status === "todas" && (
            <p className="notice notice-warn small">Chamadas “em verificação” foram encontradas automaticamente, mas ainda não têm origem, prazo ou existência confirmados. Confira no link oficial.</p>
          )}
          {shown.length ? <CallList rows={shown} showStatus /> : <Empty>Nenhuma chamada corresponde aos filtros selecionados.</Empty>}
          <Pagination page={page} pages={pages} makeHref={(p) => qs({ pagina: String(p) })} />
        </div>
      </div>
    </>
  );
}
