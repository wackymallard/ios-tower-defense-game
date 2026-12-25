import { MAPS } from '../src/core/map';
import { newSave } from '../src/core/save';
import { career, playRun, type Style } from './bot';

for (const map of MAPS) {
  const first = Array.from({ length: 12 }, (_, i) => playRun(newSave(), 'casual', i + 1, map).level).sort((a, b) => a - b);
  console.log(`${map.name.padEnd(15)} with no upgrades, a casual player falls on level ${first[0]} to ${first.at(-1)}`);
}
for (const style of ['casual', 'planner'] as Style[]) {
  console.log(`\n${style} player, always on the newest map\n run  map             level  minutes  jelly`);
  let last = '';
  career(style, 24, newSave()).forEach((r, i) => {
    if (r.map !== last || (i + 1) % 5 === 0) console.log(`${String(i + 1).padStart(4)}  ${r.map.padEnd(15)}${String(r.level).padStart(6)}${r.minutes.toFixed(1).padStart(9)}${String(r.jelly).padStart(7)}`);
    last = r.map;
  });
}
