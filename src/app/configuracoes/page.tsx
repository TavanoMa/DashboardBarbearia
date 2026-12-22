"use client";

import { useState, useEffect, useCallback, useRef, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  LogIn,
  CheckCircle,
  AlertCircle,
  XCircle,
  RefreshCw,
  Shield,
  Store,
  Wifi,
  WifiOff,
  Key,
  ChevronDown,
  ChevronRight,
  Loader2,
  Zap,
  Puzzle,
  Copy,
  Wrench,
  Target,
} from "lucide-react";
import Header from "@/components/Header";

// reCAPTCHA v3 site key da página de login do AppBarber
const RECAPTCHA_SITE_KEY = "6LdVO78aAAAAAPCYO_iegSATfVfd9bEAX25U_czl";

interface StoreStatus {
  id: string;
  name: string;
  connected: boolean;
  status?: "active" | "alive" | "dead";
  lastVerified: string | null;
}

interface Establishment {
  code: string;
  name: string;
}

declare global {
  interface Window {
    grecaptcha?: {
      ready: (cb: () => void) => void;
      execute: (siteKey: string, options: { action: string }) => Promise<string>;
    };
  }
}

// window.location só existe no navegador: lido no render, o servidor gerava ""
// e o cliente a URL — era o erro de hidratação (#418) desta página.
const semAssinatura = () => () => {};
const useOrigem = () => useSyncExternalStore(semAssinatura, () => window.location.origin, () => "");

const fmtVerificado = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

function visualDoEstado(estado: "active" | "alive" | "dead") {
  if (estado === "active") return { cls: "bg-success/10 text-success", Icon: Wifi, label: "Ativo" };
  if (estado === "alive") return { cls: "bg-warning/15 text-warning", Icon: AlertCircle, label: "Sem dados" };
  return { cls: "bg-danger/10 text-danger", Icon: WifiOff, label: "Offline" };
}

async function lerStatus(): Promise<{ stores: StoreStatus[]; hasCredentials: boolean }> {
  const res = await fetch("/api/auth/status");
  const data = await res.json();
  return { stores: data.stores || [], hasCredentials: !!data.hasCredentials };
}

