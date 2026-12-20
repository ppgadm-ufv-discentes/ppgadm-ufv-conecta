/** Municípios próximos a Viçosa: Zona da Mata mineira e entorno de Ouro Preto e Barbacena. */
import { fold } from "@/lib/text";

export const NEAR_VICOSA = [
  ...["Viçosa", "Teixeiras", "Coimbra", "São Miguel do Anta", "Cajuri", "Paula Cândido", "Porto Firme", "Canaã", "Araponga", "Ervália", "Pedra do Anta", "Guaraciaba", "Presidente Bernardes", "São Geraldo"],
  ...["Ponte Nova", "Rio Casca", "Jequeri", "Urucânia", "Raul Soares", "Abre Campo", "Amparo do Serra", "Acaiaca", "Barra Longa", "Santo Antônio do Grama", "Sericita"],
  ...["Ubá", "Visconde do Rio Branco", "Guiricema", "Tocantins", "Rodeiro", "Divinésia", "Senador Firmino", "Brás Pires", "Dores do Turvo", "Rio Pomba", "Mercês", "Piraúba", "Guarani"],
  ...["Senhora de Oliveira", "Piranga", "Lamim", "Rio Espera", "Cipotânea", "Alto Rio Doce", "Capela Nova", "Santana dos Montes", "Conselheiro Lafaiete", "Barbacena"],
  ...["Muriaé", "Miradouro", "Rosário da Limeira", "Eugenópolis", "Laranjal", "Cataguases", "Leopoldina", "Além Paraíba", "Carangola", "Manhuaçu", "Manhumirim", "Lajinha", "Espera Feliz"],
  ...["Juiz de Fora", "Santos Dumont", "São João Nepomuceno", "Bicas", "Lima Duarte", "Matias Barbosa", "Santa Rita de Jacutinga"],
  ...["Ouro Preto", "Mariana", "Itabirito", "Ouro Branco", "Congonhas", "João Monlevade"],
];

const KEYS = new Set(NEAR_VICOSA.map((m) => fold(m)));

/** Verdadeiro quando o município (ou alguma das lotações do cargo) está na lista. Só vale para Minas Gerais. */
export function isNearVicosa(uf: string | null, municipality: string | null, location?: string | null): boolean {
  if (uf !== "MG") return false;
  return [municipality, ...(location ?? "").split(/[,;()/]| e /)].some((x) => !!x && KEYS.has(fold(x).trim()));
}
