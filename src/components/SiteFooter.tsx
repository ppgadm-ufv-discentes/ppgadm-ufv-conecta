import Link from "next/link";
import { formatDateTime } from "@/lib/dates";
import { lastMonitorRun } from "@/lib/queries";

export async function SiteFooter() {
  let run: Awaited<ReturnType<typeof lastMonitorRun>> = null;
  try {
    run = await lastMonitorRun();
  } catch {
    run = null;
  }
  return (
    <footer className="site-footer">
      <div className="footer-stripe" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
      <div className="container">
        <div className="footer-cols">
          <div>
            <h2>PPGADM UFV Conecta</h2>
            <p>
              Portal de integração acadêmica e científica da comunidade do Programa de Pós-Graduação em Administração da Universidade Federal de Viçosa.
            </p>
            <p className="small">
              <strong>Iniciativa da representação discente.</strong> Não é um canal oficial da UFV. Informações oficiais: <a href="https://posadministracao.ufv.br/">posadministracao.ufv.br</a>.
            </p>
          </div>
          <div>
            <h2>Agenda</h2>
            <ul>
              <li><Link href="/calendario">Calendário integrado</Link></li>
              <li><Link href="/defesas">Defesas e qualificações</Link></li>
              <li><Link href="/congressos">Congressos e eventos</Link></li>
              <li><Link href="/formacao">Formação discente</Link></li>
              <li><Link href="/representacao">Representação discente</Link></li>
            </ul>
          </div>
          <div>
            <h2>Oportunidades</h2>
            <ul>
              <li><Link href="/oportunidades">Radar científico</Link></li>
              <li><Link href="/oportunidades/periodicos">Periódicos e classificação</Link></li>
              <li><Link href="/editais">Editais e bolsas</Link></li>
              <li><Link href="/internacionalizacao">Internacionalização</Link></li>
              <li><Link href="/grupos">Grupos de pesquisa</Link> e <Link href="/laboratorios">laboratórios</Link></li>
            </ul>
          </div>
          <div>
            <h2>Participe</h2>
            <ul>
              <li><Link href="/sugerir">Sugerir atividade ou oportunidade</Link></li>
              <li><Link href="/boletim">Boletim PPGADM em Agenda</Link></li>
              <li><Link href="/noticias">Notícias e comunicados</Link></li>
              <li><Link href="/sobre">Sobre o portal</Link></li>
              <li><Link href="/privacidade">Privacidade (LGPD)</Link></li>
              <li><Link href="/acessibilidade">Acessibilidade</Link></li>
            </ul>
          </div>
        </div>
        <div className="footer-bottom">
          <p style={{ margin: 0 }}>
            Monitoramento automático de chamadas e congressos:{" "}
            {run ? (
              <>
                última execução em {formatDateTime(run.finishedAt ?? run.startedAt)} (horário de Brasília). <Link href="/sobre#monitoramento">Como funciona</Link>.
              </>
            ) : (
              <>ainda não executado neste ambiente.</>
            )}
          </p>
          <p style={{ margin: "0.4rem 0 0" }}>
            Classificações de periódicos são estimativas baseadas nas regras da Área 27 da CAPES (2025–2028) e não substituem a avaliação oficial. Datas e prazos devem ser conferidos nos links oficiais.
          </p>
        </div>
      </div>
    </footer>
  );
}
