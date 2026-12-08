import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/api/", "/entrar", "/boletim/confirmar", "/boletim/cancelar", "/boletim/preferencias", "/busca"] }],
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
