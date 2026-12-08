"use client";

import Papa from "papaparse";
import { useRef, useState } from "react";
import { importAppendAction, importCancelAction, importFinishAction, importStartAction } from "@/app/admin/classificacao/actions";

type Mapping = { issn: string; eissn: string; title: string; value: string; category: string };
const EMPTY: Mapping = { issn: "", eissn: "", title: "", value: "", category: "" };
const CHUNK = 1000;

/** Sugestão de mapeamento a partir dos nomes das colunas (pode ser ajustada pelo usuário). */
const GUESS: Record<keyof Mapping, RegExp> = {
  issn: /^(print[\s_-]*)?issn(\s*\(print\))?$|^issn[\s_-]*(impresso|1)?$/i,
  eissn: /e-?issn|online[\s_-]*issn|issn[\s_-]*\(online\)|issn[\s_-]*eletr/i,
  title: /^(journal[\s_-]*)?(title|name)$|^t[ií]tulo|^peri[oó]dico|^journal$|^source[\s_-]*title/i,
  value: /quartile|quartil|rating|^ajg|^abs|ranking|estrato|qualis|impacto|impact/i,
  category: /^(field|area|[áa]rea|categor|subject|for[\s_-]*code|field of research)/i,
};

function guessMapping(headers: string[], base: string): Mapping {
  const m: Mapping = { ...EMPTY };
  for (const k of Object.keys(GUESS) as (keyof Mapping)[]) {
    const h = headers.find((x) => GUESS[k].test(x.trim()) && !Object.values(m).includes(x));
    if (h) m[k] = h;
  }
  // SJR: a coluna "Issn" traz ISSN impresso e eletrônico juntos; o quartil está em "SJR Best Quartile".
  if (base === "SJR") {
    const q = headers.find((h) => /best quartile/i.test(h));
    if (q) m.value = q;
  }
  if (base === "SCIELO") m.value = "";
  return m;
}

