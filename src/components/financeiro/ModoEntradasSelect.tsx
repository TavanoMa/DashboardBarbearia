"use client";

import { Loader2, RefreshCw } from "lucide-react";
import { useFinanceiroLocal } from "@/hooks/useFinanceiroLocal";
import { MODOS } from "@/lib/entradas-appbarber";

/**
 * Alterna como as vendas do AppBarber aparecem nas telas financeiras.
 * A escolha vale para Fluxo de Caixa, DRE e Lançamentos ao mesmo tempo.
 */
export default function ModoEntradasSelect() {
  const { modoEntradas, setModoEntradas, carregandoEntradas, erroEntradas } = useFinanceiroLocal();
  const ativo = MODOS.find((m) => m.valor === modoEntradas);

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-xs text-muted">Vendas do AppBarber:</span>
        <div className="inline-flex rounded-lg border border-white/10 overflow-hidden">
          {MODOS.map((m) => (
            <button
              key={m.valor}
              onClick={() => setModoEntradas(m.valor)}
              title={m.ajuda}
              className={`px-2.5 py-1 text-xs transition-colors ${
                m.valor === modoEntradas
                  ? "bg-accent text-sidebar-bg font-medium"
                  : "text-muted hover:bg-white/5 hover:text-white"
              }`}
            >
              {m.rotulo}
            </button>
          ))}
        </div>
        {carregandoEntradas && <Loader2 size={13} className="animate-spin text-muted" />}
      </div>

      {erroEntradas ? (
        <p className="text-xs text-warn flex items-center gap-1.5">
          <RefreshCw size={12} />
          {erroEntradas}. As entradas automáticas não entraram no cálculo.
        </p>
      ) : (
        ativo && <p className="text-xs text-muted">{ativo.ajuda}</p>
      )}
    </div>
  );
}
