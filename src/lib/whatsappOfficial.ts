// WhatsApp oficial (API da Meta) no navegador: Cadastro Incorporado em coexistência.
// O app id e o id da configuração são públicos (vão no botão da Meta). Token e app secret
// ficam só no backend (whatsapp-cloud-connect).

export const META_APP_ID = "1579545810416915";
export const META_GRAPH_VERSION = "v25.0";
// Configuração "Cadastro Incorporado do WhatsApp" (Login do Facebook para Empresas), token de 60 dias
// renovado todo dia pelo whatsapp-cloud-token-refresh.
export const META_WA_CONFIG_ID = "1721391416045540";
// Enquanto false, só administradores veem a conexão oficial (fase de teste).
export const WHATSAPP_OFFICIAL_FOR_CLIENTS = false;

export const isOfficialConfigured = () => META_WA_CONFIG_ID.trim().length > 0;

export type EmbeddedSignupResult = {
  waba_id: string;
  phone_number_id: string;
  business_id: string | null;
  event: string;
};

export type EmbeddedSignupEvent =
  | { kind: "finish"; data: EmbeddedSignupResult }
  | { kind: "cancel"; step: string | null; error: string | null }
  | { kind: "ignore" };

// Lê a mensagem que a janela da Meta manda para o CRM (postMessage).
export function readEmbeddedSignupMessage(origin: string, raw: unknown): EmbeddedSignupEvent {
  let host = "";
  try { host = new URL(origin).hostname; } catch { return { kind: "ignore" }; }
  if (host !== "facebook.com" && !host.endsWith(".facebook.com")) return { kind: "ignore" };
  type SignupMessage = { type?: string; event?: string; data?: Record<string, unknown> };
  let msg: SignupMessage | null = raw as SignupMessage;
  if (typeof raw === "string") {
    try { msg = JSON.parse(raw) as SignupMessage; } catch { return { kind: "ignore" }; }
  }
  if (!msg || typeof msg !== "object" || msg.type !== "WA_EMBEDDED_SIGNUP") return { kind: "ignore" };
  const event = String(msg.event ?? "");
  const data = msg.data ?? {};
  // No cadastro v5 a Meta pode mandar a conta em messaging_account_ids em vez de waba_id.
  const accountIds = Array.isArray(data.messaging_account_ids) ? data.messaging_account_ids : [];
  const wabaId = data.waba_id ? String(data.waba_id) : accountIds.length === 1 ? String(accountIds[0]) : "";
  if (event.startsWith("FINISH") && wabaId) {
    return {
      kind: "finish",
      data: {
        waba_id: wabaId,
        phone_number_id: data.phone_number_id ? String(data.phone_number_id) : "",
        business_id: data.business_id ? String(data.business_id) : null,
        event,
      },
    };
  }
  if (event === "CANCEL" || event === "ERROR") {
    const step = typeof data.current_step === "string" ? data.current_step : null;
    const error = typeof data.error_message === "string" ? data.error_message : null;
    return { kind: "cancel", step, error };
  }
  return { kind: "ignore" };
}

type FacebookLoginResponse = { authResponse?: { code?: string } | null };
type FacebookSdk = {
  init: (options: Record<string, unknown>) => void;
  login: (callback: (response: FacebookLoginResponse) => void, options: Record<string, unknown>) => void;
};

declare global {
  interface Window { FB?: FacebookSdk; fbAsyncInit?: () => void }
}

let sdkPromise: Promise<void> | null = null;

export function loadFacebookSdk(): Promise<void> {
  if (window.FB) return Promise.resolve();
  if (sdkPromise) return sdkPromise;
  sdkPromise = new Promise<void>((resolve, reject) => {
    window.fbAsyncInit = () => {
      window.FB?.init({ appId: META_APP_ID, autoLogAppEvents: true, xfbml: false, version: META_GRAPH_VERSION });
      resolve();
    };
    const script = document.createElement("script");
    script.src = "https://connect.facebook.net/pt_BR/sdk.js";
    script.async = true;
    script.defer = true;
    script.crossOrigin = "anonymous";
    script.onerror = () => { sdkPromise = null; reject(new Error("Não foi possível carregar o login da Meta. Verifique bloqueadores de anúncio.")); };
    document.body.appendChild(script);
  });
  return sdkPromise;
}

// Abre o Cadastro Incorporado e devolve o código + ids da conta escolhida.
// Sem a mensagem FINISH da janela, o backend descobre a conta pelo próprio token.
export type EmbeddedSignupOutcome = (EmbeddedSignupResult | { waba_id: ""; phone_number_id: ""; business_id: null; event: "CODE_ONLY" }) & { code: string };
// O código da Meta vale cerca de 30 segundos: espera pouco pela mensagem FINISH.
const FINISH_GRACE_MS = 5_000;

export async function runEmbeddedSignup(): Promise<EmbeddedSignupOutcome> {
  if (!isOfficialConfigured()) throw new Error("A conexão oficial ainda não foi liberada pela Meta.");
  await loadFacebookSdk();
  return new Promise((resolve, reject) => {
    let result: EmbeddedSignupResult | null = null;
    let code: string | null = null;
    let settled = false;
    const finish = (err?: Error, codeOnly = false) => {
      if (settled) return;
      if (!err && !codeOnly && !(result && code)) return;
      settled = true;
      window.removeEventListener("message", onMessage);
      if (err) reject(err);
      else if (result) resolve({ ...result, code: code! });
      else resolve({ waba_id: "", phone_number_id: "", business_id: null, event: "CODE_ONLY", code: code! });
    };
    const onMessage = (ev: MessageEvent) => {
      const parsed = readEmbeddedSignupMessage(ev.origin, ev.data);
      if (parsed.kind !== "ignore") console.info("[WhatsApp oficial] mensagem da Meta:", parsed.kind);
      if (parsed.kind === "finish") { result = parsed.data; finish(); }
      else if (parsed.kind === "cancel") finish(new Error(parsed.error || "Conexão cancelada antes de terminar."));
    };
    window.addEventListener("message", onMessage);
    window.FB?.login((response: FacebookLoginResponse) => {
      code = response?.authResponse?.code ?? null;
      if (!code) finish(new Error("Conexão cancelada antes de terminar."));
      else if (result) finish();
      else {
        console.info("[WhatsApp oficial] código recebido sem a mensagem FINISH; aguardando", FINISH_GRACE_MS, "ms");
        setTimeout(() => finish(undefined, true), FINISH_GRACE_MS);
      }
    }, {
      config_id: META_WA_CONFIG_ID,
      response_type: "code",
      override_default_response_type: true,
      // Cadastro v5: a coexistência com o app WhatsApp Business já vem ligada por padrão.
      extras: { setup: {}, version: "v5" },
    });
    // Se a janela fechar sem a mensagem da Meta, desiste depois de um tempo.
    setTimeout(() => finish(new Error("A Meta não confirmou a conexão. Tente de novo.")), 3 * 60_000);
  });
}
