import type { SearchEngineId } from '@/features/home/types'

function jsonp<T>(url: string, callbackParam = 'cb', timeoutMs = 2000): Promise<T> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Window is not defined'))
  }

  return new Promise((resolve, reject) => {
    const callbackName = `__jsonp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    const win = window as unknown as Record<string, unknown>
    let isCleaned = false

    const script = document.createElement('script')
    const delimiter = url.includes('?') ? '&' : '?'
    script.src = `${url}${delimiter}${callbackParam}=${callbackName}`

    const cleanup = (keepNoopCallback = false) => {
      if (isCleaned) return
      isCleaned = true
      if (keepNoopCallback) {
        // 超时后若第三方脚本迟到执行回调，保留短期空函数吸收调用，防止抛出全局 TypeError
        win[callbackName] = () => {
          delete win[callbackName]
        }
        window.setTimeout(() => {
          delete win[callbackName]
        }, 30_000)
      } else {
        delete win[callbackName]
      }
      if (script.parentNode) {
        script.parentNode.removeChild(script)
      }
      clearTimeout(timer)
    }

    const timer = setTimeout(() => {
      cleanup(true)
      reject(new Error('JSONP timeout'))
    }, timeoutMs)

    win[callbackName] = (data: T) => {
      cleanup(false)
      resolve(data)
    }

    script.onerror = () => {
      cleanup(false)
      reject(new Error('JSONP load error'))
    }

    document.head.appendChild(script)
  })
}

export async function getSuggestions(query: string, engineId: SearchEngineId = 'google'): Promise<string[]> {
  const q = query.trim()
  if (!q) return []

  try {
    if (engineId === 'baidu') {
      interface BaiduResponse {
        s?: string[]
      }
      const data = await jsonp<BaiduResponse>(
        `https://suggestion.baidu.com/su?wd=${encodeURIComponent(q)}&p=3`,
        'cb',
      )
      if (Array.isArray(data?.s) && data.s.length > 0) {
        return data.s.slice(0, 8)
      }
    } else if (engineId === 'bing') {
      type BingResponse = [string, string[]]
      const data = await jsonp<BingResponse>(
        `https://api.bing.com/osjson.aspx?query=${encodeURIComponent(q)}&JsonType=callback`,
        'JsonCallback',
      )
      if (Array.isArray(data?.[1]) && data[1].length > 0) {
        return data[1].slice(0, 8)
      }
    } else {
      // 谷歌 / YouTube 等使用 Google Complete Suggest (JSONP)
      type GoogleResponse = [string, Array<[string, number, ...number[]] | string>]
      const client = engineId === 'youtube' ? 'youtube' : 'chrome'
      const ds = engineId === 'youtube' ? '&ds=yt' : ''
      const data = await jsonp<GoogleResponse>(
        `https://suggestqueries.google.com/complete/search?client=${client}&q=${encodeURIComponent(q)}${ds}`,
        'jsonp',
      )
      if (Array.isArray(data?.[1]) && data[1].length > 0) {
        const items = data[1]
          .map((item) => (Array.isArray(item) ? item[0] : item))
          .filter(Boolean)
        if (items.length > 0) {
          return items.slice(0, 8)
        }
      }
    }
  } catch (error) {
    // 用 warn 而非 debug：生产构建会移除 debug，而搜索建议失败（第三方 JSONP 被
    // 拦截/限流）是需要在线上看得见的问题 —— 此时下面返回的是本地拼接的兜底词。
    console.warn(`客户端直接请求搜索建议失败 (${engineId}):`, error)
  }

  // 兜底建议（本地拼接，并非真实搜索建议）
  return [q, `${q} tutorial`, `${q} github`, `${q} docs`]
}
