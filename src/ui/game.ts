import {
  ENEMIES, HIVE_ORDER, HIVE_TRACKS, HIVE, META, META_ORDER, POWER_PER_LEVEL, RANGE_PER_LEVEL, SLOW_PER_LEVEL, SPEED_PER_LEVEL,
  TOWERS, TOWER_ORDER, TRACKS, reviveCost, waveFor, type HiveTrack, type MetaTrack, type TowerType, type Track,
} from '../core/config';
import { MAPS, MEADOW, UNLOCK_LEVEL, mapById, type GameMap } from '../core/map';
import { bankRun, bestLevel, boostsFrom, buyMeta, mapOpen, metaCost, resetProgress, type RunResult, type Save } from '../core/save';
import { STEP, Sim, TARGETING, type Tower } from '../core/sim';
import { buzz, haptics, native, onLeave, saveText } from '../platform/device';
import type { Audio } from '../platform/sound';
import { CATALOG, bonusReady, claimBonus, grant, ownsSkin, type ProductId, type StoreProvider } from '../platform/store';
import { thumbnail } from '../render/ground';
import { Scene, type Pick } from '../render/scene';
import { SKINS, drawTower } from '../render/sprites';
import { el, icon, plural, short, stat, type IconName } from './dom';

const TRACK_KEYS: Track[] = ['power', 'speed', 'range'];
const AIM = { first: 'Front', strong: 'Strongest', near: 'Nearest' } as const;
const META_ICONS: Record<MetaTrack, IconName> = { stings: 'power', comb: 'comb', pantry: 'harvest', nectar: 'honey', favour: 'crown' };
const pct = (n: number) => `${Math.round(n * 100)}%`;

export class Game {
  private sim: Sim;
  private screen: 'home' | 'play' = 'home';
  private picked: Pick | null = null;
  private preview: number | null = null;
  private paused = false;
  private behind = 0;
  private last = performance.now();
  private refresh: (() => void)[] = [];
  private panelKey = '';
  private uiClock = 0;
  private before: { jelly: number; bests: Save['bests']; runs: number } | null = null;
  private result: RunResult | null = null;
  private autoWait = 0;
  private forSale: { id: ProductId; price: string }[] = [];
  private scene: Scene;

  private stage = el('canvas', { id: 'stage', role: 'img', 'aria-label': 'The garden. Bugs follow the paths to your hive.' });
  private levelText = el('b');
  private hpFill = el('i');
  private hpText = el('span');
  private honeyText = el('b');
  private hud = el('header', { class: 'hud' },
    el('div', { class: 'level' }, this.levelText),
    el('div', { class: 'hp', role: 'img', 'aria-label': 'Hive health' }, this.hpFill, icon('heart', 16), this.hpText),
    el('div', { class: 'purse' }, icon('honey', 20), this.honeyText),
    el('button', { class: 'round', id: 'pause', 'aria-label': 'Pause', onclick: () => this.pauseSheet() }, icon('pause', 18)));
  private title = el('div', { class: 'panel-title' });
  private cards = el('div', { class: 'cards' });
  private go = el('button', { class: 'go', id: 'go', onclick: () => this.startLevel() });
  private auto = el('button', { class: 'chip', id: 'auto', onclick: () => { this.save.settings.auto = !this.save.settings.auto; this.autoWait = 1; this.persist(); this.sync(); } }, 'Auto');
  private speed = el('button', { class: 'chip', id: 'speed', onclick: () => { this.save.settings.speed = (this.save.settings.speed % 3) + 1; this.persist(); this.sync(); } });
  private panel = el('section', { class: 'panel' }, this.title, this.cards, el('div', { class: 'actions' }, this.go, this.auto, this.speed));
  private home = el('main', { class: 'home' });
  private toast = el('div', { class: 'toast', role: 'status' });
  private sheetBox = el('div', { class: 'veil', hidden: true });

