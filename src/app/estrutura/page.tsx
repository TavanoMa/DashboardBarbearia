"use client";

import { useMemo, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import Header from "@/components/Header";
import ModoBarbeiroToggle from "@/components/ModoBarbeiroToggle";
import { Barras, Card, Carregando, Secao, pct } from "@/components/painel/ui";
import { FormCusto, FormDivida } from "@/components/estrutura/Formularios";
import { useFinanceiroLocal } from "@/hooks/useFinanceiroLocal";
import { NOMES_MES, isoDate } from "@/lib/financeiro";
import {
  baseUltimosMeses,
  calcSaude,
  lerCustos,
  lerDividas,
  resumoDividas,
  resumoPorSetor,
  type CustoFixo,
  type Divida,
  type Situacao,
} from "@/lib/estrutura";

const thCls = "px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-muted whitespace-nowrap";
const tdCls = "px-3 py-2.5 whitespace-nowrap";

const COR_SITUACAO: Record<Situacao, string> = {
  SAUDÁVEL: "border-success/50 bg-success/10 text-success",
  APERTADO: "border-warning/60 bg-warning/10 text-warning",
  ATENÇÃO: "border-warning/60 bg-warning/10 text-warning",
  CRÍTICO: "border-danger/50 bg-danger/10 text-danger",
  "SEM DADOS": "border-card-border bg-card-bg text-muted",
};

function Linha({ label, valor, destaque, dica }: { label: string; valor: string; destaque?: "pos" | "neg"; dica?: string }) {
  return (
    <div className="flex justify-between gap-3 py-2 border-b border-card-border/60 last:border-0">
      <dt className="text-muted text-sm">
        {label}
        {dica && <span className="block text-[11px] text-muted/70">{dica}</span>}
      </dt>
      <dd className={`font-mono tabular-nums text-sm text-right ${destaque === "pos" ? "text-success" : destaque === "neg" ? "text-danger" : ""}`}>{valor}</dd>
    </div>
  );
}

function BotoesLinha({ onEditar, onRemover }: { onEditar: () => void; onRemover: () => void }) {
  return (
    <div className="flex justify-end gap-1">
      <button type="button" onClick={onEditar} aria-label="Editar" title="Editar" className="p-1.5 rounded-md text-muted hover:text-accent hover:bg-accent/10">
        <Pencil size={14} />
      </button>
      <button type="button" onClick={onRemover} aria-label="Remover" title="Remover" className="p-1.5 rounded-md text-muted hover:text-danger hover:bg-danger/10">
        <Trash2 size={14} />
      </button>
    </div>
  );
}

function BotaoNovo({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-accent/40 bg-accent/5 text-accent text-sm font-medium hover:bg-accent/10 transition-colors"
    >
      <Plus size={16} />
      {children}
    </button>
  );
}

export default function EstruturaPage() {
  const { pronto, hoje, dados, extras, salvarExtra, removerExtra, cifra, modoBarbeiro, erroDados } = useFinanceiroLocal();
  const tx = (normal: string, barbeiro: string) => (modoBarbeiro ? barbeiro : normal);
  // null = fechado; "novo" = formulário vazio; id = editando.
  const [formCusto, setFormCusto] = useState<string | null>(null);
  const [formDivida, setFormDivida] = useState<string | null>(null);

  const custos = useMemo(() => lerCustos(extras.custosFixos), [extras.custosFixos]);
  const dividas = useMemo(() => lerDividas(extras.dividas), [extras.dividas]);
  const setores = useMemo(() => resumoPorSetor(custos), [custos]);
  const rDividas = useMemo(() => resumoDividas(dividas, hoje), [dividas, hoje]);
  const base = useMemo(() => baseUltimosMeses(dados.lancamentos, hoje, NOMES_MES), [dados.lancamentos, hoje]);
  const saude = useMemo(
    () => calcSaude(base, setores.total, rDividas.parcelasMes, rDividas.saldo),
    [base, setores.total, rDividas.parcelasMes, rDividas.saldo]
  );

  const header = (
    <Header
      title={tx("Estrutura financeira", "Custos e dívidas")}
      subtitle={tx("Custos fixos, dívidas e saúde financeira", "Quanto a loja precisa vender para se pagar")}
      hideDateRange
      actions={<ModoBarbeiroToggle />}
    />
  );

  if (!pronto) {
    return (
      <>
        {header}
        <main className="flex-1 p-6">
          <Carregando />
        </main>
      </>
    );
  }

  const salvarCusto = (c: CustoFixo) => {
    salvarExtra("custosFixos", c);
    setFormCusto(null);
  };
  const salvarDivida = (d: Divida) => {
    salvarExtra("dividas", d);
    setFormDivida(null);
  };
  const remover = (colecao: "custosFixos" | "dividas", id: string, nome: string) => {
    if (window.confirm(`Remover "${nome}"? Essa ação não pode ser desfeita.`)) removerExtra(colecao, id);
  };

  const custoEditando = formCusto && formCusto !== "novo" ? custos.find((c) => c.id === formCusto) || null : null;
  const dividaEditando = formDivida && formDivida !== "novo" ? dividas.find((d) => d.id === formDivida) || null : null;
  const baseTexto = base.length
    ? tx(`média de ${base.map((m) => m.nome).join(", ")}`, `média de ${base.map((m) => m.nome).join(", ")}`)
    : tx("ainda sem meses com venda", "ainda sem vendas");

  return (
    <>
      {header}
      <main className="flex-1 p-4 sm:p-6 space-y-8 overflow-auto">
        {erroDados && (
          <div role="alert" className="rounded-xl border border-danger/50 bg-danger/10 px-4 py-3 text-sm text-danger">
            {tx("Não foi possível salvar no servidor: ", "Não salvou: ")}
            {erroDados}
          </div>
        )}

        {/* 1. SAÚDE FINANCEIRA */}
        <Secao
          titulo={tx("Saúde financeira", "A loja se paga?")}
          nota={tx(`Base: ${baseTexto}.`, `Base: ${baseTexto}.`)}
        >
          <div className={`rounded-xl border px-4 py-3 ${COR_SITUACAO[saude.situacao]}`}>
            <p className="text-xs font-medium opacity-80">{tx("Situação", "Como está")}</p>
            <p className="text-xl font-bold">{saude.situacao}</p>
            <p className="text-sm text-foreground/80">{saude.explicacao}</p>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Card
              label={tx("Ponto de equilíbrio (só custos fixos)", "Precisa vender p/ pagar os custos")}
              valor={saude.pontoEquilibrio === null ? "—" : cifra(saude.pontoEquilibrio)}
              sub={tx("Faturamento mínimo por mês", "Por mês")}
            />
            <Card
              label={tx("Ponto de equilíbrio (com dívidas)", "Precisa vender p/ pagar tudo")}
              valor={saude.pontoEquilibrioDividas === null ? "—" : cifra(saude.pontoEquilibrioDividas)}
              sub={tx("Custos fixos + parcelas", "Custos + parcelas")}
            />
            <Card label={tx("Faturamento médio mensal", "Vende por mês, em média")} valor={cifra(saude.faturamentoMedio)} />
            <Card
              label={tx("Margem de segurança", "Folga")}
              valor={saude.margemSeguranca === null ? "—" : cifra(saude.margemSeguranca)}
              sub={pct(saude.margemSegurancaPct)}
              tom={saude.margemSeguranca === null ? undefined : saude.margemSeguranca >= 0 ? "pos" : "neg"}
            />
          </div>
          <dl className="bg-card-bg border border-card-border rounded-xl px-4 py-1">
            <Linha
              label={tx("% Custo variável", "Gasto que acompanha as vendas")}
              dica={tx("Taxas de cartão, comissões, peças/insumos e impostos ÷ faturamento", "Taxa da maquininha, comissão, produtos e impostos")}
              valor={pct(saude.pctCustoVariavel)}
            />
            <Linha label={tx("Margem de contribuição", "Sobra de cada venda")} valor={pct(saude.margemContribuicao)} />
            <Linha label={tx("Custos fixos / mês", "Custos fixos por mês")} valor={cifra(saude.custosFixos)} />
            <Linha label={tx("Parcelas de dívidas / mês", "Parcelas por mês")} valor={cifra(saude.parcelas)} />
            <Linha label={tx("Compromisso mensal total", "Total a pagar por mês")} valor={cifra(saude.compromisso)} />
            <Linha
              label={tx("Resultado estimado do mês", "Deve sobrar por mês")}
              valor={saude.resultadoEstimado === null ? "—" : cifra(saude.resultadoEstimado)}
              destaque={saude.resultadoEstimado === null ? undefined : saude.resultadoEstimado >= 0 ? "pos" : "neg"}
            />
            <Linha label={tx("Peso das parcelas no faturamento", "Parcelas ÷ vendas")} valor={pct(saude.pesoParcelas)} />
            <Linha label={tx("Saldo total das dívidas", "Total que ainda deve")} valor={cifra(saude.saldoDividas)} />
            <Linha
              label={tx("Dívida em meses de faturamento", "A dívida equivale a")}
              valor={saude.dividaEmMeses === null ? "—" : `${saude.dividaEmMeses.toLocaleString("pt-BR")} ${tx("meses", "meses de vendas")}`}
            />
          </dl>
        </Secao>

        {/* 2. CUSTOS FIXOS */}
        <Secao
          titulo={tx("Custos fixos mensais", "Custos fixos (todo mês)")}
          nota={tx("O que a loja paga todo mês, vendendo ou não.", "O que você paga todo mês, vendendo ou não.")}
          acao={formCusto === null ? <BotaoNovo onClick={() => setFormCusto("novo")}>{tx("Novo custo fixo", "Adicionar custo")}</BotaoNovo> : undefined}
        >
          {formCusto !== null && (
            <FormCusto key={formCusto} inicial={custoEditando} onSalvar={salvarCusto} onCancelar={() => setFormCusto(null)} />
          )}
          {custos.length === 0 ? (
            <p className="text-sm text-muted bg-card-bg border border-card-border rounded-xl px-4 py-3">
              {tx(
                "Nenhum custo fixo cadastrado. Cadastre aluguel, salários, contador, sistema etc. para calcular o ponto de equilíbrio.",
                "Nenhum custo cadastrado. Coloque aluguel, salários, contador, sistema… para saber quanto precisa vender."
              )}
            </p>
          ) : (
            <div className="grid gap-3 lg:grid-cols-3">
              <div className="lg:col-span-2 overflow-x-auto bg-card-bg border border-card-border rounded-xl">
                <table className="w-full text-sm tabular-nums">
                  <thead>
                    <tr className="border-b border-card-border text-left">
                      <th className={thCls}>Descrição</th>
                      <th className={thCls}>Setor</th>
                      <th className={thCls}>Categoria</th>
                      <th className={`${thCls} text-right`}>Valor</th>
                      <th className={`${thCls} text-center`}>Venc.</th>
                      <th className={thCls}>Forma</th>
                      <th className={thCls} />
                    </tr>
                  </thead>
                  <tbody>
                    {[...custos]
                      .sort((a, b) => b.valorMensal - a.valorMensal)
                      .map((c) => (
                        <tr key={c.id} className="border-b border-card-border/60">
                          <td className={tdCls}>
                            {c.descricao}
                            {(c.subcategoria || c.observacao) && (
                              <span className="block text-[11px] text-muted">{[c.subcategoria, c.observacao].filter(Boolean).join(" · ")}</span>
                            )}
                          </td>
                          <td className={tdCls}>{c.setor}</td>
                          <td className={`${tdCls} max-w-56 truncate`} title={c.categoria}>{c.categoria || "—"}</td>
                          <td className={`${tdCls} text-right font-mono`}>{cifra(c.valorMensal)}</td>
                          <td className={`${tdCls} text-center`}>{c.diaVencimento ?? "—"}</td>
                          <td className={tdCls}>{c.forma || "—"}</td>
                          <td className="px-2 py-2">
                            <BotoesLinha onEditar={() => setFormCusto(c.id)} onRemover={() => remover("custosFixos", c.id, c.descricao)} />
                          </td>
                        </tr>
                      ))}
                  </tbody>
                  <tfoot>
                    <tr className="font-semibold">
                      <td className={tdCls} colSpan={3}>{tx("Total de custos fixos mensais", "Total por mês")}</td>
                      <td className={`${tdCls} text-right font-mono`}>{cifra(setores.total)}</td>
                      <td colSpan={3} />
                    </tr>
                  </tfoot>
                </table>
              </div>
              <Barras
                titulo={tx("Resumo por setor", "Por setor")}
                itens={setores.linhas.map((l) => ({ nome: l.setor, total: l.valor }))}
                formatar={cifra}
                vazio="—"
              />
            </div>
          )}
        </Secao>

        {/* 3. DÍVIDAS */}
        <Secao
          titulo={tx("Cadastro de dívidas", "Dívidas")}
          nota={tx("Empréstimos, financiamentos, parcelamentos e contas atrasadas.", "Empréstimos, parcelamentos e contas atrasadas.")}
          acao={formDivida === null ? <BotaoNovo onClick={() => setFormDivida("novo")}>{tx("Nova dívida", "Adicionar dívida")}</BotaoNovo> : undefined}
        >
          {formDivida !== null && (
            <FormDivida
              key={formDivida}
              inicial={dividaEditando}
              hojeIso={isoDate(hoje)}
              onSalvar={salvarDivida}
              onCancelar={() => setFormDivida(null)}
            />
          )}
          {dividas.length === 0 ? (
            <p className="text-sm text-muted bg-card-bg border border-card-border rounded-xl px-4 py-3">
              {tx("Nenhuma dívida cadastrada.", "Nenhuma dívida cadastrada.")}
            </p>
          ) : (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <Card label={tx("Dívida total", "Total das dívidas")} valor={cifra(rDividas.valorTotal)} />
                <Card label={tx("Total pago", "Já pagou")} valor={cifra(rDividas.totalPago)} sub={pct(rDividas.pctQuitado)} tom="pos" />
                <Card label={tx("Saldo devedor", "Falta pagar")} valor={cifra(rDividas.saldo)} tom={rDividas.saldo > 0 ? "neg" : undefined} />
                <Card
                  label={tx("Parcelas por mês (ativas)", "Parcelas por mês")}
                  valor={cifra(rDividas.parcelasMes)}
                  sub={rDividas.mesesParaQuitar === null ? undefined : `${tx("Quita tudo em", "Termina em")} ${rDividas.mesesParaQuitar} ${tx("meses", "meses")}`}
                />
              </div>
              <div className="overflow-x-auto bg-card-bg border border-card-border rounded-xl">
                <table className="w-full text-sm tabular-nums">
                  <thead>
                    <tr className="border-b border-card-border text-left">
                      <th className={thCls}>Credor</th>
                      <th className={`${thCls} text-right`}>Total</th>
                      <th className={`${thCls} text-right`}>Parcela</th>
                      <th className={`${thCls} text-center`}>Pagas</th>
                      <th className={`${thCls} text-right`}>Juros a.m.</th>
                      <th className={`${thCls} text-right`}>Pago</th>
                      <th className={`${thCls} text-right`}>Saldo devedor</th>
                      <th className={`${thCls} text-right`}>% quitado</th>
                      <th className={thCls}>Quitação prevista</th>
                      <th className={thCls} />
                    </tr>
                  </thead>
                  <tbody>
                    {rDividas.lista.map((d) => (
                      <tr key={d.id} className="border-b border-card-border/60">
                        <td className={tdCls}>
                          {d.credor}
                          {(d.categoria || d.subcategoria) && (
                            <span className="block text-[11px] text-muted max-w-64 truncate" title={d.categoria}>
                              {[d.subcategoria, d.categoria].filter(Boolean).join(" · ")}
                            </span>
                          )}
                        </td>
                        <td className={`${tdCls} text-right font-mono`}>{cifra(d.valorTotal)}</td>
                        <td className={`${tdCls} text-right font-mono`}>{d.valorParcela ? cifra(d.valorParcela) : "—"}</td>
                        <td className={`${tdCls} text-center`}>{d.parcelas ? `${d.parcelasPagas}/${d.parcelas}` : d.parcelasPagas}</td>
                        <td className={`${tdCls} text-right`}>{d.jurosMes ? `${d.jurosMes.toLocaleString("pt-BR")}%` : "—"}</td>
                        <td className={`${tdCls} text-right font-mono`}>{cifra(d.totalPago)}</td>
                        <td className={`${tdCls} text-right font-mono ${d.saldo > 0 ? "text-danger" : "text-success"}`}>{cifra(d.saldo)}</td>
                        <td className={`${tdCls} text-right`}>{pct(d.pctQuitado, 0)}</td>
                        <td className={tdCls}>{d.quitacao || "—"}</td>
                        <td className="px-2 py-2">
                          <BotoesLinha onEditar={() => setFormDivida(d.id)} onRemover={() => remover("dividas", d.id, d.credor)} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {rDividas.porCategoria.length > 1 && (
                <Barras
                  titulo={tx("Saldo devedor por categoria", "O que deve, por tipo")}
                  itens={rDividas.porCategoria.map((c) => ({ nome: c.categoria, total: c.saldo }))}
                  formatar={cifra}
                  cor="bg-danger/70"
                  vazio="—"
                />
              )}
            </>
          )}
        </Secao>
      </main>
    </>
  );
}
