import * as CFG from "./config.js";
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

function findFirebaseConfig(mod) {
  const seen = new Set();
  function search(obj, depth = 0) {
    if (!obj || typeof obj !== "object" || depth > 3 || seen.has(obj)) return null;
    seen.add(obj);
    if (typeof obj.apiKey === "string" && obj.apiKey.trim() && (obj.authDomain || obj.projectId)) {
      return obj;
    }
    for (const val of Object.values(obj)) {
      const hit = search(val, depth + 1);
      if (hit) return hit;
    }
    return null;
  }
  return (
    search(mod) ||
    search(window.CONFIG) ||
    search(window.SAM_CONFIG) ||
    search(window.FIREBASE_CONFIG) ||
    search(window.firebaseConfig) ||
    null
  );
}

function findStringProp(mod, keys, fallback) {
  const seen = new Set();
  function search(obj, depth = 0) {
    if (!obj || typeof obj !== "object" || depth > 3 || seen.has(obj)) return "";
    seen.add(obj);
    for (const k of keys) {
      if (typeof obj[k] === "string" && obj[k].trim()) return obj[k].trim();
    }
    for (const val of Object.values(obj)) {
      const hit = search(val, depth + 1);
      if (hit) return hit;
    }
    return "";
  }
  return search(mod) || search(window.CONFIG) || search(window.SAM_CONFIG) || fallback;
}

const firebaseConfig = findFirebaseConfig(CFG);

const PROXY_BASE = findStringProp(
  CFG,
  ["PROXY_URL", "proxyUrl", "WORKER_URL", "workerUrl"],
  "https://sam-ai-proxy.samsamai469.workers.dev"
).replace(/\/+$/, "");

const ADMIN_EMAIL = findStringProp(
  CFG,
  ["ADMIN_EMAIL", "adminEmail"],
  "samsamai469@gmail.com"
).toLowerCase();

const MODEL_CANDIDATES =
  (Array.isArray(CFG.GEMINI_MODELS) && CFG.GEMINI_MODELS) ||
  (Array.isArray(CFG.CONFIG?.GEMINI_MODELS) && CFG.CONFIG.GEMINI_MODELS) ||
  (Array.isArray(CFG.MODELS) && CFG.MODELS) ||
  (Array.isArray(CFG.CONFIG?.MODELS) && CFG.CONFIG.MODELS) ||
  ["gemini-2.5-flash-lite", "gemini-2.5-flash", "gemini-2.0-flash"];

const APP_VERSION = "2.3.0-web";

const STORAGE_KEYS = {
  theme: "sam_theme",
  lang: "sam_lang",
  chat: "sam_chat_history",
  trans: "sam_trans_history",
  favs: "sam_favorites",
  model: "sam_preferred_model"
};

const NAV_LABELS = {
  fr: { subtitle: "Assistant intelligent & Traducteur Multimodal", home: "Accueil", translate: "Traduire", learn: "Apprendre", news: "Actus", profile: "Profil" },
  moore: { subtitle: "Bãng-m-meng la gom-biisi", home: "Yiri", translate: "Gom-lebgre", learn: "Zãmsg", news: "Kibay", profile: "Ned tɩɩr" },
  dioula: { subtitle: "Kalan ni kuman fanga", home: "So", translate: "Kuma bayɛlɛman", learn: "Kalan", news: "Kibarow", profile: "Môgô" },
  haoussa: { subtitle: "Koyan harshe da fassara", home: "Gida", translate: "Fassara", learn: "Koyo", news: "Labarai", profile: "Bayanai" }
};

const SPECIAL_CHARS = {
  Mooré: ["ẽ", "ĩ", "õ", "ʋ", "ɛ", "ɩ", "ũ"],
  Dioula: ["ɛ", "ɔ", "ɲ", "ŋ"],
  Haoussa: ["ɓ", "ɗ", "ƙ", "ƴ", "Ɓ", "Ɗ", "Ƙ", "Ƴ"]
};

