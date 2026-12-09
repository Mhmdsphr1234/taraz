import { useCallback, useEffect, useState } from 'react';

export const PAGES = ['dashboard', 'accounts', 'transactions', 'budgets', 'goals', 'recurring', 'calendar', 'reports', 'categories', 'settings', 'backup', 'sync', 'about'] as const;
export type Page = (typeof PAGES)[number];

export interface Route {
  page: Page;
  params: Record<string, string>;
}

function parse(): Route {
  const h = window.location.hash.replace(/^#\/?/, '');
  const [path, qs] = h.split('?');
  const page = (PAGES as readonly string[]).includes(path) ? (path as Page) : 'dashboard';
  const params: Record<string, string> = {};
  new URLSearchParams(qs ?? '').forEach((v, k) => { params[k] = v; });
  return { page, params };
}

export function useRoute(): [Route, (path: string, params?: Record<string, string>) => void] {
  const [route, setRoute] = useState<Route>(parse);
  useEffect(() => {
    const on = () => setRoute(parse());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const navigate = useCallback((path: string, params?: Record<string, string>) => {
    const qs = params && Object.keys(params).length ? '?' + new URLSearchParams(params).toString() : '';
    const next = `#/${path}${qs}`;
    if (window.location.hash !== next) window.location.hash = next;
    else setRoute(parse());
  }, []);
  return [route, navigate];
}
