import { NextRequest, NextResponse } from "next/server";
import { getStoresAsync } from "@/lib/appbarber";
import {
  COLECOES,
  lerDadosLoja,
  removerItem,
  salvarConfig,
  salvarItens,
  type Colecao,
  type ConfigFinanceira,
} from "@/lib/financeiro-store";

/**
 * Dados digitados no módulo financeiro, por loja, guardados no servidor para
 * aparecerem em qualquer aparelho (PC do dono, celular do cliente).
 *
 * GET  ?store=           → { lancamentos, contas, contasBancarias, config }
 * POST ?store=  body:
 *   { acao: "salvar",  colecao, itens: [{ id, ... }] }
 *   { acao: "remover", colecao, id }
 *   { acao: "config",  config: { metaMensal?, caixaMinimo?, ... } }
 */

const MAX_ITENS_POR_POST = 500;

async function lojaValida(store: string | null): Promise<string | null> {
  if (!store || !/^[\w-]{1,60}$/.test(store)) return null;
  const lojas = await getStoresAsync();
  // Sem lojas configuradas (dev local) aceita o id para não travar o uso.
  if (lojas.length === 0) return store;
  return lojas.some((l) => l.id === store) ? store : null;
}

export async function GET(request: NextRequest) {
  const loja = await lojaValida(request.nextUrl.searchParams.get("store"));
  if (!loja) return NextResponse.json({ error: "Loja inválida" }, { status: 400 });
  try {
    return NextResponse.json(await lerDadosLoja(loja));
  } catch {
    return NextResponse.json({ error: "Falha ao ler os dados salvos" }, { status: 500 });
  }
}

const ehColecao = (c: unknown): c is Colecao => COLECOES.includes(c as Colecao);
const idValido = (id: unknown): id is string => typeof id === "string" && id.length > 0 && id.length <= 120;
const numero = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

function configSegura(c: Record<string, unknown>): Partial<ConfigFinanceira> {
  const out: Partial<ConfigFinanceira> = {};
  const meta = numero(c.metaMensal);
  const minimo = numero(c.caixaMinimo);
  const margem = numero(c.margemSeguranca);
  if (meta !== undefined && meta >= 0) out.metaMensal = meta;
  if (minimo !== undefined && minimo >= 0) out.caixaMinimo = minimo;
  if (margem !== undefined && margem >= 0 && margem <= 5) out.margemSeguranca = margem;
  for (const k of ["taxaDebito", "taxaCredito", "taxaPix"] as const) {
    const v = numero(c[k]);
    if (v !== undefined && v >= 0 && v <= 0.3) out[k] = v;
  }
  const padrao = numero(c.comissaoPadrao);
  if (padrao !== undefined && padrao >= 0 && padrao <= 100) out.comissaoPadrao = padrao;
  if (c.comissaoPct && typeof c.comissaoPct === "object") {
    out.comissaoPct = Object.fromEntries(
      Object.entries(c.comissaoPct as Record<string, unknown>)
        .filter(([k, v]) => k.length <= 120 && numero(v) !== undefined)
        .map(([k, v]) => [k, Math.min(100, Math.max(0, v as number))])
    );
  }
  if (c.comissaoPaga && typeof c.comissaoPaga === "object") {
    out.comissaoPaga = Object.fromEntries(
      Object.entries(c.comissaoPaga as Record<string, unknown>).filter(
        ([k, v]) => k.length <= 200 && typeof v === "string" && v.length <= 30
      )
    ) as Record<string, string>;
  }
  return out;
}

export async function POST(request: NextRequest) {
  const loja = await lojaValida(request.nextUrl.searchParams.get("store"));
  if (!loja) return NextResponse.json({ error: "Loja inválida" }, { status: 400 });

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
  }

  try {
    if (body.acao === "config" && body.config && typeof body.config === "object") {
      const config = await salvarConfig(loja, configSegura(body.config as Record<string, unknown>));
      return NextResponse.json({ ok: true, config });
    }

    if (!ehColecao(body.colecao)) {
      return NextResponse.json({ error: "Coleção inválida" }, { status: 400 });
    }

    if (body.acao === "remover") {
      if (!idValido(body.id)) return NextResponse.json({ error: "id inválido" }, { status: 400 });
      await removerItem(loja, body.colecao, body.id);
      return NextResponse.json({ ok: true });
    }

    if (body.acao === "salvar" && Array.isArray(body.itens)) {
      const itens = body.itens.filter(
        (i): i is { id: string } => !!i && typeof i === "object" && idValido((i as { id?: unknown }).id)
      );
      if (itens.length === 0 || itens.length > MAX_ITENS_POR_POST) {
        return NextResponse.json({ error: "Lista de itens inválida" }, { status: 400 });
      }
      // Lançamentos automáticos do AppBarber nunca são gravados — são recalculados.
      const manuais = itens.filter((i) => !i.id.startsWith("ab:") && !i.id.startsWith("ab-com:"));
      await salvarItens(loja, body.colecao, manuais);
      return NextResponse.json({ ok: true, gravados: manuais.length });
    }

    return NextResponse.json({ error: "Ação inválida" }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "Falha ao gravar" }, { status: 500 });
  }
}
