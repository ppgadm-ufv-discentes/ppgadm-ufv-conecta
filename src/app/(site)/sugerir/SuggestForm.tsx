"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef } from "react";
import { submitSuggestion, type SuggestState } from "./actions";

const INITIAL: SuggestState = { ok: false, message: "", errors: {} };

export function SuggestForm({ kinds, initialKind, initialUrl }: { kinds: Record<string, string>; initialKind: string; initialUrl: string }) {
  const [state, action, pending] = useActionState(submitSuggestion, INITIAL);
  const statusRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const v = state.values ?? {};
  const err = state.errors;

  useEffect(() => {
    if (state.message) statusRef.current?.focus();
    if (state.ok) formRef.current?.reset();
  }, [state]);

  const describedBy = (name: string, hint?: boolean) => [hint ? `${name}-hint` : null, err[name] ? `${name}-err` : null].filter(Boolean).join(" ") || undefined;
  const fieldErr = (name: string) =>
    err[name] ? (
      <p className="field-error" id={`${name}-err`}>
        {err[name]}
      </p>
    ) : null;

  return (
    <>
      <div ref={statusRef} tabIndex={-1} role="status" aria-live="polite">
        {state.message && <div className={`notice ${state.ok ? "notice-ok" : "notice-error"}`}>{state.message}</div>}
      </div>
      <form ref={formRef} action={action} className="form" noValidate>
        <p className="small">
          Campos marcados com <span className="req">*</span> são obrigatórios.
        </p>
        <div className="field">
          <label htmlFor="kind">
            Tipo de sugestão <span className="req">*</span>
          </label>
          <select id="kind" name="kind" defaultValue={v.kind ?? initialKind} required aria-invalid={!!err.kind} aria-describedby={describedBy("kind")}>
            {Object.entries(kinds).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
          {fieldErr("kind")}
        </div>
        <div className="field">
          <label htmlFor="title">
            Título <span className="req">*</span>
          </label>
          <input id="title" name="title" type="text" maxLength={300} required defaultValue={v.title} aria-invalid={!!err.title} aria-describedby={describedBy("title")} />
          {fieldErr("title")}
        </div>
        <div className="field">
          <label htmlFor="description">Descrição</label>
          <p className="hint" id="description-hint">
            Resumo, público, local, responsáveis, programação ou outras informações úteis.
          </p>
          <textarea id="description" name="description" rows={6} maxLength={5000} defaultValue={v.description} aria-invalid={!!err.description} aria-describedby={describedBy("description", true)} />
          {fieldErr("description")}
        </div>
        <div className="form-row">
          <div className="field">
            <label htmlFor="startsAt">Data e horário (se houver)</label>
            <input id="startsAt" name="startsAt" type="datetime-local" defaultValue={v.startsAt} aria-invalid={!!err.startsAt} aria-describedby={describedBy("startsAt", true)} />
            <p className="hint" id="startsAt-hint">
              Horário de Brasília.
            </p>
            {fieldErr("startsAt")}
          </div>
          <div className="field">
            <label htmlFor="dateText">Prazo ou período, em texto</label>
            <input id="dateText" name="dateText" type="text" maxLength={200} placeholder="Ex.: submissões até 30/04/2027" defaultValue={v.dateText} />
          </div>
        </div>
        <div className="field">
          <label htmlFor="url">Link oficial</label>
          <input id="url" name="url" type="url" inputMode="url" maxLength={1000} placeholder="https://" defaultValue={v.url ?? initialUrl} aria-invalid={!!err.url} aria-describedby={describedBy("url", true)} />
          <p className="hint" id="url-hint">
            Página oficial do evento, chamada ou edital. Ajuda a equipe a conferir a informação.
          </p>
          {fieldErr("url")}
        </div>
        <fieldset>
          <legend>Seus dados</legend>
          <div className="form-row">
            <div className="field">
              <label htmlFor="submitterName">
                Nome <span className="req">*</span>
              </label>
              <input id="submitterName" name="submitterName" type="text" autoComplete="name" maxLength={200} required defaultValue={v.submitterName} aria-invalid={!!err.submitterName} aria-describedby={describedBy("submitterName")} />
              {fieldErr("submitterName")}
            </div>
            <div className="field">
              <label htmlFor="submitterEmail">
                E-mail <span className="req">*</span>
              </label>
              <input id="submitterEmail" name="submitterEmail" type="email" autoComplete="email" maxLength={200} required defaultValue={v.submitterEmail} aria-invalid={!!err.submitterEmail} aria-describedby={describedBy("submitterEmail")} />
              {fieldErr("submitterEmail")}
            </div>
          </div>
          <div className="field">
            <label htmlFor="submitterRole">Vínculo</label>
            <select id="submitterRole" name="submitterRole" defaultValue={v.submitterRole ?? ""}>
              <option value="">Prefiro não informar</option>
              <option value="discente">Discente</option>
              <option value="docente">Docente</option>
              <option value="grupo-pesquisa">Grupo de pesquisa</option>
              <option value="secretaria">Secretaria/servidor(a)</option>
              <option value="outro">Outro</option>
            </select>
          </div>
        </fieldset>
        <div className="hp-field" aria-hidden="true">
          <label htmlFor="website">Não preencha este campo</label>
          <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
        </div>
        <div className="field">
          <label className="check">
            <input type="checkbox" name="consent" required aria-invalid={!!err.consent} aria-describedby={describedBy("consent")} />
            <span>
              Concordo que meu nome e e-mail sejam usados pela equipe do portal apenas para analisar esta sugestão e, se necessário, entrar em contato, conforme a{" "}
              <Link href="/privacidade">política de privacidade</Link>. Eles não serão publicados. <span className="req">*</span>
            </span>
          </label>
          {fieldErr("consent")}
        </div>
        <div className="btn-row">
          <button className="btn" type="submit" disabled={pending} aria-disabled={pending}>
            {pending ? "Enviando…" : "Enviar sugestão"}
          </button>
        </div>
      </form>
    </>
  );
}
