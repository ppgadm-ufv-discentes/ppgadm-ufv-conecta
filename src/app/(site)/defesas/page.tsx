import Link from "next/link";
import { DateBlock, DemoTag, Empty, PageHeader, SectionHead } from "@/components/ui";
import { DEFENSE_KINDS, MODALITIES } from "@/lib/catalog";
import { formatTime } from "@/lib/dates";
import { getLines, pastDefenses, upcomingDefenses } from "@/lib/queries";

export const metadata = { title: "Defesas e qualificações", description: "Bancas de defesa e qualificação de mestrado e doutorado do PPGADM/UFV." };

type SP = Promise<Record<string, string | undefined>>;

export default async function DefensesPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const [upcoming, past, lines] = await Promise.all([upcomingDefenses(100), pastDefenses(40), getLines()]);
  const lineName = new Map(lines.map((l) => [l.slug, l.name]));
  const filter = <T extends { kind: string; researchLine: string | null }>(rows: T[]) =>
    rows.filter((d) => (!sp.tipo || d.kind.startsWith(sp.tipo)) && (!sp.linha || d.researchLine === sp.linha));
  const up = filter(upcoming);
  const done = filter(past);

  const list = (rows: typeof upcoming) => (
    <ul className="item-list">
      {rows.map((d) => (
        <li key={d.id} className="agenda-item">
          <DateBlock date={d.startsAt} />
          <div>
            <p className="item-title">
              <Link href={`/defesas/${d.slug}`}>{d.title}</Link> {d.isDemo && <DemoTag />}
            </p>
            <p className="item-meta">
              <span>{d.studentName}</span>
              <span>{DEFENSE_KINDS[d.kind]?.label ?? d.kind}</span>
              <span>{formatTime(d.startsAt)}</span>
              {d.modality && <span>{MODALITIES[d.modality] ?? d.modality}</span>}
              {d.researchLine && <span>{lineName.get(d.researchLine) ?? d.researchLine}</span>}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );

  return (
    <>
      <PageHeader
        title="Defesas e qualificações"
        lead="Bancas de mestrado e doutorado do PPGADM/UFV. As bancas aprovadas pela coordenação entram automaticamente no calendário integrado."
      />
      <div className="container layout-2col">
        <div>
          <section className="section" aria-labelledby="proximas">
            <SectionHead title="Próximas bancas" id="proximas" />
            {up.length ? list(up) : <Empty>Nenhuma banca agendada com os filtros selecionados.</Empty>}
          </section>
          <section className="section" aria-labelledby="realizadas">
            <SectionHead title="Bancas realizadas" id="realizadas" />
            {done.length ? list(done) : <Empty>Nenhuma banca realizada registrada.</Empty>}
          </section>
        </div>
        <aside>
          <form className="filters" method="get">
            <h2>Filtrar</h2>
            <div className="field">
              <label htmlFor="tipo">Tipo de banca</label>
              <select id="tipo" name="tipo" defaultValue={sp.tipo ?? ""}>
                <option value="">Todas</option>
                <option value="defesa">Defesas</option>
                <option value="qualificacao">Qualificações</option>
                <option value="defesa-mestrado">Defesas de mestrado</option>
                <option value="defesa-doutorado">Defesas de doutorado</option>
                <option value="qualificacao-mestrado">Qualificações de mestrado</option>
                <option value="qualificacao-doutorado">Qualificações de doutorado</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="linha">Linha de pesquisa</label>
              <select id="linha" name="linha" defaultValue={sp.linha ?? ""}>
                <option value="">Todas</option>
                {lines.map((l) => (
                  <option key={l.slug} value={l.slug}>
                    {l.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="btn-row">
              <button className="btn btn-small" type="submit">
                Aplicar
              </button>
              <Link className="btn btn-quiet btn-small" href="/defesas">
                Limpar
              </Link>
            </div>
          </form>
          <p className="small" style={{ marginTop: "1rem" }}>
            Docentes e discentes podem <Link href="/sugerir?tipo=defesa">enviar dados de uma banca</Link> para publicação, após conferência.
          </p>
        </aside>
      </div>
    </>
  );
}
