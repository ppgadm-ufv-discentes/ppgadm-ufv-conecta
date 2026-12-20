"use server";

import { revalidatePath } from "next/cache";
import { canPublish } from "@/lib/admin/access";
import { getResource } from "@/lib/admin/resources";
import { audit, requirePermission } from "@/lib/auth/session";
import { applyImport, importTotals, parseImport, planImport, type PlanItem } from "@/lib/concursos/import";

export type ImportState =
  | null
  | { step: "erro"; error: string }
  | { step: "previa"; error?: undefined; text: string; plan: PlanItem[]; totals: ReturnType<typeof importTotals>; errors: string[]; duplicates: number }
  | { step: "feito"; error?: undefined; result: Omit<Awaited<ReturnType<typeof applyImport>>, "ids"> };

/** Importa concursos de JSON ou CSV. Primeiro mostra a prévia; só grava na confirmação. */
export async function importConcursosAction(_prev: ImportState, form: FormData): Promise<ImportState> {
  const user = await requirePermission("radar.review");
  const text = String(form.get("texto") ?? "");
  const filename = String(form.get("arquivo") ?? "").slice(0, 200);
  if (!text.trim()) return { step: "erro", error: "Escolha um arquivo ou cole o conteúdo." };
  const parsed = parseImport(text, filename);
  if (form.get("etapa") !== "gravar") {
    // O navegador envia quebras de linha como CRLF; a comparação com o texto do formulário usa LF
    return { step: "previa", text: text.replace(/\r\n/g, "\n"), plan: parsed.editais.length ? await planImport(parsed) : [], totals: importTotals(parsed.editais), errors: parsed.errors, duplicates: parsed.duplicates };
  }
  if (parsed.errors.length) return { step: "erro", error: `O arquivo tem erros e nada foi gravado: ${parsed.errors[0]}` };
  const publish = form.get("publicar") === "1" && canPublish(user, getResource("concursos")!);
  try {
    const { ids, ...result } = await applyImport(parsed, { origin: filename || "conteúdo colado no painel", userId: user.id, publish });
    for (const id of ids) await audit(user.id, publish ? "importar_e_publicar" : "importar", "concursos", id);
    revalidatePath("/", "layout");
    return { step: "feito", result };
  } catch (err) {
    console.error("[concursos/importar]", err);
    return { step: "erro", error: "Não foi possível gravar a importação. Nenhum registro foi alterado." };
  }
}
