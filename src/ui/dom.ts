type Child = Node | string | null | undefined | false;
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = String(v);
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v as EventListener);
    else if (v !== undefined && v !== false) e.setAttribute(k, v === true ? '' : String(v));
  }
  e.append(...kids.filter((k): k is Node | string => k !== null && k !== undefined && k !== false));
  return e;
}

const PATHS = {
  honey: '<path fill="#ffb52e" d="M12 2c4 6 7 9 7 13a7 7 0 0 1-14 0c0-4 3-7 7-13z"/><path fill="#ffe39a" d="M9 11c-1.500 2-2 3.200-2 4.500a4 4 0 0 0 2.200 3.500c-.8-2.500-.7-5-.2-8z"/>',
  jelly: '<path fill="#d957a8" d="M4 9h16l-1.600 10.500a2 2 0 0 1-2 1.500H7.600a2 2 0 0 1-2-1.500z"/><path fill="#f7a8d6" d="M6 11h3l.8 8H7.600z"/><path fill="#fff0cc" d="M4 5.500A1.500 1.500 0 0 1 5.500 4h13A1.500 1.500 0 0 1 20 5.500V9H4z"/>',
  heart: '<path fill="#ff7a5c" d="M12 21C5 15.500 2.500 12 2.500 8.300A5 5 0 0 1 12 6a5 5 0 0 1 9.500 2.300C21.500 12 19 15.500 12 21z"/>',
  pause: '<path fill="currentColor" d="M6 4h4.500v16H6zM13.500 4H18v16h-4.500z"/>',
  power: '<path fill="#e2476f" d="m12 1 2.600 6.200L21 4.800l-2.400 6.400L24 14l-6.200 1.800.7 6.700L13 18.500 8.500 23.500 7.500 17 1 17.500l4-5.300-4.500-4.700 6.700-.2z"/><circle cx="12.300" cy="12.700" r="3.200" fill="#fff0cc"/>',
  speed: '<path fill="none" stroke="#d9780b" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" d="m4 5 7 7-7 7M13 5l7 7-7 7"/>',
  range: '<circle cx="12" cy="12" r="9.500" fill="none" stroke="#3c7f78" stroke-width="2.800" stroke-dasharray="5 3.500"/><circle cx="12" cy="12" r="3.600" fill="#3c7f78"/>',
  walls: '<path fill="#8a5630" d="M2.500 22V8L6 3l3.500 5v14zM10 22V8l2-4 2 4v14zM14.500 22V8L18 3l3.500 5v14z"/><path fill="#5f3719" d="M1 11h22v3H1z"/>',
  repair: '<path fill="#5c9a3c" d="M9 2h6v7h7v6h-7v7H9v-7H2V9h7z"/>',
  guards: '<ellipse cx="9" cy="6.500" rx="6" ry="3.200" fill="#cfe6ea" transform="rotate(25 9 6.500)"/><ellipse cx="12" cy="14" rx="9" ry="6" fill="#ffb52e"/><path fill="#3a2315" d="M8 8.700h3v10.800H8zM13.500 8.300h3v11.200h-3z"/>',
  harvest: '<path fill="#c47a1b" d="M5 7h14l1.500 3v9a3 3 0 0 1-3 3h-11a3 3 0 0 1-3-3v-9z"/><path fill="#ffb52e" d="M5.500 11h13v7a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2z"/><path fill="#8a5630" d="M4 3h16v4H4z"/>',
  comb: '<path fill="#f0ae35" stroke="#c47a1b" stroke-width="1.500" d="m7 2 4 2.300v4.600L7 11.200 3 8.900V4.300zM17 2l4 2.300v4.600l-4 2.300-4-2.300V4.300zM12 11l4 2.300v4.600l-4 2.300-4-2.300v-4.600z"/>',
  crown: '<path fill="#ffb52e" stroke="#c47a1b" stroke-width="1.500" stroke-linejoin="round" d="M3 19 1.500 7l6 4.500L12 3l4.500 8.500 6-4.500L21 19z"/>',
  sound: '<path fill="currentColor" d="M3 9v6h4l6 5V4L7 9z"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M16 8.500a5 5 0 0 1 0 7M18.500 5.500a9 9 0 0 1 0 13"/>',
};
export type IconName = keyof typeof PATHS;
export function icon(name: IconName, size = 20) {
  const s = document.createElement('span');
  s.className = 'icon'; s.setAttribute('aria-hidden', 'true');
  s.innerHTML = `<svg viewBox="0 0 24 24" width="${size}" height="${size}">${PATHS[name]}</svg>`;
  return s;
}

export function short(n: number) {
  n = Math.floor(n);
  if (n < 10_000) return n.toLocaleString('en-US');
  const units = ['k', 'm', 'b', 't'];
  let i = -1, v = n;
  while (v >= 1000 && i < units.length - 1) { v /= 1000; i++; }
  return `${v < 100 ? v.toFixed(1) : Math.floor(v)}${units[i]}`;
}
/** One decimal while numbers are small enough for it to matter. */
export const stat = (n: number) => (n < 20 ? String(Math.round(n * 10) / 10) : short(Math.round(n)));
export const plural = (n: number, word: string) => `${n} ${n === 1 ? word.replace(/s$/, '') : word}`;
