import Link from "next/link";
import { EventList } from "@/components/EventList";
import { Empty, PageHeader, SectionHead } from "@/components/ui";
import { TRAINING_TYPES } from "@/lib/catalog";
import { upcomingEvents } from "@/lib/queries";

export const metadata = {
  title: "Formação discente",
  description: "Palestras, minicursos, oficinas, seminários, capacitações metodológicas, cursos de software, escrita científica, internacionalização e o Projeto II Teorias em Debate.",
};

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function TrainingPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const tipo = typeof sp.tipo === "string" && TRAINING_TYPES[sp.tipo] ? sp.tipo : "";
  const [upcoming, past] = await Promise.all([upcomingEvents({ training: true, limit: 200 }), upcomingEvents({ training: true, includePast: true, limit: 200 })]);
  const now = Date.now();
  const filt = <T extends { trainingType: string | null }>(rows: T[]) => (tipo ? rows.filter((r) => r.trainingType === tipo) : rows);
  const next = filt(upcoming);
  const done = filt(past.filter((e) => (e.endsAt ?? e.startsAt).getTime() < now)).slice(0, 30);
  const teorias = upcoming.filter((e) => e.trainingType === "teorias-em-debate");

  return (
    <>
      <PageHeader
        title="Formação discente"
        lead="Atividades formativas abertas aos discentes do PPGADM: programação, responsáveis, materiais, inscrições e certificação."
      />
      <div className="container layout-2col">
        <div>
          <nav aria-label="Tipos de atividade" className="section">
            <ul className="subtabs">
              <li>
                <Link href="/formacao" aria-current={!tipo ? "page" : undefined}>
                  Todas
                </Link>
              </li>
              {Object.entries(TRAINING_TYPES).map(([k, v]) => (
                <li key={k}>
                  <Link href={`/formacao?tipo=${k}`} aria-current={tipo === k ? "page" : undefined}>
                    {v}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <section className="section" aria-labelledby="proximas">
            <SectionHead title={tipo ? `Próximas atividades — ${TRAINING_TYPES[tipo]}` : "Próximas atividades"} id="proximas" />
            {next.length ? <EventList rows={next} showType /> : <Empty>Nenhuma atividade programada{tipo ? " deste tipo" : ""} no momento.</Empty>}
          </section>

          <section className="section" aria-labelledby="realizadas">
            <SectionHead title="Atividades realizadas" id="realizadas" />
            {done.length ? <EventList rows={done} showType /> : <Empty>Nenhuma atividade anterior registrada.</Empty>}
            <p className="small muted">Materiais e gravações, quando disponibilizados pelos responsáveis, ficam na página de cada atividade.</p>
          </section>
        </div>
        <aside>
          <section className="section" id="teorias-em-debate">
            <SectionHead title="Projeto II Teorias em Debate" />
            <p className="small">Encontros de discussão teórica organizados pela representação discente. A programação de cada encontro é publicada aqui e no calendário.</p>
            {teorias.length ? (
              <ul style={{ paddingLeft: "1.1rem" }}>
                {teorias.slice(0, 5).map((e) => (
                  <li key={e.id}>
                    <Link href={`/calendario/evento/${e.slug}`}>{e.title}</Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="small muted">Nenhum encontro programado.</p>
            )}
            <Link className="small" href="/formacao?tipo=teorias-em-debate">
              Ver todos os encontros
            </Link>
          </section>
          <section className="section">
            <SectionHead title="Propor uma atividade" />
            <p className="small">Docentes, discentes e grupos de pesquisa podem sugerir cursos, oficinas e palestras. A equipe avalia antes de publicar.</p>
            <Link className="btn btn-secondary btn-small" href="/sugerir?tipo=curso">
              Sugerir atividade
            </Link>
          </section>
          <section className="section">
            <SectionHead title="Veja também" />
            <ul style={{ paddingLeft: "1.1rem" }}>
              <li>
                <Link href="/laboratorios">Laboratórios (LabQuali, LabQuanti, LabLin)</Link>
              </li>
              <li>
                <Link href="/calendario?cat=cursos">Cursos no calendário</Link>
              </li>
              <li>
                <Link href="/internacionalizacao">Internacionalização</Link>
              </li>
            </ul>
          </section>
        </aside>
      </div>
    </>
  );
}
