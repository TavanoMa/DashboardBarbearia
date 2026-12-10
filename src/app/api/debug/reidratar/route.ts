import { NextRequest, NextResponse } from "next/server";
import { loadSessionsFresh, probeSession } from "@/lib/appbarber-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const BASE_URL = "https://sistema.appbarber.com.br";

// URLs candidatas que podem reidratar as variáveis de sessão PHP server-side.
// Hipótese: PHPSESSID continua autenticado (status "alive"), mas $_SESSION foi
// limpa pelo garbage collector do PHP; abrir a home repopula $_SESSION a partir
// do banco. Se qualquer uma dessas URLs destravar o probe, hipótese confirmada.
const CANDIDATAS = [
  { path: "/", metodo: "GET" as const },
  { path: "/index.php", metodo: "GET" as const },
  { path: "/dashboard.php", metodo: "GET" as const },
  { path: "/pages/dashboard/dashboard.php", metodo: "GET" as const },
  { path: "/home.php", metodo: "GET" as const },
  { path: "/pages/home/home.php", metodo: "GET" as const },
];

async function warmUp(phpSessionId: string, path: string, metodo: "GET" | "POST") {
  try {
    const res = await fetch(`${BASE_URL}${path}`, {
      method: metodo,
      headers: {
        accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "accept-language": "pt-BR,pt;q=0.9",
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        cookie: `PHPSESSID=${phpSessionId}`,
      },
      redirect: "manual",
      signal: AbortSignal.timeout(10000),
    });
    const location = res.headers.get("location") ?? null;
    const length = res.headers.get("content-length");
    return {
      ok: true,
      status: res.status,
      location,
      length: length ? Number(length) : null,
    };
  } catch (err) {
    return {
      ok: false,
      erro: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function GET(req: NextRequest) {
  const storeFiltro = req.nextUrl.searchParams.get("store");
  const sessions = await loadSessionsFresh();
  const alvos = storeFiltro ? sessions.filter((s) => s.id === storeFiltro) : sessions;

  if (alvos.length === 0) {
    return NextResponse.json({ erro: "nenhuma sessão encontrada", disponiveis: sessions.map((s) => s.id) }, { status: 404 });
  }

  const resultado = [];
  for (const sessao of alvos) {
    const antes = await probeSession(sessao.phpSessionId);

    const tentativas = [];
    let destravouEm: string | null = null;

    for (const cand of CANDIDATAS) {
      const warm = await warmUp(sessao.phpSessionId, cand.path, cand.metodo);
      const depois = await probeSession(sessao.phpSessionId);
      tentativas.push({
        url: `${cand.metodo} ${cand.path}`,
        warmUp: warm,
        probeDepois: depois,
      });
      if (depois.status === "active") {
        destravouEm = cand.path;
        break;
      }
    }

    resultado.push({
      storeId: sessao.id,
      storeName: sessao.name,
      phpSessionId: `${sessao.phpSessionId.slice(0, 8)}...`,
      probeAntes: antes,
      destravouEm,
      tentativas,
    });
  }

  return NextResponse.json({
    hipotese: "warm-up na home do AppBarber reidrata $_SESSION e destrava o probe",
    resultado,
  });
}
