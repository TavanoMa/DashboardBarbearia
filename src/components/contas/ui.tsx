"use client";

export const inputCls =
  "w-full min-w-0 rounded-lg border border-card-border bg-background px-3 py-2 text-sm outline-none focus:border-accent focus:ring-1 focus:ring-accent";

export const thCls = "px-3 py-3 text-[11px] font-semibold uppercase tracking-wide text-muted whitespace-nowrap";
export const tdCls = "px-3 py-2.5 whitespace-nowrap";

/** Aceita "1.234,56", "1234,56" e "1234.56". Devolve 0 se não for número. */
export function lerNumero(v: string): number {
  const s = (v || "").trim();
  if (!s) return 0;
  const normal = s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s;
  const n = parseFloat(normal);
  return Number.isFinite(n) ? n : 0;
}

export const numeroBr = (n: number, casas = 2) =>
  n.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });

export const novoId = (prefixo: string) => `${prefixo}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

export function Campo({ id, label, ajuda, children }: { id: string; label: string; ajuda?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 min-w-0">
      <label htmlFor={id} className="text-xs font-medium text-muted">
        {label}
      </label>
      {children}
      {ajuda && <span className="text-[11px] text-muted/80 leading-snug">{ajuda}</span>}
    </div>
  );
}

export function CardResumo({ label, valor, sub, tom }: { label: string; valor: string; sub?: string; tom?: "pos" | "neg" | "warn" }) {
  const cor = tom === "pos" ? "text-success" : tom === "neg" ? "text-danger" : tom === "warn" ? "text-warning" : "";
  return (
    <div className="bg-card-bg border border-card-border rounded-xl p-4 min-w-0 text-center">
      <p className="text-xs text-muted">{label}</p>
      <p className={`font-mono text-lg sm:text-xl tabular-nums mt-1 ${cor}`}>{valor}</p>
      {sub && <p className="text-xs text-muted/80 mt-1">{sub}</p>}
    </div>
  );
}

export function Mensagem({ msg }: { msg: { ok: boolean; texto: string } | null }) {
  if (!msg) return null;
  return (
    <p role="status" className={`text-xs mt-2 ${msg.ok ? "text-success" : "text-danger"}`}>
      {msg.texto}
    </p>
  );
}

export const botaoPrimario =
  "w-full py-2.5 rounded-lg bg-accent text-sidebar-bg font-bold text-sm hover:bg-accent-dark transition-colors disabled:opacity-60";
