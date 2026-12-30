import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { CONFIG } from "./config.js";

const STORAGE_CHAT = "sam_ai_web_chat_v1";
const STORAGE_THEME = "sam_ai_web_theme_v1";
const STORAGE_TRANS = "sam_ai_web_trans_v1";
const STORAGE_MODEL = "sam_ai_web_fast_model_v1";
const REQUEST_TIMEOUT_MS = 14000;

function safeGetStorage(key, fallback = "") {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

function safeSetStorage(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {}
}

const state = {
  user: null,
  tab: "home",
  direction: "fr-mos",
  chatBusy: false,
  transBusy: false,
  messages: [],
  translations: [],
  firebaseReady: false,
  auth: null,
  preferredModel: safeGetStorage(STORAGE_MODEL, ""),
};

const el = (id) => document.getElementById(id);

function setStatus(text, ok) {
  const badge = el("proxy-status");
  if (!badge) return;
  badge.textContent = text;
  badge.classList.toggle("ok", !!ok);
  badge.classList.toggle("err", ok === false);
}

function loadLocal() {
  try {
    state.messages = JSON.parse(safeGetStorage(STORAGE_CHAT, "[]"));
    if (!Array.isArray(state.messages)) state.messages = [];
  } catch { state.messages = []; }
  try {
    state.translations = JSON.parse(safeGetStorage(STORAGE_TRANS, "[]"));
    if (!Array.isArray(state.translations)) state.translations = [];
  } catch { state.translations = []; }
  const savedTheme = safeGetStorage(STORAGE_THEME, "");
  if (savedTheme === "dark" || savedTheme === "light") {
    document.documentElement.dataset.theme = savedTheme;
  }
}

function saveChat() {
  safeSetStorage(STORAGE_CHAT, JSON.stringify(state.messages.slice(-60)));
}

function saveTranslations() {
  safeSetStorage(STORAGE_TRANS, JSON.stringify(state.translations.slice(0, 20)));
}

function rememberWorkingModel(model) {
  state.preferredModel = model;
  safeSetStorage(STORAGE_MODEL, model);
}

function getOrderedModels() {
  const list = Array.isArray(CONFIG.MODELS) ? [...CONFIG.MODELS] : [];
  if (state.preferredModel && list.includes(state.preferredModel)) {
    return [state.preferredModel, ...list.filter((m) => m !== state.preferredModel)];
  }
  return list;
}

function buildGenerationConfig(model, includeThinking, maxOutputTokens) {
  const cfg = { maxOutputTokens };
  if (!includeThinking) return cfg;
  const lower = String(model).toLowerCase();
  if (lower.includes("2.5")) {
    cfg.thinkingConfig = { thinkingBudget: 0 };
  } else if (lower.includes("gemini-3")) {
    cfg.thinkingConfig = { thinkingLevel: "MINIMAL" };
  }
  return cfg;
}

function extractCandidateText(data) {
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return "";
  return parts
    .filter((p) => p && !p.thought && typeof p.text === "string")
    .map((p) => p.text)
    .join("");
}

function extractApiError(rawText, status) {
  try {
    const parsed = JSON.parse(rawText);
    const msg = parsed?.error?.message || parsed?.error;
    if (typeof msg === "string" && msg.trim()) {
      return `${msg.trim().slice(0, 140)} (${status})`;
    }
  } catch {}
  return `Erreur serveur (${status})`;
}

async function fetchWithTimeout(url, options, timeoutMs = REQUEST_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function switchTab(tab) {
  state.tab = tab;
  document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.dataset.view === tab));
  document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  if (tab === "chat") scrollChatBottom();
}

function scrollChatBottom() {
  const box = el("chat-messages");
  if (box) box.scrollTop = box.scrollHeight;
}

function renderChat() {
  const box = el("chat-messages");
  if (!box) return;
  box.replaceChildren();
  if (state.messages.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-card";
    const title = document.createElement("strong");
    title.textContent = "Bonjour ! Je suis Sam AI.";
    const sub = document.createElement("p");
    sub.textContent = "Posez-moi une question en français ou demandez une traduction en mooré.";
    empty.append(title, sub);
    box.appendChild(empty);
    return;
  }
  for (const msg of state.messages) {
    const row = document.createElement("div");
    row.className = `bubble ${msg.role === "user" ? "user" : "ai"}`;
    row.textContent = msg.text;
    box.appendChild(row);
  }
  scrollChatBottom();
}

