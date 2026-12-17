import { NextRequest, NextResponse } from "next/server";
import { buscarComissoes, buscarFluxoCaixa, buscarProdutos, isSessionConfigured } from "@/lib/appbarber";
import { parseComandas, parseComissoes } from "@/lib/parser";

/**
 * GET /api/financeiro/entradas?store=&meses=
 *
 * Devolve as comandas de um período longo (padrão: 12 meses atrás até hoje),
 * o catálogo de produtos e as comissões dos barbeiros no mesmo período. O
 * Fluxo de Caixa e o DRE navegam meses para trás, então não dá para buscar
 * só o mês corrente.
 *
 * A conversão em lançamentos fica no cliente (lib/entradas-appbarber,
 * lib/saidas-appbarber), assim trocar o modo de exibição não dispara outra
 * requisição.
 */
export async function GET(request: NextRequest) {
  const store = request.nextUrl.searchParams.get("store") || undefined;
  if (!(await isSessionConfigured(store))) {
    return NextResponse.json({ error: "Sessão não configurada" }, { status: 401 });
  }

  const meses = Math.min(
    24,
    Math.max(1, parseInt(request.nextUrl.searchParams.get("meses") || "12", 10) || 12)
  );

  const hoje = new Date();
  const inicio = new Date(hoje.getFullYear(), hoje.getMonth() - meses + 1, 1);

  try {
    const [comandasRaw, produtosRaw, comissoesRaw] = await Promise.all([
      buscarFluxoCaixa(inicio, hoje, 4, store),
      buscarProdutos(store).catch(() => []),
      buscarComissoes(inicio, hoje, undefined, store).catch(() => []),
    ]);

    return NextResponse.json({
      comandas: parseComandas(comandasRaw),
      produtos: (produtosRaw || []).map((p) => ({ descricao: p.Descricao || "" })),
      comissoes: parseComissoes(comissoesRaw),
      periodo: { inicio: iso(inicio), fim: iso(hoje) },
    });
  } catch {
    return NextResponse.json({ error: "Erro ao buscar entradas" }, { status: 500 });
  }
}

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
