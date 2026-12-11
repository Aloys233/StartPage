const trimTrailingSlash = (value: string) => value.replace(/\/+$/, '')

/**
 * 后端 API 源（Go 服务，见 backend/）。
 * 前端所有 /api/* 请求都直连此处，不再依赖同源反向代理。
 */
export const API_BASE_URL = trimTrailingSlash(
  process.env.NEXT_PUBLIC_API_BASE_URL ?? 'https://start-api.aloys233.top',
)

/**
 * Logto 资源指示符，即后端校验的 JWT audience。
 * 必须与后端 .env 的 LOGTO_AUDIENCE 保持一致，否则接口一律 401。
 */
export const LOGTO_RESOURCE = process.env.NEXT_PUBLIC_LOGTO_RESOURCE ?? API_BASE_URL

export const LOGTO_ENDPOINT = process.env.NEXT_PUBLIC_LOGTO_ENDPOINT ?? 'https://auth.aloys233.top/'

export const LOGTO_APP_ID = process.env.NEXT_PUBLIC_LOGTO_APP_ID ?? '1qeu84y9ylavx1i7k6bgt'

export const ACCOUNT_CENTER_URL = trimTrailingSlash(
  process.env.NEXT_PUBLIC_ACCOUNT_CENTER_URL ?? 'https://accounts.aloys233.top',
)

export const WALLPAPER_API_BASE_URL = trimTrailingSlash(
  process.env.NEXT_PUBLIC_WALLPAPER_API_BASE_URL ?? 'https://api.aloys23.link',
)

export const ANALYTICS_SCRIPT_URL =
  process.env.NEXT_PUBLIC_ANALYTICS_SCRIPT_URL ?? 'https://tongji.aloys233.top/analytics.js'

export const ANALYTICS_WEBSITE_ID =
  process.env.NEXT_PUBLIC_ANALYTICS_WEBSITE_ID ?? '3be7e1b3-88bd-4a'
