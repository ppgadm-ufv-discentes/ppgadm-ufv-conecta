import { describe, expect, it } from "vitest";
import { decideStatus } from "@/lib/monitor/calls-pipeline";
import { detectCongressDates } from "@/lib/monitor/congress";
import { analyzeDeadlines, findDates, textContainsDate } from "@/lib/monitor/dates-extract";
import { detectApc, extractCall } from "@/lib/monitor/extract";

describe("datas", () => {
  it("reconhece formatos em português, inglês e espanhol", () => {
    const iso = (t: string) => findDates(t).map((d) => d.iso);
    expect(iso("até 15 de março de 2027")).toEqual(["2027-03-15"]);
    expect(iso("1º de abril de 2027")).toEqual(["2027-04-01"]);
    expect(iso("March 15, 2027")).toEqual(["2027-03-15"]);
    expect(iso("15th March 2027")).toEqual(["2027-03-15"]);
    expect(iso("30 de junio de 2027")).toEqual(["2027-06-30"]);
    expect(iso("30/04/2027")).toEqual(["2027-04-30"]);
    expect(iso("2027-05-02")).toEqual(["2027-05-02"]);
  });

  it("ignora datas sem ano e datas inválidas", () => {
    expect(findDates("Prazo: 15 de março")).toEqual([]);
    expect(findDates("31/02/2027")).toEqual([]);
  });

  it("identifica o prazo final de submissão pelo contexto", () => {
    const a = analyzeDeadlines("Chamada para dossiê. Publicação prevista: dezembro de 2027. Prazo para submissão: 30 de abril de 2027.");
    expect(a.deadline).toBe("2027-04-30");
    expect(a.deadlineSnippet).toMatch(/Prazo para submissão/);
    expect(a.ambiguous).toBe(false);
  });

  it("período de submissão: abertura e prazo", () => {
    const a = analyzeDeadlines("Período de submissão: de 01/02/2027 a 30/04/2027.");
    expect(a.opening).toBe("2027-02-01");
    expect(a.deadline).toBe("2027-04-30");
  });

  it("editais: lê \"Inscrições: data a data\" (formato do CNPq)", () => {
    const texto = "Chamada Inscrições: 04/12/2026 a 03/03/2027 ANEXO I - Modelo. Cronograma Retificado";
    const a = analyzeDeadlines(texto, { registrationPeriod: true });
    expect(a.opening).toBe("2026-12-04");
    expect(a.deadline).toBe("2027-03-03");
    expect(a.ambiguous).toBe(false);
    // Em congressos e periódicos, "inscrições" pode ser a de participantes: não vira prazo de submissão
    expect(analyzeDeadlines(texto).deadline).toBeNull();
    expect(analyzeDeadlines("Inscrições: 13/03/2027 a 04/12/2026", { registrationPeriod: true }).deadline).toBeNull();
  });

  it("prorrogação prevalece sobre o prazo original", () => {
    const a = analyzeDeadlines("Deadline: March 15, 2027. Extended deadline: April 10, 2027.");
    expect(a.deadline).toBe("2027-04-10");
    expect(a.candidates.some((c) => c.extended)).toBe(true);
  });

  it("não confunde data de publicação ou de notificação com prazo", () => {
    const a = analyzeDeadlines("Notification of acceptance: June 1, 2027. Expected publication: December 2027.");
    expect(a.deadline).toBeNull();
  });

  it("sem rótulo de prazo, não escolhe data", () => {
    expect(analyzeDeadlines("Evento realizado em 10 de maio de 2027.").deadline).toBeNull();
  });

  it("valida citações da IA contra o texto", () => {
    expect(textContainsDate("Submissions close on 30 April 2027", "2027-04-30")).toBe(true);
    expect(textContainsDate("Submissions close soon", "2027-04-30")).toBe(false);
  });
});

