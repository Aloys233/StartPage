"use client"

import { ShortcutIcon } from '@/features/home/components/ShortcutIcon'
import type { SecondaryShortcutCategory } from '@/features/home/secondaryShortcuts'
import { buildFaviconUrl, getHostname, normalizeUrl } from '@/features/home/url'

interface SecondaryCategoryPageProps {
  category: SecondaryShortcutCategory
  shouldRender: boolean
}

export function SecondaryCategoryPage({ category, shouldRender }: SecondaryCategoryPageProps) {
  return (
    <section
      data-deck-page="true"
      className="h-full w-full shrink-0 overflow-y-auto overscroll-contain px-5 pt-5 pb-8 sm:px-7 sm:pt-6"
    >
      <header className="mb-4 px-1">
        <h3 className="text-base font-medium tracking-wide text-white sm:text-lg">{category.name}</h3>
        <p className="mt-0.5 text-xs text-white/65 sm:text-sm">{category.description}</p>
      </header>

      {shouldRender ? (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3 lg:grid-cols-4">
          {category.items.map((shortcut) => {
            const safeHref = normalizeUrl(shortcut.url) ?? '#'
            return (
              <a
                key={`${category.id}:${shortcut.title}`}
                href={safeHref}
                target="_blank"
                rel="noopener noreferrer"
                className="surface-subtle focus-ring group block cursor-pointer rounded-2xl p-3.5 text-left text-white active:scale-[0.98]"
                title={getHostname(shortcut.url)}
              >
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-black/25 text-white">
                    <ShortcutIcon
                      title={shortcut.title}
                      url={shortcut.url}
                      icon={buildFaviconUrl(shortcut.url)}
                    />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <p className="truncate text-sm font-medium text-white/95 group-hover:text-white">
                      {shortcut.title}
                    </p>
                    <p className="truncate text-xs text-white/60">{getHostname(shortcut.url)}</p>
                    {shortcut.note ? (
                      <p className="line-clamp-1 text-xs text-white/65">{shortcut.note}</p>
                    ) : null}
                  </div>
                </div>
              </a>
            )
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3 lg:grid-cols-4" aria-hidden="true">
          {category.items.map((shortcut) => (
            <div
              key={`${category.id}:${shortcut.title}:placeholder`}
              className="h-[74px] rounded-2xl border border-white/8 bg-white/[0.03]"
            />
          ))}
        </div>
      )}
    </section>
  )
}
