// Indicadores das abas DASH ANUAL e DASH MENSAL da planilha.
//
// Faturamento e taxas vêm dos lançamentos (os mesmos números do DRE e do Fluxo
// de Caixa). Contagens — nº de vendas, ticket, melhor dia, forma de pagamento —
// vêm das comandas do AppBarber, porque no modo "resumo por dia" as vendas
// automáticas viram uma linha por dia e contar linhas daria dias, não vendas.
import {
  CANAIS,
  GRUPOS_PAGAMENTO,
  IMPACTOS,
  NOMES_MES,
  RESPONSAVEIS,
  diasNoMes,
  grupoPagamento,
  isoDate,
  valorPago,
  type Entrada,
  type Lancamento,
  type Saida,
} from "./financeiro";
import { paraIso } from "./entradas-appbarber";
import type { ComandaDetalhe } from "./types";

export interface Venda {
  data: string;
  valor: number;
  forma: string;
  canal: string;
}

export const DIAS_SEMANA = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"] as const;
export const CANAL_APPBARBER = "AppBarber";

const ehEntrada = (l: Lancamento): l is Entrada => l.tipo === "entrada";
const ehSaida = (l: Lancamento): l is Saida => l.tipo === "saida";
const dentro = (d: string, ini: string, fim: string) => d >= ini && d <= fim;
const div = (a: number, b: number) => (b ? a / b : null);

/**
 * Lista de vendas individuais do período: as digitadas à mão + uma por
 * comanda do AppBarber. Sem comandas carregadas, usa as entradas automáticas.
 */
export function vendasDoPeriodo(
  lancamentos: Lancamento[],
  comandas: ComandaDetalhe[] | null,
  ini: string,
  fim: string
): Venda[] {
  const vendas: Venda[] = [];
  for (const l of lancamentos) {
    if (!ehEntrada(l) || !dentro(l.data, ini, fim) || l.valorCobranca <= 0) continue;
    const automatica = l.id.startsWith("ab:");
    if (automatica && comandas) continue;
    vendas.push({ data: l.data, valor: l.valorCobranca, forma: l.forma, canal: l.canal || "" });
  }
  for (const c of comandas || []) {
    const data = paraIso(c.dataCadastro);
    if (!data || c.valorBruto <= 0 || !dentro(data, ini, fim)) continue;
    vendas.push({ data, valor: c.valorBruto, forma: c.tipoPagamento, canal: CANAL_APPBARBER });
  }
  return vendas;
}

/** Segunda = 0 … Domingo = 6 (igual ao WEEKDAY(...;2) da planilha). */
export const indiceSemana = (iso: string) => (new Date(iso + "T12:00:00").getDay() + 6) % 7;

function maiorPorDia(itens: { data: string; valor: number }[]) {
  const mapa = new Map<string, number>();
  for (const i of itens) mapa.set(i.data, (mapa.get(i.data) || 0) + i.valor);
  let melhor: { data: string; valor: number } | null = null;
  for (const [data, valor] of mapa) if (valor > 0 && (!melhor || valor > melhor.valor)) melhor = { data, valor };
  return { melhor, dias: mapa.size };
}

const somaPor = <T,>(itens: T[], chave: (i: T) => string, valor: (i: T) => number, ordem?: readonly string[]) => {
  const mapa = new Map<string, number>(ordem ? ordem.map((k) => [k, 0]) : []);
  for (const i of itens) mapa.set(chave(i), (mapa.get(chave(i)) || 0) + valor(i));
  const lista = [...mapa.entries()].map(([nome, total]) => ({ nome, total }));
  return ordem ? lista : lista.sort((a, b) => b.total - a.total);
};

export interface ResumoMes {
  ano: number;
  mes: number;
  nome: string;
  inicio: string;
  fim: string;
  faturamento: number;
  qtdVendas: number;
  ticketMedio: number | null;
  diasComVenda: number;
  ticketDiario: number | null;
  vendasPorDia: number | null;
  maiorVenda: number;
  melhorDia: { data: string; valor: number } | null;
  meta: number;
  pctMeta: number | null;
  saidas: number;
  qtdSaidas: number;
  maiorSaida: number;
  diaMaisSaidas: { data: string; valor: number } | null;
  taxas: number;
  taxasPct: number | null;
  caixaGerado: number;
  margemCaixa: number | null;
  saidasPor100: number | null;
  porDiaSemana: { nome: string; total: number }[];
  melhorDiaSemana: string | null;
  porForma: { nome: string; total: number }[];
  porCanal: { nome: string; total: number }[];
  porResponsavel: { nome: string; total: number }[];
  porDepartamento: { nome: string; total: number }[];
  porImpacto: { nome: string; total: number }[];
}

