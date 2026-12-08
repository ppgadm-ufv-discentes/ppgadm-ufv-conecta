import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { normalizePostgresUrl } from "@/db";
import { callBaselineValues, callFormDataFrom, callToFormValues, readCallForm } from "@/lib/admin/call-form-data";
import { changedFields } from "@/lib/admin/changes";
import { can } from "@/lib/auth/permissions";
import { validatePasswordStrength } from "@/lib/auth/password";
import { toCsv } from "@/lib/backup";
import { buildIcs, foldLine, googleCalendarUrl } from "@/lib/calendar/ics";
import type { CalendarItem } from "@/lib/calendar/items";
import { addDaysIso, daysUntil, fromLocalInput, startOfDayUtc, todayIso, toLocalInput } from "@/lib/dates";
import { isAllowedByRobots, parseRobots, PoliteFetcher } from "@/lib/monitor/http";
import { currentSlot, nextSlots, type MonitorSchedule } from "@/lib/monitor/schedule";
import { isValidIssn, normalizeIssn, normalizeUrl, slugify } from "@/lib/text";

describe("fuso de Brasília", () => {
  it("data de hoje considera UTC-3", () => {
    expect(todayIso(new Date("2026-12-09T02:30:00Z"))).toBe("2026-12-08");
    expect(todayIso(new Date("2026-12-09T03:30:00Z"))).toBe("2026-12-09");
  });
  it("converte campos datetime-local", () => {
    const d = fromLocalInput("2027-03-10T14:00")!;
    expect(d.toISOString()).toBe("2027-03-10T17:00:00.000Z");
    expect(toLocalInput(d)).toBe("2027-03-10T14:00");
    expect(startOfDayUtc("2027-03-10").toISOString()).toBe("2027-03-10T03:00:00.000Z");
  });
  it("conta dias restantes", () => {
    const now = new Date("2026-12-08T12:00:00Z");
    expect(daysUntil("2026-12-15", now)).toBe(7);
    expect(daysUntil("2026-12-08", now)).toBe(0);
    expect(addDaysIso("2026-12-30", 3)).toBe("2027-01-02");
  });
});

describe("agenda do monitoramento (6h, 12h, 18h de Brasília)", () => {
  const sched: MonitorSchedule = { enabled: true, hours: [6, 12, 18], timezone: "America/Sao_Paulo" };
  it("identifica o horário vigente", () => {
    const s = currentSlot(new Date("2026-12-08T15:30:00Z"), sched)!; // 12h30 em Brasília
    expect(s.slot).toBe("2026-12-08T12");
    expect(s.startsAt.toISOString()).toBe("2026-12-08T15:00:00.000Z");
  });
  it("antes das 6h, vale o horário das 18h do dia anterior", () => {
    expect(currentSlot(new Date("2026-12-08T07:00:00Z"), sched)!.slot).toBe("2026-12-07T18"); // 4h em Brasília
  });
  it("lista os próximos horários", () => {
    const next = nextSlots(new Date("2026-12-08T15:30:00Z"), sched, 3).map((d) => d.toISOString());
    expect(next).toEqual(["2026-12-08T21:00:00.000Z", "2026-12-09T09:00:00.000Z", "2026-12-09T15:00:00.000Z"]);
  });
});