  constructor(private root: HTMLElement, private save: Save, private store: StoreProvider, private audio: Audio) {
    this.sim = new Sim(boostsFrom(save.meta));
    this.audio.on = save.settings.sound;
    haptics.on = save.settings.haptics;
    root.append(this.hud, el('div', { class: 'stage' }, this.stage, this.toast), this.panel, this.home, this.sheetBox);
    this.scene = new Scene(this.stage);
    new ResizeObserver(() => { this.scene.resize(); this.measure(); }).observe(this.stage);
    this.stage.addEventListener('pointerdown', (e) => this.tapField(e));
    addEventListener('pointerdown', () => this.audio.wake(), true);
    root.addEventListener('click', (e) => { if ((e.target as Element).closest('button:not([aria-disabled=true])')) buzz('tap'); }, true);
    addEventListener('keydown', (e) => {
      if (this.screen !== 'play' || !this.sheetBox.hidden || e.repeat) return;
      if (e.key === 'Escape') this.choose(null);
      if (e.key === ' ' && !(document.activeElement instanceof HTMLButtonElement)) { e.preventDefault(); this.startLevel(); }
    });
    onLeave(() => { if (this.screen === 'play' && this.sim.phase === 'wave' && this.sheetBox.hidden) this.pauseSheet(); this.audio.sleep(); });
    void store.products().then((p) => { this.forSale = p; if (this.screen === 'home') this.showHome(); }).catch(() => {});
    this.showHome();
    requestAnimationFrame(this.frame);
  }

  /** Between levels, remembers the run exactly as it stands, purchases included. */
  private keepRun() {
    if (this.screen !== 'play' || this.sim.phase !== 'build' || (this.sim.level === 1 && !this.sim.towers.length)) return;
    this.save.run = this.sim.snapshot();
    this.persist();
  }
  private persist() { saveText(JSON.stringify(this.save)); }

  // ---- loop ------------------------------------------------------------

  private frame = (now: number) => {
    requestAnimationFrame(this.frame);
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (this.screen === 'home') { this.scene.drawTitle(this.save.skin, dt, this.floor); return; }
    if (!this.paused) {
      this.behind += dt * this.save.settings.speed;
      while (this.behind >= STEP) { this.behind -= STEP; this.sim.step(); }
      for (const e of this.sim.events.splice(0)) this.handle(e);
      if (this.sim.phase === 'build' && this.save.settings.auto && this.sim.level > 1 && (this.autoWait -= dt) <= 0) this.startLevel();
    }
    this.scene.draw(this.sim, this.picked, this.save.skin, this.paused ? 0 : dt, this.preview);
    if ((this.uiClock += dt) > 0.1) { this.uiClock = 0; this.sync(); }
  };

  private handle(e: Sim['events'][number]) {
    this.scene.react(e);
    switch (e.t) {
      case 'shoot': this.audio.play(e.from); break;
      case 'hit': if (e.kind === 'blast') this.audio.play('boom'); break;
      case 'kill': this.audio.play('pop'); break;
      case 'leak': this.audio.play('leak'); buzz('thud'); break;
      case 'start': this.audio.play('start'); this.announce(e.level); break;
      case 'clear':
        this.audio.play('clear');
        this.autoWait = 2.5;
        this.keepRun();
        if (this.sim.level === UNLOCK_LEVEL + 1 && this.opens(this.save.bests)) this.say(`You opened a new map: ${this.opens(this.save.bests)!.name}. Try it on your next run.`);
        else if (this.sim.level === TOWERS.firefly.unlockLevel && bestLevel(this.save) < this.sim.level) this.say('Level 8 reached. You can now plant Fireflies.');
        else this.say(e.healed >= 1 ? `Level ${e.level} cleared. Hive repaired by ${Math.round(e.healed)}.` : `Level ${e.level} cleared.`);
        break;
      case 'over': this.audio.play('over'); buzz('fail'); this.lose(); break;
    }
  }

  private announce(level: number) {
    const boss = waveFor(level).some((g) => g.type === 'stag');
    this.say(boss ? 'A stag beetle is coming. It hits very hard.' : this.sim.map.news[level] ?? `Level ${level}`);
  }
  /** The map this run has just opened, going by the best levels from before the run. */
  private opens(bests: Save['bests']) {
    const { map, level } = this.sim;
    return level > UNLOCK_LEVEL && (bests[map.id] ?? 0) <= UNLOCK_LEVEL ? MAPS[MAPS.indexOf(map) + 1] : undefined;
  }
  private sayTimer = 0;
  private say(text: string) {
    this.toast.textContent = text; this.toast.classList.add('on');
    clearTimeout(this.sayTimer);
    this.sayTimer = window.setTimeout(() => this.toast.classList.remove('on'), 2600);
  }

