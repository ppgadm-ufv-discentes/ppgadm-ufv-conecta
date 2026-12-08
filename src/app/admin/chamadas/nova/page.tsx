import Link from "next/link";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { suggestions } from "@/db/schema";
import { CallForm } from "@/components/admin/CallForm";
import { callFormOptions, callToFormValues } from "@/lib/admin/call-form-data";
import { requirePermission } from "@/lib/auth/session";

export const metadata = { title: "Cadastrar chamada" };

export default async function NewCallPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePermission("radar.review");
  const sp = await searchParams;
  const sugId = Number(sp.sugestao);
  const [sug] = sugId ? await db.select().from(suggestions).where(eq(suggestions.id, sugId)) : [];
  const opts = await callFormOptions();
  const values = callToFormValues({ titleOriginal: sug?.title ?? "", summaryPt: sug?.description ?? "", callUrl: sug?.url ?? "" });
  return (
    <>
      <p className="small">
        <Link href="/admin/chamadas">← Chamadas</Link>
      </p>
      <h1>Cadastrar chamada</h1>
      {sug && (
        <p className="notice">
          Dados pré-preenchidos a partir da sugestão #{sug.id}
          {sug.dateText ? ` (prazo informado: “${sug.dateText}”)` : ""}. Confirme as informações no link oficial.
        </p>
      )}
      <CallForm mode="create" values={values} locked={[]} fromSuggestion={sug?.id} {...opts} />
    </>
  );
}
