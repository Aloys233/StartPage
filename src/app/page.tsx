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
      {/* 动态高清壁纸与保护遮罩（固定视口，页面滚动时背景保持静止） */}
      <Background />

      {/* 主界面内容：同层级处于壁纸上方，无任何阻断 backdrop-filter 的滤镜或隔离层 */}
      <main
        id="home-main-layer"
        className="relative z-10 flex min-h-dvh flex-col items-center px-4 pt-[7vh] pb-24 sm:px-6 sm:pt-[8vh]"
      >
        {/* 右上角常驻账户入口，与二级抽屉 authSlot 保持同一位置 */}
        <div className="absolute top-4 right-4 z-20 sm:top-6 sm:right-6">
          <AuthMenu />
        </div>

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