export function resumoMes(
  lancamentos: Lancamento[],
  comandas: ComandaDetalhe[] | null,
  ano: number,
  mes: number,
  metaMensal: number,
  ateDia?: number
): ResumoMes {
  const ultimo = diasNoMes(ano, mes);
  const inicio = isoDate(new Date(ano, mes, 1));
  const fim = isoDate(new Date(ano, mes, Math.min(ultimo, ateDia ?? ultimo)));

  const entradas = lancamentos.filter((l): l is Entrada => ehEntrada(l) && dentro(l.data, inicio, fim));
  const saidas = lancamentos.filter((l): l is Saida => ehSaida(l) && dentro(l.dataPagamento, inicio, fim));
  const vendas = vendasDoPeriodo(lancamentos, comandas, inicio, fim);

  const faturamento = entradas.reduce((s, e) => s + e.valorCobranca, 0);
  const taxas = entradas.reduce((s, e) => s + e.taxa, 0);
  const totalSaidas = saidas.reduce((s, x) => s + valorPago(x), 0);
  const qtdVendas = vendas.length;
  const { melhor: melhorDia, dias: diasComVenda } = maiorPorDia(vendas);
  const { melhor: diaMaisSaidas } = maiorPorDia(saidas.map((s) => ({ data: s.dataPagamento, valor: valorPago(s) })));
  const caixaGerado = faturamento - taxas - totalSaidas;

  const porDiaSemana = DIAS_SEMANA.map((nome) => ({ nome, total: 0 }));
  for (const v of vendas) porDiaSemana[indiceSemana(v.data)].total += v.valor;
  const topSemana = porDiaSemana.reduce((m, d) => (d.total > m.total ? d : m), porDiaSemana[0]);

  const canais: string[] = [...CANAIS, CANAL_APPBARBER];
  const porCanal = somaPor(vendas, (v) => (canais.includes(v.canal) ? v.canal : "Sem canal"), (v) => v.valor).filter(
    (c) => c.total > 0
  );

  return {
    ano,
    mes,
    nome: `${NOMES_MES[mes]} ${ano}`,
    inicio,
    fim,
    faturamento,
    qtdVendas,
    ticketMedio: div(faturamento, qtdVendas),
    diasComVenda,
    ticketDiario: div(faturamento, diasComVenda),
    vendasPorDia: div(qtdVendas, diasComVenda),
    maiorVenda: vendas.reduce((m, v) => Math.max(m, v.valor), 0),
    melhorDia,
    meta: metaMensal,
    pctMeta: metaMensal > 0 ? faturamento / metaMensal : null,
    saidas: totalSaidas,
    qtdSaidas: saidas.filter((s) => valorPago(s) > 0).length,
    maiorSaida: saidas.reduce((m, s) => Math.max(m, valorPago(s)), 0),
    diaMaisSaidas,
    taxas,
    taxasPct: div(taxas, faturamento),
    caixaGerado,
    margemCaixa: div(caixaGerado, faturamento),
    saidasPor100: faturamento ? (totalSaidas / faturamento) * 100 : null,
    porDiaSemana,
    melhorDiaSemana: topSemana.total > 0 ? topSemana.nome : null,
    porForma: somaPor(vendas, (v) => grupoPagamento(v.forma), (v) => v.valor, GRUPOS_PAGAMENTO),
    porCanal,
    porResponsavel: somaPor(saidas, (s) => s.responsavel || "Empresa", valorPago, RESPONSAVEIS),
    porDepartamento: somaPor(saidas, (s) => s.categoria || "Sem categoria", valorPago).filter((d) => d.total > 0),
    porImpacto: somaPor(saidas, (s) => s.impacto || "Essencial", valorPago, IMPACTOS),
  };
}

/** Variação % entre dois valores (null quando a base é zero). */
export const variacao = (atual: number | null, anterior: number | null) =>
  atual === null || anterior === null || anterior === 0 ? null : atual / anterior - 1;

// ---------------------------------------------------------------------------
// DASH ANUAL
// ---------------------------------------------------------------------------

export interface LinhaAno {
  mes: number;
  nome: string;
  faturamento: number;
  taxas: number;
  liquido: number;
  saidas: number;
  caixaGerado: number;
  caixaAcumulado: number;
  margem: number | null;
  variacao: number | null;
  qtdVendas: number;
  ticketMedio: number | null;
}

export interface ResumoAno {
  ano: number;
  linhas: LinhaAno[];
  meses: ResumoMes[];
  total: { faturamento: number; taxas: number; liquido: number; saidas: number; caixaGerado: number; margem: number | null; qtdVendas: number };
  mediaFaturamento: number;
  mediaSaidas: number;
  melhorMes: LinhaAno | null;
  mesMaisEficiente: LinhaAno | null;
  maiorTicket: LinhaAno | null;
  mesMaisVendas: LinhaAno | null;
  mesMaisSaidas: LinhaAno | null;
  ticketMedioAno: number | null;
  mesesPositivos: number;
  mesesComMovimento: number;
  melhorDiaAno: { data: string; valor: number } | null;
  diaMaiorSaidaAno: { data: string; valor: number } | null;
  porDiaSemanaAno: { nome: string; total: number }[];
  melhorDiaSemanaAno: string | null;
  metaAno: number;
  pctMetaAno: number | null;
}

