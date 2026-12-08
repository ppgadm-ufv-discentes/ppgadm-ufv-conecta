import { asc } from "drizzle-orm";
import { db } from "@/db";
import { calls, journals } from "@/db/schema";
import { APC_STATUS, CALL_TYPES, THEMATIC_AREAS } from "@/lib/catalog";

export async function callFormOptions() {
  const js = await db.select({ id: journals.id, title: journals.title }).from(journals).orderBy(asc(journals.titleNormalized));
  return {
    journals: Object.fromEntries(js.map((j) => [String(j.id), j.title])),
    callTypes: CALL_TYPES,
    apc: APC_STATUS,
    areas: THEMATIC_AREAS.map((a) => ({ slug: a.slug, name: a.name })),
  };
}

export function callToFormValues(c: Partial<typeof calls.$inferSelect>) {
  return {
    titleOriginal: c.titleOriginal ?? "",
    summaryPt: c.summaryPt ?? "",
    callType: c.callType ?? "call_for_papers",
    scope: c.scope ?? "",
    languages: (c.languages ?? []).join(", "),
    openingDate: c.openingDate ?? "",
    deadline: c.deadline ?? "",
    publicationYear: c.publicationYear ? String(c.publicationYear) : "",
    callUrl: c.callUrl ?? "",
    submissionUrl: c.submissionUrl ?? "",
    apcStatus: c.apcStatus ?? "nao_informado",
    apcDetails: c.apcDetails ?? "",
    themes: (c.themes ?? []).join(", "),
    areas: c.areas ?? [],
    journalId: c.journalId ? String(c.journalId) : "",
  };
}
