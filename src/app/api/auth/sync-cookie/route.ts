import { NextRequest, NextResponse } from "next/server";
import {
  loadSessionsFresh,
  saveSessions,
  probeSession,
  registrarSync,
  MOTIVOS_SYNC,
  type MotivoSync,
  type StoreSessions,
} from "@/lib/appbarber-auth";

/**
 * POST /api/auth/sync-cookie
 *
 * Recebe os cookies PHPSESSID + APPBLZ_ID da extensão do Chrome do cliente e
 * grava no KV. Como vieram do navegador real (IP residencial, reCAPTCHA já
 * aprovado no login manual), aqui a gente só valida com uma sonda e salva.
 *
 * Nunca troca um cookie bom por um pior: se a loja está "active" e o cookie
 * novo não traz dados, o atual é mantido (perfil do Chrome no meio do login,
 * ou com outra loja selecionada no AppBarber).
 *
 * Auth: header `x-sync-token` tem que bater com process.env.EXTENSION_SYNC_TOKEN.
 * Body: { storeId, phpSessionId, appblzId?, motivo?: manual|autoRefresh|cookieChange|periodic }
 */
export async function POST(request: NextRequest) {
  const expected = process.env.EXTENSION_SYNC_TOKEN;
  if (!expected) {
    return NextResponse.json(
      { error: "Servidor sem EXTENSION_SYNC_TOKEN configurado" },
      { status: 500 }
    );
  }
  const got = request.headers.get("x-sync-token");
  if (got !== expected) {
    return NextResponse.json({ error: "Token inválido" }, { status: 401 });
  }

  let body: { storeId?: string; phpSessionId?: string; appblzId?: string; source?: string; motivo?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
  }
  const { storeId, phpSessionId, appblzId } = body;
  if (!storeId || !phpSessionId) {
    return NextResponse.json(
      { error: "storeId e phpSessionId são obrigatórios" },
      { status: 400 }
    );
  }
  const motivoBruto = body.motivo || body.source || "outro";
  const motivo: MotivoSync = MOTIVOS_SYNC.includes(motivoBruto as MotivoSync) ? (motivoBruto as MotivoSync) : "outro";

  const sessions = await loadSessionsFresh();
  const alvo = sessions.find((s) => s.id === storeId);
  if (!alvo) {
    return NextResponse.json(
      {
        error: `Loja "${storeId}" não cadastrada. Lojas conhecidas: ${sessions
          .map((s) => s.id)
          .join(", ") || "(nenhuma)"}`,
      },
      { status: 404 }
    );
  }

  // Mesmo cookie que já está no KV (incluindo APPBLZ_ID): não gasta sonda nem regrava.
  if (alvo.phpSessionId === phpSessionId && (appblzId ?? "") === (alvo.appblzId ?? "")) {
    await registrarSync({ storeId, motivo, resultado: "igual", status: alvo.lastStatus });
    return NextResponse.json({
      ok: true,
      storeId,
      storeName: alvo.name,
      unchanged: true,
      status: alvo.lastStatus,
    });
  }

  // Valida o cookie novo antes de gravar — evita trocar um cookie bom por lixo.
  const probe = await probeSession(phpSessionId, appblzId);
  if (probe.status === "dead") {
    await registrarSync({ storeId, motivo, resultado: "rejeitado", status: probe.status, reason: probe.reason });
    return NextResponse.json(
      { error: `Cookie rejeitado pelo AppBarber: ${probe.reason || "sem detalhe"}` },
      { status: 502 }
    );
  }

  // Cookie novo pior que o atual? Confere se o atual ainda está bom antes de recusar
  // (o lastStatus pode estar velho se o keepalive ficou um tempo sem rodar).
  if (probe.status !== "active" && alvo.lastStatus === "active") {
    const atual = await probeSession(alvo.phpSessionId, alvo.appblzId);
    if (atual.status === "active") {
      await registrarSync({ storeId, motivo, resultado: "recusado", status: probe.status, reason: probe.reason });
      return NextResponse.json(
        {
          ok: false,
          storeId,
          storeName: alvo.name,
          kept: true,
          error: `Cookie novo não traz os dados da loja (${probe.reason || "sem detalhe"}); o atual, que funciona, foi mantido.`,
        },
        { status: 409 }
      );
    }
  }

  const now = Date.now();
  const atualizado: StoreSessions = {
    ...alvo,
    phpSessionId,
    appblzId: appblzId || alvo.appblzId || "",
    lastVerified: now,
    lastStatus: probe.status,
    lastReason: probe.reason,
    statusSince: alvo.lastStatus === probe.status ? alvo.statusSince || now : now,
  };

  // Relê o KV antes de gravar pra não estourar outra reconexão concorrente.
  const latest = await loadSessionsFresh();
  const idx = latest.findIndex((s) => s.id === storeId);
  const merged =
    idx === -1 ? [...latest, atualizado] : latest.map((s, i) => (i === idx ? atualizado : s));
  await saveSessions(merged);
  await registrarSync({ storeId, motivo, resultado: "gravado", status: probe.status, reason: probe.reason });

  return NextResponse.json({
    ok: true,
    storeId,
    storeName: alvo.name,
    status: probe.status,
    warning: probe.status === "alive" ? probe.reason : undefined,
  });
}
