"use client";
/**
 * Perfil pessoal de formação (opcional), guardado somente neste navegador. Usado para calcular
 * "Oportunidades para meu perfil" e a compatibilidade na página de cada concurso.
 */
import Link from "next/link";
import { useMemo, useState } from "react";
import type { ConcursoEvidence, ConcursoPosition } from "@/db/schema";
import { COMPAT_LEVELS, UFS } from "@/lib/concursos/catalog";
import { compatByPosition, overallCompat, type AreaKind, type CompatProfile, type DegreeInfo } from "@/lib/concursos/compat";
import { LS, useLS } from "./LocalTools";

export type PersonalProfile = {
  graduacao: { area: AreaKind | ""; course: string; status: "concluido" | "andamento" };
  especializacao: { area: AreaKind | ""; course: string; status: "concluido" | "andamento" };
  mestrado: { area: AreaKind | ""; course: string; status: "concluido" | "andamento" };
  doutorado: { area: AreaKind | ""; course: string; status: "concluido" | "andamento" };
  medio: boolean;
  tecnico: string;
  areasPesquisa: string;
  estados: string[];
  pretensao: number | null;
  mobilidade: "qualquer" | "estado" | "regiao" | "";
  interesses: { docente: boolean; tecnico: boolean; medio: boolean; pesquisa: boolean };
};

const emptyDeg = { area: "" as const, course: "", status: "concluido" as const };
export const EMPTY_PROFILE: PersonalProfile = {
  graduacao: { ...emptyDeg },
  especializacao: { ...emptyDeg },
  mestrado: { ...emptyDeg },
  doutorado: { ...emptyDeg },
  medio: true,
  tecnico: "",
  areasPesquisa: "",
  estados: [],
  pretensao: null,
  mobilidade: "",
  interesses: { docente: true, tecnico: true, medio: false, pesquisa: true },
};

export function toCompatProfile(p: PersonalProfile): CompatProfile {
  const deg = (d: PersonalProfile["graduacao"]): DegreeInfo | null => (d.area ? { area: d.area, status: d.status, course: d.course || null } : null);
  return {
    medio: p.medio || !!p.graduacao.area,
    tecnico: p.tecnico.trim() ? { course: p.tecnico.trim() } : null,
    graduacao: deg(p.graduacao),
    especializacao: deg(p.especializacao),
    mestrado: deg(p.mestrado),
    doutorado: deg(p.doutorado),
  };
}

export function hasProfile(p: PersonalProfile) {
  return !!(p.graduacao.area || p.mestrado.area || p.doutorado.area || p.tecnico.trim() || p.especializacao.area);
}

const AREAS: [AreaKind, string][] = [
  ["administracao", "Administração"],
  ["administracao_publica", "Administração Pública / Gestão Pública / Políticas Públicas"],
  ["correlata", "Área correlata (Economia, Contabilidade, Ciências Sociais Aplicadas etc.)"],
  ["outra", "Outra área"],
];

