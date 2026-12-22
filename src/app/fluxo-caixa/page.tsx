"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Info, Loader2, TriangleAlert } from "lucide-react";
import Header from "@/components/Header";
import ModoBarbeiroToggle from "@/components/ModoBarbeiroToggle";
import Pill from "@/components/financeiro/Pill";
import MesSelect from "@/components/financeiro/MesSelect";
import ModoEntradasSelect from "@/components/financeiro/ModoEntradasSelect";
import { useFinanceiroLocal } from "@/hooks/useFinanceiroLocal";
import {
  atrasados,
  caixaSeguro,
  calcProjecao,
  calcRealizado,
  ddmm,
  diaSemana,
  isoDate,
  mesRelativo,
  saldoAntesDe,
  saldoPorConta,
  type LinhaControle,
  type LinhaProjecao,
  type StatusCaixa,
  type StatusNecessidade,
} from "@/lib/financeiro";

/** Controle da Projeção com o caixa mínimo e a margem configurados da loja. */
function controleCom(projecao: LinhaProjecao[], minimo: number, seguro: number): LinhaControle[] {
  return projecao.map((p) => {
    const deficit = Math.min(0, p.saldoProjetado);
    return {
      data: p.data,
      saldoProjetado: p.saldoProjetado,
      deficit,
      emDeficit: deficit < 0,
      necessidade: Math.max(0, seguro - p.saldoProjetado),
      status: p.saldoProjetado >= seguro ? "Ideal" : p.saldoProjetado >= minimo ? "Saudável" : "Abaixo",
    };
  });
}

type Aba = "realizado" | "projecao" | "controle";

const tomCaixa = (s: StatusCaixa) => (s === "Positivo" ? "pos" : s === "Negativo" ? "neg" : "neu");
const tomNecessidade = (s: StatusNecessidade) => (s === "Ideal" ? "pos" : s === "Saudável" ? "warn" : "neg");
const cor = (n: number) => (n > 0 ? "text-success" : n < 0 ? "text-danger" : "text-muted");

