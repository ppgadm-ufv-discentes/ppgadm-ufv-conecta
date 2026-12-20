/**
 * Conversão entre valores do banco e campos de formulário (texto), com validação.
 */
import type { CommissionMember, CommitteeMember, ConcursoPosition, LinkItem } from "@/db/schema";
import { fromLocalInput, isIsoDate, toLocalInput } from "@/lib/dates";
import { isHttpUrl, isValidIssn, linkLinesToText, normalizeIssn, parseTags } from "@/lib/text";
import type { FieldDef, Options } from "./resources";

export type FormValue = string | boolean | string[];

const splitPipes = (line: string) => line.split("|").map((s) => s.trim());

export function membersToText(list: CommissionMember[] | null | undefined) {
  return (list ?? []).map((m) => [m.name, m.role ?? "", m.contact ?? ""].join(" | ").replace(/(\s\|\s)+$/, "")).join("\n");
}
export function committeeToText(list: CommitteeMember[] | null | undefined) {
  return (list ?? []).map((m) => [m.name, m.institution ?? "", m.role ?? ""].join(" | ").replace(/(\s\|\s)+$/, "")).join("\n");
}

const POS_KEYS: [keyof ConcursoPosition, string][] = [
  ["title", "cargo"],
  ["code", "codigo"],
  ["career", "carreira"],
  ["education", "escolaridade"],
  ["requiredDegree", "formacao"],
  ["requiredTitle", "titulacao"],
  ["area", "area"],
  ["experience", "experiencia"],
  ["vacancies", "vagas"],
  ["reserve", "reserva"],
  ["reserveCount", "cr"],
  ["salaryBase", "salario"],
  ["fee", "taxa"],
  ["titleBonus", "rt"],
  ["weeklyHours", "carga"],
  ["exclusiveDedication", "de"],
  ["location", "local"],
  ["requirementsPage", "pagina"],
  ["note", "obs"],
];

export function positionsToText(list: ConcursoPosition[] | null | undefined) {
  return (list ?? [])
    .map((p) =>
      POS_KEYS.filter(([k]) => p[k] != null && p[k] !== "")
        .map(([k, label]) => `${label}: ${typeof p[k] === "boolean" ? (p[k] ? "sim" : "nao") : String(p[k]).replace(/\s+/g, " ")}`)
        .join("\n"),
    )
    .join("\n---\n");
}

export function parsePositions(text: string): { list: ConcursoPosition[]; error: string | null } {
  const list: ConcursoPosition[] = [];
  for (const block of text.split(/^\s*---\s*$/m)) {
    const p: Record<string, unknown> = {};
    for (const line of block.split(/\r?\n/)) {
      const m = /^\s*([a-zçãé]+)\s*:\s*(.*)$/i.exec(line);
      if (!m || !m[2].trim()) continue;
      const key = POS_KEYS.find(([, l]) => l === m[1].toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""))?.[0];
      if (!key) return { list, error: `Chave desconhecida: “${m[1]}”.` };
      const v = m[2].trim().slice(0, 1000);
      if (["vacancies", "weeklyHours", "requirementsPage", "reserveCount"].includes(key)) {
        const n = Number(v);
        if (!Number.isInteger(n) || n < 0) return { list, error: `“${m[1]}” deve ser um número inteiro.` };
        p[key] = n;
      } else if (key === "reserve" || key === "exclusiveDedication") {
        if (!/^(sim|n[aã]o)$/i.test(v)) return { list, error: `“${m[1]}” deve ser sim ou nao.` };
        p[key] = /^sim$/i.test(v);
      } else if (key === "salaryBase" || key === "fee") {
        const n = Number(v.replace(/[^\d,.]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));
        if (!Number.isFinite(n)) return { list, error: `“${m[1]}”: valor inválido.` };
        p[key] = n;
      } else p[key] = v;
    }
    if (Object.keys(p).length) {
      if (!p.title) return { list, error: "Cada bloco precisa da linha “cargo: …”." };
      list.push(p as ConcursoPosition);
    }
  }
  return { list: list.slice(0, 60), error: null };
}

/** Valor do banco -> valor inicial do campo. */
export function toFormValue(field: FieldDef, value: unknown): FormValue {
  if (value === undefined || value === null) {
    if (field.default !== undefined) return Array.isArray(field.default) ? field.default : typeof field.default === "boolean" ? field.default : String(field.default);
    return field.type === "checkbox" ? false : field.type === "multiselect" ? [] : "";
  }
  switch (field.type) {
    case "checkbox":
      return !!value;
    case "datetime":
      return value instanceof Date ? toLocalInput(value) : "";
    case "tags":
      return (value as string[]).join(", ");
    case "multiselect":
      return (value as string[]).map(String);
    case "links":
      return linkLinesToText(value as LinkItem[]);
    case "members":
      return membersToText(value as CommissionMember[]);
    case "committee":
      return committeeToText(value as CommitteeMember[]);
    case "positions":
      return positionsToText(value as ConcursoPosition[]);
    default:
      return String(value);
  }
}

