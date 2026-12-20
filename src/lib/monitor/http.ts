/**
 * Cliente HTTP do monitoramento — "robô educado":
 * - identifica-se com User-Agent próprio e página explicativa;
 * - respeita robots.txt (RFC 9309), inclusive Crawl-delay;
 * - limita a frequência de requisições por domínio;
 * - não contorna autenticação, CAPTCHAs, paywalls ou bloqueios (403/429 são registrados como falha).
 */
export const BOT_NAME = "PPGADMConecta";

export function userAgent(): string {
  const site = process.env.SITE_URL || "https://example.org";
  const contact = process.env.MONITOR_CONTACT_EMAIL ? `; ${process.env.MONITOR_CONTACT_EMAIL}` : "";
  return `${BOT_NAME}/1.0 (+${site.replace(/\/$/, "")}/sobre#monitoramento${contact})`;
}

export class FetchError extends Error {
  constructor(
    message: string,
    public readonly kind: "http" | "robots" | "timeout" | "rede" | "tamanho",
    public readonly status?: number,
  ) {
    super(message);
  }
}

export type FetchResult = {
  url: string;
  finalUrl: string;
  status: number;
  contentType: string;
  body: string;
  etag: string | null;
  lastModified: string | null;
  notModified: boolean;
};

type RobotsRules = { allow: string[]; disallow: string[]; crawlDelay: number | null };

export type FetcherOptions = {
  minIntervalMs?: number;
  timeoutMs?: number;
  maxBytes?: number;
  respectRobots?: boolean;
  fetchImpl?: typeof fetch;
};

/** Interpreta robots.txt e devolve as regras aplicáveis ao nosso robô (ou ao grupo "*"). */
export function parseRobots(text: string, agent = BOT_NAME): RobotsRules {
  const groups: { agents: string[]; rules: RobotsRules }[] = [];
  let current: { agents: string[]; rules: RobotsRules } | null = null;
  let lastWasAgent = false;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line) continue;
    const idx = line.indexOf(":");
    if (idx < 0) continue;
    const field = line.slice(0, idx).trim().toLowerCase();
    const value = line.slice(idx + 1).trim();
    if (field === "user-agent") {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: { allow: [], disallow: [], crawlDelay: null } };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!current) continue;
    if (field === "allow" && value) current.rules.allow.push(value);
    else if (field === "disallow" && value) current.rules.disallow.push(value);
    else if (field === "crawl-delay") {
      const n = Number(value);
      if (Number.isFinite(n)) current.rules.crawlDelay = n;
    }
  }
  const me = agent.toLowerCase();
  const specific = groups.filter((g) => g.agents.some((a) => a !== "*" && me.includes(a)));
  const chosen = specific.length ? specific : groups.filter((g) => g.agents.includes("*"));
  return {
    allow: chosen.flatMap((g) => g.rules.allow),
    disallow: chosen.flatMap((g) => g.rules.disallow),
    crawlDelay: chosen.map((g) => g.rules.crawlDelay).find((c) => c != null) ?? null,
  };
}

