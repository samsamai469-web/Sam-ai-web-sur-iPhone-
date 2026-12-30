import * as CFG from "./config.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getFirestore,
  collection,
  query,
  where,
  orderBy,
  limit,
  getDocs,
  addDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const firebaseConfig =
  CFG.firebaseConfig ||
  CFG.FIREBASE_CONFIG ||
  CFG.default?.firebaseConfig ||
  CFG.default?.FIREBASE_CONFIG ||
  null;

const PROXY_BASE = String(
  CFG.PROXY_URL ||
    CFG.proxyUrl ||
    CFG.default?.PROXY_URL ||
    CFG.default?.proxyUrl ||
    "https://sam-ai-proxy.samsamai469.workers.dev"
).replace(/\/+$/, "");

const ADMIN_EMAIL = String(
  CFG.ADMIN_EMAIL ||
    CFG.adminEmail ||
    CFG.default?.ADMIN_EMAIL ||
    "samsamai469@gmail.com"
).toLowerCase();

const MODEL_CANDIDATES = Array.isArray(CFG.GEMINI_MODELS)
  ? CFG.GEMINI_MODELS
  : Array.isArray(CFG.MODELS)
    ? CFG.MODELS
    : ["gemini-2.5-flash-lite", "gemini-2.5-flash", "gemini-2.0-flash"];

const APP_VERSION = "2.0.0-web";

const STORAGE_KEYS = {
  theme: "sam_theme",
  lang: "sam_lang",
  chat: "sam_chat_history",
  trans: "sam_trans_history",
  favs: "sam_favorites",
  model: "sam_preferred_model"
};

const NAV_LABELS = {
  fr: {
    subtitle: "Assistant intelligent & Traducteur Multimodal",
    home: "Accueil",
    translate: "Traduire",
    learn: "Apprendre",
    news: "Actus",
    profile: "Profil"
  },
  moore: {
    subtitle: "Bãng-m-meng la gom-biisi",
    home: "Yiri",
    translate: "Gom-lebgre",
    learn: "Zãmsg",
    news: "Kibay",
    profile: "Ned tɩɩr"
  },
  dioula: {
    subtitle: "Kalan ni kuman fanga",
    home: "So",
    translate: "Kuma bayɛlɛman",
    learn: "Kalan",
    news: "Kibarow",
    profile: "Môgô"
  },
  haoussa: {
    subtitle: "Koyan harshe da fassara",
    home: "Gida",
    translate: "Fassara",
    learn: "Koyo",
    news: "Labarai",
    profile: "Bayanai"
  }
};

const SPECIAL_CHARS = {
  Mooré: ["ẽ", "ĩ", "õ", "ʋ", "ɛ", "ɩ", "ũ"],
  Dioula: ["ɛ", "ɔ", "ɲ", "ŋ"],
  Haoussa: ["ɓ", "ɗ", "ƙ", "ƴ", "Ɓ", "Ɗ", "Ƙ", "Ƴ"]
};

const MOORE_CATEGORIES = [
  "Toutes",
  "Famille",
  "Aliments",
  "Animaux",
  "Vêtements",
  "Métiers",
  "Maison",
  "Nature"
];

const MOORE_ITEMS = [
  { word: "M'ma", pron: "Oum-ma", cat: "Famille", fr: "Mère / Maman", info: "Mère burkinabè et son enfant au foyer familial.", emoji: "👩🏾" },
  { word: "M'ba", pron: "Em-ba", cat: "Famille", fr: "Père / Papa", info: "Père de famille burkinabè bienveillant et respecté.", emoji: "👨🏾" },
  { word: "Biiga", pron: "Bii-ga", cat: "Famille", fr: "Enfant", info: "Enfant burkinabè joyeux et plein de vie.", emoji: "🧒🏾" },
  { word: "Saamba", pron: "Saam-ba", cat: "Famille", fr: "Famille / Parents", info: "Famille burkinabè unie et chaleureuse.", emoji: "👨🏾‍👩🏾‍👧🏾‍👦🏾" },
  { word: "Koom", pron: "Koum", cat: "Aliments", fr: "Eau (Source de vie)", info: "Eau fraîche et pure, première boisson offerte à chaque invité au Faso.", emoji: "💧" },
  { word: "Rii", pron: "Rii", cat: "Aliments", fr: "Manger / Repas", info: "Personne burkinabè savourant un bon repas chaud.", emoji: "🍽️" },
  { word: "Sagbo", pron: "Sag-bo", cat: "Aliments", fr: "Tô (Plat traditionnel de mil/maïs)", info: "Plat traditionnel national burkinabè de pâte de mil ou maïs avec sa sauce gombo.", emoji: "🍲" },
  { word: "Gõse", pron: "Gonn-sé", cat: "Nature", fr: "Dormir / Se reposer", info: "Moment de repos paisible et réparateur.", emoji: "🌙" },
  { word: "Yiri", pron: "Yi-ri", cat: "Maison", fr: "Maison / Concession", info: "Maison traditionnelle en terre et concession familiale au Burkina Faso.", emoji: "🏠" },
  { word: "Kooda", pron: "Kou-da", cat: "Métiers", fr: "Agriculteur / Cultivateur", info: "Cultivateur burkinabè travaillant la terre avec courage et savoir-faire.", emoji: "🌾" },
  { word: "Saba", pron: "Sa-ba", cat: "Métiers", fr: "Forgeron artisan", info: "Artisan forgeron façonnant le métal avec passion dans son atelier.", emoji: "⚒️" },
  { word: "Faso Dan Fani", pron: "Fa-so Dan Fa-ni", cat: "Vêtements", fr: "Pagne tissé traditionnel burkinabè", info: "Pagne en coton tissé à la main, symbole national de l'identité burkinabè.", emoji: "🧵" },
  { word: "Wéefo", pron: "Wé-fo", cat: "Animaux", fr: "Cheval (Étalon du Faso)", info: "L'Étalon noble, symbole de courage et de fierté nationale du Burkina Faso.", emoji: "🐎" },
  { word: "Bua", pron: "Bou-a", cat: "Animaux", fr: "Chèvre", info: "Chèvre paisible dans la cour d'un village burkinabè.", emoji: "🐐" },
  { word: "Koodo", pron: "Kou-do", cat: "Nature", fr: "Champ de sorgho / Mil", info: "Champ de sorgho et mil doré au cœur des terroirs du Burkina Faso.", emoji: "🌿" }
];