export default function FluxoCaixaPage() {
  const { pronto, hoje, dados, t, op, cifra, cifraNum, ocultarValores, config, carregandoEntradas, modoBarbeiro } = useFinanceiroLocal();
  const seguro = caixaSeguro(config);
  const semContas = dados.contasBancarias.length === 0;
  const tx = (normal: string, barbeiro: string) => (modoBarbeiro ? barbeiro : normal);
  const [aba, setAba] = useState<Aba>("realizado");
  const [offset, setOffset] = useState(0);
  const menos = (n: number) => `${ocultarValores ? "" : "−"}${cifraNum(n)}`;

  const calc = useMemo(() => {
    const periodo = mesRelativo(hoje, offset);
    const hojeIso = isoDate(hoje);
    const saldoIni = saldoAntesDe(dados.contasBancarias, dados.lancamentos, periodo.inicio);
    const realizado = calcRealizado(dados.lancamentos, saldoIni, periodo.ano, periodo.mes, periodo.ateDia);
    const saldoFim = realizado.length ? realizado[realizado.length - 1].saldoFinal : saldoIni;
    // Projeção só faz sentido com contas a pagar/receber em aberto no resto do mês.
    const temPrevistas = dados.contasPrevistas.some(
      (c) => !c.pago && c.vencimento >= hojeIso && c.vencimento <= isoDate(new Date(periodo.ano, periodo.mes + 1, 0))
    );
    const projecao = periodo.fechado || !temPrevistas ? [] : calcProjecao(dados.contasPrevistas, saldoFim, hojeIso, periodo.ano, periodo.mes);
    const controle = controleCom(projecao, config.caixaMinimo, seguro);
    const menor = controle.length
      ? controle.reduce((m, c) => (c.saldoProjetado < m.saldoProjetado ? c : m), controle[0])
      : null;
    return {
      periodo,
      hojeIso,
      realizado,
      saldoFim,
      projecao,
      controle,
      menor,
      atrasados: atrasados(dados.contasPrevistas, hojeIso),
      contas: saldoPorConta(dados.contasBancarias, dados.lancamentos, periodo.fim),
      totalEntradas: realizado.reduce((s, r) => s + r.entradas, 0),
      totalSaidas: realizado.reduce((s, r) => s + r.saidas, 0),
    };
  }, [dados, hoje, offset, config.caixaMinimo, seguro]);

  const header = (
    <Header
      title={t("menu_fluxo")}
      subtitle={mesRelativo(hoje, offset).nome}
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
        <main className="flex-1 p-6"><div className="h-40 rounded-xl bg-card-bg border border-card-border animate-pulse" /></main>
      </>
    );
  }

  const { menor, periodo } = calc;
  const menorSub = !menor
    ? t("c_sem_proj")
    : menor.status === "Abaixo"
      ? t("c_menor_baixo")
      : menor.status === "Saudável"
        ? t("c_menor_limite")
        : t("c_menor_ok");
  const maiorConta = Math.max(1, ...calc.contas.map((c) => c.saldo));
  const resultadoMes = calc.totalEntradas - calc.totalSaidas;
  const semProj = periodo.fechado ? (
    t("sem_proj_fechado")
  ) : (
    <>
      {tx("Nenhuma conta a pagar ou a receber em aberto até o fim do mês.", "Nenhuma conta para pagar ou receber até o fim do mês.")}{" "}
      <Link href="/contas" className="text-accent hover:underline">{tx("Cadastrar contas", "Cadastrar")}</Link>
    </>
  );

  return (
    <>
      {header}
      <main className="flex-1 p-4 sm:p-6 space-y-5 overflow-auto">
        <ModoEntradasSelect />

        {carregandoEntradas && (
          <div role="status" className="flex items-center gap-2 rounded-xl border border-card-border bg-card-bg px-4 py-3 text-sm text-muted">
            <Loader2 size={16} className="animate-spin" />
            {tx("Carregando as vendas do AppBarber…", "Buscando as vendas no AppBarber…")}
          </div>
        )}

        {semContas && (
          <div role="note" className="flex gap-3 items-start rounded-xl border border-accent/40 bg-accent/5 px-4 py-3 text-sm">
            <Info size={18} className="text-accent shrink-0 mt-0.5" />
            <p>
              {tx(
                "O saldo abaixo começa em zero porque nenhuma conta bancária foi cadastrada. ",
                "O saldo começa do zero porque você ainda não cadastrou quanto tem no banco. "
              )}
              <Link href="/contas?aba=bancos" className="text-accent font-medium hover:underline">
                {tx("Cadastre o saldo das contas para o caixa ficar real", "Cadastre o saldo para o caixa ficar certo")}
              </Link>
              .
            </p>
          </div>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Card
            label={semContas ? tx("Resultado acumulado", "Sobrou no ano") : periodo.fechado ? t("c_saldo_fim") : t("c_saldo")}
            valor={cifra(calc.saldoFim)}
            sub={
              semContas
                ? tx("Entradas − saídas desde janeiro, sem saldo inicial", "Entrou menos saiu, desde janeiro")
                : periodo.fechado
                  ? `${t("c_fechado")} · ${ddmm(periodo.fim)}`
                  : t("c_saldo_sub")
            }
            tom={calc.saldoFim >= 0 ? "pos" : "neg"}
          />
          <Card label={t("c_entradas")} valor={cifra(calc.totalEntradas)} sub={t("c_entradas_sub")} />
          <Card label={t("c_saidas")} valor={cifra(calc.totalSaidas)} sub={t("c_saidas_sub")} tom="neg" />
          {periodo.fechado ? (
            <Card label={t("c_resultado")} valor={cifra(resultadoMes)} sub={t("c_fechado")} tom={resultadoMes >= 0 ? "pos" : "neg"} />
          ) : (
            <Card
              label={t("c_menor")}
              valor={menor ? cifra(menor.saldoProjetado) : "—"}
              sub={menor ? `${diaSemana(menor.data)}, ${ddmm(menor.data)} · ${menorSub}` : menorSub}
              tom={menor && menor.status !== "Ideal" ? "neg" : "pos"}
            />
          )}
        </div>

        {!semContas && menor && menor.status === "Abaixo" && (
          <div role="status" className="flex gap-3 items-start rounded-xl border border-warning/60 bg-warning/10 px-4 py-3">
            <TriangleAlert size={20} className="text-warning shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-semibold">
                {t("al_titulo")} {diaSemana(menor.data).toLowerCase()}, {ddmm(menor.data)}
              </p>
              <p className="text-muted">
                {t("al_texto1")} <strong className="text-foreground font-mono">{cifra(menor.saldoProjetado)}</strong>.{" "}
                {t("al_texto2")} <strong className="text-foreground font-mono">{cifra(menor.necessidade)}</strong>{" "}
                {t("al_texto3")} ({cifra(seguro)}).
              </p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-[1.3fr_1fr] gap-3">
          <div className="bg-card-bg border border-card-border rounded-xl p-4">
            <h3 className="text-sm font-semibold mb-3">{t("p_onde")}</h3>
            {semContas ? (
              <p className="text-sm text-muted">
                {tx("Nenhuma conta cadastrada. ", "Você ainda não cadastrou suas contas. ")}
                <Link href="/contas?aba=bancos" className="text-accent hover:underline">{tx("Cadastrar contas bancárias", "Cadastrar")}</Link>
              </p>
            ) : (
            <div className="space-y-3">
              {calc.contas.map((c) => (
                <div key={c.nome} className="text-sm">
                  <div className="flex justify-between gap-3">
                    <span>
                      {c.nome} <span className="text-xs text-muted">· {op(c.tipo)}</span>
                    </span>
                    <span className="font-mono tabular-nums">{cifra(c.saldo)}</span>
                  </div>
                  <div className="h-1.5 mt-1.5 rounded bg-foreground/5 overflow-hidden">
                    <div className="h-full bg-accent rounded" style={{ width: `${Math.max(0, (c.saldo / maiorConta) * 100)}%` }} />
                  </div>
                </div>
              ))}
              <div className="flex justify-between text-sm font-semibold border-t border-card-border pt-2">
                <span>{t("p_total")}</span>
                <span className="font-mono tabular-nums">{cifra(calc.contas.reduce((s, c) => s + c.saldo, 0))}</span>
              </div>
            </div>
            )}
          </div>
          <div className="bg-card-bg border border-card-border rounded-xl p-4">
            <h3 className="text-sm font-semibold mb-3">{t("p_regras")}</h3>
            <dl className="space-y-2 text-sm">
              <Regra label={t("r_min")} valor={cifra(config.caixaMinimo)} />
              <Regra label={t("r_margem")} valor={`${Math.round(config.margemSeguranca * 1000) / 10}%`} />
              <Regra label={t("r_seguro")} valor={cifra(seguro)} />
              <Regra label={t("r_recatr")} valor={cifra(calc.atrasados.receber)} alerta={calc.atrasados.receber > 0} />
              <Regra label={t("r_pagatr")} valor={cifra(calc.atrasados.pagar)} alerta={calc.atrasados.pagar > 0} />
            </dl>
            <Link href="/contas?aba=metas" className="inline-block mt-3 text-xs text-accent hover:underline">
              {tx("Ajustar caixa mínimo e margem", "Mudar esses valores")}
            </Link>
          </div>
        </div>

        <div className="flex gap-1 border-b border-card-border flex-wrap" role="tablist">
          {(["realizado", "projecao", "controle"] as Aba[]).map((a) => (
            <button
              key={a}
              role="tab"
              aria-selected={aba === a}
              onClick={() => setAba(a)}
              className={`px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors ${
                aba === a ? "border-accent text-accent" : "border-transparent text-muted hover:text-foreground"
              }`}
            >
              {t(a === "realizado" ? "tab_real" : a === "projecao" ? "tab_proj" : "tab_ctrl")}
            </button>
          ))}
        </div>

        {aba === "realizado" && (
          <Tabela nota={t("nota_real")}>
            <thead>
              <tr>
                <Th>{t("th_data")}</Th><Th>{t("th_dia")}</Th>
                <Th num>{t("th_ini")}</Th><Th num>{t("th_ent")}</Th><Th num>{t("th_sai")}</Th>
                <Th num>{t("th_mov")}</Th><Th num>{t("th_fim")}</Th><Th>{t("th_status")}</Th>
              </tr>
            </thead>
            <tbody>
              {calc.realizado.map((r) => (
                <tr key={r.data} className={`border-b border-card-border/60 last:border-0 ${r.data === calc.hojeIso ? "bg-accent/10" : "hover:bg-foreground/[0.03]"}`}>
                  <Td>{ddmm(r.data)}</Td>
                  <Td muted>{r.data === calc.hojeIso ? t("hoje") : diaSemana(r.data)}</Td>
                  <Td num>{cifraNum(r.saldoInicial)}</Td>
                  <Td num className={cor(r.entradas)}>{cifraNum(r.entradas)}</Td>
                  <Td num className={r.saidas ? "text-danger" : "text-muted"}>{r.saidas ? menos(r.saidas) : cifraNum(0)}</Td>
                  <Td num className={cor(r.movimento)}>{cifraNum(r.movimento)}</Td>
                  <Td num>{cifraNum(r.saldoFinal)}</Td>
                  <Td><Pill tom={tomCaixa(r.status)}>{t(`s_${r.status}`)}</Pill></Td>
                </tr>
              ))}
              <tr className="bg-foreground/[0.03] font-semibold border-t-2 border-card-border">
                <Td colSpan={2}>{t(periodo.fechado ? "total_mes" : "total_real")}</Td>
                <Td num>{cifraNum(calc.realizado[0]?.saldoInicial ?? 0)}</Td>
                <Td num className="text-success">{cifraNum(calc.totalEntradas)}</Td>
                <Td num className="text-danger">{menos(calc.totalSaidas)}</Td>
                <Td num className={cor(calc.totalEntradas - calc.totalSaidas)}>{cifraNum(calc.totalEntradas - calc.totalSaidas)}</Td>
                <Td num>{cifraNum(calc.saldoFim)}</Td>
                <Td />
              </tr>
            </tbody>
          </Tabela>
        )}

        {aba === "projecao" && (
          calc.projecao.length === 0 ? <Vazio>{semProj}</Vazio> : (
            <Tabela nota={t("nota_proj")}>
              <thead>
                <tr>
                  <Th>{t("th_data")}</Th><Th>{t("th_dia")}</Th>
                  <Th num>{t("th_rec")}</Th><Th num>{t("th_pag")}</Th><Th num>{t("th_res")}</Th>
                  <Th num>{t("th_sproj")}</Th><Th>{t("th_sprojst")}</Th>
                </tr>
              </thead>
              <tbody>
                {calc.projecao.map((p) => (
                  <tr key={p.data} className={`border-b border-card-border/60 last:border-0 ${p.data === calc.hojeIso ? "bg-accent/10" : "hover:bg-foreground/[0.03]"}`}>
                    <Td>{ddmm(p.data)}</Td>
                    <Td muted>{p.data === calc.hojeIso ? t("hoje") : diaSemana(p.data)}</Td>
                    <Td num className={cor(p.entradasPrevistas)}>{cifraNum(p.entradasPrevistas)}</Td>
                    <Td num className={p.saidasPrevistas ? "text-danger" : "text-muted"}>{p.saidasPrevistas ? menos(p.saidasPrevistas) : cifraNum(0)}</Td>
                    <Td num className={cor(p.resultado)}>{cifraNum(p.resultado)}</Td>
                    <Td num>{cifraNum(p.saldoProjetado)}</Td>
                    <Td><Pill tom={tomCaixa(p.status)}>{t(`s_${p.status}`)}</Pill></Td>
                  </tr>
                ))}
                <tr className="bg-foreground/[0.03] font-semibold border-t-2 border-card-border">
                  <Td colSpan={2}>{t("total_proj")}</Td>
                  <Td num className="text-success">{cifraNum(calc.projecao.reduce((s, p) => s + p.entradasPrevistas, 0))}</Td>
                  <Td num className="text-danger">{menos(calc.projecao.reduce((s, p) => s + p.saidasPrevistas, 0))}</Td>
                  <Td num>{cifraNum(calc.projecao.reduce((s, p) => s + p.resultado, 0))}</Td>
                  <Td num>{cifraNum(calc.projecao[calc.projecao.length - 1].saldoProjetado)}</Td>
                  <Td />
                </tr>
              </tbody>
            </Tabela>
          )
        )}

        {aba === "controle" && (
          calc.controle.length === 0 ? <Vazio>{semProj}</Vazio> : (
            <Tabela nota={t("nota_ctrl")}>
              <thead>
                <tr>
                  <Th>{t("th_data")}</Th><Th num>{t("th_sproj")}</Th><Th num>{t("th_def")}</Th>
                  <Th>{t("th_sdef")}</Th>
                  {!semContas && <><Th num>{t("th_nec")}</Th><Th>{t("th_snec")}</Th></>}
                </tr>
              </thead>
              <tbody>
                {calc.controle.map((c) => (
                  <tr key={c.data} className={`border-b border-card-border/60 last:border-0 ${c.data === calc.hojeIso ? "bg-accent/10" : "hover:bg-foreground/[0.03]"}`}>
                    <Td>{ddmm(c.data)} <span className="text-xs text-muted">{c.data === calc.hojeIso ? t("hoje") : diaSemana(c.data)}</span></Td>
                    <Td num>{cifraNum(c.saldoProjetado)}</Td>
                    <Td num className={c.emDeficit ? "text-danger" : "text-muted"}>{cifraNum(c.deficit)}</Td>
                    <Td><Pill tom={c.emDeficit ? "neg" : "neu"}>{t(c.emDeficit ? "s_deficit" : "s_ok")}</Pill></Td>
                    {!semContas && (
                      <>
                        <Td num className={c.necessidade > 0 ? "text-danger" : "text-muted"}>{cifraNum(c.necessidade)}</Td>
                        <Td><Pill tom={tomNecessidade(c.status)}>{t(`s_${c.status}`)}</Pill></Td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </Tabela>
          )
        )}
      </main>
    </>
  );
}

function Card({ label, valor, sub, tom }: { label: string; valor: string; sub: string; tom?: "pos" | "neg" }) {
  return (
    <div className="bg-card-bg border border-card-border rounded-xl p-4 min-w-0 text-center">
      <p className="text-xs text-muted">{label}</p>
      <p className={`font-mono text-lg sm:text-xl tabular-nums mt-1 ${tom === "pos" ? "text-success" : tom === "neg" ? "text-danger" : ""}`}>{valor}</p>
      <p className="text-xs text-muted/80 mt-1">{sub}</p>
    </div>
  );
}

function Regra({ label, valor, alerta }: { label: string; valor: string; alerta?: boolean }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className={`font-mono tabular-nums ${alerta ? "text-danger" : ""}`}>{valor}</dd>
    </div>
  );
}

function Tabela({ nota, children }: { nota: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted">{nota}</p>
      <div className="overflow-x-auto bg-card-bg border border-card-border rounded-xl">
        <table className="w-full text-sm tabular-nums">{children}</table>
      </div>
    </div>
  );
}

function Th({ children, num: n }: { children: React.ReactNode; num?: boolean }) {
  return (
    <th className={`px-3.5 py-3 text-[11px] font-semibold uppercase tracking-wide text-muted border-b border-card-border whitespace-nowrap ${n ? "text-right" : "text-left"}`}>
      {children}
    </th>
  );
}

function Td({ children, num: n, muted, className = "", colSpan }: { children?: React.ReactNode; num?: boolean; muted?: boolean; className?: string; colSpan?: number }) {
  return (
    <td colSpan={colSpan} className={`px-3.5 py-2.5 whitespace-nowrap ${n ? "text-right font-mono" : ""} ${muted ? "text-xs text-muted" : ""} ${className}`}>
      {children}
    </td>
  );
}

function Vazio({ children }: { children: React.ReactNode }) {
  return <div className="bg-card-bg border border-card-border rounded-xl p-10 text-center text-sm text-muted">{children}</div>;
}