const MOORE_CATEGORIES = ["Toutes", "Famille", "Aliments", "Animaux", "Vêtements", "Métiers", "Maison", "Nature"];
const MOORE_ITEMS = [
  { word: "M'ma", pron: "Oum-ma", cat: "Famille", fr: "Mère / Maman", info: "Mère burkinabè et son enfant au foyer familial.", img: "./images/img_burkinabe_mother_1786879056257.jpg" },
  { word: "M'ba", pron: "Em-ba", cat: "Famille", fr: "Père / Papa", info: "Père de famille burkinabè bienveillant et respecté.", img: "./images/img_burkinabe_father_1786953039606.jpg" },
  { word: "Biiga", pron: "Bii-ga", cat: "Famille", fr: "Enfant", info: "Enfant burkinabè joyeux et plein de vie.", img: "./images/img_burkinabe_child_1786953052232.jpg" },
  { word: "Saamba", pron: "Saam-ba", cat: "Famille", fr: "Famille / Parents", info: "Famille burkinabè unie et chaleureuse.", img: "./images/img_burkinabe_family_1786879044801.jpg" },
  { word: "Koom", pron: "Koum", cat: "Aliments", fr: "Eau (Source de vie)", info: "Eau fraîche et pure, première boisson offerte à chaque invité au Faso.", img: "./images/img_burkinabe_water_1786881881442.jpg" },
  { word: "Rii", pron: "Rii", cat: "Aliments", fr: "Manger / Repas", info: "Personne burkinabè savourant un bon repas chaud.", img: "./images/img_burkinabe_eating_rice_1786881902148.jpg" },
  { word: "Sagbo", pron: "Sag-bo", cat: "Aliments", fr: "Tô (Plat traditionnel de mil/maïs)", info: "Plat traditionnel national burkinabè de pâte de mil ou maïs avec sa sauce gombo.", img: "./images/img_burkinabe_sagbo_1786953068024.jpg" },
  { word: "Gõse", pron: "Gonn-sé", cat: "Nature", fr: "Dormir / Se reposer", info: "Moment de repos paisible et réparateur.", img: "./images/img_burkinabe_sleeping_peace_1786881948233.jpg" },
  { word: "Yiri", pron: "Yi-ri", cat: "Maison", fr: "Maison / Concession", info: "Maison traditionnelle en terre et concession familiale au Burkina Faso.", img: "./images/img_burkinabe_house_1786881867414.jpg" },
  { word: "Kooda", pron: "Kou-da", cat: "Métiers", fr: "Agriculteur / Cultivateur", info: "Cultivateur burkinabè travaillant la terre avec courage et savoir-faire.", img: "./images/img_burkinabe_farmer_1786879067110.jpg" },
  { word: "Saba", pron: "Sa-ba", cat: "Métiers", fr: "Forgeron artisan", info: "Artisan forgeron façonnant le métal avec passion dans son atelier.", img: "./images/img_burkinabe_blacksmith_1786881777979.jpg" },
  { word: "Faso Dan Fani", pron: "Fa-so Dan Fa-ni", cat: "Vêtements", fr: "Pagne tissé traditionnel burkinabè", info: "Pagne en coton tissé à la main, symbole national de l'identité burkinabè.", img: "./images/img_faso_dan_fani_1786953081141.jpg" },
  { word: "Wéefo", pron: "Wé-fo", cat: "Animaux", fr: "Cheval (Étalon du Faso)", info: "L'Étalon noble, symbole de courage et de fierté nationale du Burkina Faso.", img: "./images/img_burkinabe_horse_weefo_1786881763857.jpg" },
  { word: "Bua", pron: "Bou-a", cat: "Animaux", fr: "Chèvre", info: "Chèvre paisible dans la cour d'un village burkinabè.", img: "./images/img_burkinabe_goat_1786881820618.jpg" },
  { word: "Koodo", pron: "Kou-do", cat: "Nature", fr: "Champ de sorgho / Mil", info: "Champ de sorgho et mil doré au cœur des terroirs du Burkina Faso.", img: "./images/img_burkinabe_sorghum_field_1786881963412.jpg" }
];

const DIOULA_CATEGORIES = ["Tous", "Famille", "Nourriture", "Objets & Métiers", "Animaux", "Vêtements"];
const DIOULA_ITEMS = [
  { word: "Den", pron: "Dèn", cat: "Famille", fr: "Enfant", img: "./images/img_burkinabe_child_1786953052232.jpg" },
  { word: "Ba", pron: "Ba", cat: "Famille", fr: "Mère / Maman", img: "./images/img_burkinabe_mother_1786879056257.jpg" },
  { word: "Fa", pron: "Fa", cat: "Famille", fr: "Père / Papa", img: "./images/img_burkinabe_father_1786953039606.jpg" },
  { word: "So", pron: "So", cat: "Famille", fr: "Maison / Concession", img: "./images/img_burkinabe_house_1786881867414.jpg" },
  { word: "Dumuni", pron: "Dou-mou-ni", cat: "Nourriture", fr: "Nourriture / Repas", img: "./images/img_burkinabe_eating_rice_1786881902148.jpg" },
  { word: "Ji", pron: "Dji", cat: "Nourriture", fr: "Eau", img: "./images/img_burkinabe_water_1786881881442.jpg" },
  { word: "Tô", pron: "Tô", cat: "Nourriture", fr: "Tô (Plat traditionnel)", img: "./images/img_burkinabe_sagbo_1786953068024.jpg" },
  { word: "Sènɛkɛla", pron: "Sè-nè-kè-la", cat: "Objets & Métiers", fr: "Cultivateur / Agriculteur", img: "./images/img_burkinabe_farmer_1786879067110.jpg" },
  { word: "Numun", pron: "Nou-moun", cat: "Objets & Métiers", fr: "Forgeron", img: "./images/img_burkinabe_blacksmith_1786881777979.jpg" },
  { word: "Sô", pron: "Sô", cat: "Animaux", fr: "Cheval (Étalon)", img: "./images/img_burkinabe_horse_weefo_1786881763857.jpg" },
  { word: "Ba (Sagaba)", pron: "Ba", cat: "Animaux", fr: "Chèvre", img: "./images/img_burkinabe_goat_1786881820618.jpg" },
  { word: "Faso Dan Fani", pron: "Fa-so Dan Fa-ni", cat: "Vêtements", fr: "Pagne tissé burkinabè", img: "./images/img_faso_dan_fani_1786953081141.jpg" }
];

const DICTIONARY_ITEMS = [
  ...MOORE_ITEMS.map((i) => ({ lang: "Mooré", word: i.word, pron: i.pron, fr: i.fr, cat: i.cat, extra: i.info, img: i.img })),
  ...DIOULA_ITEMS.map((i) => ({ lang: "Dioula", word: i.word, pron: i.pron, fr: i.fr, cat: i.cat, extra: "Vocabulaire Dioula du Burkina Faso", img: i.img })),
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
  { name: "Thomas Sankara", role: "Révolutionnaire & Homme d'État", note: "Symbole d'intégrité, de souveraineté et de promotion du Faso Dan Fani.", img: "./images/img_thomas_sankara.png" },
  { name: "Pr. Joseph Ki-Zerbo", role: "Historien & Intellectuel", note: "Penseur africain majeur de l'histoire générale de l'Afrique.", img: "./images/img_joseph_ki_zerbo.jpg" },
  { name: "Idrissa Ouédraogo", role: "Cinéaste", note: "Lauréat du Grand Prix du Jury à Cannes (Tilaï), pilier du cinéma burkinabè.", img: "./images/img_idrissa_ouedraogo.jpg" },
  { name: "Hugues Fabrice Zango", role: "Champion d'athlétisme", note: "Premier médaillé olympique et champion du monde du triple saut pour le Burkina.", img: "./images/img_hugues_fabrice_zongo.jpg" }
];

