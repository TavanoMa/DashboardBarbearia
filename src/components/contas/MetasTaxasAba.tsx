"use client";

import { useState } from "react";
import { useFinanceiroLocal } from "@/hooks/useFinanceiroLocal";
import { caixaSeguro, type ConfigFinanceira } from "@/lib/financeiro";
import { Campo, botaoPrimario, inputCls, lerNumero, numeroBr } from "./ui";

type Form = Record<"meta" | "caixa" | "margem" | "debito" | "credito" | "pix" | "comissao", string>;

const pct = (fracao: number) => numeroBr(fracao * 100, 2).replace(/,00$/, "");

function doConfig(c: ConfigFinanceira): Form {
  return {
    meta: c.metaMensal ? numeroBr(c.metaMensal) : "0",
    caixa: numeroBr(c.caixaMinimo),
    margem: pct(c.margemSeguranca),
    debito: pct(c.taxaDebito),
    credito: pct(c.taxaCredito),
    pix: pct(c.taxaPix),
    comissao: numeroBr(c.comissaoPadrao, 2).replace(/,00$/, ""),
  };
}

export default function MetasTaxasAba({ nomeLoja }: { nomeLoja: string }) {
  const { config, salvarConfig, erroDados, cifra, modoBarbeiro } = useFinanceiroLocal();
  const tx = (normal: string, barbeiro: string) => (modoBarbeiro ? barbeiro : normal);
  const [form, setForm] = useState<Form>(() => doConfig(config));
  const [estado, setEstado] = useState<"" | "salvando" | "salvo" | "invalido">("");
  const [erroLocal, setErroLocal] = useState("");

  const muda = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm({ ...form, [k]: e.target.value });
    setEstado("");
  };

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    const n = {
      meta: lerNumero(form.meta),
      caixa: lerNumero(form.caixa),
      margem: lerNumero(form.margem),
      debito: lerNumero(form.debito),
      credito: lerNumero(form.credito),
      pix: lerNumero(form.pix),
      comissao: lerNumero(form.comissao),
    };
    const erro =
      n.meta < 0 || n.caixa < 0
        ? tx("Meta e caixa mínimo não podem ser negativos.", "Os valores não podem ser negativos.")
        : n.margem < 0 || n.margem > 500
          ? tx("A margem de segurança precisa ficar entre 0% e 500%.", "A margem tem que ser de 0% a 500%.")
          : [n.debito, n.credito, n.pix].some((x) => x < 0 || x > 30)
            ? tx("As taxas da maquininha precisam ficar entre 0% e 30%.", "As taxas têm que ser de 0% a 30%.")
            : n.comissao < 0 || n.comissao > 100
              ? tx("A comissão padrão precisa ficar entre 0% e 100%.", "A comissão tem que ser de 0% a 100%.")
              : "";
    if (erro) {
      setErroLocal(erro);
      setEstado("invalido");
      return;
    }
    setEstado("salvando");
    await salvarConfig({
      metaMensal: Math.round(n.meta * 100) / 100,
      caixaMinimo: Math.round(n.caixa * 100) / 100,
      margemSeguranca: n.margem / 100,
      taxaDebito: n.debito / 100,
      taxaCredito: n.credito / 100,
      taxaPix: n.pix / 100,
      comissaoPadrao: n.comissao,
    });
    // salvarConfig não lança: em caso de falha ele desfaz e preenche erroDados.
    setEstado("salvo");
  }

  const previa = caixaSeguro({ ...config, caixaMinimo: lerNumero(form.caixa), margemSeguranca: lerNumero(form.margem) / 100 });

  return (
    <form onSubmit={salvar} className="space-y-5 max-w-3xl">
      <p className="text-sm text-muted">
        {tx("Esses valores valem só para a loja selecionada", "Vale só para a loja escolhida")}
        {nomeLoja ? <> (<span className="text-foreground font-medium">{nomeLoja}</span>)</> : null}.{" "}
        {tx("Troque a loja no topo do menu para configurar a outra.", "Troque a loja no menu para mudar a outra.")}
      </p>

      <section className="bg-card-bg border border-card-border rounded-xl p-5 space-y-3">
        <h3 className="font-semibold">{tx("Meta e caixa", "Meta e caixa")}</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Campo id="cfg-meta" label={tx("Meta de faturamento do mês (R$)", "Meta do mês (R$)")} ajuda={tx("0 = sem meta.", "0 = sem meta.")}>
            <input id="cfg-meta" inputMode="decimal" value={form.meta} onChange={muda("meta")} className={inputCls} />
          </Campo>
          <Campo id="cfg-caixa" label={tx("Caixa mínimo (R$)", "Mínimo no caixa (R$)")} ajuda={tx("Abaixo disso o Fluxo de Caixa avisa.", "Abaixo disso o site avisa.")}>
            <input id="cfg-caixa" inputMode="decimal" value={form.caixa} onChange={muda("caixa")} className={inputCls} />
          </Campo>
          <Campo id="cfg-margem" label={tx("Margem de segurança (%)", "Folga (%)")} ajuda={`${tx("Caixa ideal", "Caixa bom")}: ${cifra(previa)}`}>
            <input id="cfg-margem" inputMode="decimal" value={form.margem} onChange={muda("margem")} className={inputCls} />
          </Campo>
        </div>
      </section>

      <section className="bg-card-bg border border-card-border rounded-xl p-5 space-y-3">
        <h3 className="font-semibold">{tx("Taxas da maquininha", "Taxas da maquininha")}</h3>
        <p className="text-xs text-muted">
          {tx("Usadas para calcular a taxa automática nos lançamentos de entrada.", "O site desconta isso sozinho quando você lança uma venda.")}
        </p>
        <div className="grid grid-cols-3 gap-3">
          <Campo id="cfg-debito" label={tx("Débito (%)", "Débito (%)")}>
            <input id="cfg-debito" inputMode="decimal" value={form.debito} onChange={muda("debito")} className={inputCls} />
          </Campo>
          <Campo id="cfg-credito" label={tx("Crédito (%)", "Crédito (%)")}>
            <input id="cfg-credito" inputMode="decimal" value={form.credito} onChange={muda("credito")} className={inputCls} />
          </Campo>
          <Campo id="cfg-pix" label={tx("Pix (%)", "Pix (%)")}>
            <input id="cfg-pix" inputMode="decimal" value={form.pix} onChange={muda("pix")} className={inputCls} />
          </Campo>
        </div>
      </section>

      <section className="bg-card-bg border border-card-border rounded-xl p-5 space-y-3">
        <h3 className="font-semibold">{tx("Comissão", "Comissão")}</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Campo
            id="cfg-comissao"
            label={tx("Comissão padrão (%)", "Comissão padrão (%)")}
            ajuda={tx("Usada para quem não tem % próprio.", "Para quem não tem % dele.")}
          >
            <input id="cfg-comissao" inputMode="decimal" value={form.comissao} onChange={muda("comissao")} className={inputCls} />
          </Campo>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={estado === "salvando"} className={`${botaoPrimario} sm:w-auto sm:px-8`}>
          {estado === "salvando" ? tx("Salvando…", "Salvando…") : tx("Salvar", "Salvar")}
        </button>
        <span role="status" className="text-sm">
          {estado === "invalido" && <span className="text-danger">{erroLocal}</span>}
          {estado === "salvo" &&
            (erroDados ? (
              <span className="text-danger">{tx("Não foi possível salvar", "Não salvou")}: {erroDados}</span>
            ) : (
              <span className="text-success">{tx("Salvo", "Salvo")}</span>
            ))}
        </span>
      </div>
    </form>
  );
}
