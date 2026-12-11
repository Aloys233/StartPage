import type { Metadata, Viewport } from 'next'
import { LogtoAuth } from '@/components/LogtoAuth'
import {
  ANALYTICS_SCRIPT_URL,
  ANALYTICS_WEBSITE_ID,
  API_BASE_URL,
  LOGTO_ENDPOINT,
  WALLPAPER_API_BASE_URL,
} from '@/lib/env'
import './globals.css'

export const metadata: Metadata = {
  title: '起始页',
  description: '极简克制的个人起始页',
  icons: {
    icon: '/favicon.svg',
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="zh-CN">
      <head>
        <link rel="preconnect" href={API_BASE_URL} crossOrigin="" />
        <link rel="preconnect" href={WALLPAPER_API_BASE_URL} crossOrigin="" />
        <link rel="dns-prefetch" href={LOGTO_ENDPOINT} />
        <link rel="dns-prefetch" href="https://img.aloys23.link" />
        <link rel="dns-prefetch" href="https://cn.bing.com" />
        {ANALYTICS_SCRIPT_URL && ANALYTICS_WEBSITE_ID ? (
          <script
            defer
            src={ANALYTICS_SCRIPT_URL}
            data-website-id={ANALYTICS_WEBSITE_ID}
          />
        ) : null}
      </head>
      <body className="bg-[#050510] text-white overflow-x-hidden selection:bg-white/30">
        {/* 全站唯一的 Logto Provider 与 MotionConfig 挂载点 */}
        <LogtoAuth>{children}</LogtoAuth>
      </body>
    </html>
  )
}