const readJson = (key, fallback) => { try { const r = localStorage.getItem(key); return r ? JSON.parse(r) : fallback; } catch { return fallback; } };
const writeJson = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} };

const state = {
  tab: "home", subview: null,
  theme: localStorage.getItem(STORAGE_KEYS.theme) || "light",
  lang: localStorage.getItem(STORAGE_KEYS.lang) || "fr",
  mooreCat: "Toutes", mooreIdx: 0, dioulaCat: "Tous", dioulaIdx: 0,
  transSubtab: "direct", learnLang: "Mooré",
  chatHistory: readJson(STORAGE_KEYS.chat, []),
  transHistory: readJson(STORAGE_KEYS.trans, []),
  favorites: readJson(STORAGE_KEYS.favs, []),
  preferredModel: localStorage.getItem(STORAGE_KEYS.model) || MODEL_CANDIDATES[0],
  user: null, chatBusy: false, transBusy: false, learnBusy: false, newsBusy: false, lastTranslation: null
};

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function showAuthError(msg) {
  const el = $("auth-msg");
  if (!el) return;
  el.textContent = msg || "";
  el.classList.toggle("auth-error", Boolean(msg));
}

function formatAuthError(e) {
  const code = e?.code || "";
  if (code === "auth/unauthorized-domain") return `Domaine non autorisé dans Firebase. Ajoutez « ${location.hostname} » dans Authentication → Paramètres → Domaines autorisés.`;
  if (code === "auth/invalid-credential" || code === "auth/wrong-password" || code === "auth/user-not-found") return "E-mail ou mot de passe incorrect.";
  if (code === "auth/email-already-in-use") return "Cet e-mail est déjà utilisé. Essayez « Se connecter ».";
  if (code === "auth/weak-password") return "Le mot de passe doit contenir au moins 6 caractères.";
  if (code === "auth/invalid-email") return "Adresse e-mail invalide.";
  if (code === "auth/operation-not-allowed") return "Cette méthode de connexion n'est pas activée dans Firebase Console.";
  if (code === "auth/popup-closed-by-user") return "Fenêtre Google fermée avant la fin.";
  return e?.message || String(e);
}

function applyShowcaseImg(imgEl, src, alt) {
  if (!imgEl) return;
  if (!src) { imgEl.hidden = true; imgEl.removeAttribute("src"); return; }
  imgEl.alt = alt || ""; imgEl.hidden = false;
  imgEl.onerror = () => { imgEl.hidden = true; };
  imgEl.src = src;
}

let auth = null;
let db = null;
let firebaseReady = false;
let firebaseInitError = "";
if (firebaseConfig && firebaseConfig.apiKey) {
  try {
    const app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);
    firebaseReady = true;
  } catch (e) {
    firebaseInitError = `Erreur init Firebase : ${e?.message || e}`;
  }
} else {
  const foundKeys = Object.keys(CFG || {}).join(", ") || "aucune";
  firebaseInitError = `Clé Firebase introuvable dans config.js (clés trouvées : ${foundKeys}).`;
}

function toast(msg) {
  let el = document.getElementById("sam-toast");
  if (!el) { el = document.createElement("div"); el.id = "sam-toast"; el.className = "toast"; document.body.appendChild(el); }
  el.textContent = msg; el.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove("show"), 2600);
}

function speakText(text, lang = "fr-FR") {
  if (!("speechSynthesis" in window) || !text) { toast("Lecture vocale non disponible sur ce navigateur."); return; }
  try { window.speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = lang; u.rate = 0.96; window.speechSynthesis.speak(u); }
  catch { toast("Impossible de lire ce texte."); }
}

function startDictation(targetInput, btnEl) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { toast("Dictée vocale non prise en charge ici. Utilisez le micro du clavier iPhone."); return; }
  const rec = new SR(); rec.lang = "fr-FR"; rec.interimResults = false; rec.maxAlternatives = 1;
  btnEl?.classList.add("listening"); toast("Parlez maintenant...");
  rec.onresult = (ev) => {
    const txt = ev.results?.[0]?.[0]?.transcript || "";
    if (txt && targetInput) { targetInput.value = targetInput.value ? `${targetInput.value} ${txt}` : txt; targetInput.dispatchEvent(new Event("input", { bubbles: true })); }
  };
  rec.onerror = () => toast("Micro indisponible ou permission refusée.");
  rec.onend = () => btnEl?.classList.remove("listening");
  try { rec.start(); } catch { btnEl?.classList.remove("listening"); }
}

function applyTheme() {
  document.documentElement.dataset.theme = state.theme;
  const toggle = $("theme-toggle"); if (toggle) toggle.checked = state.theme === "dark";
}

function applyLangLabels() {
  const t = NAV_LABELS[state.lang] || NAV_LABELS.fr;
  const sub = document.querySelector(".brand-sub"); if (sub) sub.textContent = t.subtitle;
  document.querySelectorAll(".nav-item").forEach((btn) => { const s = btn.querySelector("span:last-child"); if (s && t[btn.dataset.tab]) s.textContent = t[btn.dataset.tab]; });
  document.querySelectorAll(".lang-choice").forEach((b) => b.classList.toggle("active", b.dataset.lang === state.lang));
}

function renderGreeting() {
  const h = new Date().getHours();
  let title = "Bonsoir,", sub = "Douce soirée et paix";
  if (h >= 5 && h < 12) { title = "Bonjour,"; sub = "Matin radieux au Faso"; }
  else if (h >= 12 && h < 18) { title = "Bon après-midi,"; sub = "Bel après-midi d'apprentissage"; }
  if ($("greet-title")) $("greet-title").textContent = title;
  if ($("greet-sub")) $("greet-sub").textContent = sub;
  if ($("greet-badge")) $("greet-badge").textContent = state.user?.displayName ? `Bienvenue, ${state.user.displayName.split(" ")[0]}` : "Burkina Faso • Sam AI";
}