  // ---- playing ---------------------------------------------------------

  /** Starts a new run, asking which map once there is a choice. */
  private newRun() { if (mapOpen(this.save, MAPS[1]!)) this.mapSheet(); else this.play(MEADOW); }

  /** Plays a fresh run on a map, or picks up the saved run. */
  private play(on: GameMap | 'saved') {
    if (on !== 'saved') this.save.run = null;
    this.sim = on === 'saved' && this.save.run ? Sim.restore(this.save.run) : new Sim(boostsFrom(this.save.meta), on === 'saved' ? MEADOW : on);
    this.save.map = this.sim.map.id;
    this.scene.open(this.sim.map);
    this.before = null; this.result = null;
    this.paused = false; this.behind = 0; this.autoWait = 3;
    this.toast.classList.remove('on');
    this.screen = 'play'; this.root.dataset.screen = 'play';
    this.closeSheet();
    this.choose(null);
    this.scene.resize();
    this.persist();
  }
  private startLevel() {
    if (this.paused || this.sim.phase !== 'build') return;
    this.keepRun();
    this.sim.startLevel();
    this.sync();
  }
  private tapField(e: PointerEvent) {
    if (this.screen !== 'play' || this.paused) return;
    const hit = this.scene.pick(e.clientX, e.clientY);
    const same = hit?.kind === 'pad' && this.picked?.kind === 'pad' && hit.pad === this.picked.pad;
    this.audio.play('tap');
    this.choose(same ? null : hit);
  }
  private choose(p: Pick | null) { this.picked = p; this.preview = null; this.panelKey = ''; this.sync(); }

  /** Spends honey and shows it worked, or explains why not. */
  private act(ok: boolean, sound: 'plant' | 'upgrade', at?: { x: number; y: number }) {
    if (!ok) { this.audio.play('tap'); this.say('Not enough honey yet.'); return; }
    this.audio.play(sound);
    if (at) this.scene.celebrate(at.x, at.y);
    this.keepRun();
    this.panelKey = '';
    this.sync();
  }

  // ---- bottom panel ----------------------------------------------------

  private sync() {
    const s = this.sim;
    if (this.screen !== 'play') return;
    this.levelText.textContent = `Level ${s.level}`;
    this.hpFill.style.transform = `scaleX(${Math.max(0, s.hp / s.maxHp)})`;
    this.hpFill.classList.toggle('low', s.hp / s.maxHp < 0.35);
    this.hpText.textContent = `${short(Math.ceil(s.hp))} / ${short(s.maxHp)}`;
    this.honeyText.textContent = short(s.honey);
    const pad = this.picked?.kind === 'pad' ? this.picked.pad : null;
    const tower = pad !== null ? s.towerAt(pad) : undefined;
    const key = pad === null ? 'hive' : tower ? `t${tower.id}` : s.padOpen(pad) ? `b${pad}` : `x${pad}`;
    if (key !== this.panelKey) {
      this.panelKey = key; this.refresh = []; this.cards.replaceChildren(); this.title.replaceChildren();
      if (tower) this.towerPanel(tower); else if (pad === null) this.hivePanel(); else if (s.padOpen(pad)) this.buildPanel(pad); else this.bramblePanel(pad);
    }
    for (const r of this.refresh) r();
    const wave = s.phase === 'wave';
    this.go.classList.toggle('busy', wave);
    this.go.setAttribute('aria-disabled', String(wave));
    const text = wave ? `${plural(s.enemiesLeft, 'bugs')} left` : `Start level ${s.level}`;
    const sub = wave ? '' : waveFor(s.level).map((g) => plural(g.count, ENEMIES[g.type].name)).join(', ');
    if (this.go.dataset.k !== text + sub) {
      this.go.dataset.k = text + sub;
      this.go.replaceChildren(el('b', {}, text), sub ? el('small', {}, sub) : '');
    }
    this.go.style.setProperty('--done', wave ? String(s.waveProgress) : '0');
    this.auto.setAttribute('aria-pressed', String(this.save.settings.auto));
    this.auto.setAttribute('aria-label', 'Start each level automatically');
    this.speed.textContent = `${this.save.settings.speed}×`;
    this.speed.setAttribute('aria-label', `Game speed ${this.save.settings.speed}. Tap to change.`);
  }

