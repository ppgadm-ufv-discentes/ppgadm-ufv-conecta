"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { importConcursosAction, type ImportState } from "@/app/admin/concursos-monitor/importar/actions";

const ACTION = { criar: "Criar", atualizar: "Completar ou atualizar", sem_mudanca: "Sem mudança" } as const;

export function ConcursoImporter({ canPublish }: { canPublish: boolean }) {
  const [state, action, pending] = useActionState<ImportState, FormData>(importConcursosAction, null);
  const [text, setText] = useState("");
  const [name, setName] = useState("");
  const [fileError, setFileError] = useState<string | null>(null);
  // A prévia só vale para o conteúdo que foi analisado
  const fresh = state?.step === "previa" && state.text === text;

  async function onFile(file: File | undefined) {
    setFileError(null);
    if (!file) return;
    if (file.size > 900_000) {
      setFileError("Arquivo grande demais (limite de 900 KB).");
      return;
    }
    setName(file.name);
    setText((await file.text()).replace(/\r\n?/g, "\n"));
  }

  return (
    <form action={action} className="form">
      <div className="field">
        <label htmlFor="imp-arquivo">Arquivo JSON ou CSV (UTF-8)</label>
        <input id="imp-arquivo" type="file" accept=".json,.csv,application/json,text/csv" onChange={(e) => void onFile(e.target.files?.[0])} />
      </div>
      <div className="field">
        <label htmlFor="imp-texto">Ou cole o conteúdo</label>
        <textarea
          id="imp-texto"
          name="texto"
          rows={8}
          value={text}
          spellCheck={false}
          onChange={(e) => {
            setText(e.target.value);
            setName("");
          }}
        />
      </div>
      <input type="hidden" name="arquivo" value={name} />
      <div role="status" aria-live="polite">
        {fileError && <p className="notice notice-error">{fileError}</p>}
        {state?.error && <p className="notice notice-error">{state.error}</p>}
        {state?.step === "feito" && (
          <p className="notice notice-ok">
            Importação concluída: {state.result.created} edital(is) criado(s), {state.result.updated} atualizado(s), {state.result.unchanged} sem mudança, {state.result.positionsAdded} cargo(s) acrescentado(s)
            {state.result.conflicts ? `, ${state.result.conflicts} divergência(s) enviada(s) para conferência` : ""}. <Link href="/admin/concursos">Ver concursos</Link>
          </p>
        )}
      </div>
      <div className="btn-row">
        <button className="btn btn-secondary" type="submit" name="etapa" value="previa" disabled={pending || !text.trim()}>
          {pending ? "Processando…" : "Analisar sem gravar"}
        </button>
      </div>

      {state?.step === "previa" && fresh && (
        <section aria-labelledby="imp-previa">
          <h2 id="imp-previa">Prévia</h2>
          <p>
            {state.totals.editais} edital(is), {state.totals.cargos} cargo(s) e {state.totals.vagasImediatas} vaga(s) imediata(s) no arquivo. Cadastro de reserva não entra na soma.
            {state.duplicates ? ` ${state.duplicates} cargo(s) repetido(s) no arquivo foram ignorados.` : ""}
          </p>
          {state.errors.length > 0 && (
            <div className="notice notice-error">
              <p>Corrija o arquivo antes de importar:</p>
              <ul>
                {state.errors.slice(0, 30).map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            </div>
          )}
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Edital</th>
                  <th scope="col">O que será feito</th>
                  <th scope="col">Cargos</th>
                  <th scope="col">Vagas imediatas</th>
                  <th scope="col">Detalhes</th>
                </tr>
              </thead>
              <tbody>
                {state.plan.map((p) => (
                  <tr key={p.key}>
                    <td>{p.existingId ? <Link href={`/admin/concursos/${p.existingId}`}>{p.label}</Link> : p.label}</td>
                    <td>{ACTION[p.action]}</td>
                    <td>{p.positions}</td>
                    <td>{p.vacancies ?? "Não informado"}</td>
                    <td className="small">
                      {p.newPositions.length > 0 && <div>Cargos novos: {p.newPositions.join("; ")}</div>}
                      {p.filled.length > 0 && <div>Campos preenchidos: {p.filled.join(", ")}</div>}
                      {p.conflicts.length > 0 && <div>Valores diferentes dos gravados (ficam para conferência): {p.conflicts.map((c) => c.field).join(", ")}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {state.errors.length === 0 && state.plan.length > 0 && (
            <>
              {canPublish && (
                <div className="field">
                  <label>
                    <input type="checkbox" name="publicar" value="1" /> Conferi estes dados nos editais oficiais e quero publicá-los
                  </label>
                  <p className="hint">Sem marcar, os registros novos entram como “aguardando conferência”.</p>
                </div>
              )}
              <button className="btn" type="submit" name="etapa" value="gravar" disabled={pending}>
                Confirmar importação
              </button>
            </>
          )}
        </section>
      )}
    </form>
  );
}
