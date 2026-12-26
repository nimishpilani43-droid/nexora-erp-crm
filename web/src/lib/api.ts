export const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api";
export const WS_URL = process.env.NEXT_PUBLIC_WS_URL || "ws://localhost:4000/ws";

const TOKEN_KEY = "nexora_auth_token";
const SIM_OFFLINE_KEY = "nexora_simulated_offline";

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (typeof window === "undefined") return;
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export function isSimulatedOffline(): boolean {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(SIM_OFFLINE_KEY) === "true";
}

export function setSimulatedOffline(val: boolean): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(SIM_OFFLINE_KEY, val ? "true" : "false");
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  if (isSimulatedOffline() && !path.startsWith("/sync/ping")) {
    throw new Error("SIMULATED_OFFLINE");
  }
  const token = getStoredToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`${API_URL}${path}`, {
      ...options,
      headers,
      signal: controller.signal,
    });
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        const body = (await res.json()) as { error?: string };
        if (body.error) msg = body.error;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timeout);
  }
}

export async function pingServer(): Promise<boolean> {
  if (isSimulatedOffline()) return false;
  if (typeof navigator !== "undefined" && !navigator.onLine) return false;
  try {
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(`${API_URL}/sync/ping`, { cache: "no-store", signal: controller.signal });
    clearTimeout(t);
    return res.ok;
  } catch {
    return false;
  }
}
