import { describe, expect, it } from "vitest";
import { classify, normalizeCategorical, rankSpell, spellBandFromLabel, type IndicatorInput } from "@/lib/classification/engine";
import { AREA27_2025_2028_RULES, parseRules, raiseLevel } from "@/lib/classification/rules";

const rules = AREA27_2025_2028_RULES;
const ind = (base: string, value: string | null, numericValue: number | null = null): IndicatorInput => ({
  base,
  value,
  numericValue,
  referenceYear: 2024,
  sourceUrl: "https://exemplo.org/lista",
  importId: 1,
  importedAt: "2026-01-01T00:00:00.000Z",
});

describe("regras da Área 27 (Quadro 1)", () => {
  it("são válidas segundo o esquema", () => {
    expect(() => parseRules(rules)).not.toThrow();
  });

  it("rejeita regras malformadas", () => {
    expect(() => parseRules({ ...rules, levels: rules.levels.slice(0, 2) })).toThrow();
    expect(() => parseRules({ ...rules, bases: [{ key: "X", label: "X", type: "categorical", map: { A: "ZZ" } }] })).toThrow();
  });

  it("normaliza valores categóricos", () => {
    expect(normalizeCategorical("Q1 (2023)")).toBe("Q1");
    expect(normalizeCategorical(" a* ")).toBe("A*");
    expect(normalizeCategorical("ABS 4*")).toBe("4*");
    expect(normalizeCategorical(null)).toBe("");
  });

  it.each([
    ["ABDC", "A*", "MB"],
    ["ABDC", "A", "MB"],
    ["ABDC", "B", "B"],
    ["ABDC", "C", "R"],
    ["AJG", "4*", "MB"],
    ["AJG", "2", "MB"],
    ["AJG", "1", "B"],
    ["JCR", "Q1", "MB"],
    ["JCR", "Q2", "B"],
    ["JCR", "Q3", "R"],
    ["SJR", "Q4", "F"],
  ])("%s %s → %s", (base, value, level) => {
    const r = classify(rules, [ind(base, value)], { inScielo: false });
    expect(r.level).toBe(level);
    expect(r.decisive?.base).toBe(base);
  });

  it("usa a melhor posição entre as bases e registra todas as evidências", () => {
    const r = classify(rules, [ind("SJR", "Q3"), ind("ABDC", "B"), ind("JCR", "Q2")], { inScielo: false });
    expect(r.level).toBe("B");
    expect(r.points).toBe(4);
    expect(r.candidates.map((c) => c.base).sort()).toEqual(["ABDC", "JCR", "SJR"]);
    expect(r.decisive?.sourceUrl).toBe("https://exemplo.org/lista");
  });

  it("sem indicadores, não inventa classificação", () => {
    const r = classify(rules, [], { inScielo: true });
    expect(r.level).toBe("NC");
    expect(r.points).toBeNull();
    expect(r.decisive).toBeNull();
  });

  it("valor fora do quadro não gera nível", () => {
    const r = classify(rules, [ind("ABDC", "Z")], { inScielo: false });
    expect(r.level).toBe("NC");
    expect(r.candidates[0].note).toMatch(/não corresponde/);
  });

  describe("SPELL", () => {
    const spellAt = (percentile: number) => ({ percentile, rank: Math.round(percentile) + 1, total: 100 });

    it("10% superiores: B com SciELO, R sem SciELO", () => {
      expect(classify(rules, [ind("SPELL", "1.2", 1.2)], { inScielo: true, spell: spellAt(5) }).level).toBe("B");
      expect(classify(rules, [ind("SPELL", "1.2", 1.2)], { inScielo: false, spell: spellAt(5) }).level).toBe("R");
    });

    it("30% seguintes: R, elevado a B pela SciELO (teto B)", () => {
      expect(classify(rules, [ind("SPELL", "0.8", 0.8)], { inScielo: false, spell: spellAt(20) }).level).toBe("R");
      expect(classify(rules, [ind("SPELL", "0.8", 0.8)], { inScielo: true, spell: spellAt(20) }).level).toBe("B");
    });

    it("faixa F e 30% restantes", () => {
      expect(classify(rules, [ind("SPELL", "0.3", 0.3)], { inScielo: false, spell: spellAt(50) }).level).toBe("F");
      expect(classify(rules, [ind("SPELL", "0.1", 0.1)], { inScielo: false, spell: spellAt(85) }).level).toBe("NC");
    });

    it("lê faixas informadas pela fonte (Periódicos-ADM)", () => {
      expect(spellBandFromLabel("10% melhores")).toEqual({ fromPct: 0, toPct: 10 });
      expect(spellBandFromLabel("Entre os 10% e 40% melhores")).toEqual({ fromPct: 10, toPct: 40 });
      expect(spellBandFromLabel("Entre os 70% e 100% melhores")).toEqual({ fromPct: 70, toPct: 100 });
      expect(spellBandFromLabel("0,834")).toBeNull();
      expect(spellBandFromLabel(null)).toBeNull();
    });

    it("classifica pela faixa quando não há fator de impacto", () => {
      const band = (label: string) => ({ percentile: spellBandFromLabel(label)!.fromPct, bandLabel: label });
      const top = classify(rules, [ind("SPELL", "10% melhores")], { inScielo: true, spell: band("10% melhores") });
      expect(top.level).toBe("B");
      expect(top.decisive?.note).toMatch(/Faixa informada pela fonte: "10% melhores"/);
      expect(classify(rules, [ind("SPELL", "10% melhores")], { inScielo: false, spell: band("10% melhores") }).level).toBe("R");
      expect(classify(rules, [ind("SPELL", "Entre os 10% e 40% melhores")], { inScielo: false, spell: band("Entre os 10% e 40% melhores") }).level).toBe("R");
      expect(classify(rules, [ind("SPELL", "Entre os 40% e 70% melhores")], { inScielo: true, spell: band("Entre os 40% e 70% melhores") }).level).toBe("R");
      expect(classify(rules, [ind("SPELL", "Entre os 70% e 100% melhores")], { inScielo: false, spell: band("Entre os 70% e 100% melhores") }).level).toBe("NC");
    });

    it("ajuste SciELO não se aplica a outras bases no modo spell_only", () => {
      expect(classify(rules, [ind("JCR", "Q3")], { inScielo: true }).level).toBe("R");
    });

    it("ajuste em todas as bases quando configurado", () => {
      const all = { ...rules, scieloAdjustment: { ...rules.scieloAdjustment, scope: "all_bases" as const } };
      expect(classify(all, [ind("JCR", "Q3")], { inScielo: true }).level).toBe("B");
      expect(classify(all, [ind("JCR", "Q1")], { inScielo: true }).level).toBe("MB");
    });

    it("ranking por percentil trata empates", () => {
      const r = rankSpell([
        { journalId: 1, value: 3 },
        { journalId: 2, value: 2 },
        { journalId: 3, value: 2 },
        { journalId: 4, value: 1 },
      ]);
      expect(r.get(1)).toMatchObject({ rank: 1, percentile: 0 });
      expect(r.get(2)?.rank).toBe(2);
      expect(r.get(3)?.rank).toBe(2);
      expect(r.get(4)).toMatchObject({ rank: 4, percentile: 75 });
    });
  });

  it("raiseLevel respeita o teto", () => {
    expect(raiseLevel("F", 1, "B")).toBe("R");
    expect(raiseLevel("R", 1, "B")).toBe("B");
    expect(raiseLevel("B", 1, "B")).toBe("B");
    expect(raiseLevel("MB", 1, "B")).toBe("MB");
  });
});
