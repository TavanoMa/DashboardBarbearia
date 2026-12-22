"use client";

import { Suspense } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { TriangleAlert } from "lucide-react";
import Header from "@/components/Header";
import ModoBarbeiroToggle from "@/components/ModoBarbeiroToggle";
import ContasPrevistasAba from "@/components/contas/ContasPrevistasAba";
import ContasBancariasAba from "@/components/contas/ContasBancariasAba";
import MetasTaxasAba from "@/components/contas/MetasTaxasAba";
import { useFinanceiroLocal } from "@/hooks/useFinanceiroLocal";
import { useStore } from "@/hooks/useStore";

const ABAS = ["pagar", "receber", "bancos", "metas"] as const;
type Aba = (typeof ABAS)[number];
const ehAba = (v: string | null): v is Aba => ABAS.some((a) => a === v);

const ROTULO: Record<Aba, [string, string]> = {
  pagar: ["A pagar", "Pagar"],
  receber: ["A receber", "Receber"],
  bancos: ["Contas bancárias", "Bancos e caixa"],
  metas: ["Metas e taxas", "Meta e taxas"],
};

function Conteudo() {
  const { pronto, erroDados, modoBarbeiro } = useFinanceiroLocal();
  const { currentStore, currentStoreName } = useStore();
  const tx = (normal: string, barbeiro: string) => (modoBarbeiro ? barbeiro : normal);
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const param = params.get("aba");
  const aba: Aba = ehAba(param) ? param : "pagar";

  const trocar = (a: Aba) => router.replace(`${pathname}?aba=${a}`, { scroll: false });

  return (
    <>
      <Header
        title={tx("Contas", "Contas")}
        subtitle={tx(
          `Contas a pagar e a receber, saldos e metas${currentStoreName ? ` · ${currentStoreName}` : ""}`,
          `Pagar, receber, bancos e meta${currentStoreName ? ` · ${currentStoreName}` : ""}`
        )}
        hideDateRange
        actions={<ModoBarbeiroToggle />}
      />
      <main className="flex-1 p-4 sm:p-6 space-y-5 min-w-0">
        {erroDados && (
          <div role="alert" className="flex items-start gap-2 rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
            <TriangleAlert size={16} className="mt-0.5 shrink-0" />
            <span>
              {tx("Não foi possível salvar no servidor", "Não salvou")}: {erroDados}. {tx("A última alteração foi desfeita; tente de novo.", "Tente de novo.")}
            </span>
          </div>
        )}

        <div className="flex gap-1 border-b border-card-border overflow-x-auto" role="tablist">
          {ABAS.map((a) => (
            <button
              key={a}
              type="button"
              role="tab"
              aria-selected={aba === a}
              onClick={() => trocar(a)}
              className={`px-4 py-2.5 text-sm font-medium border-b-2 -mb-px whitespace-nowrap transition-colors ${
                aba === a ? "border-accent text-accent" : "border-transparent text-muted hover:text-foreground"
              }`}
            >
              {tx(...ROTULO[a])}
            </button>
          ))}
        </div>

        {!pronto ? (
          <div className="h-40 rounded-xl bg-card-bg border border-card-border animate-pulse" />
        ) : aba === "pagar" || aba === "receber" ? (
          <ContasPrevistasAba key={`${currentStore}-${aba}`} tipo={aba} />
        ) : aba === "bancos" ? (
          <ContasBancariasAba key={currentStore} />
        ) : (
          <MetasTaxasAba key={currentStore} nomeLoja={currentStoreName} />
        )}
      </main>
    </>
  );
}

export default function ContasPage() {
  return (
    <Suspense
      fallback={
        <main className="flex-1 p-6">
          <div className="h-40 rounded-xl bg-card-bg border border-card-border animate-pulse" />
        </main>
      }
    >
      <Conteudo />
    </Suspense>
  );
}
