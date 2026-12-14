import { NextResponse } from "next/server";
import { loadSessionsFresh } from "@/lib/appbarber-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const BASE_URL = "https://sistema.appbarber.com.br";

export async function GET() {
  const sessions = await loadSessionsFresh();
  const resultado = [];
  for (const s of sessions) {
    let cookie = `PHPSESSID=${s.phpSessionId}`;
    if (s.appblzId) cookie += `; APPBLZ_ID=${s.appblzId}`;
    const res = await fetch(`${BASE_URL}/pages/relatorios/buscaRelDashboard.php`, {
      method: "POST",
      headers: {
        accept: "application/json, */*",
        "content-type": "application/x-www-form-urlencoded; charset=UTF-8",
        origin: BASE_URL,
        referer: `${BASE_URL}/index.php`,
        "x-requested-with": "XMLHttpRequest",
        cookie,
      },
      body: "",
      signal: AbortSignal.timeout(10000),
    });
    const setCookieHeader = res.headers.get("set-cookie");
    const allHeaders: Record<string, string> = {};
    res.headers.forEach((v, k) => (allHeaders[k] = v));
    const body = await res.text();
    resultado.push({
      storeId: s.id,
      cookieEnviadoAppblz: s.appblzId ? `${s.appblzId.slice(0, 8)}...` : null,
      status: res.status,
      setCookieHeader,
      allHeaders,
      bodyInicio: body.slice(0, 600),
      bodyTamanho: body.length,
    });

    // Segundo teste: GET na home com os mesmos cookies, pra ver se a navegação
    // devolve algum APPBLZ_ID novo (teoria: a home rotaciona, o AJAX não).
    const homeRes = await fetch(`${BASE_URL}/pages/dashboard/dashboard.php`, {
      method: "GET",
      headers: {
        accept: "text/html",
        cookie,
      },
      redirect: "manual",
      signal: AbortSignal.timeout(10000),
    });
    const homeHeaders: Record<string, string> = {};
    homeRes.headers.forEach((v, k) => (homeHeaders[k] = v));
    resultado.push({
      storeId: s.id + " (home)",
      status: homeRes.status,
      location: homeRes.headers.get("location"),
      setCookieHeader: homeRes.headers.get("set-cookie"),
      allHeaders: homeHeaders,
    });
  }
  return NextResponse.json({ resultado });
}
