"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import type { DeadlineItem } from "@/lib/queries";
import { formatDateIso } from "@/lib/dates";
import { DemoTag, LevelTag } from "./ui";

const TABS = [7, 15, 30] as const;
const KIND: Record<DeadlineItem["kind"], string> = { chamada: "Chamada de artigos", congresso: "Congresso", edital: "Edital/bolsa" };

/** Seção "Prazos próximos" com abas acessíveis (setas do teclado alternam entre 7, 15 e 30 dias). */
export function DeadlineTabs({ items }: { items: DeadlineItem[] }) {
  const [tab, setTab] = useState<(typeof TABS)[number]>(15);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const list = items.filter((i) => i.days <= tab);
  return (
    <div className="tabs">
      <div role="tablist" aria-label="Período">
        {TABS.map((t, i) => (
          <button
            key={t}
            ref={(el) => {
              refs.current[i] = el;
            }}
            role="tab"
            type="button"
            id={`prazo-tab-${t}`}
            aria-selected={tab === t}
            aria-controls="prazo-painel"
            tabIndex={tab === t ? 0 : -1}
            onClick={() => setTab(t)}
            onKeyDown={(e) => {
              if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
              const next = (i + (e.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length;
              setTab(TABS[next]);
              refs.current[next]?.focus();
            }}
          >
            Próximos {t} dias ({items.filter((x) => x.days <= t).length})
          </button>
        ))}
      </div>
      <div role="tabpanel" id="prazo-painel" aria-labelledby={`prazo-tab-${tab}`}>
        {list.length === 0 ? (
          <p className="empty">Nenhum prazo confirmado nos próximos {tab} dias. Itens ainda em verificação não aparecem aqui.</p>
        ) : (
          <ul className="item-list">
            {list.slice(0, 12).map((d) => (
              <li key={d.key}>
                <p className="item-title">
                  <Link href={d.url}>{d.title}</Link> {d.isDemo && <DemoTag />}
                </p>
                <p className="item-meta">
                  <span className={`days-left${d.days <= 7 ? " urgent" : ""}`}>
                    {d.days === 0 ? "encerra hoje" : d.days === 1 ? "falta 1 dia" : `faltam ${d.days} dias`}
                  </span>
                  <span>
                    prazo <time dateTime={d.date}>{formatDateIso(d.date)}</time>
                  </span>
                  <span>{KIND[d.kind]}</span>
                  {d.context && <span>{d.context}</span>}
                  {d.kind === "chamada" && (
                    <span>
                      Área 27 (estimada): <LevelTag level={d.level} />
                    </span>
                  )}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
