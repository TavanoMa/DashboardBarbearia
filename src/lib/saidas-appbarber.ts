// Comissão dos barbeiros como Saída automática, para DRE e Fluxo de Caixa
// contarem essa despesa sem o dono digitar nada.
//
// As lojas não usam o módulo de comissões do AppBarber (o relatório volta
// vazio em qualquer período), então a comissão é calculada aqui: valor de cada
// atendimento realizado × % do profissional (configurável em Comissões).
//
// Competência: a comissão pesa no dia do atendimento, não no dia em que o
// barbeiro recebe — assim o DRE do mês bate com a receita do mês.
import type { AtendimentoRealizado } from "./types";
import { pctComissao, type ConfigFinanceira, type Saida } from "./financeiro";

export interface ComissaoCalculada {
  profissional: string;
  atendimentos: number;
  faturado: number;
  pct: number;
  comissao: number;
}

const centavos = (n: number) => Math.round(n * 100) / 100;

/** Comissão por profissional num conjunto de atendimentos. */
export function comissaoPorProfissional(
  atendimentos: AtendimentoRealizado[],
  config: Pick<ConfigFinanceira, "comissaoPct" | "comissaoPadrao">
): ComissaoCalculada[] {
  const mapa = new Map<string, { atendimentos: number; faturado: number }>();
  for (const a of atendimentos) {
    if (!a.profissional || a.valor <= 0) continue;
    const g = mapa.get(a.profissional) || { atendimentos: 0, faturado: 0 };
    g.atendimentos += 1;
    g.faturado += a.valor;
    mapa.set(a.profissional, g);
  }
  return [...mapa.entries()]
    .map(([profissional, g]) => {
      const pct = pctComissao(config, profissional);
      return { profissional, atendimentos: g.atendimentos, faturado: centavos(g.faturado), pct, comissao: centavos((g.faturado * pct) / 100) };
    })
    .sort((a, b) => b.comissao - a.comissao);
}

/** Uma saída por dia: "Despesa Comercial → Comissões de vendedores". */
export function atendimentosParaSaidas(
  atendimentos: AtendimentoRealizado[],
  config: Pick<ConfigFinanceira, "comissaoPct" | "comissaoPadrao">
): Saida[] {
  const porDia = new Map<string, AtendimentoRealizado[]>();
  for (const a of atendimentos) {
    if (!a.data || a.valor <= 0) continue;
    const lista = porDia.get(a.data) || [];
    lista.push(a);
    porDia.set(a.data, lista);
  }

  return [...porDia.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([data, lista]) => {
      const porProf = comissaoPorProfissional(lista, config);
      const total = centavos(porProf.reduce((s, p) => s + p.comissao, 0));
      const quem = porProf.length === 1 ? porProf[0].profissional : `${porProf.length} profissionais`;
      return {
        id: `ab-com:${data}`,
        tipo: "saida" as const,
        dataVencimento: data,
        dataPagamento: data,
        descricao: `Comissões do dia — ${quem} (${lista.length} ${lista.length === 1 ? "atendimento" : "atendimentos"})`,
        categoria: "Despesa Comercial",
        tipoSaida: "Comissões de vendedores",
        valorConta: total,
        juros: 0,
        forma: "",
        conta: "",
        responsavel: "Empresa",
        impacto: "Essencial",
        geraReceita: true,
        parcela: "",
      };
    })
    .filter((s) => s.valorConta > 0);
}

/** Saídas vindas do AppBarber não podem ser editadas nem removidas à mão. */
export const ehSaidaAutomatica = (id: string) => id.startsWith("ab-com:");
