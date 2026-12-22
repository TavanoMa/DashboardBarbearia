"use client";

import { useState } from "react";
import {
  CATEGORIAS_CUSTO,
  CATEGORIAS_DIVIDA,
  FORMAS_CUSTO,
  SETORES,
  SUBCATEGORIAS_CUSTO,
  SUBCATEGORIAS_DIVIDA,
  type CustoFixo,
  type Divida,
} from "@/lib/estrutura";

export const inputCls =
  "w-full min-w-0 rounded-lg border border-card-border bg-background px-3 py-2 text-sm outline-none focus:border-accent focus:ring-1 focus:ring-accent";

/** Aceita "1.234,56", "1234.56" e "R$ 80". */
export function lerNumero(s: string): number {
  const limpo = s.replace(/[R$\s]/g, "");
  const n = Number(limpo.includes(",") ? limpo.replace(/\./g, "").replace(",", ".") : limpo);
  return Number.isFinite(n) ? n : 0;
}

const mostrar = (n: number) => (n ? n.toLocaleString("pt-BR", { maximumFractionDigits: 2 }) : "");

function Campo({ id, label, children, largo }: { id: string; label: string; children: React.ReactNode; largo?: boolean }) {
  return (
    <div className={`min-w-0 ${largo ? "sm:col-span-2" : ""}`}>
      <label htmlFor={id} className="block text-xs font-medium text-muted mb-1">
        {label}
      </label>
      {children}
    </div>
  );
}

