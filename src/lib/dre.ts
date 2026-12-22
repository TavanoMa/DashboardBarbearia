// DRE — Demonstração do Resultado, na estrutura do DRE COMPARATIVO da planilha
// do cliente, com duas correções propositais em relação a ela:
//   1. A planilha mostra "Taxas Máquina (Venda)" e "Retiradas (Dono)" como
//      linhas, mas não as soma nos totais (o SUM dela para antes da linha).
//      Aqui a taxa de máquina entra nas Despesas Comerciais e as retiradas
//      ficam fora do resultado, como saída de caixa "abaixo da linha".
//   2. A planilha põe Despesas Financeiras antes do EBITDA; aqui elas vêm
//      depois, como manda o conceito (EBITDA é antes de juros).
// Percentuais sobre a Receita Bruta, como na planilha.
import {
  isoDate,
  somarPor,
  valorPago,
  type Entrada,
  type Lancamento,
  type Saida,
} from "./financeiro";

export type Bucket =
  | "deducao"
  | "custo"
  | "despesa_fixa"
  | "despesa_variavel"
  | "despesa_admin"
  | "despesa_comercial"
  | "despesa_financeira"
  | "depreciacao"
  | "provisoes"
  | "capex"
  | "retirada";

/** Categoria da saída (TABELA AUXILIAR) → bloco do DRE. */
export const DRE_BUCKET: Record<string, Bucket> = {
  "Despesa Tributária": "deducao",
  "Custo Operacional": "custo",
  "Despesa Fixa": "despesa_fixa",
  "Despesa Variável": "despesa_variavel",
  "Despesa Administrativa": "despesa_admin",
  "Despesa Comercial": "despesa_comercial",
  "Despesa Financeira": "despesa_financeira",
  "Depreciação": "depreciacao",
  "Provisões": "provisoes",
  "Investimento (CAPEX)": "capex",
  "Retirada": "retirada",
};

export const TAXAS_MAQUINA = "Taxas Máquina (Venda)";

export type ChaveLinha =
  | "receita_bruta"
  | "deducoes"
  | "receita_liquida"
  | "custos"
  | "lucro_bruto"
  | "despesas_fixas"
  | "despesas_variaveis"
  | "despesas_admin"
  | "despesas_comerciais"
  | "ebitda"
  | "despesas_financeiras"
  | "depreciacao_provisoes"
  | "lucro_liquido";

export interface LinhaDRE {
  chave: ChaveLinha;
  /** Rótulo [modo normal, Modo Barbearia]. */
  rotulo: readonly [string, string];
  /** Positivo para receita/resultados, negativo para deduções e despesas. */
  valor: number;
  sinal: "mais" | "menos" | "igual";
  /** Totais: Receita Bruta, Receita Líquida, Lucro Bruto, EBITDA, Lucro Líquido. */
  destaque?: boolean;
  /** Quebra por tipo (ex.: Aluguel, Internet) — sempre valores positivos. */
  itens: { nome: string; total: number }[];
}

export type Indicador = "Positivo" | "Negativo" | "Sem dados";

export interface Dre {
  receitaBruta: number;
  deducoes: number;
  receitaLiquida: number;
  custos: number;
  lucroBruto: number;
  despesasFixas: number;
  despesasVariaveis: number;
  despesasAdmin: number;
  despesasComerciais: number;
  taxasMaquina: number;
  despesasOperacionais: number;
  ebitda: number;
  despesasFinanceiras: number;
  depreciacao: number;
  provisoes: number;
  lucroLiquido: number;
  // Abaixo da linha — saem do caixa, mas não entram no resultado
  capex: number;
  retiradas: number;
  /** Margens em % sobre a Receita Bruta (0 quando não há receita). */
  margemBruta: number;
  margemOperacional: number;
  margemLiquida: number;
  indicador: Indicador;
  temDados: boolean;
  linhas: LinhaDRE[];
}

/** % de um valor sobre a Receita Bruta do mesmo DRE. */
export const pctReceita = (dre: Pick<Dre, "receitaBruta">, valor: number) =>
  dre.receitaBruta > 0 ? (Math.abs(valor) / dre.receitaBruta) * 100 : 0;

const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * DRE do período (datas inclusivas). Entradas pelo valor COBRADO (bruto);
 * saídas pelo valor pago (conta + juros), na data de pagamento.
 */
