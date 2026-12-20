import { describe, expect, it } from "vitest";
import { isIsoDate } from "@/lib/dates";
import { PoliteFetcher } from "@/lib/monitor/http";

describe("tela antirrobô", () => {
  it("é registrada como bloqueio e o site não recebe novas requisições na mesma execução", async () => {
    let hits = 0;
    const f = new PoliteFetcher({ minIntervalMs: 0, respectRobots: false, fetchImpl: (async () => (hits++, new Response("<title>Radware Captcha Page</title> made us think that you are a bot", { status: 200, headers: { "content-type": "text/html" } }))) as typeof fetch });
    await expect(f.get("https://x.edu.br/edital/1")).rejects.toThrow(/verificação humana/);
    await expect(f.get("https://x.edu.br/edital/2")).rejects.toThrow(/verificação humana/);
    expect(hits).toBe(1);
  });
});

describe("datas", () => {
  it("recusa datas que não existem", () => {
    expect(isIsoDate("2027-02-31")).toBe(false);
    expect(isIsoDate("2027-02-28")).toBe(true);
  });
});
