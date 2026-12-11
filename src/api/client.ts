import type { ErrorResponse, UserProfile } from '@/features/home/types'
import { API_BASE_URL } from '@/lib/env'

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details?: ErrorResponse['details']

  constructor(status: number, payload: Partial<ErrorResponse> | null = null, fallbackMessage?: string) {
    super(payload?.message ?? fallbackMessage ?? 'Request failed')
    this.name = 'ApiError'
    this.status = status
    this.code = payload?.code ?? 'REQUEST_FAILED'
    this.details = payload?.details
  }
}

export type ProfileSyncStatus = 'idle' | 'loading' | 'ready' | 'error'

interface SessionState {
  authReady: boolean
  accessToken: string | null
  user: UserProfile | null
  profileStatus: ProfileSyncStatus
}

export interface SessionSnapshot extends SessionState {
  isAuthenticated: boolean
}

type SessionListener = (snapshot: SessionSnapshot) => void
type AccessTokenProvider = () => Promise<string | null>
type ProfileRetryHandler = () => Promise<void>

const REQUEST_TIMEOUT_MS = 15_000

const sessionState: SessionState = {
  authReady: false,
  accessToken: null,
  user: null,
  profileStatus: 'idle',
}

const INITIAL_SESSION_SNAPSHOT: SessionSnapshot = {
  ...sessionState,
  isAuthenticated: false,
}

let currentSessionSnapshot: SessionSnapshot = INITIAL_SESSION_SNAPSHOT
let accessTokenProvider: AccessTokenProvider | null = null
let profileRetryHandler: ProfileRetryHandler | null = null

const listeners = new Set<SessionListener>()

const getSnapshot = (): SessionSnapshot => currentSessionSnapshot

export const getInitialSessionSnapshot = (): SessionSnapshot => INITIAL_SESSION_SNAPSHOT

const emitSession = () => {
  currentSessionSnapshot = {
    ...sessionState,
    isAuthenticated: Boolean(sessionState.accessToken && sessionState.user),
  }
  listeners.forEach((listener) => listener(currentSessionSnapshot))
}

const parseErrorPayload = (value: unknown): Partial<ErrorResponse> | null => {
  if (!value || typeof value !== 'object') {
    return null
  }

  const payload = value as Partial<ErrorResponse>
  if (typeof payload.message === 'string' || typeof payload.code === 'string') {
    return payload
  }

  return null
}

const isInternalRoute = (path: string) => path.startsWith('/api/')

const buildUrl = (path: string, query?: Record<string, string | number | boolean | undefined>) => {
  const isInternal = isInternalRoute(path)
  // 内部接口直连后端 API 源；其余（第三方）走当前站点源
  const baseUrl = isInternal
    ? API_BASE_URL
    : typeof window !== 'undefined'
      ? window.location.origin
      : 'http://localhost:3000'

  const url = new URL(path, `${baseUrl}/`)

  if (query) {
    Object.entries(query).forEach(([key, value]) => {
      if (value === undefined) return
      url.searchParams.set(key, String(value))
    })
  }

  return url.toString()
}

const parseResponse = async <T>(response: Response): Promise<T> => {
  if (response.status === 204) {
    return undefined as T
  }

  const text = await response.text()
  if (!text) {
    return undefined as T
  }

  try {
    return JSON.parse(text) as T
  } catch {
    throw new ApiError(response.status, null, 'Invalid JSON response')
  }
}

const rawRequest = async <T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
    body?: unknown
    query?: Record<string, string | number | boolean | undefined>
    accessToken?: string | null
  } = {},
): Promise<T> => {
  const { method = 'GET', body, query, accessToken } = options

  const headers: Record<string, string> = {
    Accept: 'application/json',
  }

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }

  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`
  }

  let response: Response
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
  const timeoutId = controller ? setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS) : null

  try {
    response = await fetch(buildUrl(path, query), {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller?.signal,
    })
  } catch {
    throw new ApiError(0, { code: 'NETWORK_ERROR', message: 'Network request failed' })
  } finally {
    if (timeoutId !== null) {
      clearTimeout(timeoutId)
    }
  }

  if (!response.ok) {
    const payload = parseErrorPayload(await parseResponse<unknown>(response).catch(() => null))
    throw new ApiError(response.status, payload, response.statusText)
  }

  return parseResponse<T>(response)
}

export const setAuthReady = (ready: boolean) => {
  if (sessionState.authReady === ready) {
    return
  }
  sessionState.authReady = ready
  emitSession()
}

export const setAccessToken = (token: string | null) => {
  if (sessionState.accessToken === token) {
    return
  }
  sessionState.accessToken = token
  emitSession()
}

export const setAccessTokenProvider = (provider: AccessTokenProvider | null) => {
  accessTokenProvider = provider
}

export const setSessionUser = (user: UserProfile | null) => {
  sessionState.user = user
  sessionState.profileStatus = user ? 'ready' : sessionState.profileStatus
  emitSession()
}

export const setProfileStatus = (status: ProfileSyncStatus) => {
  if (sessionState.profileStatus === status) {
    return
  }
  sessionState.profileStatus = status
  emitSession()
}

export const setProfileRetryHandler = (handler: ProfileRetryHandler | null) => {
  profileRetryHandler = handler
}

export const retryProfileSync = async (): Promise<void> => {
  if (profileRetryHandler) {
    await profileRetryHandler()
  }
}

export const getSessionSnapshot = (): SessionSnapshot => getSnapshot()

export const subscribeSession = (listener: SessionListener) => {
  listeners.add(listener)
  listener(getSnapshot())
  return () => {
    listeners.delete(listener)
  }
}

export const subscribeSessionStore = (onStoreChange: () => void) => {
  const listener: SessionListener = () => onStoreChange()
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const clearSession = () => {
  sessionState.accessToken = null
  sessionState.user = null
  sessionState.profileStatus = 'idle'
  emitSession()
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  query?: Record<string, string | number | boolean | undefined>
  auth?: boolean
}

const refreshAccessToken = async (): Promise<string | null> => {
  if (!accessTokenProvider) {
    return null
  }
  try {
    const freshToken = await accessTokenProvider()
    if (freshToken) {
      if (sessionState.accessToken !== freshToken) {
        sessionState.accessToken = freshToken
        emitSession()
      }
      return freshToken
    }
  } catch {
    return null
  }
  return null
}

export const request = async <T>(path: string, options: RequestOptions = {}): Promise<T> => {
  const { auth = false } = options

  if (!auth) {
    return await rawRequest<T>(path, {
      ...options,
      accessToken: null,
    })
  }

  // 优先复用已缓存的 accessToken，避免每次请求都触发 @logto/react 的 getAccessToken（会翻转全局 isLoading）
  const token = sessionState.accessToken ?? (await refreshAccessToken())
  if (!token) {
    throw new ApiError(401, { code: 'UNAUTHORIZED', message: 'Unauthorized' })
  }

  try {
    return await rawRequest<T>(path, {
      ...options,
      accessToken: token,
    })
  } catch (error) {
    // 仅在真正收到 401（令牌过期）时向 Logto SDK 拉取续期后的新令牌重试一次
    if (error instanceof ApiError && error.status === 401 && accessTokenProvider) {
      const refreshedToken = await refreshAccessToken()
      if (refreshedToken && refreshedToken !== token) {
        return await rawRequest<T>(path, {
          ...options,
          accessToken: refreshedToken,
        })
      }
    }
    throw error
  }
}
