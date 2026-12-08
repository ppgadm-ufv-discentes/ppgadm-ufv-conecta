/**
 * Níveis de permissão do painel.
 *
 * | Permissão              | admin | secretaria | representacao | comissao | colaborador |
 * |------------------------|:-----:|:----------:|:-------------:|:--------:|:-----------:|
 * | publicar conteúdo      |   ✔   |     ✔      |       ✔       | própria  |      —      |
 * | criar rascunhos        |   ✔   |     ✔      |       ✔       |    ✔     |      ✔      |
 * | validar sugestões      |   ✔   |     ✔      |       ✔       |    —     |      —      |
 * | aprovar chamadas/radar |   ✔   |     ✔      |       ✔       |    —     |      —      |
 * | fontes/monitoramento   |   ✔   |     —      |       ✔       |    —     |      —      |
 * | regras de classificação|   ✔   |     —      |       —       |    —     |      —      |
 * | usuários/configurações |   ✔   |     —      |       —       |    —     |      —      |
 * | exportar dados         |   ✔   |     ✔      |       ✔       |    —     |      —      |
 */
export type Role = "admin" | "secretaria" | "representacao" | "comissao" | "colaborador";

export type Permission =
  | "content.publish"
  | "content.draft"
  | "suggestions.review"
  | "radar.review"
  | "monitor.manage"
  | "monitor.run"
  | "rules.manage"
  | "indicators.import"
  | "users.manage"
  | "settings.manage"
  | "data.export"
  | "newsletter.manage";

const MATRIX: Record<Role, Permission[]> = {
  admin: [
    "content.publish", "content.draft", "suggestions.review", "radar.review", "monitor.manage", "monitor.run",
    "rules.manage", "indicators.import", "users.manage", "settings.manage", "data.export", "newsletter.manage",
  ],
  secretaria: ["content.publish", "content.draft", "suggestions.review", "radar.review", "monitor.run", "indicators.import", "data.export", "newsletter.manage"],
  representacao: ["content.publish", "content.draft", "suggestions.review", "radar.review", "monitor.manage", "monitor.run", "indicators.import", "data.export", "newsletter.manage"],
  comissao: ["content.draft", "content.publish"],
  colaborador: ["content.draft"],
};

export function can(role: string | null | undefined, perm: Permission): boolean {
  if (!role) return false;
  return (MATRIX[role as Role] ?? []).includes(perm);
}

/** Entidades que o papel "comissao" pode editar (restritas à própria comissão). */
export const COMMISSION_SCOPED = new Set(["events", "documents", "commissions"]);
