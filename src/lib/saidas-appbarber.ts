// Converte as comissões dos barbeiros (buscadas no AppBarber) em Saídas
// automáticas, pra que DRE e Fluxo de Caixa contabilizem comissão sem o
// dono precisar digitar nada.
//
// Regra de competência: a comissão "pesa" no dia da venda (dataAgendamento),
// não no dia em que a barbearia paga o barbeiro. Isso deixa o DRE mensal
// batendo com a receita. Se o cliente paga comissão em bloco (quinzenal/
// mensal), ele ainda pode cadastrar o "pagamento real" como saída manual
// nessa data — o DRE já tem a competência, basta não contabilizar duas vezes.
import type { ComissaoDetalhe } from "./types";
import type { Saida } from "./financeiro";
import { paraIso } from "./entradas-appbarber";

/**
 * Agrupa comissões por dia e devolve uma saída por dia, sob a categoria
 * "Despesa Comercial → Comissões de vendedores" (bate com o DRE_BUCKET).
 */
export function comissoesParaSaidas(comissoes: ComissaoDetalhe[]): Saida[] {
  const validas = comissoes.filter((c) => paraIso(c.dataAgendamento) && c.totalLiq > 0);
  if (validas.length === 0) return [];

  const grupos = new Map<string, { data: string; total: number; qtd: number; profs: Set<string> }>();
  for (const c of validas) {
    const data = paraIso(c.dataAgendamento);
    const g = grupos.get(data) || { data, total: 0, qtd: 0, profs: new Set<string>() };
    g.total += c.totalLiq;
    g.qtd += 1;
    if (c.profissional) g.profs.add(c.profissional);
    grupos.set(data, g);
  }

  return [...grupos.values()]
    .sort((a, b) => b.data.localeCompare(a.data))
    .map((g) => {
      const quemFoi =
        g.profs.size === 0
          ? ""
          : g.profs.size === 1
            ? ` — ${[...g.profs][0]}`
            : ` — ${g.profs.size} profissionais`;
      return {
        id: `ab-com:${g.data}`,
        tipo: "saida" as const,
        dataVencimento: g.data,
        dataPagamento: g.data,
        descricao: `Comissões do dia${quemFoi} (${g.qtd} ${g.qtd === 1 ? "atendimento" : "atendimentos"})`,
        categoria: "Despesa Comercial",
        tipoSaida: "Comissões de vendedores",
        valorConta: Math.round(g.total * 100) / 100,
        juros: 0,
        forma: "",
        conta: "",
        responsavel: "Empresa",
        impacto: "Essencial",
        geraReceita: true,
        parcela: "",
      };
    });
}

/** Saídas vindas do AppBarber não podem ser editadas nem removidas à mão. */
export const ehSaidaAutomatica = (id: string) => id.startsWith("ab-com:");
