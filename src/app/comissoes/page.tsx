"use client";

import React, { useMemo, useState, useSyncExternalStore } from "react";
import { Percent, Wallet, TrendingUp, Calendar, Scissors, Check, Circle, ChevronDown, ChevronRight, Info } from "lucide-react";
import Header from "@/components/Header";
import ModoBarbeiroToggle from "@/components/ModoBarbeiroToggle";
import { useFinanceiroLocal } from "@/hooks/useFinanceiroLocal";
import { useStore } from "@/hooks/useStore";
import { comissaoPorProfissional } from "@/lib/saidas-appbarber";
import { ddmm } from "@/lib/financeiro";
import type { AtendimentoRealizado } from "@/lib/types";

// ---------------------------------------------------------------------------
// Datas (só no navegador: o servidor roda em UTC e o cliente em BRT, e a data
// calculada no render do servidor causava erro de hidratação à noite)
// ---------------------------------------------------------------------------

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const semAssinatura = () => () => {};
const useHojeIso = () => useSyncExternalStore(semAssinatura, () => iso(new Date()), () => "");

function segundaDe(hoje: string): string {
  const d = new Date(`${hoje}T12:00:00`);
  const dow = d.getDay();
  d.setDate(d.getDate() - (dow === 0 ? 6 : dow - 1));
  return iso(d);
}

function mesPassado(hoje: string): { ini: string; fim: string } {
  const d = new Date(`${hoje}T12:00:00`);
  return {
    ini: iso(new Date(d.getFullYear(), d.getMonth() - 1, 1)),
    fim: iso(new Date(d.getFullYear(), d.getMonth(), 0)),
  };
}

function rotuloPeriodo(ini: string, fim: string): string {
  if (!ini || !fim) return "";
  const [yi, mi, di] = ini.split("-");
  const [yf, mf, df] = fim.split("-");
  if (ini === fim) return `${di}/${mi}/${yi}`;
  if (yi === yf && mi === mf) return `${di} a ${df}/${mi}/${yi}`;
  return `${di}/${mi}/${yi} — ${df}/${mf}/${yf}`;
}

type Preset = "semana" | "mes" | "mesPassado" | "personalizado";

// Textos: [modo normal, Modo Barbearia]
const TX = {
  hero_semana: ["Comissão a pagar na segunda", "Pagar pros barbeiros na segunda"],
  hero_periodo: ["Comissão do período", "Comissão dos barbeiros no período"],
  faturamento: ["Faturamento dos atendimentos", "Entrou com os atendimentos"],
  nota: [
    "Mesmo cálculo usado no DRE: valor de cada atendimento realizado × % do profissional. O % e as marcas de pago ficam salvos no servidor e aparecem em qualquer aparelho.",
    "É a mesma conta que aparece no DRE: valor de cada atendimento × % do barbeiro. Fica salvo e aparece no celular e no computador.",
  ],
  padrao: ["% padrão (quem não tem % próprio)", "% de quem não tem % próprio"],
  vazio: ["Sem atendimentos realizados no período.", "Nenhum atendimento feito nesse período."],
  carregando: ["Carregando atendimentos do AppBarber...", "Buscando os atendimentos..."],
} as const satisfies Record<string, readonly [string, string]>;

// ---------------------------------------------------------------------------
// Página
// ---------------------------------------------------------------------------

