import { SignInCallback } from '@/features/home/components/SignInCallback'

export const metadata = {
  title: '正在登录…',
}

export default function CallbackPage() {
  return (
    <div className="bg-[#050510] min-h-screen">
      <SignInCallback />
    </div>
  )
}