  private card(o: { id: string; art: Node; name: string; note: () => string; cost: () => number | null; tap: () => void; level?: () => number }) {
    const note = el('small'), cost = el('span', { class: 'cost' }), level = el('em');
    const b = el('button', { class: 'card', id: o.id, onclick: o.tap }, level, el('span', { class: 'art' }, o.art), el('b', {}, o.name), note, cost);
    let k = '';
    this.refresh.push(() => {
      const c = o.cost(), can = c !== null && this.sim.honey >= c, n = o.note(), l = o.level?.() ?? 0, key = `${c}|${can}|${n}|${l}`;
      if (key === k) return;
      k = key;
      note.textContent = n;
      level.textContent = l ? String(l) : ''; level.hidden = !l;
      b.setAttribute('aria-disabled', String(!can));
      cost.replaceChildren(...(c === null ? ['Max'] : [icon('honey', 14), short(c)]));
    });
    this.cards.append(b);
  }

  private hivePanel() {
    const s = this.sim;
    this.title.append(el('b', {}, 'Your hive'), el('span', {}, s.towers.length ? 'Tap a defender to upgrade it' : 'Tap a mound of earth to plant a defender'));
    const next: Record<HiveTrack, () => string> = {
      walls: () => `${short(s.maxHp)} → ${short(Math.round(s.maxHp * HIVE.wallsPerLevel))}`,
      repair: () => `${pct(s.repairShare)} → ${pct(s.repairShare + HIVE.repairPerLevel)}`,
      guards: () => `${stat(s.guardDamage())} → ${stat(s.guardDamage(s.hive.guards + 1))}`,
      harvest: () => `+${pct(HIVE.harvestPerLevel * s.hive.harvest)} → ${pct(HIVE.harvestPerLevel * (s.hive.harvest + 1))}`,
    };
    for (const k of HIVE_ORDER) {
      const full = () => s.hive[k] >= HIVE_TRACKS[k].cap;
      this.card({
        id: `hive-${k}`, art: icon(k, 26), name: HIVE_TRACKS[k].name, level: () => s.hive[k],
        note: () => (full() ? 'Fully grown' : next[k]()), cost: () => (full() ? null : s.hiveCost(k)),
        tap: () => { if (!full()) this.act(s.upgradeHive(k), 'upgrade', s.map.hive); },
      });
    }
  }

  private art(type: TowerType) {
    const c = el('canvas', { width: 104, height: 104 }), x = c.getContext('2d')!;
    x.scale(2, 2); x.translate(24, 42); x.scale(1.02, 1.02);
    drawTower(x, type, -0.35, 9, 0, 0);
    return c;
  }

  private buildPanel(pad: number) {
    const s = this.sim;
    this.title.append(el('b', {}, 'Plant a defender'), el('span', {}, `${short(s.honey)} honey to spend`));
    const line = this.title.lastChild as HTMLElement;
    this.refresh.push(() => { line.textContent = `${short(s.honey)} honey to spend`; });
    for (const type of TOWER_ORDER) {
      const d = TOWERS[type], locked = d.unlockLevel > Math.max(1, bestLevel(this.save), s.level);
      if (locked) {
        this.cards.append(el('div', { class: 'card locked' }, el('span', { class: 'art' }, this.art(type)), el('b', {}, d.name), el('small', {}, `Reach level ${d.unlockLevel} to unlock`)));
        continue;
      }
      this.card({
        id: `build-${type}`, art: this.art(type), name: d.name, note: () => d.blurb, cost: () => d.cost,
        tap: () => {
          if (s.honey < d.cost) this.preview = d.range;
          this.act(s.build(pad, type), 'plant', s.map.pads[pad]);
        },
      });
    }
  }

