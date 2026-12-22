import { NextRequest, NextResponse } from "next/server";
import { buscarAgendamentosRaw, buscarFluxoCaixa, buscarProdutos, isSessionConfigured } from "@/lib/appbarber";
import { chaveCache, comCache } from "@/lib/appbarber-cache";
import { dataIso, parseAtendimentosRealizados, parseComandas } from "@/lib/parser";
import type { AtendimentoRealizado, ComandaDetalhe } from "@/lib/types";

// 12 meses × 2 relatórios, com no máximo 2 chamadas simultâneas.
export const maxDuration = 60;

/**
 * GET /api/financeiro/entradas?store=&meses=
 *
 * Comandas (vendas) e atendimentos realizados dos últimos N meses (padrão 12),
 * mais o catálogo de produtos. O Fluxo de Caixa e o DRE navegam meses para
 * trás, então não dá para buscar só o mês corrente.
 *
 * O AppBarber devolve uma linha vazia quando o período passa de ~3 meses, por
 * isso a busca é feita mês a mês (com cache — ver lib/appbarber-cache).
 * As lojas não usam o módulo de comissões do AppBarber: a comissão é calculada
 * no cliente a partir dos atendimentos realizados (lib/saidas-appbarber).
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
  const lista = mesesAte(hoje, meses);
  const loja = store || "padrao";
  const falhas: string[] = [];

  const tarefas: (() => Promise<Resultado>)[] = lista.flatMap((m): (() => Promise<Resultado>)[] => [
    async () => {
      try {
        const comandas = await comCache<ComandaDetalhe[]>(chaveCache(loja, "comandas", m.chave), m.fechado, async () =>
          parseComandas(await buscarFluxoCaixa(m.inicio, m.fim, 4, store)).filter(
            (c) => dataIso(c.dataCadastro) && c.valorBruto > 0
          )
        );
        return { tipo: "comandas", itens: comandas };
      } catch {
        falhas.push(`comandas ${m.chave}`);
        return { tipo: "comandas", itens: [] };
      }
    },
    async () => {
      try {
        const atendimentos = await comCache<AtendimentoRealizado[]>(
          chaveCache(loja, "atendimentos", m.chave),
          m.fechado,
          async () => parseAtendimentosRealizados(await buscarAgendamentosRaw(m.inicio, m.fim, undefined, store))
        );
        return { tipo: "atendimentos", itens: atendimentos };
      } catch {
        falhas.push(`atendimentos ${m.chave}`);
        return { tipo: "atendimentos", itens: [] };
      }
    },
  ]);

  try {
    const [resultados, produtosRaw] = await Promise.all([
      emLotes(tarefas, 2),
      buscarProdutos(store).catch(() => []),
    ]);

    const comandas: ComandaDetalhe[] = [];
    const atendimentos: AtendimentoRealizado[] = [];
    for (const r of resultados) {
      if (r.tipo === "comandas") comandas.push(...r.itens);
      else atendimentos.push(...r.itens);
    }

    return NextResponse.json({
      comandas,
      produtos: (produtosRaw || []).map((p) => ({ descricao: p.Descricao || "" })),
      atendimentos,
      periodo: { inicio: iso(lista[0].inicio), fim: iso(hoje) },
      ...(falhas.length ? { falhas } : {}),
    });
  } catch {
    return NextResponse.json({ error: "Erro ao buscar entradas" }, { status: 500 });
  }
}

type Resultado =
  | { tipo: "comandas"; itens: ComandaDetalhe[] }
  | { tipo: "atendimentos"; itens: AtendimentoRealizado[] };

interface Mes {
  chave: string; // yyyy-mm
  inicio: Date;
  fim: Date;
  fechado: boolean;
}

/** Meses de calendário, do mais antigo ao atual; o atual termina hoje. */
function mesesAte(hoje: Date, n: number): Mes[] {
  const out: Mes[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const inicio = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1);
    const ultimo = new Date(inicio.getFullYear(), inicio.getMonth() + 1, 0);
    const fechado = i > 0;
    out.push({
      chave: `${inicio.getFullYear()}-${String(inicio.getMonth() + 1).padStart(2, "0")}`,
      inicio,
      fim: fechado ? ultimo : hoje,
      fechado,
    });
  }
  return out;
}

/** Executa no máximo `limite` tarefas por vez, com pausa curta e aleatória entre elas. */
async function emLotes<T>(tarefas: (() => Promise<T>)[], limite: number): Promise<T[]> {
  const resultados: T[] = new Array(tarefas.length);
  let proxima = 0;
  async function trabalhador() {
    while (proxima < tarefas.length) {
      const i = proxima++;
      resultados[i] = await tarefas[i]();
      if (proxima < tarefas.length) await new Promise((r) => setTimeout(r, 80 + Math.random() * 220));
    }
  }
  await Promise.all(Array.from({ length: Math.min(limite, tarefas.length) }, trabalhador));
  return resultados;
}

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
