import { useCallback, useEffect, useState } from 'react';
import type { NavPageId } from '../types/friday';

export type AppRoute =
  | '/'
  | '/login'
  | '/signup'
  | '/app'
  | '/app/chat'
  | '/app/appointments'
  | '/app/history'
  | '/app/intelligence'
  | '/app/evolution'
  | '/app/knowledge'
  | '/app/settings';

const NAV_TO_ROUTE: Record<NavPageId, AppRoute> = {
  command: '/app',
  chat: '/app/chat',
  appointments: '/app/appointments',
  history: '/app/history',
  intelligence: '/app/intelligence',
  evolution: '/app/evolution',
  knowledge: '/app/knowledge',
  settings: '/app/settings',
};

const ROUTE_TO_NAV: Partial<Record<AppRoute, NavPageId>> = {
  '/app': 'command',
  '/app/chat': 'chat',
  '/app/appointments': 'appointments',
  '/app/history': 'history',
  '/app/intelligence': 'intelligence',
  '/app/evolution': 'evolution',
  '/app/knowledge': 'knowledge',
  '/app/settings': 'settings',
};

function normalizePath(raw: string): AppRoute {
  const clean = raw.replace(/\/+$/, '') || '/';
  if (
    clean === '/' ||
    clean === '/login' ||
    clean === '/signup' ||
    clean === '/app' ||
    clean === '/app/chat' ||
    clean === '/app/appointments' ||
    clean === '/app/history' ||
    clean === '/app/intelligence' ||
    clean === '/app/evolution' ||
    clean === '/app/knowledge' ||
    clean === '/app/settings'
  ) {
    return clean;
  }
  if (clean.startsWith('/app/')) {
    return '/app';
  }
  return '/';
}

export function isProtectedRoute(route: AppRoute): boolean {
  return route.startsWith('/app');
}

export function routeToNavPage(route: AppRoute): NavPageId {
  return ROUTE_TO_NAV[route] ?? 'command';
}

export function navPageToRoute(page: NavPageId): AppRoute {
  return NAV_TO_ROUTE[page];
}

export function useRouter() {
  const [route, setRoute] = useState<AppRoute>(() =>
    typeof window !== 'undefined'
      ? normalizePath(window.location.pathname)
      : '/',
  );

  useEffect(() => {
    const onPopState = () => {
      setRoute(normalizePath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((next: AppRoute, replace = false) => {
    const normalized = normalizePath(next);
    if (typeof window !== 'undefined') {
      const current = normalizePath(window.location.pathname);
      if (current !== normalized) {
        if (replace) {
          window.history.replaceState({}, '', normalized);
        } else {
          window.history.pushState({}, '', normalized);
        }
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
    setRoute(normalized);
  }, []);

  return { route, navigate };
}