  private bramblePanel(pad: number) {
    const s = this.sim;
    this.title.append(el('b', {}, 'Brambles'), el('span', {}, 'Clear them to open another planting spot'));
    const b = el('button', { class: 'wide', id: 'clear-brambles', onclick: () => this.act(s.clearBrambles(pad), 'plant', s.map.pads[pad]) });
    this.refresh.push(() => {
      b.setAttribute('aria-disabled', String(s.honey < s.bramblesCost));
      if (b.dataset.k !== String(s.bramblesCost)) { b.dataset.k = String(s.bramblesCost); b.replaceChildren('Clear the brambles', icon('honey', 18), short(s.bramblesCost)); }
    });
    this.cards.append(b);
  }

  private towerPanel(t: Tower) {
    const s = this.sim, d = TOWERS[t.type], sap = t.type === 'sap';
    const info = el('span');
    this.title.append(el('b', {}, d.name), info);
    this.refresh.push(() => {
      const n = s.stats(t);
      info.textContent = sap ? `Slows bugs by ${pct(n.slow)}` : `${stat(n.damage)} damage, ${n.rate.toFixed(1)} shots a second${n.chain ? `, hits ${n.chain}` : ''}`;
    });
    for (const k of TRACK_KEYS) {
      const full = () => t.levels[k] >= s.trackCap(t, k);
      const note = () => {
        const n = s.stats(t);
        if (full()) return 'Fully grown';
        if (k === 'speed') return `${n.rate.toFixed(1)} → ${(n.rate + d.rate * SPEED_PER_LEVEL).toFixed(1)}`;
        if (k === 'range') return `${Math.round(n.range)} → ${Math.round(n.range + d.range * RANGE_PER_LEVEL)}`;
        return sap ? `${pct(n.slow)} → ${pct(n.slow + SLOW_PER_LEVEL)}` : `${stat(n.damage)} → ${stat(n.damage * POWER_PER_LEVEL)}`;
      };
      this.card({
        id: `up-${k}`, art: icon(k, 26), name: sap && k === 'power' ? 'Stick' : TRACKS[k].name, note, level: () => t.levels[k],
        cost: () => (full() ? null : s.trackCost(t, k)),
        tap: () => { if (!full()) this.act(s.upgrade(t, k), 'upgrade', t); },
      });
    }
    const aim = el('button', { class: 'mini', id: 'aim', onclick: () => { t.targeting = TARGETING[(TARGETING.indexOf(t.targeting) + 1) % TARGETING.length]!; this.audio.play('tap'); this.sync(); } });
    const sell = el('button', { class: 'mini', id: 'sell', onclick: () => { s.sell(t); this.keepRun(); this.audio.play('plant'); this.choose(null); } });
    this.refresh.push(() => {
      const sale = `${t.targeting}${s.sellValue(t)}`;
      if (aim.dataset.k === sale) return;
      aim.dataset.k = sale;
      aim.replaceChildren(el('small', {}, 'Aims for'), el('b', {}, AIM[t.targeting]));
      sell.replaceChildren(el('small', {}, 'Dig up'), el('b', {}, icon('honey', 13), `+${short(s.sellValue(t))}`));
    });
    this.cards.append(el('div', { class: 'stack' }, aim, sell));
  }

  // ---- sheets ----------------------------------------------------------

