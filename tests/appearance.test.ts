import { describe, expect, it } from 'vitest';
import { freshDb } from './helpers';
import { exportBackup, getSettings, importBackup, saveAccount, updateSettings, DEFAULT_SETTINGS } from '../src/db/repo';
import { isLowEndDevice, migrateAppearance, normalizeBubble, resolveBubble, type BubbleEnv } from '../src/lib/appearance';

const CAPABLE: BubbleEnv = { backdrop: true, reducedTransparency: false, reducedMotion: false, deviceMemory: 8, cores: 8 };

describe('bubble style resolution (1.5.0)', () => {
  it('defaults to glass and never blurs in glass or solid', () => {
    expect(DEFAULT_SETTINGS.bubbleStyle).toBe('glass');
    expect(resolveBubble('glass', CAPABLE)).toEqual({ look: 'glass', backdrop: false, fallback: null });
    expect(resolveBubble('solid', CAPABLE)).toEqual({ look: 'solid', backdrop: false, fallback: null });
    // glass is static paint, so a weak device or missing backdrop-filter changes nothing
    expect(resolveBubble('glass', { ...CAPABLE, backdrop: false, cores: 2, deviceMemory: 1, reducedMotion: true })).toEqual({ look: 'glass', backdrop: false, fallback: null });
  });
  it('uses backdrop-filter only for the blur style on a capable device', () => {
    expect(resolveBubble('blur', CAPABLE)).toEqual({ look: 'blur', backdrop: true, fallback: null });
  });
  it('falls back to solid and says why', () => {
    expect(resolveBubble('blur', { ...CAPABLE, backdrop: false })).toEqual({ look: 'solid', backdrop: false, fallback: 'unsupported' });
    expect(resolveBubble('blur', { ...CAPABLE, deviceMemory: 2 })).toMatchObject({ look: 'solid', backdrop: false, fallback: 'low-end' });
    expect(resolveBubble('blur', { ...CAPABLE, cores: 4 })).toMatchObject({ look: 'solid', fallback: 'low-end' });
    expect(resolveBubble('blur', { ...CAPABLE, reducedMotion: true })).toMatchObject({ look: 'solid', fallback: 'reduced-motion' });
    expect(resolveBubble('blur', { ...CAPABLE, reducedTransparency: true })).toMatchObject({ look: 'solid', fallback: 'reduced-transparency' });
    expect(resolveBubble('glass', { ...CAPABLE, reducedTransparency: true })).toEqual({ look: 'solid', backdrop: false, fallback: 'reduced-transparency' });
    // the user's own «مات» is never reported as a fallback
    expect(resolveBubble('solid', { ...CAPABLE, reducedTransparency: true, backdrop: false }).fallback).toBeNull();
  });
  it('treats unknown values as the default and detects low-end devices', () => {
    expect(normalizeBubble('liquid')).toBe('glass');
    expect(normalizeBubble(undefined)).toBe('glass');
    expect(resolveBubble(42, CAPABLE).look).toBe('glass');
    expect(isLowEndDevice({ deviceMemory: 3, cores: 8 })).toBe(true);
    expect(isLowEndDevice({ deviceMemory: 4, cores: 4 })).toBe(true);
    expect(isLowEndDevice({ deviceMemory: 4, cores: 6 })).toBe(false);
    expect(isLowEndDevice({})).toBe(false);
  });
});

describe('appearance settings migration and backups', () => {
  it('moves the old default accent to emerald once, keeps explicit choices', () => {
    expect(migrateAppearance({ accent: 'purple' }).accent).toBe('emerald');
    expect(migrateAppearance({ accent: 'orange' }).accent).toBe('orange');
    expect(migrateAppearance({ accent: 'purple', bubbleStyle: 'solid' })).toEqual({ accent: 'purple', bubbleStyle: 'solid' });
    expect(migrateAppearance({ accent: 'pink' as never, bubbleStyle: 'x' as never })).toEqual({ accent: 'emerald', bubbleStyle: 'glass' });
    expect(migrateAppearance({})).toEqual({});
  });
  it('reads pre-1.5 settings additively and persists the bubble style', async () => {
    const db = await freshDb();
    await db.meta.put({ key: 'settings', value: { ...DEFAULT_SETTINGS, accent: 'purple', bubbleStyle: undefined } });
    const raw = { ...(await db.meta.get('settings'))!.value as Record<string, unknown> };
    delete raw.bubbleStyle;
    await db.meta.put({ key: 'settings', value: raw });
    const s = await getSettings(db);
    expect(s.accent).toBe('emerald');
    expect(s.bubbleStyle).toBe('glass');
    await updateSettings(db, { accent: 'purple', bubbleStyle: 'solid' });
    expect(await getSettings(db)).toMatchObject({ accent: 'purple', bubbleStyle: 'solid' });
  });
  it('exports the bubble style and imports old backups without it', async () => {
    const db = await freshDb();
    await saveAccount(db, { name: 'A', openingBalance: 10 });
    await updateSettings(db, { bubbleStyle: 'blur' });
    const backup = JSON.parse(JSON.stringify(await exportBackup(db)));
    expect(backup.settings.bubbleStyle).toBe('blur');
    const db2 = await freshDb();
    await updateSettings(db2, { bubbleStyle: 'solid' });
    await importBackup(db2, backup);
    expect((await getSettings(db2)).bubbleStyle).toBe('blur');
    // a 1.4 backup: accent 'purple' (old default) and no bubbleStyle
    const old = structuredClone(backup);
    delete old.settings.bubbleStyle;
    old.settings.accent = 'purple';
    await importBackup(db2, old);
    expect(await getSettings(db2)).toMatchObject({ accent: 'emerald', bubbleStyle: 'blur' });
  });
});
