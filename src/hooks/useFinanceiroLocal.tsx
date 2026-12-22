"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { useStore } from "@/hooks/useStore";
import {
  brl,
  CONFIG_PADRAO,
  type ConfigFinanceira,
  type ContaBancaria,
  type ContaPrevista,
  type Lancamento,
} from "@/lib/financeiro";
import {
  catalogoProdutos,
  comandasParaEntradas,
  MODO_PADRAO,
  MODOS,
  type ModoEntradas,
} from "@/lib/entradas-appbarber";
import { atendimentosParaSaidas } from "@/lib/saidas-appbarber";
import type { AtendimentoRealizado, ComandaDetalhe } from "@/lib/types";
import { OPCOES_BARBEIRO, TEXTOS, type ChaveTexto } from "@/lib/linguagem";
import { MASCARA, setOcultar, useOcultarValores } from "@/lib/ocultar";

export interface DadosFinanceiros {
  contasBancarias: ContaBancaria[];
  lancamentos: Lancamento[];
  contasPrevistas: ContaPrevista[];
}

export type ColecaoExtra = "custosFixos" | "dividas";
type Colecao = "lancamentos" | "contas" | "contasBancarias" | ColecaoExtra;

interface FinanceiroContextValue {
  pronto: boolean;
  hoje: Date;
  dados: DadosFinanceiros;
  /** Só o que veio do AppBarber (comandas e comissões cruas). */
  appbarber: { comandas: ComandaDetalhe[]; atendimentos: AtendimentoRealizado[] } | null;
  /** Coleções livres guardadas no servidor (Estrutura: custos fixos e dívidas). */
  extras: Record<ColecaoExtra, { id: string }[]>;
  salvarExtra: (colecao: ColecaoExtra, item: { id: string }) => void;
  removerExtra: (colecao: ColecaoExtra, id: string) => void;
  config: ConfigFinanceira;
  salvarConfig: (parcial: Partial<ConfigFinanceira>) => Promise<void>;
  adicionar: (l: Lancamento) => void;
  remover: (id: string) => void;
  adicionarConta: (c: ContaPrevista) => void;
  removerConta: (id: string) => void;
  marcarPago: (id: string, pago: boolean) => void;
  salvarContaBancaria: (c: ContaBancaria) => void;
  removerContaBancaria: (id: string) => void;
  /** Dados digitados ainda carregando do servidor. */
  carregandoDados: boolean;
  /** Última falha ao gravar/ler no servidor (null = tudo certo). */
  erroDados: string | null;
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

// Só estas páginas usam as vendas do AppBarber convertidas em lançamentos;
// nas demais não vale a pena buscar 12 meses de comandas.
const ROTAS_COM_VENDAS = ["/fluxo-caixa", "/dre", "/lancamentos", "/painel", "/estrutura"];

const CHAVE_MODO = "cacique_modo_barbeiro";
const CHAVE_MODO_ENTRADAS = "cacique_modo_entradas";
const numBr = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace("-", "−");
const FinanceiroContext = createContext<FinanceiroContextValue | null>(null);

// Preferências de tela (por aparelho) — localStorage com fallback em memória.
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

/** Lista antiga guardada só no navegador (antes de ir para o servidor). */
function lerLegado<T>(chave: string): T[] {
  try {
    const v = localStorage.getItem(chave);
    const lista = v ? (JSON.parse(v) as T[]) : [];
    return Array.isArray(lista) ? lista : [];
  } catch {
    return [];
  }
}

async function postDados(store: string, body: unknown) {
  const res = await fetch(`/api/financeiro/dados?store=${encodeURIComponent(store)}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error("Não foi possível salvar. Verifique a internet e tente de novo.");
  return res.json();
}

interface Salvos {
  lancamentos: Lancamento[];
  contas: ContaPrevista[];
  contasBancarias: ContaBancaria[];
  custosFixos: { id: string }[];
  dividas: { id: string }[];
  config: ConfigFinanceira;
}

interface RespostaDados {
  lancamentos: Lancamento[];
  contas: ContaPrevista[];
  contasBancarias: ContaBancaria[];
  extras?: Partial<Record<ColecaoExtra, { id: string }[]>>;
  config: Partial<ConfigFinanceira>;
}

const SALVOS_VAZIO: Salvos = { lancamentos: [], contas: [], contasBancarias: [], custosFixos: [], dividas: [], config: CONFIG_PADRAO };

export function FinanceiroProvider({ children }: { children: ReactNode }) {
  const { currentStore, loading: lojaCarregando } = useStore();
  const pathname = usePathname();
  const precisaVendas = ROTAS_COM_VENDAS.some((r) => pathname === r || pathname.startsWith(r + "/"));
  const [hoje] = useState(() => new Date());

  const rawModo = useSyncExternalStore(assinar, () => ler(CHAVE_MODO), () => null);
  const rawModoEntradas = useSyncExternalStore(assinar, () => ler(CHAVE_MODO_ENTRADAS), () => null);
  const modoBarbeiro = rawModo === "true";
  const ocultarValores = useOcultarValores();
  const modoEntradas = useMemo<ModoEntradas>(() => {
    if (!rawModoEntradas) return MODO_PADRAO;
    try {
      const v = JSON.parse(rawModoEntradas);
      return MODOS.some((m) => m.valor === v) ? (v as ModoEntradas) : MODO_PADRAO;
    } catch {
      return MODO_PADRAO;
    }
  }, [rawModoEntradas]);

  // --- Dados digitados (servidor) -----------------------------------------
  const [salvos, setSalvos] = useState<Salvos>(SALVOS_VAZIO);
  const [carregandoDados, setCarregandoDados] = useState(true);
  const [erroDados, setErroDados] = useState<string | null>(null);
  const lojaRef = useRef(currentStore);

  useEffect(() => {
    lojaRef.current = currentStore;
    if (!currentStore) return;
    let cancelado = false;
    // Reset ao trocar de loja antes de buscar os dados dela.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCarregandoDados(true);
    setErroDados(null);
    setSalvos(SALVOS_VAZIO);

    (async () => {
      const res = await fetch(`/api/financeiro/dados?store=${encodeURIComponent(currentStore)}`);
      if (!res.ok) throw new Error("Não foi possível carregar os lançamentos salvos.");
      const dados = (await res.json()) as RespostaDados;

      // Migra uma única vez o que foi digitado quando os dados ficavam só no navegador.
      const flag = `cacique_fin_migrado_${currentStore}`;
      let migrou = false;
      try {
        migrou = localStorage.getItem(flag) === "1";
      } catch {}
      if (!migrou) {
        const lanc = lerLegado<Lancamento>(`cacique_fin_lancamentos_${currentStore}`).filter((l) => !l.exemplo && l.id);
        const contas = lerLegado<ContaPrevista>(`cacique_fin_contas_${currentStore}`).filter((c) => c.id);
        const idsLanc = new Set(dados.lancamentos.map((l) => l.id));
        const idsContas = new Set(dados.contas.map((c) => c.id));
        const novosLanc = lanc.filter((l) => !idsLanc.has(l.id));
        const novasContas = contas.filter((c) => !idsContas.has(c.id));
        if (novosLanc.length) await postDados(currentStore, { acao: "salvar", colecao: "lancamentos", itens: novosLanc });
        if (novasContas.length) await postDados(currentStore, { acao: "salvar", colecao: "contas", itens: novasContas });
        dados.lancamentos = [...dados.lancamentos, ...novosLanc];
        dados.contas = [...dados.contas, ...novasContas];
        try {
          localStorage.setItem(flag, "1");
        } catch {}
      }
      return dados;
    })()
      .then((dados) => {
        if (!cancelado)
          setSalvos({
            lancamentos: dados.lancamentos || [],
            contas: dados.contas || [],
            contasBancarias: dados.contasBancarias || [],
            custosFixos: dados.extras?.custosFixos || [],
            dividas: dados.extras?.dividas || [],
            config: { ...CONFIG_PADRAO, ...dados.config },
          });
      })
      .catch((e: Error) => {
        if (!cancelado) setErroDados(e.message);
      })
      .finally(() => {
        if (!cancelado) setCarregandoDados(false);
      });

    return () => {
      cancelado = true;
    };
  }, [currentStore]);

  /** Atualiza a tela na hora e grava no servidor; se falhar, desfaz e avisa. */
  const mutar = useCallback(
    (colecao: Colecao, transformar: (lista: never[]) => unknown[], corpo: unknown) => {
      const store = lojaRef.current;
      if (!store) return;
      let anterior: Salvos | null = null;
      setSalvos((s) => {
        anterior = s;
        return { ...s, [colecao]: transformar(s[colecao] as never[]) };
      });
      setErroDados(null);
      postDados(store, corpo).catch((e: Error) => {
        if (lojaRef.current === store && anterior) setSalvos(anterior);
        setErroDados(e.message);
      });
    },
    []
  );

  const adicionar = useCallback(
    (l: Lancamento) =>
      mutar("lancamentos", (lista) => [l, ...(lista as Lancamento[]).filter((x) => x.id !== l.id)], {
        acao: "salvar",
        colecao: "lancamentos",
        itens: [l],
      }),
    [mutar]
  );
  const remover = useCallback(
    (id: string) =>
      mutar("lancamentos", (lista) => (lista as Lancamento[]).filter((x) => x.id !== id), {
        acao: "remover",
        colecao: "lancamentos",
        id,
      }),
    [mutar]
  );
  const adicionarConta = useCallback(
    (c: ContaPrevista) => {
      const conta = { ...c, usuario: true };
      mutar("contas", (lista) => [conta, ...(lista as ContaPrevista[]).filter((x) => x.id !== c.id)], {
        acao: "salvar",
        colecao: "contas",
        itens: [conta],
      });
    },
    [mutar]
  );
  const removerConta = useCallback(
    (id: string) =>
      mutar("contas", (lista) => (lista as ContaPrevista[]).filter((x) => x.id !== id), {
        acao: "remover",
        colecao: "contas",
        id,
      }),
    [mutar]
  );
  const marcarPago = useCallback(
    (id: string, pago: boolean) => {
      const atual = salvos.contas.find((c) => c.id === id);
      if (!atual) return;
      const conta = { ...atual, pago };
      mutar("contas", (lista) => (lista as ContaPrevista[]).map((x) => (x.id === id ? conta : x)), {
        acao: "salvar",
        colecao: "contas",
        itens: [conta],
      });
    },
    [mutar, salvos.contas]
  );
  const salvarContaBancaria = useCallback(
    (c: ContaBancaria) =>
      mutar("contasBancarias", (lista) => [...(lista as ContaBancaria[]).filter((x) => x.id !== c.id), c], {
        acao: "salvar",
        colecao: "contasBancarias",
        itens: [c],
      }),
    [mutar]
  );
  const removerContaBancaria = useCallback(
    (id: string) =>
      mutar("contasBancarias", (lista) => (lista as ContaBancaria[]).filter((x) => x.id !== id), {
        acao: "remover",
        colecao: "contasBancarias",
        id,
      }),
    [mutar]
  );

  const salvarExtra = useCallback(
    (colecao: ColecaoExtra, item: { id: string }) =>
      mutar(colecao, (lista) => [...(lista as { id: string }[]).filter((x) => x.id !== item.id), item], {
        acao: "salvar",
        colecao,
        itens: [item],
      }),
    [mutar]
  );
  const removerExtra = useCallback(
    (colecao: ColecaoExtra, id: string) =>
      mutar(colecao, (lista) => (lista as { id: string }[]).filter((x) => x.id !== id), { acao: "remover", colecao, id }),
    [mutar]
  );

  const salvarConfig = useCallback(async (parcial: Partial<ConfigFinanceira>) => {
    const store = lojaRef.current;
    if (!store) return;
    let anterior: ConfigFinanceira | null = null;
    setSalvos((s) => {
      anterior = s.config;
      return { ...s, config: { ...s.config, ...parcial } };
    });
    setErroDados(null);
    try {
      await postDados(store, { acao: "config", config: parcial });
    } catch (e) {
      if (lojaRef.current === store && anterior) {
        const volta = anterior;
        setSalvos((s) => ({ ...s, config: volta }));
      }
      setErroDados((e as Error).message);
    }
  }, []);

  // --- Vendas + atendimentos do AppBarber → lançamentos automáticos -------
  const [vendas, setVendas] = useState<{
    comandas: ComandaDetalhe[];
    produtos: { descricao: string }[];
    atendimentos: AtendimentoRealizado[];
    loja: string;
  } | null>(null);
  const [carregandoEntradas, setCarregandoEntradas] = useState(false);
  const [erroEntradas, setErroEntradas] = useState<string | null>(null);

  const vendasDaLoja = vendas?.loja === currentStore;

  useEffect(() => {
    if (!currentStore || !precisaVendas || vendasDaLoja) return;
    let cancelado = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect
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
          atendimentos: json.atendimentos || [],
          loja: currentStore,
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
  }, [currentStore, precisaVendas, vendasDaLoja]);

  const automaticas = useMemo(() => {
    if (!vendas || vendas.loja !== currentStore) return [];
    const entradas = comandasParaEntradas(vendas.comandas, modoEntradas, catalogoProdutos(vendas.produtos), salvos.config);
    const saidas = atendimentosParaSaidas(vendas.atendimentos, salvos.config);
    return [...entradas, ...saidas];
  }, [vendas, currentStore, modoEntradas, salvos.config]);

  const dados = useMemo<DadosFinanceiros>(
    () => ({
      contasBancarias: salvos.contasBancarias,
      lancamentos: [...salvos.lancamentos, ...automaticas],
      contasPrevistas: salvos.contas,
    }),
    [salvos.contasBancarias, salvos.lancamentos, salvos.contas, automaticas]
  );

  const extras = useMemo(
    () => ({ custosFixos: salvos.custosFixos, dividas: salvos.dividas }),
    [salvos.custosFixos, salvos.dividas]
  );

  const appbarber = useMemo(
    () =>
      vendas && vendas.loja === currentStore ? { comandas: vendas.comandas, atendimentos: vendas.atendimentos } : null,
    [vendas, currentStore]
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
      value={{
        pronto: !lojaCarregando && (!currentStore || !carregandoDados),
        hoje,
        dados,
        appbarber,
        extras,
        salvarExtra,
        removerExtra,
        config: salvos.config,
        salvarConfig,
        adicionar,
        remover,
        adicionarConta,
        removerConta,
        marcarPago,
        salvarContaBancaria,
        removerContaBancaria,
        carregandoDados,
        erroDados,
        modoBarbeiro,
        setModoBarbeiro,
        ocultarValores,
        setOcultarValores,
        cifra,
        cifraNum,
        t,
        op,
        modoEntradas,
        setModoEntradas,
        carregandoEntradas,
        erroEntradas,
      }}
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