const DIOULA_CATEGORIES = [
  "Tous",
  "Famille",
  "Nourriture",
  "Objets & Métiers",
  "Animaux",
  "Vêtements"
];

const DIOULA_ITEMS = [
  { word: "Den", pron: "Dèn", cat: "Famille", fr: "Enfant", emoji: "🧒🏾" },
  { word: "Ba", pron: "Ba", cat: "Famille", fr: "Mère / Maman", emoji: "👩🏾" },
  { word: "Fa", pron: "Fa", cat: "Famille", fr: "Père / Papa", emoji: "👨🏾" },
  { word: "So", pron: "So", cat: "Famille", fr: "Maison / Concession", emoji: "🏠" },
  { word: "Dumuni", pron: "Dou-mou-ni", cat: "Nourriture", fr: "Nourriture / Repas", emoji: "🍽️" },
  { word: "Ji", pron: "Dji", cat: "Nourriture", fr: "Eau", emoji: "💧" },
  { word: "Tô", pron: "Tô", cat: "Nourriture", fr: "Tô (Plat traditionnel)", emoji: "🍲" },
  { word: "Sènɛkɛla", pron: "Sè-nè-kè-la", cat: "Objets & Métiers", fr: "Cultivateur / Agriculteur", emoji: "🌾" },
  { word: "Numun", pron: "Nou-moun", cat: "Objets & Métiers", fr: "Forgeron", emoji: "⚒️" },
  { word: "Sô", pron: "Sô", cat: "Animaux", fr: "Cheval (Étalon)", emoji: "🐎" },
  { word: "Ba (Sagaba)", pron: "Ba", cat: "Animaux", fr: "Chèvre", emoji: "🐐" },
  { word: "Faso Dan Fani", pron: "Fa-so Dan Fa-ni", cat: "Vêtements", fr: "Pagne tissé burkinabè", emoji: "🧵" }
];

const DICTIONARY_ITEMS = [
  ...MOORE_ITEMS.map((i) => ({ lang: "Mooré", word: i.word, pron: i.pron, fr: i.fr, cat: i.cat, extra: i.info })),
  ...DIOULA_ITEMS.map((i) => ({ lang: "Dioula", word: i.word, pron: i.pron, fr: i.fr, cat: i.cat, extra: "Vocabulaire Dioula du Burkina Faso" })),
  { lang: "Mooré", word: "Ne y yibeoogo", pron: "Nè y yi-bè-oo-go", fr: "Bonjour (le matin)", cat: "Salutations", extra: "Réponse : Ne yãmb me / N sãna" },
  { lang: "Mooré", word: "Ne y wĩndga", pron: "Nè y winn-dga", fr: "Bonjour (à midi / après-midi)", cat: "Salutations", extra: "Salutation courante en journée" },
  { lang: "Mooré", word: "Ne y zaabre", pron: "Nè y zaa-bré", fr: "Bonsoir", cat: "Salutations", extra: "Salutation du soir" },
  { lang: "Mooré", word: "Barka", pron: "Bar-ka", fr: "Merci", cat: "Salutations", extra: "Merci beaucoup : Barka wʋsgo" },
  { lang: "Mooré", word: "Laafɩ bɩ?", pron: "Laa-fi bi ?", fr: "Est-ce la paix / Comment allez-vous ?", cat: "Salutations", extra: "Réponse : Laafɩ bala (La paix seulement)" },
  { lang: "Dioula", word: "I ni sɔgɔma", pron: "I ni so-go-ma", fr: "Bonjour (le matin)", cat: "Salutations", extra: "Réponse : Nba / Nse, i ni sɔgɔma" },
  { lang: "Dioula", word: "I ni tile", pron: "I ni ti-lè", fr: "Bonjour (en journée)", cat: "Salutations", extra: "Salutation de midi et après-midi" },
  { lang: "Dioula", word: "I ni wula", pron: "I ni wou-la", fr: "Bonsoir", cat: "Salutations", extra: "Salutation du soir" },
  { lang: "Dioula", word: "A ni ce", pron: "A ni tché", fr: "Merci / Bravo", cat: "Salutations", extra: "Expression de gratitude" },
  { lang: "Dioula", word: "I ka kɛnɛ wa?", pron: "I ka kè-nè wa ?", fr: "Comment vas-tu ?", cat: "Salutations", extra: "Réponse : Tɔɔrɔ tɛ (Pas de problème)" },
  { lang: "Haoussa", word: "Sannu", pron: "San-nou", fr: "Bonjour / Salut", cat: "Salutations", extra: "Salutation polie en Haoussa" },
  { lang: "Haoussa", word: "Na gode", pron: "Na go-dé", fr: "Merci", cat: "Salutations", extra: "Merci beaucoup : Na gode sosai" },
  { lang: "Haoussa", word: "Yaya kake?", pron: "Ya-ya ka-ké ?", fr: "Comment vas-tu ? (homme)", cat: "Salutations", extra: "Réponse : Lafiya lau (Très bien)" },
  { lang: "Haoussa", word: "Ruwa", pron: "Rou-wa", fr: "Eau", cat: "Aliments", extra: "Mot essentiel du quotidien" }
];

const LESSONS = [
  { id: "salut", icon: "👋", title: "Salutations du matin et du soir", desc: "Dire bonjour, bonsoir et demander des nouvelles avec respect" },
  { id: "famille", icon: "👨🏾‍👩🏾‍👧🏾", title: "La famille & le respect", desc: "Mère, père, enfant, aînés et expressions de foyer" },
  { id: "marche", icon: "🛒", title: "Au marché & commerce", desc: "Demander le prix, négocier poliment et remercier" },
  { id: "nombres", icon: "🔢", title: "Compter de 1 à 10", desc: "Les bases des chiffres et quantités du quotidien" },
  { id: "cuisine", icon: "🍲", title: "Nourriture & eau", desc: "Partager un repas, demander de l'eau et apprécier le tô" }
];

