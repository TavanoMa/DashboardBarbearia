// Aba ESTRUTURA da planilha: custos fixos por setor, cadastro de dívidas e
// saúde financeira (ponto de equilíbrio, margem de segurança, situação).
import { isoDate, valorPago, type Lancamento } from "./financeiro";

export const SETORES = [
  "Administrativo",
  "Operacional",
  "Comercial",
  "Financeiro",
  "Pessoal / Sócios",
  "Logística",
  "TI / Sistemas",
] as const;

export const CATEGORIAS_CUSTO = [
  "Aluguel e imóvel (aluguel, condomínio, IPTU)",
  "Funcionários (salários, encargos, benefícios)",
  "Contas de consumo (luz, água, internet, telefone)",
  "Serviços contratados (contador, limpeza, segurança)",
  "Sistemas e assinaturas",
  "Marketing e divulgação",
  "Impostos e taxas fixas",
  "Banco e tarifas",
  "Veículos e combustível",
  "Manutenção e consertos",
  "Retirada dos sócios (pró-labore)",
  "Outros",
] as const;

export const SUBCATEGORIAS_CUSTO = [
  "Aluguel",
  "Condomínio",
  "IPTU",
  "Energia",
  "Água",
  "Internet",
  "Telefone",
  "Salários",
  "Encargos (INSS/FGTS)",
  "Pró-labore",
  "Vale-transporte",
  "Vale-refeição",
  "Contabilidade",
  "Sistema / Software",
  "Tráfego pago",
  "Agência de marketing",
  "Seguro",
  "Simples Nacional / DAS",
  "Tarifas bancárias",
  "Combustível",
  "Manutenção de equipamentos",
  "Limpeza",
  "Outros",
] as const;

export const CATEGORIAS_DIVIDA = [
  "Empréstimo no banco (capital de giro, Pronampe)",
  "Financiamento (máquinas, veículos, imóvel)",
  "Cartão de crédito (fatura parcelada ou atrasada)",
  "Cheque especial / limite da conta",
  "Fornecedores e estoque (compras a prazo)",
  "Impostos atrasados ou parcelados (Simples, INSS, FGTS)",
  "Dívidas trabalhistas (rescisões, acordos)",
  "Aluguel e contas atrasadas",
  "Empréstimo de sócio, familiar ou amigo",
  "Outros",
] as const;

export const SUBCATEGORIAS_DIVIDA = [
  "Capital de giro",
  "Pronampe",
  "Financiamento de equipamento",
  "Financiamento de veículo",
  "Compra de estoque",
  "Peças / Mercadorias",
  "Simples Nacional",
  "Parcelamento federal",
  "ICMS",
  "INSS / FGTS",
  "Rescisão",
  "Fatura de cartão",
  "Outros",
] as const;

export const FORMAS_CUSTO = ["Pix", "Boleto", "Débito automático", "Cartão de crédito", "Dinheiro", "Transferência", "Outros"] as const;

export interface CustoFixo {
  id: string;
  setor: string;
  descricao: string;
  categoria: string;
  subcategoria: string;
  valorMensal: number;
  diaVencimento: number | null;
  forma: string;
  observacao: string;
}

export interface Divida {
  id: string;
  credor: string;
  categoria: string;
  subcategoria: string;
  dataInicio: string; // yyyy-mm-dd
  valorTotal: number;
  parcelas: number;
  parcelasPagas: number;
  valorParcela: number;
  jurosMes: number; // % a.m. (2 = 2%)
  observacao: string;
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : Number(v) || 0);
const txt = (v: unknown) => (typeof v === "string" ? v : "");

/** Lê os itens guardados no servidor tolerando campos faltando. */
export function lerCustos(itens: { id: string }[]): CustoFixo[] {
  return itens.map((i) => {
    const r = i as Partial<Record<keyof CustoFixo, unknown>>;
    const dia = num(r.diaVencimento);
    return {
      id: i.id,
      setor: txt(r.setor) || "Administrativo",
      descricao: txt(r.descricao),
      categoria: txt(r.categoria),
      subcategoria: txt(r.subcategoria),
      valorMensal: Math.max(0, num(r.valorMensal)),
      diaVencimento: dia >= 1 && dia <= 31 ? Math.round(dia) : null,
      forma: txt(r.forma),
      observacao: txt(r.observacao),
    };
  });
}

export function lerDividas(itens: { id: string }[]): Divida[] {
  return itens.map((i) => {
    const r = i as Partial<Record<keyof Divida, unknown>>;
    return {
      id: i.id,
      credor: txt(r.credor),
      categoria: txt(r.categoria),
      subcategoria: txt(r.subcategoria),
      dataInicio: txt(r.dataInicio),
      valorTotal: Math.max(0, num(r.valorTotal)),
      parcelas: Math.max(0, Math.round(num(r.parcelas))),
      parcelasPagas: Math.max(0, Math.round(num(r.parcelasPagas))),
      valorParcela: Math.max(0, num(r.valorParcela)),
      jurosMes: Math.max(0, num(r.jurosMes)),
      observacao: txt(r.observacao),
    };
  });
}

