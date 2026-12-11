"use client"

import { Clock, Search, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { SearchEngine, SuggestionStatus } from '../types'

interface HighlightedTextProps {
  text: string
  query: string
  regex: RegExp | null
}

function HighlightedText({ text, query, regex }: HighlightedTextProps) {
  if (!regex || !query) {
    return text
  }
  const lowerQuery = query.toLowerCase()
  const parts = text.split(regex)
  return (
    <>
      {parts.map((part, index) =>
        part.toLowerCase() === lowerQuery ? (
          <b key={`${index}-${part}`} className="font-semibold text-white">
            {part}
          </b>
        ) : (
          part
        ),
      )}
    </>
  )
}

interface RecentSearchListProps {
  items: string[]
  suggestionListId: string
  selectedIdx: number
  query: string
  highlightRegex: RegExp | null
  onSelectIndex: (index: number) => void
  onSearch: (term: string) => void
  onRemoveHistory: (term: string) => void
  onClearHistory: () => void
}

function RecentSearchList({
  items,
  suggestionListId,
  selectedIdx,
  query,
  highlightRegex,
  onSelectIndex,
  onSearch,
  onRemoveHistory,
  onClearHistory,
}: RecentSearchListProps) {
  return (
    <>
      <div className="flex items-center justify-between px-4 py-2 text-xs font-medium tracking-wide text-white/65">
        <span>最近搜索</span>
        <button
          type="button"
          onMouseDown={(event) => event.preventDefault()}
          onClick={onClearHistory}
          className="focus-ring cursor-pointer rounded-md px-1.5 py-0.5 text-xs text-white/65 transition-colors duration-150 hover:bg-white/10 hover:text-white"
        >
          清空
        </button>
      </div>
      {items.map((item, index) => (
        <div
          key={`${item}-${index}`}
          id={`${suggestionListId}-history-${index}`}
          role="option"
          aria-selected={selectedIdx === index}
          className={cn(
            'group/item flex cursor-pointer items-center gap-3 rounded-2xl px-4 py-2.5 transition-colors duration-150 hover:bg-white/12',
            selectedIdx === index && 'bg-white/18',
          )}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onSearch(item)}
          onMouseEnter={() => onSelectIndex(index)}
        >
          <Clock className="h-4 w-4 shrink-0 text-white/50 group-hover/item:text-white/80" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate text-[15px] text-white/85 group-hover/item:text-white">
            <HighlightedText text={item} query={query} regex={highlightRegex} />
          </span>
          <button
            type="button"
            aria-label={`移除历史记录 ${item}`}
            onMouseDown={(event) => {
              event.preventDefault()
              event.stopPropagation()
            }}
            onClick={(event) => {
              event.stopPropagation()
              onRemoveHistory(item)
            }}
            className="focus-ring flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-white/50 opacity-0 transition-[opacity,background-color,color] duration-150 hover:bg-white/15 hover:text-white group-hover/item:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ))}
    </>
  )
}

interface SuggestionsPanelProps {
  mode: 'recent' | 'suggestions'
  query: string
  trimmedQuery: string
  highlightRegex: RegExp | null
  suggestionListId: string
  suggestionStatus: SuggestionStatus
  suggestions: string[]
  selectedIdx: number
  onSelectIndex: (index: number) => void
  filteredRecentSearches: string[]
  fallbackEngines: SearchEngine[]
  onSearch: (query: string, engine?: SearchEngine) => void
  onRemoveHistory: (term: string) => void
  onClearHistory: () => void
}

export function SuggestionsPanel({
  mode,
  query,
  trimmedQuery,
  highlightRegex,
  suggestionListId,
  suggestionStatus,
  suggestions,
  selectedIdx,
  onSelectIndex,
  filteredRecentSearches,
  fallbackEngines,
  onSearch,
  onRemoveHistory,
  onClearHistory,
}: SuggestionsPanelProps) {
  return (
    <div className="overflow-hidden">
      <div className="mx-3 my-1 border-t border-white/10" />

      <div
        id={suggestionListId}
        role="listbox"
        aria-label="搜索建议"
        className="max-h-[38vh] overflow-y-auto overscroll-contain px-1.5 pt-1 pb-2 sm:px-2"
      >
        {mode === 'recent' ? (
          <div className="space-y-0.5 p-0.5">
            <RecentSearchList
              items={filteredRecentSearches}
              suggestionListId={suggestionListId}
              selectedIdx={selectedIdx}
              query=""
              highlightRegex={null}
              onSelectIndex={onSelectIndex}
              onSearch={onSearch}
              onRemoveHistory={onRemoveHistory}
              onClearHistory={onClearHistory}
            />
          </div>
        ) : (
          <>
            {suggestionStatus === 'loading' && suggestions.length === 0 && (
              <div className="px-4 py-3 text-xs tracking-wide text-white/70" aria-live="polite">
                正在加载建议…
              </div>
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
                      'group/item flex cursor-pointer items-center gap-3.5 rounded-2xl px-4 py-2.5 transition-colors duration-150 hover:bg-white/12 sm:px-5 sm:py-3',
                      selectedIdx === index && 'bg-white/18',
                    )}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => onSearch(item)}
                    onMouseEnter={() => onSelectIndex(index)}
                  >
                    <Search
                      className="h-4 w-4 shrink-0 text-white/45 group-hover/item:text-white/80"
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1 truncate text-[15px] tracking-wide text-white/80 group-hover/item:text-white sm:text-base">
                      <HighlightedText text={item} query={trimmedQuery} regex={highlightRegex} />
                    </span>
                  </div>
                ))}
              </div>
            ) : suggestionStatus !== 'loading' ? (
              <div className="space-y-0.5 p-0.5">
                {filteredRecentSearches.length > 0 && (
                  <>
                    <RecentSearchList
                      items={filteredRecentSearches}
                      suggestionListId={suggestionListId}
                      selectedIdx={selectedIdx}
                      query={trimmedQuery}
                      highlightRegex={highlightRegex}
                      onSelectIndex={onSelectIndex}
                      onSearch={onSearch}
                      onRemoveHistory={onRemoveHistory}
                      onClearHistory={onClearHistory}
                    />
                    <div className="mx-3 my-1.5 border-t border-white/10" />
                  </>
                )}

                <div className="px-4 py-2 text-xs font-medium tracking-wide text-white/65">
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
                        'flex cursor-pointer items-center gap-3.5 rounded-2xl px-4 py-2.5 transition-colors duration-150 hover:bg-white/12',
                        selectedIdx === optionIndex && 'bg-white/18',
                      )}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => onSearch(query, item)}
                      onMouseEnter={() => onSelectIndex(optionIndex)}
                    >
                      <span className="text-lg opacity-85" style={{ color: item.color }} aria-hidden="true">
                        <ItemIcon />
                      </span>
                      <span className="text-[15px] text-white/85">
                        使用 <span translate="no">{item.name}</span> 搜索
                      </span>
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
