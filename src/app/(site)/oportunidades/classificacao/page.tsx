import Link from "next/link";
import { Ext, Notice, PageHeader } from "@/components/ui";
import { INDICATOR_BASES } from "@/lib/catalog";
import { parseRules, type Rules } from "@/lib/classification/rules";
import { formatDateIso, formatDateTime } from "@/lib/dates";
import { getRulesetHistory, listEvaluationCriteria, listIndicatorImports } from "@/lib/queries";

export const metadata = {
  title: "Como a classificação estimada é calculada",
  description: "Regras da Área 27 da CAPES (quadriênio 2025–2028) usadas para estimar o estrato MB, B, R ou F de periódicos, com fontes e listas importadas.",
};

export default async function ClassificationRulesPage() {
  const [history, imports, criteria] = await Promise.all([getRulesetHistory(), listIndicatorImports(), listEvaluationCriteria()]);
  const active = history.find((r) => r.active) ?? null;
  let rules: Rules | null = null;
  try {
    rules = active ? parseRules(active.rules) : null;
  } catch {
    rules = null;
  }
  const activeImports = imports.filter((i) => i.status === "ativo");

  return (
    <>
      <PageHeader
        title="Como a classificação estimada é calculada"
        crumbs={[{ href: "/oportunidades", label: "Oportunidades científicas" }, { label: "Regras da classificação" }]}
        lead="O portal estima o estrato de cada periódico (MB, B, R ou F) aplicando as regras publicadas pela CAPES para a Área 27 às listas importadas. A estimativa não substitui a avaliação oficial."
      />
      <div className="container prose-wide">
        <Notice kind="warn">
          <p>
            <strong>Estimativa, não classificação oficial.</strong> A partir do quadriênio 2025–2028, a Área 27 avalia <em>artigos</em>, não periódicos. O estrato mostrado aqui indica como um artigo
            publicado no periódico tende a ser classificado pela regra vigente, segundo as listas importadas e o ano de referência indicado. Confira sempre o documento oficial.
          </p>
        </Notice>

        <section className="section" aria-labelledby="regra-vigente">
          <h2 id="regra-vigente">Regra vigente</h2>
          {active ? (
            <dl className="dl-grid">
              <dt>Área de avaliação</dt>
              <dd>{active.area}</dd>
              <dt>Ciclo</dt>
              <dd>{active.cycle}</dd>
              <dt>Documento de referência</dt>
              <dd>
                {active.documentUrl ? <Ext href={active.documentUrl}>{active.documentTitle}</Ext> : active.documentTitle}
                {active.documentDate ? ` — ${formatDateIso(active.documentDate)}` : ""}
              </dd>
              <dt>Trechos utilizados</dt>
              <dd>{active.pageRef ?? <span className="muted">Não informado</span>}</dd>
              <dt>Versão das regras no portal</dt>
              <dd>
                {active.name} (cadastrada em {formatDateTime(active.createdAt, { time: false })})
              </dd>
            </dl>
          ) : (
            <p className="muted">Nenhuma regra ativa cadastrada.</p>
          )}
        </section>

        {rules && (
          <>
            <section className="section" aria-labelledby="estratos">
              <h2 id="estratos">Estratos e pontuação</h2>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">Estrato</th>
                      <th scope="col">Descrição</th>
                      <th scope="col">Pontos</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rules.levels.map((l) => (
                      <tr key={l.code}>
                        <td>
                          <span className={`level level-${l.code}`}>{l.code}</span>
                        </td>
                        <td>{l.label}</td>
                        <td>{l.points}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="small muted">Periódicos sem indicador nas listas importadas aparecem como “sem classificação verificada” (s/c). Isso não significa que o periódico seja fraco: apenas que não há evidência importada.</p>
            </section>

            <section className="section" aria-labelledby="bases">
              <h2 id="bases">Indicadores por base</h2>
              <p>Vale o <strong>melhor estrato</strong> obtido entre as bases habilitadas.</p>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">Base</th>
                      <th scope="col">MB</th>
                      <th scope="col">B</th>
                      <th scope="col">R</th>
                      <th scope="col">F</th>
                      <th scope="col">Situação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rules.bases.map((b) => {
                      const cell = (lvl: string) => {
                        if (b.type === "categorical") {
                          const vals = Object.entries(b.map)
                            .filter(([, v]) => v === lvl)
                            .map(([k]) => k);
                          return vals.length ? vals.join(", ") : "—";
                        }
                        const bands = b.bands.filter((x) => x.level === lvl);
                        return bands.length ? bands.map((x) => `${x.label ?? `${x.fromPct}–${x.toPct}%`}${x.requiresScielo ? " (com SciELO)" : ""}`).join("; ") : "—";
                      };
                      return (
                        <tr key={b.key}>
                          <th scope="row" style={{ textAlign: "left" }}>
                            {b.label}
                          </th>
                          <td>{cell("MB")}</td>
                          <td>{cell("B")}</td>
                          <td>{cell("R")}</td>
                          <td>{cell("F")}</td>
                          <td>{b.enabled ? "Considerada" : "Desativada"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            {rules.bases
              .filter((b) => b.type === "percentile_bands")
              .map((b) =>
                b.type === "percentile_bands" ? (
                  <section className="section" key={b.key} aria-labelledby={`faixas-${b.key}`}>
                    <h2 id={`faixas-${b.key}`}>Faixas do {b.key}</h2>
                    <p>
                      Indicador: <strong>{b.metric}</strong>. Os periódicos da lista importada são ordenados do maior para o menor valor; a posição percentual define a faixa.
                    </p>
                    <div className="table-wrap">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th scope="col">Faixa</th>
                            <th scope="col">Posição</th>
                            <th scope="col">Estrato</th>
                            <th scope="col">Sem SciELO Brasil</th>
                          </tr>
                        </thead>
                        <tbody>
                          {b.bands.map((x, i) => (
                            <tr key={i}>
                              <td>{x.label ?? "—"}</td>
                              <td>
                                {x.fromPct}% a {x.toPct}%
                              </td>
                              <td>{x.level ? <span className={`level level-${x.level}`}>{x.level}</span> : "sem estrato"}</td>
                              <td>{x.requiresScielo ? (x.levelWithoutScielo ? <span className={`level level-${x.levelWithoutScielo}`}>{x.levelWithoutScielo}</span> : "sem estrato") : "igual"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                ) : null,
              )}

            <section className="section" aria-labelledby="scielo">
              <h2 id="scielo">Ajuste SciELO Brasil</h2>
              {rules.scieloAdjustment.enabled ? (
                <p>
                  Periódicos presentes na SciELO Brasil sobem {rules.scieloAdjustment.steps} estrato(s), limitado ao estrato <strong>{rules.scieloAdjustment.cap}</strong>.{" "}
                  {rules.scieloAdjustment.scope === "spell_only"
                    ? `O ajuste se aplica somente ao estrato obtido pelo ${rules.scieloAdjustment.spellBaseKey}.`
                    : "O ajuste se aplica ao estrato obtido em qualquer base."}
                </p>
              ) : (
                <p>Ajuste desativado nesta versão das regras.</p>
              )}
            </section>
          </>
        )}

        {active?.interpretationNotes && (
          <section className="section" aria-labelledby="leituras">
            <h2 id="leituras">Leituras adotadas e limitações</h2>
            <ul>
              {active.interpretationNotes
                .split("\n")
                .filter(Boolean)
                .map((l, i) => (
                  <li key={i}>{l.replace(/^\d+\.\s*/, "")}</li>
                ))}
            </ul>
          </section>
        )}

        <section className="section" aria-labelledby="listas">
          <h2 id="listas">Listas oficiais importadas</h2>
          <p>
            As listas são importadas pela equipe a partir dos arquivos publicados por cada instituição. Sem uma lista importada, o portal não atribui estrato por aquela base.
          </p>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Base</th>
                  <th scope="col">Situação</th>
                  <th scope="col">Ano de referência</th>
                  <th scope="col">Registros</th>
                  <th scope="col">Periódicos vinculados</th>
                  <th scope="col">Importada em</th>
                  <th scope="col">Fonte oficial</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(INDICATOR_BASES).map(([key, info]) => {
                  const imp = activeImports.find((i) => i.base === key);
                  return (
                    <tr key={key}>
                      <th scope="row" style={{ textAlign: "left" }}>
                        {info.name}
                      </th>
                      <td>{imp ? "Importada" : <span className="muted">Ainda não importada</span>}</td>
                      <td>{imp?.referenceYear ?? "—"}</td>
                      <td>{imp?.rowCount ?? "—"}</td>
                      <td>{imp?.matchedCount ?? "—"}</td>
                      <td>{imp ? formatDateTime(imp.importedAt, { time: false }) : "—"}</td>
                      <td>
                        <Ext href={imp?.sourceUrl || info.officialUrl}>site oficial</Ext>
                        <br />
                        <span className="small muted">{info.note}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {criteria.length > 0 && (
          <section className="section" aria-labelledby="criterios">
            <h2 id="criterios">Outros critérios registrados</h2>
            <p className="small muted">Critérios adicionais da CAPES mantidos em campos próprios, sem conversão para os estratos acima.</p>
            <ul>
              {criteria.map((c) => (
                <li key={c.id}>
                  <strong>{c.label}</strong>
                  {c.cycle ? ` (${c.cycle})` : ""}
                  {c.description ? ` — ${c.description}` : ""} {c.sourceUrl && <Ext href={c.sourceUrl}>fonte</Ext>}
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="section" aria-labelledby="complementar">
          <h2 id="complementar">Fontes complementares</h2>
          <p>
            O <Ext href="https://periodicos-adm.com/">Periódicos-ADM</Ext> (Nadia C. Moreira e Octavio Locatelli, FUCAPE) é usado como fonte complementar. Dele vêm o catálogo de periódicos da
            área e os valores de ABDC, ABS/AJG, JCR e SPELL (faixa), além da presença na SciELO dos periódicos do SPELL. O portal não copia a nota do site: aplica as regras acima a esses
            valores. O SJR vem da planilha oficial do SCImago. Quando a lista oficial de uma base for importada, ela substitui a compilação automaticamente. Confira o valor na lista oficial
            antes de usá-lo em relatórios.
          </p>
          <p>
            Classificações do antigo Qualis Periódicos (A1 a C) aparecem separadamente nas páginas dos periódicos, quando importadas, e <strong>não têm equivalência</strong> com os estratos MB, B, R e F.
          </p>
        </section>

        {history.length > 1 && (
          <section className="section" aria-labelledby="historico">
            <h2 id="historico">Histórico de versões das regras</h2>
            <ul className="item-list">
              {history.map((r) => (
                <li key={r.id}>
                  <p className="item-title">
                    {r.name} {r.active ? <span className="tag tag-ok">Vigente</span> : <span className="tag tag-closed">Anterior</span>}
                  </p>
                  <p className="item-meta">
                    <span>{r.cycle}</span>
                    <span>Cadastrada em {formatDateTime(r.createdAt, { time: false })}</span>
                  </p>
                </li>
              ))}
            </ul>
          </section>
        )}

        <p>
          <Link href="/oportunidades/periodicos">Ver os periódicos com estrato estimado</Link>
        </p>
      </div>
    </>
  );
}
