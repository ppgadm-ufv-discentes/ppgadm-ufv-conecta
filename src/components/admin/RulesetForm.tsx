"use client";

import { useActionState } from "react";
import { saveRulesetAction, type RulesFormState } from "@/app/admin/classificacao/actions";

type Values = {
  name: string;
  cycle: string;
  area: string;
  documentTitle: string;
  documentUrl: string;
  documentDate: string;
  pageRef: string;
  interpretationNotes: string;
  rules: string;
};

export function RulesetForm({ values }: { values: Values }) {
  const [state, action, pending] = useActionState<RulesFormState, FormData>(saveRulesetAction, { ok: false, message: "", errors: {} });
  const e = state.errors;
  const field = (k: keyof Values, label: string, type = "text", required = false) => (
    <div className="field">
      <label htmlFor={`rs-${k}`}>
        {label} {required && <span className="req">*</span>}
      </label>
      <input id={`rs-${k}`} name={k} type={type} defaultValue={values[k]} aria-invalid={!!e[k] || undefined} aria-describedby={e[k] ? `rs-${k}-err` : undefined} />
      {e[k] && (
        <p className="field-error" id={`rs-${k}-err`}>
          {e[k]}
        </p>
      )}
    </div>
  );
  return (
    <form action={action} className="form" noValidate>
      <div role="status" aria-live="polite">
        {state.message && <p className={`notice ${state.ok ? "notice-ok" : "notice-error"}`}>{state.message}</p>}
      </div>
      {field("name", "Nome da versão", "text", true)}
      <div className="form-row">
        {field("cycle", "Ciclo avaliativo", "text", true)}
        {field("area", "Área de avaliação", "text", true)}
      </div>
      {field("documentTitle", "Documento oficial", "text", true)}
      <div className="form-row">
        {field("documentUrl", "Link do documento", "url")}
        {field("documentDate", "Data do documento", "date")}
      </div>
      {field("pageRef", "Páginas / itens de referência")}
      <div className="field">
        <label htmlFor="rs-notes">Notas de interpretação (exibidas no portal)</label>
        <textarea id="rs-notes" name="interpretationNotes" rows={6} defaultValue={values.interpretationNotes} />
      </div>
      <div className="field">
        <label htmlFor="rs-rules">
          Regras (JSON) <span className="req">*</span>
        </label>
        <textarea id="rs-rules" name="rules" className="code" spellCheck={false} defaultValue={values.rules} aria-invalid={!!e.rules || undefined} aria-describedby="rs-rules-hint rs-rules-err" />
        <p className="hint" id="rs-rules-hint">
          Níveis (MB, B, R, F) e pontos; bases do tipo “categorical” (valor da lista → nível) ou “percentile_bands” (faixas por posição percentual, como no SPELL); ajuste SciELO. O formato é
          validado antes de gravar.
        </p>
        {e.rules && (
          <p className="field-error" id="rs-rules-err">
            {e.rules}
          </p>
        )}
      </div>
      <label className="check">
        <input type="checkbox" name="activate" /> <span>Ativar esta versão agora e recalcular todas as classificações</span>
      </label>
      <div className="btn-row">
        <button className="btn btn-small" type="submit" disabled={pending}>
          {pending ? "Validando…" : "Salvar como nova versão"}
        </button>
      </div>
    </form>
  );
}
