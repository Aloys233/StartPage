"use client"

import { useHandleSignInCallback } from '@logto/react';
import { useCallback, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';

export function SignInCallback() {
  const router = useRouter();
  const redirectedRef = useRef(false);

  const navigateHome = useCallback(() => {
    if (redirectedRef.current) {
      return;
    }
    redirectedRef.current = true;
    router.replace('/');
  }, [router]);

  const { isLoading, isAuthenticated, error } = useHandleSignInCallback(() => {
    navigateHome();
  });

  useEffect(() => {
    if (error || isAuthenticated) {
      const timer = setTimeout(navigateHome, 1500);
      return () => clearTimeout(timer);
    }
  }, [error, isAuthenticated, navigateHome]);

  if (error) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center text-white p-4">
        <div className="text-red-300 mb-2 font-medium">登录验证失败</div>
        <div className="text-sm text-white/65">正在返回首页...</div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center text-white">
      <div className="animate-pulse text-base font-medium tracking-[0.16em] text-white/85">
        {isLoading ? '正在验证登录状态...' : '正在跳转...'}
      </div>
    </div>
  );
}
