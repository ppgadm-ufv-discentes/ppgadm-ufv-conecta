"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, type ReactNode } from "react";
import type { ConcursoAlertPrefs, SubscriberInterests } from "@/db/schema";
import { STANDARD_PROFILES, UFS } from "@/lib/concursos/catalog";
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

export type FollowOpt = { id: number; title: string };

/** Alertas pessoais de concursos (seção opcional do boletim). */
function ConcursoAlertFields({ value, follow = [] }: { value?: ConcursoAlertPrefs; follow?: FollowOpt[] }) {
  const v = value;
  const n = v?.notify ?? { novos: true, retificacoes: true, prorrogacoes: true, isencao: true, encerramento: true };
  return (
    <fieldset>
      <legend>Alertas de concursos e carreiras</legend>
      <input type="hidden" name="concursos_form" value="1" />
      <label className="check">
        <input type="checkbox" name="concursos_enabled" defaultChecked={v?.enabled ?? follow.length > 0} /> <span>Quero receber alertas de concursos por e-mail (além do boletim)</span>
      </label>
      <div className="field">
        <label htmlFor="c-prof">Novos concursos compatíveis com a formação</label>
        <select id="c-prof" name="concursos_profile" defaultValue={v?.profile ?? ""}>
          <option value="">Não filtrar por formação</option>
          {Object.entries(STANDARD_PROFILES).map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="c-uf">Estados de interesse (nenhum = todos)</label>
        <select id="c-uf" name="concursos_states" multiple size={5} defaultValue={v?.states ?? []}>
          {UFS.map((u) => (
            <option key={u.uf} value={u.uf}>
              {u.name}
            </option>
          ))}
        </select>
      </div>
      <label className="check">
        <input type="checkbox" name="concursos_federal" defaultChecked={v?.federalEducation} /> <span>Somente instituições federais de ensino</span>
      </label>
      <div className="grid-2">
        <label className="check">
          <input type="checkbox" name="cn_novos" defaultChecked={n.novos} /> <span>Novos concursos</span>
        </label>
        <label className="check">
          <input type="checkbox" name="cn_retificacoes" defaultChecked={n.retificacoes} /> <span>Retificações dos que acompanho</span>
        </label>
        <label className="check">
          <input type="checkbox" name="cn_prorrogacoes" defaultChecked={n.prorrogacoes} /> <span>Prorrogações, suspensões e cancelamentos</span>
        </label>
        <label className="check">
          <input type="checkbox" name="cn_isencao" defaultChecked={n.isencao} /> <span>Fim do prazo de isenção</span>
        </label>
        <label className="check">
          <input type="checkbox" name="cn_encerramento" defaultChecked={n.encerramento} /> <span>Inscrições perto de encerrar</span>
        </label>
      </div>
      <div className="field">
        <label htmlFor="c-days">Avisar com antecedência de</label>
        <select id="c-days" name="concursos_days" defaultValue={String(v?.alertDays ?? 3)}>
          <option value="1">1 dia</option>
          <option value="3">3 dias</option>
          <option value="7">7 dias</option>
          <option value="15">15 dias</option>
        </select>
      </div>
      {follow.length > 0 && (
        <fieldset>
          <legend>Concursos que acompanho</legend>
          {follow.map((f) => (
            <label key={f.id} className="check">
              <input type="checkbox" name="concursos_followed" value={f.id} defaultChecked /> <span>{f.title}</span>
            </label>
          ))}
        </fieldset>
      )}
    </fieldset>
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

export function SubscribeForm({ areas, categories, enabled, follow = [] }: { areas: Opt[]; categories: Opt[]; enabled: boolean; follow?: FollowOpt[] }) {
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
        <ConcursoAlertFields follow={follow} />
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

export function PreferencesForm({ token, areas, categories, value, frequency, name, follow = [] }: { token: string; areas: Opt[]; categories: Opt[]; value: SubscriberInterests; frequency: string; name: string; follow?: FollowOpt[] }) {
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
        <ConcursoAlertFields value={value.concursos} follow={follow} />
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