// ---------------------------------------------------------------------------
// Custos fixos
// ---------------------------------------------------------------------------

export function resumoPorSetor(custos: CustoFixo[]) {
  const total = custos.reduce((s, c) => s + c.valorMensal, 0);
  const setores = [...new Set([...SETORES, ...custos.map((c) => c.setor)])];
  const linhas = setores
    .map((setor) => {
      const valor = custos.filter((c) => c.setor === setor).reduce((s, c) => s + c.valorMensal, 0);
      return { setor, valor, pct: total ? valor / total : null };
    })
    .filter((l) => l.valor > 0);
  return { total, linhas };
}

// ---------------------------------------------------------------------------
// Dívidas
// ---------------------------------------------------------------------------

export interface DividaCalculada extends Divida {
  totalPago: number;
  saldo: number;
  pctQuitado: number | null;
  parcelasRestantes: number | null;
  /** "mm/aaaa", "Quitada" ou "" quando não dá para prever. */
  quitacao: string;
}

const mmAaaa = (d: Date) => `${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;

/** Mesmas contas das colunas J–N do CADASTRO DE DÍVIDAS da planilha. */
export function calcDivida(d: Divida, hoje: Date): DividaCalculada {
  // Sem valor total informado, vale nº de parcelas × valor da parcela.
  const valorTotal = d.valorTotal > 0 ? d.valorTotal : d.parcelas * d.valorParcela;
  const totalPago = Math.min(valorTotal, d.parcelasPagas * d.valorParcela);
  const saldo = Math.max(0, valorTotal - totalPago);
  const parcelasRestantes = d.valorParcela > 0 ? Math.ceil(saldo / d.valorParcela - 1e-9) : null;
  const quitacao =
    saldo === 0 ? "Quitada" : parcelasRestantes === null ? "" : mmAaaa(new Date(hoje.getFullYear(), hoje.getMonth() + parcelasRestantes, 1));
  return {
    ...d,
    valorTotal,
    totalPago,
    saldo,
    pctQuitado: valorTotal > 0 ? totalPago / valorTotal : null,
    parcelasRestantes,
    quitacao,
  };
}

export function resumoDividas(dividas: Divida[], hoje: Date) {
  const lista = dividas.map((d) => calcDivida(d, hoje));
  const ativas = lista.filter((d) => d.saldo > 0);
  const valorTotal = lista.reduce((s, d) => s + d.valorTotal, 0);
  const totalPago = lista.reduce((s, d) => s + d.totalPago, 0);
  const restantes = ativas.map((d) => d.parcelasRestantes).filter((n): n is number => n !== null);
  const porCategoria = [...new Set(ativas.map((d) => d.categoria || "Outros"))]
    .map((categoria) => ({
      categoria,
      saldo: ativas.filter((d) => (d.categoria || "Outros") === categoria).reduce((s, d) => s + d.saldo, 0),
    }))
    .sort((a, b) => b.saldo - a.saldo);
  const saldo = lista.reduce((s, d) => s + d.saldo, 0);
  return {
    lista,
    valorTotal,
    totalPago,
    saldo,
    pctQuitado: valorTotal > 0 ? totalPago / valorTotal : null,
    // H72: soma das parcelas só das dívidas ainda em aberto.
    parcelasMes: ativas.reduce((s, d) => s + d.valorParcela, 0),
    ativas: ativas.length,
    mesesParaQuitar: restantes.length ? Math.max(...restantes) : null,
    porCategoria: porCategoria.map((c) => ({ ...c, pct: saldo ? c.saldo / saldo : null })),
  };
}

// ---------------------------------------------------------------------------
// Saúde financeira
// ---------------------------------------------------------------------------

/** Saídas que crescem junto com as vendas (peças, comissão, impostos). */
const CATEGORIAS_VARIAVEIS = ["Custo Operacional", "Despesa Variável", "Despesa Tributária"];
const TIPOS_VARIAVEIS = ["Comissões de vendedores", "Taxas de antecipação de recebíveis"];

export const ehCustoVariavel = (categoria: string, tipo: string) =>
  CATEGORIAS_VARIAVEIS.includes(categoria) || TIPOS_VARIAVEIS.includes(tipo);

export interface BaseMes {
  nome: string;
  faturamento: number;
  custoVariavel: number;
}

/**
 * Faturamento e custo variável (taxas da maquininha + comissões, peças,
 * impostos) dos últimos 3 meses fechados com venda. Sem mês fechado, usa o atual.
 */
export function baseUltimosMeses(lancamentos: Lancamento[], hoje: Date, nomes: string[]): BaseMes[] {
  const mes = (offset: number): BaseMes => {
    const ini = isoDate(new Date(hoje.getFullYear(), hoje.getMonth() + offset, 1));
    const fim = isoDate(new Date(hoje.getFullYear(), hoje.getMonth() + offset + 1, 0));
    let faturamento = 0;
    let custoVariavel = 0;
    for (const l of lancamentos) {
      if (l.tipo === "entrada") {
        if (l.data < ini || l.data > fim) continue;
        faturamento += l.valorCobranca;
        custoVariavel += l.taxa;
      } else if (l.dataPagamento >= ini && l.dataPagamento <= fim && ehCustoVariavel(l.categoria, l.tipoSaida)) {
        custoVariavel += valorPago(l);
      }
    }
    const d = new Date(hoje.getFullYear(), hoje.getMonth() + offset, 1);
    return { nome: `${nomes[d.getMonth()]} ${d.getFullYear()}`, faturamento, custoVariavel };
  };
  const fechados: BaseMes[] = [];
  for (let o = -1; o >= -12 && fechados.length < 3; o--) {
    const m = mes(o);
    if (m.faturamento > 0) fechados.push(m);
  }
  if (fechados.length) return fechados;
  const atual = mes(0);
  return atual.faturamento > 0 ? [atual] : [];
}

export type Situacao = "SAUDÁVEL" | "APERTADO" | "ATENÇÃO" | "CRÍTICO" | "SEM DADOS";

export interface Saude {
  faturamentoMedio: number;
  pctCustoVariavel: number | null;
  custosFixos: number;
  parcelas: number;
  compromisso: number;
  margemContribuicao: number | null;
  pontoEquilibrio: number | null;
  pontoEquilibrioDividas: number | null;
  margemSeguranca: number | null;
  margemSegurancaPct: number | null;
  resultadoEstimado: number | null;
  pesoParcelas: number | null;
  saldoDividas: number;
  dividaEmMeses: number | null;
  situacao: Situacao;
  explicacao: string;
}

/** Quadro "2. SAÚDE FINANCEIRA" da planilha (células M18–M32). */
export function calcSaude(base: BaseMes[], custosFixos: number, parcelas: number, saldoDividas: number): Saude {
  const fat = base.reduce((s, m) => s + m.faturamento, 0);
  const cv = base.reduce((s, m) => s + m.custoVariavel, 0);
  const faturamentoMedio = base.length ? fat / base.length : 0;
  const pctCustoVariavel = fat > 0 ? cv / fat : null;
  const compromisso = custosFixos + parcelas;
  const margemContribuicao = pctCustoVariavel === null ? null : 1 - pctCustoVariavel;
  const mc = margemContribuicao !== null && margemContribuicao > 0 ? margemContribuicao : null;
  const pontoEquilibrio = mc ? custosFixos / mc : null;
  const pontoEquilibrioDividas = mc ? compromisso / mc : null;
  const margemSeguranca =
    faturamentoMedio > 0 && pontoEquilibrioDividas !== null ? faturamentoMedio - pontoEquilibrioDividas : null;
  const margemSegurancaPct = margemSeguranca !== null ? margemSeguranca / faturamentoMedio : null;

  let situacao: Situacao;
  let explicacao: string;
  if (faturamentoMedio <= 0 || pctCustoVariavel === null) {
    situacao = "SEM DADOS";
    explicacao = "Ainda não há faturamento suficiente para calcular.";
  } else if (custosFixos <= 0) {
    situacao = "SEM DADOS";
    explicacao = "Cadastre os custos fixos para calcular o ponto de equilíbrio.";
  } else if (pontoEquilibrio === null || faturamentoMedio < pontoEquilibrio) {
    situacao = "CRÍTICO";
    explicacao = "O faturamento não cobre os custos fixos.";
  } else if (pontoEquilibrioDividas !== null && faturamentoMedio < pontoEquilibrioDividas) {
    situacao = "ATENÇÃO";
    explicacao = "Cobre os custos fixos, mas não as parcelas das dívidas.";
  } else if (margemSegurancaPct !== null && margemSegurancaPct < 0.2) {
    situacao = "APERTADO";
    explicacao = "Paga tudo, mas a folga está abaixo de 20%.";
  } else {
    situacao = "SAUDÁVEL";
    explicacao = "Paga custos fixos e dívidas com folga acima de 20%.";
  }

  return {
    faturamentoMedio,
    pctCustoVariavel,
    custosFixos,
    parcelas,
    compromisso,
    margemContribuicao,
    pontoEquilibrio,
    pontoEquilibrioDividas,
    margemSeguranca,
    margemSegurancaPct,
    resultadoEstimado: faturamentoMedio > 0 && margemContribuicao !== null ? faturamentoMedio * margemContribuicao - compromisso : null,
    pesoParcelas: faturamentoMedio > 0 ? parcelas / faturamentoMedio : null,
    saldoDividas,
    dividaEmMeses: faturamentoMedio > 0 ? Math.round((saldoDividas / faturamentoMedio) * 10) / 10 : null,
    situacao,
    explicacao,
  };
}
