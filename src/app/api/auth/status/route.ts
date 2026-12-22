import { NextResponse } from "next/server";
import { getActiveSessions, getCredentials } from "@/lib/appbarber-auth";

/**
 * GET /api/auth/status
 *
 * Status de conexão de cada loja, como ficou no último teste (keepalive ou
 * sincronização da extensão). NÃO testa o AppBarber na hora: a rota é pública
 * (a extensão lista as lojas por aqui) e uma sonda a cada acesso deixaria
 * qualquer pessoa com a URL disparar requisições com os cookies do cliente.
 *
 * status: "active" = sessão com dados da loja
 *         "alive"  = sessão responde, mas sem loja (ex.: falta APPBLZ_ID)
 *         "dead"   = sessão expirada / AppBarber sem resposta
 */
export async function GET() {
  try {
    const sessions = await getActiveSessions();
    const credentials = await getCredentials();

    if (sessions.length === 0) {
      return NextResponse.json({
        configured: false,
        hasCredentials: !!credentials,
        stores: [],
      });
    }

    return NextResponse.json({
      configured: true,
      hasCredentials: !!credentials,
      stores: sessions.map((store) => {
        const status = store.lastStatus ?? "alive";
        return {
          id: store.id,
          name: store.name,
          connected: status !== "dead",
          status,
          reason: status === "active" ? undefined : store.lastReason,
          lastVerified: store.lastVerified ? new Date(store.lastVerified).toISOString() : null,
          since: store.statusSince ? new Date(store.statusSince).toISOString() : null,
        };
      }),
    });
  } catch (err) {
    console.error("Auth status error:", err);
    return NextResponse.json({ error: "Erro ao verificar status" }, { status: 500 });
  }
}
