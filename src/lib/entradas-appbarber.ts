// Converte as comandas do AppBarber em Entradas do módulo financeiro, para que
// Fluxo de Caixa, DRE e Lançamentos mostrem a receita real sem digitação.
//
// Três modos, porque o nível de detalhe certo depende de como o cliente usa:
//   "dia"          — uma linha por dia (bate com o extrato bancário)
//   "comanda"      — uma linha por venda (fiel, porém longo)
//   "dia-separado" — duas linhas por dia, serviço e produto (alimenta o DRE)
import type { ComandaDetalhe } from "./types";
import { CONFIG_PADRAO, normalizarForma, taxaPorForma, type ConfigFinanceira, type Entrada } from "./financeiro";

type ConfigTaxas = Pick<ConfigFinanceira, "taxaDebito" | "taxaCredito" | "taxaPix">;

export type ModoEntradas = "dia" | "comanda" | "dia-separado";

export const MODOS: { valor: ModoEntradas; rotulo: string; ajuda: string }[] = [
  { valor: "dia", rotulo: "Resumo por dia", ajuda: "Uma linha por dia com o total vendido." },
  { valor: "comanda", rotulo: "Por comanda", ajuda: "Uma linha para cada venda, com o nome do cliente." },
  { valor: "dia-separado", rotulo: "Dia, separando produto", ajuda: "Duas linhas por dia: serviços e produtos." },
];

export const MODO_PADRAO: ModoEntradas = "dia";

/**
 * Aceita "dd/mm/aaaa", "dd/mm/aaaa hh:mm" e "aaaa-mm-dd" (o AppBarber não é
 * consistente entre telas). Devolve "aaaa-mm-dd" ou "" se não reconhecer.
 */
export function paraIso(bruto: string): string {
  const s = (bruto || "").trim();
  if (!s) return "";
  const br = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (br) return `${br[3]}-${br[2]}-${br[1]}`;
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  return "";
}

function normalizar(s: string): string {
  return (s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Decide se a comanda é venda de produto comparando a descrição com o catálogo
 * do estoque. Sem catálogo, tudo conta como serviço — é o caso mais comum numa
 * barbearia e não inventa receita de produto que não existe.
 */
export function ehProduto(descricao: string, nomesProdutos: Set<string>): boolean {
  if (!nomesProdutos.size) return false;
  const d = normalizar(descricao);
  if (!d) return false;
  if (nomesProdutos.has(d)) return true;
  for (const nome of nomesProdutos) {
    if (nome.length >= 4 && d.includes(nome)) return true;
  }
  return false;
}

export function catalogoProdutos(produtos: { descricao: string }[]): Set<string> {
  return new Set(
    produtos.map((p) => normalizar(p.descricao)).filter((n) => n.length >= 3)
  );
}

/**
 * Taxa da maquininha da comanda. O AppBarber das lojas não registra taxa
 * (TotalBrutoReal vem igual ao TotalBruto), então, quando ele não informa,
 * a taxa é estimada pela forma de pagamento com os % configurados da loja.
 */
function taxaDa(c: ComandaDetalhe, taxas: ConfigTaxas): number {
  const informada = c.valorBruto - c.valorReal;
  if (informada > 0.009) return Math.round(informada * 100) / 100;
  return taxaPorForma(c.tipoPagamento, c.valorBruto, taxas);
}

function entradaBase(id: string, data: string): Omit<Entrada, "item" | "cliente" | "descricao" | "valorCobranca" | "taxa" | "forma" | "categoria"> {
  return { id, tipo: "entrada", data, canal: "AppBarber", conta: "" };
}

/** Converte as comandas em Entradas conforme o modo escolhido. */
export function comandasParaEntradas(
  comandas: ComandaDetalhe[],
  modo: ModoEntradas,
  nomesProdutos: Set<string> = new Set(),
  taxas: ConfigTaxas = CONFIG_PADRAO
): Entrada[] {
  const validas = comandas.filter((c) => paraIso(c.dataCadastro) && c.valorBruto > 0);

  if (modo === "comanda") {
    return validas.map((c, i) => ({
      ...entradaBase(`ab:${c.comCodigo || i}`, paraIso(c.dataCadastro)),
      categoria: ehProduto(c.descricao, nomesProdutos) ? "Produtos" : "Serviço",
      item: c.descricao || "Venda",
      cliente: c.cliente || "",
      descricao: c.descricao || "",
      valorCobranca: c.valorBruto,
      taxa: taxaDa(c, taxas),
      forma: normalizarForma(c.tipoPagamento),
    }));
  }

  const separa = modo === "dia-separado";
  // chave = data, ou data + tipo quando o modo separa serviço de produto
  const grupos = new Map<string, { data: string; produto: boolean; bruto: number; taxa: number; qtd: number }>();

  for (const c of validas) {
    const data = paraIso(c.dataCadastro);
    const produto = separa && ehProduto(c.descricao, nomesProdutos);
    const chave = separa ? `${data}|${produto ? "p" : "s"}` : data;
    const g = grupos.get(chave) || { data, produto, bruto: 0, taxa: 0, qtd: 0 };
    g.bruto += c.valorBruto;
    g.taxa += taxaDa(c, taxas);
    g.qtd += 1;
    grupos.set(chave, g);
  }

  return [...grupos.entries()]
    .sort((a, b) => b[1].data.localeCompare(a[1].data))
    .map(([chave, g]) => {
      const rotulo = separa ? (g.produto ? "Produtos" : "Serviços") : "Vendas";
      return {
        ...entradaBase(`ab:${chave}`, g.data),
        categoria: separa && g.produto ? "Produtos" : "Serviço",
        item: `${rotulo} do dia`,
        cliente: "",
        descricao: `${rotulo} do dia — ${g.qtd} ${g.qtd === 1 ? "comanda" : "comandas"}`,
        valorCobranca: g.bruto,
        taxa: Math.round(g.taxa * 100) / 100,
        forma: "",
      };
    });
}

/** Entradas vindas do AppBarber não podem ser editadas nem removidas à mão. */
export const ehAutomatica = (id: string) => id.startsWith("ab:");
