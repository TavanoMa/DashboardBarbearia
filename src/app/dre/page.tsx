"use client";

import React, { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  TrendingUp,
  TrendingDown,
  Wallet,
  Receipt,
  Percent,
  TriangleAlert,
  Loader2,
} from "lucide-react";
import Header from "@/components/Header";
import ModoBarbeiroToggle from "@/components/ModoBarbeiroToggle";
import MesSelect from "@/components/financeiro/MesSelect";
import ModoEntradasSelect from "@/components/financeiro/ModoEntradasSelect";
import { useFinanceiroLocal } from "@/hooks/useFinanceiroLocal";
import { mesRelativo, NOMES_MES } from "@/lib/financeiro";
import { calcDRE, calcDREAnual, pctReceita, type Dre, type LinhaDRE } from "@/lib/dre";

type Aba = "mes" | "ano";

// Textos desta página: [modo normal, Modo Barbearia]
const TX = {
  aba_mes: ["Mês", "Mês"],
  aba_ano: ["Comparativo do ano", "O ano mês a mês"],
  card_bruta: ["Receita Bruta", "Entrou no mês"],
  card_bruta_sub: ["Total vendido no período", "Tudo que foi vendido"],
  card_lucro: ["Lucro Bruto", "Sobrou dos custos"],
  card_ebitda: ["EBITDA", "Sobrou da operação"],
  card_liquido: ["Lucro Líquido", "Sobrou no fim"],
  margem_bruta: ["Margem bruta", "% que sobrou dos custos"],
  margem_op: ["Margem operacional", "% que sobrou da operação"],
  margem_liq: ["Margem líquida", "% que sobrou no fim"],
  h_linha: ["Linha", "Linha"],
  h_valor: ["Valor", "Valor"],
  h_pct: ["% da Receita Bruta", "% do que entrou"],
  h_soma: ["Soma do ano", "Total do ano"],
  indicadores: ["Indicadores", "Resultado"],
  abaixo: ["Abaixo da linha", "Saiu do caixa, mas não é gasto do mês"],
  abaixo_nota: [
    "Investimentos e retiradas do dono saem do caixa, mas não entram no lucro do período.",
    "Compras que duram e o que o dono tirou: sai dinheiro, mas não conta como gasto do mês.",
  ],
  capex: ["Investimentos (CAPEX)", "Compras pra durar"],
  retiradas: ["Retiradas do dono", "O dono tirou"],
  vazio: ["Sem lançamentos no período.", "Nada registrado nesse mês ainda."],
  carregando: ["Carregando vendas do AppBarber…", "Buscando as vendas no AppBarber…"],
  erro: ["Vendas do AppBarber indisponíveis:", "Não deu pra puxar as vendas do AppBarber:"],
  erro_dica: [
    "o DRE mostra só os lançamentos digitados.",
    "aparecem só as contas que você registrou.",
  ],
  lucro: ["Lucro", "Lucro"],
  prejuizo: ["Prejuízo", "Prejuízo"],
  positivo: ["Positivo", "Positivo"],
  negativo: ["Negativo", "Negativo"],
  futuro: ["Meses futuros aparecem em cinza.", "Meses que ainda não chegaram ficam em cinza."],
} as const satisfies Record<string, readonly [string, string]>;

const corValor = (valor: number, sinal: LinhaDRE["sinal"]) => {
  if (valor === 0) return "text-muted";
  if (sinal === "menos") return "text-danger";
  if (sinal === "igual") return valor >= 0 ? "text-success" : "text-danger";
  return "";
};

const corMargem = (pct: number) =>
  pct >= 20 ? "text-success" : pct >= 10 ? "text-warning" : pct >= 0 ? "text-muted" : "text-danger";

const fmtPct = (n: number) => `${n.toFixed(1).replace(".", ",")}%`;

