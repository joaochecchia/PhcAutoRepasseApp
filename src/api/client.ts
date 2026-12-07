import { File } from 'expo-file-system';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { Platform } from 'react-native';

import { fieldLabel, isKnownField } from '@/utils/field-labels';

import { sessionStore, type AppTokens } from './session-store';

/** Backend de produção: padrão de todo build de loja. */
export const PRODUCTION_ORIGIN = 'https://phcauto.com';

/**
 * Origem do backend (sem /api/v1).
 * 1. EXPO_PUBLIC_API_URL, quando definido: os perfis preview e production do eas.json e `npm run start:prod`.
 * 2. Build de loja (sem __DEV__): produção, para um build sem a variável nunca cair num endereço local.
 * 3. Em desenvolvimento, a mesma máquina que serve o Metro, na porta 8080. O celular só alcança esse endereço se o
 *    backend escutar na rede (BACKEND_BIND=0.0.0.0); veja AGENTS.md.
 */
function resolveOrigin(): string {
  const explicit = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, '');
  if (!__DEV__) return PRODUCTION_ORIGIN;
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return `${window.location.protocol}//${window.location.hostname}:8080`;
  }
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  if (host) return `http://${host}:8080`;
  return Platform.OS === 'android' ? 'http://10.0.2.2:8080' : 'http://127.0.0.1:8080';
}

export const apiOrigin = resolveOrigin();
const apiBase = `${apiOrigin}/api/v1`;

/**
 * Todo pedido se identifica como app (backend: ClienteApp): tokens no corpo, sem cookies, sem CSRF.
 * O User-Agent precisa ser o mesmo do login à confirmação do código (o backend confere) e dá nome ao aparelho
 * na lista de dispositivos confiáveis.
 */
const appHeaders: Record<string, string> = {
  Accept: 'application/json',
  'X-PHC-Cliente': 'app',
  ...(Platform.OS === 'web'
    ? {}
    : {
        'User-Agent': `PHC Auto App (${Platform.OS === 'ios' ? 'iOS' : 'Android'}; ${Device.modelName ?? 'celular'})`,
      }),
};

/** Fotos e mídias chegam como caminhos relativos (/api/v1/...). */
export function mediaUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (/^https?:\/\//.test(path)) return path;
  return `${apiOrigin}${path.startsWith('/') ? '' : '/'}${path}`;
}

/**
 * Imagem que só o dono e a equipe podem abrir (foto em análise ou recusada, foto de rascunho): o arquivo pede a
 * sessão, e o `expo-image` não passa pelo `request`. A chave de cache muda com a situação para a versão sem a placa
 * borrada não ficar guardada no lugar da aprovada (que tem a mesma URL).
 */
export function privateImageSource(path: string | null | undefined, cacheTag: string) {
  const uri = mediaUrl(path);
  if (!uri) return null;
  const token = sessionStore.accessToken();
  return {
    uri,
    cacheKey: `${uri}#${cacheTag}`,
    headers: token ? { ...appHeaders, Authorization: `Bearer ${token}` } : appHeaders,
  };
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
    readonly body: unknown = null,
  ) {
    super(message);
  }
}

type Query = Record<string, string | number | boolean | null | undefined>;
type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  params?: Query;
  body?: unknown;
  /** Envia o token de acesso e renova a sessão uma vez em caso de 401. */
  auth?: boolean;
  signal?: AbortSignal;
  timeoutMs?: number;
};

function queryString(params?: Query) {
  if (!params) return '';
  const pairs = Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
  return pairs.length ? `?${pairs.join('&')}` : '';
}

/** Mensagem legível a partir do corpo de erro do backend (mesma ideia do apiErrorMessage do site). */
function messageFrom(body: unknown, status: number): string {
  if (body && typeof body === 'object') {
    const record = body as Record<string, unknown>;
    // Erros por campo dizem o que corrigir ("Câmbio: campo obrigatório"), como no site.
    const fields = fieldErrorList(record.erros ?? record.errors);
    if (fields) {
      const lead = typeof record.detail === 'string' && record.detail ? record.detail : 'Confira os campos';
      return `${lead}: ${fields}.`;
    }
    for (const key of ['mensagem', 'detail', 'message', 'erro']) {
      if (typeof record[key] === 'string' && record[key]) return record[key] as string;
    }
  }
  if (status === 401) return 'Sua sessão terminou. Entre novamente.';
  if (status === 403) return 'Você não tem permissão para isso.';
  if (status === 404) return 'Não encontramos o que você procurava.';
  if (status === 429) return 'Muitas tentativas seguidas. Aguarde um pouco e tente de novo.';
  if (status >= 500) return 'O servidor teve um problema. Tente de novo em instantes.';
  return 'Não foi possível concluir. Tente de novo.';
}