export function IndicatorImporter({ bases }: { bases: Record<string, { name: string; officialUrl: string; note: string }> }) {
  const [base, setBase] = useState("ABDC");
  const [encoding, setEncoding] = useState("UTF-8");
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [fileName, setFileName] = useState<string | null>(null);
  const [mapping, setMapping] = useState<Mapping>(EMPTY);
  const [status, setStatus] = useState<{ kind: "info" | "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const yearRef = useRef<HTMLInputElement>(null);
  const urlRef = useRef<HTMLInputElement>(null);
  const notesRef = useRef<HTMLTextAreaElement>(null);

  function onFile(file: File | undefined) {
    setStatus(null);
    setRows([]);
    setHeaders([]);
    if (!file) return;
    if (file.size > 40 * 1024 * 1024) {
      setStatus({ kind: "error", text: "Arquivo grande demais (limite de 40 MB)." });
      return;
    }
    setFileName(file.name);
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: "greedy",
      encoding,
      complete: (res) => {
        const hs = (res.meta.fields ?? []).filter(Boolean);
        setHeaders(hs);
        setRows(res.data);
        setMapping(guessMapping(hs, base));
        setStatus({ kind: "info", text: `${res.data.length} linhas lidas, ${hs.length} colunas. Confira o mapeamento abaixo.` });
      },
      error: (err) => setStatus({ kind: "error", text: `Não foi possível ler o arquivo: ${err.message}` }),
    });
  }

  const mapped = (r: Record<string, string>) => ({
    issn: mapping.issn ? r[mapping.issn] ?? null : null,
    eissn: mapping.eissn ? r[mapping.eissn] ?? null : null,
    title: mapping.title ? r[mapping.title] ?? null : null,
    value: mapping.value ? (r[mapping.value] ?? "").toString().slice(0, 100) || null : null,
    category: mapping.category ? (r[mapping.category] ?? "").toString().slice(0, 300) || null : null,
  });
  const usable = rows.map(mapped).filter((r) => (r.issn || r.eissn || r.title) && (base === "SCIELO" || r.value));

  async function runImport() {
    if (!usable.length) {
      setStatus({ kind: "error", text: "Nenhuma linha com identificação (ISSN ou título) e valor. Revise o mapeamento." });
      return;
    }
    const year = yearRef.current?.value ? Number(yearRef.current.value) : null;
    const sourceUrl = urlRef.current?.value.trim() || null;
    setBusy(true);
    setProgress(0);
    setStatus({ kind: "info", text: "Iniciando importação…" });
    const start = await importStartAction({ base, referenceYear: year, sourceUrl, fileName, notes: notesRef.current?.value.trim() || null });
    if (!start.ok) {
      setBusy(false);
      setStatus({ kind: "error", text: start.message });
      return;
    }
    try {
      for (let i = 0; i < usable.length; i += CHUNK) {
        const r = await importAppendAction(start.id, usable.slice(i, i + CHUNK));
        if (!r.ok) throw new Error(r.message ?? "Falha ao enviar lote");
        setProgress(Math.min(usable.length, i + CHUNK));
      }
      setStatus({ kind: "info", text: "Concluindo e recalculando classificações…" });
      const fin = await importFinishAction(start.id);
      setStatus({ kind: fin.ok ? "ok" : "error", text: fin.message });
      if (fin.ok) {
        setRows([]);
        setHeaders([]);
      }
    } catch (err) {
      await importCancelAction(start.id);
      setStatus({ kind: "error", text: `Importação interrompida e desfeita: ${(err as Error).message}` });
    } finally {
      setBusy(false);
    }
  }

  const info = bases[base];
  return (
    <div className="form">
      <div className="form-row">
        <div className="field">
          <label htmlFor="imp-base">Base</label>
          <select id="imp-base" value={base} onChange={(e) => { setBase(e.target.value); if (headers.length) setMapping(guessMapping(headers, e.target.value)); }} disabled={busy}>
            {Object.entries(bases).map(([k, v]) => (
              <option key={k} value={k}>
                {v.name}
              </option>
            ))}
          </select>
          {info && (
            <p className="hint">
              {info.note}{" "}
              <a href={info.officialUrl} target="_blank" rel="noopener noreferrer">
                Site oficial
              </a>
            </p>
          )}
        </div>
        <div className="field">
          <label htmlFor="imp-year">Ano de referência da lista</label>
          <input id="imp-year" ref={yearRef} type="number" min={1990} max={2100} placeholder="Ex.: 2024" disabled={busy} />
        </div>
      </div>
      <div className="field">
        <label htmlFor="imp-url">Endereço de onde a lista foi obtida</label>
        <input id="imp-url" ref={urlRef} type="url" placeholder={info?.officialUrl} disabled={busy} />
        <p className="hint">Fica registrado como evidência em cada classificação calculada com esta lista.</p>
      </div>
      <div className="form-row">
        <div className="field">
          <label htmlFor="imp-file">Arquivo CSV</label>
          <input id="imp-file" type="file" accept=".csv,text/csv,.txt" onChange={(e) => onFile(e.target.files?.[0])} disabled={busy} />
          <p className="hint">Planilhas do Excel: salve como “CSV UTF-8” antes de importar. Separador vírgula ou ponto e vírgula.</p>
        </div>
        <div className="field">
          <label htmlFor="imp-enc">Codificação</label>
          <select id="imp-enc" value={encoding} onChange={(e) => setEncoding(e.target.value)} disabled={busy}>
            <option value="UTF-8">UTF-8</option>
            <option value="ISO-8859-1">ISO-8859-1 (Latin-1)</option>
            <option value="windows-1252">Windows-1252</option>
          </select>
          <p className="hint">Se aparecerem caracteres estranhos, troque e selecione o arquivo de novo.</p>
        </div>
      </div>

      {headers.length > 0 && (
        <fieldset>
          <legend>Mapeamento de colunas</legend>
          <div className="form-row-3">
            {(
              [
                ["issn", "ISSN"],
                ["eissn", "ISSN eletrônico"],
                ["title", "Título do periódico"],
                ["value", base === "SPELL" ? "Fator de impacto (5 anos, sem autocitação)" : base === "SCIELO" ? "Valor (opcional)" : "Classificação / quartil"],
                ["category", "Área ou categoria (opcional)"],
              ] as [keyof Mapping, string][]
            ).map(([k, label]) => (
              <div className="field" key={k}>
                <label htmlFor={`map-${k}`}>{label}</label>
                <select id={`map-${k}`} value={mapping[k]} onChange={(e) => setMapping({ ...mapping, [k]: e.target.value })} disabled={busy}>
                  <option value="">(nenhuma)</option>
                  {headers.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
          <p className="small">
            {usable.length} de {rows.length} linhas serão importadas (com ISSN ou título{base === "SCIELO" ? "" : " e valor"}).
          </p>
          <div className="table-wrap">
            <table className="data-table">
              <caption className="small">Prévia das primeiras linhas</caption>
              <thead>
                <tr>
                  <th scope="col">ISSN</th>
                  <th scope="col">ISSN eletrônico</th>
                  <th scope="col">Título</th>
                  <th scope="col">Valor</th>
                  <th scope="col">Categoria</th>
                </tr>
              </thead>
              <tbody>
                {usable.slice(0, 5).map((r, i) => (
                  <tr key={i}>
                    <td className="small">{r.issn}</td>
                    <td className="small">{r.eissn}</td>
                    <td className="small">{r.title}</td>
                    <td className="small">{r.value}</td>
                    <td className="small">{r.category}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="field">
            <label htmlFor="imp-notes">Observações</label>
            <textarea id="imp-notes" ref={notesRef} rows={2} disabled={busy} />
          </div>
          <div className="btn-row">
            <button type="button" className="btn btn-small" onClick={runImport} disabled={busy || !usable.length}>
              {busy ? `Importando… ${progress}/${usable.length}` : `Importar ${usable.length} linhas`}
            </button>
          </div>
          <p className="hint">A nova lista substitui a anterior da mesma base (que fica no histórico) e as classificações são recalculadas.</p>
        </fieldset>
      )}
      <div role="status" aria-live="polite">
        {status && <p className={`notice ${status.kind === "ok" ? "notice-ok" : status.kind === "error" ? "notice-error" : ""}`}>{status.text}</p>}
      </div>
    </div>
  );
}
