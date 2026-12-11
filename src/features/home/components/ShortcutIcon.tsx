'use client'

import { useState } from 'react'
import type { ReactElement } from 'react'
import { SiBilibili, SiGithub, SiOpenai, SiV2Ex, SiYoutube } from 'react-icons/si'
import { getHostname } from '@/features/home/url'

interface ShortcutIconProps {
  title: string
  /** 用于兜底匹配品牌图标的链接；仅靠标题匹配会漏掉中英文混排的命名 */
  url?: string
  /** 预取/预计算的图标地址（favicon）。为空或加载失败时回退到首字母徽章。 */
  icon?: string
}

const BRANDS: Array<{ keywords: string[]; element: ReactElement }> = [
  { keywords: ['github'], element: <SiGithub className="h-7 w-7" aria-hidden="true" /> },
  { keywords: ['bilibili'], element: <SiBilibili className="h-7 w-7" aria-hidden="true" /> },
  { keywords: ['youtube'], element: <SiYoutube className="h-7 w-7" aria-hidden="true" /> },
  { keywords: ['chatgpt', 'openai'], element: <SiOpenai className="h-7 w-7" aria-hidden="true" /> },
  { keywords: ['v2ex'], element: <SiV2Ex className="h-7 w-7" aria-hidden="true" /> },
]

// 克制、低饱和度的玻璃渐变调色盘，供无图标时生成高辨识度首字母徽章
const MONOGRAM_PALETTES = [
  'from-sky-400/35 to-blue-600/35 text-sky-100 border-sky-300/25',
  'from-indigo-400/35 to-violet-600/35 text-indigo-100 border-indigo-300/25',
  'from-emerald-400/35 to-teal-600/35 text-emerald-100 border-emerald-300/25',
  'from-amber-400/35 to-orange-600/35 text-amber-100 border-amber-300/25',
  'from-rose-400/35 to-pink-600/35 text-rose-100 border-rose-300/25',
  'from-cyan-400/35 to-slate-600/35 text-cyan-100 border-cyan-300/25',
]

const resolveBrandIcon = (title: string, url?: string): ReactElement | null => {
  const haystack = `${title} ${url ? getHostname(url) : ''}`.toLowerCase()
  return BRANDS.find((brand) => brand.keywords.some((keyword) => haystack.includes(keyword)))?.element ?? null
}

const getMonogram = (title: string, url?: string): { glyph: string; palette: string } => {
  const cleanTitle = title.trim()
  const host = url ? getHostname(url).replace(/^www\./, '') : ''
  const source = cleanTitle || host || '?'
  const firstChar = Array.from(source)[0] ?? '?'
  const glyph = /[a-z]/i.test(firstChar) ? firstChar.toUpperCase() : firstChar

  let hash = 0
  for (const ch of (host || source).toLowerCase()) {
    hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  }
  const palette = MONOGRAM_PALETTES[hash % MONOGRAM_PALETTES.length]
  return { glyph, palette }
}

/**
 * 快捷方式图标：品牌图标优先，其次是 favicon，最后回退到站点首字母彩色徽章。
 */
export function ShortcutIcon({ title, url, icon }: ShortcutIconProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)

  const brandIcon = resolveBrandIcon(title, url)
  if (brandIcon) {
    return brandIcon
  }

  if (icon && icon !== failedSrc) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={icon}
        alt=""
        width={28}
        height={28}
        loading="lazy"
        decoding="async"
        onError={() => setFailedSrc(icon)}
        className="h-7 w-7 rounded-md object-contain opacity-95"
      />
    )
  }

  const { glyph, palette } = getMonogram(title, url)
  return (
    <span
      aria-hidden="true"
      className={`flex h-9 w-9 items-center justify-center rounded-xl border bg-gradient-to-br text-base font-semibold tracking-tight select-none ${palette}`}
    >
      {glyph}
    </span>
  )
}
