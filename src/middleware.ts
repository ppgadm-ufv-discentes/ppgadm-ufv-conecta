import { NextResponse, type NextRequest } from "next/server";

/**
 * - /admin: sem cookie de sessão, redireciona para /entrar (a validação real da sessão é feita no servidor).
 * - Repassa o caminho atual no cabeçalho x-pathname (usado pelo layout do painel para destacar o menu).
 */
export function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (pathname.startsWith("/admin") && !req.cookies.get("ppgadm_sessao")) {
    const url = req.nextUrl.clone();
    url.pathname = "/entrar";
    url.search = `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }
  const headers = new Headers(req.headers);
  headers.set("x-pathname", pathname);
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: ["/admin/:path*"] };
