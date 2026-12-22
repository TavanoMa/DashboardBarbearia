"use client";

// Peças visuais compartilhadas por /painel e /estrutura.

export type Tom = "pos" | "neg" | "warn";

const corTom = (tom?: Tom) => (tom === "pos" ? "text-success" : tom === "neg" ? "text-danger" : tom === "warn" ? "text-warning" : "");

export const pct = (n: number | null, casas = 1) =>
  n === null || !Number.isFinite(n) ? "—" : `${(n * 100).toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas })}%`;

/** Variação com sinal: "+12,3%" / "−4,0%". */
export const pctSinal = (n: number | null) => (n === null || !Number.isFinite(n) ? "—" : `${n > 0 ? "+" : n < 0 ? "−" : ""}${pct(Math.abs(n))}`);

export const tomDe = (n: number | null): Tom | undefined => (n === null || n === 0 ? undefined : n > 0 ? "pos" : "neg");

export const dataBr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

export function Card({ label, valor, sub, tom }: { label: string; valor: string; sub?: string; tom?: Tom }) {
  return (
    <div className="bg-card-bg border border-card-border rounded-xl p-4 min-w-0">
      <p className="text-xs text-muted">{label}</p>
      <p className={`font-mono text-lg sm:text-xl tabular-nums mt-1 truncate ${corTom(tom)}`}>{valor}</p>
      {sub && <p className="text-xs text-muted/80 mt-1">{sub}</p>}
    </div>
  );
}

export function Secao({ titulo, nota, children, acao }: { titulo: string; nota?: string; children: React.ReactNode; acao?: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div>
          <h2 className="font-semibold">{titulo}</h2>
          {nota && <p className="text-xs text-muted mt-0.5">{nota}</p>}
        </div>
        {acao}
      </div>
      {children}
    </section>
  );
}

/** Lista com barras horizontais proporcionais (dia da semana, forma de pagamento…). */
export function Barras({
  titulo,
  itens,
  formatar,
  vazio,
  cor = "bg-accent",
}: {
  titulo: string;
  itens: { nome: string; total: number }[];
  formatar: (n: number) => string;
  vazio: string;
  cor?: string;
}) {
  const total = itens.reduce((s, i) => s + i.total, 0);
  const maior = Math.max(0, ...itens.map((i) => i.total));
  return (
    <div className="bg-card-bg border border-card-border rounded-xl p-4 min-w-0">
      <h3 className="text-sm font-semibold mb-3">{titulo}</h3>
      {total <= 0 ? (
        <p className="text-sm text-muted">{vazio}</p>
      ) : (
        <ul className="space-y-2.5">
          {itens.map((i) => (
            <li key={i.nome} className="text-sm">
              <div className="flex justify-between gap-3">
                <span className="truncate">{i.nome}</span>
                <span className="font-mono tabular-nums shrink-0">
                  {formatar(i.total)} <span className="text-muted text-xs">{pct(total ? i.total / total : null, 0)}</span>
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-foreground/5 mt-1 overflow-hidden">
                <div className={`h-full rounded-full ${cor}`} style={{ width: `${maior ? (i.total / maior) * 100 : 0}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function Abas<T extends string>({ abas, valor, onChange }: { abas: { id: T; nome: string }[]; valor: T; onChange: (v: T) => void }) {
  return (
    <div role="tablist" className="flex gap-1 border-b border-card-border flex-wrap">
      {abas.map((a) => (
        <button
          key={a.id}
          role="tab"
          aria-selected={valor === a.id}
          onClick={() => onChange(a.id)}
          className={`px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors ${
            valor === a.id ? "border-accent text-accent" : "border-transparent text-muted hover:text-foreground"
          }`}
        >
          {a.nome}
        </button>
      ))}
    </div>
  );
}

export function Carregando() {
  return <div className="h-40 rounded-xl bg-card-bg border border-card-border animate-pulse" />;
}
