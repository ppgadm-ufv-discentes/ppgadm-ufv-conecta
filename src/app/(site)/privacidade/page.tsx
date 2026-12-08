import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { emailConfigured } from "@/lib/newsletter/email";
import { RETENTION } from "@/lib/retention";
import { contactEmail } from "@/lib/site";

export const metadata = { title: "Privacidade e dados pessoais", description: "Como o PPGADM UFV Conecta trata dados pessoais, em conformidade com a Lei Geral de Proteção de Dados (Lei 13.709/2018)." };

export default function PrivacyPage() {
  const email = contactEmail();
  return (
    <>
      <PageHeader title="Privacidade e dados pessoais" lead="Como o portal trata dados pessoais, em conformidade com a Lei Geral de Proteção de Dados Pessoais (LGPD, Lei nº 13.709/2018)." />
      <div className="container prose">
        <section className="section">
          <h2>Quem é responsável</h2>
          <p>
            O tratamento de dados é feito pela representação discente do PPGADM/UFV, responsável pelo portal. Para exercer seus direitos ou tirar dúvidas, escreva para{" "}
            {email ? <a href={`mailto:${email}`}>{email}</a> : <>o contato da representação discente divulgado aos discentes do programa</>}.
          </p>
        </section>

        <section className="section">
          <h2>Quais dados coletamos e por quê</h2>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Situação</th>
                  <th scope="col">Dados</th>
                  <th scope="col">Finalidade</th>
                  <th scope="col">Base legal</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Envio de sugestão</td>
                  <td>Nome, e-mail, vínculo (docente, discente etc.), conteúdo enviado e um código irreversível derivado do endereço IP</td>
                  <td>Avaliar a sugestão, pedir esclarecimentos e evitar envios abusivos</td>
                  <td>Consentimento (art. 7º, I)</td>
                </tr>
                <tr>
                  <td>Assinatura do boletim</td>
                  <td>E-mail, nome (opcional), interesses, frequência e data do consentimento</td>
                  <td>Enviar o boletim “PPGADM em Agenda” conforme os interesses escolhidos</td>
                  <td>Consentimento (art. 7º, I), com confirmação por e-mail</td>
                </tr>
                <tr>
                  <td>Contas do painel administrativo</td>
                  <td>Nome, e-mail, perfil de acesso, senha (guardada apenas como hash), registros de acesso e de ações</td>
                  <td>Controlar o acesso e manter trilha de auditoria das alterações</td>
                  <td>Legítimo interesse e segurança (art. 7º, IX)</td>
                </tr>
                <tr>
                  <td>Defesas, eventos e comissões</td>
                  <td>Nomes de discentes, docentes e integrantes de bancas e comissões, títulos e resumos de trabalhos</td>
                  <td>Divulgação acadêmica de atividades públicas do programa</td>
                  <td>Interesse público da divulgação acadêmica; publicação somente após aprovação</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>Não coletamos dados sensíveis, não vendemos nem compartilhamos dados para fins comerciais e não usamos ferramentas de rastreamento ou publicidade.</p>
        </section>

        <section className="section">
          <h2>Cookies</h2>
          <p>
            O portal público não usa cookies. O painel administrativo usa um único cookie de sessão, estritamente necessário, que expira automaticamente e não é acessível por scripts.
          </p>
        </section>

        <section className="section">
          <h2>Por quanto tempo guardamos</h2>
          <ul>
            <li>Sugestões: os dados de identificação são anonimizados {RETENTION.suggestionsDays} dias após o envio, depois da análise.</li>
            <li>Boletim: inscrições não confirmadas são apagadas em {RETENTION.unconfirmedSubscriberDays} dias; após o cancelamento, o e-mail é apagado em {RETENTION.unsubscribedDays} dias.</li>
            <li>Tentativas de acesso ao painel: {RETENTION.loginAttemptsDays} dias. Sessões expiradas são apagadas automaticamente.</li>
            <li>Contas do painel: enquanto a pessoa exercer a função; depois são desativadas ou excluídas pela administração.</li>
          </ul>
        </section>

        <section className="section">
          <h2>Com quem os dados podem ser compartilhados</h2>
          <ul>
            <li>Provedor de hospedagem e de banco de dados do portal, que processa os dados apenas para manter o serviço no ar.</li>
            <li>{emailConfigured() ? "Provedor de envio de e-mails, usado somente para mensagens de confirmação e para o boletim." : "Nenhum provedor de envio de e-mail está configurado no momento; quando houver, ele será usado somente para confirmações e para o boletim."}</li>
          </ul>
        </section>

        <section className="section">
          <h2>Seus direitos</h2>
          <p>
            Você pode solicitar confirmação de tratamento, acesso, correção, anonimização, eliminação, portabilidade e informações sobre compartilhamento, além de revogar o consentimento (art. 18 da
            LGPD). Para o boletim, os links de cancelamento e de preferências estão em todas as mensagens. Você também pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD).
          </p>
        </section>

        <section className="section">
          <h2>Segurança</h2>
          <p>
            Conexão criptografada (HTTPS), senhas armazenadas com algoritmo de hash resistente, perfis de acesso com permissões mínimas, limite de tentativas de login, registro de auditoria e cópias de
            segurança criptografadas. Credenciais e chaves de serviços ficam apenas no servidor.
          </p>
        </section>

        <p className="small muted">
          Veja também: <Link href="/sobre">Sobre o portal</Link> · <Link href="/acessibilidade">Acessibilidade</Link>
        </p>
      </div>
    </>
  );
}
