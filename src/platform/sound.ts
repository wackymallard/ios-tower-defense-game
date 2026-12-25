export type Sound = 'thorn' | 'sap' | 'puffball' | 'firefly' | 'guard' | 'boom' | 'pop' | 'leak' | 'plant' | 'upgrade' | 'tap' | 'start' | 'clear' | 'over';

/** Small synthesised sounds, so there are no audio files to license or download. */
export class Audio {
  on = true;
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private last = new Map<Sound, number>();

  /** iOS only allows sound after a touch, so call this from a tap. */
  wake() {
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext();
        this.out = this.ctx.createGain(); this.out.gain.value = 0.32; this.out.connect(this.ctx.destination);
      } catch { return; }
    }
    if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {});
  }
  sleep() { void this.ctx?.suspend().catch(() => {}); }

  play(s: Sound) {
    const c = this.ctx;
    if (!this.on || !c || c.state !== 'running') return;
    const now = c.currentTime;
    if (now - (this.last.get(s) ?? -1) < 0.06) return;
    this.last.set(s, now);
    const wobble = 0.94 + Math.random() * 0.12;
    const n = (f: number, to: number, len: number, vol: number, type: OscillatorType = 'sine', at = 0) => this.note(f * wobble, to * wobble, len, vol, type, now + at);
    switch (s) {
      case 'thorn': n(720, 380, 0.07, 0.12, 'triangle'); break;
      case 'guard': n(260, 330, 0.12, 0.07, 'sawtooth'); break;
      case 'sap': n(300, 150, 0.12, 0.16); break;
      case 'puffball': n(170, 80, 0.14, 0.3); break;
      case 'firefly': n(1500, 500, 0.1, 0.06, 'square'); break;
      case 'boom': this.noise(0.22, 0.28, 700, now); n(120, 45, 0.2, 0.35); break;
      case 'pop': n(420, 900, 0.07, 0.14); break;
      case 'leak': n(180, 60, 0.32, 0.5, 'triangle'); this.noise(0.18, 0.2, 500, now); break;
      case 'plant': n(220, 440, 0.12, 0.25); this.noise(0.1, 0.12, 1200, now); break;
      case 'upgrade': n(523, 523, 0.09, 0.2, 'triangle'); n(784, 784, 0.16, 0.2, 'triangle', 0.07); break;
      case 'tap': n(600, 520, 0.04, 0.12, 'triangle'); break;
      case 'start': n(330, 330, 0.12, 0.22, 'triangle'); n(494, 494, 0.2, 0.22, 'triangle', 0.1); break;
      case 'clear': [523, 659, 784, 1047].forEach((f, i) => n(f, f, 0.2, 0.2, 'triangle', i * 0.08)); break;
      case 'over': [392, 330, 262, 196].forEach((f, i) => n(f, f * 0.97, 0.34, 0.26, 'triangle', i * 0.17)); break;
    }
  }
  private note(from: number, to: number, len: number, vol: number, type: OscillatorType, at: number) {
    const o = this.ctx!.createOscillator(), g = this.ctx!.createGain();
    o.type = type; o.frequency.setValueAtTime(from, at); o.frequency.exponentialRampToValueAtTime(to, at + len);
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    o.connect(g).connect(this.out); o.start(at); o.stop(at + len + 0.02);
  }
  private noise(len: number, vol: number, cutoff: number, at: number) {
    const c = this.ctx!, b = c.createBuffer(1, Math.ceil(c.sampleRate * len), c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = b; f.type = 'lowpass'; f.frequency.value = cutoff; g.gain.value = vol;
    src.connect(f).connect(g).connect(this.out); src.start(at);
  }
}
