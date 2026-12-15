import { createClient } from '@supabase/supabase-js';

// Endereço e chave pública do projeto. A chave pública pode ficar no app: quem protege os dados
// são as regras do banco (cada pessoa só enxerga a oficina da qual é membro).
export const SUPABASE_URL = 'https://dvcdewvdpjzrqprooksl.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_q-hixxifH-m-mq1LNf5B0A__Nh3Cf4N';
export const APP_URL = 'https://antoniompac.github.io/estoque-app/';

export const OFFLINE_MESSAGE = 'Sem internet. Conecte para salvar.';

const AUTH_KEY = 'estoque.auth';

let client = null;
export function supabase() {
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: AUTH_KEY },
    });
  }
  return client;
}

export function isNetworkError(error) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const text = String(error?.message ?? error ?? '');
  return /failed to fetch|networkerror|network request failed|load failed|fetch failed|sem internet/i.test(text);
}

export function friendlyError(error) {
  if (isNetworkError(error)) return OFFLINE_MESSAGE;
  const text = String(error?.message ?? error ?? '');
  if (/invalid login credentials/i.test(text)) return 'E-mail ou senha errados.';
  if (/jwt|token|not authenticated|refresh/i.test(text)) return 'Sua sessão expirou. Saia e entre de novo.';
  if (/row-level security|permission denied/i.test(text)) return 'Você não tem permissão para isso.';
  return text || 'Algo deu errado.';
}

// Quem está logado neste aparelho, sem precisar de internet (o login vence a cada hora e só renova online).
export function storedUserId() {
  try {
    return JSON.parse(localStorage.getItem(AUTH_KEY) ?? 'null')?.user?.id ?? null;
  } catch {
    return null;
  }
}

// Confere o login antes de falar com a nuvem. Sem isso, um login que não conseguiu renovar faria o
// servidor responder "nenhum dado" em vez de erro, e o app acharia que a oficina está vazia.
export async function ensureSession() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error(OFFLINE_MESSAGE);
  const { data } = await supabase().auth.getSession();
  if (!data.session) throw new Error(storedUserId() ? OFFLINE_MESSAGE : 'Sua sessão expirou. Saia e entre de novo.');
}

// Chama a função do servidor que cuida das contas da equipe.
export async function callTeam(action, payload = {}) {
  const { data } = await supabase().auth.getSession();
  const token = data?.session?.access_token;
  let res;
  try {
    res = await fetch(`${SUPABASE_URL}/functions/v1/team`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        apikey: SUPABASE_KEY,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ action, ...payload }),
    });
  } catch {
    throw new Error(OFFLINE_MESSAGE);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? 'Erro no servidor.');
  return body;
}

// De qual oficina a pessoa logada faz parte. Fica guardado para abrir sem internet.
const MEMBERSHIP_KEY = 'estoque.membership';

export async function loadMembership(userId) {
  await ensureSession();
  const { data, error } = await supabase()
    .from('shop_members')
    .select('shop_id, role, name, email, shops(name)')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const info = {
    userId,
    shopId: data.shop_id,
    shopName: data.shops?.name ?? '',
    role: data.role,
    name: data.name,
    email: data.email,
  };
  try {
    localStorage.setItem(MEMBERSHIP_KEY, JSON.stringify(info));
  } catch {
    // sem armazenamento: só não abre sem internet
  }
  return info;
}

export function cachedMembership(userId) {
  try {
    const info = JSON.parse(localStorage.getItem(MEMBERSHIP_KEY) ?? 'null');
    return info?.userId === userId ? info : null;
  } catch {
    return null;
  }
}

// Este celular usa a nuvem ou só os dados locais?
const MODE_KEY = 'estoque.mode';

export function getMode() {
  try {
    return localStorage.getItem(MODE_KEY) === 'cloud' ? 'cloud' : 'local';
  } catch {
    return 'local';
  }
}

// Já escolheu alguma vez (nuvem ou só o celular)? Se não, um celular novo e vazio mostra a tela de entrar.
export function hasChosenMode() {
  try {
    return localStorage.getItem(MODE_KEY) !== null;
  } catch {
    return true;
  }
}

export function setMode(mode) {
  try {
    localStorage.setItem(MODE_KEY, mode);
  } catch {
    // sem armazenamento: volta ao modo local na próxima abertura
  }
}
