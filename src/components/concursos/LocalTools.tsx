"use client";
/**
 * Ferramentas pessoais guardadas apenas no navegador (localStorage): favoritos, lista de comparação,
 * acompanhamento de etapas, checklist de documentos e perfil de formação. Nada é enviado ao servidor.
 */
import { useEffect, useState } from "react";

export const LS = {
  favoritos: "ppgadm:concursos:favoritos",
  comparar: "ppgadm:concursos:comparar",
  acompanhamento: "ppgadm:concursos:acompanhamento",
  checklist: "ppgadm:concursos:checklist",
  perfil: "ppgadm:concursos:perfil",
};

export function readLS<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function writeLS(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    window.dispatchEvent(new CustomEvent("ppgadm-ls", { detail: key }));
  } catch {
    /* armazenamento indisponível (modo privado) */
  }
}

export function useLS<T>(key: string, fallback: T): [T, (v: T) => void, boolean] {
  const [value, setValue] = useState<T>(fallback);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setValue(readLS(key, fallback));
    setReady(true);
    const on = (e: Event) => {
      if ((e as CustomEvent).detail === key) setValue(readLS(key, fallback));
    };
    window.addEventListener("ppgadm-ls", on);
    return () => window.removeEventListener("ppgadm-ls", on);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return [value, (v: T) => writeLS(key, v), ready];
}

export function ToggleIdButton({ id, storeKey, on, off, max }: { id: number; storeKey: string; on: string; off: string; max?: number }) {
  const [ids, setIds, ready] = useLS<number[]>(storeKey, []);
  const active = ids.includes(id);
  const full = !!max && !active && ids.length >= max;
  return (
    <button
      type="button"
      className="btn btn-quiet btn-small"
      aria-pressed={active}
      disabled={!ready || full}
      title={full ? `Limite de ${max} itens` : undefined}
      onClick={() => setIds(active ? ids.filter((x) => x !== id) : [...ids, id])}
    >
      {active ? on : off}
    </button>
  );
}

export function FavButton({ id }: { id: number }) {
  return <ToggleIdButton id={id} storeKey={LS.favoritos} on="Remover dos favoritos" off="Favoritar" />;
}

export function CompareButton({ id }: { id: number }) {
  return <ToggleIdButton id={id} storeKey={LS.comparar} on="Retirar da comparação" off="Comparar" max={4} />;
}

/** Link para uma página que recebe os ids guardados no navegador (ex.: /concursos/comparar?ids=1,2). */
export function StoredIdsLink({ storeKey, href, label, emptyLabel }: { storeKey: string; href: string; label: string; emptyLabel?: string }) {
  const [ids, , ready] = useLS<number[]>(storeKey, []);
  if (!ready) return null;
  if (!ids.length) return emptyLabel ? <span className="small muted">{emptyLabel}</span> : null;
  return (
    <a className="btn btn-secondary btn-small" href={`${href}?ids=${ids.join(",")}`}>
      {label} ({ids.length})
    </a>
  );
}

export type TrackEntry = { stage: string; notes: string; updatedAt: string };

const TRACK_STAGES = ["Interesse", "Inscrição feita", "Isenção solicitada", "Prova realizada", "Aguardando resultado", "Aprovado(a)", "Não aprovado(a)", "Desistência"];

