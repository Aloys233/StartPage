"use client"

import { useLogto } from '@logto/react'
import { useEffect, useState } from 'react'
import { LogOut, RefreshCw, User } from 'lucide-react'
import {
  getSessionSnapshot,
  retryProfileSync,
  subscribeSession,
  type ProfileSyncStatus,
} from '@/api/client'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { UserProfile } from '@/features/home/types'
import { ACCOUNT_CENTER_URL } from '@/lib/env'

export function AuthMenu() {
  const { signIn, signOut, isAuthenticated, isLoading } = useLogto()
  const [user, setUser] = useState<UserProfile | null>(() => getSessionSnapshot().user)
  const [profileStatus, setProfileStatus] = useState<ProfileSyncStatus>(() => getSessionSnapshot().profileStatus)

  useEffect(() => {
    const unsubscribe = subscribeSession((snapshot) => {
      setUser(snapshot.user)
      setProfileStatus(snapshot.profileStatus)
    })
    return unsubscribe
  }, [])

  if ((isLoading && !user) || (isAuthenticated && !user && profileStatus !== 'error')) {
    return <div className="h-11 w-11 animate-pulse rounded-full bg-white/12" />
  }

  return (
    <div className="flex justify-end">
      {isAuthenticated ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="账户菜单"
              className="cards focus-ring flex h-11 w-11 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-white/20 shadow-lg [--card-hover-scale:1.05] hover:border-white/40"
            >
              {user?.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={user.avatarUrl}
                  alt={user.name || user.username || user.email || '用户头像'}
                  className="h-full w-full object-cover"
                />
              ) : (
                <User className="h-5 w-5 text-white/80" />
              )}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" sideOffset={8} className="w-56">
            <DropdownMenuLabel className="px-2.5 py-2 font-normal">
              {user ? (
                <div className="flex flex-col space-y-1">
                  {(user.name || user.username) && (
                    <p className="truncate text-sm font-medium leading-none text-white/95">
                      {user.name || user.username}
                    </p>
                  )}
                  <p className="truncate text-xs leading-none text-white/60">{user.email}</p>
                </div>
              ) : (
                <div className="flex flex-col space-y-1">
                  <p className="text-sm font-medium leading-none text-amber-300">账户资料加载失败</p>
                  <p className="text-xs leading-none text-white/60">可点击重试或退出登录</p>
                </div>
              )}
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {!user && (
              <DropdownMenuItem
                onClick={() => {
                  void retryProfileSync()
                }}
              >
                <RefreshCw className="mr-2 h-4 w-4 text-white/70" />
                <span>重试加载资料</span>
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              onClick={() => {
                window.open(ACCOUNT_CENTER_URL, '_blank', 'noopener,noreferrer')
              }}
            >
              <User className="mr-2 h-4 w-4 text-white/70" />
              <span>账户管理</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-red-300 focus:bg-red-500/20 focus:text-red-200"
              onClick={() => signOut(window.location.origin)}
            >
              <LogOut className="mr-2 h-4 w-4" />
              <span>退出登录</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <Button
          type="button"
          variant="glass"
          className="h-10 rounded-full px-5 text-xs tracking-[0.14em]"
          onClick={() => signIn(`${window.location.origin}/callback`)}
        >
          登录
        </Button>
      )}
    </div>
  )
}