export default function ComissoesPage() {
  const { appbarber, config, salvarConfig, cifra, modoBarbeiro, carregandoEntradas, erroEntradas, erroDados } =
    useFinanceiroLocal();
  const { currentStore } = useStore();
  const hoje = useHojeIso();
  const tx = (k: keyof typeof TX) => TX[k][modoBarbeiro ? 1 : 0];

  const [preset, setPreset] = useState<Preset>("semana");
  const [iniCustom, setIniCustom] = useState("");
  const [fimCustom, setFimCustom] = useState("");
  const [aberto, setAberto] = useState<string | null>(null);

  const { ini, fim } = useMemo(() => {
    if (!hoje) return { ini: "", fim: "" };
    if (preset === "semana") return { ini: segundaDe(hoje), fim: hoje };
    if (preset === "mes") return { ini: `${hoje.slice(0, 8)}01`, fim: hoje };
    if (preset === "mesPassado") return mesPassado(hoje);
    return { ini: iniCustom || segundaDe(hoje), fim: fimCustom || hoje };
  }, [hoje, preset, iniCustom, fimCustom]);

  const atendimentos = useMemo<AtendimentoRealizado[]>(
    () => (appbarber?.atendimentos ?? []).filter((a) => a.data >= ini && a.data <= fim),
    [appbarber, ini, fim]
  );

  const barbeiros = useMemo(() => {
    const porProf = new Map<string, AtendimentoRealizado[]>();
    for (const a of atendimentos) {
      if (!a.profissional) continue;
      porProf.set(a.profissional, [...(porProf.get(a.profissional) ?? []), a]);
    }
    return comissaoPorProfissional(atendimentos, config).map((c) => ({
      ...c,
      lista: (porProf.get(c.profissional) ?? []).sort((a, b) => b.data.localeCompare(a.data)),
      pagoEm: config.comissaoPaga[`${ini}::${c.profissional}`] ?? null,
      pctProprio: config.comissaoPct[c.profissional] !== undefined,
    }));
  }, [atendimentos, config, ini]);

  const totalFaturado = barbeiros.reduce((s, b) => s + b.faturado, 0);
  const totalAtendimentos = barbeiros.reduce((s, b) => s + b.atendimentos, 0);
  const totalAPagar = barbeiros.reduce((s, b) => s + b.comissao, 0);
  const totalPago = barbeiros.filter((b) => b.pagoEm).reduce((s, b) => s + b.comissao, 0);

  const mudarPct = (prof: string, valor: number | null) => {
    const prox = { ...config.comissaoPct };
    if (valor === null) delete prox[prof];
    else prox[prof] = valor;
    void salvarConfig({ comissaoPct: prox });
  };

  const alternarPago = (prof: string) => {
    const k = `${ini}::${prof}`;
    const prox = { ...config.comissaoPaga };
    if (prox[k]) delete prox[k];
    else prox[k] = hoje;
    void salvarConfig({ comissaoPaga: prox });
  };

  const destaque = preset === "semana";
  const sessaoOk = !erroEntradas;
  const minimo = appbarber ? (appbarber.atendimentos.reduce((m, a) => (a.data < m ? a.data : m), hoje) || undefined) : undefined;

  const actions = (
    <>
      <div className="flex items-center gap-1 bg-background rounded-lg p-1 border border-card-border">
        {(
          [
            ["semana", "Esta semana"],
            ["mes", "Este mês"],
            ["mesPassado", "Mês passado"],
            ["personalizado", "Personalizado"],
          ] as [Preset, string][]
        ).map(([p, label]) => (
          <button
            key={p}
            type="button"
            onClick={() => setPreset(p)}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
              preset === p ? "bg-accent text-sidebar-bg" : "text-muted hover:text-foreground"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      <ModoBarbeiroToggle />
    </>
  );

  return (
    <>
      <Header
        title="Comissões"
        subtitle={rotuloPeriodo(ini, fim) || " "}
        sessionActive={sessaoOk}
        loading={carregandoEntradas}
        hideDateRange
        actions={actions}
      />
      <main className="flex-1 p-4 sm:p-6 space-y-5 overflow-auto">
        {erroEntradas && !carregandoEntradas && (
          <div className="bg-warning/10 border border-warning/30 rounded-xl p-4 text-sm">
            {erroEntradas}. Abra o AppBarber no Chrome com a extensão instalada ou veja{" "}
            <a href="/configuracoes" className="text-accent underline">
              Configurações
            </a>
            .
          </div>
        )}
        {erroDados && (
          <div className="bg-danger/10 border border-danger/30 rounded-xl p-3 text-sm text-danger">{erroDados}</div>
        )}

        {preset === "personalizado" && hoje && (
          <div className="flex items-center gap-2 bg-card-bg border border-card-border rounded-xl p-3 w-fit">
            <Calendar size={16} className="text-muted" />
            <input
              type="date"
              aria-label="Data inicial"
              value={ini}
              min={minimo}
              max={fim}
              onChange={(e) => setIniCustom(e.target.value)}
              className="bg-transparent text-sm outline-none"
            />
            <span className="text-muted text-xs">até</span>
            <input
              type="date"
              aria-label="Data final"
              value={fim}
              min={ini}
              max={hoje}
              onChange={(e) => setFimCustom(e.target.value)}
              className="bg-transparent text-sm outline-none"
            />
          </div>
        )}

        {/* Total a pagar */}
        <div
          className={`rounded-xl p-6 flex flex-col sm:flex-row items-start sm:items-center gap-4 ${
            destaque ? "bg-accent/10 border-2 border-accent" : "bg-card-bg border border-card-border"
          }`}
        >
          <div className={`p-3 rounded-xl ${destaque ? "bg-accent/20" : "bg-accent/10"}`}>
            <Wallet size={28} className="text-accent" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-muted text-sm">{destaque ? tx("hero_semana") : tx("hero_periodo")}</p>
            <p className="text-4xl sm:text-5xl font-bold mt-1 tracking-tight tabular-nums">{cifra(totalAPagar)}</p>
            <p className="text-muted text-sm mt-2">
              {tx("faturamento")}: <span className="text-foreground font-semibold">{cifra(totalFaturado)}</span>
              <span className="mx-2">·</span>
              {totalAtendimentos} atendimento{totalAtendimentos !== 1 ? "s" : ""}
              {totalPago > 0 && (
                <>
                  <span className="mx-2">·</span>
                  Já pago: <span className="text-success font-semibold">{cifra(totalPago)}</span>
                  <span className="mx-2">·</span>
                  Falta: <span className="text-warning font-semibold">{cifra(totalAPagar - totalPago)}</span>
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
          <p className="text-xs text-muted flex items-start gap-1.5 max-w-2xl">
            <Info size={12} className="mt-0.5 shrink-0" />
            {tx("nota")}
          </p>
          <label className="flex items-center gap-2 text-xs text-muted shrink-0">
            {tx("padrao")}
            <CampoPct
              key={`padrao-${currentStore}-${config.comissaoPadrao}`}
              valor={config.comissaoPadrao}
              aoSalvar={(v) => v !== null && void salvarConfig({ comissaoPadrao: v })}
            />
          </label>
        </div>

        <div className="bg-card-bg border border-card-border rounded-xl overflow-x-auto">
          {barbeiros.length === 0 ? (
            <p className="p-10 text-center text-sm text-muted">
              {carregandoEntradas || !hoje ? tx("carregando") : tx("vazio")}
            </p>
          ) : (
            <table className="w-full text-sm tabular-nums">
              <thead>
                <tr className="border-b border-card-border text-left">
                  <Th>Barbeiro</Th>
                  <Th num>Atendimentos</Th>
                  <Th num>Faturamento</Th>
                  <Th num>%</Th>
                  <Th num>A pagar</Th>
                  <Th num>Pago?</Th>
                </tr>
              </thead>
              <tbody>
                {barbeiros.map((b) => {
                  const expandido = aberto === b.profissional;
                  return (
                    <React.Fragment key={b.profissional}>
                      <tr
                        className={`border-b border-card-border/60 transition-colors ${
                          b.pagoEm ? "bg-success/5" : "hover:bg-foreground/[0.03]"
                        }`}
                      >
                        <td className="px-4 py-3 font-medium">
                          <button
                            type="button"
                            onClick={() => setAberto(expandido ? null : b.profissional)}
                            className="flex items-center gap-2 text-left hover:text-accent"
                            aria-expanded={expandido}
                          >
                            {expandido ? <ChevronDown size={14} className="text-muted" /> : <ChevronRight size={14} className="text-muted" />}
                            <Scissors size={14} className="text-muted" />
                            {b.profissional}
                          </button>
                        </td>
                        <td className="px-3 py-3 text-right text-muted">{b.atendimentos}</td>
                        <td className="px-3 py-3 text-right font-mono">{cifra(b.faturado)}</td>
                        <td className="px-3 py-3 text-right">
                          <CampoPct
                            key={`${currentStore}-${b.profissional}-${b.pct}`}
                            valor={b.pct}
                            proprio={b.pctProprio}
                            aoSalvar={(v) => mudarPct(b.profissional, v)}
                          />
                        </td>
                        <td className="px-3 py-3 text-right font-mono font-semibold text-accent">{cifra(b.comissao)}</td>
                        <td className="px-3 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => alternarPago(b.profissional)}
                            title={b.pagoEm ? `Marcado como pago em ${ddmm(b.pagoEm)}` : "Marcar como pago"}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                              b.pagoEm
                                ? "bg-success/15 text-success hover:bg-success/25"
                                : "bg-foreground/5 text-muted hover:bg-accent/15 hover:text-accent"
                            }`}
                          >
                            {b.pagoEm ? <Check size={12} /> : <Circle size={12} />}
                            {b.pagoEm ? `Pago ${ddmm(b.pagoEm)}` : "Marcar"}
                          </button>
                        </td>
                      </tr>
                      {expandido &&
                        b.lista.map((a, i) => (
                          <tr key={`${b.profissional}-${i}`} className="border-b border-card-border/30 bg-background/40 text-xs">
                            <td className="pl-12 pr-4 py-2 text-muted">
                              {ddmm(a.data)} · {a.cliente || "Sem cadastro"}
                            </td>
                            <td className="px-3 py-2 text-muted text-right" colSpan={1}>
                              {a.servico}
                            </td>
                            <td className="px-3 py-2 text-right font-mono">{cifra(a.valor)}</td>
                            <td className="px-3 py-2 text-right text-muted">{b.pct}%</td>
                            <td className="px-3 py-2 text-right font-mono text-accent/80">{cifra((a.valor * b.pct) / 100)}</td>
                            <td />
                          </tr>
                        ))}
                    </React.Fragment>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-card-border bg-background/50 font-semibold">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2 text-sm">
                      <TrendingUp size={14} className="text-accent" />
                      Total
                    </div>
                  </td>
                  <td className="px-3 py-3 text-right text-muted">{totalAtendimentos}</td>
                  <td className="px-3 py-3 text-right font-mono">{cifra(totalFaturado)}</td>
                  <td className="px-3 py-3 text-right text-muted text-xs">
                    {totalFaturado > 0 ? ((totalAPagar / totalFaturado) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) : "0"}%
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-accent text-base">{cifra(totalAPagar)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          )}
        </div>
      </main>
    </>
  );
}

// ---------------------------------------------------------------------------
// Componentes
// ---------------------------------------------------------------------------

function Th({ children, num }: { children: React.ReactNode; num?: boolean }) {
  return (
    <th
      className={`px-3 py-3 text-[11px] font-semibold uppercase tracking-wide text-muted first:px-4 ${
        num ? "text-right" : "text-left"
      }`}
    >
      {children}
    </th>
  );
}

/**
 * Campo de % que só grava ao sair do campo (ou Enter) — evita uma gravação
 * no servidor por tecla. Vazio = volta para o % padrão da loja.
 */
function CampoPct({
  valor,
  proprio = true,
  aoSalvar,
}: {
  valor: number;
  proprio?: boolean;
  aoSalvar: (v: number | null) => void;
}) {
  const [texto, setTexto] = useState(String(valor).replace(".", ","));

  const confirmar = () => {
    const limpo = texto.trim().replace(",", ".");
    if (limpo === "") {
      aoSalvar(null);
      return;
    }
    const n = parseFloat(limpo);
    if (!Number.isFinite(n) || n < 0) {
      setTexto(String(valor).replace(".", ","));
      return;
    }
    const v = Math.min(100, Math.round(n * 10) / 10);
    if (v !== valor || !proprio) aoSalvar(v);
  };

  return (
    <span
      className={`inline-flex items-center gap-1 bg-background border rounded-md px-2 py-0.5 ${
        proprio ? "border-card-border" : "border-dashed border-card-border"
      }`}
      title={proprio ? "% próprio deste barbeiro" : "Usando o % padrão da loja"}
    >
      <input
        inputMode="decimal"
        aria-label="Percentual de comissão"
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        onBlur={confirmar}
        onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        className="w-12 bg-transparent text-right outline-none text-sm font-mono"
      />
      <Percent size={11} className="text-muted" />
    </span>
  );
}
