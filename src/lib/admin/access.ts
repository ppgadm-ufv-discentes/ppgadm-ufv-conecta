import type { CurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/permissions";
import type { ResourceDef } from "./resources";

/** Pode abrir a listagem e os formulários do recurso. */
export function canAccess(user: CurrentUser, def: ResourceDef): boolean {
  if (def.perm === "content") {
    if (!can(user.role, "content.draft")) return false;
    if (user.role === "comissao") return !!def.commissionScoped && !!user.commissionId;
    return true;
  }
  return can(user.role, def.perm);
}

/** Pode publicar (alterar a situação para publicado/aprovado) e excluir. */
export function canPublish(user: CurrentUser, def: ResourceDef): boolean {
  if (def.perm === "content") return can(user.role, "content.publish");
  return can(user.role, def.perm);
}

export function canCreate(user: CurrentUser, def: ResourceDef): boolean {
  if (def.canCreate === false) return false;
  if (user.role === "comissao" && def.key === "comissoes") return false;
  return canAccess(user, def);
}

/** Restrições por registro: comissões só editam o que é delas; colaboradores só editam rascunhos. */
export function canEditRow(user: CurrentUser, def: ResourceDef, row: Record<string, unknown>): boolean {
  if (!canAccess(user, def)) return false;
  if (user.role === "comissao") {
    if (def.key === "comissoes") return row.id === user.commissionId;
    return row.commissionId === user.commissionId;
  }
  if (!canPublish(user, def) && def.status) return row[def.status.field] === def.status.draft;
  return true;
}
