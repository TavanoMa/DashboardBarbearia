import { NextResponse } from "next/server";
import { getKeepAliveLog, getActiveSessions, getSyncLog, mascarar } from "@/lib/appbarber-auth";

/**
 * GET /api/diagnostics
 *
 * Returns keepalive log history showing when sessions changed status.
 * Also shows current session state (masked) for debugging.
 */
export async function GET() {
  try {
    const log = await getKeepAliveLog();
    const sessions = await getActiveSessions();
    const syncs = await getSyncLog();

    // Find status transitions
    const transitions = log
      .flatMap((entry) =>
        entry.stores
          .filter((s) => s.changed)
          .map((s) => ({
            timestamp: entry.timestamp,
            store: s.name,
            from: s.prevStatus,
            to: s.status,
          }))
      );

    // Session debug info (masked for security)
    const sessionDebug = sessions.map((s) => ({
      id: s.id,
      name: s.name,
      phpSessionId: mascarar(s.phpSessionId),
      appblzId: mascarar(s.appblzId),
      status: s.lastStatus ?? null,
      reason: s.lastReason ?? null,
      statusSince: s.statusSince ? new Date(s.statusSince).toISOString() : null,
      ultimaRenovacaoAuto:
        [...syncs].reverse().find((e) => e.storeId === s.id && e.motivo === "autoRefresh")?.timestamp ?? null,
      lastVerified: s.lastVerified
        ? new Date(s.lastVerified).toISOString()
        : "(never)",
      sessionsSame: false, // filled below
    }));

    // Check if sessions are duplicated
    if (sessionDebug.length >= 2) {
      const ids = sessions.map((s) => s.phpSessionId);
      const allSame = ids.every((id) => id === ids[0]);
      sessionDebug.forEach((s) => (s.sessionsSame = allSame));
    }

    return NextResponse.json({
      totalEntries: log.length,
      sessions: sessionDebug,
      transitions,
      recentHistory: log.slice(-20),
      // Sincronizações vindas da extensão (manual, autoRefresh de 45 min, troca de cookie).
      syncs: syncs.slice(-50),
    });
  } catch (err) {
    console.error("Diagnostics error:", err);
    return NextResponse.json(
      { error: "Erro ao buscar diagnósticos" },
      { status: 500 }
    );
  }
}
