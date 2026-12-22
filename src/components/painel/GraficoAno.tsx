"use client";

import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AXIS_STYLE, CHART_COLORS, GRID_STYLE, TOOLTIP_STYLE, formatBRL, formatBRLShort } from "@/components/charts/ChartColors";
import type { LinhaAno } from "@/lib/painel";

const NOMES: Record<string, string> = { faturamento: "Faturamento", saidas: "Saídas", caixaGerado: "Caixa gerado" };

/** Gráfico anual da planilha: faturamento × saídas × caixa gerado, mês a mês. */
export default function GraficoAno({ linhas }: { linhas: LinhaAno[] }) {
  const dados = linhas.map((l) => ({
    mes: l.nome.slice(0, 3),
    faturamento: l.faturamento,
    saidas: l.saidas,
    caixaGerado: l.caixaGerado,
  }));
  return (
    <div className="h-72">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={dados} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} {...GRID_STYLE} />
          <XAxis dataKey="mes" tick={AXIS_STYLE} tickLine={false} axisLine={false} className="capitalize" />
          <YAxis tick={AXIS_STYLE} tickLine={false} axisLine={false} width={72} tickFormatter={(v) => formatBRLShort(Number(v))} />
          <Tooltip
            contentStyle={TOOLTIP_STYLE}
            cursor={{ fill: "#ffffff08" }}
            formatter={(valor, nome) => [formatBRL(Number(valor)), NOMES[String(nome)] || String(nome)]}
          />
          <Legend formatter={(nome) => NOMES[String(nome)] || String(nome)} wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="faturamento" fill={CHART_COLORS.blue} radius={[4, 4, 0, 0]} maxBarSize={28} />
          <Bar dataKey="saidas" fill={CHART_COLORS.orange} radius={[4, 4, 0, 0]} maxBarSize={28} />
          <Line dataKey="caixaGerado" stroke={CHART_COLORS.aqua} strokeWidth={2} dot={{ r: 3 }} type="monotone" />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
