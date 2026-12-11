'use client'

import { useEffect, useMemo, useState } from 'react'
import { TimeHeader, TimeHeaderSkeleton } from '@/features/home/components/TimeHeader'
import { useIsMounted } from '@/lib/useIsMounted'

// 复用 Intl.DateTimeFormat 实例，月日与星期之间加入中点分隔提升呼吸感
const zhMonthDayFormatter = new Intl.DateTimeFormat('zh-CN', {
  month: 'long',
  day: 'numeric',
})
const zhWeekdayFormatter = new Intl.DateTimeFormat('zh-CN', {
  weekday: 'long',
})

export function TimeClock() {
  const isMounted = useIsMounted()
  const [time, setTime] = useState<Date>(() => new Date())

  useEffect(() => {
    let timerId: number

    // 对齐到整秒边界刷新，避免 setInterval 累积漂移
    const tick = () => {
      const now = new Date()
      setTime(now)
      timerId = window.setTimeout(tick, 1000 - now.getMilliseconds())
    }

    timerId = window.setTimeout(tick, 1000 - new Date().getMilliseconds())

    return () => {
      window.clearTimeout(timerId)
    }
  }, [])

  // 仅在日期变化时重新格式化日期字符串
  const year = time.getFullYear()
  const month = time.getMonth()
  const day = time.getDate()
  const dateStr = useMemo(() => {
    const d = new Date(year, month, day)
    return `${zhMonthDayFormatter.format(d)} · ${zhWeekdayFormatter.format(d)}`
  }, [year, month, day])

  if (!isMounted) {
    return (
      <div className="flex flex-col items-center">
        <TimeHeaderSkeleton />
      </div>
    )
  }

  const hour = String(time.getHours()).padStart(2, '0')
  const minute = String(time.getMinutes()).padStart(2, '0')
  const second = String(time.getSeconds()).padStart(2, '0')

  return (
    <div suppressHydrationWarning className="flex flex-col items-center">
      <TimeHeader hour={hour} minute={minute} second={second} dateStr={dateStr} />
    </div>
  )
}
