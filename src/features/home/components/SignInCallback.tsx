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
        <div className="text-red-400 mb-2 font-medium">登录遇到了问题喵</div>
        <div className="text-sm opacity-60">正在为你跳转回主页...</div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center text-white">
      <div className="animate-pulse text-lg font-medium tracking-widest uppercase">
        {isLoading ? '正在验证会话中...' : '跳转中...'}
      </div>
    </div>
  );
}
