/** Endereços do portal de laboratórios do IPPDS (agendamento, conta e calendário ficam lá, não no Conecta). */
const BASE = "https://script.google.com/a/ufv.br/macros/s/AKfycbwrWBa1IHmSdGvcvyBKLsX-clwAzl_SCeN9PLv_LzFniJKckX_gYn792xfXJezybRG7WA/exec";

export const IPPDS_EMAIL = "ippds@ufv.br";

export const IPPDS_LINKS = {
  inicio: `${BASE}?p=inicio`,
  agendar: `${BASE}?p=agendar`,
  usuario: `${BASE}?p=usuario`,
  documentos: `${BASE}?p=documentos`,
  faq: `${BASE}?p=faq`,
  cursos: `${BASE}?p=cursos`,
};

/** Identificador de cada laboratório no portal do IPPDS, pelo slug usado no Conecta. */
const LAB_IDS: Record<string, string> = { labquali: "LABQUALI", labquanti: "LABQUANTI", lablin: "LABLIN" };

export function ippdsLabUrl(slug: string): string | null {
  const id = LAB_IDS[slug];
  return id ? `${BASE}?p=laboratorio&id=${id}` : null;
}
