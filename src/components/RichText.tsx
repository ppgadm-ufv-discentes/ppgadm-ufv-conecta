import type { ReactNode } from "react";

const URL_RE = /(https?:\/\/[^\s<>"')\]]+)/g;

function linkify(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(URL_RE)) {
    const i = m.index ?? 0;
    if (i > last) out.push(text.slice(last, i));
    const url = m[1].replace(/[.,;:]+$/, "");
    out.push(
      <a key={i} href={url} rel="noopener noreferrer" target="_blank">
        {url}
        <span className="visually-hidden"> (abre em nova aba)</span>
      </a>,
    );
    last = i + url.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/**
 * Texto simples com parágrafos (linha em branco), listas ("- item") e links automáticos.
 * Não interpreta HTML: o conteúdo é sempre escapado pelo React.
 */
export function RichText({ text }: { text: string | null | undefined }) {
  if (!text) return null;
  const blocks = text.replace(/\r\n/g, "\n").split(/\n{2,}/);
  return (
    <>
      {blocks.map((b, i) => {
        const lines = b.split("\n");
        if (lines.every((l) => /^\s*[-*•]\s+/.test(l))) {
          return (
            <ul key={i}>
              {lines.map((l, k) => (
                <li key={k}>{linkify(l.replace(/^\s*[-*•]\s+/, ""))}</li>
              ))}
            </ul>
          );
        }
        if (/^#{1,3}\s+/.test(b)) return <h2 key={i}>{b.replace(/^#{1,3}\s+/, "")}</h2>;
        return (
          <p key={i}>
            {lines.map((l, k) => (
              <span key={k}>
                {k > 0 && <br />}
                {linkify(l)}
              </span>
            ))}
          </p>
        );
      })}
    </>
  );
}
