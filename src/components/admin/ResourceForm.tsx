"use client";

import { useActionState, useEffect, useRef } from "react";
import { saveResource, type SaveState } from "@/app/admin/[resource]/actions";

export type ClientField = {
  name: string;
  label: string;
  type: string;
  required?: boolean;
  hint?: string;
  emptyLabel?: string;
  createOnly?: boolean;
  group?: string;
};

type Props = {
  resource: string;
  id: number | null;
  fields: ClientField[];
  options: Record<string, Record<string, string>>;
  values: Record<string, string | boolean | string[]>;
  status: { field: string; options: Record<string, string>; value: string; canPublish: boolean; draftLabel: string } | null;
  submitLabel: string;
  /** Sugestão de origem (ao converter uma sugestão aprovada em registro). */
  fromSuggestion?: number;
};

const INITIAL: SaveState = { ok: false, message: "", errors: {} };

export function ResourceForm({ resource, id, fields, options, values, status, submitLabel, fromSuggestion }: Props) {
  const [state, action, pending] = useActionState(saveResource, INITIAL);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.message) ref.current?.focus();
  }, [state]);
  const err = state.errors;

  const groups: { name: string; fields: ClientField[] }[] = [];
  for (const f of fields) {
    const g = f.group ?? "";
    let grp = groups.find((x) => x.name === g);
    if (!grp) {
      grp = { name: g, fields: [] };
      groups.push(grp);
    }
    grp.fields.push(f);
  }

  const renderField = (f: ClientField) => {
    const v = values[f.name];
    const id_ = `f-${f.name}`;
    const describedBy = [f.hint ? `${id_}-hint` : null, err[f.name] ? `${id_}-err` : null].filter(Boolean).join(" ") || undefined;
    const common = { id: id_, name: f.name, "aria-invalid": !!err[f.name] || undefined, "aria-describedby": describedBy };
    const disabled = !!f.createOnly && id !== null;
    let control: React.ReactNode;
    switch (f.type) {
      case "checkbox":
        return (
          <div className="field" key={f.name}>
            <label className="check">
              <input type="checkbox" {...common} defaultChecked={!!v} /> <span>{f.label}</span>
            </label>
            {f.hint && (
              <p className="hint" id={`${id_}-hint`}>
                {f.hint}
              </p>
            )}
          </div>
        );
      case "textarea":
        control = <textarea {...common} rows={4} defaultValue={String(v ?? "")} />;
        break;
      case "positions":
        control = <textarea {...common} rows={10} defaultValue={String(v ?? "")} />;
        break;
      case "decimal":
        control = <input {...common} type="text" inputMode="decimal" defaultValue={String(v ?? "")} />;
        break;
      case "longtext":
      case "links":
      case "members":
      case "committee":
        control = <textarea {...common} rows={f.type === "longtext" ? 12 : 5} defaultValue={String(v ?? "")} />;
        break;
      case "select":
        control = (
          <select {...common} defaultValue={String(v ?? "")} required={f.required}>
            {(!f.required || !v) && <option value="">{f.emptyLabel ?? "Selecione…"}</option>}
            {Object.entries(options[f.name] ?? {}).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        );
        break;
      case "multiselect":
        return (
          <fieldset key={f.name} aria-describedby={describedBy}>
            <legend>{f.label}</legend>
            {Object.entries(options[f.name] ?? {}).map(([k, label]) => (
              <label className="check" key={k}>
                <input type="checkbox" name={f.name} value={k} defaultChecked={Array.isArray(v) && v.includes(k)} /> <span>{label}</span>
              </label>
            ))}
            {f.hint && (
              <p className="hint" id={`${id_}-hint`}>
                {f.hint}
              </p>
            )}
          </fieldset>
        );
      case "datetime":
        control = <input type="datetime-local" {...common} defaultValue={String(v ?? "")} required={f.required} />;
        break;
      case "date":
        control = <input type="date" {...common} defaultValue={String(v ?? "")} required={f.required} />;
        break;
      case "number":
        control = <input type="number" step={1} {...common} defaultValue={String(v ?? "")} required={f.required} />;
        break;
      case "url":
        control = <input type="url" inputMode="url" placeholder="https://" {...common} defaultValue={String(v ?? "")} required={f.required} />;
        break;
      case "email":
        control = <input type="email" {...common} defaultValue={String(v ?? "")} required={f.required} />;
        break;
      case "color":
        control = <input type="color" {...common} defaultValue={String(v || "#00675D")} required={f.required} style={{ width: 80, height: 38, padding: 2 }} />;
        break;
      default:
        control = <input type="text" {...common} defaultValue={String(v ?? "")} required={f.required} disabled={disabled} />;
    }
    return (
      <div className="field" key={f.name}>
        <label htmlFor={id_}>
          {f.label}
          {f.required && <span className="req"> *</span>}
        </label>
        {control}
        {f.hint && (
          <p className="hint" id={`${id_}-hint`}>
            {f.hint}
          </p>
        )}
        {err[f.name] && (
          <p className="field-error" id={`${id_}-err`}>
            {err[f.name]}
          </p>
        )}
      </div>
    );
  };

  return (
    <form action={action} className="form" noValidate>
      <div ref={ref} tabIndex={-1} role="status" aria-live="polite">
        {state.message && <div className={`notice ${state.ok ? "notice-ok" : "notice-error"}`}>{state.message}</div>}
      </div>
      <input type="hidden" name="__resource" value={resource} />
      <input type="hidden" name="__id" value={id ?? ""} />
      {fromSuggestion ? <input type="hidden" name="__suggestion" value={fromSuggestion} /> : null}
      {groups.map((g) =>
        g.name ? (
          <fieldset key={g.name}>
            <legend>{g.name}</legend>
            {g.fields.map(renderField)}
          </fieldset>
        ) : (
          <div key="_">{g.fields.map(renderField)}</div>
        ),
      )}
      {status && (
        <fieldset>
          <legend>Publicação</legend>
          {status.canPublish ? (
            <div className="field">
              <label htmlFor="f-status">Situação</label>
              <select id="f-status" name={status.field} defaultValue={status.value}>
                {Object.entries(status.options).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <p className="small">
              Situação: <strong>{status.options[status.value] ?? status.draftLabel}</strong>. Seu perfil cria rascunhos; a publicação é feita pela representação discente, secretaria ou administração.
            </p>
          )}
        </fieldset>
      )}
      <div className="btn-row">
        <button className="btn" type="submit" disabled={pending}>
          {pending ? "Salvando…" : submitLabel}
        </button>
      </div>
    </form>
  );
}
