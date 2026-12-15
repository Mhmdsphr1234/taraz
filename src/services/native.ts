// Native shells (Android via Capacitor, Windows via Electron) load the same built web app from local files.
// Builds made with `npm run build:native` set VITE_TARGET=native: no service worker, no PWA install UI.
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { closeTopLayer } from '../lib/layers';

export const NATIVE_BUILD = import.meta.env.VITE_TARGET === 'native';
export const isCapacitor = (): boolean => Capacitor.isNativePlatform();
export const isElectron = (): boolean => typeof navigator !== 'undefined' && /\bElectron\//.test(navigator.userAgent);
/** True when running inside the Android or Windows app (not a browser tab). */
export const isNativeApp = (): boolean => isCapacitor() || isElectron();

/** Match the Android system bar icons to the app theme (light icons on the dark #070c18 background). */
export async function setNativeTheme(dark: boolean): Promise<void> {
  if (!isCapacitor()) return;
  try {
    await SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light });
  } catch {
    /* older shell: ignore */
  }
}

/**
 * Android hardware/gesture back: close an open picker (select/date menu) first, then an open sheet, then go back through visited pages,
 * then return to the dashboard, and only exit the app from the dashboard.
 */
export async function initNativeBack(): Promise<void> {
  if (!isCapacitor()) return;
  const { App } = await import('@capacitor/app');
  await App.addListener('backButton', ({ canGoBack }) => {
    if (closeTopLayer()) return;
    if (document.querySelector('[role="dialog"]')) {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      return;
    }
    const page = window.location.hash.replace(/^#\/?/, '').split('?')[0];
    const onDashboard = page === '' || page === 'dashboard';
    if (onDashboard) {
      App.exitApp();
    } else if (canGoBack) {
      window.history.back();
    } else {
      window.location.hash = '#/dashboard';
    }
  });
}
