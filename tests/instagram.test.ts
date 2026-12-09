import { describe, expect, it } from "vitest";
import { analyzeCaption, cleanCaption, findCaptionTimes, parseInstagramUrl, prefillOptions } from "@/lib/instagram/caption";

describe("link do post", () => {
  it("normaliza post, reel e link com perfil no caminho", () => {
    expect(parseInstagramUrl("https://www.instagram.com/p/C1a2B3c4D5e/?igsh=abc123")).toEqual({ shortcode: "C1a2B3c4D5e", permalink: "https://www.instagram.com/p/C1a2B3c4D5e/" });
    expect(parseInstagramUrl("https://instagram.com/ppgadmufv/reel/DAbc_12-3/")?.permalink).toBe("https://www.instagram.com/reel/DAbc_12-3/");
    expect(parseInstagramUrl("https://www.instagram.com/reels/DAbc12345/")?.permalink).toBe("https://www.instagram.com/reel/DAbc12345/");
  });
  it("recusa outros endereços", () => {
    expect(parseInstagramUrl("https://www.instagram.com/ppgadmufv/")).toBeNull();
    expect(parseInstagramUrl("https://evil.example/p/C1a2B3c4D5e/")).toBeNull();
    expect(parseInstagramUrl("não é link")).toBeNull();
  });
});

describe("limpeza da legenda", () => {
  it("troca 📅 ⏰ 📍 por rótulos, tira emojis e o bloco de hashtags", () => {
    const out = cleanCaption("📢 Aula inaugural!\n📅 08/03 | ⏰ 14h | 📍 Auditório do DAD\nVem com a gente 🎓✨ #PPGAdm\n\n#ufv #posgraduacao @ppgadmufv");
    expect(out).toBe("Aula inaugural!\nData: 08/03\nHorário: 14h\nLocal: Auditório do DAD\nVem com a gente PPGAdm");
  });
  it("junta o emoji sozinho na linha com o conteúdo de baixo", () => {
    expect(cleanCaption("Onde?\n📍\nSala 101 do PVB")).toBe("Onde?\nLocal: Sala 101 do PVB");
  });
});

describe("horários", () => {
  it("lê intervalos e horários soltos", () => {
    expect(findCaptionTimes("das 14h às 16h30").map((x) => [x.start, x.end])).toEqual([["14:00", "16:30"]]);
    expect(findCaptionTimes("às 19hs, com abertura").map((x) => x.start)).toEqual(["19:00"]);
    expect(findCaptionTimes("Início: 9:30").map((x) => x.start)).toEqual(["09:30"]);
  });
  it("não confunde carga horária nem numeração com horário", () => {
    expect(findCaptionTimes("Carga horária: 4h. Certificado de 8h de curso")).toEqual([]);
    expect(findCaptionTimes("Turma 2: 15/03")).toEqual([]);
  });
});

