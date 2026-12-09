import Link from "next/link";
import { notFound } from "next/navigation";
import { ResourceForm } from "@/components/admin/ResourceForm";
import { canCreate } from "@/lib/admin/access";
import { buildFormProps } from "@/lib/admin/form-props";
import { getResource } from "@/lib/admin/resources";
import { requireUser } from "@/lib/auth/session";
import { parseLinkLines, parseTags } from "@/lib/text";

type Params = Promise<{ resource: string }>;
type SP = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({ params }: { params: Params }) {
  const def = getResource((await params).resource);
  return { title: def ? `Novo(a) ${def.singular}` : "Novo registro" };
}

export default async function NewResourcePage({ params, searchParams }: { params: Params; searchParams: SP }) {
  const user = await requireUser();
  const def = getResource((await params).resource);
  if (!def) notFound();
  if (!canCreate(user, def)) return <p className="notice notice-error">Seu perfil não pode criar registros neste cadastro.</p>;
  // Pré-preenchimento simples por parâmetros (ex.: ?title=...), usado ao converter sugestões.
  const sp = await searchParams;
  const prefill: Record<string, unknown> = {};
  for (const f of def.fields) {
    const v = sp[f.name];
    if (typeof v !== "string" || !v) continue;
    if (f.type === "datetime") {
      const d = new Date(v);
      if (!Number.isNaN(d.getTime())) prefill[f.name] = d;
    } else if (f.type === "links") prefill[f.name] = parseLinkLines(v);
    else if (f.type === "tags") prefill[f.name] = parseTags(v);
    else prefill[f.name] = v;
  }
  const props = await buildFormProps(def, user, null, prefill);
  const sugId = typeof sp.sugestao === "string" ? Number(sp.sugestao) || undefined : undefined;
  const fromInstagram = sp.origem === "instagram";
  const back = sugId ? { href: `/admin/sugestoes/${sugId}`, label: `Sugestão #${sugId}` } : fromInstagram ? { href: "/admin/instagram", label: "Importar post do Instagram" } : { href: `/admin/${def.key}`, label: def.label };
  return (
    <>
      <p className="small">
        <Link href={back.href}>← {back.label}</Link>
      </p>
      <h1>Novo(a) {def.singular}</h1>
      {def.description && <p className="small muted">{def.description}</p>}
      {sugId && <p className="notice">Campos pré-preenchidos a partir da sugestão #{sugId}. Confira cada informação na fonte antes de publicar.</p>}
      {fromInstagram && (
        <p className="notice">
          Campos pré-preenchidos a partir da legenda de um post do Instagram. Confira datas, horários e nomes no post antes de salvar: a leitura automática pode errar, e o ano pode ter sido deduzido.
        </p>
      )}
      <ResourceForm resource={def.key} id={null} submitLabel="Criar" fromSuggestion={sugId} {...props} />
    </>
  );
}