function updateLastAiBubble(text) {
  const box = el("chat-messages");
  if (!box) return;
  const last = box.lastElementChild;
  if (last && last.classList.contains("ai")) {
    last.textContent = text;
    scrollChatBottom();
  } else {
    renderChat();
  }
}

function renderTranslations() {
  const list = el("trans-history");
  if (!list) return;
  list.replaceChildren();
  for (const item of state.translations) {
    const card = document.createElement("div");
    card.className = "card mini-card";
    const src = document.createElement("div");
    src.className = "muted small";
    src.textContent = `${item.dir === "fr-mos" ? "FR → Mooré" : "Mooré → FR"} · ${item.source}`;
    const dst = document.createElement("div");
    dst.className = "strong-text";
    dst.textContent = item.result;
    card.append(src, dst);
    list.appendChild(card);
  }
}

function renderAuthUI() {
  const isSignedIn = !!state.user;
  if (el("auth-logged-out")) el("auth-logged-out").hidden = isSignedIn;
  if (el("auth-logged-in")) el("auth-logged-in").hidden = !isSignedIn;
  if (el("login-reminder")) el("login-reminder").hidden = isSignedIn;
  if (isSignedIn) {
    el("user-email").textContent = state.user.email || "";
    el("user-name").textContent = state.user.displayName || "Utilisateur Sam AI";
  }
  if (el("firebase-missing")) el("firebase-missing").hidden = state.firebaseReady;
}

function setAuthMessage(text, isError = false) {
  const box = el("auth-msg");
  if (!box) return;
  box.textContent = text;
  box.className = `msg ${isError ? "error" : "info"}`;
  box.hidden = !text;
}

async function checkHealth() {
  try {
    const resp = await fetchWithTimeout(`${CONFIG.PROXY_BASE_URL}/health`, { cache: "no-store" }, 8000);
    if (!resp.ok) throw new Error();
    const data = await resp.json();
    setStatus(data.ok ? "Serveur en ligne" : "Serveur occupé", !!data.ok);
  } catch {
    setStatus("Hors ligne", false);
  }
}

async function requireToken(forceRefresh = false) {
  if (!state.user) {
    switchTab("profile");
    throw new Error("Connectez-vous d'abord dans l'onglet Profil pour utiliser Sam AI.");
  }
  return state.user.getIdToken(forceRefresh);
}

async function callSamGemini(systemInstruction, contents, maxOutputTokens = 700) {
  let token = await requireToken(false);
  let lastError = "Réponse indisponible pour le moment.";

  for (const model of getOrderedModels()) {
    let tryWithoutThinking = false;
    for (let attempt = 0; attempt < 2; attempt++) {
      const url = `${CONFIG.PROXY_BASE_URL}/gemini/models/${encodeURIComponent(model)}:generateContent`;
      const body = {
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents,
        generationConfig: buildGenerationConfig(model, !tryWithoutThinking, maxOutputTokens),
      };
      let resp;
      try {
        resp = await fetchWithTimeout(url, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify(body),
        });
      } catch (e) {
        lastError = e?.name === "AbortError" ? "Délai dépassé, nouvel essai..." : "Erreur réseau.";
        break;
      }
      if (resp.status === 401 && attempt === 0) {
        token = await requireToken(true);
        continue;
      }
      if (resp.status === 429) {
        const err = await resp.json().catch(() => ({}));
        throw new Error(err.error || "Trop de requêtes, patientez quelques secondes.");
      }
      if (resp.status === 400 && !tryWithoutThinking && body.generationConfig.thinkingConfig) {
        tryWithoutThinking = true;
        continue;
      }
      if (!resp.ok) {
        const raw = await resp.text().catch(() => "");
        lastError = extractApiError(raw, resp.status);
        break;
      }
      const data = await resp.json();
      const text = extractCandidateText(data).trim();
      if (text) {
        rememberWorkingModel(model);
        return text;
      }
      lastError = "Réponse vide du modèle.";
      break;
    }
  }
  throw new Error(lastError);
}

