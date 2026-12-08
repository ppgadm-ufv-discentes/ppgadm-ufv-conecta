"use client";

import type { ReactNode } from "react";

/** Botão de envio que pede confirmação antes de ações irreversíveis (excluir, descartar, enviar). */
export function ConfirmSubmit({ message, children, className = "btn btn-danger btn-small", name, value }: { message: string; children: ReactNode; className?: string; name?: string; value?: string }) {
  return (
    <button
      type="submit"
      className={className}
      name={name}
      value={value}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