const BURKINA_PEOPLE = [
  { name: "Thomas Sankara", role: "Révolutionnaire & Homme d'État", note: "Symbole d'intégrité, de souveraineté et de promotion du Faso Dan Fani." },
  { name: "Pr. Joseph Ki-Zerbo", role: "Historien & Intellectuel", note: "Penseur africain majeur de l'histoire générale de l'Afrique." },
  { name: "Idrissa Ouédraogo", role: "Cinéaste", note: "Lauréat du Grand Prix du Jury à Cannes (Tilaï), pilier du cinéma burkinabè." },
  { name: "Hugues Fabrice Zango", role: "Champion d'athlétisme", note: "Premier médaillé olympique et champion du monde du triple saut pour le Burkina." }
];

const readJson = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};
const writeJson = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* quota ignoré */
  }
};

const state = {
  tab: "home",
  subview: null,
  theme: localStorage.getItem(STORAGE_KEYS.theme) || "light",
  lang: localStorage.getItem(STORAGE_KEYS.lang) || "fr",
  mooreCat: "Toutes",
  mooreIdx: 0,
  dioulaCat: "Tous",
  dioulaIdx: 0,
  transSubtab: "direct",
  learnLang: "Mooré",
  chatHistory: readJson(STORAGE_KEYS.chat, []),
  transHistory: readJson(STORAGE_KEYS.trans, []),
  favorites: readJson(STORAGE_KEYS.favs, []),
  preferredModel: localStorage.getItem(STORAGE_KEYS.model) || MODEL_CANDIDATES[0],
  user: null,
  chatBusy: false,
  transBusy: false,
  learnBusy: false,
  newsBusy: false,
  lastTranslation: null
};

const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

let auth = null;
let db = null;
let firebaseReady = false;
if (firebaseConfig && firebaseConfig.apiKey) {
  try {
    const app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);
    firebaseReady = true;
  } catch (e) {
    console.warn("Firebase init warning:", e);
  }
}

function toast(msg) {
  let el = document.getElementById("sam-toast");
  if (!el) {
    el = document.createElement("div");
    el.id = "sam-toast";
    el.className = "toast";
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove("show"), 2600);
}

function speakText(text, lang = "fr-FR") {
  if (!("speechSynthesis" in window) || !text) {
    toast("Lecture vocale non disponible sur ce navigateur.");
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    u.rate = 0.96;
    window.speechSynthesis.speak(u);
  } catch {
    toast("Impossible de lire ce texte.");
  }
}

function startDictation(targetInput, btnEl) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    toast("Dictée vocale non prise en charge ici. Utilisez le micro du clavier iPhone.");
    return;
  }
  const rec = new SR();
  rec.lang = "fr-FR";
  rec.interimResults = false;
  rec.maxAlternatives = 1;
  btnEl?.classList.add("listening");
  toast("Parlez maintenant...");
  rec.onresult = (ev) => {
    const txt = ev.results?.[0]?.[0]?.transcript || "";
    if (txt && targetInput) {
      targetInput.value = targetInput.value ? `${targetInput.value} ${txt}` : txt;
      targetInput.dispatchEvent(new Event("input", { bubbles: true }));
    }
  };
  rec.onerror = () => toast("Micro indisponible ou permission refusée.");
  rec.onend = () => btnEl?.classList.remove("listening");
  try {
    rec.start();
  } catch {
    btnEl?.classList.remove("listening");
  }
}

function applyTheme() {
  document.documentElement.dataset.theme = state.theme;
  const toggle = $("theme-toggle");
  if (toggle) toggle.checked = state.theme === "dark";
}

function applyLangLabels() {
  const t = NAV_LABELS[state.lang] || NAV_LABELS.fr;
  const sub = document.querySelector(".brand-sub");
  if (sub) sub.textContent = t.subtitle;
  document.querySelectorAll(".nav-item").forEach((btn) => {
    const key = btn.dataset.tab;
    const span = btn.querySelector("span:last-child");
    if (span && t[key]) span.textContent = t[key];
  });
  document.querySelectorAll(".lang-choice").forEach((b) => {
    b.classList.toggle("active", b.dataset.lang === state.lang);
  });
}

function renderGreeting() {
  const h = new Date().getHours();
  let title = "Bonsoir,";
  let sub = "Douce soirée et paix";
  if (h >= 5 && h < 12) {
    title = "Bonjour,";
    sub = "Matin radieux au Faso";
  } else if (h >= 12 && h < 18) {
    title = "Bon après-midi,";
    sub = "Bel après-midi d'apprentissage";
  }
  if ($("greet-title")) $("greet-title").textContent = title;
  if ($("greet-sub")) $("greet-sub").textContent = sub;
  const badge = $("greet-badge");
  if (badge) {
    badge.textContent = state.user?.displayName
      ? `Bienvenue, ${state.user.displayName.split(" ")[0]}`
      : "Burkina Faso • Sam AI";
  }
}

function getFilteredMoore() {
  return state.mooreCat === "Toutes"
    ? MOORE_ITEMS
    : MOORE_ITEMS.filter((i) => i.cat === state.mooreCat);
}

function renderMoore() {
  const chips = $("moore-chips");
  if (chips) {
    chips.innerHTML = MOORE_CATEGORIES.map(
      (c) => `<button type="button" class="chip ${c === state.mooreCat ? "active" : ""}" data-cat="${esc(c)}">${esc(c)}</button>`
    ).join("");
    chips.querySelectorAll(".chip").forEach((b) => {
      b.onclick = () => {
        state.mooreCat = b.dataset.cat;
        state.mooreIdx = 0;
        renderMoore();
      };
    });
  }
  const list = getFilteredMoore();
  if (!list.length) return;
  state.mooreIdx = ((state.mooreIdx % list.length) + list.length) % list.length;
  const item = list[state.mooreIdx];
  if ($("moore-cat")) $("moore-cat").textContent = item.cat;
  if ($("moore-counter")) $("moore-counter").textContent = `${state.mooreIdx + 1} / ${list.length}`;
  if ($("moore-word")) $("moore-word").textContent = `${item.emoji} ${item.word}`;
  if ($("moore-pron")) $("moore-pron").textContent = `Prononciation : ${item.pron}`;
  if ($("moore-fr")) $("moore-fr").textContent = item.fr;
  if ($("moore-info")) $("moore-info").textContent = item.info;
}

