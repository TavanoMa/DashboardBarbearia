"use client";

import { useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { useFinanceiroLocal } from "@/hooks/useFinanceiroLocal";
import { TIPOS_CONTA } from "@/lib/financeiro";
import { Campo, Mensagem, botaoPrimario, inputCls, lerNumero, novoId, numeroBr, tdCls, thCls } from "./ui";

const VAZIO = { id: "", nome: "", tipo: TIPOS_CONTA[0] as string, saldo: "" };

export default function ContasBancariasAba() {
  const { hoje, dados, salvarContaBancaria, removerContaBancaria, cifraNum, modoBarbeiro } = useFinanceiroLocal();
  const tx = (normal: string, barbeiro: string) => (modoBarbeiro ? barbeiro : normal);
  const [form, setForm] = useState(VAZIO);
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);
  const editando = form.id !== "";
  const contas = dados.contasBancarias;
  const total = contas.reduce((s, c) => s + c.saldoInicial, 0);

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    const nome = form.nome.trim();
    if (!nome) return setMsg({ ok: false, texto: tx("Dê um nome para a conta (ex.: Nubank PJ).", "Coloque o nome da conta.") });
    const repetida = contas.some((c) => c.id !== form.id && c.nome.trim().toLowerCase() === nome.toLowerCase());
    if (repetida) return setMsg({ ok: false, texto: tx("Já existe uma conta com esse nome.", "Já tem uma conta com esse nome.") });
    if (form.saldo.trim() && !/\d/.test(form.saldo)) return setMsg({ ok: false, texto: tx("Saldo inválido.", "Valor errado.") });
    salvarContaBancaria({ id: form.id || novoId("cb"), nome, tipo: form.tipo, saldoInicial: lerNumero(form.saldo) });
    setMsg({ ok: true, texto: editando ? tx("Conta atualizada.", "Atualizado.") : tx("Conta cadastrada.", "Salvo.") });
    setForm(VAZIO);
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[340px_1fr] gap-5 items-start">
      <form onSubmit={salvar} className="bg-card-bg border border-card-border rounded-xl p-5 space-y-3 min-w-0">
        <h3 className="font-semibold">{editando ? tx("Editar conta", "Mudar conta") : tx("Nova conta", "Nova conta")}</h3>
        <Campo id="cb-nome" label={tx("Nome", "Nome")}>
          <input id="cb-nome" value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} placeholder="Nubank PJ, Caixa da loja…" className={inputCls} />
        </Campo>
        <Campo id="cb-tipo" label={tx("Tipo", "Tipo")}>
          <select id="cb-tipo" value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })} className={inputCls}>
            {TIPOS_CONTA.map((t) => (
              <option key={t}>{t}</option>
            ))}
            {!TIPOS_CONTA.some((t) => t === form.tipo) && <option>{form.tipo}</option>}
          </select>
        </Campo>
        <Campo
          id="cb-saldo"
          label={tx("Saldo inicial (R$)", "Quanto tinha no começo (R$)")}
          ajuda={tx(
            `Saldo da conta no dia 1º de janeiro de ${hoje.getFullYear()} — ou, se começou a usar o sistema depois, o saldo no dia em que começou. Pode ser negativo.`,
            `Quanto tinha nessa conta em 1º de janeiro de ${hoje.getFullYear()} (ou no dia que começou a usar o site).`
          )}
        >
          <input id="cb-saldo" inputMode="decimal" placeholder="0,00" value={form.saldo} onChange={(e) => setForm({ ...form, saldo: e.target.value })} className={inputCls} />
        </Campo>
        <button type="submit" className={botaoPrimario}>
          {editando ? tx("Salvar alterações", "Salvar") : tx("Cadastrar conta", "Salvar")}
        </button>
        {editando && (
          <button type="button" onClick={() => { setForm(VAZIO); setMsg(null); }} className="w-full py-2 rounded-lg border border-card-border text-sm text-muted hover:text-foreground">
            {tx("Cancelar edição", "Cancelar")}
          </button>
        )}
        <Mensagem msg={msg} />
      </form>

      <div className="space-y-3 min-w-0">
        <div>
          <h3 className="font-semibold">
            {tx("Contas cadastradas", "Suas contas")} <span className="text-muted font-normal">({contas.length})</span>
          </h3>
          <p className="text-sm text-muted">
            {tx(
              "O Fluxo de Caixa soma o saldo inicial de todas as contas com os lançamentos para saber quanto dinheiro a loja tem.",
              "O site soma o que tinha nas contas com o que entrou e saiu para saber quanto tem hoje."
            )}
          </p>
        </div>
        <div className="overflow-x-auto bg-card-bg border border-card-border rounded-xl">
          {contas.length === 0 ? (
            <p className="p-8 text-center text-sm text-muted">
              {tx("Nenhuma conta cadastrada. Sem isso o Fluxo de Caixa mostra só o resultado do período, não o saldo real.", "Nenhuma conta ainda. Cadastre para o caixa ficar certo.")}
            </p>
          ) : (
            <table className="w-full text-sm tabular-nums">
              <thead>
                <tr className="border-b border-card-border text-left">
                  <th className={thCls}>{tx("Conta", "Conta")}</th>
                  <th className={thCls}>{tx("Tipo", "Tipo")}</th>
                  <th className={`${thCls} text-right`}>{tx("Saldo inicial", "Tinha no começo")}</th>
                  <th className="px-2" />
                </tr>
              </thead>
              <tbody>
                {contas.map((c) => (
                  <tr key={c.id} className={`border-b border-card-border/60 last:border-0 ${form.id === c.id ? "bg-accent/10" : "hover:bg-foreground/[0.03]"}`}>
                    <td className={`${tdCls} font-medium`}>{c.nome}</td>
                    <td className={`${tdCls} text-muted text-xs`}>{c.tipo}</td>
                    <td className={`${tdCls} text-right font-mono ${c.saldoInicial < 0 ? "text-danger" : ""}`}>{cifraNum(c.saldoInicial)}</td>
                    <td className="px-2 py-2 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setForm({ id: c.id, nome: c.nome, tipo: c.tipo, saldo: numeroBr(c.saldoInicial) });
                          setMsg(null);
                        }}
                        title={tx("Editar", "Mudar")}
                        aria-label="Editar"
                        className="p-1.5 rounded text-muted hover:text-accent hover:bg-accent/10"
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(tx(`Remover a conta "${c.nome}"? Os lançamentos ligados a ela continuam salvos.`, `Apagar a conta "${c.nome}"?`))) {
                            removerContaBancaria(c.id);
                            if (form.id === c.id) setForm(VAZIO);
                          }
                        }}
                        title={tx("Remover", "Apagar")}
                        aria-label="Remover"
                        className="p-1.5 rounded text-muted hover:text-danger hover:bg-danger/10"
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-card-border font-semibold">
                  <td className={tdCls} colSpan={2}>{tx("Total", "Total")}</td>
                  <td className={`${tdCls} text-right font-mono ${total < 0 ? "text-danger" : ""}`}>{cifraNum(total)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
