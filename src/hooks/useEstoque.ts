"use client";

import { useState, useEffect, useCallback } from "react";
import type { ProdutoEstoque } from "@/app/api/estoque/route";
import { useStore } from "./useStore";

interface EstoqueData {
  produtos: ProdutoEstoque[];
}

interface UseEstoqueOptions {
  overrideStore?: string;
}

interface Resultado {
  chave: string;
  data: EstoqueData | null;
  error: string | null;
}

export function useEstoque(opts: UseEstoqueOptions = {}) {
  const { currentStore } = useStore();
  const store = opts.overrideStore || currentStore;
  const [tentativa, setTentativa] = useState(0);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const chave = `${store}|${tentativa}`;

  useEffect(() => {
    if (!store) return;
    let cancelado = false;
    fetch(`/api/estoque?store=${encodeURIComponent(store)}`)
      .then(async (res) => {
        if (!res.ok) throw new Error(res.status === 401 ? "Sessão não configurada" : "Falha na requisição");
        return (await res.json()) as EstoqueData;
      })
      .then((data) => {
        if (!cancelado) setResultado({ chave, data, error: null });
      })
      .catch((e: unknown) => {
        if (!cancelado)
          setResultado((r) => ({ chave, data: r?.data ?? null, error: e instanceof Error ? e.message : "Erro desconhecido" }));
      });
    return () => {
      cancelado = true;
    };
  }, [store, chave]);

  const refresh = useCallback(() => setTentativa((t) => t + 1), []);

  return {
    data: resultado?.data ?? null,
    loading: !!store && resultado?.chave !== chave,
    error: resultado?.error ?? null,
    refresh,
  };
}