function getFilteredDioula() {
  return state.dioulaCat === "Tous"
    ? DIOULA_ITEMS
    : DIOULA_ITEMS.filter((i) => i.cat === state.dioulaCat);
}

function renderDioula() {
  const chips = $("dioula-chips");
  if (chips) {
    chips.innerHTML = DIOULA_CATEGORIES.map(
      (c) => `<button type="button" class="chip ${c === state.dioulaCat ? "active" : ""}" data-cat="${esc(c)}">${esc(c)}</button>`
    ).join("");
    chips.querySelectorAll(".chip").forEach((b) => {
      b.onclick = () => {
        state.dioulaCat = b.dataset.cat;
        state.dioulaIdx = 0;
        renderDioula();
      };
    });
  }
  const list = getFilteredDioula();
  if (!list.length) return;
  state.dioulaIdx = ((state.dioulaIdx % list.length) + list.length) % list.length;
  const item = list[state.dioulaIdx];
  if ($("dioula-cat")) $("dioula-cat").textContent = item.cat;
  if ($("dioula-counter")) $("dioula-counter").textContent = `${state.dioulaIdx + 1} / ${list.length}`;
  if ($("dioula-word")) $("dioula-word").textContent = `${item.emoji} ${item.word}`;
  if ($("dioula-pron")) $("dioula-pron").textContent = `Prononciation : ${item.pron}`;
  if ($("dioula-fr")) $("dioula-fr").textContent = item.fr;
}

function renderSpecialChars() {
  const src = $("src-lang")?.value || "Français";
  const dst = $("dst-lang")?.value || "Mooré";
  const activeLang = SPECIAL_CHARS[src] ? src : SPECIAL_CHARS[dst] ? dst : null;
  const wrap = $("special-chars-wrap");
  const row = $("special-chars-row");
  const label = $("special-chars-label");
  if (!wrap || !row) return;
  if (!activeLang) {
    wrap.hidden = true;
    return;
  }
  wrap.hidden = false;
  if (label) label.textContent = `Caractères spéciaux ${activeLang} :`;
  row.innerHTML = SPECIAL_CHARS[activeLang]
    .map((ch) => `<button type="button" class="char-key" data-ch="${esc(ch)}">${esc(ch)}</button>`)
    .join("");
  row.querySelectorAll(".char-key").forEach((btn) => {
    btn.onclick = () => {
      const inp = $("trans-input");
      if (!inp) return;
      const start = inp.selectionStart ?? inp.value.length;
      const end = inp.selectionEnd ?? inp.value.length;
      const ch = btn.dataset.ch;
      inp.value = inp.value.slice(0, start) + ch + inp.value.slice(end);
      inp.focus();
      inp.setSelectionRange(start + ch.length, start + ch.length);
    };
  });
}

function renderDictionary() {
  const q = ($("dict-search")?.value || "").trim().toLowerCase();
  const listEl = $("dict-list");
  if (!listEl) return;
  const items = DICTIONARY_ITEMS.filter(
    (it) =>
      !q ||
      it.word.toLowerCase().includes(q) ||
      it.fr.toLowerCase().includes(q) ||
      it.lang.toLowerCase().includes(q) ||
      it.cat.toLowerCase().includes(q)
  );
  if (!items.length) {
    listEl.innerHTML = `<div class="empty-state">Aucun mot trouvé pour « ${esc(q)} ».</div>`;
    return;
  }
  listEl.innerHTML = items
    .map(
      (it) => `
      <article class="dict-card">
        <div class="dict-top">
          <span class="pill">${esc(it.lang)}</span>
          <span class="muted small">${esc(it.cat)}</span>
        </div>
        <div class="dict-word">${esc(it.word)}</div>
        <div class="dict-pron">Prononciation : ${esc(it.pron)}</div>
        <div class="dict-fr">${esc(it.fr)}</div>
        <div class="muted small">${esc(it.extra || "")}</div>
        <div class="card-actions compact">
          <button type="button" class="btn-outline" data-speak="${esc(it.word)}">Écouter</button>
          <button type="button" class="btn-outline" data-use="${esc(it.word)}" data-lang="${esc(it.lang)}">Traduire</button>
        </div>
      </article>`
    )
    .join("");
  listEl.querySelectorAll("[data-speak]").forEach((b) => {
    b.onclick = () => speakText(b.dataset.speak, "fr-FR");
  });
  listEl.querySelectorAll("[data-use]").forEach((b) => {
    b.onclick = () => {
      if ($("src-lang")) $("src-lang").value = b.dataset.lang;
      if ($("dst-lang")) $("dst-lang").value = "Français";
      if ($("trans-input")) $("trans-input").value = b.dataset.use;
      renderSpecialChars();
      setTransSubtab("direct");
    };
  });
}

function setTransSubtab(which) {
  state.transSubtab = which;
  $("subtab-direct")?.classList.toggle("active", which === "direct");
  $("subtab-dict")?.classList.toggle("active", which === "dict");
  if ($("trans-direct-panel")) $("trans-direct-panel").hidden = which !== "direct";
  if ($("trans-dict-panel")) $("trans-dict-panel").hidden = which !== "dict";
  if (which === "dict") renderDictionary();
}

function renderTransHistory() {
  const el = $("trans-history");
  if (!el) return;
  if (!state.transHistory.length) {
    el.innerHTML = `<div class="muted small">Aucune traduction enregistrée.</div>`;
    return;
  }
  el.innerHTML = state.transHistory
    .slice(0, 12)
    .map(
      (t) => `
      <div class="list-item">
        <div class="small muted">${esc(t.src)} → ${esc(t.dst)}</div>
        <strong>${esc(t.input)}</strong>
        <div>${esc(t.output)}</div>
      </div>`
    )
    .join("");
}

