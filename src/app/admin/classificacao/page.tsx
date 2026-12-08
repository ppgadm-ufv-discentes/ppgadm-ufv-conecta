import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { indicatorImports, journalClassifications, journals, rulesets, users } from "@/db/schema";
import { ConfirmSubmit } from "@/components/admin/ConfirmSubmit";
import { IndicatorImporter } from "@/components/admin/IndicatorImporter";
import { RulesetForm } from "@/components/admin/RulesetForm";
import { can } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";
import { INDICATOR_BASES, LEVELS } from "@/lib/catalog";
import { AREA27_2025_2028_RULES, AREA27_RULESET_META } from "@/lib/classification/rules";
import { getActiveRuleset } from "@/lib/classification/service";
import { formatDateIso, formatDateTime } from "@/lib/dates";
import { activateRulesetAction, deleteImportAction, recomputeAction } from "./actions";

export const metadata = { title: "Classificação e listas" };

const OK_MSG: Record<string, string> = {
  "regra-salva": "Nova versão das regras salva (inativa).",
  "regra-ativada": "Versão ativada. As classificações estão sendo recalculadas em segundo plano.",
  recalculando: "Recálculo iniciado em segundo plano.",
  "lista-excluida": "Importação excluída.",
};
const IMPORT_STATUS: Record<string, string> = { ativo: "Em uso", substituido: "Substituída", importando: "Interrompida" };

