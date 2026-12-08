import type { CurrentUser } from "@/lib/auth/session";
import type { ClientField } from "@/components/admin/ResourceForm";
import { canPublish } from "./access";
import { toFormValue } from "./form-values";
import { resolveOptions, type ResourceDef } from "./resources";

/** Prepara as propriedades serializáveis do formulário genérico. */
export async function buildFormProps(def: ResourceDef, user: CurrentUser, row: Record<string, unknown> | null, prefill: Record<string, unknown> = {}) {
  const options = await resolveOptions(def.fields);
  const fields: ClientField[] = def.fields
    .filter((f) => !(f.name === "isDemo" && !def.demo))
    .filter((f) => !(user.role === "comissao" && f.name === "commissionId"))
    .map((f) => ({ name: f.name, label: f.label, type: f.type, required: f.required, hint: f.hint, emptyLabel: f.emptyLabel, createOnly: f.createOnly, group: f.group }));
  const values: Record<string, string | boolean | string[]> = {};
  for (const f of def.fields) values[f.name] = toFormValue(f, row ? row[f.name] : prefill[f.name]);
  const status = def.status
    ? {
        field: def.status.field,
        options: def.status.options,
        value: String((row?.[def.status.field] as string | undefined) ?? (prefill[def.status.field] as string | undefined) ?? def.status.draft),
        canPublish: canPublish(user, def),
        draftLabel: def.status.options[def.status.draft] ?? "Rascunho",
      }
    : null;
  return { fields, options, values, status };
}