function renderLearning() {
  const chips = $("learn-lang-chips");
  if (chips) {
    const langs = ["Mooré", "Dioula", "Haoussa"];
    chips.innerHTML = langs
      .map((l) => `<button type="button" class="chip ${l === state.learnLang ? "active" : ""}" data-l="${l}">${l}</button>`)
      .join("");
    chips.querySelectorAll(".chip").forEach((b) => {
      b.onclick = () => {
        state.learnLang = b.dataset.l;
        renderLearning();
      };
    });
  }
  const lessonsEl = $("lessons-list");
  if (lessonsEl) {
    lessonsEl.innerHTML = LESSONS.map(
      (ls) => `
      <button type="button" class="lesson-card" data-lesson="${esc(ls.title)}">
        <span class="lesson-icon">${ls.icon}</span>
        <span class="lesson-body">
          <strong>${esc(ls.title)}</strong>
          <span class="muted small">${esc(ls.desc)} (${esc(state.learnLang)})</span>
        </span>
      </button>`
    ).join("");
    lessonsEl.querySelectorAll(".lesson-card").forEach((btn) => {
      btn.onclick = () => runLesson(btn.dataset.lesson);
    });
  }
  const peopleEl = $("people-list");
  if (peopleEl) {
    peopleEl.innerHTML = BURKINA_PEOPLE.map(
      (p) => `
      <div class="list-item">
        <strong>${esc(p.name)}</strong>
        <div class="pill-inline">${esc(p.role)}</div>
        <div class="muted small">${esc(p.note)}</div>
      </div>`
    ).join("");
  }
}

function renderChat() {
  const box = $("chat-messages");
  if (!box) return;
  if (!state.chatHistory.length) {
    box.innerHTML = `<div class="bubble bot">Bonjour ! Je suis Sam AI. Posez-moi une question en français, mooré, dioula ou haoussa.</div>`;
    return;
  }
  box.innerHTML = state.chatHistory
    .map((m) => `<div class="bubble ${m.role === "user" ? "user" : "bot"}">${esc(m.text)}</div>`)
    .join("");
  box.scrollTop = box.scrollHeight;
}

function renderHistory() {
  const el = $("history-list");
  if (!el) return;
  const rows = [];
  state.chatHistory.slice(-15).reverse().forEach((m) => {
    if (m.role === "user") rows.push(`<div class="list-item"><span class="pill">Chat</span><div>${esc(m.text)}</div></div>`);
  });
  state.transHistory.slice(0, 15).forEach((t) => {
    rows.push(`<div class="list-item"><span class="pill">${esc(t.src)} → ${esc(t.dst)}</span><strong>${esc(t.input)}</strong><div class="muted small">${esc(t.output)}</div></div>`);
  });
  el.innerHTML = rows.length ? rows.join("") : `<div class="empty-state">Aucun historique pour le moment.</div>`;
}

function renderFavorites() {
  const el = $("favorites-list");
  if (!el) return;
  if (!state.favorites.length) {
    el.innerHTML = `<div class="empty-state">Aucun favori enregistré.</div>`;
    return;
  }
  el.innerHTML = state.favorites
    .map(
      (f, idx) => `
      <div class="list-item fav-row">
        <div>
          <span class="pill">${esc(f.src)} → ${esc(f.dst)}</span>
          <div><strong>${esc(f.input)}</strong></div>
          <div>${esc(f.output)}</div>
        </div>
        <button type="button" class="btn-outline" data-rm="${idx}">Retirer</button>
      </div>`
    )
    .join("");
  el.querySelectorAll("[data-rm]").forEach((b) => {
    b.onclick = () => {
      state.favorites.splice(Number(b.dataset.rm), 1);
      writeJson(STORAGE_KEYS.favs, state.favorites);
      renderFavorites();
      toast("Retiré des favoris");
    };
  });
}

function updateStorageSize() {
  let total = 0;
  Object.values(STORAGE_KEYS).forEach((k) => {
    total += (localStorage.getItem(k) || "").length;
  });
  const kb = (total / 1024).toFixed(1);
  if ($("storage-size")) $("storage-size").textContent = `${kb} Ko utilisés localement`;
}

async function loadNotifications() {
  const el = $("notif-list");
  if (!el) return;
  if (!db) {
    el.innerHTML = `<div class="empty-state">Firebase non initialisé.</div>`;
    return;
  }
  el.innerHTML = `<div class="muted small">Chargement des annonces...</div>`;
  try {
    const q = query(
      collection(db, "announcements"),
      where("active", "==", true),
      orderBy("createdAt", "desc"),
      limit(20)
    );
    const snap = await getDocs(q);
    if (snap.empty) {
      el.innerHTML = `<div class="empty-state">Aucune annonce active pour le moment.</div>`;
      return;
    }
    el.innerHTML = snap.docs
      .map((d) => {
        const x = d.data();
        return `<div class="list-item"><span class="pill">${esc(x.category || "info")}</span><strong>${esc(x.title || "")}</strong><div>${esc(x.message || "")}</div></div>`;
      })
      .join("");
  } catch (err) {
    el.innerHTML = `<div class="empty-state">Impossible de lire les notifications : ${esc(err.message || err)}</div>`;
  }
}

function showTab(tab) {
  state.tab = tab;
  state.subview = null;
  document.querySelectorAll(".view").forEach((v) => {
    v.hidden = v.id !== `view-${tab}`;
  });
  document.querySelectorAll(".nav-item").forEach((n) => {
    n.classList.toggle("active", n.dataset.tab === tab);
  });
  if ($("topbar-back")) $("topbar-back").hidden = true;
  if ($("fab-chat")) $("fab-chat").hidden = tab !== "home";
  const t = NAV_LABELS[state.lang] || NAV_LABELS.fr;
  if ($("topbar-title")) $("topbar-title").textContent = tab === "home" ? "SAM AI" : t[tab] || "SAM AI";
  if (tab === "translate") {
    renderSpecialChars();
    renderTransHistory();
    if (state.transSubtab === "dict") renderDictionary();
  }
  if (tab === "learn") renderLearning();
}