const getFilteredMoore = () => state.mooreCat === "Toutes" ? MOORE_ITEMS : MOORE_ITEMS.filter((i) => i.cat === state.mooreCat);
function renderMoore() {
  const chips = $("moore-chips");
  if (chips) {
    chips.innerHTML = MOORE_CATEGORIES.map((c) => `<button type="button" class="chip ${c === state.mooreCat ? "active" : ""}" data-cat="${esc(c)}">${esc(c)}</button>`).join("");
    chips.querySelectorAll(".chip").forEach((b) => { b.onclick = () => { state.mooreCat = b.dataset.cat; state.mooreIdx = 0; renderMoore(); }; });
  }
  const list = getFilteredMoore(); if (!list.length) return;
  state.mooreIdx = ((state.mooreIdx % list.length) + list.length) % list.length;
  const item = list[state.mooreIdx];
  applyShowcaseImg($("moore-img"), item.img, `${item.word} — ${item.fr}`);
  if ($("moore-cat")) $("moore-cat").textContent = item.cat;
  if ($("moore-counter")) $("moore-counter").textContent = `${state.mooreIdx + 1} / ${list.length}`;
  if ($("moore-word")) $("moore-word").textContent = item.word;
  if ($("moore-pron")) $("moore-pron").textContent = `Prononciation : ${item.pron}`;
  if ($("moore-fr")) $("moore-fr").textContent = item.fr;
  if ($("moore-info")) $("moore-info").textContent = item.info;
}

const getFilteredDioula = () => state.dioulaCat === "Tous" ? DIOULA_ITEMS : DIOULA_ITEMS.filter((i) => i.cat === state.dioulaCat);
function renderDioula() {
  const chips = $("dioula-chips");
  if (chips) {
    chips.innerHTML = DIOULA_CATEGORIES.map((c) => `<button type="button" class="chip ${c === state.dioulaCat ? "active" : ""}" data-cat="${esc(c)}">${esc(c)}</button>`).join("");
    chips.querySelectorAll(".chip").forEach((b) => { b.onclick = () => { state.dioulaCat = b.dataset.cat; state.dioulaIdx = 0; renderDioula(); }; });
  }
  const list = getFilteredDioula(); if (!list.length) return;
  state.dioulaIdx = ((state.dioulaIdx % list.length) + list.length) % list.length;
  const item = list[state.dioulaIdx];
  applyShowcaseImg($("dioula-img"), item.img, `${item.word} — ${item.fr}`);
  if ($("dioula-cat")) $("dioula-cat").textContent = item.cat;
  if ($("dioula-counter")) $("dioula-counter").textContent = `${state.dioulaIdx + 1} / ${list.length}`;
  if ($("dioula-word")) $("dioula-word").textContent = item.word;
  if ($("dioula-pron")) $("dioula-pron").textContent = `Prononciation : ${item.pron}`;
  if ($("dioula-fr")) $("dioula-fr").textContent = item.fr;
}

function renderSpecialChars() {
  const src = $("src-lang")?.value || "Français", dst = $("dst-lang")?.value || "Mooré";
  const activeLang = SPECIAL_CHARS[src] ? src : SPECIAL_CHARS[dst] ? dst : null;
  const wrap = $("special-chars-wrap"), row = $("special-chars-row"), label = $("special-chars-label");
  if (!wrap || !row) return;
  if (!activeLang) { wrap.hidden = true; return; }
  wrap.hidden = false;
  if (label) label.textContent = `Caractères spéciaux ${activeLang} :`;
  row.innerHTML = SPECIAL_CHARS[activeLang].map((ch) => `<button type="button" class="char-key" data-ch="${esc(ch)}">${esc(ch)}</button>`).join("");
  row.querySelectorAll(".char-key").forEach((btn) => {
    btn.onclick = () => {
      const inp = $("trans-input"); if (!inp) return;
      const start = inp.selectionStart ?? inp.value.length, end = inp.selectionEnd ?? inp.value.length, ch = btn.dataset.ch;
      inp.value = inp.value.slice(0, start) + ch + inp.value.slice(end);
      inp.focus(); inp.setSelectionRange(start + ch.length, start + ch.length);
    };
  });
}

function renderDictionary() {
  const q = ($("dict-search")?.value || "").trim().toLowerCase(), listEl = $("dict-list");
  if (!listEl) return;
  const items = DICTIONARY_ITEMS.filter((it) => !q || it.word.toLowerCase().includes(q) || it.fr.toLowerCase().includes(q) || it.lang.toLowerCase().includes(q) || it.cat.toLowerCase().includes(q));
  if (!items.length) { listEl.innerHTML = `<div class="empty-state">Aucun mot trouvé pour « ${esc(q)} ».</div>`; return; }
  listEl.innerHTML = items.map((it) => `
    <article class="dict-card">
      <div class="dict-top"><span class="pill">${esc(it.lang)}</span><span class="muted small">${esc(it.cat)}</span></div>
      <div class="dict-body-row">
        ${it.img ? `<img class="dict-thumb" src="${esc(it.img)}" alt="${esc(it.word)}" onerror="this.hidden=true" />` : ""}
        <div class="grow"><div class="dict-word">${esc(it.word)}</div><div class="dict-pron">Prononciation : ${esc(it.pron)}</div><div class="dict-fr">${esc(it.fr)}</div><div class="muted small">${esc(it.extra || "")}</div></div>
      </div>
      <div class="card-actions compact"><button type="button" class="btn-outline" data-speak="${esc(it.word)}">Écouter</button><button type="button" class="btn-outline" data-use="${esc(it.word)}" data-lang="${esc(it.lang)}">Traduire</button></div>
    </article>`).join("");
  listEl.querySelectorAll("[data-speak]").forEach((b) => { b.onclick = () => speakText(b.dataset.speak, "fr-FR"); });
  listEl.querySelectorAll("[data-use]").forEach((b) => { b.onclick = () => { if ($("src-lang")) $("src-lang").value = b.dataset.lang; if ($("dst-lang")) $("dst-lang").value = "Français"; if ($("trans-input")) $("trans-input").value = b.dataset.use; renderSpecialChars(); setTransSubtab("direct"); }; });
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
  const el = $("trans-history"); if (!el) return;
  if (!state.transHistory.length) { el.innerHTML = `<div class="muted small">Aucune traduction enregistrée.</div>`; return; }
  el.innerHTML = state.transHistory.slice(0, 12).map((t) => `<div class="list-item"><div class="small muted">${esc(t.src)} → ${esc(t.dst)}</div><strong>${esc(t.input)}</strong><div>${esc(t.output)}</div></div>`).join("");
}