/** Campo do formulário -> valor do banco, com mensagens de erro em português. */
export function parseFields(fields: FieldDef[], form: FormData, options: Record<string, Options>, opts: { isCreate: boolean }) {
  const values: Record<string, unknown> = {};
  const errors: Record<string, string> = {};
  for (const f of fields) {
    if (f.createOnly && !opts.isCreate) continue;
    const raw = form.get(f.name);
    const str = typeof raw === "string" ? raw.trim() : "";
    const empty = str === "";
    if (f.required && f.type !== "checkbox" && f.type !== "multiselect" && empty) {
      errors[f.name] = "Campo obrigatório.";
      continue;
    }
    switch (f.type) {
      case "checkbox":
        values[f.name] = raw === "on";
        break;
      case "number": {
        if (empty) {
          values[f.name] = f.default !== undefined ? Number(f.default) : null;
          break;
        }
        const n = Number(str.replace(",", "."));
        if (!Number.isFinite(n) || !Number.isInteger(n)) errors[f.name] = "Informe um número inteiro.";
        else values[f.name] = n;
        break;
      }
      case "url":
        if (!empty && !isHttpUrl(str)) errors[f.name] = "Informe um endereço completo, começando com http:// ou https://.";
        else values[f.name] = empty ? null : str.slice(0, 2000);
        break;
      case "email":
        if (!empty && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str)) errors[f.name] = "E-mail inválido.";
        else values[f.name] = empty ? null : str.toLowerCase();
        break;
      case "issn": {
        if (empty) {
          values[f.name] = null;
          break;
        }
        const n = normalizeIssn(str);
        if (!n || !isValidIssn(n)) errors[f.name] = "ISSN inválido (verifique o dígito verificador).";
        else values[f.name] = n;
        break;
      }
      case "date":
        if (!empty && !isIsoDate(str)) errors[f.name] = "Data inválida.";
        else values[f.name] = empty ? null : str;
        break;
      case "datetime": {
        if (empty) {
          values[f.name] = null;
          break;
        }
        const d = fromLocalInput(str);
        if (!d) errors[f.name] = "Data e horário inválidos.";
        else values[f.name] = d;
        break;
      }
      case "select": {
        const opts2 = options[f.name] ?? {};
        if (empty) {
          values[f.name] = null;
          break;
        }
        if (!(str in opts2)) {
          errors[f.name] = "Opção inválida.";
          break;
        }
        values[f.name] = /Id$/.test(f.name) ? Number(str) : str;
        break;
      }
      case "multiselect": {
        const opts2 = options[f.name] ?? {};
        values[f.name] = form
          .getAll(f.name)
          .map(String)
          .filter((v) => v in opts2);
        break;
      }
      case "tags":
        values[f.name] = parseTags(str).map((t) => t.slice(0, 200));
        break;
      case "links": {
        const lines = str.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        const out: LinkItem[] = [];
        for (const line of lines) {
          const [a, b] = splitPipes(line);
          const url = b ?? a;
          if (!isHttpUrl(url)) {
            errors[f.name] = `Link inválido: “${line.slice(0, 80)}”. Use o formato Rótulo | https://…`;
            break;
          }
          out.push({ label: (b ? a : url).slice(0, 200), url });
        }
        values[f.name] = out;
        break;
      }
      case "members":
        values[f.name] = str
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean)
          .map((l) => {
            const [name, role, contact] = splitPipes(l);
            return { name: name.slice(0, 200), ...(role ? { role: role.slice(0, 200) } : {}), ...(contact ? { contact: contact.slice(0, 200) } : {}) } as CommissionMember;
          });
        break;
      case "committee":
        values[f.name] = str
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean)
          .map((l) => {
            const [name, institution, role] = splitPipes(l);
            return { name: name.slice(0, 200), ...(institution ? { institution: institution.slice(0, 200) } : {}), ...(role ? { role: role.slice(0, 200) } : {}) } as CommitteeMember;
          });
        break;
      case "color":
        if (!/^#[0-9a-fA-F]{6}$/.test(str)) errors[f.name] = "Cor inválida (use o formato #RRGGBB).";
        else values[f.name] = str.toUpperCase();
        break;
      case "longtext":
        values[f.name] = empty ? null : str.slice(0, 50_000);
        break;
      case "decimal": {
        if (empty) {
          values[f.name] = null;
          break;
        }
        const n = Number(str.replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));
        if (!Number.isFinite(n) || n < 0) errors[f.name] = "Informe um valor numérico (ex.: 4967,04).";
        else values[f.name] = Math.round(n * 100) / 100;
        break;
      }
      case "positions": {
        const r = parsePositions(str);
        if (r.error) errors[f.name] = r.error;
        else values[f.name] = r.list;
        break;
      }
      case "textarea":
        values[f.name] = empty ? null : str.slice(0, 10_000);
        break;
      default:
        values[f.name] = empty ? null : str.slice(0, 1000);
    }
  }
  return { values, errors };
}
