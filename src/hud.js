// The top left card and the pill in the middle (the user brought them back on the evening of 2026-12-29: they make the
// picture richer). The card says where one is and holds the small switches: the stamps, the music (the same switch as the
// big loudspeaker), all sound, the time of day (the same as the big clock), the big map, the animal one is. The pill points
// to the next stop: the first mission not done yet that is not right here. A click on it opens that stop's story.

const DEG = 180 / Math.PI;
/** [until this hour, name]; a click goes on to the next of ROUND */
const HOURS = [[4.6, '夜晚'], [7.2, '清晨'], [16.4, '白天'], [18.9, '黃昏'], [24, '夜晚']];
const ROUND = { 清晨: 10, 白天: 17.5, 黃昏: 21, 夜晚: 5.9 };

export class Hud {
  /** park: { stories, music, sound, daynight, minimap, labels, free() } */
  constructor(park) {
    Object.assign(this, park);
    this.el = document.getElementById('hud');
    this.where = this.el.querySelector('.where');
    this.next = document.getElementById('next');
    this.arrow = this.next.querySelector('.arrow');
    this.to = this.next.querySelector('.to');
    this.timer = 0;
    const on = (id, act) => {
      const b = document.getElementById(id);
      b.addEventListener('click', () => {
        b.blur(); // the keys go on walking, they must not press it again
        act();
        this.write();
      });
      return b;
    };
    this.musicButton = on('music-button', () => {
      if (this.music.on && !this.sound.muted) return this.music.toggle();
      if (this.sound.muted) this.sound.toggle(); // to hear it at all
      if (!this.music.on) this.music.toggle();
    });
    this.soundButton = on('sound-button', () => this.sound.toggle());
    this.timeButton = on('time-button', () => this.daynight.go(ROUND[this.hour()]));
    on('map-button', () => this.minimap.toggle());
    this.next.addEventListener('click', () => {
      this.next.blur();
      const s = this.stop;
      if (s && this.free()) this.stories.show(this.stories.homes.find((h) => h.zone === s.zone));
    });
  }

  begin() {
    this.el.classList.add('on');
  }

  hour(h = this.daynight.rush ?? this.daynight.hour) {
    return HOURS.find(([until]) => h % 24 < until)[1];
  }

  /** a button with two states */
  flip(b, name, on) {
    b.textContent = `${name}：${on ? '開' : '關'}`;
    b.classList.toggle('off', !on);
    b.setAttribute('aria-pressed', String(on));
  }

  write() {
    this.flip(this.musicButton, '音樂', this.music.on && !this.sound.muted);
    this.flip(this.soundButton, '聲音', !this.sound.muted);
    const t = this.hour();
    if (t !== this.timeButton.textContent) this.timeButton.textContent = t;
  }

  /** pos: the visitor; yaw: the camera's heading */
  update(dt, pos, yaw) {
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 0.1;
    const { stories, labels } = this;
    if (!stories.enabled) return;
    if (!this.el.classList.contains('on')) this.begin();
    this.write();
    const zn = labels.zoneAt(pos.x, pos.z);
    const here = zn ? `目前位置：${zn.zh}<small>${zn.en}</small>` : '目前位置：主路上<small>On the main road</small>';
    if (here !== this.hereHtml) this.where.innerHTML = this.hereHtml = here;

    // on from the home one was in last, in the order of the round
    const all = stories.missions;
    const at = all.findIndex((q) => q.zone === stories.here?.zone);
    if (at >= 0) this.last = at;
    const from = (this.last ?? -1) + 1;
    const m = (this.stop = [...all.slice(from), ...all.slice(0, from)].find((q) => !q.done && q.zone !== stories.here?.zone) ?? null);
    stories.next = m; // the mission card and the map show the same one
    this.next.classList.toggle('on', Boolean(m));
    if (!m) return;
    const s = stories.homes.find((q) => q.zone === m.zone);
    const dx = m.x - pos.x;
    const dz = m.z - pos.z;
    // the arrow: which way it lies from where the camera looks (up = straight ahead)
    this.arrow.style.transform = `rotate(${(-DEG * (Math.atan2(dx, dz) - yaw)).toFixed(0)}deg)`;
    const text = `<b>下一站：${s?.name ?? m.place}</b><span class="what">　${m.title}</span><span class="far">・${Math.round(Math.hypot(dx, dz) * 2)} 公尺</span>`;
    if (text !== this.toHtml) this.to.innerHTML = this.toHtml = text;
  }
}
