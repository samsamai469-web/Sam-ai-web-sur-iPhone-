export const CONFIG = {
  PROXY_BASE_URL: "https://sam-ai-proxy.samsamai469.workers.dev",
  MODELS: [
    "gemini-3.8-flash",
    "gemini-3.6-flash",
    "gemini-3.5-flash-lite",
    "gemini-2.5-flash-lite"
  ],
  // Valeurs publiques Web à copier depuis Firebase Console -> sam-traduction -> Paramètres -> Web (</>)
  FIREBASE: {
    apiKey: "",
    authDomain: "",
    projectId: "sam-traduction",
    appId: ""
  }
};
