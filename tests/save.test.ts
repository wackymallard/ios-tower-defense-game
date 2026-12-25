import { describe, expect, it } from 'vitest';
import { MAPS } from '../src/core/map';
import { bankRun, bestLevel, buyMeta, mapOpen, metaCost, newSave, parseSave, resetProgress } from '../src/core/save';
import { Sim } from '../src/core/sim';
import { bonusReady, closedStore, grant, ownsSkin, practiceStore } from '../src/platform/store';

describe('saves', () => {
  it('survives junk and older saves', () => {
    expect(parseSave('not json')).toEqual(newSave());
    expect(parseSave(null)).toEqual(newSave());
    const old = parseSave(JSON.stringify({ v: 1, jelly: 40, meta: { stings: 2 } }));
    expect(old.jelly).toBe(40);
    expect(old.meta).toEqual({ stings: 2, comb: 0, pantry: 0, nectar: 0, favour: 0 });
    expect(old.settings.speed).toBe(1);
  });
  it('banks a run and only pays the new-best bonus once', () => {
    const s = newSave();
    expect(bankRun(s, 10, 20.7)).toEqual({ level: 10, jelly: 50, newBest: true });
    expect(bankRun(s, 10, 20.7)).toEqual({ level: 10, jelly: 20, newBest: false });
    expect(s.jelly).toBe(70);
  });
  it('keeps a best level from before there were maps, as the Meadow\'s', () => {
    const old = parseSave(JSON.stringify({ v: 1, best: 13, jelly: 5 }));
    expect(old.bests).toEqual({ meadow: 13 });
    expect('best' in old).toBe(false);
  });
  it('opens maps one at a time, by clearing the boss level of the one before', () => {
    const s = newSave(), open = () => MAPS.filter((m) => mapOpen(s, m)).map((m) => m.id);
    expect(open()).toEqual(['meadow']);
    bankRun(s, 10, 0);
    expect(open()).toEqual(['meadow']);
    bankRun(s, 11, 0);
    expect(open()).toEqual(['meadow', 'creek']);
    bankRun(s, 14, 0, MAPS[1]);
    expect(open()).toEqual(['meadow', 'creek', 'pumpkins']);
    expect(s.bests).toEqual({ meadow: 11, creek: 14 });
  });
  it('opens the next map mid-run too', () => {
    const s = newSave(), sim = new Sim();
    sim.level = 11;
    s.run = sim.snapshot();
    expect(mapOpen(s, MAPS[1]!)).toBe(true);
    delete s.run.map; // as saved by the first version
    expect(mapOpen(s, MAPS[1]!)).toBe(true);
    expect(Sim.restore(s.run).map.id).toBe('meadow');
  });
  it('will not sell a permanent upgrade the player cannot afford', () => {
    const s = newSave();
    s.jelly = metaCost(s, 'stings') - 1;
    expect(buyMeta(s, 'stings')).toBe(false);
    s.jelly++;
    expect(buyMeta(s, 'stings')).toBe(true);
    expect(s.jelly).toBe(0);
  });
});

describe('store', () => {
  it('is closed today: nothing for sale and no ads', async () => {
    expect(await closedStore.products()).toEqual([]);
    expect(bonusReady(newSave(), closedStore, 'revive')).toBe(false);
  });
  it('pays out a purchase exactly once', () => {
    const s = newSave();
    expect(grant(s, { id: 'jelly_small', receipt: 'a' })).toBe(true);
    expect(grant(s, { id: 'jelly_small', receipt: 'a' })).toBe(false);
    expect(grant(s, { id: 'jelly_small', receipt: 'b' })).toBe(true);
    expect(s.jelly).toBe(300);
  });
  it('does not repeat jelly when a permanent item is restored', () => {
    const s = newSave();
    grant(s, { id: 'starter', receipt: 'a' });
    grant(s, { id: 'starter', receipt: 'restored' });
    expect(s.jelly).toBe(300);
    expect(ownsSkin(s, 'rose')).toBe(true);
    expect(ownsSkin(s, 'slate')).toBe(false);
  });
  it('keeps purchases when progress is reset', () => {
    const s = newSave();
    s.bests = { meadow: 20 };
    grant(s, { id: 'skip_ads', receipt: 'a' });
    const r = resetProgress(s);
    expect(bestLevel(r)).toBe(0);
    expect(r.owned).toEqual(['skip_ads']);
    expect(bonusReady(r, closedStore, 'double_jelly')).toBe(true);
  });
  it('gives ad bonuses through the practice store', async () => {
    expect(await practiceStore().showAd('revive')).toBe(true);
  });
});