describe("análise de legendas", () => {
  it("convite de atividade com data sem ano, horário, local e transmissão", () => {
    const a = analyzeCaption(
      "📢 Aula inaugural 2027/1\n\nO PPGAdm convida para a aula inaugural com a Profa. Maria Silva.\n📅 08/03 (segunda-feira)\n⏰ 14h às 16h\n📍 Auditório do DAD\nTransmissão: youtube.com/@ppgadmufv\n\n#PPGAdm #UFV",
      "2027-02-20",
    );
    expect(a.kind).toBe("evento");
    expect(a.title).toBe("Aula inaugural 2027/1");
    expect(a.startsAt).toBe("2027-03-08T14:00:00-03:00");
    expect(a.endsAt).toBe("2027-03-08T16:00:00-03:00");
    expect(a.allDay).toBe(false);
    expect(a.modality).toBe("hibrida");
    expect(a.location).toBe("Auditório do DAD");
    expect(a.onlineUrl).toBe("https://youtube.com/@ppgadmufv");
    expect(a.trainingType).toBe("palestra");
    expect(a.date?.inferredYear).toBe(true);
    expect(a.warnings.join(" ")).toContain("não traz o ano");
  });

  it("deduz o ano seguinte para data de janeiro em post de dezembro", () => {
    const a = analyzeCaption("Participe! Dia 15/01, às 19h, no Zoom.", "2026-12-09");
    expect(a.startsAt).toBe("2027-01-15T19:00:00-03:00");
    expect(a.modality).toBe("online");
  });

  it("defesa de dissertação com rótulos e data completa", () => {
    const a = analyzeCaption(
      "DEFESA DE DISSERTAÇÃO\n\nDiscente: Fulana de Tal\nOrientador: Prof. Dr. Beltrano Souza\nTítulo: “Governança colaborativa em consórcios intermunicipais”\n🗓 15 de março de 2027, às 9h\n💻 meet.google.com/abc-defg-hij",
      "2027-03-01",
    );
    expect(a.kind).toBe("defesa");
    expect(a.defenseKind).toBe("defesa-mestrado");
    expect(a.studentName).toBe("Fulana de Tal");
    expect(a.advisor).toBe("Prof. Dr. Beltrano Souza");
    expect(a.workTitle).toBe("Governança colaborativa em consórcios intermunicipais");
    expect(a.startsAt).toBe("2027-03-15T09:00:00-03:00");
    expect(a.date?.inferredYear).toBe(false);
    expect(a.modality).toBe("online");
    const defesa = prefillOptions(a, parseInstagramUrl("https://www.instagram.com/p/ABCDE12345/")!)[0];
    expect(defesa.kind).toBe("defesa");
    const p = new URL(defesa.href, "https://x").searchParams;
    expect(p.get("studentName")).toBe("Fulana de Tal");
    expect(p.get("kind")).toBe("defesa-mestrado");
    expect(p.get("streamUrl")).toBe("https://meet.google.com/abc-defg-hij");
    expect(p.get("invitationUrl")).toBe("https://www.instagram.com/p/ABCDE12345/");
    expect(p.get("origem")).toBe("instagram");
  });

  it("qualificação de doutorado", () => {
    const a = analyzeCaption("Exame de qualificação\nDoutorando: Ciclano\nData: 20/04/2027 às 14h", "2027-04-01");
    expect(a.kind).toBe("defesa");
    expect(a.defenseKind).toBe("qualificacao-doutorado");
  });

  it("minicurso de vários dias sem horário vira dia inteiro com término exclusivo", () => {
    const a = analyzeCaption("Minicurso de introdução ao R\n22 a 24/02 no Laboratório de Informática.\nCarga horária: 12h.\nInscrições até 15/02: forms.gle/abc123", "2027-01-30");
    expect(a.kind).toBe("evento");
    expect(a.categorySlug).toBe("cursos");
    expect(a.trainingType).toBe("minicurso");
    expect(a.allDay).toBe(true);
    expect(a.startsAt).toBe("2027-02-22T00:00:00-03:00");
    expect(a.endsAt).toBe("2027-02-25T00:00:00-03:00");
    expect(a.deadline?.start).toBe("2027-02-15");
    expect(a.registrationUrl).toBe("https://forms.gle/abc123");
    expect(a.time).toBeNull();
  });

  it("post de parabéns sem data vira notícia", () => {
    const a = analyzeCaption("🎉 Parabéns à doutoranda Ana pela publicação do artigo na RAP! 👏\n\n#orgulho", "2027-05-10");
    expect(a.kind).toBe("noticia");
    expect(a.title).toBe("Parabéns à doutoranda Ana pela publicação do artigo na RAP!");
    const noticia = prefillOptions(a, parseInstagramUrl("https://www.instagram.com/p/ABCDE12345/")!)[0];
    expect(noticia.kind).toBe("noticia");
    expect(new URL(noticia.href, "https://x").searchParams.get("body")).toContain("https://www.instagram.com/p/ABCDE12345/");
  });

  it("edital com prazo vira oportunidade", () => {
    const a = analyzeCaption("Edital de bolsas de mestrado 2027\nInscrições até 10/12/2026.\nEdital completo: https://posadministracao.ufv.br/edital-bolsas.pdf", "2026-11-20");
    expect(a.kind).toBe("oportunidade");
    expect(a.deadline?.start).toBe("2026-12-10");
    const op = prefillOptions(a, parseInstagramUrl("https://www.instagram.com/p/ABCDE12345/")!)[0];
    const p = new URL(op.href, "https://x").searchParams;
    expect(p.get("deadline")).toBe("2026-12-10");
    expect(p.get("officialUrl")).toBe("https://posadministracao.ufv.br/edital-bolsas.pdf");
  });

  it("título pula linhas genéricas e avisa sobre link na bio", () => {
    const a = analyzeCaption("CONVITE\nRoda de conversa sobre maternidade na pós\n📅 12 de abril, 18h30\nInscrições pelo link na bio!", "2027-03-30");
    expect(a.title).toBe("Roda de conversa sobre maternidade na pós");
    expect(a.startsAt).toBe("2027-04-12T18:30:00-03:00");
    expect(a.warnings.some((w) => w.includes("bio"))).toBe(true);
  });
});
