"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { useStore } from "@/hooks/useStore";
import { brl, type ContaBancaria, type ContaPrevista, type Lancamento } from "@/lib/financeiro";
import {
  catalogoProdutos,
  comandasParaEntradas,
  MODO_PADRAO,
  MODOS,
  type ModoEntradas,
} from "@/lib/entradas-appbarber";
import { comissoesParaSaidas } from "@/lib/saidas-appbarber";
import type { ComandaDetalhe, ComissaoDetalhe } from "@/lib/types";
import { OPCOES_BARBEIRO, TEXTOS, type ChaveTexto } from "@/lib/linguagem";
import { MASCARA, setOcultar, useOcultarValores } from "@/lib/ocultar";

export interface DadosFinanceiros {
  contasBancarias: ContaBancaria[];
  lancamentos: Lancamento[];
  contasPrevistas: ContaPrevista[];
}

interface FinanceiroContextValue {
  pronto: boolean;
  hoje: Date;
  dados: DadosFinanceiros;
  adicionar: (l: Lancamento) => void;
  remover: (id: string) => void;
  adicionarConta: (c: ContaPrevista) => void;
  removerConta: (id: string) => void;
  marcarPago: (id: string, pago: boolean) => void;
  modoBarbeiro: boolean;
  setModoBarbeiro: (v: boolean) => void;
  ocultarValores: boolean;
  setOcultarValores: (v: boolean) => void;
  cifra: (n: number) => string;
  cifraNum: (n: number) => string;
  t: (k: ChaveTexto) => string;
  op: (valor: string) => string;
  /** Como as vendas do AppBarber viram lançamentos. */
  modoEntradas: ModoEntradas;
  setModoEntradas: (m: ModoEntradas) => void;
  /** Vendas do AppBarber ainda carregando. */
  carregandoEntradas: boolean;
  erroEntradas: string | null;
}

const VAZIO: DadosFinanceiros = { contasBancarias: [], lancamentos: [], contasPrevistas: [] };
const CHAVE_MODO = "cacique_modo_barbeiro";
const CHAVE_MODO_ENTRADAS = "cacique_modo_entradas";
const numBr = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace("-", "−");
const FinanceiroContext = createContext<FinanceiroContextValue | null>(null);

// localStorage com fallback em memória (aba anônima / armazenamento bloqueado)
const memoria = new Map<string, string>();
const ouvintes = new Set<() => void>();