function renderLearning() {
  const chips = $("learn-lang-chips");
  if (chips) {
    chips.innerHTML = ["Mooré", "Dioula", "Haoussa"].map((l) => `<button type="button" class="chip ${l === state.learnLang ? "active" : ""}" data-l="${l}">${l}</button>`).join("");
    chips.querySelectorAll(".chip").forEach((b) => { b.onclick = () => { state.learnLang = b.dataset.l; renderLearning(); }; });
  }
  const lessonsEl = $("lessons-list");
  if (lessonsEl) {
    lessonsEl.innerHTML = LESSONS.map((ls) => `<button type="button" class="lesson-card" data-lesson="${esc(ls.title)}"><span class="lesson-icon">${ls.icon}</span><span class="lesson-body"><strong>${esc(ls.title)}</strong><span class="muted small">${esc(ls.desc)} (${esc(state.learnLang)})</span></span></button>`).join("");
    lessonsEl.querySelectorAll(".lesson-card").forEach((btn) => { btn.onclick = () => runLesson(btn.dataset.lesson); });
  }
  const peopleEl = $("people-list");
  if (peopleEl) {
    peopleEl.innerHTML = BURKINA_PEOPLE.map((p) => `<div class="list-item person-row"><img class="person-photo" src="${esc(p.img)}" alt="${esc(p.name)}" onerror="this.hidden=true" /><div class="grow"><strong>${esc(p.name)}</strong><div class="pill-inline">${esc(p.role)}</div><div class="muted small">${esc(p.note)}</div></div></div>`).join("");
  }
}

function renderChat() {
  const box = $("chat-messages"); if (!box) return;
  if (!state.chatHistory.length) { box.innerHTML = `<div class="bubble bot">Bonjour ! Je suis Sam AI. Posez-moi une question en français, mooré, dioula ou haoussa.</div>`; return; }
  box.innerHTML = state.chatHistory.map((m) => `<div class="bubble ${m.role === "user" ? "user" : "bot"}">${esc(m.text)}</div>`).join("");
  box.scrollTop = box.scrollHeight;
}

function renderHistory() {
  const el = $("history-list"); if (!el) return;
  const rows = [];
  state.chatHistory.slice(-15).reverse().forEach((m) => { if (m.role === "user") rows.push(`<div class="list-item"><span class="pill">Chat</span><div>${esc(m.text)}</div></div>`); });
  state.transHistory.slice(0, 15).forEach((t) => { rows.push(`<div class="list-item"><span class="pill">${esc(t.src)} → ${esc(t.dst)}</span><strong>${esc(t.input)}</strong><div class="muted small">${esc(t.output)}</div></div>`); });
  el.innerHTML = rows.length ? rows.join("") : `<div class="empty-state">Aucun historique pour le moment.</div>`;
}

function renderFavorites() {
  const el = $("favorites-list"); if (!el) return;
  if (!state.favorites.length) { el.innerHTML = `<div class="empty-state">Aucun favori enregistré.</div>`; return; }
  el.innerHTML = state.favorites.map((f, idx) => `<div class="list-item fav-row"><div><span class="pill">${esc(f.src)} → ${esc(f.dst)}</span><div><strong>${esc(f.input)}</strong></div><div>${esc(f.output)}</div></div><button type="button" class="btn-outline" data-rm="${idx}">Retirer</button></div>`).join("");
  el.querySelectorAll("[data-rm]").forEach((b) => { b.onclick = () => { state.favorites.splice(Number(b.dataset.rm), 1); writeJson(STORAGE_KEYS.favs, state.favorites); renderFavorites(); toast("Retiré des favoris"); }; });
}

function updateStorageSize() {
  let total = 0; Object.values(STORAGE_KEYS).forEach((k) => { total += (localStorage.getItem(k) || "").length; });
  if ($("storage-size")) $("storage-size").textContent = `${(total / 1024).toFixed(1)} Ko utilisés localement`;
}

async function loadNotifications() {
  const el = $("notif-list"); if (!el) return;
  if (!db) { el.innerHTML = `<div class="empty-state">Firebase non initialisé.</div>`; return; }
  el.innerHTML = `<div class="muted small">Chargement des annonces...</div>`;
  try {
    const snap = await getDocs(query(collection(db, "announcements"), where("active", "==", true), orderBy("createdAt", "desc"), limit(20)));
    el.innerHTML = snap.empty ? `<div class="empty-state">Aucune annonce active pour le moment.</div>` : snap.docs.map((d) => { const x = d.data(); return `<div class="list-item"><span class="pill">${esc(x.category || "info")}</span><strong>${esc(x.title || "")}</strong><div>${esc(x.message || "")}</div></div>`; }).join("");
  } catch (err) { el.innerHTML = `<div class="empty-state">Impossible de lire les notifications : ${esc(err.message || err)}</div>`; }
}

function showTab(tab) {
  state.tab = tab; state.subview = null;
  document.querySelectorAll(".view").forEach((v) => { v.hidden = v.id !== `view-${tab}`; });
  document.querySelectorAll(".nav-item").forEach((n) => n.classList.toggle("active", n.dataset.tab === tab));
  if ($("topbar-back")) $("topbar-back").hidden = true;
  if ($("fab-chat")) $("fab-chat").hidden = tab !== "home";
  const t = NAV_LABELS[state.lang] || NAV_LABELS.fr;
  if ($("topbar-title")) $("topbar-title").textContent = tab === "home" ? "SAM AI" : t[tab] || "SAM AI";
  if (tab === "translate") { renderSpecialChars(); renderTransHistory(); if (state.transSubtab === "dict") renderDictionary(); }
  if (tab === "learn") renderLearning();
}

