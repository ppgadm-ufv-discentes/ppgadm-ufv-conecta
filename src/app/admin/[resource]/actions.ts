"use server";

import { eq, getTableColumns } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { history, suggestions } from "@/db/schema";
import { canCreate, canEditRow, canPublish } from "@/lib/admin/access";
import { can } from "@/lib/auth/permissions";
import { parseFields } from "@/lib/admin/form-values";
import { getResource, resolveOptions } from "@/lib/admin/resources";
import { audit, requireUser } from "@/lib/auth/session";
import { linkIndicatorsToJournal, recomputeClassifications } from "@/lib/classification/service";
import { normalizeTitle, slugify, uniqueSlug } from "@/lib/text";

export type SaveState = { ok: boolean; message: string; errors: Record<string, string> };

function columns(def: NonNullable<ReturnType<typeof getResource>>) {
  return getTableColumns(def.table) as unknown as Record<string, PgColumn>;
}

async function loadRow(def: NonNullable<ReturnType<typeof getResource>>, id: number) {
  const cols = columns(def);
  const [row] = await db.select().from(def.table).where(eq(cols.id, id));
  return (row as Record<string, unknown> | undefined) ?? null;
}

async function makeSlug(def: NonNullable<ReturnType<typeof getResource>>, base: string, random?: boolean) {
  if (random) return uniqueSlug(base);
  const s = slugify(base, 80);
  const cols = columns(def);
  const [exists] = await db.select({ id: cols.id }).from(def.table).where(eq(cols.slug, s));
  return exists ? uniqueSlug(base) : s;
}

