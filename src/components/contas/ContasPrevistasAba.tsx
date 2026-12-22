"use client";

import { useMemo, useState } from "react";
import { Check, RotateCcw, Trash2 } from "lucide-react";
import Pill from "@/components/financeiro/Pill";
import { useFinanceiroLocal } from "@/hooks/useFinanceiroLocal";
import { ddmm, diaSemana, isoDate, statusConta, type ContaPrevista, type StatusConta } from "@/lib/financeiro";
import { CardResumo, Campo, Mensagem, botaoPrimario, inputCls, lerNumero, novoId, tdCls, thCls } from "./ui";

const TOM: Record<StatusConta, "pos" | "neg" | "warn" | "neu"> = {
  Pago: "pos",
  "Vence hoje": "warn",
  Vencido: "neg",
  "A vencer": "neu",
};

/** Mesmo dia em N meses depois; dia 31 vira o último dia do mês quando ele não existe. */
function somarMeses(iso: string, n: number): string {
  const [a, m, d] = iso.split("-").map(Number);
  const ultimo = new Date(a, m - 1 + n + 1, 0).getDate();
  return isoDate(new Date(a, m - 1 + n, Math.min(d, ultimo)));
}

export default function ContasPrevistasAba({ tipo }: { tipo: "pagar" | "receber" }) {
  const { hoje, dados, adicionarConta, removerConta, marcarPago, cifra, cifraNum, modoBarbeiro } = useFinanceiroLocal();
  const tx = (normal: string, barbeiro: string) => (modoBarbeiro ? barbeiro : normal);
  const hojeIso = isoDate(hoje);
  const pagar = tipo === "pagar";

  const [mes, setMes] = useState(hojeIso.slice(0, 7));
  const [form, setForm] = useState({ descricao: "", valor: "", vencimento: hojeIso, repetir: "1" });
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);

  const resumo = useMemo(() => {
    const doTipo = dados.contasPrevistas.filter((c) => c.tipo === tipo);
    const doMes = doTipo
      .filter((c) => c.vencimento.slice(0, 7) === mes)
      .sort((a, b) => a.vencimento.localeCompare(b.vencimento));
    const soma = (lista: ContaPrevista[]) => lista.reduce((s, c) => s + c.valor, 0);
    const por = (s: StatusConta) => doMes.filter((c) => statusConta(c, hojeIso) === s);
    // Vencidas de meses anteriores continuam aparecendo no card (planilha: VENCIDO).
    const vencidasTodas = doTipo.filter((c) => statusConta(c, hojeIso) === "Vencido");
    return {
      lista: doMes,
      aVencer: soma(por("A vencer")),
      venceHoje: soma(por("Vence hoje")),
      vencido: soma(vencidasTodas),
      qtdVencido: vencidasTodas.length,
      pago: soma(por("Pago")),
      total: soma(doMes),
    };
  }, [dados.contasPrevistas, tipo, mes, hojeIso]);

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    const valor = lerNumero(form.valor);
    const descricao = form.descricao.trim();
    if (!descricao) return setMsg({ ok: false, texto: tx("Escreva a descrição da conta.", "Escreva o que é essa conta.") });
    if (valor <= 0) return setMsg({ ok: false, texto: tx("O valor precisa ser maior que zero.", "Coloque um valor maior que zero.") });
    if (!form.vencimento) return setMsg({ ok: false, texto: tx("Informe a data de vencimento.", "Coloque a data.") });
    const n = Math.min(60, Math.max(1, parseInt(form.repetir, 10) || 1));
    for (let i = 0; i < n; i++) {
      adicionarConta({
        id: novoId(pagar ? "cp" : "cr"),
        tipo,
        vencimento: somarMeses(form.vencimento, i),
        descricao: n > 1 ? `${descricao} (${i + 1}/${n})` : descricao,
        valor,
        pago: false,
      });
    }
    setMes(form.vencimento.slice(0, 7));
    setForm((f) => ({ ...f, descricao: "", valor: "", repetir: "1" }));
    setMsg({ ok: true, texto: n > 1 ? tx(`${n} contas salvas.`, `${n} contas salvas.`) : tx("Conta salva.", "Salvo.") });
  }

  const titulo = pagar ? tx("Contas a pagar", "Contas para pagar") : tx("Contas a receber", "Dinheiro para receber");
  const rotuloPago = pagar ? tx("Pago no mês", "Já pago") : tx("Recebido no mês", "Já recebido");

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <CardResumo label={tx("A vencer", "Ainda vai vencer")} valor={cifra(resumo.aVencer)} sub={tx("No mês selecionado", "Nesse mês")} />
        <CardResumo label={tx("Vence hoje", "Vence hoje")} valor={cifra(resumo.venceHoje)} tom={resumo.venceHoje > 0 ? "warn" : undefined} />
        <CardResumo
          label={tx("Vencido", "Atrasado")}
          valor={cifra(resumo.vencido)}
          sub={resumo.qtdVencido ? `${resumo.qtdVencido} ${resumo.qtdVencido === 1 ? "conta" : "contas"} ${tx("em atraso", "atrasadas")}` : tx("Nada em atraso", "Nada atrasado")}
          tom={resumo.vencido > 0 ? "neg" : undefined}
        />
        <CardResumo label={rotuloPago} valor={cifra(resumo.pago)} tom="pos" />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[340px_1fr] gap-5 items-start">
        <form onSubmit={salvar} className="bg-card-bg border border-card-border rounded-xl p-5 space-y-3 min-w-0">
          <h3 className="font-semibold">{pagar ? tx("Nova conta a pagar", "Nova conta para pagar") : tx("Nova conta a receber", "Novo valor para receber")}</h3>
          <Campo id={`${tipo}-desc`} label={tx("Descrição", "O que é")}>
            <input
              id={`${tipo}-desc`}
              value={form.descricao}
              onChange={(e) => setForm({ ...form, descricao: e.target.value })}
              placeholder={pagar ? "Aluguel, energia, fornecedor…" : "Plano mensal, parceria…"}
              className={inputCls}
            />
          </Campo>
          <div className="grid grid-cols-2 gap-2.5">
            <Campo id={`${tipo}-valor`} label={tx("Valor (R$)", "Valor (R$)")}>
              <input id={`${tipo}-valor`} inputMode="decimal" placeholder="0,00" value={form.valor} onChange={(e) => setForm({ ...form, valor: e.target.value })} className={inputCls} />
            </Campo>
            <Campo id={`${tipo}-venc`} label={tx("Vencimento", "Vence em")}>
              <input id={`${tipo}-venc`} type="date" value={form.vencimento} onChange={(e) => setForm({ ...form, vencimento: e.target.value })} className={inputCls} required />
            </Campo>
          </div>
          <Campo
            id={`${tipo}-rep`}
            label={tx("Repetir por quantos meses", "Repetir quantos meses")}
            ajuda={tx("Para conta fixa (aluguel, internet): cria uma conta por mês, no mesmo dia.", "Para conta que todo mês tem: cria uma por mês.")}
          >
            <input id={`${tipo}-rep`} type="number" min={1} max={60} step={1} value={form.repetir} onChange={(e) => setForm({ ...form, repetir: e.target.value })} className={inputCls} />
          </Campo>
          <button type="submit" className={botaoPrimario}>
            {tx("Salvar", "Salvar")}
          </button>
          <Mensagem msg={msg} />
        </form>

        <div className="space-y-3 min-w-0">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h3 className="font-semibold">
                {titulo} <span className="text-muted font-normal">({resumo.lista.length})</span>
              </h3>
              <p className="text-sm text-muted">
                {tx("Total do mês", "Total do mês")}: <span className="font-mono">{cifra(resumo.total)}</span>
              </p>
            </div>
            <label className="flex items-center gap-2 text-xs text-muted">
              {tx("Mês", "Mês")}
              <input type="month" value={mes} onChange={(e) => e.target.value && setMes(e.target.value)} className={`${inputCls} w-auto`} />
            </label>
          </div>

          <div className="overflow-x-auto bg-card-bg border border-card-border rounded-xl">
            {resumo.lista.length === 0 ? (
              <p className="p-8 text-center text-sm text-muted">{tx("Nenhuma conta neste mês.", "Nenhuma conta nesse mês.")}</p>
            ) : (
              <table className="w-full text-sm tabular-nums">
                <thead>
                  <tr className="border-b border-card-border text-left">
                    <th className={thCls}>{tx("Vencimento", "Vence")}</th>
                    <th className={thCls}>{tx("Descrição", "O que é")}</th>
                    <th className={`${thCls} text-right`}>{tx("Valor", "Valor")}</th>
                    <th className={thCls}>{tx("Status", "Situação")}</th>
                    <th className="px-2" />
                  </tr>
                </thead>
                <tbody>
                  {resumo.lista.map((c) => {
                    const st = statusConta(c, hojeIso);
                    return (
                      <tr key={c.id} className="border-b border-card-border/60 last:border-0 hover:bg-foreground/[0.03]">
                        <td className={`${tdCls} text-xs text-muted`}>
                          {ddmm(c.vencimento)} {diaSemana(c.vencimento)}
                        </td>
                        <td className={`${tdCls} max-w-[240px] truncate`}>{c.descricao}</td>
                        <td className={`${tdCls} text-right font-mono ${pagar ? "text-danger" : "text-success"}`}>{cifraNum(c.valor)}</td>
                        <td className={tdCls}>
                          <Pill tom={TOM[st]}>{st === "Pago" && !pagar ? tx("Recebido", "Recebido") : st}</Pill>
                        </td>
                        <td className="px-2 py-2 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => marcarPago(c.id, !c.pago)}
                            title={c.pago ? tx("Desfazer pagamento", "Voltar para não pago") : pagar ? tx("Marcar como pago", "Marcar pago") : tx("Marcar como recebido", "Marcar recebido")}
                            aria-label={c.pago ? "Desfazer" : "Marcar pago"}
                            className={`p-1.5 rounded ${c.pago ? "text-muted hover:bg-foreground/5" : "text-success hover:bg-success/10"}`}
                          >
                            {c.pago ? <RotateCcw size={14} /> : <Check size={14} />}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(tx(`Remover "${c.descricao}"?`, `Apagar "${c.descricao}"?`))) removerConta(c.id);
                            }}
                            title={tx("Remover", "Apagar")}
                            aria-label="Remover"
                            className="p-1.5 rounded text-muted hover:text-danger hover:bg-danger/10"
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
          <p className="text-xs text-muted">
            {tx(
              "Contas em aberto entram na Projeção do Fluxo de Caixa. Ao marcar como paga, lance a saída em Lançamentos para ela entrar no DRE.",
              "O que está em aberto entra na previsão do caixa. Quando pagar, lance a saída em Lançamentos."
            )}
          </p>
        </div>
      </div>
    </div>
  );
}