  private sheet(name: string, ...body: (Node | string | false | null)[]) {
    this.paused = true;
    const box = el('div', { class: `sheet ${name}`, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sheet-title', tabindex: '-1' }, ...body);
    this.sheetBox.replaceChildren(box);
    this.sheetBox.hidden = false;
    box.focus({ preventScroll: true });
  }
  private closeSheet() { this.sheetBox.hidden = true; this.sheetBox.replaceChildren(); this.paused = false; }
  private heading(text: string) { return el('h2', { id: 'sheet-title' }, text); }
  private button(id: string, cls: string, tap: () => void, ...kids: (Node | string)[]) {
    return el('button', { id, class: cls, onclick: () => { this.audio.play('tap'); tap(); } }, ...kids);
  }

  private pauseSheet() {
    this.sheet('pause', this.heading('Paused'), ...this.toggles(),
      this.button('resume', 'big', () => this.closeSheet(), 'Keep playing'),
      this.button('leave', 'plain', () => this.showHome(), 'Leave to title'),
      el('p', { class: 'fine' }, this.sim.phase === 'wave' ? `Your run is saved from the start of level ${this.sim.level}.` : 'Your run is saved.'));
  }
  private toggles() {
    const make = (id: string, label: string, key: 'sound' | 'haptics') => {
      const b = el('button', { class: 'switch', id, role: 'switch', 'aria-checked': String(this.save.settings[key]) }, label, el('i'));
      b.addEventListener('click', () => {
        this.save.settings[key] = !this.save.settings[key];
        this.audio.on = this.save.settings.sound;
        haptics.on = this.save.settings.haptics;
        b.setAttribute('aria-checked', String(this.save.settings[key]));
        this.persist();
      });
      return b;
    };
    return [make('set-sound', 'Sound', 'sound'), ...(native ? [make('set-haptics', 'Vibration', 'haptics')] : [])];
  }

  /** The run is banked straight away so closing the app can't undo a loss. A second chance puts it back. */
  private lose() {
    const { jelly, bests, runs } = this.save;
    this.before = { jelly, bests, runs };
    this.result = bankRun(this.save, this.sim.level, this.sim.jelly, this.sim.map);
    this.persist();
    this.sync();
    setTimeout(() => this.lossSheet(false), 900);
  }

  private lossSheet(doubled: boolean) {
    const r = this.result!, s = this.sim, cost = reviveCost(s.level);
    const opened = this.opens(this.before!.bests);
    const canPay = this.before!.jelly + Math.floor(s.jelly) >= cost, freeRevive = bonusReady(this.save, this.store, 'revive');
    const shopping = META_ORDER.some((t) => this.save.jelly >= metaCost(this.save, t));
    const revive = !s.revived && !doubled && (canPay || freeRevive);
    this.sheet('loss',
      this.heading('The hive has fallen'),
      el('p', { class: 'reached' }, el('b', {}, String(r.level)), el('span', {}, r.newBest ? `is your new best in ${s.map.inText}` : `was the level. Your best here is ${this.save.bests[s.map.id]}.`)),
      el('p', { class: 'earned' }, icon('jelly', 26), el('b', {}, `+${short(r.jelly)}`), ' royal jelly'),
      !!opened && this.button('to-map', 'opened', () => this.play(opened), thumbnail(opened, this.save.skin, 58, 72),
        el('span', { class: 'what' }, el('b', {}, `New map: ${opened.name}`), el('small', {}, opened.twist))),
      revive && (freeRevive
        ? this.button('revive', 'honey', () => void this.revive(0), 'Second chance', el('small', {}, this.save.owned.includes('skip_ads') ? 'Free' : 'Watch an ad'))
        : this.button('revive', 'honey', () => void this.revive(cost), 'Second chance', el('small', {}, icon('jelly', 15), String(cost)))),
      !doubled && bonusReady(this.save, this.store, 'double_jelly') && this.button('double', 'honey', () => void this.double(), 'Double the jelly', el('small', {}, this.save.owned.includes('skip_ads') ? 'Free' : 'Watch an ad')),
      shopping ? this.button('to-chamber', 'big', () => this.chamber(() => this.newRun()), 'Spend royal jelly') : this.button('again', 'big', () => this.play(s.map), 'Play again'),
      shopping ? this.button('again', 'plain', () => this.play(s.map), 'Play again') : this.button('leave', 'plain', () => this.showHome(), 'Back to title'));
  }
  private async revive(cost: number) {
    if (cost === 0 && !(await claimBonus(this.save, this.store, 'revive').catch(() => false))) return;
    Object.assign(this.save, this.before);
    const saved = Math.min(this.save.jelly, cost);
    this.save.jelly -= saved;
    this.sim.jelly -= cost - saved;
    this.sim.revive();
    // If the app closes now, the run reopens on this level with the same half health.
    this.save.run = this.sim.snapshot();
    this.scene.celebrate(this.sim.map.hive.x, this.sim.map.hive.y);
    this.persist();
    this.closeSheet();
    this.say('The swarm rallies. Half your health is back.');
  }
  private async double() {
    if (!(await claimBonus(this.save, this.store, 'double_jelly').catch(() => false))) return;
    const extra = this.result!.jelly;
    this.save.jelly += extra;
    this.result!.jelly += extra;
    this.persist();
    this.lossSheet(true);
  }

  /** Permanent upgrades. */
  private chamber(play: () => void) {
    const purse = el('span', { class: 'jar' }), rows = el('div', { class: 'rows' });
    const paint = () => {
      purse.replaceChildren(icon('jelly', 22), short(this.save.jelly));
      rows.replaceChildren(...META_ORDER.map((t) => {
        const m = META[t], n = this.save.meta[t], full = n >= m.cap, cost = metaCost(this.save, t);
        const val = (k: number) => (t === 'pantry' ? `+${m.per * k}` : `+${pct(m.per * k)}`);
        return el('button', {
          class: 'row', id: `meta-${t}`, 'aria-disabled': String(full || this.save.jelly < cost),
          onclick: () => {
            if (!buyMeta(this.save, t)) { this.audio.play('tap'); return; }
            this.audio.play('upgrade'); this.persist(); paint();
            document.getElementById(`meta-${t}`)?.focus({ preventScroll: true });
          },
        }, icon(META_ICONS[t], 30), el('span', { class: 'what' }, el('b', {}, m.name), el('small', {}, full ? `${val(n)} ${m.blurb}` : `${val(n)} → ${val(n + 1)} ${m.blurb}`)),
        el('span', { class: 'cost' }, ...(full ? ['Max'] : [icon('jelly', 15), short(cost)])));
      }));
    };
    paint();
    this.sheet('chamber', el('div', { class: 'top' }, this.heading("Queen's chamber"), purse),
      el('p', { class: 'fine' }, 'Royal jelly comes from every level you clear. What you buy here lasts for good, starting with your next run.'), rows,
      this.button('chamber-play', 'big', play, this.save.run ? `Back to level ${this.save.run.level}` : 'Start a new run'),
      this.button('chamber-close', 'plain', () => this.showHome(), 'Back to title'));
  }

  private shop() {
    const rows = el('div', { class: 'rows' }), note = el('p', { class: 'fine', role: 'status' }, 'Prices are set by the App Store.');
    const paint = () => {
      const skins = Object.keys(SKINS).filter((k) => ownsSkin(this.save, k));
      rows.replaceChildren(
        ...this.forSale.map(({ id, price }) => {
          const item = CATALOG[id], owned = this.save.owned.includes(id);
          return el('button', {
            class: 'row', id: `buy-${id}`, 'aria-disabled': String(owned),
            onclick: async () => {
              if (owned) return;
              try {
                const got = await this.store.buy(id);
                if (got && grant(this.save, got)) { this.persist(); this.audio.play('upgrade'); note.textContent = `${item.name} is yours.`; paint(); }
              } catch { note.textContent = 'That purchase did not go through. You have not been charged.'; }
            },
          }, icon(item.jelly ? 'jelly' : item.skin ? 'comb' : 'crown', 30), el('span', { class: 'what' }, el('b', {}, item.name), el('small', {}, item.blurb)), el('span', { class: 'cost' }, owned ? 'Owned' : price));
        }),
        ...(skins.length > 1 ? [el('div', { class: 'skins', role: 'group', 'aria-label': 'Hive look' }, ...skins.map((k) =>
          el('button', { class: 'chip', id: `skin-${k}`, 'aria-pressed': String(this.save.skin === k), onclick: () => { this.save.skin = k; this.persist(); paint(); } }, SKINS[k]!.name)))] : []));
    };
    paint();
    this.sheet('shop', this.heading('Shop'), rows, note,
      this.button('restore', 'plain', () => void this.store.restore().then((all) => {
        const n = all.filter((p) => grant(this.save, p)).length;
        this.persist(); paint(); note.textContent = n ? 'Your purchases are back.' : 'No purchases to bring back.';
      }).catch(() => { note.textContent = 'The App Store could not be reached. Try again soon.'; }), 'Restore purchases'),
      this.button('shop-close', 'big', () => this.showHome(), 'Done'));
  }

  private mapSheet() {
    const current = mapOpen(this.save, mapById(this.save.map)) ? this.save.map : 'meadow';
    this.sheet('maps', this.heading('Choose a map'), el('div', { class: 'rows' }, ...MAPS.map((m, i) => {
      const open = mapOpen(this.save, m), best = this.save.bests[m.id];
      const row = el('button', {
        class: 'row map', id: `map-${m.id}`, 'aria-disabled': String(!open), 'aria-current': m.id === current && 'true',
        onclick: () => { this.audio.play('tap'); if (open) this.play(m); },
      }, thumbnail(m, this.save.skin, 66, 82), el('span', { class: 'what' }, el('b', {}, m.name),
        el('small', {}, open ? m.twist : `Clear level ${UNLOCK_LEVEL} in ${MAPS[i - 1]!.inText} to open`),
        open && el('small', { class: 'facts' }, best ? `Best level ${best}` : 'New', m.jelly > 1 && el('span', {}, icon('jelly', 14), `×${m.jelly}`))));
      return row;
    })), this.button('maps-close', 'plain', () => this.showHome(), 'Back to title'));
  }

  private settings() {
    let sure = false;
    const reset = this.button('reset', 'plain', () => {
      if (!sure) { sure = true; reset.textContent = 'Tap again to erase everything'; return; }
      this.save = resetProgress(this.save); this.persist(); this.showHome();
    }, 'Erase my progress');
    this.sheet('settings', this.heading('Settings'), ...this.toggles(), this.button('settings-close', 'big', () => this.showHome(), 'Done'), reset);
  }

  // ---- title -----------------------------------------------------------

  private showHome() {
    this.closeSheet();
    this.screen = 'home'; this.root.dataset.screen = 'home';
    this.save.settings.speed ||= 1;
    const { run, jelly } = this.save, best = bestLevel(this.save);
    this.home.replaceChildren(
      el('div', { class: 'brand' }, el('h1', {}, 'Hivehold'), el('p', {}, run ? `Your hive is standing in ${mapById(run.map).inText}` : best ? `Best level ${best}` : 'How long can your hive hold?')),
      el('nav', {},
        run ? this.button('continue', 'big', () => this.play('saved'), `Continue level ${run.level}`) : this.button('play', 'big', () => this.newRun(), 'Play'),
        el('div', { class: 'pair' },
          this.button('chamber', 'honey', () => this.chamber(() => (this.save.run ? this.play('saved') : this.newRun())), "Queen's chamber", el('small', {}, icon('jelly', 15), short(jelly))),
          this.forSale.length ? this.button('shop', 'honey', () => this.shop(), 'Shop') : ''),
        el('div', { class: 'pair' },
          run ? this.button('restart', 'plain', () => this.giveUp(), 'New run') : '',
          this.button('settings', 'plain', () => this.settings(), 'Settings'))));
    this.scene.resize();
    this.measure();
  }
  private floor = 0;
  private measure() { this.floor = this.home.querySelector('nav')?.getBoundingClientRect().top || innerHeight * 0.75; }
  /** Ending a saved run early still pays out the jelly it earned. */
  private giveUp() {
    const run = this.save.run!, worth = Math.floor(run.jelly);
    this.sheet('settings', this.heading('Start a new run?'),
      el('p', { class: 'fine' }, `Your run on level ${run.level} will end and pay out its ${short(worth)} royal jelly.`),
      this.button('give-up', 'big', () => { bankRun(this.save, run.level, run.jelly, mapById(run.map)); this.persist(); this.newRun(); }, 'End it and start over'),
      this.button('keep', 'plain', () => this.showHome(), 'Keep my run'));
  }

  /** Lets the automated play-through read the game. Development builds only. */
  get debug() { return { sim: this.sim, save: this.save }; }
}
