"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CalendarItem } from "@/lib/calendar/items";
import { googleCalendarUrl } from "@/lib/calendar/ics";
import { addDaysIso, formatDateIso, monthNamePt, toIsoDate, zonedParts } from "@/lib/dates";

type Category = { slug: string; name: string; color: string };
type View = "mes" | "semana" | "ano" | "lista";
const VIEWS: { key: View; label: string }[] = [
  { key: "mes", label: "Mês" },
  { key: "semana", label: "Semana" },
  { key: "ano", label: "Ano" },
  { key: "lista", label: "Lista" },
];
const WEEKDAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const WD_SHORT = ["D", "S", "T", "Q", "Q", "S", "S"];

const pad = (n: number) => String(n).padStart(2, "0");
const weekday = (iso: string) => new Date(iso + "T12:00:00Z").getUTCDay();
const monthStart = (iso: string) => iso.slice(0, 8) + "01";
const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const addMonths = (iso: string, n: number) => {
  const [y, m] = iso.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-01`;
};

function range(view: View, anchor: string): { from: string; to: string } {
  const [y, m] = anchor.split("-").map(Number);
  if (view === "ano") return { from: `${y}-01-01`, to: `${y}-12-31` };
  if (view === "semana") {
    const from = addDaysIso(anchor, -weekday(anchor));
    return { from, to: addDaysIso(from, 6) };
  }
  const first = monthStart(anchor);
  const last = `${y}-${pad(m)}-${pad(daysInMonth(y, m))}`;
  if (view === "lista") return { from: first, to: last };
  return { from: addDaysIso(first, -weekday(first)), to: addDaysIso(last, 6 - weekday(last)) };
}

/** Dias (ISO) cobertos por um item: eventos de vários dias aparecem em cada dia. */
function itemDays(it: CalendarItem): string[] {
  const start = toIsoDate(new Date(it.start));
  if (!it.end) return [start];
  // Fim exclusivo para itens de dia inteiro
  const endInstant = new Date(new Date(it.end).getTime() - (it.allDay ? 1 : 0));
  const end = toIsoDate(endInstant);
  const out: string[] = [];
  for (let d = start; d <= end && out.length < 62; d = addDaysIso(d, 1)) out.push(d);
  return out;
}

function timeLabel(it: CalendarItem) {
  if (it.allDay) return it.isDeadline ? "Prazo" : "Dia inteiro";
  const p = zonedParts(new Date(it.start));
  return `${pad(p.hour)}h${pad(p.minute)}`;
}

export function CalendarView({ categories, today, siteUrl, initial }: { categories: Category[]; today: string; siteUrl: string; initial: { view: View; date: string; cats: string[]; q: string } }) {
  const [view, setView] = useState<View>(initial.view);
  const [anchor, setAnchor] = useState(initial.date);
  const [cats, setCats] = useState<string[]>(initial.cats);
  const [q, setQ] = useState(initial.q);
  const [qDebounced, setQDebounced] = useState(initial.q);
  const [items, setItems] = useState<CalendarItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const liveRef = useRef<HTMLParagraphElement>(null);
  const catMap = useMemo(() => new Map(categories.map((c) => [c.slug, c])), [categories]);
  const { from, to } = range(view, anchor);

  useEffect(() => {
    const t = setTimeout(() => setQDebounced(q), 350);
    return () => clearTimeout(t);
  }, [q]);

  const params = useMemo(() => {
    const p = new URLSearchParams();
    if (cats.length && cats.length < categories.length) p.set("cat", cats.join(","));
    if (qDebounced.trim()) p.set("q", qDebounced.trim());
    return p;
  }, [cats, qDebounced, categories.length]);

  useEffect(() => {
    let cancel = false;
    setLoading(true);
    setError(null);
    const p = new URLSearchParams(params);
    p.set("de", from);
    p.set("ate", to);
    fetch(`/api/calendario/eventos?${p}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data: CalendarItem[]) => {
        if (!cancel) setItems(data);
      })
      .catch(() => !cancel && setError("Não foi possível carregar as atividades. Tente novamente."))
      .finally(() => !cancel && setLoading(false));
    // Mantém o estado na URL (compartilhável)
    const u = new URLSearchParams(params);
    u.set("vista", view);
    u.set("data", anchor);
    window.history.replaceState(null, "", `/calendario?${u}`);
    return () => {
      cancel = true;
    };
  }, [from, to, params, view, anchor]);

  const byDay = useMemo(() => {
    const m = new Map<string, CalendarItem[]>();
    for (const it of items) for (const d of itemDays(it)) {
      if (!m.has(d)) m.set(d, []);
      m.get(d)!.push(it);
    }
    return m;
  }, [items]);

  const [ay, am] = anchor.split("-").map(Number);
  const title =
    view === "ano"
      ? String(ay)
      : view === "semana"
        ? `Semana de ${formatDateIso(from)} a ${formatDateIso(to)}`
        : `${monthNamePt(am - 1)[0].toUpperCase()}${monthNamePt(am - 1).slice(1)} de ${ay}`;

  const move = useCallback(
    (dir: -1 | 1) => {
      if (view === "ano") setAnchor(`${ay + dir}-${pad(am)}-01`);
      else if (view === "semana") setAnchor(addDaysIso(anchor, 7 * dir));
      else setAnchor(addMonths(anchor, dir));
      setSelected(null);
    },
    [view, anchor, ay, am],
  );

  useEffect(() => {
    if (liveRef.current && !loading) liveRef.current.textContent = `${title}: ${items.length} atividade(s).`;
  }, [loading, items.length, title]);

  const toggleCat = (slug: string) => setCats((cs) => (cs.includes(slug) ? cs.filter((c) => c !== slug) : [...cs, slug]));
  const exportParams = new URLSearchParams(params);
  const pdfParams = new URLSearchParams(params);
  pdfParams.set("ano", String(ay));
  pdfParams.set("mes", String(am));

  const chip = (it: CalendarItem) => {
    const c = catMap.get(it.category);
    return (
      <Link key={it.uid} href={it.url} className="cal-chip" style={{ ["--c" as string]: c?.color ?? "#555" }} title={`${timeLabel(it)} — ${it.title}`}>
        <span className="t">
          {!it.allDay && <strong>{timeLabel(it)} </strong>}
          {it.title}
          {it.isDemo ? " [demonstrativo]" : ""}
        </span>
        <span className="visually-hidden">
          {" "}
          — {c?.name}
          {it.allDay ? "" : `, ${timeLabel(it)}`}
        </span>
      </Link>
    );
  };

  const listItem = (it: CalendarItem) => {
    const c = catMap.get(it.category);
    return (
      <li key={it.uid + it.start}>
        <p className="item-title">
          <Link href={it.url}>{it.title}</Link> {it.isDemo && <span className="tag tag-demo">Demonstrativo</span>}
        </p>
        <p className="item-meta">
          <span>{timeLabel(it)}</span>
          {c && (
            <span className="tag">
              <span className="cat-dot" style={{ background: c.color }} aria-hidden="true" />
              {c.name}
            </span>
          )}
          {it.modality && <span>{it.modality}</span>}
          {it.location && <span>{it.location}</span>}
          <span>
            <a href={googleCalendarUrl(it, siteUrl)} target="_blank" rel="noopener noreferrer">
              Google Agenda<span className="visually-hidden"> (abre em nova aba)</span>
            </a>
          </span>
          {it.registrationUrl && (
            <span>
              <a href={it.registrationUrl} target="_blank" rel="noopener noreferrer">
                {it.isDeadline ? "Submissão" : "Inscrição"}
                <span className="visually-hidden"> (abre em nova aba)</span>
              </a>
            </span>
          )}
        </p>
      </li>
    );
  };

  return (
    <div className="layout-sidebar-left">
      <aside className="filters no-print" aria-label="Filtros do calendário">
        <h2>Filtrar atividades</h2>
        <div className="field">
          <label htmlFor="cal-q">Palavra-chave</label>
          <input id="cal-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ex.: qualificação, EnANPAD" />
        </div>
        <fieldset>
          <legend>Categorias</legend>
          {categories.map((c) => (
            <label key={c.slug} className="check">
              <input type="checkbox" checked={cats.length === 0 || cats.includes(c.slug)} onChange={() => (cats.length === 0 ? setCats(categories.filter((x) => x.slug !== c.slug).map((x) => x.slug)) : toggleCat(c.slug))} />
              <span className="cat-dot" style={{ background: c.color, marginTop: "0.45rem" }} aria-hidden="true" />
              <span>{c.name}</span>
            </label>
          ))}
          <div className="btn-row" style={{ margin: "0.4rem 0 0.6rem" }}>
            <button type="button" className="btn btn-quiet btn-small" onClick={() => setCats([])}>
              Todas
            </button>
            <button type="button" className="btn btn-quiet btn-small" onClick={() => setCats(["__nenhuma__"])}>
              Nenhuma
            </button>
          </div>
        </fieldset>
        <h2 style={{ marginTop: "1rem" }}>Exportar</h2>
        <ul className="small" style={{ paddingLeft: "1.1rem", margin: 0 }}>
          <li>
            <a href={`/api/calendario/ics?${exportParams}`}>Arquivo ICS (Google, Outlook, Apple)</a>
          </li>
          <li>
            <a href={`/api/calendario/pdf?${pdfParams}`}>PDF de {monthNamePt(am - 1)} de {ay}</a>
          </li>
        </ul>
        <p className="small muted" style={{ marginTop: "0.6rem" }}>
          Para assinar e receber atualizações automáticas, copie o endereço do arquivo ICS e adicione-o como “calendário por URL” no seu aplicativo de agenda.
        </p>
      </aside>

      <div>
        <div className="cal-toolbar">
          <div className="cal-nav">
            <button type="button" className="btn btn-quiet btn-small" onClick={() => move(-1)} aria-label="Período anterior">
              ‹ Anterior
            </button>
            <button
              type="button"
              className="btn btn-quiet btn-small"
              onClick={() => {
                setAnchor(today);
                setSelected(null);
              }}
            >
              Hoje
            </button>
            <button type="button" className="btn btn-quiet btn-small" onClick={() => move(1)} aria-label="Próximo período">
              Próximo ›
            </button>
          </div>
          <h2 aria-live="off">{title}</h2>
          <div className="cal-views" role="group" aria-label="Visualização">
            {VIEWS.map((v) => (
              <button key={v.key} type="button" className="btn btn-quiet btn-small" aria-pressed={view === v.key} onClick={() => setView(v.key)}>
                {v.label}
              </button>
            ))}
          </div>
        </div>
        <p ref={liveRef} className="visually-hidden" role="status" aria-live="polite" />
        {error && <div className="notice notice-error">{error}</div>}
        {loading && <p className="small muted">Carregando…</p>}

        {view === "mes" && (
          <div className="table-wrap">
            <table className="cal-month">
              <caption className="visually-hidden">Atividades de {title}</caption>
              <thead>
                <tr>
                  {WEEKDAYS.map((w) => (
                    <th key={w} scope="col">
                      <span aria-hidden="true">{w.slice(0, 3)}</span>
                      <span className="visually-hidden">{w}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000 + 1) / 7 }, (_, w) => (
                  <tr key={w}>
                    {Array.from({ length: 7 }, (_, d) => {
                      const iso = addDaysIso(from, w * 7 + d);
                      const list = byDay.get(iso) ?? [];
                      const out = iso.slice(0, 7) !== anchor.slice(0, 7);
                      return (
                        <td key={iso} className={`${out ? "out" : ""}${iso === today ? " today" : ""}`}>
                          <div className="cal-daynum">
                            {Number(iso.slice(8))}
                            {iso === today && <span className="visually-hidden"> (hoje)</span>}
                          </div>
                          {list.slice(0, 3).map(chip)}
                          {list.length > 3 && (
                            <button
                              type="button"
                              className="cal-more"
                              style={{ background: "none", border: 0, padding: 0, cursor: "pointer", textDecoration: "underline" }}
                              onClick={() => setSelected(iso)}
                            >
                              +{list.length - 3} atividade(s)
                            </button>
                          )}
                          {list.length > 0 && list.length <= 3 && (
                            <button type="button" className="visually-hidden" onClick={() => setSelected(iso)}>
                              Ver lista do dia {formatDateIso(iso)}
                            </button>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {view === "semana" && (
          <div className="cal-week">
            {Array.from({ length: 7 }, (_, i) => {
              const iso = addDaysIso(from, i);
              const list = byDay.get(iso) ?? [];
              return (
                <div key={iso} className={iso === today ? "today" : undefined}>
                  <h3>
                    {WEEKDAYS[i]}, {formatDateIso(iso).slice(0, 5)}
                  </h3>
                  {list.length ? list.map(chip) : <p className="small muted">—</p>}
                </div>
              );
            })}
          </div>
        )}

        {view === "ano" && (
          <div className="cal-year">
            {Array.from({ length: 12 }, (_, mi) => {
              const first = `${ay}-${pad(mi + 1)}-01`;
              const offset = weekday(first);
              const dim = daysInMonth(ay, mi + 1);
              const cells = Array.from({ length: Math.ceil((offset + dim) / 7) * 7 }, (_, k) => k - offset + 1);
              const count = Array.from({ length: dim }, (_, k) => (byDay.get(`${ay}-${pad(mi + 1)}-${pad(k + 1)}`) ?? []).length).reduce((a, b) => a + b, 0);
              return (
                <table key={mi}>
                  <caption>
                    <button
                      type="button"
                      onClick={() => {
                        setAnchor(first);
                        setView("mes");
                      }}
                    >
                      {monthNamePt(mi)[0].toUpperCase() + monthNamePt(mi).slice(1)}
                    </button>{" "}
                    <span className="small muted">({count})</span>
                  </caption>
                  <thead>
                    <tr>
                      {WD_SHORT.map((w, i) => (
                        <th key={i} scope="col" abbr={WEEKDAYS[i]}>
                          {w}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from({ length: cells.length / 7 }, (_, r) => (
                      <tr key={r}>
                        {cells.slice(r * 7, r * 7 + 7).map((day, k) => {
                          if (day < 1 || day > dim) return <td key={k} />;
                          const iso = `${ay}-${pad(mi + 1)}-${pad(day)}`;
                          const n = (byDay.get(iso) ?? []).length;
                          return n ? (
                            <td key={k} className="has">
                              <button
                                type="button"
                                aria-label={`${formatDateIso(iso)}: ${n} atividade(s)`}
                                onClick={() => {
                                  setAnchor(iso);
                                  setView("mes");
                                  setSelected(iso);
                                }}
                              >
                                {day}
                              </button>
                            </td>
                          ) : (
                            <td key={k}>{day}</td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              );
            })}
          </div>
        )}

        {view === "lista" &&
          (items.length === 0 && !loading ? (
            <p className="empty">Nenhuma atividade em {title.toLowerCase()} com os filtros selecionados.</p>
          ) : (
            [...byDay.entries()]
              .filter(([d]) => d >= from && d <= to)
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([d, list]) => (
                <section key={d} className="cal-list-day" aria-labelledby={`dia-${d}`}>
                  <h3 id={`dia-${d}`}>
                    {WEEKDAYS[weekday(d)]}, {formatDateIso(d, "long")}
                  </h3>
                  <ul className="item-list">{list.map(listItem)}</ul>
                </section>
              ))
          ))}

        {selected && view === "mes" && (
          <div className="cal-detail" role="region" aria-label={`Atividades de ${formatDateIso(selected)}`}>
            <div className="btn-row" style={{ justifyContent: "space-between" }}>
              <h3 style={{ margin: 0 }}>
                {WEEKDAYS[weekday(selected)]}, {formatDateIso(selected, "long")}
              </h3>
              <button type="button" className="btn btn-quiet btn-small" onClick={() => setSelected(null)}>
                Fechar
              </button>
            </div>
            <ul className="item-list" style={{ marginTop: "0.6rem" }}>
              {(byDay.get(selected) ?? []).map(listItem)}
            </ul>
          </div>
        )}

        <ul className="cal-legend small" style={{ display: "flex", flexWrap: "wrap", gap: "0.3rem 1rem", marginTop: "1rem" }} aria-label="Legenda de categorias">
          {categories.map((c) => (
            <li key={c.slug} style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
              <span className="cat-dot" style={{ background: c.color }} aria-hidden="true" />
              {c.name}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
