"use client";

import { useActionState } from "react";
import { changePasswordAction, type PwState } from "@/app/admin/session-actions";

export function ChangePasswordForm() {
  const [state, action, pending] = useActionState<PwState, FormData>(changePasswordAction, { ok: false, message: "" });
  return (
    <form action={action} className="form" style={{ maxWidth: "28rem" }}>
      <div role="status" aria-live="polite">
        {state.message && <p className={`notice ${state.ok ? "notice-ok" : "notice-error"}`}>{state.message}</p>}
      </div>
      <div className="field">
        <label htmlFor="pw-current">Senha atual</label>
        <input id="pw-current" name="current" type="password" autoComplete="current-password" required />
      </div>
      <div className="field">
        <label htmlFor="pw-next">Nova senha</label>
        <input id="pw-next" name="next" type="password" autoComplete="new-password" minLength={10} required aria-describedby="pw-hint" />
        <p className="hint" id="pw-hint">
          Mínimo de 10 caracteres, combinando letras e números. Uma frase longa é mais segura e mais fácil de lembrar.
        </p>
      </div>
      <div className="field">
        <label htmlFor="pw-confirm">Confirme a nova senha</label>
        <input id="pw-confirm" name="confirm" type="password" autoComplete="new-password" minLength={10} required />
      </div>
      <button className="btn btn-small" type="submit" disabled={pending}>
        {pending ? "Salvando…" : "Alterar senha"}
      </button>
      <p className="small muted">Após a troca, todas as sessões abertas são encerradas e você entra novamente com a nova senha.</p>
    </form>
  );
}