function openSubview(name, label) {
  state.subview = name;
  document.querySelectorAll(".view").forEach((v) => {
    v.hidden = v.id !== `subview-${name}`;
  });
  if ($("topbar-back")) $("topbar-back").hidden = false;
  if ($("fab-chat")) $("fab-chat").hidden = true;
  if ($("topbar-title")) $("topbar-title").textContent = label;
  if (name === "history") renderHistory();
  if (name === "favorites") renderFavorites();
  if (name === "notifications") loadNotifications();
  if (name === "storage") updateStorageSize();
}

function getModelOrder() {
  return [
    state.preferredModel,
    ...MODEL_CANDIDATES.filter((m) => m !== state.preferredModel)
  ].filter(Boolean);
}

function buildThinkingConfig(model) {
  if (/gemini-3/i.test(model)) return { thinkingConfig: { thinkingLevel: "MINIMAL" } };
  if (/gemini-2\.5/i.test(model)) return { thinkingConfig: { thinkingBudget: 0 } };
  return {};
}

async function getAuthHeaders() {
  const headers = { "Content-Type": "application/json" };
  if (state.user) {
    try {
      const token = await state.user.getIdToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    } catch {
      /* rafraîchissement ignoré */
    }
  }
  return headers;
}

async function callGeminiStream(prompt, systemInstruction, onChunk) {
  if (!state.user) {
    throw new Error("Connectez-vous dans l'onglet Profil pour utiliser l'IA Sam AI.");
  }
  const headers = await getAuthHeaders();
  let lastErr = "Service indisponible.";

  for (const model of getModelOrder()) {
    for (const withThinking of [true, false]) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 14000);
      try {
        const body = {
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.4,
            maxOutputTokens: 900,
            ...(withThinking ? buildThinkingConfig(model) : {})
          }
        };
        if (systemInstruction) {
          body.systemInstruction = { parts: [{ text: systemInstruction }] };
        }
        const url = `${PROXY_BASE}/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`;
        const res = await fetch(url, {
          method: "POST",
          headers,
          body: JSON.stringify(body),
          signal: ctrl.signal
        });
        clearTimeout(timer);

        if (!res.ok) {
          const errText = await res.text();
          lastErr = `${res.status} (${model}) : ${errText.slice(0, 140)}`;
          if (withThinking && res.status === 400) continue;
          break;
        }

        const reader = res.body?.getReader();
        if (!reader) break;
        const decoder = new TextDecoder();
        let buffer = "";
        let full = "";
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";
          for (const line of lines) {
            if (!line.startsWith("data:")) continue;
            const raw = line.slice(5).trim();
            if (!raw || raw === "[DONE]") continue;
            try {
              const json = JSON.parse(raw);
              const piece = json.candidates?.[0]?.content?.parts
                ?.map((p) => p.text || "")
                .join("") || "";
              if (piece) {
                full += piece;
                onChunk?.(full);
              }
            } catch {
              /* fragment incomplet */
            }
          }
        }
        if (full.trim()) {
          state.preferredModel = model;
          localStorage.setItem(STORAGE_KEYS.model, model);
          return full.trim();
        }
      } catch (e) {
        clearTimeout(timer);
        lastErr = e.name === "AbortError" ? `Délai dépassé (${model})` : e.message || String(e);
      }
      if (!withThinking) break;
    }
  }
  throw new Error(lastErr);
}

async function handleChatSubmit(ev) {
  ev.preventDefault();
  if (state.chatBusy) return;
  const input = $("chat-input");
  const text = (input?.value || "").trim();
  if (!text) return;

  input.value = "";
  state.chatHistory.push({ role: "user", text });
  state.chatHistory.push({ role: "bot", text: "…" });
  renderChat();
  state.chatBusy = true;
  if ($("chat-send")) $("chat-send").disabled = true;

  const botIdx = state.chatHistory.length - 1;
  try {
    const reply = await callGeminiStream(
      text,
      "Tu es Sam AI, assistant intelligent et chaleureux du Burkina Faso. Réponds de façon claire, concise et exacte en français (ou dans la langue demandée : Mooré, Dioula, Haoussa, Anglais).",
      (partial) => {
        state.chatHistory[botIdx].text = partial;
        renderChat();
      }
    );
    state.chatHistory[botIdx].text = reply;
    writeJson(STORAGE_KEYS.chat, state.chatHistory.slice(-40));
  } catch (err) {
    state.chatHistory[botIdx].text = `Erreur : ${err.message}`;
  } finally {
    state.chatBusy = false;
    if ($("chat-send")) $("chat-send").disabled = false;
    renderChat();
  }
}

async function handleTranslateSubmit(ev) {
  ev.preventDefault();
  if (state.transBusy) return;
  const text = ($("trans-input")?.value || "").trim();
  const src = $("src-lang")?.value || "Français";
  const dst = $("dst-lang")?.value || "Mooré";
  if (!text) {
    toast("Saisissez un texte à traduire.");
    return;
  }
  if (src === dst) {
    toast("Choisissez deux langues différentes.");
    return;
  }
  state.transBusy = true;
  if ($("trans-btn")) $("trans-btn").disabled = true;
  if ($("trans-output")) $("trans-output").textContent = "Traduction en cours...";
  try {
    const prompt = `Traduis exactement ce texte de "${src}" vers "${dst}". Donne la traduction principale naturelle, puis une courte prononciation phonétique si la langue cible est Mooré, Dioula ou Haoussa.\n\nTexte : ${text}`;
    const result = await callGeminiStream(
      prompt,
      "Tu es un traducteur expert des langues du Burkina Faso (Mooré, Dioula, Haoussa) et du français/anglais. Sois fidèle et concis.",
      (partial) => {
        if ($("trans-output")) $("trans-output").textContent = partial;
      }
    );
    state.lastTranslation = { src, dst, input: text, output: result };
    state.transHistory.unshift({ ...state.lastTranslation, at: Date.now() });
    state.transHistory = state.transHistory.slice(0, 30);
    writeJson(STORAGE_KEYS.trans, state.transHistory);
    renderTransHistory();
  } catch (err) {
    if ($("trans-output")) $("trans-output").textContent = `Erreur : ${err.message}`;
  } finally {
    state.transBusy = false;
    if ($("trans-btn")) $("trans-btn").disabled = false;
  }
}

