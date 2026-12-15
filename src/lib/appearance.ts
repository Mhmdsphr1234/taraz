// Appearance helpers (1.5.0): accent migration and the «bubble» style of floating controls.
// Pure functions so the fallback rules are unit-tested; the DOM probe lives in readBubbleEnv().
import type { Settings } from './types';

export const BUBBLE_STYLES = ['solid', 'blur', 'glass'] as const;
export type BubbleStyle = (typeof BUBBLE_STYLES)[number];
export const DEFAULT_BUBBLE: BubbleStyle = 'glass';

export const ACCENTS = ['emerald', 'purple', 'orange'] as const;
export type Accent = (typeof ACCENTS)[number];

export interface BubbleEnv {
  /** CSS backdrop-filter (or -webkit-backdrop-filter) works */
  backdrop: boolean;
  /** prefers-reduced-transparency: reduce */
  reducedTransparency: boolean;
  /** prefers-reduced-motion: reduce */
  reducedMotion: boolean;
  /** navigator.deviceMemory in GB (Chromium only) */
  deviceMemory?: number;
  /** navigator.hardwareConcurrency */
  cores?: number;
}

export type BubbleFallback = 'reduced-transparency' | 'unsupported' | 'low-end' | 'reduced-motion';

export interface BubbleLook {
  /** look applied to <html data-bubble> */
  look: BubbleStyle;
  /** whether backdrop-filter may be used (<html data-backdrop="on">) */
  backdrop: boolean;
  /** why the chosen style was toned down on this device (null = shown as chosen) */
  fallback: BubbleFallback | null;
}

export function isLowEndDevice(env: Pick<BubbleEnv, 'deviceMemory' | 'cores'>): boolean {
  const mem = env.deviceMemory;
  const cores = env.cores;
  return (typeof mem === 'number' && mem > 0 && mem <= 3) || (typeof cores === 'number' && cores > 0 && cores <= 4);
}

export function normalizeBubble(v: unknown): BubbleStyle {
  return (BUBBLE_STYLES as readonly unknown[]).includes(v) ? (v as BubbleStyle) : DEFAULT_BUBBLE;
}

/**
 * Decide what the device actually shows for the chosen style.
 * - «مات» (solid) is always shown as is.
 * - «شیشه‌ای» (glass, the default) never uses backdrop-filter: its rim, highlight, inner glow and sheen are static
 *   gradients, so it costs about as much as solid on any device. Only reduce-transparency turns it solid.
 * - «شفاف و بلر» (blur) is the only style that blurs (opt-in, small floating elements only). Without backdrop-filter
 *   support, on a low-end device, with reduce-motion or reduce-transparency it falls back to solid.
 */
export function resolveBubble(pref: unknown, env: BubbleEnv): BubbleLook {
  const style = normalizeBubble(pref);
  if (style === 'solid') return { look: 'solid', backdrop: false, fallback: null };
  if (env.reducedTransparency) return { look: 'solid', backdrop: false, fallback: 'reduced-transparency' };
  if (style === 'glass') return { look: 'glass', backdrop: false, fallback: null };
  const fallback: BubbleFallback | null = !env.backdrop ? 'unsupported' : isLowEndDevice(env) ? 'low-end' : env.reducedMotion ? 'reduced-motion' : null;
  return fallback ? { look: 'solid', backdrop: false, fallback } : { look: 'blur', backdrop: true, fallback: null };
}

/** Probe the current browser. Safe outside the browser (tests/SSR): reports a capable device without blur support. */
export function readBubbleEnv(): BubbleEnv {
  if (typeof window === 'undefined') return { backdrop: false, reducedTransparency: false, reducedMotion: false };
  const mq = (q: string) => !!window.matchMedia?.(q).matches;
  const supports = (p: string, v: string) => typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports(p, v);
  const nav = navigator as Navigator & { deviceMemory?: number };
  return {
    backdrop: supports('backdrop-filter', 'blur(2px)') || supports('-webkit-backdrop-filter', 'blur(2px)'),
    reducedTransparency: mq('(prefers-reduced-transparency: reduce)'),
    reducedMotion: mq('(prefers-reduced-motion: reduce)'),
    deviceMemory: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : undefined,
    cores: typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : undefined
  };
}

/**
 * Stored settings → valid settings. Additive and forgiving: unknown accent/bubble values fall back to the defaults.
 * Settings written before 1.5.0 have no `bubbleStyle`; their accent 'purple' was the old default, so it moves to the
 * new default 'emerald' (an explicit 'orange' is kept). The same applies to settings inside old backups.
 */
export function migrateAppearance<T extends Partial<Settings>>(raw: T): T {
  const out = { ...raw } as T & Record<string, unknown>;
  const legacy = !('bubbleStyle' in raw);
  if (legacy && out.accent === 'purple') out.accent = 'emerald';
  if ('accent' in out && !(ACCENTS as readonly unknown[]).includes(out.accent)) out.accent = 'emerald';
  if ('bubbleStyle' in out) out.bubbleStyle = normalizeBubble(out.bubbleStyle);
  return out;
}
