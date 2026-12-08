"use client";

import { useActionState } from "react";
import { createUserAction, resetPasswordAction, type UserFormState } from "@/app/admin/usuarios/actions";

const INITIAL: UserFormState = { ok: false, message: "", errors: {} };

function TempPassword({ state }: { state: UserFormState }) {
  if (!state.tempPassword) return null;
  return (
    <div className="notice notice-ok">
      <p style={{ margin: "0 0 0.4rem" }}>
        Senha temporária de <strong>{state.email}</strong> (exibida apenas agora; o usuário deverá trocá-la no primeiro acesso):
      </p>
      <p className="secret-box" style={{ margin: 0 }}>
        {state.tempPassword}
      </p>
      <p className="small" style={{ margin: "0.4rem 0 0" }}>
        Entregue-a por um canal privado (pessoalmente ou mensagem direta), nunca em grupos ou listas.
      </p>
    </div>
  );
}

export function CreateUserForm({ roles, commissions }: { roles: Record<string, string>; commissions: Record<string, string> }) {
  const [state, action, pending] = useActionState(createUserAction, INITIAL);
  const e = state.errors;
  return (
    <form action={action} className="form" noValidate>
      <div role="status" aria-live="polite">
        {state.message && !state.ok && <p className="notice notice-error">{state.message}</p>}
        <TempPassword state={state} />
      </div>
      <div className="form-row">
        <div className="field">
          <label htmlFor="nu-name">
            Nome <span className="req">*</span>
          </label>
          <input id="nu-name" name="name" required aria-invalid={!!e.name || undefined} />
          {e.name && <p className="field-error">{e.name}</p>}
        </div>
        <div className="field">
          <label htmlFor="nu-email">
            E-mail <span className="req">*</span>
          </label>
          <input id="nu-email" name="email" type="email" required aria-invalid={!!e.email || undefined} />
          {e.email && <p className="field-error">{e.email}</p>}
        </div>
      </div>
      <div className="form-row">
        <div className="field">
          <label htmlFor="nu-role">Perfil</label>
          <select id="nu-role" name="role" defaultValue="colaborador">
            {Object.entries(roles).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="nu-commission">Comissão (perfil “Responsável por comissão”)</label>
          <select id="nu-commission" name="commissionId" defaultValue="" aria-invalid={!!e.commissionId || undefined}>
            <option value="">—</option>
            {Object.entries(commissions).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          {e.commissionId && <p className="field-error">{e.commissionId}</p>}
        </div>
      </div>
      <div className="btn-row">
        <button className="btn btn-small" type="submit" disabled={pending}>
          {pending ? "Criando…" : "Criar usuário"}
        </button>
      </div>
    </form>
  );
}

export function ResetPasswordForm({ id, name }: { id: number; name: string }) {
  const [state, action, pending] = useActionState(resetPasswordAction, INITIAL);
  return (
    <form
      action={action}
      onSubmit={(ev) => {
        if (!window.confirm(`Gerar nova senha temporária para ${name}? A senha atual deixará de funcionar.`)) ev.preventDefault();
      }}
    >
      <input type="hidden" name="recordId" value={id} />
      <button className="btn btn-quiet btn-small" type="submit" disabled={pending}>
        {pending ? "Gerando…" : "Redefinir senha"}
      </button>
      <div role="status" aria-live="polite">
        {state.message && !state.ok && <p className="notice notice-error">{state.message}</p>}
        <TempPassword state={state} />
      </div>
    </form>
  );
}