export function calcDRE(lancamentos: Lancamento[], inicioIso: string, fimIso: string): Dre {
  const entradas = lancamentos.filter(
    (l): l is Entrada => l.tipo === "entrada" && l.data >= inicioIso && l.data <= fimIso
  );
  const saidas = lancamentos.filter(
    (l): l is Saida => l.tipo === "saida" && l.dataPagamento >= inicioIso && l.dataPagamento <= fimIso
  );

  const doBucket = (b: Bucket) => saidas.filter((s) => DRE_BUCKET[s.categoria] === b);
  const soma = (b: Bucket) => r2(doBucket(b).reduce((acc, s) => acc + valorPago(s), 0));
  const itensDe = (...bs: Bucket[]) =>
    somarPor(
      saidas.filter((s) => bs.includes(DRE_BUCKET[s.categoria])),
      (s) => s.tipoSaida || s.categoria,
      valorPago
    )
      .map((i) => ({ nome: i.nome, total: r2(i.total) }))
      .filter((i) => i.total > 0);

  const receitaBruta = r2(entradas.reduce((s, e) => s + e.valorCobranca, 0));
  const taxasMaquina = r2(entradas.reduce((s, e) => s + e.taxa, 0));
  const deducoes = soma("deducao");
  const receitaLiquida = r2(receitaBruta - deducoes);
  const custos = soma("custo");
  const lucroBruto = r2(receitaLiquida - custos);
  const despesasFixas = soma("despesa_fixa");
  const despesasVariaveis = soma("despesa_variavel");
  const despesasAdmin = soma("despesa_admin");
  const despesasComerciais = r2(soma("despesa_comercial") + taxasMaquina);
  const despesasOperacionais = r2(despesasFixas + despesasVariaveis + despesasAdmin + despesasComerciais);
  const ebitda = r2(lucroBruto - despesasOperacionais);
  const despesasFinanceiras = soma("despesa_financeira");
  const depreciacao = soma("depreciacao");
  const provisoes = soma("provisoes");
  const lucroLiquido = r2(ebitda - despesasFinanceiras - depreciacao - provisoes);
  const capex = soma("capex");
  const retiradas = soma("retirada");

  const itensReceita = somarPor(entradas, (e) => e.categoria || "Outros", (e) => e.valorCobranca)
    .map((i) => ({ nome: i.nome, total: r2(i.total) }))
    .filter((i) => i.total > 0);
  const itensComerciais = [...itensDe("despesa_comercial")];
  if (taxasMaquina > 0) itensComerciais.push({ nome: TAXAS_MAQUINA, total: taxasMaquina });
  itensComerciais.sort((a, b) => b.total - a.total);

  const linhas: LinhaDRE[] = [
    { chave: "receita_bruta", rotulo: ["Receita Bruta", "Entrou (sem tirar nada)"], valor: receitaBruta, sinal: "mais", destaque: true, itens: itensReceita },
    { chave: "deducoes", rotulo: ["(−) Deduções da receita (impostos)", "(−) Impostos sobre o que vendeu"], valor: -deducoes, sinal: "menos", itens: itensDe("deducao") },
    { chave: "receita_liquida", rotulo: ["(=) Receita Líquida", "(=) Entrou de verdade"], valor: receitaLiquida, sinal: "igual", destaque: true, itens: [] },
    { chave: "custos", rotulo: ["(−) Custos Operacionais", "(−) Custos do dia a dia"], valor: -custos, sinal: "menos", itens: itensDe("custo") },
    { chave: "lucro_bruto", rotulo: ["(=) Lucro Bruto", "(=) Sobrou dos custos"], valor: lucroBruto, sinal: "igual", destaque: true, itens: [] },
    { chave: "despesas_fixas", rotulo: ["(−) Despesas Fixas", "(−) Contas fixas"], valor: -despesasFixas, sinal: "menos", itens: itensDe("despesa_fixa") },
    { chave: "despesas_variaveis", rotulo: ["(−) Despesas Variáveis", "(−) Contas que variam"], valor: -despesasVariaveis, sinal: "menos", itens: itensDe("despesa_variavel") },
    { chave: "despesas_admin", rotulo: ["(−) Despesas Administrativas", "(−) Administração"], valor: -despesasAdmin, sinal: "menos", itens: itensDe("despesa_admin") },
    { chave: "despesas_comerciais", rotulo: ["(−) Despesas Comerciais", "(−) Comissões, maquininha e marketing"], valor: -despesasComerciais, sinal: "menos", itens: itensComerciais },
    { chave: "ebitda", rotulo: ["(=) Resultado Operacional (EBITDA)", "(=) Sobrou da operação"], valor: ebitda, sinal: "igual", destaque: true, itens: [] },
    { chave: "despesas_financeiras", rotulo: ["(−) Despesas Financeiras", "(−) Juros e bancos"], valor: -despesasFinanceiras, sinal: "menos", itens: itensDe("despesa_financeira") },
    { chave: "depreciacao_provisoes", rotulo: ["(−) Depreciação e Provisões", "(−) Desgaste e reservas"], valor: -r2(depreciacao + provisoes), sinal: "menos", itens: itensDe("depreciacao", "provisoes") },
    { chave: "lucro_liquido", rotulo: ["(=) Lucro Líquido", "(=) Sobrou no fim"], valor: lucroLiquido, sinal: "igual", destaque: true, itens: [] },
  ];

  const temDados = entradas.length > 0 || saidas.length > 0;
  const pct = (n: number) => (receitaBruta > 0 ? (n / receitaBruta) * 100 : 0);

  return {
    receitaBruta, deducoes, receitaLiquida, custos, lucroBruto,
    despesasFixas, despesasVariaveis, despesasAdmin, despesasComerciais, taxasMaquina,
    despesasOperacionais, ebitda, despesasFinanceiras, depreciacao, provisoes, lucroLiquido,
    capex, retiradas,
    margemBruta: pct(lucroBruto),
    margemOperacional: pct(ebitda),
    margemLiquida: pct(lucroLiquido),
    indicador: !temDados ? "Sem dados" : lucroLiquido > 0 ? "Positivo" : "Negativo",
    temDados,
    linhas,
  };
}

/** DRE de cada mês do ano (Jan–Dez) e a soma do ano. */
export function calcDREAnual(lancamentos: Lancamento[], ano: number): { meses: Dre[]; total: Dre } {
  const meses = Array.from({ length: 12 }, (_, m) =>
    calcDRE(lancamentos, isoDate(new Date(ano, m, 1)), isoDate(new Date(ano, m + 1, 0)))
  );
  const total = calcDRE(lancamentos, `${ano}-01-01`, `${ano}-12-31`);
  return { meses, total };
}
