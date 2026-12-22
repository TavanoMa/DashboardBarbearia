// Regras únicas dos indicadores. Toda página usa estas funções, para que o
// mesmo número apareça igual no Dashboard, Dia, Visão Geral, Comparar Lojas,
// Financeiro, Profissionais e Clientes.
//
// FATURAMENTO = comandas do AppBarber (dinheiro que entrou: serviços +
//   produtos). É a mesma base do Fluxo de Caixa / DRE / Lançamentos.
//   Valores da agenda (agendamentos "Realizado") NÃO são faturamento: aparecem
//   como "Serviços realizados (agenda)" — só serviço, pelo preço de tabela.
// TICKET MÉDIO = faturamento ÷ nº de comandas (comandas distintas).
// CANCELADOS = agendamentos com status "Cancelado" (sem horários bloqueados).
// CLIENTES ÚNICOS = códigos de cliente distintos na agenda, ignorando
//   "Sem Cadastro", em qualquer status (mesma regra do Dashboard).
// CLIENTE RECORRENTE = 2 ou mais atendimentos realizados no período.
import type { Agendamento, ComandaDetalhe, FormaPagamentoResumo } from "./types";

export const ROTULO_AGENDA = "Serviços realizados (agenda)";
export const VISITAS_RECORRENTE = 2;

interface DadosComandas {
  comandas?: ComandaDetalhe[];
  formasPagamento?: FormaPagamentoResumo[];
}

export function faturamentoComandas(fin: DadosComandas | null | undefined): number {
  const comandas = fin?.comandas ?? [];
  if (comandas.length > 0) return comandas.reduce((s, c) => s + c.valorBruto, 0);
  return (fin?.formasPagamento ?? []).reduce((s, f) => s + f.totalBruto, 0);
}

/** Uma comanda paga em duas formas aparece em duas linhas: conta uma vez só. */
export function qtdComandas(comandas: ComandaDetalhe[] | undefined): number {
  const lista = comandas ?? [];
  const codigos = new Set(lista.map((c, i) => c.comCodigo || `linha-${i}`));
  return codigos.size;
}

export function ticketMedioComandas(fin: DadosComandas | null | undefined): number {
  const n = qtdComandas(fin?.comandas);
  return n > 0 ? faturamentoComandas(fin) / n : 0;
}

/** Total por forma de pagamento, somando as comandas (mesma base do faturamento). */
export function formasDasComandas(fin: DadosComandas | null | undefined): { forma: string; total: number; qty: number }[] {
  const comandas = fin?.comandas ?? [];
  if (comandas.length === 0) {
    return (fin?.formasPagamento ?? [])
      .map((f) => ({ forma: f.tipoPagamento, total: f.totalBruto, qty: 0 }))
      .sort((a, b) => b.total - a.total);
  }
  const mapa = new Map<string, { total: number; qty: number }>();
  for (const c of comandas) {
    const forma = c.tipoPagamento || "Não informado";
    const e = mapa.get(forma) ?? { total: 0, qty: 0 };
    e.total += c.valorBruto;
    e.qty++;
    mapa.set(forma, e);
  }
  return Array.from(mapa, ([forma, v]) => ({ forma, ...v })).sort((a, b) => b.total - a.total);
}

const semBloqueio = (ags: Agendamento[]) => ags.filter((a) => a.servico !== "Bloqueado" && a.status !== "Bloqueado");

export function contarCancelados(ags: Agendamento[]): number {
  return semBloqueio(ags).filter((a) => a.status === "Cancelado").length;
}

export function contarAusentes(ags: Agendamento[]): number {
  return semBloqueio(ags).filter((a) => a.status === "Ausente").length;
}

export function clientesUnicos(ags: Agendamento[]): number {
  return new Set(
    semBloqueio(ags)
      .filter((a) => a.cliente !== "Sem Cadastro" && a.codCliente)
      .map((a) => a.codCliente)
  ).size;
}