function Opcoes({ id, valor, onChange, opcoes, vazio }: { id: string; valor: string; onChange: (v: string) => void; opcoes: readonly string[]; vazio?: string }) {
  const lista = valor && !opcoes.includes(valor) ? [valor, ...opcoes] : opcoes;
  return (
    <select id={id} value={valor} onChange={(e) => onChange(e.target.value)} className={inputCls}>
      {vazio !== undefined && <option value="">{vazio}</option>}
      {lista.map((o) => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
    </select>
  );
}

function Botoes({ editando, onCancelar }: { editando: boolean; onCancelar: () => void }) {
  return (
    <div className="flex gap-2 sm:col-span-2 lg:col-span-4 justify-end">
      <button type="button" onClick={onCancelar} className="px-4 py-2 rounded-lg text-sm text-muted hover:text-foreground">
        Cancelar
      </button>
      <button type="submit" className="px-5 py-2 rounded-lg bg-accent text-sidebar-bg font-bold text-sm hover:bg-accent-dark transition-colors">
        {editando ? "Salvar alterações" : "Adicionar"}
      </button>
    </div>
  );
}

const novoId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `id-${Date.now()}-${Math.random().toString(36).slice(2)}`);

// ---------------------------------------------------------------------------

export function FormCusto({ inicial, onSalvar, onCancelar }: { inicial: CustoFixo | null; onSalvar: (c: CustoFixo) => void; onCancelar: () => void }) {
  const [f, setF] = useState(() => ({
    setor: inicial?.setor || SETORES[0],
    descricao: inicial?.descricao || "",
    categoria: inicial?.categoria || "",
    subcategoria: inicial?.subcategoria || "",
    valor: mostrar(inicial?.valorMensal || 0),
    dia: inicial?.diaVencimento ? String(inicial.diaVencimento) : "",
    forma: inicial?.forma || "",
    observacao: inicial?.observacao || "",
  }));
  const [erro, setErro] = useState("");

  const enviar = (e: React.FormEvent) => {
    e.preventDefault();
    const valorMensal = lerNumero(f.valor);
    if (!f.descricao.trim()) return setErro("Informe a descrição.");
    if (valorMensal <= 0) return setErro("Informe o valor mensal.");
    const dia = parseInt(f.dia, 10);
    onSalvar({
      id: inicial?.id || novoId(),
      setor: f.setor,
      descricao: f.descricao.trim(),
      categoria: f.categoria,
      subcategoria: f.subcategoria,
      valorMensal: Math.round(valorMensal * 100) / 100,
      diaVencimento: dia >= 1 && dia <= 31 ? dia : null,
      forma: f.forma,
      observacao: f.observacao.trim(),
    });
  };

  return (
    <form onSubmit={enviar} className="bg-card-bg border border-accent/40 rounded-xl p-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Campo id="cf-desc" label="Descrição" largo>
        <input id="cf-desc" value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} className={inputCls} placeholder="Ex.: Aluguel da loja" autoFocus />
      </Campo>
      <Campo id="cf-valor" label="Valor mensal (R$)">
        <input id="cf-valor" inputMode="decimal" placeholder="0,00" value={f.valor} onChange={(e) => setF({ ...f, valor: e.target.value })} className={inputCls} />
      </Campo>
      <Campo id="cf-dia" label="Dia do vencimento">
        <input id="cf-dia" type="number" min={1} max={31} value={f.dia} onChange={(e) => setF({ ...f, dia: e.target.value })} className={inputCls} />
      </Campo>
      <Campo id="cf-setor" label="Setor">
        <Opcoes id="cf-setor" valor={f.setor} onChange={(v) => setF({ ...f, setor: v })} opcoes={SETORES} />
      </Campo>
      <Campo id="cf-cat" label="Categoria">
        <Opcoes id="cf-cat" valor={f.categoria} onChange={(v) => setF({ ...f, categoria: v })} opcoes={CATEGORIAS_CUSTO} vazio="—" />
      </Campo>
      <Campo id="cf-sub" label="Subcategoria">
        <Opcoes id="cf-sub" valor={f.subcategoria} onChange={(v) => setF({ ...f, subcategoria: v })} opcoes={SUBCATEGORIAS_CUSTO} vazio="—" />
      </Campo>
      <Campo id="cf-forma" label="Forma de pagamento">
        <Opcoes id="cf-forma" valor={f.forma} onChange={(v) => setF({ ...f, forma: v })} opcoes={FORMAS_CUSTO} vazio="—" />
      </Campo>
      <Campo id="cf-obs" label="Observação (opcional)" largo>
        <input id="cf-obs" value={f.observacao} onChange={(e) => setF({ ...f, observacao: e.target.value })} className={inputCls} />
      </Campo>
      {erro && <p role="alert" className="text-sm text-danger sm:col-span-2 self-center">{erro}</p>}
      <Botoes editando={!!inicial} onCancelar={onCancelar} />
    </form>
  );
}

// ---------------------------------------------------------------------------

