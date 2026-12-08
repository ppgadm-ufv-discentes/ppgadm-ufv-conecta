import { PageHeader } from "@/components/ui";
import { contactEmail } from "@/lib/site";

export const metadata = { title: "Acessibilidade", description: "Compromisso de acessibilidade do PPGADM UFV Conecta (WCAG 2.2, nível AA) e recursos disponíveis." };

export default function AccessibilityPage() {
  const email = contactEmail();
  return (
    <>
      <PageHeader title="Acessibilidade" lead="O portal foi desenvolvido para atender às Diretrizes de Acessibilidade para Conteúdo Web (WCAG) 2.2, nível AA, e ao Modelo de Acessibilidade em Governo Eletrônico (eMAG)." />
      <div className="container prose">
        <section className="section">
          <h2>Recursos disponíveis</h2>
          <ul>
            <li>Link “Ir para o conteúdo” no início de cada página e navegação completa por teclado, com foco sempre visível.</li>
            <li>Menus, abas e calendário com marcação semântica e atributos ARIA para leitores de tela.</li>
            <li>Contraste mínimo de 4,5:1 para textos, sem informação transmitida apenas por cor: categorias e estratos sempre têm rótulo em texto.</li>
            <li>Layout responsivo, com ampliação de até 400% sem perda de conteúdo, e respeito à preferência do sistema por menos animação.</li>
            <li>Datas marcadas semanticamente (elemento time) e horários sempre no fuso de Brasília.</li>
            <li>Formulários com rótulos, instruções e mensagens de erro associadas aos campos.</li>
            <li>Calendário disponível também como lista, arquivo ICS e PDF mensal.</li>
          </ul>
        </section>
        <section className="section">
          <h2>Limitações conhecidas</h2>
          <ul>
            <li>Documentos externos (editais, chamadas e atas em PDF publicados por outras instituições) podem não ser acessíveis; o portal sempre apresenta as informações principais em texto.</li>
            <li>A visualização mensal do calendário é densa em telas pequenas; nesses casos, recomendamos a visualização em lista.</li>
          </ul>
        </section>
        <section className="section">
          <h2>Relate um problema</h2>
          <p>
            Encontrou uma barreira de acesso? Escreva para {email ? <a href={`mailto:${email}`}>{email}</a> : "o contato da representação discente"} informando a página e o recurso de
            tecnologia assistiva utilizado. A equipe responderá e corrigirá o problema assim que possível.
          </p>
        </section>
      </div>
    </>
  );
}
