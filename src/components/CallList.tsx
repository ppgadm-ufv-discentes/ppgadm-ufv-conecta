import Link from "next/link";
import { APC_STATUS, AREA_NAME, CALL_TYPES } from "@/lib/catalog";
import { formatDateIso } from "@/lib/dates";
import type { CallRow } from "@/lib/queries";
import { CallStatusTag, DaysLeft, DemoTag, LevelTag } from "./ui";

export function CallList({ rows, showStatus = false }: { rows: CallRow[]; showStatus?: boolean }) {
  return (
    <ul className="item-list">
      {rows.map(({ call, journal, classification }) => (
        <li key={call.id}>
          <p className="item-title">
            <Link href={`/oportunidades/chamadas/${call.slug}`}>{call.titleOriginal}</Link> {call.isDemo && <DemoTag />} {showStatus && call.status !== "confirmada" && <CallStatusTag status={call.status} />}
          </p>
          <p className="item-meta">
            <span>{journal ? `${journal.title}${journal.acronym && journal.acronym !== journal.title ? ` (${journal.acronym})` : ""}` : "Periódico não identificado"}</span>
            <span>
              Área 27 (estimada): <LevelTag level={classification?.level} />
            </span>
            <span>{CALL_TYPES[call.callType] ?? call.callType}</span>
          </p>
          <p className="item-meta">
            <span>
              {call.callType === "fluxo_continuo" ? (
                "Fluxo contínuo"
              ) : call.deadline ? (
                <>
                  Prazo {formatDateIso(call.deadline)} — <DaysLeft iso={call.deadline} />
                </>
              ) : (
                "Prazo não informado"
              )}
            </span>
            <span>{call.scope === "internacional" ? "Internacional" : call.scope === "nacional" ? "Nacional" : "Abrangência não informada"}</span>
            <span>{APC_STATUS[call.apcStatus] ?? call.apcStatus}</span>
            {call.areas.length > 0 && <span>{call.areas.slice(0, 3).map((a) => AREA_NAME[a] ?? a).join(", ")}</span>}
            {call.adherenceScore > 0 && <span>Aderência às linhas: {call.adherenceScore}%</span>}
          </p>
        </li>
      ))}
    </ul>
  );
}