export default async function ClassificationAdminPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const canRules = can(user.role, "rules.manage");
  const canImport = can(user.role, "indicators.import");
  if (!canRules && !canImport) return <p className="notice notice-error">Seu perfil não tem acesso a esta área.</p>;
  const sp = await searchParams;
  const active = await getActiveRuleset();
  const versions = await db
    .select({ r: rulesets, author: users.name })
    .from(rulesets)
    .leftJoin(users, eq(users.id, rulesets.createdBy))
    .orderBy(desc(rulesets.id));
  const imports = await db
    .select({ i: indicatorImports, author: users.name })
    .from(indicatorImports)
    .leftJoin(users, eq(users.id, indicatorImports.importedBy))
    .orderBy(desc(indicatorImports.id))
    .limit(60);
  const dist = active
    ? await db
        .select({ level: journalClassifications.level, n: sql<number>`count(*)::int` })
        .from(journalClassifications)
        .where(eq(journalClassifications.rulesetId, active.id))
        .groupBy(journalClassifications.level)
    : [];
  const [{ total }] = await db.select({ total: sql<number>`count(*)::int` }).from(journals);
  const base = active ?? { ...AREA27_RULESET_META, rules: AREA27_2025_2028_RULES };
  const formValues = {
    name: `${base.name} (revisão)`,
    cycle: base.cycle,
    area: base.area,
    documentTitle: base.documentTitle,
    documentUrl: base.documentUrl ?? "",
    documentDate: base.documentDate ?? "",
    pageRef: base.pageRef ?? "",
    interpretationNotes: base.interpretationNotes ?? "",
    rules: JSON.stringify(base.rules, null, 2),
  };

  return (
    <>
      <h1>Classificação estimada e listas de referência</h1>
      <p className="small muted">
        A classificação exibida no portal é uma estimativa calculada a partir das listas importadas e da versão ativa das regras. Ela não substitui a avaliação oficial da CAPES.{" "}
        <Link href="/oportunidades/classificacao">Ver a página pública de metodologia</Link>.
      </p>
      {sp.ok && <p className="notice notice-ok">{OK_MSG[sp.ok] ?? "Feito."}</p>}
      {sp.erro === "ativa" && <p className="notice notice-error">A lista em uso não pode ser excluída; importe uma nova lista da mesma base para substituí-la.</p>}

      <section className="section">
        <h2>Situação atual</h2>
        <ul className="kpi-row">
          <li>
            <strong>{total}</strong> periódicos cadastrados
          </li>
          {["MB", "B", "R", "F", "NC"].map((lv) => (
            <li key={lv}>
              <strong>{dist.find((d) => d.level === lv || (lv === "NC" && d.level == null))?.n ?? 0}</strong> {LEVELS[lv]?.label ?? lv}
            </li>
          ))}
        </ul>
        <p className="small">
          Regras em uso: <strong>{active ? `${active.name} (versão #${active.id})` : "nenhuma (será criada a versão padrão da Área 27 no primeiro cálculo)"}</strong>
        </p>
        {canImport && (
          <form action={recomputeAction}>
            <button className="btn btn-quiet btn-small" type="submit">
              Recalcular todas as classificações
            </button>
          </form>
        )}
      </section>

      {canImport && (
        <section className="section" id="importar">
          <h2>Importar lista de referência</h2>
          <p className="small muted">
            Baixe a lista no site oficial de cada base (respeitando os termos de uso) e importe o arquivo aqui. Os dados são vinculados aos periódicos por ISSN e, na falta dele, pelo título exato.
          </p>
          <IndicatorImporter bases={INDICATOR_BASES} />
        </section>
      )}

      <section className="section" id="listas">
        <h2>Listas importadas</h2>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Base</th>
                <th scope="col">Ano</th>
                <th scope="col">Arquivo</th>
                <th scope="col">Linhas</th>
                <th scope="col">Vinculadas</th>
                <th scope="col">Importada em</th>
                <th scope="col">Situação</th>
                <th scope="col">
                  <span className="visually-hidden">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {imports.map(({ i, author }) => (
                <tr key={i.id}>
                  <td>{i.base}</td>
                  <td>{i.referenceYear ?? "—"}</td>
                  <td className="small">
                    {i.fileName ?? "—"}
                    {i.sourceUrl && (
                      <div>
                        <a href={i.sourceUrl} target="_blank" rel="noopener noreferrer">
                          origem
                        </a>
                      </div>
                    )}
                  </td>
                  <td>{i.rowCount}</td>
                  <td>{i.matchedCount}</td>
                  <td className="small">
                    {formatDateTime(i.importedAt)}
                    {author ? ` · ${author}` : ""}
                  </td>
                  <td className="small">{IMPORT_STATUS[i.status] ?? i.status}</td>
                  <td>
                    {canImport && i.status !== "ativo" && (
                      <form action={deleteImportAction}>
                        <input type="hidden" name="recordId" value={i.id} />
                        <ConfirmSubmit message={`Excluir a importação ${i.base} #${i.id} e suas ${i.rowCount} linhas?`}>Excluir</ConfirmSubmit>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {imports.length === 0 && <p className="muted">Nenhuma lista importada. Sem listas, todos os periódicos aparecem como “sem classificação verificada”.</p>}
      </section>

      <section className="section" id="regras">
        <h2>Versões das regras</h2>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Nome</th>
                <th scope="col">Documento</th>
                <th scope="col">Criada em</th>
                <th scope="col">Situação</th>
              </tr>
            </thead>
            <tbody>
              {versions.map(({ r, author }) => (
                <tr key={r.id}>
                  <td>{r.id}</td>
                  <td>{r.name}</td>
                  <td className="small">
                    {r.documentUrl ? (
                      <a href={r.documentUrl} target="_blank" rel="noopener noreferrer">
                        {r.documentTitle}
                      </a>
                    ) : (
                      r.documentTitle
                    )}
                    {r.documentDate ? ` (${formatDateIso(r.documentDate)})` : ""}
                  </td>
                  <td className="small">
                    {formatDateTime(r.createdAt)}
                    {author ? ` · ${author}` : ""}
                  </td>
                  <td>
                    {r.active ? (
                      <strong>Em uso</strong>
                    ) : canRules ? (
                      <form action={activateRulesetAction}>
                        <input type="hidden" name="recordId" value={r.id} />
                        <ConfirmSubmit className="btn btn-quiet btn-small" message="Ativar esta versão das regras e recalcular todas as classificações?">
                          Ativar
                        </ConfirmSubmit>
                      </form>
                    ) : (
                      "Inativa"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {canRules && (
          <details className="box">
            <summary>Criar nova versão das regras</summary>
            <p className="small">
              Use quando a CAPES publicar novas diretrizes ou quando a coordenação da área esclarecer um ponto de interpretação. O formulário vem preenchido com a versão em uso; versões anteriores
              continuam registradas.
            </p>
            <RulesetForm values={formValues} />
          </details>
        )}
      </section>
    </>
  );
}
