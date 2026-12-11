'use client'

import { useSyncExternalStore } from 'react'
import {
  getInitialSessionSnapshot,
  getSessionSnapshot,
  subscribeSessionStore,
  type SessionSnapshot,
} from './client'

export function useSessionSnapshot(): SessionSnapshot {
  return useSyncExternalStore(
    subscribeSessionStore,
    getSessionSnapshot,
    getInitialSessionSnapshot,
  )
}
