import type { suggestions } from "@/db/schema";

type Suggestion = typeof suggestions.$inferSelect;

/**
 * Endereço do formulário de cadastro pré-preenchido a partir de uma sugestão.
 * Nada é publicado automaticamente: o formulário abre para conferência e o registro
 * só é criado quando a equipe salva.
 */
export function conversionHref(s: Suggestion): { href: string; target: string; perm: "content" | "radar.review" } {
  const p = new URLSearchParams({ sugestao: String(s.id) });
  const set = (k: string, v: string | null | undefined) => {
    if (v) p.set(k, v);
  };
  const link = s.url ? `Página informada na sugestão | ${s.url}` : null;
  const notes = [s.description, s.dateText ? `Datas informadas na sugestão: ${s.dateText}` : null].filter(Boolean).join("\n\n");
  const starts = s.startsAt ? s.startsAt.toISOString() : null;

  switch (s.kind) {
    case "chamada":
      return { href: `/admin/chamadas/nova?sugestao=${s.id}`, target: "Chamada de periódico", perm: "radar.review" };
    case "congresso":
      set("name", s.title);
      set("officialUrl", s.url);
      set("verificationNotes", notes);
      return { href: `/admin/congressos/novo?${p}`, target: "Congresso", perm: "radar.review" };
    case "edital":
    case "oportunidade":
      set("title", s.title);
      set("description", notes);
      set("officialUrl", s.url);
      if (s.kind === "edital") set("kind", "bolsa");
      return { href: `/admin/oportunidades/novo?${p}`, target: "Edital ou oportunidade", perm: "radar.review" };
    case "concurso":
      set("title", s.title);
      set("institution", s.title);
      set("requirementsText", notes);
      set("officialUrl", s.url);
      return { href: `/admin/concursos/novo?${p}`, target: "Concurso ou processo seletivo", perm: "radar.review" };
    case "defesa":
      set("title", s.title);
      set("abstract", s.description);
      set("startsAt", starts);
      set("invitationUrl", s.url);
      return { href: `/admin/defesas/novo?${p}`, target: "Defesa ou qualificação", perm: "content" };
    case "noticia":
      set("title", s.title);
      set("summary", s.description);
      if (s.url) set("body", `Mais informações: ${s.url}`);
      return { href: `/admin/noticias/novo?${p}`, target: "Notícia", perm: "content" };
    case "curso":
    case "evento":
    default:
      set("title", s.title);
      set("description", notes);
      set("startsAt", starts);
      set("links", link);
      if (s.kind === "curso") set("categorySlug", "cursos");
      return { href: `/admin/eventos/novo?${p}`, target: s.kind === "curso" ? "Curso ou capacitação (evento)" : "Evento", perm: "content" };
  }
}
