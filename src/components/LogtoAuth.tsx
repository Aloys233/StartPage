'use client'

import { LogtoProvider, useLogto } from '@logto/react'
import type React from 'react'
import { useCallback, useEffect } from 'react'
import {
  clearSession,
  request,
  setAccessToken,
  setAccessTokenProvider,
  setAuthReady,
  setProfileRetryHandler,
  setProfileStatus,
  setSessionUser,
} from '@/api/client'
import type { UserProfile } from '@/features/home/types'
import { LOGTO_APP_ID, LOGTO_ENDPOINT, LOGTO_RESOURCE } from '@/lib/env'

const config = {
  endpoint: LOGTO_ENDPOINT,
  appId: LOGTO_APP_ID,
  resources: [LOGTO_RESOURCE],
  scopes: ['email', 'profile', 'offline_access'],
}

/**
 * 全站唯一的 Logto Provider 挂载点（见 app/layout.tsx）。
 * 每个 LogtoProvider 都会独立初始化一个 Logto client 并拉取一次用户信息，
 * 因此绝不可在多个组件中重复包裹。
 */
function TokenSync({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading, getAccessToken } = useLogto()

  const syncProfile = useCallback(async (isCancelled?: () => boolean) => {
    setProfileStatus('loading')

    try {
      const token = await getAccessToken(LOGTO_RESOURCE)
      if (isCancelled?.()) {
        return
      }

      if (!token) {
        console.warn('No access token for resource', LOGTO_RESOURCE)
        setProfileStatus('error')
        setAuthReady(true)
        return
      }
      setAccessToken(token)

      const profile = await request<UserProfile>('/api/me', { auth: true })
      if (isCancelled?.()) {
        return
      }
      setSessionUser(profile)
      setProfileStatus('ready')
      setAuthReady(true)
    } catch (error) {
      if (!isCancelled?.()) {
        setProfileStatus('error')
        setAuthReady(true)
      }
      console.error('Failed to sync Logto token', error)
    }
  }, [getAccessToken])

  useEffect(() => {
    let cancelled = false

    // Logto 仍在初始化恢复会话时，不提前宣布 authReady，避免业务 store 误切 guest 闪烁或污染游客缓存
    if (isLoading) {
      return
    }

    if (!isAuthenticated) {
      setAccessTokenProvider(null)
      setProfileRetryHandler(null)
      clearSession()
      setAuthReady(true)
      return
    }

    // 注册动态令牌提供器：每次受保护请求自动通过 Logto SDK 获取有效/续期后的 Access Token
    setAccessTokenProvider(async () => {
      const token = await getAccessToken(LOGTO_RESOURCE)
      return token ?? null
    })
    setProfileRetryHandler(() => syncProfile())

    void syncProfile(() => cancelled)

    return () => {
      cancelled = true
      setAccessTokenProvider(null)
      setProfileRetryHandler(null)
    }
  }, [isAuthenticated, isLoading, getAccessToken, syncProfile])

  return <>{children}</>
}

export function LogtoAuth({ children }: { children: React.ReactNode }) {
  return (
    <LogtoProvider config={config}>
      <TokenSync>{children}</TokenSync>
    </LogtoProvider>
  )
}
