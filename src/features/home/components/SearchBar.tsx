"use client"

import { type ReactNode, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { Search, X } from 'lucide-react'
import { getSessionSnapshot, subscribeSession } from '@/api/client'
import { getMySettings, updateMySettings } from '@/api/settings'
import { getSuggestions } from '@/api/suggestions'
import { cn } from '@/lib/utils'
import { useIsMounted } from '@/lib/useIsMounted'
import { engines, FALLBACK_ENGINES, MAX_SEARCH_HISTORY } from '@/features/home/constants'
import { SearchEngineSelect } from '@/features/home/components/SearchEngineSelect'
import { SuggestionsPanel } from '@/features/home/components/SuggestionsPanel'
import { escapeRegExp, isTypingTarget } from '@/features/home/shortcuts'
import { applyRemotePreferences, resetPreferenceTouchFlags } from '@/features/home/settingsSync'
import { loadSearchHistory, loadStoredEngine, saveSearchHistory, saveStoredEngine } from '@/features/home/storage'
import { setSearchUiState } from '@/features/home/searchUiState'
import type { SearchEngine, SuggestionStatus } from '@/features/home/types'
import { openExternalLink } from '@/features/home/url'

export function SearchBar() {
  const isMounted = useIsMounted()
  const [query, setQuery] = useState('')
  const [engine, setEngine] = useState<SearchEngine>(() => loadStoredEngine())
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => Boolean(getSessionSnapshot().user))
  const [showEngineMenu, setShowEngineMenu] = useState(false)
  const [focused, setFocused] = useState(false)
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [selectedIdx, setSelectedIdx] = useState(-1)
  const [suggestions, setSuggestions] = useState<string[]>([])
  const [suggestionStatus, setSuggestionStatus] = useState<SuggestionStatus>('idle')
  const [recentSearches, setRecentSearches] = useState<string[]>(() => loadSearchHistory())
  const inputRef = useRef<HTMLInputElement>(null)
  const blurTimeoutRef = useRef<number | null>(null)
  const suggestionRequestRef = useRef(0)
  const suggestionCacheRef = useRef<Map<string, string[]>>(new Map())
  const suggestionListId = useId()
  const containerRef = useRef<HTMLDivElement>(null)
  const [portalContainer, setPortalContainer] = useState<HTMLDivElement | null>(null)
  const engineTouchedRef = useRef(false)

  const attachContainer = useCallback((node: HTMLDivElement | null) => {
    containerRef.current = node
    setPortalContainer(node)
  }, [])

  const activeEngine = isMounted ? engine : engines[0]

  const filteredRecentSearches = useMemo(() => {
    if (!isMounted) {
      return []
    }

    const keyword = query.trim().toLowerCase()
    if (!keyword) {
      return recentSearches.slice(0, 6)
    }

    return recentSearches
      .filter((item) => item.toLowerCase().includes(keyword))
      .slice(0, 4)
  }, [isMounted, query, recentSearches])

  const trimmedQuery = query.trim()
  const showEmptyRecent = focused && !trimmedQuery && filteredRecentSearches.length > 0 && !showEngineMenu
  const hasSuggestions = (showSuggestions && trimmedQuery.length > 0) || showEmptyRecent

  const activeOptionId = useMemo(() => {
    if (selectedIdx < 0 || !hasSuggestions) {
      return undefined
    }
    if (showEmptyRecent) {
      return `${suggestionListId}-history-${selectedIdx}`
    }
    if (suggestions.length > 0) {
      return `${suggestionListId}-suggestion-${selectedIdx}`
    }
    if (selectedIdx < filteredRecentSearches.length) {
      return `${suggestionListId}-history-${selectedIdx}`
    }
    return `${suggestionListId}-engine-${selectedIdx - filteredRecentSearches.length}`
  }, [filteredRecentSearches.length, hasSuggestions, selectedIdx, showEmptyRecent, suggestionListId, suggestions.length])

  // 键盘上下移动选中建议项时，自动滚入列表可视区
  useEffect(() => {
    if (!activeOptionId) {
      return
    }
    const element = document.getElementById(activeOptionId)
    element?.scrollIntoView({ block: 'nearest' })
  }, [activeOptionId])

  useEffect(() => {
    const unsubscribe = subscribeSession((snapshot) => {
      setIsAuthenticated(Boolean(snapshot.user))
    })

    return unsubscribe
  }, [])

  useEffect(() => {
    if (!isAuthenticated) {
      engineTouchedRef.current = false
      resetPreferenceTouchFlags()
      return
    }

    let cancelled = false

    void getMySettings()
      .then((settings) => {
        if (cancelled) {
          return
        }
        const remoteEngine = engines.find((item) => item.id === settings.defaultEngine)
        if (remoteEngine && !engineTouchedRef.current) {
          setEngine(remoteEngine)
        }
        applyRemotePreferences(settings.preferences)
      })
      .catch(() => {
        // 拉取失败时保持当前引擎
      })

    return () => {
      cancelled = true
    }
  }, [isAuthenticated])

  useEffect(() => {
    if (typeof window === 'undefined') {
      return
    }

    saveStoredEngine(engine.id)
  }, [engine.id])

  useEffect(() => {
    if (typeof window === 'undefined') {
      return
    }

    saveSearchHistory(recentSearches)
  }, [recentSearches])

  useEffect(() => {
    const onGlobalKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && showEngineMenu) {
        event.preventDefault()
        setShowEngineMenu(false)
        return
      }

      if (isTypingTarget(event.target)) {
        return
      }
      if (document.documentElement.classList.contains('secondary-page-open')) {
        return
      }

      const isFocusShortcut =
        event.key === '/' || ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k')

      if (!isFocusShortcut) {
        return
      }

      event.preventDefault()
      inputRef.current?.focus()
      setFocused(true)
      if (query.trim()) {
        setShowSuggestions(true)
      }
    }

    window.addEventListener('keydown', onGlobalKeyDown)
    return () => {
      window.removeEventListener('keydown', onGlobalKeyDown)
      if (blurTimeoutRef.current !== null) {
        window.clearTimeout(blurTimeoutRef.current)
      }
    }
  }, [query, showEngineMenu])

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (containerRef.current?.contains(event.target as Node)) {
        return
      }

      if (blurTimeoutRef.current !== null) {
        window.clearTimeout(blurTimeoutRef.current)
        blurTimeoutRef.current = null
      }

      inputRef.current?.blur()
      setFocused(false)
      setShowSuggestions(false)
      setSelectedIdx(-1)
      setShowEngineMenu(false)
    }

    window.addEventListener('pointerdown', onPointerDown)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
    }
  }, [])

  useEffect(() => {
    const text = query.trim()

    if (!text) {
      suggestionRequestRef.current += 1
      queueMicrotask(() => {
        setSuggestions([])
        setSuggestionStatus('idle')
        setShowSuggestions(false)
        setSelectedIdx(-1)
      })
      return
    }

    const requestId = suggestionRequestRef.current + 1
    suggestionRequestRef.current = requestId
    const cacheKey = `${engine.id}:${text.toLowerCase()}`
    const cached = suggestionCacheRef.current.get(cacheKey)

    if (cached) {
      queueMicrotask(() => {
        setSuggestions(cached)
        setSuggestionStatus('ready')
        setShowSuggestions(true)
        setSelectedIdx(-1)
      })
      return
    }

    const timeoutId = window.setTimeout(async () => {
      setSuggestionStatus('loading')
      const result = await getSuggestions(text, engine.id)

      if (suggestionRequestRef.current !== requestId) {
        return
      }

      if (suggestionCacheRef.current.size >= 100) {
        const oldestKey = suggestionCacheRef.current.keys().next().value
        if (oldestKey !== undefined) {
          suggestionCacheRef.current.delete(oldestKey)
        }
      }
      suggestionCacheRef.current.set(cacheKey, result)
      setSuggestions(result)
      setSuggestionStatus('ready')
      setShowSuggestions(true)
      setSelectedIdx(-1)
    }, 180)

    return () => {
      window.clearTimeout(timeoutId)
    }
  }, [engine.id, query])

  useEffect(() => {
    setSearchUiState({ query, showSuggestions: hasSuggestions })
  }, [query, hasSuggestions])

  useEffect(() => {
    return () => {
      setSearchUiState({ query: '', showSuggestions: false })
    }
  }, [])

  const pushSearchHistory = (term: string) => {
    setRecentSearches((prev) => {
      const normalized = term.trim()
      if (!normalized) {
        return prev
      }

      const next = [normalized, ...prev.filter((item) => item !== normalized)]
      return next.slice(0, MAX_SEARCH_HISTORY)
    })
  }

  const removeSearchHistoryItem = (term: string) => {
    setRecentSearches((prev) => prev.filter((item) => item !== term))
    setSelectedIdx(-1)
  }

  const clearSearchHistory = () => {
    setRecentSearches([])
    setSelectedIdx(-1)
  }

  const handleSearch = (q: string = query, e: SearchEngine = activeEngine) => {
    const text = q.trim()
    if (!text) return

    pushSearchHistory(text)
    openExternalLink(`${e.url}${encodeURIComponent(text)}`)
    setShowSuggestions(false)
    setFocused(false)
    setSelectedIdx(-1)
    inputRef.current?.blur()
  }

  const onKey = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) {
      return
    }

    if (event.key === 'Enter') {
      event.preventDefault()

      if (hasSuggestions && selectedIdx >= 0) {
        if (showEmptyRecent) {
          const item = filteredRecentSearches[selectedIdx]
          if (item) {
            handleSearch(item)
          }
        } else if (suggestions.length > 0) {
          const item = suggestions[selectedIdx]
          if (item) {
            handleSearch(item)
          }
        } else if (selectedIdx < filteredRecentSearches.length) {
          const item = filteredRecentSearches[selectedIdx]
          if (item) {
            handleSearch(item)
          }
        } else {
          const fallbackEngine = FALLBACK_ENGINES[selectedIdx - filteredRecentSearches.length]
          if (fallbackEngine) {
            handleSearch(query, fallbackEngine)
          }
        }
      } else {
        handleSearch()
      }
      return
    }

    if (event.key === 'Escape') {
      setShowSuggestions(false)
      setFocused(false)
      setSelectedIdx(-1)
      inputRef.current?.blur()
      return
    }

    if (!hasSuggestions) return

    const maxIdx = showEmptyRecent
      ? filteredRecentSearches.length - 1
      : suggestions.length > 0
        ? suggestions.length - 1
        : filteredRecentSearches.length + FALLBACK_ENGINES.length - 1

    if (maxIdx < 0) return

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setSelectedIdx((prev) => (prev < maxIdx ? prev + 1 : 0))
      return
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault()
      setSelectedIdx((prev) => (prev > 0 ? prev - 1 : -1))
    }
  }

  const highlight = (text: string): string | ReactNode[] => {
    const q = query.trim()
    if (!q) return text

    const escapedQuery = escapeRegExp(q)
    const parts = text.split(new RegExp(`(${escapedQuery})`, 'gi'))

    return parts.map((part, index) =>
      part.toLowerCase() === q.toLowerCase() ? (
        <b key={`${part}-${index}`} className="font-semibold text-white">
          {part}
        </b>
      ) : (
        part
      ),
    )
  }

  return (
    <>
      {(focused || hasSuggestions || showEngineMenu) && (
        <div
          className="overlay-blur-mask pointer-events-none fixed inset-0 z-20 backdrop-blur-md [-webkit-backdrop-filter:blur(12px)]"
          aria-hidden="true"
        />
      )}

      {/* 搜索岛外层定位容器 */}
      <div
        ref={attachContainer}
        data-search-bar="true"
        suppressHydrationWarning
        className="relative z-30 mb-[5vh] sm:mb-[6vh] w-full max-w-[740px]"
      >
        {/* 永久占位容器：严格对齐各断点真实尺寸，展开建议时下方组件零跳动 */}
        <div
          className="invisible pointer-events-none select-none border border-transparent p-1.5 sm:p-2"
          aria-hidden="true"
        >
          <div className="flex items-stretch gap-2 p-1 sm:gap-3 sm:p-1.5">
            <div className="h-12 w-[64px] shrink-0 sm:h-14 sm:w-[168px]" />
            <div className="h-12 flex-1 sm:h-14" />
            <div className="h-12 w-12 shrink-0 sm:h-14 sm:w-14" />
          </div>
          <div className="hidden px-5 pb-1 text-[11px] leading-normal sm:block">
            按 <kbd className="rounded px-1.5 py-0.5">/</kbd> 或
            <kbd className="ml-1 rounded px-1.5 py-0.5">Ctrl/Cmd + K</kbd> 快速搜索
          </div>
        </div>

        {/* 真实一体化毛玻璃卡片：绝对定位于顶部，展开时向下流体延展 */}
        <div
          className={cn(
            'cards absolute top-0 right-0 left-0 z-40 w-full rounded-[26px] border border-white/16 p-1.5 shadow-[0_12px_40px_rgba(0,0,0,0.35)] transition-[border-color,box-shadow,background-color] duration-200 sm:rounded-[30px] sm:p-2 [--card-hover-scale:1] [--card-active-scale:1]',
            (focused || hasSuggestions) && 'border-white/28 shadow-[0_24px_60px_rgba(0,0,0,0.5)]',
          )}
        >
          <div className="flex items-center gap-2 p-1 sm:gap-3 sm:p-1.5">
            <SearchEngineSelect
              engine={activeEngine}
              engines={engines}
              showEngineMenu={showEngineMenu}
              portalContainer={portalContainer}
              onClose={() => setShowEngineMenu(false)}
              onToggle={() => {
                setShowEngineMenu((prev) => {
                  const next = !prev
                  if (next) {
                    setShowSuggestions(false)
                  }
                  return next
                })
              }}
              onSelect={(item) => {
                engineTouchedRef.current = true
                setEngine(item)
                setShowEngineMenu(false)
                inputRef.current?.focus()
                if (isAuthenticated) {
                  void updateMySettings({ defaultEngine: item.id }).catch(() => {
                    // Ignore when remote sync fails.
                  })
                }
              }}
            />

            <input
              ref={inputRef}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                setSelectedIdx(-1)
              }}
              onFocus={() => {
                setShowEngineMenu(false)
                if (blurTimeoutRef.current !== null) {
                  window.clearTimeout(blurTimeoutRef.current)
                  blurTimeoutRef.current = null
                }
                setFocused(true)
                if (query.trim()) {
                  setShowSuggestions(true)
                }
              }}
              onBlur={() => {
                blurTimeoutRef.current = window.setTimeout(() => {
                  setFocused(false)
                  blurTimeoutRef.current = null
                }, 160)
              }}
              onKeyDown={onKey}
              placeholder={`使用 ${activeEngine.name} 搜索...`}
              className="h-12 min-w-0 flex-1 border-none bg-transparent px-2 text-base leading-none text-white tracking-wide outline-none placeholder:text-white/48 sm:h-14 sm:px-3.5 sm:text-lg"
              role="combobox"
              aria-label="搜索输入框"
              aria-autocomplete="list"
              aria-expanded={hasSuggestions}
              aria-controls={suggestionListId}
              aria-activedescendant={activeOptionId}
            />

            {query.length > 0 && (
              <button
                type="button"
                aria-label="清空搜索内容"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  setQuery('')
                  setSelectedIdx(-1)
                  inputRef.current?.focus()
                }}
                className="focus-ring flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-white/55 transition-colors hover:bg-white/12 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            )}

            <button
              type="button"
              className="group/search focus-ring flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-[20px] bg-white/95 text-black shadow-lg transition-all duration-200 hover:scale-105 hover:bg-white active:scale-95 sm:h-14 sm:w-14 sm:rounded-[24px]"
              onClick={() => handleSearch()}
              aria-label="搜索"
            >
              <Search className="h-5 w-5 stroke-[2.3] transition-transform duration-200 group-hover/search:scale-105 sm:h-[22px] sm:w-[22px]" />
            </button>
          </div>

          <div className="hidden px-5 pb-1 text-[11px] tracking-[0.06em] text-white/55 sm:block">
            按 <kbd className="rounded bg-white/14 px-1.5 py-0.5 font-mono text-[10px] text-white/80">/</kbd> 或
            <kbd className="ml-1 rounded bg-white/14 px-1.5 py-0.5 font-mono text-[10px] text-white/80">Ctrl/Cmd + K</kbd>{' '}
            快速搜索
          </div>

          <div className={cn('search-expand-wrapper', hasSuggestions && 'is-expanded')}>
            <div className="search-expand-inner">
              <SuggestionsPanel
                query={query}
                emptyRecentOnly={showEmptyRecent}
                suggestionListId={suggestionListId}
                suggestionStatus={suggestionStatus}
                suggestions={suggestions}
                selectedIdx={selectedIdx}
                setSelectedIdx={setSelectedIdx}
                filteredRecentSearches={filteredRecentSearches}
                fallbackEngines={FALLBACK_ENGINES}
                onSearch={handleSearch}
                onRemoveHistory={removeSearchHistoryItem}
                onClearHistory={clearSearchHistory}
                highlight={highlight}
              />
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
