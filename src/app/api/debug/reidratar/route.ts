import { NextRequest, NextResponse } from "next/server";
import { loadSessionsFresh } from "@/lib/appbarber-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const BASE_URL = "https://sistema.appbarber.com.br";

// Novo plano: o código REAL (buscarFluxoCaixa, buscarResumoDashboard) manda
// PHPSESSID + APPBLZ_ID. O probe antigo mandava só PHPSESSID. Pode ser que o
// cookie APPBLZ_ID é que vincula a loja. Vou:
//   1. probe só com PHPSESSID (como antes)
//   2. probe com PHPSESSID + APPBLZ_ID
//   3. POST /php/auth.php com establishment_code (re-selecionar loja)
//   4. probe de novo

async function probar(phpSessionId: string, appblzId?: string, tag = "sem-appblz") {
  let cookie = `PHPSESSID=${phpSessionId}`;
  if (appblzId) cookie += `; APPBLZ_ID=${appblzId}`;

  try {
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
    const text = await res.text();
    let json: { data?: unknown[] } | null = null;
    try {
      json = JSON.parse(text);
    } catch {}
    const row = json && Array.isArray(json.data) ? (json.data[0] as Record<string, unknown> | undefined) : undefined;
    const temDados =
      row &&
      Object.entries(row).some(
        ([k, v]) =>
          k.startsWith("Total") && v !== undefined && v !== null && v !== "" && v !== "0" && v !== 0
      );
    return {
      tag,
      httpStatus: res.status,
      temRow: !!row,
      temDados: !!temDados,
      primeiroTotais: row
        ? Object.fromEntries(Object.entries(row).filter(([k]) => k.startsWith("Total")).slice(0, 5))
        : null,
    };
  } catch (err) {
    return { tag, erro: err instanceof Error ? err.message : String(err) };
  }
}

async function reauthEstablishment(phpSessionId: string, appblzId: string | undefined, establishmentCode: string) {
  let cookie = `PHPSESSID=${phpSessionId}`;
  if (appblzId) cookie += `; APPBLZ_ID=${appblzId}`;

  const body = new URLSearchParams();
  body.append("establishment_code", establishmentCode);

  try {
    const res = await fetch(`${BASE_URL}/php/auth.php`, {
      method: "POST",
      headers: {
        accept: "application/json, */*",
        "content-type": "application/x-www-form-urlencoded; charset=UTF-8",
        origin: BASE_URL,
        referer: `${BASE_URL}/index.php`,
        "x-requested-with": "XMLHttpRequest",
        cookie,
      },
      body: body.toString(),
      signal: AbortSignal.timeout(10000),
      redirect: "manual",
    });
    const text = await res.text();
    const setCookie = res.headers.get("set-cookie");
    let json: unknown = null;
    try {
      json = JSON.parse(text);
    } catch {}
    return {
      httpStatus: res.status,
      setCookie,
      corpo: json ?? text.slice(0, 400),
    };
  } catch (err) {
    return { erro: err instanceof Error ? err.message : String(err) };
  }
}

export async function GET(req: NextRequest) {
  const storeFiltro = req.nextUrl.searchParams.get("store");
  const sessions = await loadSessionsFresh();
  const alvos = storeFiltro ? sessions.filter((s) => s.id === storeFiltro) : sessions;

  if (alvos.length === 0) {
    return NextResponse.json(
      { erro: "nenhuma sessão encontrada", disponiveis: sessions.map((s) => s.id) },
      { status: 404 }
    );
  }

  const resultado = [];
  for (const sessao of alvos) {
    const cookies = {
      phpSessionId: `${sessao.phpSessionId.slice(0, 8)}...`,
      appblzId: sessao.appblzId ? `${sessao.appblzId.slice(0, 8)}...` : null,
      establishmentCode: sessao.establishmentCode ?? null,
    };

    const probeSemAppblz = await probar(sessao.phpSessionId, undefined, "só PHPSESSID");
    const probeComAppblz = await probar(sessao.phpSessionId, sessao.appblzId, "PHPSESSID + APPBLZ_ID");

    let reauth: unknown = { pulado: "sem establishmentCode" };
    let probeDepoisReauth: unknown = null;
    if (sessao.establishmentCode) {
      reauth = await reauthEstablishment(sessao.phpSessionId, sessao.appblzId, sessao.establishmentCode);
      probeDepoisReauth = await probar(sessao.phpSessionId, sessao.appblzId, "depois do reauth");
    }

    resultado.push({
      storeId: sessao.id,
      storeName: sessao.name,
      cookies,
      probeSemAppblz,
      probeComAppblz,
      reauth,
      probeDepoisReauth,
    });
  }

  return NextResponse.json({
    hipoteses: [
      "o probe antigo não manda APPBLZ_ID; talvez seja ele que vincula a loja",
      "POST /php/auth.php com establishment_code re-seleciona a loja sem precisar re-logar",
    ],
    resultado,
  });
}