const maiorPor = (linhas: LinhaAno[], valor: (l: LinhaAno) => number | null) => {
  let melhor: LinhaAno | null = null;
  for (const l of linhas) {
    const v = valor(l);
    if (v === null || v <= 0) continue;
    if (!melhor || v > (valor(melhor) ?? -Infinity)) melhor = l;
  }
  return melhor;
};

export function resumoAno(
  lancamentos: Lancamento[],
  comandas: ComandaDetalhe[] | null,
  ano: number,
  metaMensal: number,
  hoje: Date
): ResumoAno {
  const meses = Array.from({ length: 12 }, (_, m) => resumoMes(lancamentos, comandas, ano, m, metaMensal));
  let acumulado = 0;
  const linhas: LinhaAno[] = meses.map((r, m) => {
    acumulado += r.caixaGerado;
    const anterior = m > 0 ? meses[m - 1].faturamento : null;
    return {
      mes: m,
      nome: NOMES_MES[m],
      faturamento: r.faturamento,
      taxas: r.taxas,
      liquido: r.faturamento - r.taxas,
      saidas: r.saidas,
      caixaGerado: r.caixaGerado,
      caixaAcumulado: acumulado,
      margem: r.margemCaixa,
      variacao: variacao(r.faturamento, anterior),
      qtdVendas: r.qtdVendas,
      ticketMedio: r.ticketMedio,
    };
  });

  const soma = (k: "faturamento" | "taxas" | "liquido" | "saidas" | "caixaGerado" | "qtdVendas") =>
    linhas.reduce((s, l) => s + l[k], 0);
  const total = {
    faturamento: soma("faturamento"),
    taxas: soma("taxas"),
    liquido: soma("liquido"),
    saidas: soma("saidas"),
    caixaGerado: soma("caixaGerado"),
    qtdVendas: soma("qtdVendas"),
    margem: null as number | null,
  };
  total.margem = div(total.caixaGerado, total.faturamento);

  const comFat = linhas.filter((l) => l.faturamento > 0).length;
  const comSaida = linhas.filter((l) => l.saidas > 0).length;

  const melhorDiaAno = meses.reduce<{ data: string; valor: number } | null>(
    (m, r) => (r.melhorDia && (!m || r.melhorDia.valor > m.valor) ? r.melhorDia : m),
    null
  );
  const diaMaiorSaidaAno = meses.reduce<{ data: string; valor: number } | null>(
    (m, r) => (r.diaMaisSaidas && (!m || r.diaMaisSaidas.valor > m.valor) ? r.diaMaisSaidas : m),
    null
  );
  const porDiaSemanaAno = DIAS_SEMANA.map((nome, i) => ({ nome, total: meses.reduce((s, r) => s + r.porDiaSemana[i].total, 0) }));
  const topSemana = porDiaSemanaAno.reduce((m, d) => (d.total > m.total ? d : m), porDiaSemanaAno[0]);

  // Meta do ano = meta mensal × meses já iniciados (o ano corrente ainda não terminou).
  const mesesDaMeta = ano < hoje.getFullYear() ? 12 : ano === hoje.getFullYear() ? hoje.getMonth() + 1 : 0;
  const metaAno = metaMensal * mesesDaMeta;

  return {
    ano,
    linhas,
    meses,
    total,
    mediaFaturamento: comFat ? total.faturamento / comFat : 0,
    mediaSaidas: comSaida ? total.saidas / comSaida : 0,
    melhorMes: maiorPor(linhas, (l) => l.faturamento),
    mesMaisEficiente: maiorPor(linhas, (l) => (l.faturamento > 0 ? l.margem : null)),
    maiorTicket: maiorPor(linhas, (l) => l.ticketMedio),
    mesMaisVendas: maiorPor(linhas, (l) => l.qtdVendas),
    mesMaisSaidas: maiorPor(linhas, (l) => l.saidas),
    ticketMedioAno: div(total.faturamento, total.qtdVendas),
    mesesPositivos: linhas.filter((l) => l.caixaGerado > 0).length,
    mesesComMovimento: linhas.filter((l) => l.faturamento > 0 || l.saidas > 0).length,
    melhorDiaAno,
    diaMaiorSaidaAno,
    porDiaSemanaAno,
    melhorDiaSemanaAno: topSemana.total > 0 ? topSemana.nome : null,
    metaAno,
    pctMetaAno: metaAno > 0 ? total.faturamento / metaAno : null,
  };
}