export default function DrePage() {
  const { pronto, hoje, dados, t, op, cifra, cifraNum, modoBarbeiro, carregandoEntradas, erroEntradas } =
    useFinanceiroLocal();
  const tx = (k: keyof typeof TX) => TX[k][modoBarbeiro ? 1 : 0];
  const [aba, setAba] = useState<Aba>("mes");
  const [offset, setOffset] = useState(0);

  const periodo = mesRelativo(hoje, offset);
  const dre = useMemo(
    () => calcDRE(dados.lancamentos, periodo.inicio, periodo.fim),
    [dados.lancamentos, periodo.inicio, periodo.fim]
  );
  const anual = useMemo(() => calcDREAnual(dados.lancamentos, periodo.ano), [dados.lancamentos, periodo.ano]);

  const header = (
    <Header
      title={t("menu_dre")}
      subtitle={aba === "mes" ? periodo.nome : String(periodo.ano)}
      hideDateRange
      actions={
        <>
          <MesSelect value={offset} onChange={setOffset} />
          <ModoBarbeiroToggle />
        </>
      }
    />
  );

  if (!pronto) {
    return (
      <>
        {header}
        <main className="flex-1 p-6">
          <div className="h-40 rounded-xl bg-card-bg border border-card-border animate-pulse" />
        </main>
      </>
    );
  }

  return (
    <>
      {header}
      <main className="flex-1 p-4 sm:p-6 space-y-5 overflow-auto min-w-0">
        <ModoEntradasSelect />

        {carregandoEntradas && (
          <p role="status" className="flex items-center gap-2 text-xs text-muted">
            <Loader2 size={14} className="animate-spin" /> {tx("carregando")}
          </p>
        )}
        {!carregandoEntradas && erroEntradas && (
          <div role="status" className="flex gap-2 items-start rounded-lg border border-warning/50 bg-warning/10 px-3 py-2 text-xs">
            <TriangleAlert size={14} className="text-warning shrink-0 mt-0.5" />
            <span>
              {tx("erro")} {erroEntradas} — {tx("erro_dica")}
            </span>
          </div>
        )}

        <div className="flex gap-1 border-b border-card-border" role="tablist">
          {(["mes", "ano"] as Aba[]).map((a) => (
            <button
              key={a}
              role="tab"
              aria-selected={aba === a}
              onClick={() => setAba(a)}
              className={`px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors ${
                aba === a ? "border-accent text-accent" : "border-transparent text-muted hover:text-foreground"
              }`}
            >
              {tx(a === "mes" ? "aba_mes" : "aba_ano")}
            </button>
          ))}
        </div>

        {aba === "mes" ? (
          <VisaoMes dre={dre} tx={tx} op={op} cifra={cifra} cifraNum={cifraNum} modoBarbeiro={modoBarbeiro} carregando={carregandoEntradas} />
        ) : (
          <VisaoAno
            meses={anual.meses}
            total={anual.total}
            ano={periodo.ano}
            hoje={hoje}
            tx={tx}
            op={op}
            cifraNum={cifraNum}
            modoBarbeiro={modoBarbeiro}
          />
        )}
      </main>
    </>
  );
}

type Tx = (k: keyof typeof TX) => string;

// ---------------------------------------------------------------------------
// Visão do mês
// ---------------------------------------------------------------------------

