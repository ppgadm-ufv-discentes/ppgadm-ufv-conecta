import Link from "next/link";
import { eq } from "drizzle-orm";
import { PageHeader } from "@/components/ui";
import { db } from "@/db";
import { sources } from "@/db/schema";
import { getSchedule } from "@/lib/monitor/schedule";

export const dynamic = "force-dynamic";
export const metadata = { title: "Como funciona o monitoramento de concursos" };

const KIND: Record<string, string> = {
  html: "Página oficial",
  agregador: "Agregador (somente descoberta)",
  rss: "Feed RSS",
  pci: "Agregador (somente descoberta)",
  querido_diario: "Diários oficiais municipais (API Querido Diário)",
  search: "Busca na web (API Brave Search)",
};

export default async function ComoFuncionaPage() {
  const [list, sched] = await Promise.all([db.select().from(sources).where(eq(sources.target, "concursos")).orderBy(sources.id), getSchedule()]);
  const braveKey = !!process.env.BRAVE_SEARCH_API_KEY;
  return (
    <>
      <PageHeader title="Como funciona o monitoramento de concursos" crumbs={[{ href: "/concursos", label: "Concursos e carreiras" }, { label: "Como funciona" }]} />
      <div className="container prose">
        <p>
          Este módulo é uma iniciativa da representação discente do PPGADM/UFV e não é um canal oficial da UFV. Ele reúne concursos e seleções que podem interessar a estudantes, mestres,
          doutores e egressos de Administração e áreas afins.
        </p>
        <h2>Coleta automática</h2>
        <p>
          {sched.enabled
            ? `As fontes são consultadas no servidor nos horários ${sched.hours.map((h) => `${h}h`).join(", ")} (horário de Brasília), acionadas por uma tarefa agendada externa. `
            : "A coleta automática está desativada no painel neste momento. "}
          Em cada consulta, o sistema lê a página oficial, baixa o edital em PDF quando ele está disponível, extrai os dados página a página e guarda o trecho e o número da página de onde cada
          informação foi tirada. O sistema respeita o arquivo robots.txt de cada site, espaça as requisições e não contorna bloqueios, CAPTCHAs ou áreas com login.
        </p>
        <p>
          A página oficial de cada concurso publicado e ainda em andamento também é relida para detectar documentos novos, retificações, prorrogações, suspensões e cancelamentos. Prorrogações e retificações publicadas na página oficial
          do edital entram com registro no histórico; suspensões, cancelamentos e informações duvidosas aguardam conferência da equipe. Concursos encerrados são arquivados 60 dias após a última data conhecida e continuam disponíveis no histórico de editais.
        </p>
        <h2>Conferência humana</h2>
        <p>
          Nada entra na lista pública sem conferência da equipe. Oportunidades descobertas em sites agregadores ou em trechos de diários oficiais aparecem como “não confirmado no edital
          oficial” até que a página ou o edital da instituição seja vinculado. Concursos apenas previstos ou autorizados ficam separados dos que já têm edital.
        </p>
        <h2>Fontes</h2>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Fonte</th>
                <th scope="col">Tipo</th>
                <th scope="col">Situação</th>
                <th scope="col">Última consulta bem-sucedida</th>
              </tr>
            </thead>
            <tbody>
              {list.map((s) => (
                <tr key={s.id}>
                  <td>{s.name}</td>
                  <td>{(s.kind === "html" && !s.official ? KIND.agregador : KIND[s.kind]) ?? s.kind}</td>
                  <td>
                    {!s.active ? (s.kind === "search" && !braveKey ? "Inativa (depende de chave de API não configurada)" : /recusa acesso automatizado/.test(s.notes ?? "") ? "Inativa: o site recusa acesso automatizado; acompanhamento manual" : "Inativa") : s.consecutiveFailures > 0 ? "Ativa, com falhas recentes" : "Ativa"}
                  </td>
                  <td>{s.lastSuccessAt ? s.lastSuccessAt.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }) : <span className="muted">Ainda não consultada</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="small muted">
          Alguns sites de bancas e instituições bloqueiam acesso automatizado ou exigem verificação humana; eles não são consultados automaticamente. O Diário Oficial da União não oferece
          API aberta. Concursos dessas origens podem ser cadastrados manualmente pela equipe ou <Link href="/sugerir">sugeridos por você</Link>.
        </p>
        <h2>Compatibilidade de formação</h2>
        <p>
          A compatibilidade compara os requisitos de formação encontrados no texto do edital com perfis de referência ou com o perfil que você informa (guardado só no seu navegador). O
          resultado tem três níveis — compatível, possivelmente compatível e incompatível — e sempre mostra o motivo e o trecho do edital usado. Formação em andamento, áreas “afins” e textos
          ambíguos resultam em “possivelmente compatível”. A análise é informativa: a elegibilidade é definida apenas pelo edital oficial.
        </p>
      </div>
    </>
  );
}