/**
 * "carro.cambio" + "Campo obrigatório" vira "Câmbio: campo obrigatório". Regras gerais (chave que não é um campo,
 * como "escolhaValida") já são frases completas e aparecem sozinhas. Mesmo critério do site.
 */
function fieldErrorList(errors: unknown): string {
  if (!errors || typeof errors !== 'object') return '';
  return Object.entries(errors as Record<string, unknown>)
    .filter((entry): entry is [string, string] => typeof entry[1] === 'string' && Boolean(entry[1]))
    .map(([key, message]) => {
      const generalRule = !isKnownField(key) && /^\p{Lu}/u.test(message) && message.split(' ').length > 3;
      return generalRule ? message : `${fieldLabel(key)}: ${message.charAt(0).toLowerCase()}${message.slice(1)}`;
    })
    .join('; ');
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function send<T>(path: string, options: RequestOptions, accessToken: string | null): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, options.timeoutMs ?? 15_000);
  options.signal?.addEventListener('abort', () => controller.abort());
  const headers: Record<string, string> = { ...appHeaders };
  if (options.body !== undefined && !(options.body instanceof FormData)) headers['Content-Type'] = 'application/json';
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  let response: Response;
  try {
    response = await fetch(`${apiBase}${path}${queryString(options.params)}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : options.body instanceof FormData ? options.body : JSON.stringify(options.body),
      credentials: 'omit',
      signal: controller.signal,
    });
  } catch {
    if (options.signal?.aborted) throw new ApiError('Cancelado', null);
    if (timedOut) throw new ApiError('O servidor demorou para responder. Tente de novo.', null, { reason: 'timeout' });
    throw new ApiError('Sem conexão com o servidor. Confira a internet e tente de novo.', null);
  } finally {
    clearTimeout(timeout);
  }
  const text = await response.text();
  const body = text ? safeJson(text) : null;
  if (!response.ok) throw new ApiError(messageFrom(body, response.status), response.status, body);
  return body as T;
}

type RefreshResponse = { autenticado: boolean; usuarioId: string; papel: string; tokens: AppTokens };
let refreshing: Promise<boolean> | null = null;

/**
 * Renova a sessão com o refresh guardado no aparelho. Pedidos simultâneos compartilham a mesma renovação (o refresh
 * é de uso único: duas renovações paralelas com o mesmo token derrubariam a sessão).
 * true: renovou. false: o servidor encerrou a sessão (a pessoa precisa entrar de novo).
 * Erro de rede: lança ApiError e a sessão continua guardada para tentar depois.
 */
export function renewSession(): Promise<boolean> {
  refreshing ??= (async () => {
    let refreshToken: string | null;
    try {
      refreshToken = await sessionStore.refreshToken();
    } catch {
      // Não deu para ler o aparelho agora: trata como falta de conexão e mantém a sessão guardada.
      throw new ApiError('Não foi possível ler a sessão deste aparelho. Tente de novo.', null, { reason: 'storage' });
    }
    if (!refreshToken) {
      await sessionStore.clear();
      return false;
    }
    try {
      const result = await send<RefreshResponse>('/usuarios/refresh', { method: 'POST', body: { refreshToken } }, null);
      await sessionStore.save(result.tokens, { usuarioId: result.usuarioId, papel: result.papel });
      return true;
    } catch (error) {
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
        await sessionStore.clear();
        return false;
      }
      throw error;
    }
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  if (!options.auth) return send<T>(path, options, null);
  let token = sessionStore.accessToken();
  if (!token && (await renewSession())) token = sessionStore.accessToken();
  if (!token) throw new ApiError('Entre na sua conta para continuar.', 401);
  try {
    return await send<T>(path, options, token);
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) throw error;
    if (!(await renewSession())) throw new ApiError('Sua sessão terminou. Entre novamente.', 401);
    return send<T>(path, options, sessionStore.accessToken());
  }
}

export type UploadProgress = (fraction: number) => void;

/** Motivo nativo da falha, só em desenvolvimento: o fetch do React Native troca tudo por "Network request failed". */
function devDetail(detail: string) {
  return __DEV__ && detail ? ` (${detail})` : '';
}

/**
 * Envio multipart por XMLHttpRequest: dá o progresso do upload e, diferente do fetch, preserva a mensagem nativa
 * do erro (arquivo ilegível, conexão encerrada, tempo esgotado), o que permite dizer o que aconteceu.
 */
function sendUpload<T>(
  path: string,
  method: 'POST' | 'PUT',
  body: FormData,
  accessToken: string | null,
  timeoutMs: number,
  onProgress?: UploadProgress,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, `${apiBase}${path}`);
    xhr.timeout = timeoutMs;
    // Como o fetch (credentials: 'omit'): o app não guarda nem envia cookies; o backend ignora cookies no modo app.
    xhr.withCredentials = false;
    Object.entries(appHeaders).forEach(([key, value]) => xhr.setRequestHeader(key, value));
    if (accessToken) xhr.setRequestHeader('Authorization', `Bearer ${accessToken}`);
    if (onProgress && xhr.upload) {
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) onProgress(Math.min(1, event.loaded / event.total));
      };
    }
    xhr.onload = () => {
      const parsed = xhr.responseText ? safeJson(xhr.responseText) : null;
      if (xhr.status >= 200 && xhr.status < 300) resolve(parsed as T);
      else reject(new ApiError(messageFrom(parsed, xhr.status), xhr.status, parsed));
    };
    xhr.ontimeout = () =>
      reject(new ApiError('O envio demorou demais. Confira a internet e tente de novo.', null, { reason: 'timeout' }));
    xhr.onerror = () =>
      reject(
        new ApiError(
          `O envio foi interrompido. Confira a internet e tente de novo.${devDetail(String(xhr.responseText || ''))}`,
          null,
          { reason: 'network' },
        ),
      );
    xhr.send(body);
  });
}

/** Falha de rede no envio, quando o servidor pode não ter recebido nada (não vale para tempo esgotado). */
export function isUploadInterrupted(error: unknown) {
  return (
    error instanceof ApiError &&
    error.status === null &&
    (error.body as { reason?: string } | null)?.reason === 'network'
  );
}

/** Upload autenticado com renovação de sessão em caso de 401, como o request. */
export async function upload<T>(
  path: string,
  body: FormData,
  options: { method?: 'POST' | 'PUT'; timeoutMs?: number; onProgress?: UploadProgress; auth?: boolean } = {},
): Promise<T> {
  const method = options.method ?? 'POST';
  const timeoutMs = options.timeoutMs ?? 120_000;
  // Envio público (cadastro com foto): sem sessão.
  if (options.auth === false) return sendUpload<T>(path, method, body, null, timeoutMs, options.onProgress);
  let token = sessionStore.accessToken();
  if (!token && (await renewSession())) token = sessionStore.accessToken();
  if (!token) throw new ApiError('Entre na sua conta para continuar.', 401);
  try {
    return await sendUpload<T>(path, method, body, token, timeoutMs, options.onProgress);
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) throw error;
    if (!(await renewSession())) throw new ApiError('Sua sessão terminou. Entre novamente.', 401);
    return sendUpload<T>(path, method, body, sessionStore.accessToken(), timeoutMs, options.onProgress);
  }
}

/** Atalho para leituras públicas. */
export function getJson<T>(path: string, params?: Query, init?: { signal?: AbortSignal; timeoutMs?: number }) {
  return request<T>(path, { params, signal: init?.signal, timeoutMs: init?.timeoutMs });
}

/**
 * Baixa um arquivo que pede a sessão (ex.: PDF do laudo) direto para o disco, sem passar o conteúdo pelo JS. Se o
 * servidor recusar o token (HTTP 401), renova a sessão uma vez e tenta de novo, como o request.
 */
export async function downloadPrivateFile(path: string, destination: File, accept: string): Promise<File> {
  let token = sessionStore.accessToken();
  if (!token && (await renewSession())) token = sessionStore.accessToken();
  if (!token) throw new ApiError('Entre na sua conta para continuar.', 401);
  const attempt = (accessToken: string | null) =>
    File.downloadFileAsync(`${apiBase}${path}`, destination, {
      headers: { ...appHeaders, Accept: accept, ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
      idempotent: true,
    });
  try {
    return await attempt(token);
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (!/HTTP 401\b/.test(message)) throw downloadError(message);
    if (!(await renewSession())) throw new ApiError('Sua sessão terminou. Entre novamente.', 401);
    try {
      return await attempt(sessionStore.accessToken());
    } catch (retry) {
      throw downloadError(retry instanceof Error ? retry.message : '');
    }
  }
}

function downloadError(detail: string) {
  const status = Number(/HTTP (\d{3})/.exec(detail)?.[1] ?? 0) || null;
  if (status) return new ApiError(messageFrom(null, status), status);
  return new ApiError(`Não foi possível baixar o arquivo. Confira a internet e tente de novo.${devDetail(detail)}`, null);
}
