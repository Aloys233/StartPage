"use client"

import type { ReactNode } from 'react'
import { Clock, Search, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { SearchEngine, SuggestionStatus } from '../types'

interface SuggestionsPanelProps {
  query: string
  emptyRecentOnly?: boolean
  suggestionListId: string
  suggestionStatus: SuggestionStatus
  suggestions: string[]
  selectedIdx: number
  setSelectedIdx: (index: number) => void
  filteredRecentSearches: string[]
  fallbackEngines: SearchEngine[]
  onSearch: (query: string, engine?: SearchEngine) => void
  onRemoveHistory: (term: string) => void
  onClearHistory: () => void
  highlight: (text: string) => string | ReactNode[]
}

export function SuggestionsPanel({
  query,
  emptyRecentOnly = false,
  suggestionListId,
  suggestionStatus,
  suggestions,
  selectedIdx,
  setSelectedIdx,
  filteredRecentSearches,
  fallbackEngines,
  onSearch,
  onRemoveHistory,
  onClearHistory,
  highlight,
}: SuggestionsPanelProps) {
  return (
    <div className="overflow-hidden">
      <div className="mx-3 my-1 border-t border-white/10" />

      <div
        id={suggestionListId}
        role="listbox"
        aria-label="搜索建议"
        className="max-h-[38vh] overflow-y-auto px-1.5 pt-1 pb-2 sm:px-2"
      >
        {emptyRecentOnly ? (
          <div className="space-y-0.5 p-0.5">
            <div className="flex items-center justify-between px-4 py-2 text-[11px] font-medium tracking-[0.12em] text-white/55">
              <span>最近搜索</span>
              <button
                type="button"
                onMouseDown={(event) => {
                  event.preventDefault()
                  onClearHistory()
                }}
                className="cursor-pointer rounded-md px-1.5 py-0.5 text-[11px] text-white/55 transition-colors hover:bg-white/10 hover:text-white"
              >
                清空
              </button>
            </div>
            {filteredRecentSearches.map((item, index) => (
              <div
                key={`${item}-${index}`}
                id={`${suggestionListId}-history-${index}`}
                role="option"
                aria-selected={selectedIdx === index}
                className={cn(
                  'group/item flex cursor-pointer items-center gap-3 rounded-2xl px-4 py-2.5 transition-all duration-150 hover:bg-white/12',
                  selectedIdx === index && 'bg-white/18',
                )}
                onMouseDown={(event) => {
                  event.preventDefault()
                  onSearch(item)
                }}
                onMouseEnter={() => setSelectedIdx(index)}
              >
                <Clock className="h-4 w-4 shrink-0 text-white/45 group-hover/item:text-white/75" />
                <span className="flex-1 truncate text-[15px] text-white/80 group-hover/item:text-white">
                  {item}
                </span>
                <button
                  type="button"
                  aria-label={`移除历史记录 ${item}`}
                  onMouseDown={(event) => {
                    event.preventDefault()
                    event.stopPropagation()
                    onRemoveHistory(item)
                  }}
                  className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-white/40 opacity-0 transition-all hover:bg-white/15 hover:text-white group-hover/item:opacity-100 [@media(hover:none)]:opacity-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <>
            {suggestionStatus === 'loading' && suggestions.length === 0 && (
              <div className="px-4 py-3 text-xs tracking-wider text-white/60">正在加载建议...</div>
            )}

            {suggestions.length > 0 ? (
              <div className="space-y-0.5">
                {suggestions.map((item, index) => (
                  <div
                    key={`${item}-${index}`}
                    id={`${suggestionListId}-suggestion-${index}`}
                    role="option"
                    aria-selected={selectedIdx === index}
                    className={cn(
                      'group/item flex cursor-pointer items-center gap-3.5 rounded-2xl px-4 py-2.5 transition-all duration-150 hover:bg-white/12 sm:px-5 sm:py-3',
                      selectedIdx === index && 'bg-white/18',
                    )}
                    onMouseDown={(event) => {
                      event.preventDefault()
                      onSearch(item)
                    }}
                    onMouseEnter={() => setSelectedIdx(index)}
                  >
                    <Search className="h-4 w-4 shrink-0 text-white/40 group-hover/item:text-white/75" />
                    <span className="flex-1 truncate text-[15px] tracking-wide text-white/75 group-hover/item:text-white sm:text-base">
                      {highlight(item)}
                    </span>
                  </div>
                ))}
              </div>
            ) : suggestionStatus !== 'loading' ? (
              <div className="space-y-0.5 p-0.5">
                {filteredRecentSearches.length > 0 && (
                  <>
                    <div className="flex items-center justify-between px-4 py-2 text-[11px] font-medium tracking-[0.12em] text-white/55">
                      <span>最近搜索</span>
                      <button
                        type="button"
                        onMouseDown={(event) => {
                          event.preventDefault()
                          onClearHistory()
                        }}
                        className="cursor-pointer rounded-md px-1.5 py-0.5 text-[11px] text-white/55 transition-colors hover:bg-white/10 hover:text-white"
                      >
                        清空
                      </button>
                    </div>
                    {filteredRecentSearches.map((item, index) => (
                      <div
                        key={`${item}-${index}`}
                        id={`${suggestionListId}-history-${index}`}
                        role="option"
                        aria-selected={selectedIdx === index}
                        className={cn(
                          'group/item flex cursor-pointer items-center gap-3 rounded-2xl px-4 py-2.5 transition-all duration-150 hover:bg-white/12',
                          selectedIdx === index && 'bg-white/18',
                        )}
                        onMouseDown={(event) => {
                          event.preventDefault()
                          onSearch(item)
                        }}
                        onMouseEnter={() => setSelectedIdx(index)}
                      >
                        <Clock className="h-4 w-4 shrink-0 text-white/45 group-hover/item:text-white/75" />
                        <span className="flex-1 truncate text-[15px] text-white/80 group-hover/item:text-white">
                          {highlight(item)}
                        </span>
                        <button
                          type="button"
                          aria-label={`移除历史记录 ${item}`}
                          onMouseDown={(event) => {
                            event.preventDefault()
                            event.stopPropagation()
                            onRemoveHistory(item)
                          }}
                          className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-white/40 opacity-0 transition-all hover:bg-white/15 hover:text-white group-hover/item:opacity-100 [@media(hover:none)]:opacity-100"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                    <div className="mx-3 my-1.5 border-t border-white/10" />
                  </>
                )}

                <div className="px-4 py-2 text-[11px] font-medium tracking-[0.12em] text-white/55">
                  使用其他引擎搜索
                </div>
                {fallbackEngines.map((item, index) => {
                  const ItemIcon = item.icon
                  const optionIndex = filteredRecentSearches.length + index
                  return (
                    <div
                      key={item.id}
                      id={`${suggestionListId}-engine-${index}`}
                      role="option"
                      aria-selected={selectedIdx === optionIndex}
                      className={cn(
                        'flex cursor-pointer items-center gap-3.5 rounded-2xl px-4 py-2.5 transition-all duration-150 hover:bg-white/12',
                        selectedIdx === optionIndex && 'bg-white/18',
                      )}
                      onMouseDown={(event) => {
                        event.preventDefault()
                        onSearch(query, item)
                      }}
                      onMouseEnter={() => setSelectedIdx(optionIndex)}
                    >
                      <span className="text-lg opacity-85" style={{ color: item.color }}>
                        <ItemIcon />
                      </span>
                      <span className="text-[15px] text-white/80">使用 {item.name} 搜索</span>
                    </div>
                  )
                })}
              </div>
            ) : null}
          </>
        )}
      </div>
    </div>
  )
}
