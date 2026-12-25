import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Preferences } from '@capacitor/preferences';

export const native = Capacitor.isNativePlatform();
const KEY = 'hivehold.save';

/** Native builds use iOS preferences, which the system never clears. Browsers use localStorage. */
export async function loadText(): Promise<string | null> {
  try {
    return native ? (await Preferences.get({ key: KEY })).value : localStorage.getItem(KEY);
  } catch { return null; }
}
export function saveText(value: string) {
  try {
    if (native) void Preferences.set({ key: KEY, value }); else localStorage.setItem(KEY, value);
  } catch { /* Storage can be blocked in a private window. The game still plays. */ }
}

export type Buzz = 'tap' | 'thud' | 'fail';
export const haptics = { on: true };
export function buzz(kind: Buzz) {
  if (!native || !haptics.on) return;
  void (kind === 'fail' ? Haptics.notification({ type: NotificationType.Error })
    : Haptics.impact({ style: kind === 'thud' ? ImpactStyle.Medium : ImpactStyle.Light })).catch(() => {});
}

export function onLeave(fn: () => void) {
  document.addEventListener('visibilitychange', () => { if (document.hidden) fn(); });
  if (native) void App.addListener('pause', fn);
}
