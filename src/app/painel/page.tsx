"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import Header from "@/components/Header";
import ModoBarbeiroToggle from "@/components/ModoBarbeiroToggle";
import MesSelect from "@/components/financeiro/MesSelect";
import GraficoAno from "@/components/painel/GraficoAno";
import { Abas, Barras, Card, Carregando, Secao, dataBr, pct, pctSinal, tomDe } from "@/components/painel/ui";
import { useFinanceiroLocal } from "@/hooks/useFinanceiroLocal";
import { mesRelativo } from "@/lib/financeiro";
import { resumoAno, resumoMes, variacao, type LinhaAno } from "@/lib/painel";
import { lerDividas, resumoDividas } from "@/lib/estrutura";

type Aba = "ano" | "mes";

const nomeMes = (l: LinhaAno | null) => (l ? l.nome.charAt(0).toUpperCase() + l.nome.slice(1) : "—");
const diaSemanaLonga = (iso: string) =>
  new Date(iso + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "long" });
const inteiro = (n: number | null, casas = 0) =>
  n === null ? "—" : n.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });

export default function PainelPage() {
  const { pronto, hoje, dados, appbarber, extras, config, cifra, modoBarbeiro, carregandoEntradas, erroEntradas } =
    useFinanceiroLocal();
  const tx = (normal: string, barbeiro: string) => (modoBarbeiro ? barbeiro : normal);
  const [aba, setAba] = useState<Aba>("ano");
  const [ano, setAno] = useState(() => hoje.getFullYear());
  const [offset, setOffset] = useState(0);
  const comandas = appbarber?.comandas ?? null;

  const anual = useMemo(
    () => resumoAno(dados.lancamentos, comandas, ano, config.metaMensal, hoje),
    [dados.lancamentos, comandas, ano, config.metaMensal, hoje]
  );

  const mensal = useMemo(() => {
    const p = mesRelativo(hoje, offset);
    const ant = mesRelativo(hoje, offset - 1);
    const atual = resumoMes(dados.lancamentos, comandas, p.ano, p.mes, config.metaMensal, p.ateDia);
    // Mês em andamento: compara com os mesmos dias do mês anterior.
    const anterior = resumoMes(dados.lancamentos, comandas, ant.ano, ant.mes, config.metaMensal, p.fechado ? undefined : p.ateDia);
    return { p, atual, anterior };
  }, [dados.lancamentos, comandas, hoje, offset, config.metaMensal]);

  const dividas = useMemo(() => resumoDividas(lerDividas(extras.dividas), hoje), [extras.dividas, hoje]);

  const header = (
    <Header
      title={tx("Painel", "Resumo")}
      subtitle={aba === "ano" ? tx(`Ano ${ano}`, `Ano de ${ano}`) : mesRelativo(hoje, offset).nome}
      hideDateRange
      actions={
        <>
          {aba === "ano" ? (
            <select
              aria-label="Ano"
              value={ano}
              onChange={(e) => setAno(Number(e.target.value))}
              className="rounded-lg border border-card-border bg-background px-3 py-1.5 text-sm outline-none focus:border-accent"
            >
              {[hoje.getFullYear(), hoje.getFullYear() - 1].map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          ) : (
            <MesSelect value={offset} onChange={setOffset} />
          )}
          <ModoBarbeiroToggle />
        </>
      }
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

  const { atual, anterior, p } = mensal;
  const semMeta = config.metaMensal <= 0;
  const vsAnterior = (a: number | null, b: number | null) => {
    const v = variacao(a, b);
    return v === null ? tx("sem base no mês anterior", "sem mês anterior para comparar") : `${pctSinal(v)} ${tx("vs. mês anterior", "que o mês passado")}`;
  };

  return (
    <>
      {header}
      <main className="flex-1 p-4 sm:p-6 space-y-6 overflow-auto">
        {carregandoEntradas && (
          <div role="status" className="flex items-center gap-2 rounded-xl border border-card-border bg-card-bg px-4 py-3 text-sm text-muted">
            <Loader2 size={16} className="animate-spin" />
            {tx("Carregando as vendas do AppBarber…", "Buscando as vendas no AppBarber…")}
          </div>
        )}
        {erroEntradas && !carregandoEntradas && (
          <div role="alert" className="rounded-xl border border-warning/60 bg-warning/10 px-4 py-3 text-sm">
            {tx("Não foi possível trazer as vendas do AppBarber agora; os números mostram só o que já estava salvo.", "O AppBarber não respondeu agora; aparece só o que já estava salvo.")}
          </div>
        )}

        <Abas<Aba>
          abas={[
            { id: "ano", nome: tx("Ano (Dash Anual)", "O ano todo") },
            { id: "mes", nome: tx("Mês (Dash Mensal)", "Mês a mês") },
          ]}
          valor={aba}
          onChange={setAba}
        />

        {aba === "ano" ? (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <Card label={tx("Faturamento anual", "Vendeu no ano")} valor={cifra(anual.total.faturamento)} sub={`${inteiro(anual.total.qtdVendas)} ${tx("vendas", "atendimentos/vendas")}`} />
              <Card label={tx("Saídas anuais", "Gastou no ano")} valor={cifra(anual.total.saidas)} tom="neg" sub={`${tx("Taxas de cartão", "Taxa da maquininha")}: ${cifra(anual.total.taxas)}`} />
              <Card label={tx("Caixa gerado no ano", "Sobrou no ano")} valor={cifra(anual.total.caixaGerado)} tom={tomDe(anual.total.caixaGerado)} sub={tx("Faturamento − taxas − saídas", "Vendeu − taxa − gastos")} />
              <Card label={tx("Margem de caixa", "Quanto sobra de cada R$ 100")} valor={pct(anual.total.margem)} tom={tomDe(anual.total.margem)} />
              <Card label={tx("Média mensal de faturamento", "Vende por mês, em média")} valor={cifra(anual.mediaFaturamento)} sub={tx("Só meses com venda", "Contando só meses com venda")} />
              <Card label={tx("Média mensal de saídas", "Gasta por mês, em média")} valor={cifra(anual.mediaSaidas)} />
              <Card
                label={tx("Melhor mês (faturamento)", "Mês que mais vendeu")}
                valor={nomeMes(anual.melhorMes)}
                sub={anual.melhorMes ? cifra(anual.melhorMes.faturamento) : undefined}
              />
              <Card
                label={tx("Meses com caixa positivo", "Meses que sobrou dinheiro")}
                valor={`${anual.mesesPositivos} de ${anual.mesesComMovimento || 12}`}
                sub={tx("Entre os meses com movimento", "Dos meses com movimento")}
              />
            </div>

            <Secao titulo={tx("Gráfico anual — faturamento × saídas × caixa gerado", "Vendas × gastos no ano")}>
              <div className="bg-card-bg border border-card-border rounded-xl p-4">
                <GraficoAno linhas={anual.linhas} />
              </div>
            </Secao>

            <Secao titulo={tx("Resumo mensal", "Mês a mês")} nota={tx("Mesma tabela do DASH ANUAL da planilha.", "Igual à planilha.")}>
              <div className="overflow-x-auto bg-card-bg border border-card-border rounded-xl">
                <table className="w-full text-sm tabular-nums">
                  <thead>
                    <tr className="border-b border-card-border text-muted text-xs">
                      <th className="text-left px-3 py-2 font-medium">{tx("Mês", "Mês")}</th>
                      <th className="text-right px-3 py-2 font-medium">{tx("Faturamento", "Vendeu")}</th>
                      <th className="text-right px-3 py-2 font-medium">{tx("Taxas", "Taxa")}</th>
                      <th className="text-right px-3 py-2 font-medium">{tx("Líquido", "Líquido")}</th>
                      <th className="text-right px-3 py-2 font-medium">{tx("Saídas", "Gastos")}</th>
                      <th className="text-right px-3 py-2 font-medium">{tx("Caixa gerado", "Sobrou")}</th>
                      <th className="text-right px-3 py-2 font-medium">{tx("Acumulado", "Acumulado")}</th>
                      <th className="text-right px-3 py-2 font-medium">{tx("Margem", "Margem")}</th>
                      <th className="text-right px-3 py-2 font-medium">{tx("Var. fat.", "Vs. mês ant.")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {anual.linhas.map((l) => {
                      const vazio = l.faturamento === 0 && l.saidas === 0;
                      return (
                        <tr key={l.mes} className={`border-b border-card-border/60 ${vazio ? "text-muted/60" : ""}`}>
                          <td className="px-3 py-2 capitalize whitespace-nowrap">{l.nome}</td>
                          <td className="px-3 py-2 text-right font-mono whitespace-nowrap">{cifra(l.faturamento)}</td>
                          <td className="px-3 py-2 text-right font-mono whitespace-nowrap">{cifra(l.taxas)}</td>
                          <td className="px-3 py-2 text-right font-mono whitespace-nowrap">{cifra(l.liquido)}</td>
                          <td className="px-3 py-2 text-right font-mono whitespace-nowrap">{cifra(l.saidas)}</td>
                          <td className={`px-3 py-2 text-right font-mono whitespace-nowrap ${vazio ? "" : l.caixaGerado >= 0 ? "text-success" : "text-danger"}`}>
                            {cifra(l.caixaGerado)}
                          </td>
                          <td className="px-3 py-2 text-right font-mono whitespace-nowrap">{cifra(l.caixaAcumulado)}</td>
                          <td className="px-3 py-2 text-right font-mono whitespace-nowrap">{pct(l.margem)}</td>
                          <td className={`px-3 py-2 text-right font-mono whitespace-nowrap ${l.variacao === null ? "" : l.variacao >= 0 ? "text-success" : "text-danger"}`}>
                            {pctSinal(l.variacao)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="font-semibold">
                      <td className="px-3 py-2">{tx("Total do ano", "Total")}</td>
                      <td className="px-3 py-2 text-right font-mono whitespace-nowrap">{cifra(anual.total.faturamento)}</td>
                      <td className="px-3 py-2 text-right font-mono whitespace-nowrap">{cifra(anual.total.taxas)}</td>
                      <td className="px-3 py-2 text-right font-mono whitespace-nowrap">{cifra(anual.total.liquido)}</td>
                      <td className="px-3 py-2 text-right font-mono whitespace-nowrap">{cifra(anual.total.saidas)}</td>
                      <td className={`px-3 py-2 text-right font-mono whitespace-nowrap ${anual.total.caixaGerado >= 0 ? "text-success" : "text-danger"}`}>
                        {cifra(anual.total.caixaGerado)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono whitespace-nowrap">{cifra(anual.linhas[11].caixaAcumulado)}</td>
                      <td className="px-3 py-2 text-right font-mono whitespace-nowrap">{pct(anual.total.margem)}</td>
                      <td className="px-3 py-2" />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </Secao>

            <Secao titulo={tx("Destaques do ano", "O que mais chamou atenção")}>
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
                <Card
                  label={tx("Mês mais eficiente (maior margem)", "Mês que mais sobrou, em %")}
                  valor={nomeMes(anual.mesMaisEficiente)}
                  sub={anual.mesMaisEficiente ? `${tx("Margem de", "Sobrou")} ${pct(anual.mesMaisEficiente.margem)}` : undefined}
                />
                <Card
                  label={tx("Maior ticket médio", "Maior valor médio por venda")}
                  valor={nomeMes(anual.maiorTicket)}
                  sub={anual.maiorTicket?.ticketMedio ? `${cifra(anual.maiorTicket.ticketMedio)} ${tx("por venda", "por venda")}` : undefined}
                />
                <Card
                  label={tx("Mês com mais vendas", "Mês com mais vendas")}
                  valor={nomeMes(anual.mesMaisVendas)}
                  sub={anual.mesMaisVendas ? `${inteiro(anual.mesMaisVendas.qtdVendas)} ${tx("vendas", "vendas")}` : undefined}
                />
                <Card
                  label={tx("Mês com mais saídas", "Mês que mais gastou")}
                  valor={nomeMes(anual.mesMaisSaidas)}
                  sub={anual.mesMaisSaidas ? `${cifra(anual.mesMaisSaidas.saidas)} ${tx("em saídas", "de gastos")}` : undefined}
                />
                <Card
                  label={tx("Ticket médio do ano", "Valor médio por venda no ano")}
                  valor={anual.ticketMedioAno === null ? "—" : cifra(anual.ticketMedioAno)}
                  sub={`${inteiro(anual.total.qtdVendas)} ${tx("vendas no ano", "vendas no ano")}`}
                />
                <Card
                  label={tx("% da meta atingida no ano", "Quanto da meta bateu no ano")}
                  valor={anual.pctMetaAno === null ? tx("Sem meta", "Sem meta") : pct(anual.pctMetaAno)}
                  sub={anual.metaAno > 0 ? `${tx("Meta até agora", "Meta até agora")}: ${cifra(anual.metaAno)}` : tx("Cadastre a meta em Contas → Metas", "Cadastre a meta em Contas")}
                />
                <Card
                  label={tx("Melhor dia de vendas do ano", "Dia que mais vendeu")}
                  valor={anual.melhorDiaAno ? dataBr(anual.melhorDiaAno.data) : "—"}
                  sub={anual.melhorDiaAno ? `${diaSemanaLonga(anual.melhorDiaAno.data)} · ${cifra(anual.melhorDiaAno.valor)}` : undefined}
                />
                <Card
                  label={tx("Dia com maior saída do ano", "Dia que mais gastou")}
                  valor={anual.diaMaiorSaidaAno ? dataBr(anual.diaMaiorSaidaAno.data) : "—"}
                  sub={anual.diaMaiorSaidaAno ? `${diaSemanaLonga(anual.diaMaiorSaidaAno.data)} · ${cifra(anual.diaMaiorSaidaAno.valor)}` : undefined}
                />
                <Card
                  label={tx("Melhor dia da semana para vender", "Dia da semana que mais vende")}
                  valor={anual.melhorDiaSemanaAno ?? "—"}
                  sub={
                    anual.melhorDiaSemanaAno
                      ? `${cifra(Math.max(...anual.porDiaSemanaAno.map((d) => d.total)))} ${tx("vendidos no ano", "no ano")}`
                      : undefined
                  }
                />
              </div>
            </Secao>

            <Secao
              titulo={tx("Dívidas — visão geral", "Dívidas")}
              acao={
                <Link href="/estrutura" className="text-sm text-accent hover:underline">
                  {tx("Cadastrar / editar dívidas", "Cadastrar dívidas")}
                </Link>
              }
            >
              {dividas.lista.length === 0 ? (
                <p className="text-sm text-muted bg-card-bg border border-card-border rounded-xl px-4 py-3">
                  {tx("Nenhuma dívida cadastrada.", "Nenhuma dívida cadastrada.")}
                </p>
              ) : (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <Card label={tx("Dívida total cadastrada", "Total das dívidas")} valor={cifra(dividas.valorTotal)} />
                  <Card label={tx("Total já pago", "Já pagou")} valor={cifra(dividas.totalPago)} tom="pos" />
                  <Card label={tx("Saldo devedor", "Falta pagar")} valor={cifra(dividas.saldo)} tom={dividas.saldo > 0 ? "neg" : undefined} />
                  <Card label={tx("% quitado", "Quanto já pagou")} valor={pct(dividas.pctQuitado)} />
                  <Card label={tx("Parcelas mensais (ativas)", "Parcelas por mês")} valor={cifra(dividas.parcelasMes)} />
                  <Card label={tx("Dívidas ativas", "Dívidas em aberto")} valor={String(dividas.ativas)} />
                  <Card
                    label={tx("Meses para quitar tudo", "Meses até quitar tudo")}
                    valor={dividas.mesesParaQuitar === null ? "—" : String(dividas.mesesParaQuitar)}
                  />
                  <Card
                    label={tx("Peso das parcelas no faturamento", "Parcelas ÷ vendas do mês")}
                    valor={anual.mediaFaturamento > 0 ? pct(dividas.parcelasMes / anual.mediaFaturamento) : "—"}
                    sub={tx("Sobre a média mensal de faturamento", "Sobre a média de vendas")}
                  />
                </div>
              )}
            </Secao>
          </>
        ) : (
          <>
            <Secao titulo={tx("Vendas", "Vendas")} nota={p.fechado ? undefined : tx(`Até hoje (dia ${p.ateDia}); comparações com os mesmos dias do mês anterior.`, `Até hoje; comparando com os mesmos dias do mês passado.`)}>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <Card label={tx("Faturamento bruto", "Vendeu")} valor={cifra(atual.faturamento)} sub={vsAnterior(atual.faturamento, anterior.faturamento)} tom={tomDe(variacao(atual.faturamento, anterior.faturamento))} />
                <Card label={tx("Quantidade de vendas", "Nº de vendas")} valor={inteiro(atual.qtdVendas)} sub={vsAnterior(atual.qtdVendas, anterior.qtdVendas)} />
                <Card label={tx("Ticket médio", "Valor médio por venda")} valor={atual.ticketMedio === null ? "—" : cifra(atual.ticketMedio)} sub={vsAnterior(atual.ticketMedio, anterior.ticketMedio)} />
                <Card
                  label={tx("% da meta atingido", "Quanto da meta já bateu")}
                  valor={semMeta ? tx("Sem meta", "Sem meta") : pct(atual.pctMeta)}
                  sub={semMeta ? tx("Cadastre a meta em Contas → Metas", "Cadastre a meta em Contas") : `${tx("Meta", "Meta")}: ${cifra(config.metaMensal)}`}
                  tom={atual.pctMeta === null ? undefined : atual.pctMeta >= 1 ? "pos" : "warn"}
                />
                <Card label={tx("Dias com venda", "Dias que vendeu")} valor={inteiro(atual.diasComVenda)} />
                <Card label={tx("Vendas por dia (média)", "Vendas por dia")} valor={inteiro(atual.vendasPorDia, 1)} />
                <Card label={tx("Ticket médio diário", "Vende por dia, em média")} valor={atual.ticketDiario === null ? "—" : cifra(atual.ticketDiario)} sub={tx("Faturamento ÷ dias com venda", "Vendeu ÷ dias abertos")} />
                <Card
                  label={tx("Melhor dia do mês", "Dia que mais vendeu")}
                  valor={atual.melhorDia ? dataBr(atual.melhorDia.data) : "—"}
                  sub={atual.melhorDia ? `${diaSemanaLonga(atual.melhorDia.data)} · ${cifra(atual.melhorDia.valor)}` : undefined}
                />
              </div>
            </Secao>

            <Secao titulo={tx("Saídas e resultado", "Gastos e quanto sobrou")}>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <Card label={tx("Saídas totais (pagas)", "Gastou")} valor={cifra(atual.saidas)} tom="neg" sub={vsAnterior(atual.saidas, anterior.saidas)} />
                <Card label={tx("Taxas de cartão", "Taxa da maquininha")} valor={cifra(atual.taxas)} sub={`${pct(atual.taxasPct)} ${tx("do faturamento", "das vendas")}`} />
                <Card
                  label={tx("Caixa gerado", "Sobrou")}
                  valor={cifra(atual.caixaGerado)}
                  tom={tomDe(atual.caixaGerado)}
                  sub={vsAnterior(atual.caixaGerado, anterior.caixaGerado)}
                />
                <Card label={tx("Margem de caixa", "Sobra de cada R$ 100")} valor={pct(atual.margemCaixa)} tom={tomDe(atual.margemCaixa)} />
                <Card label={tx("Quantidade de saídas", "Nº de gastos")} valor={inteiro(atual.qtdSaidas)} />
                <Card label={tx("Maior saída individual", "Maior gasto")} valor={cifra(atual.maiorSaida)} />
                <Card
                  label={tx("Dia com mais saídas", "Dia que mais gastou")}
                  valor={atual.diaMaisSaidas ? dataBr(atual.diaMaisSaidas.data) : "—"}
                  sub={atual.diaMaisSaidas ? cifra(atual.diaMaisSaidas.valor) : undefined}
                />
                <Card
                  label={tx("Saídas a cada R$ 100 vendidos", "Gasta a cada R$ 100 vendidos")}
                  valor={atual.saidasPor100 === null ? "—" : cifra(atual.saidasPor100)}
                  sub={tx("Menor é melhor", "Quanto menor, melhor")}
                />
              </div>
            </Secao>

            <Secao titulo={tx("Distribuição", "De onde vem e para onde vai")}>
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                <Barras
                  titulo={tx("Faturamento por dia da semana", "Vendas por dia da semana")}
                  itens={atual.porDiaSemana}
                  formatar={cifra}
                  vazio={tx("Sem vendas no período.", "Nenhuma venda ainda.")}
                />
                <Barras
                  titulo={tx("Faturamento por forma de pagamento", "Como os clientes pagaram")}
                  itens={atual.porForma}
                  formatar={cifra}
                  vazio={tx("Sem vendas no período.", "Nenhuma venda ainda.")}
                />
                <Barras
                  titulo={tx("Faturamento por canal de aquisição", "De onde vieram as vendas")}
                  itens={atual.porCanal}
                  formatar={cifra}
                  vazio={tx("Sem vendas no período.", "Nenhuma venda ainda.")}
                />
                <Barras
                  titulo={tx("Saídas por departamento", "Gastos por tipo")}
                  itens={atual.porDepartamento}
                  formatar={cifra}
                  cor="bg-danger/70"
                  vazio={tx("Nenhuma saída registrada.", "Nenhum gasto registrado.")}
                />
                <Barras
                  titulo={tx("Saídas por responsável", "Gastos: empresa ou pessoal")}
                  itens={atual.porResponsavel}
                  formatar={cifra}
                  cor="bg-danger/70"
                  vazio={tx("Nenhuma saída registrada.", "Nenhum gasto registrado.")}
                />
                <Barras
                  titulo={tx("Saídas por impacto", "Gastos: essencial ou não")}
                  itens={atual.porImpacto}
                  formatar={cifra}
                  cor="bg-danger/70"
                  vazio={tx("Nenhuma saída registrada.", "Nenhum gasto registrado.")}
                />
              </div>
              <p className="text-xs text-muted">
                {tx(
                  "Vendas do AppBarber contadas uma a uma pelas comandas; vendas digitadas em Lançamentos entram com o canal escolhido.",
                  "As vendas do AppBarber contam uma por comanda; as que você digitar entram com o canal que escolher."
                )}
              </p>
            </Secao>
          </>
        )}
      </main>
    </>
  );
}
