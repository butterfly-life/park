import * as THREE from 'three';
import { MUSIC } from './settings.js';
import { noLines } from './watercolor.js';

// The park's music, played by the big loudspeaker by the entrance avenue (zone_extras.py: Park_Loudspeaker). It is heard
// all over the island, softly, and louder the nearer one comes to the horn. E at the loudspeaker, B or the 音樂 button
// switches it. The tune is made on the spot with the Web Audio API and was written for this park, so there is nothing to
// license; settings.js can name an mp3 to play instead. It goes through sound.js (N, 聲音, silences everything).

const BPM = 92;
const EIGHTH = 30 / BPM;
const AHEAD = 1.2; // seconds of notes handed to the browser in advance
const HEARD = { base: 0.36, near: 1.4, reach: 9 }; // loudness far away, at the horn, and how fast it falls off (units)

// eight bars a line, eight eighths a bar; a dot holds the note
const CHORDS = { C: ['C3', 'E4', 'G4', 'C5'], Am: ['A2', 'E4', 'A4', 'C5'], F: ['F2', 'F4', 'A4', 'C5'], G: ['G2', 'D4', 'G4', 'B4'], Em: ['E3', 'E4', 'G4', 'B4'], Dm: ['D3', 'D4', 'F4', 'A4'] };
const A = {
  chords: ['C', 'Am', 'F', 'G', 'C', 'Em', 'F G', 'C'],
  tune: ['E5 . G5 . A5 G5 E5 .', 'C5 . D5 E5 . . D5 C5', 'A4 . C5 . D5 C5 A4 .', 'G4 . . D5 . . B4 .', 'E5 . G5 . A5 C6 A5 G5', 'E5 . . G5 E5 D5 B4 .', 'C5 . A4 C5 D5 . B4 D5', 'C5 . . . . . G4 A4'],
};
const B = {
  chords: ['F', 'C', 'Dm', 'Am', 'F', 'Em', 'Dm G', 'C'],
  tune: ['C5 . A5 . . G5 F5 .', 'E5 . G5 . . . E5 .', 'F5 . . E5 D5 . A4 .', 'C5 . E5 . . . . .', 'A5 . G5 F5 . E5 D5 .', 'E5 . B4 . G5 . E5 .', 'D5 . F5 . D5 . B4 .', 'C5 . . . G4 . C5 .'],
};
// what plays the tune in each round: the plucked tongue, the flute, or both
const FORM = [[A, 'pluck'], [A, 'flute'], [B, 'flute'], [A, 'both'], [B, 'pluck'], [A, 'both']];

const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const hz = (n) => 440 * 2 ** ((SEMI[n[0]] + 12 * (Number(n.at(-1)) - 4) - 9) / 12);

/** the whole piece as a list of [eighth, kind, frequency, length in eighths] */
function score() {
  const out = [];
  let t = 0;
  for (const [part, lead] of FORM) {
    part.chords.forEach((c, bar) => {
      const two = c.split(' ');
      for (let e = 0; e < 8; e++) {
        const [bass, ...mid] = CHORDS[two[two.length > 1 && e > 3 ? 1 : 0]];
        if (e % 4 === 0) out.push([t + e, 'bass', hz(bass), 3.4]);
        if (e % 8 === 0 || (two.length > 1 && e === 4)) mid.forEach((n) => out.push([t + e, 'pad', hz(n) / 2, two.length > 1 ? 4 : 8]));
        const arp = [0, 1, 2, 1, 0, 2, 1, 2][e];
        out.push([t + e, 'pick', hz(mid[arp]), 2]);
        if (e % 2) out.push([t + e, 'shake', 0, 1]);
        if (e === 0 || e === 5) out.push([t + e, 'drum', 0, 1]);
      }
      const notes = part.tune[bar].split(' ');
      notes.forEach((n, e) => {
        if (n === '.') return;
        let len = 1;
        while (e + len < 8 && notes[e + len] === '.') len++;
        if (lead !== 'flute') out.push([t + e, 'pluck', hz(n), len]);
        if (lead !== 'pluck') out.push([t + e, 'flute', hz(n) * (lead === 'both' ? 0.5 : 1), len]);
      });
      t += 8;
    });
  }
  t += 8; // one bar of rest before it begins again
  return { notes: out.sort((a, b) => a[0] - b[0]), length: t };
}