function openSubview(name, label) {
  state.subview = name;
  document.querySelectorAll(".view").forEach((v) => { v.hidden = v.id !== `subview-${name}`; });
  if ($("topbar-back")) $("topbar-back").hidden = false;
  if ($("fab-chat")) $("fab-chat").hidden = true;
  if ($("topbar-title")) $("topbar-title").textContent = label;
  if (name === "history") renderHistory();
  if (name === "favorites") renderFavorites();
  if (name === "notifications") loadNotifications();
  if (name === "storage") updateStorageSize();
}

const getModelOrder = () => [state.preferredModel, ...MODEL_CANDIDATES.filter((m) => m !== state.preferredModel)].filter(Boolean);
const buildThinkingConfig = (model) => /gemini-3/i.test(model) ? { thinkingConfig: { thinkingLevel: "MINIMAL" } } : /gemini-2\.5/i.test(model) ? { thinkingConfig: { thinkingBudget: 0 } } : {};

async function getAuthHeaders() {
  const headers = { "Content-Type": "application/json" };
  if (state.user) { try { const token = await state.user.getIdToken(); if (token) headers.Authorization = `Bearer ${token}`; } catch {} }
  return headers;
}

async function callGeminiStream(prompt, systemInstruction, onChunk) {
  if (!state.user) throw new Error("Connectez-vous dans l'onglet Profil pour utiliser l'IA Sam AI.");
  const headers = await getAuthHeaders();
  let lastErr = "Service indisponible.";
  for (const model of getModelOrder()) {
    for (const withThinking of [true, false]) {
      const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 14000);
      try {
        const body = { contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { temperature: 0.4, maxOutputTokens: 900, ...(withThinking ? buildThinkingConfig(model) : {}) } };
        if (systemInstruction) body.systemInstruction = { parts: [{ text: systemInstruction }] };
        const res = await fetch(`${PROXY_BASE}/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, { method: "POST", headers, body: JSON.stringify(body), signal: ctrl.signal });
        clearTimeout(timer);
        if (!res.ok) { const errText = await res.text(); lastErr = `${res.status} (${model}) : ${errText.slice(0, 140)}`; if (withThinking && res.status === 400) continue; break; }
        const reader = res.body?.getReader(); if (!reader) break;
        const decoder = new TextDecoder(); let buffer = "", full = "";
        while (true) {
          const { done, value } = await reader.read(); if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n"); buffer = lines.pop() || "";
          for (const line of lines) {
            if (!line.startsWith("data:")) continue;
            const raw = line.slice(5).trim(); if (!raw || raw === "[DONE]") continue;
            try { const json = JSON.parse(raw); const piece = json.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || ""; if (piece) { full += piece; onChunk?.(full); } } catch {}
          }
        }
        if (full.trim()) { state.preferredModel = model; localStorage.setItem(STORAGE_KEYS.model, model); return full.trim(); }
      } catch (e) { clearTimeout(timer); lastErr = e.name === "AbortError" ? `Délai dépassé (${model})` : e.message || String(e); }
      if (!withThinking) break;
    }
  }
  throw new Error(lastErr);
}

async function handleChatSubmit(ev) {
  ev.preventDefault(); if (state.chatBusy) return;
  const input = $("chat-input"), text = (input?.value || "").trim(); if (!text) return;
  input.value = ""; state.chatHistory.push({ role: "user", text }, { role: "bot", text: "…" }); renderChat();
  state.chatBusy = true; if ($("chat-send")) $("chat-send").disabled = true;
  const botIdx = state.chatHistory.length - 1;
  try {
    const reply = await callGeminiStream(text, "Tu es Sam AI, assistant intelligent et chaleureux du Burkina Faso. Réponds clairement en français (ou dans la langue demandée).", (p) => { state.chatHistory[botIdx].text = p; renderChat(); });
    state.chatHistory[botIdx].text = reply; writeJson(STORAGE_KEYS.chat, state.chatHistory.slice(-40));
  } catch (err) { state.chatHistory[botIdx].text = `Erreur : ${err.message}`; }
  finally { state.chatBusy = false; if ($("chat-send")) $("chat-send").disabled = false; renderChat(); }
}

async function handleTranslateSubmit(ev) {
  ev.preventDefault(); if (state.transBusy) return;
  const text = ($("trans-input")?.value || "").trim(), src = $("src-lang")?.value || "Français", dst = $("dst-lang")?.value || "Mooré";
  if (!text) { toast("Saisissez un texte à traduire."); return; }
  if (src === dst) { toast("Choisissez deux langues différentes."); return; }
  state.transBusy = true; if ($("trans-btn")) $("trans-btn").disabled = true;
  if ($("trans-output")) $("trans-output").textContent = "Traduction en cours...";
  try {
    const result = await callGeminiStream(`Traduis exactement ce texte de "${src}" vers "${dst}". Donne la traduction principale naturelle, puis une courte prononciation phonétique si la langue cible est Mooré, Dioula ou Haoussa.\n\nTexte : ${text}`, "Tu es un traducteur expert des langues du Burkina Faso (Mooré, Dioula, Haoussa) et du français/anglais.", (p) => { if ($("trans-output")) $("trans-output").textContent = p; });
    state.lastTranslation = { src, dst, input: text, output: result };
    state.transHistory.unshift({ ...state.lastTranslation, at: Date.now() });
    state.transHistory = state.transHistory.slice(0, 30); writeJson(STORAGE_KEYS.trans, state.transHistory); renderTransHistory();
  } catch (err) { if ($("trans-output")) $("trans-output").textContent = `Erreur : ${err.message}`; }
  finally { state.transBusy = false; if ($("trans-btn")) $("trans-btn").disabled = false; }
}

async function runLesson(topic) {
  if (state.learnBusy) return; const out = $("lesson-output"); if (!out) return;
  state.learnBusy = true; out.textContent = `Préparation de la leçon « ${topic} » en ${state.learnLang}...`;
  try { out.textContent = await callGeminiStream(`Crée une mini-leçon pratique de ${state.learnLang} sur le thème « ${topic} » avec 5 expressions essentielles (expression, prononciation phonétique, sens français) et un conseil culturel du Burkina Faso.`, "Tu es professeur de langues nationales du Burkina Faso.", (p) => { out.textContent = p; }); }
  catch (err) { out.textContent = `Erreur : ${err.message}`; }
  finally { state.learnBusy = false; }
}

async function runQuiz() {
  if (state.learnBusy) return; const out = $("quiz-box"); if (!out) return;
  state.learnBusy = true; out.textContent = `Génération d'un quiz ${state.learnLang}...`;
  try { out.textContent = await callGeminiStream(`Propose 3 questions rapides à choix multiples (A, B, C) pour apprendre le ${state.learnLang} (Burkina Faso), avec la correction tout en bas.`, "Tu es un professeur ludique et encourageant.", (p) => { out.textContent = p; }); }
  catch (err) { out.textContent = `Erreur : ${err.message}`; }
  finally { state.learnBusy = false; }
}

async function runNewsSummary() {
  if (state.newsBusy) return; const out = $("news-ai-output"); if (!out) return;
  state.newsBusy = true; out.textContent = "Rédaction du point infos Burkina Faso...";
  try { out.textContent = await callGeminiStream("Présente les grands repères médiatiques fiables du Burkina Faso (AIB, RTB) et comment suivre l'actualité vérifiée en direct.", "Tu es un assistant d'information rigoureux et neutre.", (p) => { out.textContent = p; }); }
  catch (err) { out.textContent = `Erreur : ${err.message}`; }
  finally { state.newsBusy = false; }
}

function updateAuthUI() {
  const loggedIn = !!state.user;
  if ($("auth-logged-out")) $("auth-logged-out").hidden = loggedIn;
  if ($("auth-logged-in")) $("auth-logged-in").hidden = !loggedIn;
  if (loggedIn) {
    if ($("user-name")) $("user-name").textContent = state.user.displayName || "Utilisateur Sam AI";
    if ($("user-email")) $("user-email").textContent = state.user.email || "";
    const isAdmin = state.user.emailVerified !== false && (state.user.email || "").toLowerCase() === ADMIN_EMAIL;
    if ($("admin-menu-btn")) $("admin-menu-btn").hidden = !isAdmin;
    showAuthError("");
  } else if ($("admin-menu-btn")) { $("admin-menu-btn").hidden = true; }
  renderGreeting();
}

function wireEvents() {
  document.querySelectorAll(".nav-item").forEach((btn) => { btn.onclick = () => showTab(btn.dataset.tab); });
  $("topbar-back")?.addEventListener("click", () => showTab("profile"));
  $("topbar-profile")?.addEventListener("click", () => showTab("profile"));
  $("topbar-about")?.addEventListener("click", () => openSubview("about", "À propos"));
  $("moore-prev")?.addEventListener("click", () => { state.mooreIdx -= 1; renderMoore(); });
  $("moore-next")?.addEventListener("click", () => { state.mooreIdx += 1; renderMoore(); });
  $("moore-speak")?.addEventListener("click", () => { const it = getFilteredMoore()[state.mooreIdx]; if (it) speakText(`${it.word}. ${it.fr}`, "fr-FR"); });
  $("dioula-prev")?.addEventListener("click", () => { state.dioulaIdx -= 1; renderDioula(); });
  $("dioula-next")?.addEventListener("click", () => { state.dioulaIdx += 1; renderDioula(); });
  $("dioula-speak")?.addEventListener("click", () => { const it = getFilteredDioula()[state.dioulaIdx]; if (it) speakText(`${it.word}. ${it.fr}`, "fr-FR"); });
  $("fab-chat")?.addEventListener("click", () => { if ($("chat-modal")) $("chat-modal").hidden = false; renderChat(); });
  $("chat-close")?.addEventListener("click", () => { if ($("chat-modal")) $("chat-modal").hidden = true; });
  $("chat-form")?.addEventListener("submit", handleChatSubmit);
  $("chat-mic")?.addEventListener("click", () => startDictation($("chat-input"), $("chat-mic")));
  $("subtab-direct")?.addEventListener("click", () => setTransSubtab("direct"));
  $("subtab-dict")?.addEventListener("click", () => setTransSubtab("dict"));
  $("src-lang")?.addEventListener("change", renderSpecialChars);
  $("dst-lang")?.addEventListener("change", renderSpecialChars);
  $("swap-langs")?.addEventListener("click", () => { const s = $("src-lang"), d = $("dst-lang"); if (!s || !d) return; const tmp = s.value; s.value = d.value; d.value = tmp; renderSpecialChars(); });
  $("trans-form")?.addEventListener("submit", handleTranslateSubmit);
  $("trans-mic")?.addEventListener("click", () => startDictation($("trans-input"), $("trans-mic")));
  $("trans-clear")?.addEventListener("click", () => { if ($("trans-input")) $("trans-input").value = ""; if ($("trans-output")) $("trans-output").textContent = "La traduction apparaîtra ici."; state.lastTranslation = null; });
  $("trans-speak")?.addEventListener("click", () => { const t = $("trans-output")?.textContent || ""; if (t) speakText(t, "fr-FR"); });
  $("trans-copy")?.addEventListener("click", async () => { const t = $("trans-output")?.textContent || ""; if (!t) return; try { await navigator.clipboard.writeText(t); toast("Copié !"); } catch { toast("Impossible de copier."); } });
  $("trans-fav")?.addEventListener("click", () => { if (!state.lastTranslation) { toast("Effectuez d'abord une traduction."); return; } state.favorites.unshift(state.lastTranslation); writeJson(STORAGE_KEYS.favs, state.favorites.slice(0, 50)); toast("Ajouté aux favoris ⭐"); });
  $("dict-search")?.addEventListener("input", renderDictionary);
  $("quiz-btn")?.addEventListener("click", runQuiz);
  $("news-ai-btn")?.addEventListener("click", runNewsSummary);
  document.querySelectorAll("[data-open-sub]").forEach((btn) => { btn.onclick = () => openSubview(btn.dataset.openSub, btn.dataset.title || "Détails"); });
  $("theme-toggle")?.addEventListener("change", (e) => { state.theme = e.target.checked ? "dark" : "light"; localStorage.setItem(STORAGE_KEYS.theme, state.theme); applyTheme(); });
  document.querySelectorAll(".lang-choice").forEach((btn) => { btn.onclick = () => { state.lang = btn.dataset.lang; localStorage.setItem(STORAGE_KEYS.lang, state.lang); applyLangLabels(); toast("Langue de l'interface mise à jour."); }; });
  $("clear-chat-btn")?.addEventListener("click", () => { state.chatHistory = []; writeJson(STORAGE_KEYS.chat, []); renderChat(); updateStorageSize(); toast("Historique Chat effacé."); });
  $("clear-trans-btn")?.addEventListener("click", () => { state.transHistory = []; writeJson(STORAGE_KEYS.trans, []); renderTransHistory(); updateStorageSize(); toast("Historique Traductions effacé."); });
  $("clear-all-btn")?.addEventListener("click", () => { Object.values(STORAGE_KEYS).forEach((k) => localStorage.removeItem(k)); state.chatHistory = []; state.transHistory = []; state.favorites = []; renderChat(); renderTransHistory(); updateStorageSize(); toast("Toutes les données locales ont été effacées."); });

  $("google-signin-btn")?.addEventListener("click", async () => {
    if (!auth) { showAuthError(firebaseInitError || "Firebase non initialisé."); return; }
    showAuthError("");
    const provider = new GoogleAuthProvider();
    const isStandalone = window.navigator.standalone === true || window.matchMedia("(display-mode: standalone)").matches;
    try { if (isStandalone) await signInWithRedirect(auth, provider); else await signInWithPopup(auth, provider); }
    catch (e) { if (e.code === "auth/popup-blocked" || e.code === "auth/operation-not-supported-in-this-environment") await signInWithRedirect(auth, provider); else showAuthError(formatAuthError(e)); }
  });
  $("email-login-btn")?.addEventListener("click", async () => {
    if (!auth) { showAuthError(firebaseInitError || "Firebase non initialisé."); return; }
    const email = ($("auth-email")?.value || "").trim(), pass = $("auth-pass")?.value || "";
    if (!email || !pass) { showAuthError("Entrez votre adresse e-mail et votre mot de passe."); return; }
    try { showAuthError("Connexion en cours..."); await signInWithEmailAndPassword(auth, email, pass); showAuthError(""); toast("Connecté !"); }
    catch (e) { showAuthError(formatAuthError(e)); }
  });
  $("email-signup-btn")?.addEventListener("click", async () => {
    if (!auth) { showAuthError(firebaseInitError || "Firebase non initialisé."); return; }
    const email = ($("auth-email")?.value || "").trim(), pass = $("auth-pass")?.value || "";
    if (!email || !pass) { showAuthError("Entrez un e-mail et un mot de passe (6 caractères minimum)."); return; }
    try { showAuthError("Création du compte..."); await createUserWithEmailAndPassword(auth, email, pass); showAuthError(""); toast("Compte créé et connecté !"); }
    catch (e) { showAuthError(formatAuthError(e)); }
  });
  $("signout-btn")?.addEventListener("click", async () => { if (auth) await signOut(auth); });
  $("support-form")?.addEventListener("submit", (e) => {
    e.preventDefault(); const type = $("support-type")?.value || "Suggestion", text = ($("support-text")?.value || "").trim(); if (!text) return;
    window.location.href = `mailto:${ADMIN_EMAIL}?subject=${encodeURIComponent(`Sam AI : ${type}`)}&body=${encodeURIComponent(`[Sam AI iPhone - ${type}]\n\n${text}\n\nVersion : ${APP_VERSION}`)}`;
    toast("Application Mail ouverte.");
  });
  $("admin-form")?.addEventListener("submit", async (e) => {
    e.preventDefault(); const status = $("admin-status"); if (!db || !state.user) return;
    const title = ($("admin-title")?.value || "").trim(), message = ($("admin-message")?.value || "").trim(), category = $("admin-cat")?.value || "info";
    if (title.length < 3 || title.length > 80) { if (status) status.textContent = "Titre : entre 3 et 80 caractères."; return; }
    if (message.length < 5 || message.length > 500) { if (status) status.textContent = "Message : entre 5 et 500 caractères."; return; }
    try { await addDoc(collection(db, "announcements"), { title, message, category, targetUri: "sam-ai://home", authorEmail: state.user.email, active: true, createdAt: serverTimestamp() }); if ($("admin-title")) $("admin-title").value = ""; if ($("admin-message")) $("admin-message").value = ""; if (status) status.textContent = "Annonce publiée avec succès."; }
    catch (err) { if (status) status.textContent = `Erreur : ${err.message}`; }
  });
}

async function init() {
  applyTheme(); applyLangLabels(); renderGreeting(); renderMoore(); renderDioula(); renderSpecialChars(); renderTransHistory(); renderLearning(); wireEvents();
  if (firebaseReady && auth) {
    try { await getRedirectResult(auth); } catch (e) { showAuthError(formatAuthError(e)); }
    onAuthStateChanged(auth, (u) => { state.user = u; updateAuthUI(); });
  } else { showAuthError(firebaseInitError); updateAuthUI(); }
  showTab("home");
}

init();