function assinar(cb: () => void) {
  ouvintes.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    ouvintes.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

function ler(chave: string): string | null {
  try {
    const v = localStorage.getItem(chave);
    if (v !== null) return v;
  } catch {}
  return memoria.get(chave) ?? null;
}

function gravar(chave: string, valor: unknown) {
  const texto = JSON.stringify(valor);
  memoria.set(chave, texto);
  try {
    localStorage.setItem(chave, texto);
  } catch {}
  ouvintes.forEach((f) => f());
}

function lerLancamentos(chave: string): Lancamento[] {
  try {
    const v = ler(chave);
    return v ? (JSON.parse(v) as Lancamento[]) : [];
  } catch {
    return [];
  }
}

function lerContas(chave: string): ContaPrevista[] {
  try {
    const v = ler(chave);
    return v ? (JSON.parse(v) as ContaPrevista[]) : [];
  } catch {
    return [];
  }
}

export function FinanceiroProvider({ children }: { children: ReactNode }) {
  const { currentStore, loading: lojaCarregando } = useStore();
  const [hoje] = useState(() => new Date());
  const chaveLoja = `cacique_fin_lancamentos_${currentStore || "padrao"}`;
  const chaveContas = `cacique_fin_contas_${currentStore || "padrao"}`;

  const rawModo = useSyncExternalStore(assinar, () => ler(CHAVE_MODO), () => null);
  const rawMeus = useSyncExternalStore(assinar, () => ler(chaveLoja), () => null);
  const rawContas = useSyncExternalStore(assinar, () => ler(chaveContas), () => null);
  const rawModoEntradas = useSyncExternalStore(assinar, () => ler(CHAVE_MODO_ENTRADAS), () => null);
  const modoBarbeiro = rawModo === "true";
  const ocultarValores = useOcultarValores();
  // gravar() serializa com JSON.stringify, então a string vem entre aspas.
  const modoEntradas = useMemo<ModoEntradas>(() => {
    if (!rawModoEntradas) return MODO_PADRAO;
    try {
      const v = JSON.parse(rawModoEntradas);
      return MODOS.some((m) => m.valor === v) ? (v as ModoEntradas) : MODO_PADRAO;
    } catch {
      return MODO_PADRAO;
    }
  }, [rawModoEntradas]);

  // Vendas + comissões do AppBarber — viram lançamentos automáticos.
  const [vendas, setVendas] = useState<{
    comandas: ComandaDetalhe[];
    produtos: { descricao: string }[];
    comissoes: ComissaoDetalhe[];
  } | null>(null);
  const [carregandoEntradas, setCarregandoEntradas] = useState(false);
  const [erroEntradas, setErroEntradas] = useState<string | null>(null);

  useEffect(() => {
    if (!currentStore) return;
    let cancelado = false;
    setCarregandoEntradas(true);
    setErroEntradas(null);
    fetch(`/api/financeiro/entradas?store=${encodeURIComponent(currentStore)}`)
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(res.status === 401 ? "Sessão do AppBarber não configurada" : "Falha ao buscar vendas");
        }
        return res.json();
      })
      .then((json) => {
        if (cancelado) return;
        setVendas({
          comandas: json.comandas || [],
          produtos: json.produtos || [],
          comissoes: json.comissoes || [],
        });
      })
      .catch((e: Error) => {
        if (!cancelado) {
          setVendas(null);
          setErroEntradas(e.message);
        }
      })
      .finally(() => {
        if (!cancelado) setCarregandoEntradas(false);
      });
    return () => {
      cancelado = true;
    };
  }, [currentStore]);

  const automaticas = useMemo(() => {
    if (!vendas) return [];
    const entradas = comandasParaEntradas(vendas.comandas, modoEntradas, catalogoProdutos(vendas.produtos));
    const saidas = comissoesParaSaidas(vendas.comissoes);
    return [...entradas, ...saidas];
  }, [vendas, modoEntradas]);

  const dados = useMemo<DadosFinanceiros>(() => {
    let meus: Lancamento[] = [];
    let minhasContas: ContaPrevista[] = [];
    try {
      meus = rawMeus ? (JSON.parse(rawMeus) as Lancamento[]) : [];
    } catch {}
    try {
      minhasContas = rawContas ? (JSON.parse(rawContas) as ContaPrevista[]) : [];
    } catch {}
    return {
      contasBancarias: [],
      lancamentos: [...meus, ...automaticas],
      contasPrevistas: minhasContas,
    };
  }, [rawMeus, rawContas, automaticas]);

  const adicionar = useCallback((l: Lancamento) => gravar(chaveLoja, [l, ...lerLancamentos(chaveLoja)]), [chaveLoja]);
  const remover = useCallback(
    (id: string) => gravar(chaveLoja, lerLancamentos(chaveLoja).filter((l) => l.id !== id)),
    [chaveLoja]
  );
  const adicionarConta = useCallback(
    (c: ContaPrevista) => gravar(chaveContas, [{ ...c, usuario: true }, ...lerContas(chaveContas)]),
    [chaveContas]
  );
  const removerConta = useCallback(
    (id: string) => gravar(chaveContas, lerContas(chaveContas).filter((c) => c.id !== id)),
    [chaveContas]
  );
  const marcarPago = useCallback(
    (id: string, pago: boolean) => gravar(chaveContas, lerContas(chaveContas).map((c) => (c.id === id ? { ...c, pago } : c))),
    [chaveContas]
  );
  const setModoBarbeiro = useCallback((v: boolean) => gravar(CHAVE_MODO, v), []);
  const setModoEntradas = useCallback((m: ModoEntradas) => gravar(CHAVE_MODO_ENTRADAS, m), []);
  const setOcultarValores = useCallback((v: boolean) => setOcultar(v), []);

  const cifra = useCallback((n: number) => (ocultarValores ? `R$ ${MASCARA}` : brl(n)), [ocultarValores]);
  const cifraNum = useCallback((n: number) => (ocultarValores ? MASCARA : numBr(n)), [ocultarValores]);
  const t = useCallback((k: ChaveTexto) => TEXTOS[k][modoBarbeiro ? 1 : 0], [modoBarbeiro]);
  const op = useCallback((v: string) => (modoBarbeiro ? OPCOES_BARBEIRO[v] ?? v : v), [modoBarbeiro]);

  return (
    <FinanceiroContext.Provider
      value={{ pronto: !lojaCarregando, hoje, dados, adicionar, remover, adicionarConta, removerConta, marcarPago, modoBarbeiro, setModoBarbeiro, ocultarValores, setOcultarValores, cifra, cifraNum, t, op, modoEntradas, setModoEntradas, carregandoEntradas, erroEntradas }}
    >
      {children}
    </FinanceiroContext.Provider>
  );
}

export function useFinanceiroLocal() {
  const ctx = useContext(FinanceiroContext);
  if (!ctx) throw new Error("useFinanceiroLocal precisa estar dentro de FinanceiroProvider");
  return ctx;
}
