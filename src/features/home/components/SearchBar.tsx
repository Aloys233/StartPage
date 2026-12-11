"use client"

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { Search, X } from 'lucide-react'
import { useSessionSnapshot } from '@/api/useSession'
import { getMySettings, updateMySettings } from '@/api/settings'
import { getSuggestions } from '@/api/suggestions'
import { cn } from '@/lib/utils'
import { useIsMounted } from '@/lib/useIsMounted'
import { MAX_SEARCH_HISTORY } from '@/features/home/constants'
import { engines, FALLBACK_ENGINES } from '@/features/home/engines'
import { SearchEngineSelect } from '@/features/home/components/SearchEngineSelect'
import { SuggestionsPanel } from '@/features/home/components/SuggestionsPanel'
import { escapeRegExp, isTypingTarget } from '@/features/home/shortcuts'
import { applyRemotePreferences, resetPreferenceTouchFlags } from '@/features/home/settingsSync'
import { loadSearchHistory, loadStoredEngine, saveSearchHistory, saveStoredEngine } from '@/features/home/storage'
import { setSearchOverlayActive } from '@/features/home/searchUiState'
import type { SearchEngine, SuggestionStatus } from '@/features/home/types'
import { openExternalLink } from '@/features/home/url'

export function SearchBar() {
  const isMounted = useIsMounted()
  const { isAuthenticated } = useSessionSnapshot()
  const [query, setQuery] = useState('')
  const [engine, setEngine] = useState<SearchEngine>(() => loadStoredEngine())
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
  const queryRef = useRef(query)
  const showEngineMenuRef = useRef(showEngineMenu)
  const suggestionListId = useId()
  const containerRef = useRef<HTMLDivElement>(null)
  const [portalContainer, setPortalContainer] = useState<HTMLDivElement | null>(null)
  const engineTouchedRef = useRef(false)

  useEffect(() => {
    queryRef.current = query
  }, [query])

  useEffect(() => {
    showEngineMenuRef.current = showEngineMenu
  }, [showEngineMenu])

  const attachContainer = useCallback((node: HTMLDivElement | null) => {
    containerRef.current = node
    setPortalContainer(node)
  }, [])

  const activeEngine = isMounted ? engine : engines[0]
  const trimmedQuery = query.trim()

  const highlightRegex = useMemo(() => {
    if (!trimmedQuery) {
      return null
    }
    return new RegExp(`(${escapeRegExp(trimmedQuery)})`, 'gi')
  }, [trimmedQuery])

  const filteredRecentSearches = useMemo(() => {
    if (!isMounted) {
      return []
    }

    const keyword = trimmedQuery.toLowerCase()
    if (!keyword) {
      return recentSearches.slice(0, 6)
    }

    return recentSearches
      .filter((item) => item.toLowerCase().includes(keyword))
      .slice(0, 4)
  }, [isMounted, trimmedQuery, recentSearches])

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
          saveStoredEngine(remoteEngine.id)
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

  // 全局快捷键仅注册一次，通过 ref 读取最新状态，避免每次按键反复解绑/重绑
  useEffect(() => {
    const onGlobalKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && showEngineMenuRef.current) {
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
      if (queryRef.current.trim()) {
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
  }, [])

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

  // 仅在有查询词且未命中本地缓存时发起异步防抖请求
  useEffect(() => {
    if (!trimmedQuery) {
      return
    }

    const cacheKey = `${engine.id}:${trimmedQuery.toLowerCase()}`
    if (suggestionCacheRef.current.has(cacheKey)) {
      return
    }

    const requestId = suggestionRequestRef.current + 1
    suggestionRequestRef.current = requestId

    const timeoutId = window.setTimeout(async () => {
      setSuggestionStatus('loading')
      const result = await getSuggestions(trimmedQuery, engine.id)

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
  }, [engine.id, trimmedQuery])

  // 只要搜索遮罩激活（聚焦、建议展开或引擎菜单展开），就同步禁止底层快捷方式交互
  const overlayActive = focused || hasSuggestions || showEngineMenu
  useEffect(() => {
    setSearchOverlayActive(overlayActive)
  }, [overlayActive])

  useEffect(() => {
    return () => {
      setSearchOverlayActive(false)
    }
  }, [])

  const syncQuerySuggestions = (nextQuery: string, targetEngineId: string) => {
    const nextTrimmed = nextQuery.trim()
    if (!nextTrimmed) {
      suggestionRequestRef.current += 1
      setSuggestions([])
      setSuggestionStatus('idle')
      setShowSuggestions(false)
      setSelectedIdx(-1)
      return
    }

    const cached = suggestionCacheRef.current.get(`${targetEngineId}:${nextTrimmed.toLowerCase()}`)
    if (cached) {
      suggestionRequestRef.current += 1
      setSuggestions(cached)
      setSuggestionStatus('ready')
      setShowSuggestions(true)
      setSelectedIdx(-1)
    }
  }

  const pushSearchHistory = (term: string) => {
    const normalized = term.trim()
    if (!normalized) {
      return
    }
    setRecentSearches((prev) => {
      const next = [normalized, ...prev.filter((item) => item !== normalized)].slice(0, MAX_SEARCH_HISTORY)
      saveSearchHistory(next)
      return next
    })
  }

  const removeSearchHistoryItem = (term: string) => {
    setRecentSearches((prev) => {
      const next = prev.filter((item) => item !== term)
      saveSearchHistory(next)
      return next
    })
    setSelectedIdx(-1)
  }

  const clearSearchHistory = () => {
    setRecentSearches([])
    saveSearchHistory([])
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

  return (
    <>
      {overlayActive && (
        <div
          className="overlay-blur-mask fixed inset-0 z-20 cursor-default backdrop-blur-md [-webkit-backdrop-filter:blur(12px)]"
          aria-hidden="true"
          onClick={() => {
            inputRef.current?.blur()
            setFocused(false)
            setShowSuggestions(false)
            setSelectedIdx(-1)
            setShowEngineMenu(false)
          }}
        />
      )}

      {/* 搜索岛外层定位容器 */}
      <div
        ref={attachContainer}
        data-search-bar="true"
        suppressHydrationWarning
        className="relative z-30 mb-[5.5vh] sm:mb-[6.5vh] w-full max-w-[700px]"
      >
        {/* 永久占位容器：严格对齐搜索岛对称药丸尺寸，展开建议时下方组件零跳动 */}
        <div
          className="invisible pointer-events-none select-none border border-transparent p-1.5 sm:p-2"
          aria-hidden="true"
        >
          <div className="flex items-stretch gap-2 p-1 sm:gap-3 sm:p-1.5">
            <div className="h-12 w-[64px] shrink-0 sm:h-14 sm:w-[164px]" />
            <div className="h-12 flex-1 sm:h-14" />
            <div className="h-12 w-12 shrink-0 sm:h-14 sm:w-14" />
          </div>
        </div>

        {/* 真实一体化毛玻璃卡片：纯粹对称的悬浮胶囊，展开时向下流体延展 */}
        <div
          className={cn(
            'cards absolute top-0 right-0 left-0 z-40 w-full rounded-[32px] border border-white/18 p-1.5 shadow-[0_16px_44px_rgba(0,0,0,0.38)] transition-[border-color,box-shadow,background-color] duration-200 focus-within:border-white/36 focus-within:ring-2 focus-within:ring-white/22 sm:rounded-[36px] sm:p-2 [--card-hover-scale:1] [--card-active-scale:1]',
            (focused || hasSuggestions) && 'border-white/32 shadow-[0_24px_64px_rgba(0,0,0,0.54)]',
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
                saveStoredEngine(item.id)
                syncQuerySuggestions(query, item.id)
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
              type="search"
              name="q"
              autoComplete="off"
              spellCheck={false}
              value={query}
              onChange={(event) => {
                const nextValue = event.target.value
                setQuery(nextValue)
                setSelectedIdx(-1)
                syncQuerySuggestions(nextValue, activeEngine.id)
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
              placeholder={`使用 ${activeEngine.name} 搜索…`}
              className="h-12 min-w-0 flex-1 border-none bg-transparent px-2 text-base leading-none text-white tracking-wide outline-none placeholder:text-white/55 sm:h-14 sm:px-3.5 sm:text-lg [&::-webkit-search-cancel-button]:hidden"
              role="combobox"
              aria-label="搜索输入框"
              aria-autocomplete="list"
              aria-expanded={hasSuggestions}
              aria-controls={suggestionListId}
              aria-activedescendant={activeOptionId}
            />

            {query.length > 0 ? (
              <button
                type="button"
                aria-label="清空搜索内容"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  setQuery('')
                  syncQuerySuggestions('', activeEngine.id)
                  inputRef.current?.focus()
                }}
                className="focus-ring flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-white/65 transition-colors duration-150 hover:bg-white/12 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : (
              !focused && (
                <kbd
                  aria-hidden="true"
                  title="按 / 或 Ctrl/Cmd + K 快速搜索"
                  className="hidden h-7 min-w-7 shrink-0 items-center justify-center rounded-lg border border-white/14 bg-white/[0.06] px-2 text-[13px] font-medium text-white/55 select-none sm:inline-flex"
                >
                  /
                </kbd>
              )
            )}

            <button
              type="button"
              className={cn(
                'group/search focus-ring flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-[transform,background-color,border-color,color,box-shadow] duration-200 hover:scale-105 active:scale-95 sm:h-14 sm:w-14',
                trimmedQuery.length > 0 || focused
                  ? 'border-transparent bg-white/92 text-[#0b0e18] shadow-[0_6px_22px_rgba(255,255,255,0.2)] hover:bg-white'
                  : 'border-white/22 bg-white/14 text-white/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] hover:border-white/36 hover:bg-white/22 hover:text-white',
              )}
              onClick={() => handleSearch()}
              aria-label="搜索"
            >
              <Search
                aria-hidden="true"
                className="h-5 w-5 stroke-[2.2] transition-transform duration-200 group-hover/search:scale-105 sm:h-[21px] sm:w-[21px]"
              />
            </button>
          </div>

          <div className={cn('search-expand-wrapper', hasSuggestions && 'is-expanded')}>
            <div className="search-expand-inner">
              <SuggestionsPanel
                mode={showEmptyRecent ? 'recent' : 'suggestions'}
                query={query}
                trimmedQuery={trimmedQuery}
                highlightRegex={highlightRegex}
                suggestionListId={suggestionListId}
                suggestionStatus={suggestionStatus}
                suggestions={suggestions}
                selectedIdx={selectedIdx}
                onSelectIndex={setSelectedIdx}
                filteredRecentSearches={filteredRecentSearches}
                fallbackEngines={FALLBACK_ENGINES}
                onSearch={handleSearch}
                onRemoveHistory={removeSearchHistoryItem}
                onClearHistory={clearSearchHistory}
              />
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
