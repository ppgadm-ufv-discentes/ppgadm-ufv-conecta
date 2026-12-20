import Link from "next/link";
import { COMPAT_LEVELS, NATURES, STAGES, UF_NAME, UFS, UNCONFIRMED_STAGES } from "@/lib/concursos/catalog";

export const brl = (n: number | null | undefined) => (n == null ? null : `R$ ${n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);

export function salaryRange(min: number | null, max: number | null) {
  if (min == null && max == null) return null;
  if (min != null && max != null && max !== min) return `${brl(min)} a ${brl(max)}`;
  return brl(min ?? max);
}

const LEVEL_CLASS: Record<string, string> = { compativel: "tag-ok", possivel: "tag-review", incompativel: "tag-closed" };

export function CompatTag({ level }: { level: string | null | undefined }) {
  if (!level) return <span className="muted small">Sem relação identificada</span>;
  return <span className={`tag ${LEVEL_CLASS[level] ?? ""}`}>{COMPAT_LEVELS[level] ?? level}</span>;
}

export function StageTag({ stage, confirmed }: { stage: string; confirmed: boolean }) {
  const cls = stage === "edital_publicado" ? "tag-ok" : UNCONFIRMED_STAGES.has(stage) ? "tag-review" : "tag-closed";
  return (
    <>
      <span className={`tag ${cls}`}>{STAGES[stage] ?? stage}</span>
      {!confirmed && <span className="tag tag-review">Não confirmado no edital oficial</span>}
    </>
  );
}

export function natureLabel(n: string) {
  return NATURES[n] ?? n;
}

/** Disposição esquemática das UFs em grade (cada célula = uma unidade da federação). */
export const UF_TILES: Record<string, [number, number]> = {
  RR: [2, 0], AP: [4, 0],
  AM: [1, 1], PA: [3, 1], MA: [4, 1], CE: [5, 1], RN: [6, 1],
  AC: [0, 2], RO: [1, 2], TO: [3, 2], PI: [4, 2], PE: [5, 2], PB: [6, 2],
  MT: [2, 3], GO: [3, 3], BA: [4, 3], SE: [5, 3], AL: [6, 3],
  MS: [2, 4], DF: [3, 4], MG: [4, 4], ES: [5, 4],
  SP: [3, 5], RJ: [4, 5],
  PR: [3, 6],
  SC: [3, 7],
  RS: [3, 8],
};

/** Mapa do Brasil em grade de UFs: cada estado é um link que aplica o filtro. */
export function UfMap({ counts, selected, makeHref }: { counts: Record<string, number>; selected: string[]; makeHref: (uf: string | null) => string }) {
  const max = Math.max(1, ...Object.values(counts));
  return (
    <figure className="uf-map" aria-labelledby="uf-map-cap">
      <figcaption id="uf-map-cap" className="small muted">
        Mapa esquemático por estado: selecione uma UF para filtrar. Os números indicam as oportunidades da lista atual.
      </figcaption>
      <ul className="uf-grid">
        {UFS.map((u) => {
          const [x, y] = UF_TILES[u.uf];
          const n = counts[u.uf] ?? 0;
          const lvl = n === 0 ? 0 : n / max > 0.66 ? 3 : n / max > 0.33 ? 2 : 1;
          const on = selected.includes(u.uf);
          return (
            <li key={u.uf} style={{ gridColumn: x + 1, gridRow: y + 1 }}>
              <Link href={makeHref(on ? null : u.uf)} className={`uf-tile uf-l${lvl}${on ? " uf-on" : ""}`} aria-current={on ? "true" : undefined} title={`${UF_NAME[u.uf]}: ${n} oportunidade(s)`}>
                <span className="uf-code">{u.uf}</span>
                <span className="uf-n">{n}</span>
                <span className="visually-hidden">
                  {" "}
                  — {UF_NAME[u.uf]}, {n} oportunidade(s){on ? ", selecionado" : ""}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </figure>
  );
}

/** Aviso institucional do módulo. */
export function Disclaimer() {
  return (
    <p className="notice small">
      As informações disponibilizadas possuem caráter informativo. Recomenda-se a consulta ao edital e às respectivas retificações nos canais oficiais da instituição organizadora. O PPGADM UFV Conecta é
      uma iniciativa da representação discente e não constitui canal oficial da Universidade Federal de Viçosa.
    </p>
  );
}

export function CompatNote() {
  return (
    <p className="small muted">
      A análise de compatibilidade é automática e informativa: compara os requisitos de formação encontrados no texto do edital com o perfil escolhido. Ela não substitui a leitura do edital oficial,
      que é o único documento válido para inscrição. Itens marcados como "não confirmado" foram descobertos em sites agregadores ou em trechos de diários oficiais e ainda não tiveram o edital
      conferido pela equipe.
    </p>
  );
}