export class Music {
  /** data: play.json's zones._extras.speaker */
  constructor({ island, scene, sound, data, interact, toast }) {
    this.sound = sound;
    this.toast = toast;
    this.on = localStorage.getItem('park-music') !== 'off';
    this.piece = score();
    this.k = 0;
    this.t0 = null;
    this.glow = 0;
    this.horn = island.getObjectByName('Park_Speaker_Horn');
    this.record = island.getObjectByName('Park_Speaker_Record');
    this.hornScale = this.horn?.scale.clone();
    this.mouth = data ? new THREE.Vector3(data.horn[0], data.horn[2], -data.horn[1]) : new THREE.Vector3();
    this.face = data?.face ?? 0;
    this.notes = floatingNotes(this.mouth, this.face);
    scene.add(this.notes.group);

    this.button = document.getElementById('music');
    this.button.addEventListener('click', () => (this.button.blur(), this.toggle()));
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyB' && !e.repeat) this.toggle();
    });
    if (data) interact.add({ p: this.mouth.clone().add(new THREE.Vector3(0, -0.9, 0)), near: 5, first: 1.1, html: () => `<b>大喇叭</b>${this.playing ? '關掉音樂' : '播放音樂'}<kbd>E</kbd>`, act: () => this.toggle(true) });
    this.label();
  }

  /** wanted and not silenced by the 聲音 button */
  get playing() {
    return this.on && !this.sound.muted;
  }

  label() {
    this.button.textContent = this.playing ? '音樂：開' : '音樂：關';
    this.button.classList.toggle('off', !this.playing);
  }

  toggle(tell = false) {
    this.on = !this.playing;
    localStorage.setItem('park-music', this.on ? 'on' : 'off');
    if (this.on && this.sound.muted) this.sound.toggle(); // music wanted: the sound comes back with it
    this.label();
    if (tell) this.toast(this.on ? '♪ 大喇叭開始播放音樂，整座島都聽得到' : '音樂關掉了，聽聽風和鳥叫聲', 3);
  }

  build(ctx) {
    this.ctx = ctx;
    this.gain = ctx.createGain();
    this.gain.gain.value = 0;
    this.pan = ctx.createStereoPanner();
    // the sound of an old horn: little bass, soft treble, a touch of echo
    const low = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 120 });
    const high = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 5200 });
    const echo = new DelayNode(ctx, { delayTime: 0.31, maxDelayTime: 1 });
    const back = new GainNode(ctx, { gain: 0.22 });
    low.connect(high).connect(this.gain).connect(this.pan).connect(this.sound.master);
    high.connect(echo).connect(back).connect(echo);
    back.connect(this.gain);
    this.out = low;
    if (MUSIC.file) {
      const a = (this.audio = new Audio(`${import.meta.env.BASE_URL}${MUSIC.file}`));
      a.loop = true;
      ctx.createMediaElementSource(a).connect(this.gain);
      a.addEventListener('error', () => {
        console.warn(`找不到音樂檔 public/${MUSIC.file}，改放網頁自己的曲子`);
        this.audio = null;
      });
    }
  }

  /** pos: the visitor; yaw: the camera's heading; quiet: a talk or a scene is going on */
  update(dt, pos, yaw, quiet) {
    if (this.sound.muted !== this.wasMuted) (this.wasMuted = this.sound.muted), this.label();
    const ctx = this.sound.ctx;
    const live = ctx && ctx.state === 'running' && !this.sound.muted;
    if (live && !this.ctx) this.build(ctx);
    const play = live && this.on;
    if (this.ctx) {
      const dx = this.mouth.x - pos.x;
      const dz = this.mouth.z - pos.z;
      const d = Math.hypot(dx, dz);
      const near = 1 / (1 + (d / HEARD.reach) ** 2);
      const level = (HEARD.base + (HEARD.near - HEARD.base) * near) * (quiet ? 0.55 : 1) * MUSIC.volume;
      this.gain.gain.setTargetAtTime(play ? level : 0, ctx.currentTime, play ? 0.5 : 0.12);
      this.pan.pan.setTargetAtTime(this.sound.pan([dx, dz], yaw) * Math.min(1, near * 2.5) * Math.min(1, d / 3), ctx.currentTime, 0.3);
      if (this.audio) {
        if (play && this.audio.paused) this.audio.play().catch(() => {});
        if (!play && !this.audio.paused) this.audio.pause();
      } else if (play) this.schedule();
      else this.t0 = null;
    }
    this.move(dt, play);
  }

  schedule() {
    const now = this.ctx.currentTime;
    const { notes, length } = this.piece;
    if (this.t0 === null || this.next < now - 0.5) {
      // first bar, or after a pause (the page was in the background): begin again at this point of the piece
      this.t0 = now + 0.15 - (notes[this.k][0] % length) * EIGHTH;
    }
    for (;;) {
      const [e, kind, f, len] = notes[this.k];
      const t = this.t0 + e * EIGHTH;
      this.next = t;
      if (t > now + AHEAD) return;
      if (t >= now) this.note(kind, t + (Math.random() - 0.5) * 0.012, f, len * EIGHTH);
      if (++this.k === notes.length) {
        this.k = 0;
        this.t0 += length * EIGHTH;
      }
    }
  }

  note(kind, t, f, len) {
    const { ctx, out } = this;
    t = Math.max(t, ctx.currentTime);
    const voice = (type, freq, peak, attack, hold, release, to = out) => {
      const o = new OscillatorNode(ctx, { type, frequency: freq });
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + attack);
      if (hold) g.gain.setValueAtTime(peak, t + attack + hold);
      g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
      o.connect(g).connect(to);
      o.start(t);
      o.stop(t + attack + hold + release + 0.05);
      return o;
    };
    if (kind === 'pluck') {
      // a kalimba: a round tone with a quick bright start
      voice('sine', f, 0.26, 0.006, 0, 0.9);
      voice('sine', f * 3.01, 0.05, 0.003, 0, 0.18);
      voice('triangle', f * 2, 0.04, 0.004, 0, 0.35);
    } else if (kind === 'flute') {
      const o = voice('triangle', f, 0.13, 0.07, Math.max(0.05, len - 0.16), 0.16);
      const lfo = new OscillatorNode(ctx, { frequency: 5.1 });
      const depth = new GainNode(ctx, { gain: 0 });
      depth.gain.setValueAtTime(0, t);
      depth.gain.linearRampToValueAtTime(f * 0.006, t + 0.35);
      lfo.connect(depth).connect(o.frequency);
      lfo.start(t);
      lfo.stop(t + len + 0.3);
    } else if (kind === 'pick') {
      voice('triangle', f, 0.055, 0.005, 0, 0.42);
    } else if (kind === 'bass') {
      voice('triangle', f, 0.17, 0.012, len * 0.4, len * 0.5);
      voice('sine', f * 2, 0.06, 0.012, 0, 0.5);
    } else if (kind === 'pad') {
      voice('sine', f * 2, 0.028, 0.35, len * 0.55, len * 0.4);
      voice('sine', f * 2.008, 0.02, 0.35, len * 0.55, len * 0.4);
    } else if (kind === 'shake' || kind === 'drum') {
      const src = new AudioBufferSourceNode(ctx, { buffer: this.sound.white });
      const flt = new BiquadFilterNode(ctx, kind === 'shake' ? { type: 'highpass', frequency: 4200 } : { type: 'lowpass', frequency: 180 });
      const g = ctx.createGain();
      const [peak, fade] = kind === 'shake' ? [0.016, 0.06] : [0.32, 0.12];
      g.gain.setValueAtTime(peak, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + fade);
      src.connect(flt).connect(g).connect(out);
      src.start(t, Math.random() * 3);
      src.stop(t + fade + 0.02);
    }
  }

  /** the horn swells with the beat, the record turns, notes float out of the horn */
  move(dt, play) {
    this.glow += ((play ? 1 : 0) - this.glow) * Math.min(1, dt * 3);
    this.beat = (this.beat ?? 0) + dt * (BPM / 60);
    if (this.t0 !== null && this.ctx && !this.audio) this.beat = (this.ctx.currentTime - this.t0) / (EIGHTH * 2);
    if (this.horn) this.horn.scale.copy(this.hornScale).multiplyScalar(1 + this.glow * 0.045 * Math.exp(-(((this.beat % 1) + 1) % 1) * 4));
    if (this.record) this.record.rotateY(-dt * 3.4 * this.glow);
    this.notes.update(dt, this.glow);
  }
}