export function FormDivida({ inicial, hojeIso, onSalvar, onCancelar }: { inicial: Divida | null; hojeIso: string; onSalvar: (d: Divida) => void; onCancelar: () => void }) {
  const [f, setF] = useState(() => ({
    credor: inicial?.credor || "",
    categoria: inicial?.categoria || "",
    subcategoria: inicial?.subcategoria || "",
    dataInicio: inicial?.dataInicio || hojeIso,
    valorTotal: mostrar(inicial?.valorTotal || 0),
    parcelas: inicial?.parcelas ? String(inicial.parcelas) : "",
    parcelasPagas: inicial ? String(inicial.parcelasPagas) : "0",
    valorParcela: mostrar(inicial?.valorParcela || 0),
    juros: mostrar(inicial?.jurosMes || 0),
    observacao: inicial?.observacao || "",
  }));
  const [erro, setErro] = useState("");

  const enviar = (e: React.FormEvent) => {
    e.preventDefault();
    const parcelas = Math.max(0, parseInt(f.parcelas, 10) || 0);
    const parcelasPagas = Math.max(0, parseInt(f.parcelasPagas, 10) || 0);
    let valorParcela = lerNumero(f.valorParcela);
    let valorTotal = lerNumero(f.valorTotal);
    if (!f.credor.trim()) return setErro("Informe o credor.");
    // Completa o que faltar: total = parcelas × parcela, ou parcela = total ÷ parcelas.
    if (!valorParcela && valorTotal && parcelas) valorParcela = valorTotal / parcelas;
    if (!valorTotal && valorParcela && parcelas) valorTotal = valorParcela * parcelas;
    if (valorTotal <= 0) return setErro("Informe o valor total ou o nº de parcelas e o valor da parcela.");
    if (parcelas && parcelasPagas > parcelas) return setErro("Parcelas pagas maior que o total de parcelas.");
    onSalvar({
      id: inicial?.id || novoId(),
      credor: f.credor.trim(),
      categoria: f.categoria,
      subcategoria: f.subcategoria,
      dataInicio: f.dataInicio,
      valorTotal: Math.round(valorTotal * 100) / 100,
      parcelas,
      parcelasPagas,
      valorParcela: Math.round(valorParcela * 100) / 100,
      jurosMes: lerNumero(f.juros),
      observacao: f.observacao.trim(),
    });
  };

  return (
    <form onSubmit={enviar} className="bg-card-bg border border-accent/40 rounded-xl p-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Campo id="dv-credor" label="Credor / descrição" largo>
        <input id="dv-credor" value={f.credor} onChange={(e) => setF({ ...f, credor: e.target.value })} className={inputCls} placeholder="Ex.: Banco do Brasil — Pronampe" autoFocus />
      </Campo>
      <Campo id="dv-cat" label="Categoria">
        <Opcoes id="dv-cat" valor={f.categoria} onChange={(v) => setF({ ...f, categoria: v })} opcoes={CATEGORIAS_DIVIDA} vazio="—" />
      </Campo>
      <Campo id="dv-sub" label="Subcategoria">
        <Opcoes id="dv-sub" valor={f.subcategoria} onChange={(v) => setF({ ...f, subcategoria: v })} opcoes={SUBCATEGORIAS_DIVIDA} vazio="—" />
      </Campo>
      <Campo id="dv-total" label="Valor total a pagar (R$)">
        <input id="dv-total" inputMode="decimal" placeholder="0,00" value={f.valorTotal} onChange={(e) => setF({ ...f, valorTotal: e.target.value })} className={inputCls} />
      </Campo>
      <Campo id="dv-parc" label="Nº de parcelas">
        <input id="dv-parc" type="number" min={0} value={f.parcelas} onChange={(e) => setF({ ...f, parcelas: e.target.value })} className={inputCls} />
      </Campo>
      <Campo id="dv-vparc" label="Valor da parcela (R$)">
        <input id="dv-vparc" inputMode="decimal" placeholder="0,00" value={f.valorParcela} onChange={(e) => setF({ ...f, valorParcela: e.target.value })} className={inputCls} />
      </Campo>
      <Campo id="dv-pagas" label="Parcelas já pagas">
        <input id="dv-pagas" type="number" min={0} value={f.parcelasPagas} onChange={(e) => setF({ ...f, parcelasPagas: e.target.value })} className={inputCls} />
      </Campo>
      <Campo id="dv-juros" label="Juros ao mês (%)">
        <input id="dv-juros" inputMode="decimal" placeholder="0" value={f.juros} onChange={(e) => setF({ ...f, juros: e.target.value })} className={inputCls} />
      </Campo>
      <Campo id="dv-data" label="Data da contratação">
        <input id="dv-data" type="date" value={f.dataInicio} onChange={(e) => setF({ ...f, dataInicio: e.target.value })} className={inputCls} />
      </Campo>
      <Campo id="dv-obs" label="Observação (opcional)" largo>
        <input id="dv-obs" value={f.observacao} onChange={(e) => setF({ ...f, observacao: e.target.value })} className={inputCls} />
      </Campo>
      {erro && <p role="alert" className="text-sm text-danger sm:col-span-2 self-center">{erro}</p>}
      <Botoes editando={!!inicial} onCancelar={onCancelar} />
    </form>
  );
}