async function runLesson(topic) {
  if (state.learnBusy) return;
  const out = $("lesson-output");
  if (!out) return;
  state.learnBusy = true;
  out.textContent = `Préparation de la leçon « ${topic} » en ${state.learnLang}...`;
  try {
    const res = await callGeminiStream(
      `Crée une mini-leçon pratique de ${state.learnLang} sur le thème « ${topic} » avec 5 expressions essentielles (expression, prononciation phonétique, sens français) et un conseil culturel du Burkina Faso.`,
      "Tu es professeur de langues nationales du Burkina Faso. Présente clairement sans markdown lourd.",
      (partial) => {
        out.textContent = partial;
      }
    );
    out.textContent = res;
  } catch (err) {
    out.textContent = `Erreur : ${err.message}`;
  } finally {
    state.learnBusy = false;
  }
}

async function runQuiz() {
  if (state.learnBusy) return;
  const out = $("quiz-box");
  if (!out) return;
  state.learnBusy = true;
  out.textContent = `Génération d'un quiz ${state.learnLang}...`;
  try {
    const res = await callGeminiStream(
      `Propose 3 questions rapides à choix multiples (A, B, C) pour apprendre le ${state.learnLang} (Burkina Faso), avec la correction tout en bas.`,
      "Tu es un professeur ludique et encourageant.",
      (partial) => {
        out.textContent = partial;
      }
    );
    out.textContent = res;
  } catch (err) {
    out.textContent = `Erreur : ${err.message}`;
  } finally {
    state.learnBusy = false;
  }
}

async function runNewsSummary() {
  if (state.newsBusy) return;
  const out = $("news-ai-output");
  if (!out) return;
  state.newsBusy = true;
  out.textContent = "Rédaction du point infos Burkina Faso...";
  try {
    const res = await callGeminiStream(
      "Présente les grands repères médiatiques fiables du Burkina Faso (AIB, RTB) et comment suivre l'actualité vérifiée en direct.",
      "Tu es un assistant d'information rigoureux et neutre.",
      (partial) => {
        out.textContent = partial;
      }
    );
    out.textContent = res;
  } catch (err) {
    out.textContent = `Erreur : ${err.message}`;
  } finally {
    state.newsBusy = false;
  }
}

function updateAuthUI() {
  const loggedIn = !!state.user;
  if ($("auth-logged-out")) $("auth-logged-out").hidden = loggedIn;
  if ($("auth-logged-in")) $("auth-logged-in").hidden = !loggedIn;
  if (loggedIn) {
    if ($("user-name")) $("user-name").textContent = state.user.displayName || "Utilisateur Sam AI";
    if ($("user-email")) $("user-email").textContent = state.user.email || "";
    const isAdmin =
      state.user.emailVerified !== false &&
      (state.user.email || "").toLowerCase() === ADMIN_EMAIL;
    if ($("admin-menu-btn")) $("admin-menu-btn").hidden = !isAdmin;
  } else if ($("admin-menu-btn")) {
    $("admin-menu-btn").hidden = true;
  }
  renderGreeting();
}

