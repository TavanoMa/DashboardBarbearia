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
    // Node fetch junta set-cookie em uma string separada por vírgula OU em várias entradas via raw().
    const setCookieHeader = res.headers.get("set-cookie");
    const allHeaders: Record<string, string> = {};
    res.headers.forEach((v, k) => (allHeaders[k] = v));
    resultado.push({
      storeId: s.id,
      cookieEnviadoAppblz: s.appblzId ? `${s.appblzId.slice(0, 8)}...` : null,
      setCookieHeader,
      allHeaders,
    });
  }
  return NextResponse.json({ resultado });
}
