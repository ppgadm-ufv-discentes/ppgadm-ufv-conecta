"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, type ReactNode } from "react";
import type { SubscriberInterests } from "@/db/schema";
import { confirmSubscription, subscribe, unsubscribe, updatePreferences, type FormState } from "./actions";

const INITIAL: FormState = { ok: false, message: "", errors: {} };

type Opt = { slug: string; name: string };

function Status({ state }: { state: FormState }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.message) ref.current?.focus();
  }, [state]);
  return (
    <div ref={ref} tabIndex={-1} role="status" aria-live="polite">
      {state.message && <div className={`notice ${state.ok ? "notice-ok" : "notice-error"}`}>{state.message}</div>}
    </div>
  );
}

function InterestFields({ areas, categories, value }: { areas: Opt[]; categories: Opt[]; value?: SubscriberInterests }) {
  return (
    <>
      <fieldset>
        <legend>Tipos de atividade (deixe em branco para receber todos)</legend>
        <div className="grid-2">
          {categories.map((c) => (
            <label key={c.slug} className="check">
              <input type="checkbox" name="categories" value={c.slug} defaultChecked={value?.categories.includes(c.slug)} /> <span>{c.name}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>Áreas temáticas das chamadas (deixe em branco para receber todas)</legend>
        <div className="grid-2">
          {areas.map((a) => (
            <label key={a.slug} className="check">
              <input type="checkbox" name="areas" value={a.slug} defaultChecked={value?.areas.includes(a.slug)} /> <span>{a.name}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </>
  );
}

function FrequencyField({ value = "semanal" }: { value?: string }) {
  return (
    <fieldset>
      <legend>Frequência</legend>
      <label className="check">
        <input type="radio" name="frequency" value="semanal" defaultChecked={value === "semanal"} /> <span>Semanal (segundas-feiras)</span>
      </label>
      <label className="check">
        <input type="radio" name="frequency" value="mensal" defaultChecked={value === "mensal"} /> <span>Mensal (dia 1º de cada mês)</span>
      </label>
    </fieldset>
  );
}

export function SubscribeForm({ areas, categories, enabled }: { areas: Opt[]; categories: Opt[]; enabled: boolean }) {
  const [state, action, pending] = useActionState(subscribe, INITIAL);
  const err = state.errors;
  return (
    <>
      <Status state={state} />
      <form action={action} className="form" noValidate>
        <div className="form-row">
          <div className="field">
            <label htmlFor="email">
              E-mail <span className="req">*</span>
            </label>
            <input id="email" name="email" type="email" autoComplete="email" required maxLength={200} disabled={!enabled} aria-invalid={!!err.email} aria-describedby={err.email ? "email-err" : undefined} />
            {err.email && (
              <p className="field-error" id="email-err">
                {err.email}
              </p>
            )}
          </div>
          <div className="field">
            <label htmlFor="name">Nome (opcional)</label>
            <input id="name" name="name" type="text" autoComplete="name" maxLength={120} disabled={!enabled} />
          </div>
        </div>
        <FrequencyField />
        <InterestFields areas={areas} categories={categories} />
        <div className="hp-field" aria-hidden="true">
          <label htmlFor="website">Não preencha este campo</label>
          <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
        </div>
        <div className="field">
          <label className="check">
            <input type="checkbox" name="consent" required disabled={!enabled} aria-invalid={!!err.consent} aria-describedby={err.consent ? "consent-err" : undefined} />
            <span>
              Autorizo o envio do boletim para este e-mail e o tratamento dos dados informados para essa finalidade, conforme a <Link href="/privacidade">política de privacidade</Link>. Posso
              cancelar a qualquer momento. <span className="req">*</span>
            </span>
          </label>
          {err.consent && (
            <p className="field-error" id="consent-err">
              {err.consent}
            </p>
          )}
        </div>
        <button className="btn" type="submit" disabled={pending || !enabled}>
          {pending ? "Enviando…" : "Inscrever-se"}
        </button>
      </form>
    </>
  );
}

export function TokenActionForm({ kind, token, children }: { kind: "confirmar" | "cancelar"; token: string; children: ReactNode }) {
  const [state, action, pending] = useActionState(kind === "confirmar" ? confirmSubscription : unsubscribe, INITIAL);
  return (
    <>
      <Status state={state} />
      {!state.ok && (
        <form action={action}>
          <input type="hidden" name="token" value={token} />
          {children}
          <button className={`btn${kind === "cancelar" ? " btn-danger" : ""}`} type="submit" disabled={pending}>
            {kind === "confirmar" ? "Confirmar inscrição" : "Cancelar inscrição"}
          </button>
        </form>
      )}
    </>
  );
}

export function PreferencesForm({ token, areas, categories, value, frequency, name }: { token: string; areas: Opt[]; categories: Opt[]; value: SubscriberInterests; frequency: string; name: string }) {
  const [state, action, pending] = useActionState(updatePreferences, INITIAL);
  return (
    <>
      <Status state={state} />
      <form action={action} className="form">
        <input type="hidden" name="token" value={token} />
        <div className="field">
          <label htmlFor="pname">Nome</label>
          <input id="pname" name="name" type="text" maxLength={120} defaultValue={name} />
        </div>
        <FrequencyField value={frequency} />
        <InterestFields areas={areas} categories={categories} value={value} />
        <div className="btn-row">
          <button className="btn" type="submit" disabled={pending}>
            Salvar preferências
          </button>
          <Link className="btn btn-quiet" href={`/boletim/cancelar?token=${encodeURIComponent(token)}`}>
            Cancelar inscrição
          </Link>
        </div>
      </form>
    </>
  );
}