describe("extração de chamadas", () => {
  const html = `<html lang="pt-BR"><head><title>Chamada de artigos: Dossiê Gestão Pública e Inovação</title></head><body><main>
    <h1>Chamada de artigos: Dossiê Gestão Pública e Inovação</h1>
    <p>A revista convida pesquisadores a submeterem artigos para o dossiê temático sobre inovação no setor público.</p>
    <p>Prazo para submissão: 30 de abril de 2027.</p>
    <p>A revista não cobra taxas de submissão ou publicação.</p>
    <p><a href="https://revista.exemplo.br/index.php/rev/about/submissions">Submissões</a></p>
  </main></body></html>`;

  it("extrai tipo, prazo, taxa e link de submissão", () => {
    const ex = extractCall({ html, url: "https://revista.exemplo.br/index.php/rev/announcement/view/1" });
    expect(ex.isCall).toBe(true);
    expect(ex.callType).toBe("dossie");
    expect(ex.deadline.deadline).toBe("2027-04-30");
    expect(ex.apc.status).toBe("sem_taxa");
    expect(ex.submissionUrl).toContain("/about/submissions");
  });

  it("taxa não mencionada fica como não informada", () => {
    expect(detectApc("Envie seu artigo.").status).toBe("nao_informado");
    expect(detectApc("Article processing charge: USD 1,500").status).toBe("com_taxa");
  });
});

describe("regra de decisão (publicar ou revisar)", () => {
  const base = { official: true, deadline: "2027-04-30", ambiguous: false, callType: "dossie", isCall: true, journalIdentified: true, today: "2026-12-08" };

  it("confirma apenas com todas as evidências", () => {
    expect(decideStatus(base)).toEqual({ status: "confirmada", reasons: [] });
  });

  it.each([
    [{ official: false }, /site oficial/],
    [{ deadline: null }, /Prazo/],
    [{ ambiguous: true }, /Mais de um prazo/],
    [{ journalIdentified: false }, /Periódico/],
    [{ isCall: false }, /chamada/],
  ])("vai para revisão quando falta evidência (%o)", (patch, reason) => {
    const d = decideStatus({ ...base, ...patch });
    expect(d.status).toBe("pendente_revisao");
    expect(d.reasons.join(" ")).toMatch(reason);
  });

  it("prazo vencido encerra", () => {
    expect(decideStatus({ ...base, deadline: "2026-01-01" }).status).toBe("encerrada");
  });

  it("fluxo contínuo dispensa prazo", () => {
    expect(decideStatus({ ...base, callType: "fluxo_continuo", deadline: null }).status).toBe("confirmada");
  });
});

describe("datas de congressos", () => {
  it("associa cada data ao rótulo mais próximo", () => {
    const d = detectCongressDates(
      "XLIX EnANPAD. Submissão de trabalhos: até 15 de março de 2027. Divulgação dos resultados: 20 de maio de 2027. Inscrições até 30 de junho de 2027. O evento será realizado de 15 a 18 de setembro de 2027.",
    );
    expect(d.submissionDeadline?.date).toBe("2027-03-15");
    expect(d.resultsDate?.date).toBe("2027-05-20");
    expect(d.registrationDeadline?.date).toBe("2027-06-30");
    expect(d.startDate?.date).toBe("2027-09-15");
    expect(d.endDate?.date).toBe("2027-09-18");
  });

  it("não inventa datas sem ano", () => {
    expect(detectCongressDates("Submissões em breve. Evento em setembro.")).toEqual({});
  });

  it("lê listas de dias como período e ignora a data de versão do edital (páginas da ANPAD)", () => {
    const d = detectCongressDates(
      "APRESENTAÇÃO O XI Encontro de Marketing da ANPAD - EMA 2027 será realizado nos dias 11, 12 e 13 de maio de 2027, em São Paulo - SP. Clique aqui para acessar a Chamada de Trabalhos - V. 27/11/2026 ANPAD - Associação Nacional",
    );
    expect(d.startDate?.date).toBe("2027-05-11");
    expect(d.endDate?.date).toBe("2027-05-13");
    expect(d.submissionDeadline).toBeUndefined();
  });

  it("lista de dias em inglês", () => {
    const d = detectCongressDates("The conference will be held on 7, 8 and 9 July 2027 in Lisbon.");
    expect(d.startDate?.date).toBe("2027-07-07");
    expect(d.endDate?.date).toBe("2027-07-09");
  });
});
