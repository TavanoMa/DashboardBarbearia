import { NextResponse } from "next/server";
import { loadSessionsFresh } from "@/lib/appbarber-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const BASE_URL = "https://sistema.appbarber.com.br";

// Tenta um monte de URLs a ver se alguma devolve set-cookie com APPBLZ_ID novo.
// Se achar, usa essa URL no keepalive pra renovar o cookie sem precisar da extensão.
const ALVOS = [
  { url: "/index.php", method: "GET" },
  { url: "/login.php", method: "GET" },
  { url: "/sistema/", method: "GET" },
  { url: "/pages/cadastros/buscaProdutos.php", method: "GET" },
  { url: "/pages/relatorios/buscaRelGerencialFluxoCaixa.php", method: "POST", body: "dataIni=01/12/2026&dataFim=14/12/2026&tipoBusca=1&tipo=4" },
  { url: "/pages/relatorios/buscarelGerencialFinanceirov2.php", method: "POST", body: "dataIni=01/12/2026&dataFim=14/12/2026" },
  { url: "/menu.php", method: "GET" },
  { url: "/pages/home/home.php", method: "GET" },
];

export async function GET() {
  const sessions = await loadSessionsFresh();
  const resultado = [];
  for (const s of sessions) {
    let cookie = `PHPSESSID=${s.phpSessionId}`;
    if (s.appblzId) cookie += `; APPBLZ_ID=${s.appblzId}`;
    const porLoja = [];
    for (const alvo of ALVOS) {
      try {
        const res = await fetch(`${BASE_URL}${alvo.url}`, {
          method: alvo.method,
          headers: {
            accept: alvo.method === "GET" ? "text/html,*/*" : "application/json, */*",
            ...(alvo.body ? { "content-type": "application/x-www-form-urlencoded" } : {}),
            origin: BASE_URL,
            referer: `${BASE_URL}/index.php`,
            cookie,
          },
          ...(alvo.body ? { body: alvo.body } : {}),
          redirect: "manual",
          signal: AbortSignal.timeout(10000),
        });
        // @ts-ignore - raw set-cookie em arrays
        const rawSetCookies = (res.headers as unknown as { raw?: () => Record<string, string[]> }).raw?.()["set-cookie"] ?? null;
        porLoja.push({
          url: `${alvo.method} ${alvo.url}`,
          status: res.status,
          location: res.headers.get("location"),
          setCookie: res.headers.get("set-cookie"),
          rawSetCookies,
          contentLength: res.headers.get("content-length"),
        });
      } catch (err) {
        porLoja.push({ url: `${alvo.method} ${alvo.url}`, erro: err instanceof Error ? err.message : String(err) });
      }
    }
    resultado.push({ storeId: s.id, appblzId: s.appblzId ? `${s.appblzId.slice(0, 8)}...` : null, tentativas: porLoja });
  }
  return NextResponse.json({ resultado });
}