export default function ConfiguracoesPage() {
  const [storeStatuses, setStoreStatuses] = useState<StoreStatus[]>([]);
  const [statusLoading, setStatusLoading] = useState(true);
  const [hasCredentials, setHasCredentials] = useState(false);
  const [avancadoAberto, setAvancadoAberto] = useState(false);

  const aplicarStatus = useCallback((s: { stores: StoreStatus[]; hasCredentials: boolean }) => {
    setStoreStatuses(s.stores);
    setHasCredentials(s.hasCredentials);
  }, []);

  useEffect(() => {
    let cancelado = false;
    lerStatus()
      .then((s) => !cancelado && aplicarStatus(s))
      .catch(() => {})
      .finally(() => !cancelado && setStatusLoading(false));
    return () => {
      cancelado = true;
    };
  }, [aplicarStatus]);

  const fetchStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      aplicarStatus(await lerStatus());
    } catch {
      // mantém o último status
    }
    setStatusLoading(false);
  }, [aplicarStatus]);

  // "Verificar": testa as sessões agora e relê o status
  const verificarAgora = async () => {
    setStatusLoading(true);
    try {
      await fetch("/api/cron/keepalive");
    } catch {
      // segue para reler o status
    }
    await fetchStatus();
  };

  return (
    <>
      <Header title="Configurações" hideDateRange />
      <main className="flex-1 p-4 sm:p-6 max-w-3xl space-y-6 overflow-y-auto">
        {/* --- Status das lojas --- */}
        <section className="bg-card-bg border border-card-border rounded-xl p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold flex items-center gap-2">
              <Shield size={18} className="text-accent" />
              Conexão com o AppBarber
            </h3>
            <button
              type="button"
              onClick={verificarAgora}
              disabled={statusLoading}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-card-border rounded-lg hover:bg-accent/10 transition-colors disabled:opacity-50"
            >
              <RefreshCw size={14} className={statusLoading ? "animate-spin" : ""} />
              Verificar
            </button>
          </div>

          {statusLoading && storeStatuses.length === 0 ? (
            <div className="flex items-center gap-2 text-sm text-muted py-4">
              <Loader2 size={16} className="animate-spin" />
              Verificando conexões...
            </div>
          ) : storeStatuses.length === 0 ? (
            <div className="flex items-center gap-2 text-sm text-muted py-4">
              <AlertCircle size={16} />
              Nenhuma loja conectada ainda. Instale a extensão (passo a passo abaixo) e abra o AppBarber no Chrome.
            </div>
          ) : (
            <div className="space-y-3">
              {storeStatuses.map((store) => {
                const estado = store.status ?? (store.connected ? "active" : "dead");
                const visual = visualDoEstado(estado);
                const { Icon } = visual;
                return (
                  <div
                    key={store.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-lg bg-background border border-card-border"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Store size={16} className="text-muted shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium">{store.name}</p>
                        <p className="text-xs text-muted">
                          {store.lastVerified ? `Última verificação: ${fmtVerificado(store.lastVerified)}` : "Ainda não verificada"}
                        </p>
                        {estado !== "active" && (
                          <p className="text-xs text-warning mt-0.5">
                            Abra o AppBarber desta loja no Chrome (no perfil com a extensão) — a conexão volta sozinha.
                          </p>
                        )}
                      </div>
                    </div>
                    <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium shrink-0 ${visual.cls}`}>
                      <Icon size={12} />
                      {visual.label}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* --- Extensão (resumo) --- */}
        <section className="bg-card-bg border border-card-border rounded-xl p-5 sm:p-6">
          <h3 className="font-semibold flex items-center gap-2 mb-2">
            <Puzzle size={18} className="text-accent" />
            Como os dados chegam
          </h3>
          <p className="text-sm text-muted mb-3">
            Uma extensão do Chrome mantém o dashboard ligado ao AppBarber. Ela envia a sessão sozinha e a renova de tempos
            em tempos — ninguém precisa copiar nada.
          </p>
          <ul className="text-sm space-y-2">
            <li className="flex gap-2">
              <CheckCircle size={16} className="text-success mt-0.5 shrink-0" />
              <span>
                Instale a extensão nos <strong>2 perfis do Chrome</strong> — um perfil para cada loja, cada um logado no
                AppBarber da sua loja.
              </span>
            </li>
            <li className="flex gap-2">
              <CheckCircle size={16} className="text-success mt-0.5 shrink-0" />
              <span>
                Deixe o <strong>Chrome aberto</strong> no computador da barbearia (pode ficar minimizado).
              </span>
            </li>
            <li className="flex gap-2">
              <CheckCircle size={16} className="text-success mt-0.5 shrink-0" />
              <span>
                Não clique em <strong>&quot;Sair&quot;</strong> no AppBarber — sair encerra a sessão. Se uma loja aparecer
                &quot;Sem dados&quot; ou &quot;Offline&quot;, é só abrir o AppBarber dela de novo.
              </span>
            </li>
          </ul>
        </section>

        {/* --- Atalho para metas/taxas/saldos --- */}
        <Link
          href="/contas"
          className="flex items-center justify-between bg-card-bg border border-card-border rounded-xl p-5 sm:p-6 hover:border-accent/50 transition-colors group"
        >
          <span className="flex items-center gap-3">
            <Target size={18} className="text-accent" />
            <span>
              <span className="font-semibold block">Metas, taxas e saldos</span>
              <span className="text-sm text-muted">Meta do mês, taxas da maquininha, comissão padrão e saldos das contas.</span>
            </span>
          </span>
          <ChevronRight size={18} className="text-muted group-hover:text-accent" />
        </Link>

        {/* --- Avançado --- */}
        <section className="bg-card-bg border border-card-border rounded-xl p-5 sm:p-6">
          <button
            type="button"
            onClick={() => setAvancadoAberto((v) => !v)}
            aria-expanded={avancadoAberto}
            className="flex items-center justify-between w-full text-left"
          >
            <h3 className="font-semibold flex items-center gap-2">
              <Wrench size={18} className="text-muted" />
              Avançado
            </h3>
            {avancadoAberto ? <ChevronDown size={18} className="text-muted" /> : <ChevronRight size={18} className="text-muted" />}
          </button>
          {avancadoAberto && (
            <Avancado storeStatuses={storeStatuses} hasCredentials={hasCredentials} aoAtualizar={fetchStatus} />
          )}
        </section>
      </main>
    </>
  );
}

// ---------------------------------------------------------------------------
// Avançado: instalação da extensão, login direto, reconectar e cookie manual
// ---------------------------------------------------------------------------

function Avancado({
  storeStatuses,
  hasCredentials,
  aoAtualizar,
}: {
  storeStatuses: StoreStatus[];
  hasCredentials: boolean;
  aoAtualizar: () => Promise<void>;
}) {
  const origem = useOrigem();
  const [extToken, setExtToken] = useState<string | null>(null);
  const [extConfigured, setExtConfigured] = useState<boolean | null>(null);
  const [extCopied, setExtCopied] = useState(false);
  const recaptchaCarregado = useRef(false);

  // Só monta quando o usuário abre o Avançado: o selo do reCAPTCHA e o token
  // não aparecem na tela principal.
  useEffect(() => {
    let cancelado = false;
    fetch("/api/auth/extension-token")
      .then((r) => r.json())
      .then((d) => {
        if (cancelado) return;
        setExtConfigured(!!d.configured);
        if (d.token) setExtToken(d.token);
      })
      .catch(() => !cancelado && setExtConfigured(false));

    if (!recaptchaCarregado.current) {
      recaptchaCarregado.current = true;
      const script = document.createElement("script");
      script.src = `https://www.google.com/recaptcha/api.js?render=${RECAPTCHA_SITE_KEY}`;
      script.async = true;
      document.head.appendChild(script);
    }
    return () => {
      cancelado = true;
    };
  }, []);

  return (
    <div className="mt-4 space-y-5">
      <p className="text-xs text-muted bg-background border border-card-border rounded-lg p-3">
        Área de suporte técnico. O login direto e o botão Reconectar dependem do reCAPTCHA do AppBarber, que costuma
        bloquear acessos vindos do servidor — por isso, no dia a dia, a conexão é feita pela extensão do Chrome. Use os
        itens abaixo só para instalar a extensão ou em caso de suporte.
      </p>

      {/* Instalação da extensão */}
      <div className="space-y-3 text-sm">
        <h4 className="font-medium flex items-center gap-2">
          <Puzzle size={16} className="text-accent" />
          Instalar a extensão
        </h4>
        {extConfigured === false && (
          <div className="p-3 rounded-lg bg-warning/10 border border-warning/30 text-xs text-warning">
            O servidor ainda não tem token da extensão configurado.
          </div>
        )}
        <CampoCopiar rotulo="URL do Dashboard" valor={origem} />
        {extToken && (
          <CampoCopiar
            rotulo="Token da extensão"
            valor={extToken}
            copiado={extCopied}
            aoCopiar={() => {
              setExtCopied(true);
              setTimeout(() => setExtCopied(false), 1500);
            }}
          />
        )}
        <ol className="ml-5 space-y-1.5 text-xs list-decimal text-muted">
          <li>
            No Chrome, abra <code>chrome://extensions</code> e ligue o <strong>Modo do desenvolvedor</strong>.
          </li>
          <li>
            Clique em <strong>Carregar sem compactação</strong> e escolha a pasta <code>extension/</code> do projeto.
          </li>
          <li>Clique no ícone da extensão, cole a URL e o token acima, escolha a loja e salve.</li>
          <li>Entre no AppBarber normalmente — o ícone mostra <strong>OK</strong> em poucos segundos.</li>
          <li>Repita no outro perfil do Chrome, escolhendo a outra loja.</li>
        </ol>
      </div>

      <LoginAppBarber storeStatuses={storeStatuses} hasCredentials={hasCredentials} aoAtualizar={aoAtualizar} />
      <CookieManual aoAtualizar={aoAtualizar} />
    </div>
  );
}

function CampoCopiar({
  rotulo,
  valor,
  copiado,
  aoCopiar,
}: {
  rotulo: string;
  valor: string;
  copiado?: boolean;
  aoCopiar?: () => void;
}) {
  return (
    <div className="p-3 rounded-lg bg-background border border-card-border">
      <p className="text-xs text-muted mb-1">{rotulo}</p>
      <div className="flex items-center gap-2">
        <code className="flex-1 text-xs break-all">{valor}</code>
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard.writeText(valor);
            aoCopiar?.();
          }}
          className="p-1.5 rounded hover:bg-accent/10 text-muted hover:text-accent"
          title="Copiar"
        >
          {copiado ? <CheckCircle size={14} className="text-success" /> : <Copy size={14} />}
        </button>
      </div>
    </div>
  );
}

function getRecaptchaToken(): Promise<string> {
  return new Promise((resolve, reject) => {
    const g = window.grecaptcha;
    if (!g) {
      reject(new Error("reCAPTCHA não carregou. Recarregue a página."));
      return;
    }
    g.ready(() => {
      g.execute(RECAPTCHA_SITE_KEY, { action: "submit" }).then(resolve).catch(reject);
    });
  });
}

function LoginAppBarber({
  storeStatuses,
  hasCredentials,
  aoAtualizar,
}: {
  storeStatuses: StoreStatus[];
  hasCredentials: boolean;
  aoAtualizar: () => Promise<void>;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginStep, setLoginStep] = useState<"idle" | "loading" | "selecting" | "authenticating" | "done" | "error">(
    "idle"
  );
  const [loginMessage, setLoginMessage] = useState("");
  const [establishments, setEstablishments] = useState<Establishment[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [reconnectMsg, setReconnectMsg] = useState<Record<string, string>>({});
  const ocupado = loginStep === "loading" || loginStep === "authenticating";

  const enviarLogin = async (estabs?: Establishment[]) => {
    const token = await getRecaptchaToken();
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, recaptchaToken: token, ...(estabs ? { establishments: estabs } : {}) }),
    });
    return { ok: res.ok, data: await res.json() };
  };

  const handleLogin = async () => {
    if (!email || !password) return;
    setLoginStep("loading");
    setLoginMessage("Conectando ao AppBarber...");
    try {
      const { ok, data } = await enviarLogin();
      if (!ok) {
        setLoginStep("error");
        setLoginMessage(data.error || "Erro na autenticação");
      } else if (data.needsSelection && data.establishments) {
        setEstablishments(data.establishments);
        setSelected(new Set(data.establishments.map((e: Establishment) => e.code)));
        setLoginStep("selecting");
        setLoginMessage("");
      } else if (data.authenticated) {
        setLoginStep("done");
        setLoginMessage(`Conectado! ${data.stores.length} loja(s) configurada(s).`);
        await aoAtualizar();
      } else {
        setLoginStep("error");
        setLoginMessage("Resposta inesperada do servidor");
      }
    } catch (err) {
      setLoginStep("error");
      setLoginMessage(err instanceof Error ? err.message : "Erro de conexão. Tente novamente.");
    }
  };

  const handleAuthenticateSelected = async () => {
    if (selected.size === 0) return;
    setLoginStep("authenticating");
    setLoginMessage("Autenticando nas lojas selecionadas...");
    try {
      const { data } = await enviarLogin(establishments.filter((e) => selected.has(e.code)));
      if (data.authenticated) {
        setLoginStep("done");
        setLoginMessage(
          `Conectado! ${data.stores.length} loja(s) configurada(s).` + (data.errors ? ` Erros: ${data.errors.join(", ")}` : "")
        );
        await aoAtualizar();
      } else {
        setLoginStep("error");
        setLoginMessage(data.error || "Falha na autenticação");
      }
    } catch (err) {
      setLoginStep("error");
      setLoginMessage(err instanceof Error ? err.message : "Erro de conexão.");
    }
  };

  const handleReconnect = async (storeId: string) => {
    setReconnectMsg((m) => ({ ...m, [storeId]: "reconnecting" }));
    try {
      const token = await getRecaptchaToken();
      const res = await fetch("/api/auth/reconnect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storeId, recaptchaToken: token }),
      });
      const data = await res.json();
      if (!res.ok) {
        setReconnectMsg((m) => ({ ...m, [storeId]: data.error || "Falhou" }));
        return;
      }
      setReconnectMsg((m) => ({ ...m, [storeId]: "ok" }));
      await aoAtualizar();
    } catch (err) {
      setReconnectMsg((m) => ({ ...m, [storeId]: err instanceof Error ? err.message : "Erro ao reconectar" }));
    }
  };

  const toggle = (code: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });

  const inputCls =
    "w-full px-4 py-2.5 bg-background border border-card-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-accent/50 focus:border-accent";

  return (
    <div className="space-y-3 pt-4 border-t border-card-border">
      <h4 className="font-medium flex items-center gap-2 text-sm">
        <LogIn size={16} className="text-accent" />
        Login direto no AppBarber
      </h4>

      {storeStatuses.length > 0 && (
        <div className="space-y-2">
          {storeStatuses.map((s) => {
            const msg = reconnectMsg[s.id];
            const reconectando = msg === "reconnecting";
            return (
              <div key={s.id} className="flex items-center justify-between gap-3 text-xs p-2.5 rounded-lg bg-background border border-card-border">
                <span className="min-w-0">
                  <span className="font-medium">{s.name}</span>
                  {msg === "ok" && <span className="text-success ml-2">Reconectada.</span>}
                  {msg && msg !== "ok" && !reconectando && <span className="text-danger ml-2">{msg}</span>}
                </span>
                <button
                  type="button"
                  onClick={() => handleReconnect(s.id)}
                  disabled={reconectando || !hasCredentials}
                  title={!hasCredentials ? "Faça o login abaixo pelo menos uma vez." : undefined}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md font-medium bg-accent text-sidebar-bg hover:bg-accent-light transition-colors disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
                >
                  {reconectando ? <Loader2 size={12} className="animate-spin" /> : <Zap size={12} />}
                  {reconectando ? "Reconectando…" : "Reconectar"}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {loginStep === "done" ? (
        <div className="flex items-center gap-2 text-success text-sm p-4 bg-success/5 rounded-lg border border-success/20">
          <CheckCircle size={18} />
          {loginMessage}
        </div>
      ) : (
        <>
          <input
            type="text"
            aria-label="Email ou usuário do AppBarber"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email de login no AppBarber"
            className={inputCls}
            disabled={ocupado}
          />
          <input
            type="password"
            aria-label="Senha do AppBarber"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Senha do AppBarber"
            className={inputCls}
            disabled={ocupado}
            onKeyDown={(e) => e.key === "Enter" && handleLogin()}
          />

          {loginStep === "selecting" && establishments.length > 0 && (
            <div className="p-4 bg-accent/5 rounded-lg border border-accent/20">
              <p className="text-sm font-medium mb-3">Selecione as lojas para conectar:</p>
              <div className="space-y-2 mb-4">
                {establishments.map((est) => (
                  <label
                    key={est.code}
                    className="flex items-center gap-3 p-2.5 rounded-lg bg-background border border-card-border cursor-pointer hover:border-accent/50 transition-colors"
                  >
                    <input
                      type="checkbox"
                      checked={selected.has(est.code)}
                      onChange={() => toggle(est.code)}
                      className="w-4 h-4 rounded text-accent"
                    />
                    <Store size={16} className="text-muted" />
                    <span className="text-sm">{est.name}</span>
                  </label>
                ))}
              </div>
              <button
                type="button"
                onClick={handleAuthenticateSelected}
                disabled={selected.size === 0}
                className="flex items-center gap-2 px-5 py-2.5 bg-accent text-sidebar-bg rounded-lg font-medium text-sm hover:bg-accent-light transition-colors disabled:opacity-50"
              >
                <CheckCircle size={16} />
                Conectar {selected.size} loja{selected.size !== 1 ? "s" : ""}
              </button>
            </div>
          )}

          {loginStep !== "selecting" && (
            <button
              type="button"
              onClick={handleLogin}
              disabled={!email || !password || ocupado}
              className="flex items-center gap-2 px-5 py-2.5 bg-accent text-sidebar-bg rounded-lg font-medium text-sm hover:bg-accent-light transition-colors disabled:opacity-50"
            >
              {ocupado ? <Loader2 size={16} className="animate-spin" /> : <LogIn size={16} />}
              {loginStep === "loading" ? "Conectando..." : loginStep === "authenticating" ? "Autenticando lojas..." : "Entrar"}
            </button>
          )}

          {loginStep === "error" && (
            <div className="flex items-start gap-2 text-danger text-sm p-3 bg-danger/5 rounded-lg border border-danger/20">
              <XCircle size={16} className="mt-0.5 shrink-0" />
              <p>{loginMessage}</p>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function CookieManual({ aoAtualizar }: { aoAtualizar: () => Promise<void> }) {
  const [aberto, setAberto] = useState(false);
  const [lojas, setLojas] = useState<{ id: string; name: string; phpSessionId: string }[]>([
    { id: "", name: "", phpSessionId: "" },
  ]);
  const [estado, setEstado] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const validas = lojas.filter((s) => s.id && s.name && s.phpSessionId);

  const mudar = (idx: number, campo: "id" | "name" | "phpSessionId", valor: string) =>
    setLojas((prev) => prev.map((l, i) => (i === idx ? { ...l, [campo]: valor } : l)));

  const salvar = async () => {
    if (validas.length === 0) return;
    setEstado("saving");
    try {
      const res = await fetch("/api/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stores: validas }),
      });
      if (!res.ok) {
        setEstado("error");
        return;
      }
      setEstado("saved");
      await aoAtualizar();
      setTimeout(() => setEstado("idle"), 3000);
    } catch {
      setEstado("error");
    }
  };

  const campoCls = "px-3 py-2 bg-background border border-card-border rounded-lg text-sm";

  return (
    <div className="pt-4 border-t border-card-border">
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        aria-expanded={aberto}
        className="flex items-center gap-2 text-sm font-medium"
      >
        {aberto ? <ChevronDown size={16} className="text-muted" /> : <ChevronRight size={16} className="text-muted" />}
        <Key size={16} className="text-muted" />
        Colar cookie manualmente
      </button>

      {aberto && (
        <div className="mt-4 space-y-4">
          <ol className="text-xs text-muted space-y-1.5 list-decimal list-inside bg-background border border-card-border rounded-lg p-4">
            <li>
              Em uma janela anônima, entre em{" "}
              <a
                href="https://sistema.appbarber.com.br"
                target="_blank"
                rel="noopener noreferrer"
                className="text-accent hover:underline"
              >
                sistema.appbarber.com.br
              </a>{" "}
              na loja desejada.
            </li>
            <li>
              F12 → <strong>Application</strong> → <strong>Cookies</strong> → copie o <strong>PHPSESSID</strong>.
            </li>
            <li>Para a outra loja, use outra janela anônima.</li>
            <li>
              Não clique em <strong>&quot;Sair&quot;</strong> depois de copiar — apenas feche a janela.
            </li>
          </ol>

          {lojas.map((loja, idx) => (
            <div key={idx} className="p-4 border border-card-border rounded-lg space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">Loja {idx + 1}</span>
                {lojas.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setLojas((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-xs text-danger hover:underline"
                  >
                    Remover
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  aria-label="ID da loja"
                  value={loja.id}
                  onChange={(e) => mudar(idx, "id", e.target.value)}
                  placeholder="ID (ex: Panoramico)"
                  className={campoCls}
                />
                <input
                  type="text"
                  aria-label="Nome da loja"
                  value={loja.name}
                  onChange={(e) => mudar(idx, "name", e.target.value)}
                  placeholder="Nome (ex: Shopping Panorâmico)"
                  className={campoCls}
                />
              </div>
              <input
                type="text"
                aria-label="PHPSESSID"
                value={loja.phpSessionId}
                onChange={(e) => mudar(idx, "phpSessionId", e.target.value)}
                placeholder="PHPSESSID"
                className={`w-full font-mono ${campoCls}`}
              />
            </div>
          ))}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setLojas((prev) => [...prev, { id: "", name: "", phpSessionId: "" }])}
              className="text-sm text-accent hover:underline"
            >
              + Adicionar loja
            </button>
            <button
              type="button"
              onClick={salvar}
              disabled={estado === "saving" || validas.length === 0}
              className="flex items-center gap-2 px-5 py-2.5 bg-accent text-sidebar-bg rounded-lg font-medium text-sm hover:bg-accent-light transition-colors disabled:opacity-50"
            >
              {estado === "saving" ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle size={16} />}
              Salvar cookies
            </button>
            {estado === "saved" && (
              <span className="text-success text-sm flex items-center gap-1">
                <CheckCircle size={14} /> Salvo!
              </span>
            )}
            {estado === "error" && (
              <span className="text-danger text-sm flex items-center gap-1">
                <XCircle size={14} /> Erro ao salvar
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
