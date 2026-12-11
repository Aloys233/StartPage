import { AuthMenu } from '@/features/home/components/AuthMenu'
import { SearchBar } from '@/features/home/components/SearchBar'
import { SecondaryPage } from '@/features/home/components/SecondaryPage'
import { ShortcutsSection } from '@/features/home/components/ShortcutsSection'
import { SyncStatusBar } from '@/features/home/components/SyncStatusBar'
import { TimeClock } from '@/features/home/components/TimeClock'
import { Background } from '@/components/Background'

export default function HomePage() {
  return (
    <div className="relative min-h-dvh overflow-x-hidden selection:bg-white/30">
      {/* 键盘无障碍跳转链接 */}
      <a
        href="#home-main-layer"
        className="focus-ring sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-full focus:bg-black/85 focus:px-4 focus:py-2 focus:text-sm focus:text-white"
      >
        跳至主内容
      </a>

      {/* 动态高清壁纸与保护遮罩（固定视口，页面滚动时背景保持静止） */}
      <Background />

      {/* 全站唯一的右上角账户入口，置于二级抽屉遮罩之上，避免重复挂载 */}
      <div className="fixed top-[max(1rem,env(safe-area-inset-top))] right-[max(1rem,env(safe-area-inset-right))] z-50 sm:top-[max(1.5rem,env(safe-area-inset-top))] sm:right-[max(1.5rem,env(safe-area-inset-right))]">
        <AuthMenu />
      </div>

      {/* 主界面内容：同层级处于壁纸上方，无任何阻断 backdrop-filter 的滤镜或隔离层 */}
      <main
        id="home-main-layer"
        className="relative z-10 flex min-h-dvh flex-col items-center px-4 pt-20 pb-24 sm:px-6 sm:pt-[9vh]"
      >
        <h1 className="sr-only">起始页</h1>
        <TimeClock />
        <SearchBar />
        <ShortcutsSection />
      </main>

      {/* 二级桌面抽屉组件 */}
      <SecondaryPage />

      {/* 底部统一状态与操作反馈条 */}
      <SyncStatusBar />
    </div>
  )
}
