"use client";

import { useEffect, useState } from "react";

/** Compartilhamento individual: copiar link, WhatsApp, e-mail e compartilhamento nativo do celular. */
export function ShareButtons({ url, title }: { url: string; title: string }) {
  const [copied, setCopied] = useState(false);
  const [canNative, setCanNative] = useState(false);
  useEffect(() => setCanNative("share" in navigator), []);
  const text = `${title} — ${url}`;
  return (
    <div className="btn-row no-print">
      <button
        type="button"
        className="btn btn-quiet btn-small"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            setTimeout(() => setCopied(false), 2500);
          } catch {
            window.prompt("Copie o link:", url);
          }
        }}
      >
        {copied ? "Link copiado" : "Copiar link"}
      </button>
      <a className="btn btn-quiet btn-small" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">
        WhatsApp<span className="visually-hidden"> (abre em nova aba)</span>
      </a>
      <a className="btn btn-quiet btn-small" href={`mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(text)}`}>
        E-mail
      </a>
      {canNative && (
        <button type="button" className="btn btn-quiet btn-small" onClick={() => navigator.share({ title, url }).catch(() => {})}>
          Compartilhar…
        </button>
      )}
      <span role="status" className="visually-hidden">
        {copied ? "Link copiado para a área de transferência" : ""}
      </span>
    </div>
  );
}