async function callSamGeminiStream(systemInstruction, contents, onChunk) {
  let token = await requireToken(false);
  let lastError = "Réponse indisponible pour le moment.";

  for (const model of getOrderedModels()) {
    let tryWithoutThinking = false;
    for (let attempt = 0; attempt < 2; attempt++) {
      const url = `${CONFIG.PROXY_BASE_URL}/gemini/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`;
      const body = {
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents,
        generationConfig: buildGenerationConfig(model, !tryWithoutThinking, 900),
      };
      let resp;
      try {
        resp = await fetchWithTimeout(url, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify(body),
        }, 20000);
      } catch (e) {
        lastError = e?.name === "AbortError" ? "Délai dépassé." : "Erreur réseau.";
        break;
      }
      if (resp.status === 401 && attempt === 0) {
        token = await requireToken(true);
        continue;
      }
      if (resp.status === 429) {
        const err = await resp.json().catch(() => ({}));
        throw new Error(err.error || "Trop de requêtes, patientez quelques secondes.");
      }
      if (resp.status === 400 && !tryWithoutThinking && body.generationConfig.thinkingConfig) {
        tryWithoutThinking = true;
        continue;
      }
      if (!resp.ok || !resp.body) {
        const raw = await resp.text().catch(() => "");
        lastError = extractApiError(raw, resp.status);
        break;
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let fullText = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";
        for (const line of lines) {
          if (!line.startsWith("data:")) continue;
          const payload = line.slice(5).trim();
          if (!payload || payload === "[DONE]") continue;
          try {
            const parsed = JSON.parse(payload);
            const piece = extractCandidateText(parsed);
            if (piece) {
              fullText += piece;
              onChunk(fullText);
            }
          } catch {}
        }
      }

      if (fullText.trim()) {
        rememberWorkingModel(model);
        return fullText.trim();
      }
      break;
    }
  }
  return callSamGemini(systemInstruction, contents, 900);
}

async function handleChatSend(event) {
  event.preventDefault();
  const input = el("chat-input");
  const text = (input.value || "").trim();
  if (!text || state.chatBusy) return;

  state.chatBusy = true;
  el("chat-send").disabled = true;
  input.value = "";
  state.messages.push({ role: "user", text });
  state.messages.push({ role: "model", text: "Sam AI répond..." });
  renderChat();

  const history = state.messages.slice(-11, -1).map((m) => ({
    role: m.role === "user" ? "user" : "model",
    parts: [{ text: m.text }],
  }));

  try {
    const reply = await callSamGeminiStream(
      "Tu es Sam AI, un assistant chaleureux, rapide et précis créé au Burkina Faso. Réponds de façon claire et directe en français naturel (ou en mooré si on te le demande).",
      history,
      (partial) => {
        state.messages[state.messages.length - 1] = { role: "model", text: partial };
        updateLastAiBubble(partial);
      }
    );
    state.messages[state.messages.length - 1] = { role: "model", text: reply };
    saveChat();
  } catch (err) {
    state.messages[state.messages.length - 1] = {
      role: "model",
      text: err?.message || "Impossible de joindre Sam AI.",
    };
  } finally {
    state.chatBusy = false;
    el("chat-send").disabled = false;
    renderChat();
  }
}

async function handleTranslate(event) {
  if (event) event.preventDefault();
  const text = (el("trans-input").value || "").trim();
  const out = el("trans-output");
  if (!text) {
    out.textContent = "Écrivez d'abord un mot ou une phrase à traduire.";
    return;
  }
  if (state.transBusy) return;

  state.transBusy = true;
  el("trans-btn").disabled = true;
  out.textContent = "Traduction rapide...";

  const prompt =
    state.direction === "fr-mos"
      ? `Traduis ce texte français en mooré naturel du Burkina Faso. Donne uniquement la traduction, sans explication :\n\n${text}`
      : `Traduis ce texte mooré du Burkina Faso en français naturel. Donne uniquement la traduction, sans explication :\n\n${text}`;

  try {
    const reply = await callSamGemini(
      "Tu es un traducteur expert français-mooré (Burkina Faso). Réponds uniquement par la traduction exacte, sans commentaire.",
      [{ role: "user", parts: [{ text: prompt }] }],
      300
    );
    out.textContent = reply;
    state.translations.unshift({ dir: state.direction, source: text, result: reply });
    state.translations = state.translations.slice(0, 20);
    saveTranslations();
    renderTranslations();
  } catch (err) {
    out.textContent = err?.message || "Erreur pendant la traduction.";
  } finally {
    state.transBusy = false;
    el("trans-btn").disabled = false;
  }
}