function DegreeFields({ label, id, value, onChange }: { label: string; id: string; value: PersonalProfile["graduacao"]; onChange: (v: PersonalProfile["graduacao"]) => void }) {
  return (
    <fieldset>
      <legend>{label}</legend>
      <div className="field">
        <label htmlFor={`${id}-a`}>Área</label>
        <select id={`${id}-a`} value={value.area} onChange={(e) => onChange({ ...value, area: e.target.value as AreaKind | "" })}>
          <option value="">Não tenho / não informar</option>
          {AREAS.map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>
      {value.area && (
        <>
          <div className="field">
            <label htmlFor={`${id}-c`}>Nome do curso (opcional)</label>
            <input id={`${id}-c`} value={value.course} onChange={(e) => onChange({ ...value, course: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor={`${id}-s`}>Situação</label>
            <select id={`${id}-s`} value={value.status} onChange={(e) => onChange({ ...value, status: e.target.value as "concluido" | "andamento" })}>
              <option value="concluido">Concluído</option>
              <option value="andamento">Em andamento</option>
            </select>
          </div>
        </>
      )}
    </fieldset>
  );
}

export function ProfileForm() {
  const [stored, setStored, ready] = useLS<PersonalProfile>(LS.perfil, EMPTY_PROFILE);
  const [draft, setDraft] = useState<PersonalProfile | null>(null);
  const [saved, setSaved] = useState(false);
  if (!ready) return <p className="small muted">Carregando…</p>;
  const p = draft ?? { ...EMPTY_PROFILE, ...stored };
  const set = (v: Partial<PersonalProfile>) => {
    setDraft({ ...p, ...v });
    setSaved(false);
  };
  return (
    <form
      className="profile-form"
      onSubmit={(e) => {
        e.preventDefault();
        setStored(p);
        setSaved(true);
      }}
    >
      <p className="small muted">
        Seus dados ficam guardados somente neste navegador (armazenamento local). Eles não são enviados ao portal e não ficam visíveis para ninguém. Para apagar, use o botão “Apagar perfil”.
      </p>
      <div className="grid-2">
        <DegreeFields label="Graduação" id="pf-g" value={p.graduacao} onChange={(v) => set({ graduacao: v })} />
        <DegreeFields label="Especialização" id="pf-e" value={p.especializacao} onChange={(v) => set({ especializacao: v })} />
        <DegreeFields label="Mestrado" id="pf-m" value={p.mestrado} onChange={(v) => set({ mestrado: v })} />
        <DegreeFields label="Doutorado" id="pf-d" value={p.doutorado} onChange={(v) => set({ doutorado: v })} />
      </div>
      <fieldset>
        <legend>Outras formações</legend>
        <label className="check">
          <input type="checkbox" checked={p.medio} onChange={(e) => set({ medio: e.target.checked })} />
          <span>Ensino médio completo</span>
        </label>
        <div className="field">
          <label htmlFor="pf-t">Curso técnico (se houver)</label>
          <input id="pf-t" value={p.tecnico} onChange={(e) => set({ tecnico: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor="pf-ap">Áreas de pesquisa (opcional)</label>
          <input id="pf-ap" value={p.areasPesquisa} onChange={(e) => set({ areasPesquisa: e.target.value })} placeholder="Ex.: gestão pública, finanças, estratégia" />
        </div>
      </fieldset>
      <fieldset>
        <legend>Interesses</legend>
        {(
          [
            ["docente", "Carreira docente"],
            ["tecnico", "Carreira técnico-administrativa"],
            ["medio", "Cargos de nível médio e técnico"],
            ["pesquisa", "Pesquisa, pós-doutorado e bolsas"],
          ] as const
        ).map(([k, v]) => (
          <label key={k} className="check">
            <input type="checkbox" checked={p.interesses[k]} onChange={(e) => set({ interesses: { ...p.interesses, [k]: e.target.checked } })} />
            <span>{v}</span>
          </label>
        ))}
        <div className="field">
          <label htmlFor="pf-uf">Estados de interesse (Ctrl/Cmd para selecionar vários; nenhum = todos)</label>
          <select id="pf-uf" multiple size={6} value={p.estados} onChange={(e) => set({ estados: [...e.target.selectedOptions].map((o) => o.value) })}>
            {UFS.map((u) => (
              <option key={u.uf} value={u.uf}>
                {u.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="pf-mob">Disponibilidade para mudança</label>
          <select id="pf-mob" value={p.mobilidade} onChange={(e) => set({ mobilidade: e.target.value as PersonalProfile["mobilidade"] })}>
            <option value="">Não informar</option>
            <option value="estado">Somente nos estados escolhidos</option>
            <option value="regiao">Na mesma região</option>
            <option value="qualquer">Qualquer lugar do país</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="pf-sal">Pretensão de remuneração básica mínima (R$, opcional)</label>
          <input id="pf-sal" type="number" min={0} step={100} value={p.pretensao ?? ""} onChange={(e) => set({ pretensao: e.target.value ? Number(e.target.value) : null })} />
        </div>
      </fieldset>
      <div className="btn-row">
        <button className="btn" type="submit">
          Salvar perfil neste navegador
        </button>
        <button
          className="btn btn-quiet"
          type="button"
          onClick={() => {
            setStored(EMPTY_PROFILE);
            setDraft(EMPTY_PROFILE);
          }}
        >
          Apagar perfil
        </button>
        {saved && (
          <span className="small" role="status">
            Perfil salvo. <a href="#resultado">Ver oportunidades</a>
          </span>
        )}
      </div>
    </form>
  );
}

export type CompatConcurso = {
  id: number;
  slug: string;
  title: string;
  institution: string;
  uf: string | null;
  municipality: string | null;
  careers: string[];
  registrationEnd: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  confirmedOfficial: boolean;
  positions: ConcursoPosition[];
  requirementsText: string | null;
  minEducation: string | null;
  evidence: { fields?: Record<string, ConcursoEvidence> } | null;
};

const LEVEL_CLASS: Record<string, string> = { compativel: "tag-ok", possivel: "tag-review", incompativel: "tag-closed" };
const REGION_OF: Record<string, string> = Object.fromEntries(UFS.map((u) => [u.uf, u.region]));

/** Lista "Oportunidades para meu perfil" (calculada no navegador). */
export function MyOpportunities({ items }: { items: CompatConcurso[] }) {
  const [stored, , ready] = useLS<PersonalProfile>(LS.perfil, EMPTY_PROFILE);
  const [showPossible, setShowPossible] = useState(true);
  const profile = { ...EMPTY_PROFILE, ...stored };
  const rows = useMemo(() => {
    if (!hasProfile(profile)) return [];
    const cp = toCompatProfile(profile);
    const regions = new Set(profile.estados.map((u) => REGION_OF[u]));
    return items
      .filter((c) => {
        if (profile.estados.length && c.uf) {
          if (profile.mobilidade === "regiao" ? !regions.has(REGION_OF[c.uf]) : profile.mobilidade !== "qualquer" && !profile.estados.includes(c.uf)) return false;
        }
        if (profile.pretensao && (c.salaryMax ?? c.salaryMin) != null && (c.salaryMax ?? c.salaryMin)! < profile.pretensao) return false;
        const want = profile.interesses;
        const careerOk =
          (want.docente && c.careers.includes("docente")) ||
          (want.tecnico && c.careers.includes("tecnico_administrativo")) ||
          (want.medio && c.careers.includes("nivel_medio")) ||
          (want.pesquisa && c.careers.includes("pesquisa")) ||
          c.careers.includes("outro");
        return careerOk;
      })
      .map((c) => ({ c, r: overallCompat(c, cp) }))
      .filter((x) => x.r.level === "compativel" || (showPossible && x.r.level === "possivel"))
      .sort((a, b) => (a.r.level === b.r.level ? (a.c.registrationEnd ?? "9999").localeCompare(b.c.registrationEnd ?? "9999") : a.r.level === "compativel" ? -1 : 1));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, stored, showPossible]);
  if (!ready) return null;
  if (!hasProfile(profile)) return <p className="empty">Preencha e salve seu perfil de formação acima para ver as oportunidades compatíveis.</p>;
  return (
    <div>
      <label className="check">
        <input type="checkbox" checked={showPossible} onChange={(e) => setShowPossible(e.target.checked)} />
        <span>Incluir “possivelmente compatível”</span>
      </label>
      <p className="small" role="status">
        {rows.length} oportunidade(s) com inscrições abertas ou a abrir para o seu perfil.
      </p>
      {rows.length > 0 && (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Oportunidade</th>
                <th scope="col">Local</th>
                <th scope="col">Inscrições até</th>
                <th scope="col">Compatibilidade</th>
                <th scope="col">Por quê</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ c, r }) => (
                <tr key={c.id}>
                  <td>
                    <Link href={`/concursos/${c.slug}`}>
                      <strong>{c.institution}</strong>
                    </Link>
                    <div className="small">{c.title}</div>
                    <div className="small muted">Cargo considerado: {r.position}</div>
                    {!c.confirmedOfficial && <span className="tag tag-review">Não confirmado no edital oficial</span>}
                  </td>
                  <td>{c.municipality ? `${c.municipality}${c.uf ? `/${c.uf}` : ""}` : c.uf ?? <span className="muted">Não informado</span>}</td>
                  <td>{c.registrationEnd ? c.registrationEnd.split("-").reverse().join("/") : <span className="muted">Não informado</span>}</td>
                  <td>
                    <span className={`tag ${LEVEL_CLASS[r.level]}`}>{COMPAT_LEVELS[r.level]}</span>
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
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/** Compatibilidade de um concurso com o perfil salvo (na página do concurso). */
export function MyCompat({ concurso }: { concurso: Pick<CompatConcurso, "positions" | "requirementsText" | "minEducation" | "evidence"> }) {
  const [stored, , ready] = useLS<PersonalProfile>(LS.perfil, EMPTY_PROFILE);
  if (!ready) return null;
  const profile = { ...EMPTY_PROFILE, ...stored };
  if (!hasProfile(profile))
    return (
      <p className="small">
        <Link href="/concursos/meu-perfil">Informe sua formação</Link> para ver a compatibilidade com o seu perfil (os dados ficam só no seu navegador).
      </p>
    );
  const list = compatByPosition(concurso, toCompatProfile(profile));
  return (
    <ul className="plain-list">
      {list.map((r, i) => (
        <li key={i}>
          <strong>{r.position}:</strong> <span className={`tag ${LEVEL_CLASS[r.level]}`}>{COMPAT_LEVELS[r.level]}</span> <span className="small">{r.reasons.join("; ")}</span>
        </li>
      ))}
    </ul>
  );
}