function patternMatches(pattern: string, path: string): number {
  // Suporta "*" e "$" (RFC 9309). Retorna o comprimento do padrão se casar, -1 caso contrário.
  const anchored = pattern.endsWith("$");
  const body = anchored ? pattern.slice(0, -1) : pattern;
  const regex = new RegExp("^" + body.split("*").map((p) => p.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*") + (anchored ? "$" : ""));
  return regex.test(path) ? pattern.length : -1;
}

export function isAllowedByRobots(rules: RobotsRules, pathWithQuery: string): boolean {
  let bestAllow = -1;
  let bestDisallow = -1;
  for (const p of rules.allow) bestAllow = Math.max(bestAllow, patternMatches(p, pathWithQuery));
  for (const p of rules.disallow) bestDisallow = Math.max(bestDisallow, patternMatches(p, pathWithQuery));
  if (bestDisallow < 0) return true;
  return bestAllow >= bestDisallow;
}

/** Telas de verificação antirrobô: chegam com status 200 e não são o conteúdo pedido. */
const CHALLENGE_HOST_RE = /(^|\.)(perfdrive\.com|geo\.captcha-delivery\.com|challenges\.cloudflare\.com)$/i;
const CHALLENGE_BODY_RE = /Radware (Captcha|Bot Manager)|made us think that you are a bot|<title>Just a moment\.\.\.<\/title>|solve this CAPTCHA to request unblock/i;

export class PoliteFetcher {
  /** Sites que pediram verificação humana nesta execução: não recebem novas requisições. */
  private challenged = new Set<string>();

  private refuse(origin: string): never {
    this.challenged.add(origin);
    throw new FetchError(`A fonte exige verificação humana (tela antirrobô) em ${origin}; não será contornada`, "http", 403);
  }

  private robots = new Map<string, RobotsRules | "allow-all" | "deny-all">();
  private lastHit = new Map<string, number>();
  readonly opts: Required<FetcherOptions>;

  constructor(opts: FetcherOptions = {}) {
    this.opts = {
      minIntervalMs: opts.minIntervalMs ?? Number(process.env.MONITOR_MIN_INTERVAL_MS ?? 3000),
      timeoutMs: opts.timeoutMs ?? 25_000,
      maxBytes: opts.maxBytes ?? 3_000_000,
      respectRobots: opts.respectRobots ?? true,
      fetchImpl: opts.fetchImpl ?? fetch,
    };
  }

  private async rawFetch(url: string, headers: Record<string, string> = {}) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), this.opts.timeoutMs);
    try {
      return await this.opts.fetchImpl(url, {
        headers: { "User-Agent": userAgent(), "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.8,es;q=0.6", ...headers },
        redirect: "follow",
        signal: ctrl.signal,
      });
    } catch (err) {
      if ((err as Error).name === "AbortError") throw new FetchError(`Tempo esgotado ao acessar ${url}`, "timeout");
      throw new FetchError(`Falha de rede ao acessar ${url}: ${(err as Error).message}`, "rede");
    } finally {
      clearTimeout(timer);
    }
  }

  private async robotsFor(origin: string) {
    if (this.robots.has(origin)) return this.robots.get(origin)!;
    let rules: RobotsRules | "allow-all" | "deny-all" = "allow-all";
    try {
      await this.wait(origin);
      const res = await this.rawFetch(`${origin}/robots.txt`, { Accept: "text/plain" });
      if (res.status >= 500) rules = "deny-all"; // RFC 9309: servidor indisponível => não rastrear
      else if (res.ok) rules = parseRobots(await res.text());
      else rules = "allow-all"; // 4xx: sem robots.txt
    } catch {
      rules = "allow-all";
    }
    this.robots.set(origin, rules);
    return rules;
  }

  private async wait(origin: string, extraDelayMs = 0) {
    const last = this.lastHit.get(origin) ?? 0;
    const gap = Math.max(this.opts.minIntervalMs, extraDelayMs);
    const elapsed = Date.now() - last;
    if (elapsed < gap) await new Promise((r) => setTimeout(r, gap - elapsed));
    this.lastHit.set(origin, Date.now());
  }

  /** Verifica robots.txt, respeita o intervalo por domínio e trata os códigos de bloqueio. */
  private async checkedFetch(url: string, headers: Record<string, string>) {
    const u = new URL(url);
    const origin = u.origin;
    let crawlDelayMs = 0;
    if (this.challenged.has(origin)) this.refuse(origin);
    if (this.opts.respectRobots) {
      const rules = await this.robotsFor(origin);
      if (rules === "deny-all") throw new FetchError(`robots.txt indisponível (erro 5xx) em ${origin}; coleta adiada`, "robots");
      if (rules !== "allow-all") {
        if (!isAllowedByRobots(rules, u.pathname + u.search)) throw new FetchError(`Acesso automatizado não permitido pelo robots.txt: ${url}`, "robots");
        if (rules.crawlDelay) crawlDelayMs = Math.min(rules.crawlDelay, 30) * 1000;
      }
    }
    await this.wait(origin, crawlDelayMs);
    const res = await this.rawFetch(url, headers);
    if (res.url && CHALLENGE_HOST_RE.test(new URL(res.url).hostname)) this.refuse(origin);
    if (res.status === 401 || res.status === 403) throw new FetchError(`Acesso negado (${res.status}) — a fonte bloqueia acesso automatizado ou exige autenticação; não será contornado`, "http", res.status);
    if (res.status === 429) throw new FetchError(`Limite de requisições atingido (429) em ${origin}; nova tentativa na próxima execução`, "http", 429);
    return res;
  }

  async get(url: string, opts: { etag?: string | null; lastModified?: string | null; accept?: string } = {}): Promise<FetchResult> {
    const headers: Record<string, string> = { Accept: opts.accept ?? "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.5" };
    if (opts.etag) headers["If-None-Match"] = opts.etag;
    if (opts.lastModified) headers["If-Modified-Since"] = opts.lastModified;
    const res = await this.checkedFetch(url, headers);
    const base = {
      url,
      finalUrl: res.url || url,
      status: res.status,
      contentType: res.headers.get("content-type") ?? "",
      etag: res.headers.get("etag"),
      lastModified: res.headers.get("last-modified"),
    };
    if (res.status === 304) return { ...base, body: "", notModified: true };
    if (!res.ok) throw new FetchError(`HTTP ${res.status} ao acessar ${url}`, "http", res.status);
    const buf = await res.arrayBuffer();
    if (buf.byteLength > this.opts.maxBytes) throw new FetchError(`Resposta muito grande (${buf.byteLength} bytes) em ${url}`, "tamanho");
    const body = decodeBody(new Uint8Array(buf), base.contentType);
    if (body.length < 40_000 && CHALLENGE_BODY_RE.test(body)) this.refuse(new URL(url).origin);
    return { ...base, body, notModified: false };
  }

  /** Download binário (editais em PDF), com as mesmas regras de cortesia. */
  async getBinary(url: string, maxBytes = 15_000_000): Promise<{ finalUrl: string; status: number; contentType: string; bytes: Uint8Array }> {
    const res = await this.checkedFetch(url, { Accept: "application/pdf,*/*;q=0.5" });
    if (!res.ok) throw new FetchError(`HTTP ${res.status} ao acessar ${url}`, "http", res.status);
    const len = Number(res.headers.get("content-length") ?? 0);
    if (len > maxBytes) throw new FetchError(`Arquivo muito grande (${len} bytes) em ${url}`, "tamanho");
    const buf = await res.arrayBuffer();
    if (buf.byteLength > maxBytes) throw new FetchError(`Arquivo muito grande (${buf.byteLength} bytes) em ${url}`, "tamanho");
    return { finalUrl: res.url || url, status: res.status, contentType: res.headers.get("content-type") ?? "", bytes: new Uint8Array(buf) };
  }

  async getJson<T>(url: string, headers: Record<string, string> = {}): Promise<T> {
    const u = new URL(url);
    await this.wait(u.origin);
    const res = await this.rawFetch(url, { Accept: "application/json", ...headers });
    if (!res.ok) throw new FetchError(`HTTP ${res.status} em ${url}`, "http", res.status);
    return (await res.json()) as T;
  }
}

function decodeBody(bytes: Uint8Array, contentType: string): string {
  const declared = /charset=([^;]+)/i.exec(contentType)?.[1]?.trim().toLowerCase();
  const tryDecode = (enc: string) => {
    try {
      return new TextDecoder(enc, { fatal: false }).decode(bytes);
    } catch {
      return null;
    }
  };
  if (declared) return tryDecode(declared) ?? tryDecode("utf-8")!;
  const head = new TextDecoder("latin1").decode(bytes.slice(0, 2048));
  const meta = /<meta[^>]+charset=["']?([\w-]+)/i.exec(head)?.[1]?.toLowerCase();
  return tryDecode(meta ?? "utf-8") ?? tryDecode("utf-8")!;
}
