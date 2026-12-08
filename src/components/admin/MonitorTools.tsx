"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { checkUrlAction, webSearchAction, type CheckState, type SearchState } from "@/app/admin/monitoramento/actions";

const APC: Record<string, string> = { sem_taxa: "Sem taxa", com_taxa: "Com taxa", nao_informado: "Não informado" };

export function UrlCheckForm({ journals, callTypes, initialUrl = "" }: { journals: Record<string, string>; callTypes: Record<string, string>; initialUrl?: string }) {
  const [state, action, pending] = useActionState<CheckState, FormData>(checkUrlAction, { ok: false, message: "" });
  const [url, setUrl] = useState(initialUrl);
  const r = state.result;
  return (
    <form action={action} className="form" id="verificar">
      <div className="field">
        <label htmlFor="check-url">Endereço da chamada</label>
        <input id="check-url" name="url" type="url" required value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" />
        <p className="hint">A página é lida pelo robô do portal, que respeita o robots.txt do site.</p>
      </div>
      <div className="form-row">
        <div className="field">
          <label htmlFor="check-journal">Periódico (se conhecido)</label>
          <select id="check-journal" name="journalId" defaultValue="">
            <option value="">Identificar automaticamente</option>
            {Object.entries(journals).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
      </div>
      <label className="check">
        <input type="checkbox" name="official" /> <span>Este endereço é do site oficial do periódico ou da editora</span>
      </label>
      <label className="check">
        <input type="checkbox" name="save" /> <span>Registrar na fila de chamadas após a análise</span>
      </label>
      <div className="btn-row">
        <button className="btn btn-small" type="submit" disabled={pending}>
          {pending ? "Analisando…" : "Analisar página"}
        </button>
      </div>
      <div role="status" aria-live="polite">
        {state.message && <p className={`notice ${state.ok ? "notice-ok" : "notice-error"}`}>{state.message}</p>}
        {state.savedCallId ? (
          <p>
            <Link href={`/admin/chamadas/${state.savedCallId}`}>Abrir a chamada registrada</Link>
          </p>
        ) : null}
        {r && (
          <dl className="dl-grid small">
            <dt>Endereço final</dt>
            <dd>
              {r.url} (HTTP {r.httpStatus})
            </dd>
            <dt>Título</dt>
            <dd>{r.title || "Não identificado"}</dd>
            <dt>É chamada?</dt>
            <dd>{r.isCall ? "Sim, o texto indica chamada para submissão" : "Não está claro"}</dd>
            <dt>Tipo</dt>
            <dd>{callTypes[r.callType] ?? r.callType}</dd>
            <dt>Idioma da página</dt>
            <dd>{r.language ?? "Não identificado"}</dd>
            <dt>Prazo final</dt>
            <dd>
              {r.deadline ?? "Não localizado"}
              {r.ambiguous ? " — mais de um prazo encontrado" : ""}
            </dd>
            <dt>Trecho do prazo</dt>
            <dd>{r.deadlineSnippet ?? "—"}</dd>
            {r.candidates.length > 1 && (
              <>
                <dt>Datas candidatas</dt>
                <dd>{r.candidates.join("; ")}</dd>
              </>
            )}
            <dt>Taxa</dt>
            <dd>{APC[r.apc] ?? r.apc}</dd>
            <dt>Submissão</dt>
            <dd>{r.submissionUrl ?? "Não localizado"}</dd>
          </dl>
        )}
      </div>
    </form>
  );
}

export function WebSearchForm({ enabled }: { enabled: boolean }) {
  const [state, action, pending] = useActionState<SearchState, FormData>(webSearchAction, { ok: false, message: "", results: [] });
  if (!enabled) {
    return (
      <p className="small muted">
        Indisponível: configure a variável <code>BRAVE_SEARCH_API_KEY</code> (API oficial do Brave Search, plano gratuito) para buscar na web pelo painel. O portal não raspa buscadores, o que violaria os
        termos de uso deles.
      </p>
    );
  }
  return (
    <form action={action} className="form">
      <div className="field">
        <label htmlFor="ws-q">Termos</label>
        <input id="ws-q" name="q" type="search" placeholder='Ex.: "chamada de artigos" "administração pública" dossiê 2027' />
      </div>
      <div className="btn-row">
        <button className="btn btn-quiet btn-small" type="submit" disabled={pending}>
          {pending ? "Buscando…" : "Buscar"}
        </button>
      </div>
      <div role="status" aria-live="polite">
        {state.message && <p className={`notice ${state.ok ? "notice-ok" : "notice-error"}`}>{state.message}</p>}
      </div>
      {state.results.length > 0 && (
        <ul className="item-list small">
          {state.results.map((r) => (
            <li key={r.link}>
              <a href={r.link} target="_blank" rel="noopener noreferrer">
                {r.title || r.link}
              </a>
              {r.snippet && <div className="muted">{r.snippet}</div>}
              <div>
                <Link href={`/admin/monitoramento?url=${encodeURIComponent(r.link)}#verificar`}>Analisar esta página</Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
