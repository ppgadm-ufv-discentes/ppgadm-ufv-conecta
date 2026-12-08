"use client";

import { useActionState, useEffect, useRef } from "react";
import { createCall, saveCall, type CallFormState } from "@/app/admin/chamadas/actions";

type Values = {
  titleOriginal: string;
  summaryPt: string;
  callType: string;
  scope: string;
  languages: string;
  openingDate: string;
  deadline: string;
  publicationYear: string;
  callUrl: string;
  submissionUrl: string;
  apcStatus: string;
  apcDetails: string;
  themes: string;
  areas: string[];
  journalId: string;
};

const INITIAL: CallFormState = { ok: false, message: "", errors: {} };

export function CallForm({
  mode,
  id,
  values,
  locked,
  journals,
  callTypes,
  apc,
  areas,
  fromSuggestion,
}: {
  mode: "create" | "edit";
  id?: number;
  values: Values;
  locked: string[];
  journals: Record<string, string>;
  callTypes: Record<string, string>;
  apc: Record<string, string>;
  areas: { slug: string; name: string }[];
  fromSuggestion?: number;
}) {
  const [state, action, pending] = useActionState(mode === "create" ? createCall : saveCall, INITIAL);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.message) ref.current?.focus();
  }, [state]);
  const e = state.errors;
  const lockTag = (k: string) => (locked.includes(k) ? <span className="tag tag-strong small" title="Editado manualmente: o monitoramento não sobrescreve">travado</span> : null);
  const err = (k: string) =>
    e[k] ? (
      <p className="field-error" id={`c-${k}-err`}>
        {e[k]}
      </p>
    ) : null;
  const text = (k: keyof Values, label: string, opts: { type?: string; hint?: string; required?: boolean } = {}) => (
    <div className="field">
      <label htmlFor={`c-${k}`}>
        {label} {opts.required && <span className="req">*</span>} {lockTag(k)}
      </label>
      <input id={`c-${k}`} name={k} type={opts.type ?? "text"} defaultValue={values[k] as string} aria-invalid={!!e[k] || undefined} aria-describedby={e[k] ? `c-${k}-err` : undefined} />
      {opts.hint && <p className="hint">{opts.hint}</p>}
      {err(k)}
    </div>
  );
  return (
    <form action={action} className="form" noValidate>
      <div ref={ref} tabIndex={-1} role="status" aria-live="polite">
        {state.message && <div className={`notice ${state.ok ? "notice-ok" : "notice-error"}`}>{state.message}</div>}
      </div>
      {id && <input type="hidden" name="recordId" value={id} />}
      {fromSuggestion && <input type="hidden" name="fromSuggestion" value={fromSuggestion} />}
      {text("titleOriginal", "Título original", { required: true })}
      <div className="field">
        <label htmlFor="c-summaryPt">Resumo em português {lockTag("summaryPt")}</label>
        <textarea id="c-summaryPt" name="summaryPt" rows={5} defaultValue={values.summaryPt} />
      </div>
      <div className="form-row">
        <div className="field">
          <label htmlFor="c-journalId">Periódico {lockTag("journalId")}</label>
          <select id="c-journalId" name="journalId" defaultValue={values.journalId}>
            <option value="">Não identificado</option>
            {Object.entries(journals).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="c-callType">Tipo de chamada {lockTag("callType")}</label>
          <select id="c-callType" name="callType" defaultValue={values.callType}>
            {Object.entries(callTypes).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          {err("callType")}
        </div>
      </div>
      <div className="form-row">
        {text("openingDate", "Abertura", { type: "date" })}
        {text("deadline", "Prazo final de submissão", { type: "date", hint: "Somente se estiver escrito no link oficial (com ano)." })}
      </div>
      <div className="form-row">
        {text("publicationYear", "Ano de publicação previsto")}
        <div className="field">
          <label htmlFor="c-scope">Abrangência {lockTag("scope")}</label>
          <select id="c-scope" name="scope" defaultValue={values.scope}>
            <option value="">Não informada</option>
            <option value="nacional">Nacional</option>
            <option value="internacional">Internacional</option>
          </select>
        </div>
      </div>
      {text("callUrl", "Link oficial da chamada", { type: "url", required: true })}
      {text("submissionUrl", "Link de submissão", { type: "url" })}
      <div className="form-row">
        {text("languages", "Idiomas aceitos", { hint: "Códigos separados por vírgula: pt, en, es" })}
        <div className="field">
          <label htmlFor="c-apcStatus">Taxa de publicação {lockTag("apcStatus")}</label>
          <select id="c-apcStatus" name="apcStatus" defaultValue={values.apcStatus}>
            {Object.entries(apc).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
      </div>
      {text("apcDetails", "Detalhes da taxa")}
      {text("themes", "Temas da chamada", { hint: "Separe por vírgulas." })}
      <fieldset>
        <legend>Áreas temáticas {lockTag("areas")}</legend>
        <div className="grid-2">
          {areas.map((a) => (
            <label key={a.slug} className="check">
              <input type="checkbox" name="areas" value={a.slug} defaultChecked={values.areas.includes(a.slug)} /> <span>{a.name}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {mode === "create" && (
        <label className="check">
          <input type="checkbox" name="verified" /> <span>Conferi a chamada e o prazo no link oficial (publicar como confirmada)</span>
        </label>
      )}
      <div className="btn-row">
        <button className="btn" type="submit" disabled={pending}>
          {pending ? "Salvando…" : mode === "create" ? "Cadastrar chamada" : "Salvar alterações"}
        </button>
      </div>
    </form>
  );
}