/** Registro pessoal de etapas e resultados de um concurso. */
export function TrackPanel({ id }: { id: number }) {
  const [all, setAll, ready] = useLS<Record<string, TrackEntry>>(LS.acompanhamento, {});
  const cur = all[id] ?? null;
  const [stage, setStage] = useState("");
  const [notes, setNotes] = useState("");
  useEffect(() => {
    if (ready) {
      setStage(cur?.stage ?? "");
      setNotes(cur?.notes ?? "");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);
  if (!ready) return null;
  return (
    <div className="track-panel">
      <div className="field">
        <label htmlFor={`trk-${id}`}>Minha situação neste concurso</label>
        <select id={`trk-${id}`} value={stage} onChange={(e) => setStage(e.target.value)}>
          <option value="">Não acompanho</option>
          {TRACK_STAGES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor={`trk-n-${id}`}>Anotações (notas, inscrição, local de prova)</label>
        <textarea id={`trk-n-${id}`} rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
      <div className="btn-row">
        <button
          type="button"
          className="btn btn-small"
          onClick={() => {
            const next = { ...all };
            if (!stage && !notes.trim()) delete next[id];
            else next[id] = { stage, notes, updatedAt: new Date().toISOString() };
            setAll(next);
          }}
        >
          Salvar neste navegador
        </button>
        {cur && <span className="small muted">Atualizado em {new Date(cur.updatedAt).toLocaleDateString("pt-BR")}</span>}
      </div>
    </div>
  );
}

/** Checklist de documentos (itens extraídos do edital + itens próprios). */
export function Checklist({ id, items }: { id: number; items: string[] }) {
  const [all, setAll, ready] = useLS<Record<string, { done: string[]; extra: string[] }>>(LS.checklist, {});
  const [newItem, setNewItem] = useState("");
  if (!ready) return null;
  const cur = all[id] ?? { done: [], extra: [] };
  const list = [...items, ...cur.extra];
  const save = (v: { done: string[]; extra: string[] }) => setAll({ ...all, [id]: v });
  return (
    <div>
      {list.length === 0 && <p className="small muted">O edital não trouxe uma lista de documentos identificável. Adicione os itens que precisar.</p>}
      <ul className="plain-list">
        {list.map((it, i) => (
          <li key={`${i}-${it}`}>
            <label className="check">
              <input type="checkbox" checked={cur.done.includes(it)} onChange={(e) => save({ ...cur, done: e.target.checked ? [...cur.done, it] : cur.done.filter((d) => d !== it) })} />
              <span>{it}</span>
            </label>
          </li>
        ))}
      </ul>
      <div className="btn-row">
        <label className="visually-hidden" htmlFor={`ck-${id}`}>
          Novo item
        </label>
        <input id={`ck-${id}`} value={newItem} onChange={(e) => setNewItem(e.target.value)} placeholder="Novo item" />
        <button
          type="button"
          className="btn btn-quiet btn-small"
          onClick={() => {
            if (newItem.trim()) save({ ...cur, extra: [...cur.extra, newItem.trim()] });
            setNewItem("");
          }}
        >
          Adicionar
        </button>
      </div>
    </div>
  );
}

/** Simulador da prova de títulos: soma apenas os itens e limites que constam no edital. */
export function TitleSimulator({ rules }: { rules: { item: string; points: number; max?: number | null; page?: number | null }[] }) {
  const [qty, setQty] = useState<Record<number, number>>({});
  if (!rules.length) return <p className="small muted">Não foi possível identificar automaticamente a tabela de pontuação de títulos deste edital. Consulte o edital oficial.</p>;
  const total = rules.reduce((s, r, i) => {
    const pts = (qty[i] ?? 0) * r.points;
    return s + (r.max != null ? Math.min(pts, r.max) : pts);
  }, 0);
  return (
    <div>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">Item do edital</th>
              <th scope="col">Pontos por unidade</th>
              <th scope="col">Limite</th>
              <th scope="col">Quantidade</th>
              <th scope="col">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            {rules.map((r, i) => {
              const raw = (qty[i] ?? 0) * r.points;
              return (
                <tr key={i}>
                  <td>
                    {r.item}
                    {r.page ? <span className="small muted"> (p. {r.page})</span> : null}
                  </td>
                  <td>{r.points.toLocaleString("pt-BR")}</td>
                  <td>{r.max != null ? r.max.toLocaleString("pt-BR") : <span className="muted">Não informado</span>}</td>
                  <td>
                    <label className="visually-hidden" htmlFor={`ts-${i}`}>
                      Quantidade de {r.item}
                    </label>
                    <input id={`ts-${i}`} type="number" min={0} max={99} style={{ width: "5rem" }} value={qty[i] ?? 0} onChange={(e) => setQty({ ...qty, [i]: Math.max(0, Number(e.target.value) || 0) })} />
                  </td>
                  <td>{(r.max != null ? Math.min(raw, r.max) : raw).toLocaleString("pt-BR")}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p>
        <strong>Total simulado: {total.toLocaleString("pt-BR")} pontos.</strong>{" "}
        <span className="small muted">Simulação baseada apenas nos itens extraídos do edital; limites gerais da prova de títulos e regras de equivalência podem não ter sido capturados.</span>
      </p>
    </div>
  );
}

/** Quando a página foi aberta sem ?ids=, carrega os ids guardados no navegador (sem enviar nada além dos números). */
export function LoadStoredIds({ storeKey, basePath, hasIds }: { storeKey: string; basePath: string; hasIds: boolean }) {
  const [ids, , ready] = useLS<number[]>(storeKey, []);
  useEffect(() => {
    if (ready && !hasIds && ids.length) window.location.replace(`${basePath}?ids=${ids.join(",")}`);
  }, [ready, hasIds, ids, basePath]);
  if (ready && !hasIds && !ids.length) return <p className="empty">Nenhum concurso salvo neste navegador ainda. Use os botões “Favoritar” ou “Comparar” na lista de concursos.</p>;
  return null;
}

/** Situação registrada pela pessoa para cada concurso favorito. */
export function TrackSummary({ id }: { id: number }) {
  const [all, , ready] = useLS<Record<string, TrackEntry>>(LS.acompanhamento, {});
  if (!ready) return null;
  const e = all[id];
  return e ? <span className="small">{e.stage || "Com anotações"}</span> : <span className="small muted">Sem registro</span>;
}
