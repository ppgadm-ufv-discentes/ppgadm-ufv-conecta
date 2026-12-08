import { Notice, PageHeader } from "@/components/ui";
import { SUGGESTION_KINDS } from "@/lib/catalog";
import { isHttpUrl } from "@/lib/text";
import { SuggestForm } from "./SuggestForm";

export const metadata = {
  title: "Sugerir atividade ou oportunidade",
  description: "Envie eventos, defesas, congressos, chamadas de periódicos, cursos, editais e notícias para o PPGADM UFV Conecta. Tudo é conferido antes da publicação.",
};

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function SuggestPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const tipo = typeof sp.tipo === "string" && SUGGESTION_KINDS[sp.tipo] ? sp.tipo : "evento";
  const url = typeof sp.url === "string" && isHttpUrl(sp.url) ? sp.url.slice(0, 1000) : "";
  return (
    <>
      <PageHeader
        title="Sugerir atividade ou oportunidade"
        lead="Docentes, discentes, grupos de pesquisa e a secretaria podem enviar atividades e oportunidades. A equipe confere cada envio antes de publicar."
      />
      <div className="container prose">
        <Notice>
          <p>
            Nada é publicado automaticamente. Após a aprovação, a informação aparece na seção correspondente e no calendário. Inclua sempre o link oficial, quando houver.
          </p>
        </Notice>
        <SuggestForm kinds={SUGGESTION_KINDS} initialKind={tipo} initialUrl={url} />
      </div>
    </>
  );
}