function wireEvents() {
  document.querySelectorAll(".nav-item").forEach((btn) => {
    btn.onclick = () => showTab(btn.dataset.tab);
  });
  $("topbar-back")?.addEventListener("click", () => showTab("profile"));
  $("topbar-profile")?.addEventListener("click", () => showTab("profile"));
  $("topbar-about")?.addEventListener("click", () => openSubview("about", "À propos"));

  $("moore-prev")?.addEventListener("click", () => {
    state.mooreIdx -= 1;
    renderMoore();
  });
  $("moore-next")?.addEventListener("click", () => {
    state.mooreIdx += 1;
    renderMoore();
  });
  $("moore-speak")?.addEventListener("click", () => {
    const it = getFilteredMoore()[state.mooreIdx];
    if (it) speakText(`${it.word}. ${it.fr}`, "fr-FR");
  });

  $("dioula-prev")?.addEventListener("click", () => {
    state.dioulaIdx -= 1;
    renderDioula();
  });
  $("dioula-next")?.addEventListener("click", () => {
    state.dioulaIdx += 1;
    renderDioula();
  });
  $("dioula-speak")?.addEventListener("click", () => {
    const it = getFilteredDioula()[state.dioulaIdx];
    if (it) speakText(`${it.word}. ${it.fr}`, "fr-FR");
  });

  $("fab-chat")?.addEventListener("click", () => {
    if ($("chat-modal")) $("chat-modal").hidden = false;
    renderChat();
  });
  $("chat-close")?.addEventListener("click", () => {
    if ($("chat-modal")) $("chat-modal").hidden = true;
  });
  $("chat-form")?.addEventListener("submit", handleChatSubmit);
  $("chat-mic")?.addEventListener("click", () => startDictation($("chat-input"), $("chat-mic")));

  $("subtab-direct")?.addEventListener("click", () => setTransSubtab("direct"));
  $("subtab-dict")?.addEventListener("click", () => setTransSubtab("dict"));
  $("src-lang")?.addEventListener("change", renderSpecialChars);
  $("dst-lang")?.addEventListener("change", renderSpecialChars);
  $("swap-langs")?.addEventListener("click", () => {
    const s = $("src-lang");
    const d = $("dst-lang");
    if (!s || !d) return;
    const tmp = s.value;
    s.value = d.value;
    d.value = tmp;
    renderSpecialChars();
  });
  $("trans-form")?.addEventListener("submit", handleTranslateSubmit);
  $("trans-mic")?.addEventListener("click", () => startDictation($("trans-input"), $("trans-mic")));
  $("trans-clear")?.addEventListener("click", () => {
    if ($("trans-input")) $("trans-input").value = "";
    if ($("trans-output")) $("trans-output").textContent = "La traduction apparaîtra ici.";
    state.lastTranslation = null;
  });
  $("trans-speak")?.addEventListener("click", () => {
    const t = $("trans-output")?.textContent || "";
    if (t) speakText(t, "fr-FR");
  });
  $("trans-copy")?.addEventListener("click", async () => {
    const t = $("trans-output")?.textContent || "";
    if (!t) return;
    try {
      await navigator.clipboard.writeText(t);
      toast("Copié !");
    } catch {
      toast("Impossible de copier.");
    }
  });
  $("trans-fav")?.addEventListener("click", () => {
    if (!state.lastTranslation) {
      toast("Effectuez d'abord une traduction.");
      return;
    }
    state.favorites.unshift(state.lastTranslation);
    writeJson(STORAGE_KEYS.favs, state.favorites.slice(0, 50));
    toast("Ajouté aux favoris ⭐");
  });
  $("dict-search")?.addEventListener("input", renderDictionary);

  $("quiz-btn")?.addEventListener("click", runQuiz);
  $("news-ai-btn")?.addEventListener("click", runNewsSummary);

  document.querySelectorAll("[data-open-sub]").forEach((btn) => {
    btn.onclick = () => openSubview(btn.dataset.openSub, btn.dataset.title || "Détails");
  });

  $("theme-toggle")?.addEventListener("change", (e) => {
    state.theme = e.target.checked ? "dark" : "light";
    localStorage.setItem(STORAGE_KEYS.theme, state.theme);
    applyTheme();
  });

  document.querySelectorAll(".lang-choice").forEach((btn) => {
    btn.onclick = () => {
      state.lang = btn.dataset.lang;
      localStorage.setItem(STORAGE_KEYS.lang, state.lang);
      applyLangLabels();
      toast("Langue de l'interface mise à jour.");
    };
  });

  $("clear-chat-btn")?.addEventListener("click", () => {
    state.chatHistory = [];
    writeJson(STORAGE_KEYS.chat, []);
    renderChat();
    updateStorageSize();
    toast("Historique Chat effacé.");
  });
  $("clear-trans-btn")?.addEventListener("click", () => {
    state.transHistory = [];
    writeJson(STORAGE_KEYS.trans, []);
    renderTransHistory();
    updateStorageSize();
    toast("Historique Traductions effacé.");
  });
  $("clear-all-btn")?.addEventListener("click", () => {
    Object.values(STORAGE_KEYS).forEach((k) => localStorage.removeItem(k));
    state.chatHistory = [];
    state.transHistory = [];
    state.favorites = [];
    renderChat();
    renderTransHistory();
    updateStorageSize();
    toast("Toutes les données locales ont été effacées.");
  });

  $("google-signin-btn")?.addEventListener("click", async () => {
    if (!auth) return;
    const provider = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, provider);
    } catch (e) {
      if (e.code === "auth/popup-blocked" || e.code === "auth/operation-not-supported-in-this-environment") {
        await signInWithRedirect(auth, provider);
      } else if ($("auth-msg")) {
        $("auth-msg").textContent = e.message;
      }
    }
  });
  $("email-login-btn")?.addEventListener("click", async () => {
    if (!auth) return;
    try {
      await signInWithEmailAndPassword(auth, $("auth-email").value.trim(), $("auth-pass").value);
      if ($("auth-msg")) $("auth-msg").textContent = "";
    } catch (e) {
      if ($("auth-msg")) $("auth-msg").textContent = e.message;
    }
  });
  $("email-signup-btn")?.addEventListener("click", async () => {
    if (!auth) return;
    try {
      await createUserWithEmailAndPassword(auth, $("auth-email").value.trim(), $("auth-pass").value);
      if ($("auth-msg")) $("auth-msg").textContent = "Compte créé et connecté.";
    } catch (e) {
      if ($("auth-msg")) $("auth-msg").textContent = e.message;
    }
  });
  $("signout-btn")?.addEventListener("click", async () => {
    if (auth) await signOut(auth);
  });

  $("support-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const type = $("support-type")?.value || "Suggestion";
    const text = ($("support-text")?.value || "").trim();
    if (!text) return;
    const body = encodeURIComponent(`[Sam AI iPhone - ${type}]\n\n${text}\n\nVersion : ${APP_VERSION}`);
    window.location.href = `mailto:${ADMIN_EMAIL}?subject=${encodeURIComponent(`Sam AI : ${type}`)}&body=${body}`;
    toast("Application Mail ouverte.");
  });

  $("admin-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const status = $("admin-status");
    if (!db || !state.user) return;
    const title = ($("admin-title")?.value || "").trim();
    const message = ($("admin-message")?.value || "").trim();
    const category = $("admin-cat")?.value || "info";
    if (title.length < 3 || title.length > 80) {
      if (status) status.textContent = "Titre : entre 3 et 80 caractères.";
      return;
    }
    if (message.length < 5 || message.length > 500) {
      if (status) status.textContent = "Message : entre 5 et 500 caractères.";
      return;
    }
    try {
      await addDoc(collection(db, "announcements"), {
        title,
        message,
        category,
        targetUri: "sam-ai://home",
        authorEmail: state.user.email,
        active: true,
        createdAt: serverTimestamp()
      });
      if ($("admin-title")) $("admin-title").value = "";
      if ($("admin-message")) $("admin-message").value = "";
      if (status) status.textContent = "Annonce publiée avec succès.";
    } catch (err) {
      if (status) status.textContent = `Erreur : ${err.message}`;
    }
  });
}

function init() {
  applyTheme();
  applyLangLabels();
  renderGreeting();
  renderMoore();
  renderDioula();
  renderSpecialChars();
  renderTransHistory();
  renderLearning();
  wireEvents();
  if (firebaseReady && auth) {
    onAuthStateChanged(auth, (u) => {
      state.user = u;
      updateAuthUI();
    });
  } else {
    updateAuthUI();
  }
  showTab("home");
}

init();