/** ♪ rising out of the horn */
function floatingNotes(mouth, face) {
  const group = new THREE.Group();
  const dir = new THREE.Vector3(Math.cos(face), 0.3, -Math.sin(face)).normalize();
  const colors = ['#e0604c', '#7d68c8', '#3f9a8a', '#e0953c'];
  const list = Array.from({ length: 7 }, (_, i) => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    g.font = '700 52px "Segoe UI Symbol", "Microsoft JhengHei", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 7;
    g.lineJoin = 'round';
    g.strokeStyle = '#fffaf0';
    g.strokeText(i % 2 ? '♫' : '♪', 32, 34);
    g.fillStyle = colors[i % 4];
    g.fillText(i % 2 ? '♫' : '♪', 32, 34);
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false });
    noLines(mat);
    const s = new THREE.Sprite(mat);
    s.visible = false;
    group.add(s);
    return { s, t: i / 7 };
  });
  return {
    group,
    update(dt, glow) {
      list.forEach((n, i) => {
        n.t += dt * 0.24;
        if (n.t > 1) n.t -= 1;
        const { t, s } = n;
        s.visible = glow > 0.05;
        const wide = 0.25 + t * 1.6;
        s.position.copy(mouth).addScaledVector(dir, 1.7 + t * 2.6);
        s.position.x += Math.sin(i * 2.4 + t * 5) * wide * 0.5;
        s.position.z += Math.cos(i * 1.9 + t * 4) * wide * 0.5;
        s.position.y += t * 1.3 + Math.sin(i + t * 9) * 0.12;
        s.scale.setScalar(0.3 + 0.35 * Math.sin(Math.PI * Math.min(1, t * 1.4)));
        s.material.opacity = glow * Math.min(1, t * 6) * Math.min(1, (1 - t) * 3);
      });
    },
  };
}