function initFirebase() {
  const fb = CONFIG.FIREBASE || {};
  if (!fb.apiKey || !fb.authDomain || !fb.projectId || !fb.appId) {
    state.firebaseReady = false;
    renderAuthUI();
    return;
  }
  const app = initializeApp(fb);
  state.auth = getAuth(app);
  state.firebaseReady = true;
  getRedirectResult(state.auth).catch((err) => setAuthMessage(err?.message || "Erreur de connexion Google.", true));
  onAuthStateChanged(state.auth, (user) => {
    state.user = user;
    renderAuthUI();
  });
}

function bindEvents() {
  document.querySelectorAll(".tab-btn").forEach((btn) => btn.addEventListener("click", () => switchTab(btn.dataset.tab)));
  document.querySelectorAll("[data-go]").forEach((btn) => btn.addEventListener("click", () => switchTab(btn.dataset.go)));
  document.querySelectorAll("[data-prompt]").forEach((chip) => {
    chip.addEventListener("click", () => {
      switchTab("chat");
      el("chat-input").value = chip.dataset.prompt;
      el("chat-input").focus();
    });
  });

  el("chat-form").addEventListener("submit", handleChatSend);
  el("trans-form").addEventListener("submit", handleTranslate);

  el("dir-toggle").addEventListener("click", () => {
    state.direction = state.direction === "fr-mos" ? "mos-fr" : "fr-mos";
    el("dir-label").textContent = state.direction === "fr-mos" ? "Français → Mooré" : "Mooré → Français";
  });

  el("trans-copy").addEventListener("click", async () => {
    const txt = el("trans-output").textContent || "";
    if (!txt) return;
    try {
      await navigator.clipboard.writeText(txt);
      el("trans-copy").textContent = "Copié !";
      setTimeout(() => { el("trans-copy").textContent = "Copier"; }, 1500);
    } catch {}
  });

  el("trans-speak").addEventListener("click", () => {
    const txt = el("trans-output").textContent || "";
    if (!txt || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(txt);
    u.lang = "fr-FR";
    window.speechSynthesis.speak(u);
  });

  el("google-signin-btn").addEventListener("click", async () => {
    if (!state.auth) return;
    setAuthMessage("");
    const provider = new GoogleAuthProvider();
    try {
      await signInWithPopup(state.auth, provider);
    } catch (err) {
      if (err?.code === "auth/popup-blocked" || err?.code === "auth/operation-not-supported-in-this-environment") {
        await signInWithRedirect(state.auth, provider);
      } else {
        setAuthMessage(err?.message || "Connexion Google impossible.", true);
      }
    }
  });

  el("email-login-btn").addEventListener("click", async () => {
    if (!state.auth) return;
    try {
      await signInWithEmailAndPassword(state.auth, (el("auth-email").value || "").trim(), el("auth-pass").value || "");
      setAuthMessage("");
    } catch { setAuthMessage("Email ou mot de passe incorrect.", true); }
  });

  el("email-signup-btn").addEventListener("click", async () => {
    if (!state.auth) return;
    try {
      await createUserWithEmailAndPassword(state.auth, (el("auth-email").value || "").trim(), el("auth-pass").value || "");
      setAuthMessage("Compte créé et connecté !");
    } catch (err) { setAuthMessage(err?.message || "Impossible de créer le compte.", true); }
  });

  el("signout-btn").addEventListener("click", async () => { if (state.auth) await signOut(state.auth); });
  el("clear-chat-btn").addEventListener("click", () => { state.messages = []; saveChat(); renderChat(); });
  el("theme-toggle").addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    safeSetStorage(STORAGE_THEME, next);
  });
}

loadLocal();
bindEvents();
renderChat();
renderTranslations();
initFirebase();
checkHealth();