export async function saveResource(_prev: SaveState, form: FormData): Promise<SaveState> {
  const user = await requireUser();
  const def = getResource(String(form.get("__resource") ?? ""));
  if (!def) return { ok: false, message: "Cadastro desconhecido.", errors: {} };
  const idRaw = String(form.get("__id") ?? "");
  const isCreate = !idRaw;
  const id = isCreate ? null : Number(idRaw);
  let existing: Record<string, unknown> | null = null;

  if (isCreate) {
    if (!canCreate(user, def)) return { ok: false, message: "Seu perfil não pode criar registros neste cadastro.", errors: {} };
  } else {
    if (!Number.isInteger(id)) return { ok: false, message: "Registro inválido.", errors: {} };
    existing = await loadRow(def, id!);
    if (!existing) return { ok: false, message: "Registro não encontrado.", errors: {} };
    if (!canEditRow(user, def, existing)) return { ok: false, message: "Seu perfil não pode editar este registro.", errors: {} };
  }

  const options = await resolveOptions(def.fields);
  const { values, errors } = parseFields(def.fields, form, options, { isCreate });
  for (const k of ["slug", "key"]) {
    if (isCreate && def.fields.some((f) => f.name === k && f.createOnly) && typeof values[k] === "string" && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(values[k] as string)) {
      errors[k] = "Use apenas letras minúsculas sem acento, números e hífens.";
    }
  }
  if (def.key === "concursos" && values.registrationEndTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(values.registrationEndTime))) errors.registrationEndTime = "Use o formato HH:MM, por exemplo 17:00.";
  if (Object.keys(errors).length) return { ok: false, message: "Revise os campos indicados.", errors };

  // Situação (publicação)
  const publish = canPublish(user, def);
  if (def.status) {
    const requested = String(form.get(def.status.field) ?? "");
    if (publish && requested in def.status.options) values[def.status.field] = requested;
    else if (isCreate) values[def.status.field] = def.status.draft;
  }

  // Comissões só gravam registros da própria comissão
  if (user.role === "comissao" && def.commissionScoped && def.key !== "comissoes") values.commissionId = user.commissionId;
  if (!def.demo) delete values.isDemo;

  const now = new Date();
  if (def.touch?.includes("updatedAt")) values.updatedAt = now;
  if (def.touch?.includes("publishedAt") && values.status === "publicado" && !existing?.publishedAt) values.publishedAt = now;
  if (def.touch?.includes("lastVerifiedAt") && def.status && def.status.published.includes(String(values[def.status.field] ?? "")) && values[def.status.field] !== existing?.[def.status.field]) {
    values.lastVerifiedAt = now;
  }
  if (def.key === "periodicos") {
    values.titleNormalized = normalizeTitle(String(values.title));
    const prov = { ...((existing?.provenance as Record<string, unknown>) ?? {}) };
    for (const f of ["publisher", "country", "languages", "apcStatus", "issn", "eissn"]) {
      if (JSON.stringify(values[f] ?? null) !== JSON.stringify(existing?.[f] ?? null)) prov[f] = { source: "Cadastro manual (equipe do portal)", fetchedAt: now.toISOString() };
    }
    values.provenance = prov;
  }

  if (def.key === "concursos") {
    // Campos corrigidos pela equipe ficam protegidos contra sobrescrita do monitoramento
    const locked = new Set<string>((existing?.lockedFields as string[] | undefined) ?? []);
    if (existing) for (const f of def.fields) if (f.name !== "isDemo" && JSON.stringify(values[f.name] ?? null) !== JSON.stringify(existing[f.name] ?? null)) locked.add(f.name);
    values.lockedFields = [...locked];
    values.pendingChanges = {};
    values.reviewReasons = [];
    values.lastVerifiedAt = now;
    if (values.status === "publicado" && existing?.status !== "publicado") {
      values.approvedBy = user.id;
      values.approvedAt = now;
    }
    if (isCreate) values.fingerprint = `manual-${now.getTime()}-${Math.random().toString(36).slice(2, 8)}`;
  }

  let savedId: number;
  try {
    if (isCreate) {
      if (def.slug) values.slug = await makeSlug(def, String(values[def.slug.from] ?? def.singular), def.slug.random);
      if ("createdBy" in columns(def)) values.createdBy = user.id;
      const cols = columns(def);
      const [row] = (await db.insert(def.table).values(values as never).returning({ id: cols.id })) as { id: number }[];
      savedId = row.id;
    } else {
      const cols = columns(def);
      await db.update(def.table).set(values as never).where(eq(cols.id, id!));
      savedId = id!;
    }
  } catch (err) {
    const msg = (err as Error).message ?? "";
    if (/unique|duplicate/i.test(msg)) return { ok: false, message: "Já existe um registro com este identificador, e-mail ou ISSN.", errors: {} };
    console.error("[admin/save]", err);
    return { ok: false, message: "Não foi possível salvar. Tente novamente.", errors: {} };
  }

  // Pós-gravação
  if (def.key === "periodicos") {
    await linkIndicatorsToJournal(savedId);
    await recomputeClassifications([savedId]);
    await db.insert(history).values({ entity: "journal", entityId: savedId, changeType: isCreate ? "criada" : "conteudo_alterado", userId: user.id, note: "Edição manual no painel" });
  }
  if (def.key === "congressos" && existing && existing.status !== values.status) {
    await db.insert(history).values({ entity: "congress", entityId: savedId, changeType: "status_alterado", oldValue: existing.status as never, newValue: values.status as never, userId: user.id });
  }
  if (def.key === "oportunidades" && existing && existing.status !== values.status) {
    await db.insert(history).values({ entity: "opportunity", entityId: savedId, changeType: "status_alterado", oldValue: existing.status as never, newValue: values.status as never, userId: user.id });
  }

  if (def.key === "concursos") {
    // Só os campos que mudaram, com o valor anterior e o novo
    const changed = existing ? def.fields.map((f) => f.name).concat("status").filter((k) => k in values && JSON.stringify(values[k] ?? null) !== JSON.stringify(existing[k] ?? null)) : [];
    const before = existing ? Object.fromEntries(changed.map((k) => [k, existing[k] ?? null])) : null;
    const after = existing ? Object.fromEntries(changed.map((k) => [k, values[k] ?? null])) : (values.status ?? null);
    const changeType = isCreate ? "criada" : existing && existing.status !== values.status ? (values.status === "publicado" ? "publicada" : "status_alterado") : "editada";
    await db.insert(history).values({ entity: "concurso", entityId: savedId, changeType, oldValue: before as never, newValue: after as never, userId: user.id, note: "Conferência no painel" });
  }

  // Registro criado a partir de uma sugestão: guarda o vínculo para rastreabilidade
  const sugId = Number(form.get("__suggestion") ?? 0);
  if (isCreate && sugId && can(user.role, "suggestions.review")) {
    await db.update(suggestions).set({ status: "aprovada", createdEntity: def.key, createdEntityId: savedId, reviewedBy: user.id, reviewedAt: now }).where(eq(suggestions.id, sugId));
  }

  await audit(user.id, isCreate ? "criar" : "editar", def.key, savedId, def.status ? { [def.status.field]: values[def.status.field] } : undefined);
  revalidatePath("/", "layout");
  redirect(`/admin/${def.key}/${savedId}?salvo=1`);
}

export async function deleteResource(form: FormData) {
  const user = await requireUser();
  const def = getResource(String(form.get("__resource") ?? ""));
  if (!def || def.canDelete === false) redirect("/admin");
  const id = Number(form.get("__id"));
  const row = Number.isInteger(id) ? await loadRow(def, id) : null;
  if (!row) redirect(`/admin/${def.key}`);
  if (!canEditRow(user, def, row) || !canPublish(user, def) || (user.role === "comissao" && def.key === "comissoes")) redirect(`/admin/${def.key}/${id}?erro=permissao`);
  try {
    await db.delete(def.table).where(eq(columns(def).id, id));
  } catch (err) {
    console.error("[admin/delete]", err);
    redirect(`/admin/${def.key}/${id}?erro=exclusao`);
  }
  await audit(user.id, "excluir", def.key, id, { titulo: row.title ?? row.name ?? row.label ?? row.studentName ?? null });
  revalidatePath("/", "layout");
  redirect(`/admin/${def.key}?excluido=1`);
}
