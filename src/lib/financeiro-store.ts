// Persistência dos dados digitados no módulo financeiro (lançamentos, contas a
// pagar/receber, contas bancárias e configurações por loja).
//
// Produção: Vercel KV, um hash por coleção — gravar/remover um item não
// reescreve a lista inteira, então dois aparelhos salvando ao mesmo tempo não
// apagam o trabalho um do outro. Dev local sem KV: arquivo .financeiro.json.
import { existsSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";
import {
  CONFIG_PADRAO,
  type ConfigFinanceira,
  type ContaBancaria,
  type ContaPrevista,
  type Lancamento,
} from "./financeiro";

export type { ConfigFinanceira };

/** Coleções com tipo fixo + coleções livres usadas por páginas (ex.: Estrutura). */
export const COLECOES_EXTRAS = ["custosFixos", "dividas"] as const;
export const COLECOES = ["lancamentos", "contas", "contasBancarias", ...COLECOES_EXTRAS] as const;
export type Colecao = (typeof COLECOES)[number];
export type ColecaoExtra = (typeof COLECOES_EXTRAS)[number];

export interface DadosLoja {
  lancamentos: Lancamento[];
  contas: ContaPrevista[];
  contasBancarias: ContaBancaria[];
  extras: Record<ColecaoExtra, { id: string }[]>;
  config: ConfigFinanceira;
}

type ItemComId = { id: string };

const kvDisponivel = () => !!(process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN);
const chave = (loja: string, c: Colecao | "config") => `fin:${loja}:${c}`;

// --- Arquivo local (dev) ---------------------------------------------------

const ARQUIVO = join(process.cwd(), ".financeiro.json");
type Arquivo = Record<string, Record<string, unknown>>;

function lerArquivo(): Arquivo {
  if (!existsSync(ARQUIVO)) return {};
  try {
    return JSON.parse(readFileSync(ARQUIVO, "utf-8")) as Arquivo;
  } catch {
    return {};
  }
}

function gravarArquivo(a: Arquivo) {
  writeFileSync(ARQUIVO, JSON.stringify(a, null, 2));
}

// --- API pública -----------------------------------------------------------

async function lerColecao<T>(loja: string, c: Colecao): Promise<T[]> {
  if (!kvDisponivel()) {
    const mapa = (lerArquivo()[chave(loja, c)] || {}) as Record<string, T>;
    return Object.values(mapa);
  }
  const { kv } = await import("@vercel/kv");
  const mapa = await kv.hgetall<Record<string, T>>(chave(loja, c));
  return mapa ? Object.values(mapa) : [];
}

export async function lerConfig(loja: string): Promise<ConfigFinanceira> {
  let salvo: Partial<ConfigFinanceira> | null;
  if (!kvDisponivel()) {
    salvo = (lerArquivo()[chave(loja, "config")] || null) as Partial<ConfigFinanceira> | null;
  } else {
    const { kv } = await import("@vercel/kv");
    salvo = await kv.get<Partial<ConfigFinanceira>>(chave(loja, "config"));
  }
  return { ...CONFIG_PADRAO, ...(salvo || {}) };
}

export async function lerDadosLoja(loja: string): Promise<DadosLoja> {
  const [lancamentos, contas, contasBancarias, config, ...extras] = await Promise.all([
    lerColecao<Lancamento>(loja, "lancamentos"),
    lerColecao<ContaPrevista>(loja, "contas"),
    lerColecao<ContaBancaria>(loja, "contasBancarias"),
    lerConfig(loja),
    ...COLECOES_EXTRAS.map((c) => lerColecao<{ id: string }>(loja, c)),
  ]);
  return {
    lancamentos,
    contas,
    contasBancarias,
    config,
    extras: Object.fromEntries(COLECOES_EXTRAS.map((c, i) => [c, extras[i]])) as DadosLoja["extras"],
  };
}

export async function salvarItens(loja: string, c: Colecao, itens: ItemComId[]): Promise<void> {
  if (itens.length === 0) return;
  const mapa = Object.fromEntries(itens.map((i) => [i.id, i]));
  if (!kvDisponivel()) {
    const a = lerArquivo();
    a[chave(loja, c)] = { ...(a[chave(loja, c)] || {}), ...mapa };
    gravarArquivo(a);
    return;
  }
  const { kv } = await import("@vercel/kv");
  await kv.hset(chave(loja, c), mapa);
}

export async function removerItem(loja: string, c: Colecao, id: string): Promise<void> {
  if (!kvDisponivel()) {
    const a = lerArquivo();
    const mapa = { ...(a[chave(loja, c)] || {}) };
    delete mapa[id];
    a[chave(loja, c)] = mapa;
    gravarArquivo(a);
    return;
  }
  const { kv } = await import("@vercel/kv");
  await kv.hdel(chave(loja, c), id);
}

export async function salvarConfig(loja: string, parcial: Partial<ConfigFinanceira>): Promise<ConfigFinanceira> {
  const nova = { ...(await lerConfig(loja)), ...parcial };
  if (!kvDisponivel()) {
    const a = lerArquivo();
    a[chave(loja, "config")] = nova as unknown as Record<string, unknown>;
    gravarArquivo(a);
  } else {
    const { kv } = await import("@vercel/kv");
    await kv.set(chave(loja, "config"), nova);
  }
  return nova;
}