describe("robots.txt", () => {
  const rules = parseRobots(["User-agent: *", "Disallow: /admin", "Allow: /admin/public", "Crawl-delay: 5", "", "User-agent: OutroBot", "Disallow: /"].join("\n"));
  it("aplica o grupo genérico", () => {
    expect(isAllowedByRobots(rules, "/index.php/rev/announcement")).toBe(true);
    expect(isAllowedByRobots(rules, "/admin/x")).toBe(false);
    expect(isAllowedByRobots(rules, "/admin/public/page")).toBe(true);
    expect(rules.crawlDelay).toBe(5);
  });
  it("prefere grupo específico do robô", () => {
    const r = parseRobots("User-agent: *\nAllow: /\n\nUser-agent: PPGADMConecta\nDisallow: /privado\n");
    expect(isAllowedByRobots(r, "/privado/x")).toBe(false);
    expect(isAllowedByRobots(r, "/publico")).toBe(true);
  });
  it("suporta curingas e âncora", () => {
    const r = parseRobots("User-agent: *\nDisallow: /*.pdf$\n");
    expect(isAllowedByRobots(r, "/arquivo.pdf")).toBe(false);
    expect(isAllowedByRobots(r, "/arquivo.pdf?x=1")).toBe(true);
  });
  it("o robô não acessa páginas bloqueadas nem contorna 403", async () => {
    const calls: string[] = [];
    const fake = (async (url: string) => {
      calls.push(String(url));
      if (String(url).endsWith("/robots.txt")) return new Response("User-agent: *\nDisallow: /bloqueado\n", { status: 200 });
      if (String(url).includes("/proibido")) return new Response("no", { status: 403 });
      return new Response("<html>ok</html>", { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
    }) as typeof fetch;
    const f = new PoliteFetcher({ minIntervalMs: 0, fetchImpl: fake });
    await expect(f.get("https://site.exemplo/bloqueado/pagina")).rejects.toMatchObject({ kind: "robots" });
    expect(calls.some((c) => c.includes("/bloqueado"))).toBe(false);
    await expect(f.get("https://site.exemplo/proibido")).rejects.toMatchObject({ status: 403 });
    expect((await f.get("https://site.exemplo/ok")).body).toContain("ok");
  });
});

describe("calendário (ICS e Google)", () => {
  const item: CalendarItem = {
    uid: "evento-1",
    kind: "evento",
    id: 1,
    title: "Seminário; teste, com vírgula",
    category: "cursos",
    start: "2027-03-10T17:00:00.000Z",
    end: "2027-03-10T19:00:00.000Z",
    allDay: false,
    location: "Auditório, UFV",
    modality: null,
    responsible: null,
    organizer: null,
    description: "Linha 1\nLinha 2 com um texto bem longo para forçar a dobra de linha no arquivo iCalendar, que deve ter no máximo setenta e cinco octetos.",
    url: "/calendario/evento/seminario",
    externalUrl: null,
    registrationUrl: null,
    isDeadline: false,
    isDemo: false,
  };
  it("gera ICS válido com escape e dobra de linhas", () => {
    const ics = buildIcs([item, { ...item, uid: "chamada-2", allDay: true, start: "2027-04-30T03:00:00.000Z", end: null, isDeadline: true }], { name: "Teste", siteUrl: "https://portal.exemplo" });
    expect(ics).toContain("BEGIN:VCALENDAR\r\n");
    expect(ics).toContain("SUMMARY:Seminário\\; teste\\, com vírgula");
    expect(ics).toContain("DTSTART:20270310T170000Z");
    expect(ics).toContain("DTSTART;VALUE=DATE:20270430");
    expect(ics).toContain("DTEND;VALUE=DATE:20270501");
    expect(ics).toContain("TRIGGER:-P3D");
    for (const line of ics.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });
  it("dobra linhas sem quebrar caracteres multibyte", () => {
    const folded = foldLine("DESCRIPTION:" + "ação ".repeat(40));
    expect(folded.split("\r\n ").join("")).toBe("DESCRIPTION:" + "ação ".repeat(40));
  });
  it("link do Google Agenda", () => {
    const url = new URL(googleCalendarUrl(item, "https://portal.exemplo"));
    expect(url.searchParams.get("dates")).toBe("20270310T170000Z/20270310T190000Z");
    expect(url.searchParams.get("ctz")).toBe("America/Sao_Paulo");
  });
});

describe("utilitários", () => {
  it("ISSN", () => {
    expect(normalizeIssn("0034 7612")).toBe("0034-7612");
    expect(isValidIssn("0034-7612")).toBe(true);
    expect(isValidIssn("0034-7613")).toBe(false);
  });
  it("URL e slug", () => {
    expect(normalizeUrl("https://Revista.Exemplo.br/a/?utm_source=x#topo")).toBe(normalizeUrl("https://revista.exemplo.br/a"));
    expect(slugify("Dossiê: Gestão Pública & Inovação")).toBe("dossie-gestao-publica-e-inovacao");
  });
  it("CSV protege contra fórmulas e escapa aspas", () => {
    const csv = toCsv([{ a: "=HYPERLINK(1)", b: 'diz "oi"', c: -5 }]);
    expect(csv).toContain("'=HYPERLINK(1)");
    expect(csv).toContain('"diz ""oi"""');
    expect(csv).toContain(",-5");
  });
  it("força de senha", () => {
    expect(validatePasswordStrength("curta1")).not.toBeNull();
    expect(validatePasswordStrength("somenteletrasmesmo")).not.toBeNull();
    expect(validatePasswordStrength("frase longa 2027")).toBeNull();
  });
});

describe("permissões", () => {
  it("colaborador só cria rascunhos", () => {
    expect(can("colaborador", "content.draft")).toBe(true);
    expect(can("colaborador", "content.publish")).toBe(false);
    expect(can("colaborador", "suggestions.review")).toBe(false);
  });
  it("apenas administração gerencia usuários e regras", () => {
    for (const r of ["secretaria", "representacao", "comissao", "colaborador"]) {
      expect(can(r, "users.manage")).toBe(false);
      expect(can(r, "rules.manage")).toBe(false);
    }
    expect(can("admin", "users.manage")).toBe(true);
  });
  it("perfil desconhecido não tem acesso", () => {
    expect(can("hacker", "content.draft")).toBe(false);
    expect(can(null, "content.draft")).toBe(false);
  });
});

describe("formulários", () => {
  it("nenhum campo usa nome que sobrescreve propriedades do <form> (ex.: id)", () => {
    // Com <input name="id">, form.id devolve o campo em vez do atributo id do formulário. O React usa form.id
    // ao incluir o botão clicado (name/value) nos dados enviados e, com isso, o valor do botão se perdia —
    // os botões "Descartar", "Arquivar", "Rejeitar" etc. não tinham efeito.
    const forbidden = /\bname=["{]+(id|action|method|target|submit|reset|elements|length|encoding|enctype)["}]/;
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.tsx$/.test(entry.name)) {
          fs.readFileSync(full, "utf8")
            .split("\n")
            .forEach((line, i) => forbidden.test(line) && offenders.push(`${path.relative(process.cwd(), full)}:${i + 1}`));
        }
      }
    };
    walk(path.join(process.cwd(), "src"));
    expect(offenders).toEqual([]);
  });
});

