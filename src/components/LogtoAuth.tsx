'use client'

import { LogtoProvider, useLogto } from '@logto/react'
import { MotionConfig } from 'framer-motion'
import type React from 'react'
import { useCallback, useEffect, useRef } from 'react'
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
  const getAccessTokenRef = useRef(getAccessToken)
  const bootstrappedRef = useRef(false)
  const syncedAuthRef = useRef<boolean | null>(null)
  const syncSeqRef = useRef(0)

  useEffect(() => {
    getAccessTokenRef.current = getAccessToken
  }, [getAccessToken])

  // 仅在真正卸载时取消在途同步并重置标记（兼容 React StrictMode 双挂载）
  useEffect(() => {
    return () => {
      syncSeqRef.current += 1
      bootstrappedRef.current = false
      syncedAuthRef.current = null
      setAccessTokenProvider(null)
      setProfileRetryHandler(null)
    }
  }, [])

  const syncProfile = useCallback(async () => {
    const seq = ++syncSeqRef.current
    const isCancelled = () => syncSeqRef.current !== seq

    setProfileStatus('loading')

    try {
      const token = await getAccessTokenRef.current(LOGTO_RESOURCE)
      if (isCancelled()) {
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
      if (isCancelled()) {
        return
      }
      setSessionUser(profile)
      setProfileStatus('ready')
      setAuthReady(true)
    } catch (error) {
      if (!isCancelled()) {
        setProfileStatus('error')
        setAuthReady(true)
      }
      console.error('Failed to sync Logto token', error)
    }
  }, [])

  useEffect(() => {
    // 首次等待 Logto SDK 恢复会话完成；完成后忽略 getAccessToken 引发的 isLoading 抖动
    if (!bootstrappedRef.current) {
      if (isLoading) {
        return
      }
      bootstrappedRef.current = true
    }

    if (syncedAuthRef.current === isAuthenticated) {
      return
    }
    syncedAuthRef.current = isAuthenticated

    if (!isAuthenticated) {
      syncSeqRef.current += 1
      setAccessTokenProvider(null)
      setProfileRetryHandler(null)
      clearSession()
      setAuthReady(true)
      return
    }

    // 注册按需续期提供器：仅在 token 缺失或收到 401 时才会调用，不干扰常规请求
    setAccessTokenProvider(async () => {
      const token = await getAccessTokenRef.current(LOGTO_RESOURCE)
      return token ?? null
    })
    setProfileRetryHandler(() => syncProfile())

    void syncProfile()
  }, [isLoading, isAuthenticated, syncProfile])

  return <>{children}</>
}

export function LogtoAuth({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <LogtoProvider config={config}>
        <TokenSync>{children}</TokenSync>
      </LogtoProvider>
    </MotionConfig>
  )
}
