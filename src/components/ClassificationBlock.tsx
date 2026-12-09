import Link from "next/link";
import type { ClassificationEvidence } from "@/db/schema";
import { INDICATOR_BASES, LEVELS } from "@/lib/catalog";
import { formatDateIso, formatDateTime } from "@/lib/dates";
import type { Classification } from "@/lib/queries";
import { Ext, LevelTag } from "./ui";

type Ruleset = { name: string; cycle: string; area: string; documentTitle: string; documentUrl: string | null; documentDate: string | null } | null;

function baseName(b: string) {
  return INDICATOR_BASES[b]?.name ?? b;
}

/**
 * Classificação ESTIMADA com evidências rastreáveis (indicador decisivo, ano, fonte, link, data).
 * Nunca é apresentada como classificação oficial.
 */
export function ClassificationBlock({ classification, ruleset, legacy }: { classification: Classification | null; ruleset: Ruleset; legacy?: { value: string | null; category: string | null; referenceYear: number | null; sourceUrl: string | null; notes?: string | null }[] }) {
  const level = classification?.level ?? "NC";
  const info = LEVELS[level] ?? LEVELS.NC;
  const decisive = classification?.decisive as ClassificationEvidence | null | undefined;
  return (
    <section className="section" aria-labelledby="classificacao">
      <h2 id="classificacao">Classificação estimada do periódico</h2>
      <div className="notice">
        <p>
          <strong>Estimativa — não é a classificação oficial da CAPES.</strong> Calculada automaticamente com as regras de{" "}
          {ruleset ? (
            <>
              <strong>{ruleset.area}</strong>, {ruleset.cycle} ({ruleset.documentUrl ? <Ext href={ruleset.documentUrl}>{ruleset.documentTitle}</Ext> : ruleset.documentTitle}
              {ruleset.documentDate ? `, ${formatDateIso(ruleset.documentDate)}` : ""})
            </>
          ) : (
            "regras ainda não cadastradas"
          )}
          , a partir das listas importadas (a fonte de cada valor aparece abaixo). <Link href="/oportunidades/classificacao">Como calculamos</Link>.
        </p>
      </div>
      <dl className="dl-grid">
        <dt>Classificação estimada (2025–2028)</dt>
        <dd>
          <LevelTag level={level} withLabel />
        </dd>
        <dt>Pontuação correspondente</dt>
        <dd>{info.points != null ? `${info.points} pontos` : <span className="muted">Não se aplica</span>}</dd>
        <dt>Indicador utilizado</dt>
        <dd>
          {decisive ? (
            <>
              {baseName(decisive.base)}: <strong>{decisive.value}</strong>
              {decisive.note ? <span className="small muted"> — {decisive.note}</span> : null}
            </>
          ) : (
            <span className="muted">Não localizado nas listas importadas</span>
          )}
        </dd>
        <dt>Ano de referência do indicador</dt>
        <dd>{decisive?.referenceYear ?? <span className="muted">Não informado</span>}</dd>
        <dt>Fonte consultada</dt>
        <dd>
          {decisive ? (
            <>
              {baseName(decisive.base)}
              {decisive.sourceUrl?.includes("periodicos-adm.com") ? " — valor obtido na compilação do Periódicos-ADM" : null}
            </>
          ) : (
            <span className="muted">Não localizado</span>
          )}
        </dd>
        <dt>Link para verificação</dt>
        <dd>
          <Ext href={decisive?.sourceUrl ?? (decisive ? INDICATOR_BASES[decisive.base]?.officialUrl : null)} />
        </dd>
        <dt>Última atualização</dt>
        <dd>
          {classification ? (
            <>
              Cálculo em {formatDateTime(classification.computedAt)}
              {decisive?.importedAt ? <>; lista importada em {formatDateTime(new Date(decisive.importedAt))}</> : null}
            </>
          ) : (
            <span className="muted">Não calculada</span>
          )}
        </dd>
      </dl>
      {classification && (classification.candidates as ClassificationEvidence[]).length > 1 && (
        <details className="box">
          <summary>Todos os indicadores considerados ({(classification.candidates as ClassificationEvidence[]).length})</summary>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Base</th>
                  <th>Valor</th>
                  <th>Estrato resultante</th>
                  <th>Ano</th>
                  <th>Fonte</th>
                </tr>
              </thead>
              <tbody>
                {(classification.candidates as ClassificationEvidence[]).map((c, i) => (
                  <tr key={i}>
                    <td>{baseName(c.base)}</td>
                    <td>{c.value}</td>
                    <td>{c.level ? <LevelTag level={c.level} /> : <span className="muted">sem estrato{c.note ? ` (${c.note})` : ""}</span>}</td>
                    <td>{c.referenceYear ?? "—"}</td>
                    <td>
                      <Ext href={c.sourceUrl}>link</Ext>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="small muted">Pela regra da Área 27, vale o melhor estrato entre os indicadores disponíveis.</p>
        </details>
      )}
      {legacy && legacy.length > 0 && (
        <>
          <h3>Qualis Periódicos de ciclos anteriores (somente referência)</h3>
          <p className="small muted">Exibido separadamente, sem qualquer equivalência com os estratos MB/B/R/F do ciclo 2025–2028.</p>
          <ul>
            {legacy.map((q, i) => (
              <li key={i}>
                <strong>{q.value}</strong>
                {q.category ? ` — ${q.category}` : ""}
                {q.referenceYear ? ` — ano de referência ${q.referenceYear}` : ""}
                {q.notes ? ` — ${q.notes}` : ""} {q.sourceUrl && <Ext href={q.sourceUrl}>(fonte)</Ext>}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
