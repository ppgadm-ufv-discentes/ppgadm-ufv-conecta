/**
 * Leitura de feeds (RSS 2.0 / Atom) e de páginas de avisos de revistas OJS.
 */
import * as cheerio from "cheerio";
import { collapseWhitespace } from "@/lib/text";

export type FeedItem = {
  title: string;
  link: string;
  published: string | null;
  /** Conteúdo em HTML (quando o feed traz o texto completo). */
  contentHtml: string | null;
};

export function parseFeed(xml: string, baseUrl: string): FeedItem[] {
  const $ = cheerio.load(xml, { xml: true });
  const items: FeedItem[] = [];
  const abs = (href: string | undefined) => {
    if (!href) return "";
    try {
      return new URL(href.trim(), baseUrl).toString();
    } catch {
      return "";
    }
  };
  $("entry").each((_, el) => {
    const e = $(el);
    const link = e.find('link[rel="alternate"]').attr("href") || e.find("link").first().attr("href") || e.find("id").first().text();
    items.push({
      title: collapseWhitespace(e.find("title").first().text()),
      link: abs(link),
      published: e.find("published").first().text() || e.find("updated").first().text() || null,
      contentHtml: e.find("content").first().text() || e.find("summary").first().text() || null,
    });
  });
  $("item").each((_, el) => {
    const e = $(el);
    items.push({
      title: collapseWhitespace(e.find("title").first().text()),
      link: abs(e.find("link").first().text() || e.find("guid").first().text()),
      published: e.find("pubDate").first().text() || e.find("dc\\:date").first().text() || null,
      contentHtml: e.find("content\\:encoded").first().text() || e.find("description").first().text() || null,
    });
  });
  return items.filter((i) => i.title && i.link);
}

export function looksLikeFeed(body: string, contentType: string): boolean {
  return /xml|rss|atom/.test(contentType) || /^\s*<\?xml|<rss[\s>]|<feed[\s>]/i.test(body.slice(0, 500));
}

/** URLs candidatas de feed de avisos de uma revista OJS 3. */
export function ojsFeedUrls(journalBase: string): string[] {
  const base = journalBase.replace(/\/+$/, "");
  return [
    `${base}/gateway/plugin/AnnouncementFeedGatewayPlugin/atom`,
    `${base}/gateway/plugin/AnnouncementFeedGatewayPlugin/rss2`,
  ];
}

export function ojsAnnouncementsUrl(journalBase: string): string {
  return `${journalBase.replace(/\/+$/, "")}/announcement`;
}

/** Extrai os avisos listados na página /announcement de uma revista OJS. */
export function parseOjsAnnouncementList(html: string, baseUrl: string): FeedItem[] {
  const $ = cheerio.load(html);
  const items: FeedItem[] = [];
  const seen = new Set<string>();
  $('a[href*="/announcement/view/"]').each((_, el) => {
    const a = $(el);
    let href: string;
    try {
      href = new URL(a.attr("href")!, baseUrl).toString();
    } catch {
      return;
    }
    if (seen.has(href)) return;
    const container = a.closest("li, article, .obj_announcement_summary, div");
    const title = collapseWhitespace(container.find("h2, h3, h4").first().text()) || collapseWhitespace(a.text());
    if (!title || /^(leia mais|read more|mais|more|ver mais)$/i.test(title)) {
      const alt = collapseWhitespace(container.text()).slice(0, 200);
      if (!alt) return;
    }
    seen.add(href);
    items.push({
      title: title || collapseWhitespace(container.text()).slice(0, 160),
      link: href,
      published: collapseWhitespace(container.find(".date, time").first().text()) || null,
      contentHtml: container.html() ?? null,
    });
  });
  return items;
}

/** Links de uma página de listagem (ex.: "Call for papers" de uma editora) que parecem chamadas. */
export function candidateLinks(
  links: { text: string; href: string }[],
  pageUrl: string,
  pattern: RegExp,
  max = 15,
): { text: string; href: string }[] {
  const out: { text: string; href: string }[] = [];
  const seen = new Set<string>();
  const pageHost = new URL(pageUrl).hostname.replace(/^www\./, "");
  for (const l of links) {
    if (out.length >= max) break;
    if (!pattern.test(l.text) && !pattern.test(decodeURIComponent(l.href))) continue;
    let host: string;
    try {
      host = new URL(l.href).hostname.replace(/^www\./, "");
    } catch {
      continue;
    }
    // Segue apenas links do mesmo site (ou subdomínios), para manter a origem oficial.
    if (!(host === pageHost || host.endsWith("." + pageHost) || pageHost.endsWith("." + host))) continue;
    const key = l.href.split("#")[0];
    if (seen.has(key) || key === pageUrl.split("#")[0]) continue;
    if (/\.(pdf|docx?|xlsx?|zip|jpg|png)(\?|$)/i.test(key)) continue;
    seen.add(key);
    out.push(l);
  }
  return out;
}