describe("detecção de campos alterados no painel", () => {
  const saved = { titleOriginal: "Chamada X", areas: ["estrategia", "administracao"], themes: ["a", "b"], deadline: null as string | null };
  it("salvar sem mudanças não altera nada, mesmo com áreas em outra ordem", () => {
    expect(changedFields({ ...saved, areas: ["administracao", "estrategia"] }, saved, ["areas"])).toEqual([]);
  });
  it("detecta mudanças reais", () => {
    expect(changedFields({ ...saved, areas: ["administracao"], deadline: "2027-03-01" }, saved, ["areas"])).toEqual(["areas", "deadline"]);
  });
  it("ordem continua importando nas listas que não são conjuntos", () => {
    expect(changedFields({ ...saved, themes: ["b", "a"] }, saved, ["areas"])).toEqual(["themes"]);
  });
  it("chamada coletada (temas com vírgula, áreas fora de ordem) salva sem mudanças não trava nada", () => {
    const stored = {
      titleOriginal: "Chamada para edição especial: Soberania Digital",
      summaryPt: "Primeiro parágrafo.\nSegundo parágrafo.",
      callType: "edicao_especial",
      scope: null,
      languages: ["pt", "en"],
      openingDate: null,
      deadline: "2027-03-31",
      publicationYear: null,
      callUrl: "https://revista.exemplo.br/announcement/view/64",
      submissionUrl: null,
      apcStatus: "nao_informado",
      apcDetails: null,
      themes: ["Qual conceito de soberania digital, útil na prática, deve ser articulado?", "Capacidades estatais"],
      areas: ["estrategia", "administracao-publica", "administracao"],
      journalId: 3,
    };
    // O que o navegador envia ao salvar sem mexer em nada: os campos do formulário, com as áreas na ordem do catálogo
    const fd = callFormDataFrom(callToFormValues(stored));
    fd.delete("areas");
    for (const a of ["administracao", "administracao-publica", "estrategia"]) fd.append("areas", a);
    fd.set("summaryPt", "Primeiro parágrafo.\r\nSegundo parágrafo.");
    const { values } = readCallForm(fd);
    expect(changedFields(values, callBaselineValues(stored), ["areas"])).toEqual([]);
    // Uma alteração real continua detectada
    fd.set("deadline", "2027-04-30");
    expect(changedFields(readCallForm(fd).values, callBaselineValues(stored), ["areas"])).toEqual(["deadline"]);
  });
});

describe("connection string do PostgreSQL", () => {
  it("remove parâmetros que só o libpq entende (ex.: channel_binding do Neon)", () => {
    expect(normalizePostgresUrl("postgresql://u:p@ep-x-pooler.sa-east-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require")).toBe(
      "postgresql://u:p@ep-x-pooler.sa-east-1.aws.neon.tech/neondb?sslmode=require",
    );
    expect(normalizePostgresUrl("postgres://u:p@h/db?channel_binding=require")).toBe("postgres://u:p@h/db");
  });
  it("não altera endereços sem esses parâmetros", () => {
    const url = "postgres://u:p%40ss@h:6543/db?sslmode=require";
    expect(normalizePostgresUrl(url)).toBe(url);
    expect(normalizePostgresUrl("postgres://u:p@h/db")).toBe("postgres://u:p@h/db");
  });
});
