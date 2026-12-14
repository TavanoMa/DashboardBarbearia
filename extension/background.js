// Background service worker — escuta mudanças no cookie PHPSESSID do AppBarber
// e envia pro dashboard sempre que o cookie troca (= login novo ou renovação).
//
// Config fica em chrome.storage.local:
//   - dashboardUrl: URL base do dashboard (ex.: https://dashboard-two-teal-35.vercel.app)
//   - syncToken:    token compartilhado com o backend
//   - storeId:      qual loja esta instância do Chrome está usando
//   - autoSync:     true/false (padrão: true)

const APPBARBER_HOST = "sistema.appbarber.com.br";
const COOKIE_NAME = "PHPSESSID";
const APPBLZ_COOKIE = "APPBLZ_ID"; // identifica a loja; sem ele o AppBarber responde "Informe o ID"
const DEBOUNCE_MS = 3000;
let debounceHandle = null;

// ---------------------------------------------------------------------------

async function getConfig() {
  return await chrome.storage.local.get([
    "dashboardUrl",
    "syncToken",
    "storeId",
    "autoSync",
  ]);
}

async function setStatus(status) {
  const now = new Date().toISOString();
  await chrome.storage.local.set({
    lastStatus: status,
    lastStatusAt: now,
  });
  // Mostra um "badge" curto no ícone pra feedback visual
  const text =
    status.type === "ok"
      ? "OK"
      : status.type === "warn"
      ? "!"
      : status.type === "error"
      ? "X"
      : "";
  const color =
    status.type === "ok"
      ? "#10b981"
      : status.type === "warn"
      ? "#f59e0b"
      : "#ef4444";
  try {
    await chrome.action.setBadgeText({ text });
    await chrome.action.setBadgeBackgroundColor({ color });
    setTimeout(() => chrome.action.setBadgeText({ text: "" }), 8000);
  } catch {}
}

async function readPhpSessionCookie() {
  const cookie = await chrome.cookies.get({
    url: `https://${APPBARBER_HOST}/`,
    name: COOKIE_NAME,
  });
  return cookie ? cookie.value : null;
}

async function readAppblzCookie() {
  const cookie = await chrome.cookies.get({
    url: `https://${APPBARBER_HOST}/`,
    name: APPBLZ_COOKIE,
  });
  return cookie ? cookie.value : null;
}

async function syncNow(trigger) {
  const { dashboardUrl, syncToken, storeId, autoSync } = await getConfig();
  if (autoSync === false && trigger !== "manual") {
    await setStatus({
      type: "warn",
      message: "Sincronização automática desligada",
    });
    return { ok: false, reason: "autoSyncOff" };
  }
  if (!dashboardUrl || !syncToken || !storeId) {
    await setStatus({
      type: "warn",
      message: "Falta configurar URL, token ou loja",
    });
    return { ok: false, reason: "notConfigured" };
  }

  const phpSessionId = await readPhpSessionCookie();
  if (!phpSessionId) {
    await setStatus({
      type: "warn",
      message: "Nenhum cookie do AppBarber. Faça login no sistema.appbarber.com.br.",
    });
    return { ok: false, reason: "noCookie" };
  }

  const appblzId = await readAppblzCookie();
  if (!appblzId) {
    await setStatus({
      type: "warn",
      message: "Falta o cookie APPBLZ_ID. Entre na loja no sistema.appbarber.com.br e sincronize de novo.",
    });
    return { ok: false, reason: "noAppblz" };
  }

  try {
    const res = await fetch(`${dashboardUrl.replace(/\/$/, "")}/api/auth/sync-cookie`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-sync-token": syncToken,
      },
      body: JSON.stringify({ storeId, phpSessionId, appblzId, source: trigger || "auto" }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      await setStatus({
        type: "error",
        message: data.error || `HTTP ${res.status}`,
      });
      return { ok: false, reason: data.error || `HTTP ${res.status}` };
    }
    if (data.status === "alive" || data.warning) {
      await setStatus({
        type: "warn",
        message: `Cookie enviado, mas o AppBarber não está com loja selecionada. Abra sistema.appbarber.com.br, entre na loja "${data.storeName || storeId}" e clique em Sincronizar de novo.`,
      });
      return { ok: true, storeName: data.storeName, warning: true };
    }
    await setStatus({
      type: "ok",
      message: `Loja "${data.storeName || storeId}" atualizada com dados`,
    });
    return { ok: true, storeName: data.storeName };
  } catch (err) {
    await setStatus({
      type: "error",
      message: `Erro de rede: ${err.message || err}`,
    });
    return { ok: false, reason: String(err) };
  }
}

function scheduleSync(trigger) {
  if (debounceHandle) clearTimeout(debounceHandle);
  debounceHandle = setTimeout(() => {
    debounceHandle = null;
    syncNow(trigger);
  }, DEBOUNCE_MS);
}

// --- Eventos ----------------------------------------------------------------

chrome.cookies.onChanged.addListener((info) => {
  if (!info.cookie.domain.endsWith(APPBARBER_HOST)) return;
  if (info.cookie.name !== COOKIE_NAME && info.cookie.name !== APPBLZ_COOKIE) return;
  if (info.removed) return;
  scheduleSync("cookieChange");
});

// Mensagens vindas do popup
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === "syncNow") {
    syncNow("manual").then(sendResponse);
    return true; // async
  }
  if (msg?.type === "readCookie") {
    readPhpSessionCookie().then((v) => sendResponse({ cookie: v }));
    return true;
  }
});

// Sanity check de hora em hora — se o cookie ainda estiver válido no browser,
// manda pro dashboard de novo (segura contra "cookie novo que a gente perdeu").
chrome.alarms.create("periodicSync", { periodInMinutes: 60 });
// Auto-refresh a cada 45 min — abre uma aba invisível no AppBarber, deixa o
// navegador renovar os cookies (que o servidor NÃO renova via API), captura
// e sincroniza. Precisa do Chrome aberto + já logado no AppBarber nesse profile.
chrome.alarms.create("autoRefresh", { periodInMinutes: 45 });

chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === "periodicSync") syncNow("periodic");
  if (a.name === "autoRefresh") autoRefresh();
});

const APPBARBER_URL = `https://${APPBARBER_HOST}/`;

async function autoRefresh() {
  const { autoSync } = await getConfig();
  if (autoSync === false) return;

  // Abre aba invisível no AppBarber. O Chrome vai mandar os cookies atuais;
  // se estiverem válidos, o AppBarber renova tudo e devolve a home logada;
  // se expiraram, cai no login (nesse caso só não consegue renovar — não quebra).
  let tab;
  try {
    tab = await chrome.tabs.create({ url: APPBARBER_URL, active: false });
  } catch (err) {
    console.warn("[autoRefresh] falha ao abrir aba:", err);
    return;
  }

  // Espera a página carregar (até 20s). Chrome emite onUpdated com status complete.
  await new Promise((resolve) => {
    const timeout = setTimeout(() => {
      chrome.tabs.onUpdated.removeListener(onUpdated);
      resolve();
    }, 20000);
    function onUpdated(tabId, info) {
      if (tabId === tab.id && info.status === "complete") {
        clearTimeout(timeout);
        chrome.tabs.onUpdated.removeListener(onUpdated);
        // Dá mais 3s pra qualquer set-cookie tardio.
        setTimeout(resolve, 3000);
      }
    }
    chrome.tabs.onUpdated.addListener(onUpdated);
  });

  // Força sincronização do cookie novo.
  await syncNow("autoRefresh");

  // Fecha a aba invisível.
  try {
    await chrome.tabs.remove(tab.id);
  } catch {}
}