function VisaoMes({
  dre,
  tx,
  op,
  cifra,
  cifraNum,
  modoBarbeiro,
  carregando,
}: {
  dre: Dre;
  tx: Tx;
  op: (v: string) => string;
  cifra: (n: number) => string;
  cifraNum: (n: number) => string;
  modoBarbeiro: boolean;
  carregando: boolean;
}) {
  const [aberto, setAberto] = useState<Record<string, boolean>>({});

  if (!dre.temDados) {
    return (
      <div className="bg-card-bg border border-card-border rounded-xl p-10 text-center">
        <Receipt size={32} className="text-muted mx-auto mb-3" />
        <p className="text-sm text-muted">{carregando ? tx("carregando") : tx("vazio")}</p>
      </div>
    );
  }

  const positivo = dre.lucroLiquido >= 0;
  const abaixoDaLinha = dre.capex + dre.retiradas;

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <CardResumo titulo={tx("card_bruta")} valor={cifra(dre.receitaBruta)} sub={tx("card_bruta_sub")} icone={<Wallet size={18} />} tom="accent" />
        <CardResumo
          titulo={tx("card_lucro")}
          valor={cifra(dre.lucroBruto)}
          sub={`${tx("margem_bruta")}: ${fmtPct(dre.margemBruta)}`}
          icone={<TrendingUp size={18} />}
          tom={dre.lucroBruto >= 0 ? "ok" : "ruim"}
        />
        <CardResumo
          titulo={tx("card_ebitda")}
          valor={cifra(dre.ebitda)}
          sub={`${tx("margem_op")}: ${fmtPct(dre.margemOperacional)}`}
          icone={<Percent size={18} />}
          tom={dre.ebitda >= 0 ? "ok" : "ruim"}
        />
        <CardResumo
          titulo={tx("card_liquido")}
          valor={cifra(dre.lucroLiquido)}
          sub={`${tx("margem_liq")}: ${fmtPct(dre.margemLiquida)}`}
          icone={positivo ? <TrendingUp size={18} /> : <TrendingDown size={18} />}
          tom={positivo ? "ok" : "ruim"}
          destaque
        />
      </div>

      <div className="bg-card-bg border border-card-border rounded-xl overflow-x-auto">
        <table className="w-full text-sm tabular-nums">
          <thead>
            <tr className="border-b border-card-border text-left">
              <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wide text-muted">{tx("h_linha")}</th>
              <th className="px-3 py-3 text-right text-[11px] font-semibold uppercase tracking-wide text-muted">{tx("h_valor")}</th>
              <th className="px-3 py-3 text-right text-[11px] font-semibold uppercase tracking-wide text-muted hidden sm:table-cell">{tx("h_pct")}</th>
              <th className="px-2 py-3 w-8" />
            </tr>
          </thead>
          <tbody>
            {dre.linhas.map((l) => {
              const expansivel = l.itens.length > 0;
              const expandido = !!aberto[l.chave];
              const rotulo = l.rotulo[modoBarbeiro ? 1 : 0];
              return (
                <React.Fragment key={l.chave}>
                  <tr
                    className={`border-b border-card-border/60 ${
                      l.destaque ? "bg-background/50 font-semibold" : expansivel ? "hover:bg-foreground/[0.02] cursor-pointer" : ""
                    }`}
                    onClick={expansivel ? () => setAberto((a) => ({ ...a, [l.chave]: !a[l.chave] })) : undefined}
                    aria-expanded={expansivel ? expandido : undefined}
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        {l.destaque && <span className="w-1 h-5 rounded-full bg-accent shrink-0" />}
                        <span className={l.destaque ? "text-foreground" : l.sinal === "menos" ? "text-muted" : ""}>{rotulo}</span>
                        {l.chave === "lucro_liquido" && (
                          <span
                            className={`ml-1 text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded ${
                              positivo ? "bg-success/15 text-success" : "bg-danger/15 text-danger"
                            }`}
                          >
                            {positivo ? tx("lucro") : tx("prejuizo")}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className={`px-3 py-3 text-right font-mono whitespace-nowrap ${corValor(l.valor, l.sinal)}`}>
                      {l.sinal === "menos" && l.valor !== 0 ? `(${cifraNum(Math.abs(l.valor))})` : cifra(l.valor)}
                    </td>
                    <td className="px-3 py-3 text-right text-xs text-muted hidden sm:table-cell">
                      {l.chave === "receita_bruta" ? (dre.receitaBruta > 0 ? "100,0%" : "") : l.valor !== 0 ? fmtPct(pctReceita(dre, l.valor)) : ""}
                    </td>
                    <td className="px-2 py-3 text-right">
                      {expansivel &&
                        (expandido ? <ChevronDown size={14} className="text-muted inline" /> : <ChevronRight size={14} className="text-muted inline" />)}
                    </td>
                  </tr>
                  {expandido &&
                    l.itens.map((item) => (
                      <tr key={`${l.chave}-${item.nome}`} className="border-b border-card-border/30 bg-background/30 text-xs">
                        <td className="pl-10 pr-4 py-2 text-muted">{op(item.nome)}</td>
                        <td className={`px-3 py-2 text-right font-mono whitespace-nowrap ${l.sinal === "menos" ? "text-danger/80" : ""}`}>
                          {l.sinal === "menos" ? `(${cifraNum(item.total)})` : cifraNum(item.total)}
                        </td>
                        <td className="px-3 py-2 text-right text-muted hidden sm:table-cell">{fmtPct(pctReceita(dre, item.total))}</td>
                        <td />
                      </tr>
                    ))}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <CardMargem rotulo={tx("margem_bruta")} pct={dre.margemBruta} />
        <CardMargem rotulo={tx("margem_op")} pct={dre.margemOperacional} />
        <CardMargem rotulo={tx("margem_liq")} pct={dre.margemLiquida} />
      </div>

      {abaixoDaLinha > 0 && (
        <div className="bg-card-bg border border-card-border rounded-xl p-5">
          <div className="flex items-center justify-between gap-3 mb-3">
            <div>
              <h3 className="font-semibold text-sm">{tx("abaixo")}</h3>
              <p className="text-xs text-muted mt-0.5">{tx("abaixo_nota")}</p>
            </div>
            <span className="font-mono text-base tabular-nums text-muted">{cifra(abaixoDaLinha)}</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <ItemAbaixo rotulo={tx("capex")} valor={dre.capex} cifra={cifra} />
            <ItemAbaixo rotulo={tx("retiradas")} valor={dre.retiradas} cifra={cifra} />
          </div>
        </div>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Comparativo do ano (Jan–Dez + Soma do Ano), como o DRE COMPARATIVO
// ---------------------------------------------------------------------------

function VisaoAno({
  meses,
  total,
  ano,
  hoje,
  tx,
  op,
  cifraNum,
  modoBarbeiro,
}: {
  meses: Dre[];
  total: Dre;
  ano: number;
  hoje: Date;
  tx: Tx;
  op: (v: string) => string;
  cifraNum: (n: number) => string;
  modoBarbeiro: boolean;
}) {
  const [aberto, setAberto] = useState<Record<string, boolean>>({});
  const ehFuturo = (m: number) => ano > hoje.getFullYear() || (ano === hoje.getFullYear() && m > hoje.getMonth());
  const colunas = [...meses.map((d, m) => ({ dre: d, rotulo: NOMES_MES[m].slice(0, 3), futuro: ehFuturo(m), soma: false })), { dre: total, rotulo: tx("h_soma"), futuro: false, soma: true }];
  const thFixo = "sticky left-0 z-10 bg-card-bg";

  const celula = (dre: Dre, valor: number, sinal: LinhaDRE["sinal"], receita: boolean) => (
    <>
      <span className={`block font-mono ${corValor(valor, sinal)}`}>
        {sinal === "menos" && valor !== 0 ? `(${cifraNum(Math.abs(valor))})` : cifraNum(valor)}
      </span>
      <span className="block text-[10px] text-muted">
        {receita ? (dre.receitaBruta > 0 ? "100,0%" : "—") : dre.receitaBruta > 0 ? fmtPct(pctReceita(dre, valor)) : "—"}
      </span>
    </>
  );

  return (
    <div className="space-y-2">
      <p className="text-xs text-muted">{tx("futuro")}</p>
      <div className="bg-card-bg border border-card-border rounded-xl overflow-x-auto">
        <table className="text-xs tabular-nums min-w-max w-full">
          <thead>
            <tr className="border-b border-card-border">
              <th className={`${thFixo} px-3 py-3 text-left text-[11px] font-semibold uppercase tracking-wide text-muted min-w-[190px]`}>{tx("h_linha")}</th>
              {colunas.map((c) => (
                <th
                  key={c.rotulo}
                  className={`px-3 py-3 text-right text-[11px] font-semibold uppercase tracking-wide whitespace-nowrap ${
                    c.soma ? "text-foreground bg-accent/5" : c.futuro ? "text-muted/50" : "text-muted"
                  }`}
                >
                  {c.rotulo}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {total.linhas.map((l, idx) => {
              // Itens: união dos nomes que aparecem em qualquer mês
              const nomes = [...new Set([...meses.flatMap((d) => d.linhas[idx].itens.map((i) => i.nome)), ...l.itens.map((i) => i.nome)])];
              const expansivel = nomes.length > 0;
              const expandido = !!aberto[l.chave];
              return (
                <React.Fragment key={l.chave}>
                  <tr
                    className={`border-b border-card-border/60 ${l.destaque ? "font-semibold" : expansivel ? "cursor-pointer hover:bg-foreground/[0.02]" : ""}`}
                    onClick={expansivel ? () => setAberto((a) => ({ ...a, [l.chave]: !a[l.chave] })) : undefined}
                    aria-expanded={expansivel ? expandido : undefined}
                  >
                    <td className={`${thFixo} px-3 py-2 ${l.destaque ? "bg-background" : ""}`}>
                      <span className="flex items-center gap-1.5">
                        {expansivel ? (
                          expandido ? <ChevronDown size={12} className="text-muted shrink-0" /> : <ChevronRight size={12} className="text-muted shrink-0" />
                        ) : (
                          <span className="w-3 shrink-0" />
                        )}
                        <span className={l.sinal === "menos" && !l.destaque ? "text-muted" : ""}>{l.rotulo[modoBarbeiro ? 1 : 0]}</span>
                      </span>
                    </td>
                    {colunas.map((c) => {
                      const linha = c.dre.linhas[idx];
                      return (
                        <td
                          key={c.rotulo}
                          className={`px-3 py-2 text-right whitespace-nowrap ${c.soma ? "bg-accent/5" : ""} ${l.destaque ? "bg-background/50" : ""} ${c.futuro ? "opacity-40" : ""}`}
                        >
                          {celula(c.dre, linha.valor, linha.sinal, l.chave === "receita_bruta")}
                        </td>
                      );
                    })}
                  </tr>
                  {expandido &&
                    nomes.map((nome) => (
                      <tr key={`${l.chave}-${nome}`} className="border-b border-card-border/30 bg-background/30">
                        <td className={`${thFixo} pl-8 pr-3 py-1.5 text-muted bg-background`}>{op(nome)}</td>
                        {colunas.map((c) => {
                          const v = c.dre.linhas[idx].itens.find((i) => i.nome === nome)?.total ?? 0;
                          return (
                            <td key={c.rotulo} className={`px-3 py-1.5 text-right whitespace-nowrap ${c.soma ? "bg-accent/5" : ""} ${c.futuro ? "opacity-40" : ""}`}>
                              <span className={`block font-mono ${v === 0 ? "text-muted" : l.sinal === "menos" ? "text-danger/80" : ""}`}>
                                {l.sinal === "menos" && v !== 0 ? `(${cifraNum(v)})` : cifraNum(v)}
                              </span>
                              <span className="block text-[10px] text-muted">{c.dre.receitaBruta > 0 && v ? fmtPct(pctReceita(c.dre, v)) : "—"}</span>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                </React.Fragment>
              );
            })}
            <tr className="font-semibold">
              <td className={`${thFixo} px-3 py-3`}>{tx("indicadores")}</td>
              {colunas.map((c) => (
                <td key={c.rotulo} className={`px-3 py-3 text-right whitespace-nowrap ${c.soma ? "bg-accent/5" : ""}`}>
                  {c.futuro || c.dre.indicador === "Sem dados" ? (
                    <span className="text-muted">—</span>
                  ) : (
                    <span
                      className={`text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded ${
                        c.dre.indicador === "Positivo" ? "bg-success/15 text-success" : "bg-danger/15 text-danger"
                      }`}
                    >
                      {c.dre.indicador === "Positivo" ? tx("positivo") : tx("negativo")}
                    </span>
                  )}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Pequenos componentes
// ---------------------------------------------------------------------------

function CardResumo({
  titulo,
  valor,
  sub,
  icone,
  tom,
  destaque,
}: {
  titulo: string;
  valor: string;
  sub: string;
  icone: React.ReactNode;
  tom: "accent" | "ok" | "ruim";
  destaque?: boolean;
}) {
  const borda = tom === "ok" ? "border-success/40" : tom === "ruim" ? "border-danger/40" : "border-card-border";
  const bg = tom === "ok" ? "bg-success/10 text-success" : tom === "ruim" ? "bg-danger/10 text-danger" : "bg-accent/10 text-accent";
  return (
    <div className={`bg-card-bg border rounded-xl p-4 text-center ${borda} ${destaque ? "ring-1 ring-accent/20" : ""}`}>
      <div className={`inline-flex items-center justify-center w-9 h-9 rounded-lg mx-auto mb-2 ${bg}`}>{icone}</div>
      <p className="text-xs text-muted">{titulo}</p>
      <p className="font-mono text-lg sm:text-xl tabular-nums mt-0.5">{valor}</p>
      <p className="text-[11px] text-muted/80 mt-1">{sub}</p>
    </div>
  );
}

function CardMargem({ rotulo, pct }: { rotulo: string; pct: number }) {
  const largura = Math.min(100, Math.max(0, pct));
  return (
    <div className="bg-card-bg border border-card-border rounded-xl p-4">
      <div className="flex items-center justify-between">
        <p className="text-xs text-muted">{rotulo}</p>
        <p className={`font-mono text-base font-semibold tabular-nums ${corMargem(pct)}`}>{fmtPct(pct)}</p>
      </div>
      <div className="h-1.5 mt-2 rounded bg-foreground/5 overflow-hidden">
        <div
          className={`h-full rounded ${pct >= 20 ? "bg-success" : pct >= 10 ? "bg-warning" : pct >= 0 ? "bg-muted/60" : "bg-danger"}`}
          style={{ width: `${largura}%` }}
        />
      </div>
    </div>
  );
}

function ItemAbaixo({ rotulo, valor, cifra }: { rotulo: string; valor: number; cifra: (n: number) => string }) {
  return (
    <div className="bg-background border border-card-border/60 rounded-lg p-3 text-center">
      <p className="text-[11px] text-muted">{rotulo}</p>
      <p className={`font-mono text-sm mt-1 ${valor > 0 ? "text-danger" : "text-muted"}`}>{cifra(valor)}</p>
    </div>
  );
}
