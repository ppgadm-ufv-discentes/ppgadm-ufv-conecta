"use client";

import Link from "next/link";
import { useActionState } from "react";
import { analyzeInstagramPost, type ImportState } from "@/app/admin/instagram/actions";

const INITIAL: ImportState = {};

export function InstagramImporter() {
  const [state, action, pending] = useActionState(analyzeInstagramPost, INITIAL);
  const v = state.values;
  const r = state.result;

  return (
    <div style={{ maxWidth: "52rem" }}>
      <form action={action} className="form" aria-describedby="ig-ajuda">
        <div className="field">
          <label htmlFor="ig-url">Link do post</label>
          <input id="ig-url" name="url" type="url" required placeholder="https://www.instagram.com/p/…/" defaultValue={v?.url ?? ""} key={`u-${v?.url ?? ""}`} />
          <p className="hint">No Instagram, use “Compartilhar” → “Copiar link”.</p>
        </div>
        <div className="field">
          <label htmlFor="ig-caption">Legenda do post</label>
          <textarea id="ig-caption" name="caption" rows={12} required maxLength={5000} defaultValue={v?.caption ?? ""} key={`c-${v?.caption?.length ?? 0}`} />
          <p className="hint">Copie o texto completo da legenda, com emojis e tudo. O portal não acessa o Instagram: ele lê apenas o que você colar aqui.</p>
        </div>
        <div className="field">
          <label htmlFor="ig-date">Data do post (opcional)</label>
          <input id="ig-date" name="postedAt" type="date" defaultValue={v?.postedAt ?? ""} key={`d-${v?.postedAt ?? ""}`} />
          <p className="hint">Ajuda a descobrir o ano quando a legenda traz só dia e mês. Em branco, vale a data de hoje.</p>
        </div>
        <div className="btn-row">
          <button className="btn" type="submit" disabled={pending}>
            {pending ? "Lendo a legenda…" : "Ler legenda"}
          </button>
        </div>
      </form>

      <div role="status" aria-live="polite">
        {state.error && <p className="notice notice-error">{state.error}</p>}
        {r && (
          <section className="section box">
            <h2 style={{ fontSize: "1.1rem", marginTop: 0 }}>O que encontrei na legenda</h2>
            <dl className="dl-grid">
              {r.rows.map((row) => (
                <div key={row.label} style={{ display: "contents" }}>
                  <dt>{row.label}</dt>
                  <dd style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                    {row.value}
                    {row.hint && <span className="small muted" style={{ display: "block" }}>{row.hint}</span>}
                  </dd>
                </div>
              ))}
            </dl>

            {r.duplicates.length > 0 && (
              <div className="notice notice-error">
                <p style={{ margin: 0 }}>Este post já foi usado em:</p>
                <ul style={{ margin: "0.3rem 0 0" }}>
                  {r.duplicates.map((d) => (
                    <li key={d.href}>
                      <Link href={d.href}>{d.label}</Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {r.warnings.length > 0 && (
              <div className="notice">
                <p style={{ margin: 0 }}>
                  <strong>Confira antes de salvar:</strong>
                </p>
                <ul style={{ margin: "0.3rem 0 0" }}>
                  {r.warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              </div>
            )}

            <h3 style={{ fontSize: "1rem" }}>Criar registro</h3>
            <p className="small">
              Abre o formulário já preenchido, com o link do post como referência. Nada é salvo até você conferir e clicar em “Criar”; escolha a situação (rascunho ou publicado) no próprio formulário.
            </p>
            <div className="btn-row" style={{ flexWrap: "wrap" }}>
              {r.options.map((o) => (
                <Link key={o.kind} href={o.href} className={o.recommended ? "btn btn-small" : "btn btn-quiet btn-small"}>
                  {o.label}
                  {o.recommended ? " (sugerido)" : ""}
                </Link>
              ))}
            </div>
            <p className="small muted">
              Post: <a href={r.permalink} target="_blank" rel="noopener noreferrer">{r.permalink}</a>
            </p>
          </section>
        )}
      </div>
    </div>
  );
}
