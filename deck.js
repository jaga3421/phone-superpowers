'use strict';

const deck = document.getElementById('deck');
const slides = [...deck.querySelectorAll('.slide')];
const progress = document.getElementById('progress');
const counter = document.getElementById('counter');
let current = Math.max(0, Math.min(slides.length - 1, (Math.trunc(Number(location.hash.slice(1))) || 1) - 1));
let currentStep = 0;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const standardMotion = matchMedia('(prefers-reduced-motion: no-preference)');
const soundButton = document.getElementById('sound');
const welcomeSlide = deck.querySelector('[data-scene="welcome"]');
const clickTestButton = document.getElementById('click-test');
const soundTestButton = document.getElementById('sound-test');
const welcomeStatus = document.getElementById('welcome-status');
const previousButton = document.getElementById('prev');
const nextButton = document.getElementById('next');
const slideStatus = document.getElementById('slide-status');
const overlay = document.querySelector('.motion-overlay');
const ink = overlay.querySelector('.motion-ink');
const phone = deck.querySelector('.phone-hero');
const screen = phone.querySelector('.phone-screen');
const svgNS = 'http://www.w3.org/2000/svg';
const canDraw = typeof overlay.createSVGPoint === 'function';
const chapterKeys = ['sense', 'capture', 'connect', 'respond', 'adapt'];
const sampleCount = 33;
const strands = new Map();
let activeRun = null;
let generation = 0;
let audioContext;
let playing;
let welcomeTone;
let soundEnabled = false;
const talkTimer = document.getElementById('talk-timer');
let timerEndsAt = 0;
let timerInterval = 0;

function startTalkTimer() {
  if (timerEndsAt) return;
  timerEndsAt = Date.now() + 30 * 60 * 1000;
  const update = () => {
    const remaining = Math.max(0, timerEndsAt - Date.now());
    const seconds = Math.ceil(remaining / 1000);
    const time = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
    if (talkTimer.textContent !== time) talkTimer.textContent = time;
    if (!remaining) { clearInterval(timerInterval); timerInterval = 0; }
  };
  update();
  timerInterval = window.setInterval(update, 250);
}

// Draw a single, still family of contour lines on the cover phone.
const canvas = document.getElementById('screen-art');
function contourY(x, t) {
  return 54 + 420 * t + 88 * Math.sin(x / 83 + t * 5.2) + 44 * Math.cos(x / 103 - t * 6.1);
}
let pen;
try { pen = canvas.getContext?.('2d'); } catch { /* The screen gradient remains visible. */ }
if (pen) {
  pen.scale(canvas.width / 272, canvas.height / 544);
  for (let i = 0; i < 110; i++) {
    const t = i / 109;
    const hue = 163 + 106 * t;
    pen.strokeStyle = `hsla(${hue}, 78%, ${64 + 12 * Math.sin(t * Math.PI)}%, .36)`;
    pen.lineWidth = .9;
    pen.beginPath();
    for (let x = -2; x <= 274; x += 2) {
      const y = contourY(x, t);
      if (x === -2) pen.moveTo(x, y);
      else pen.lineTo(x, y);
    }
    pen.stroke();
  }
}

function stopSound() {
  if (playing) {
    playing.stop();
    playing = null;
  }
}

function mute() {
  stopSound();
  soundEnabled = false;
  soundButton.setAttribute('aria-pressed', 'false');
}

soundButton.addEventListener('click', async () => {
  if (soundEnabled) { mute(); return; }
  if (reducedMotion.matches || !standardMotion.matches) return;
  try {
    audioContext ??= new AudioContext();
    soundEnabled = true;
    soundButton.setAttribute('aria-pressed', 'true');
    await audioContext.resume();
  } catch { mute(); }
});

function playBoundarySound() {
  if (!soundEnabled || audioContext?.state !== 'running') return;
  const duration = .14;
  const buffer = audioContext.createBuffer(1, Math.ceil(duration * audioContext.sampleRate), audioContext.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const source = audioContext.createBufferSource();
  const filter = audioContext.createBiquadFilter();
  const gain = audioContext.createGain();
  filter.type = 'lowpass';
  filter.frequency.value = 1000;
  const start = audioContext.currentTime;
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(.045, start + .045);
  gain.gain.linearRampToValueAtTime(0, start + duration);
  source.buffer = buffer;
  source.connect(filter).connect(gain).connect(audioContext.destination);
  source.onended = () => {
    source.disconnect(); filter.disconnect(); gain.disconnect();
    if (playing === source) playing = null;
  };
  playing = source;
  source.start();
}

function runClickTest() {
  welcomeSlide.classList.add('click-tested');
  document.body.classList.add('welcome-color-test');
  clickTestButton.classList.add('tested');
  welcomeStatus.textContent = 'Click test activated. The welcome slide changed to the primary color.';
}

function runSoundTest() {
  const AudioContextType = window.AudioContext || window.webkitAudioContext;
  soundTestButton.classList.remove('sound-pulse');
  void soundTestButton.offsetWidth;
  soundTestButton.classList.add('tested', 'sound-pulse');
  if (!AudioContextType) {
    welcomeStatus.textContent = 'Sound playback is unavailable in this browser.';
    return;
  }
  try {
    audioContext ??= new AudioContextType();
    audioContext.resume().then(() => {
      if (welcomeTone) {
        try { welcomeTone.stop(); } catch { /* It may already have ended. */ }
      }
      const now = audioContext.currentTime;
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(523.25, now);
      oscillator.frequency.exponentialRampToValueAtTime(783.99, now + 0.18);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.12, now + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
      oscillator.connect(gain).connect(audioContext.destination);
      oscillator.onended = () => {
        oscillator.disconnect();
        gain.disconnect();
        if (welcomeTone === oscillator) welcomeTone = null;
      };
      welcomeTone = oscillator;
      oscillator.start(now);
      oscillator.stop(now + 0.35);
      welcomeStatus.textContent = 'Sound test played.';
    }).catch(() => { welcomeStatus.textContent = 'Sound playback is unavailable.'; });
  } catch {
    welcomeStatus.textContent = 'Sound playback is unavailable.';
  }
}

clickTestButton.addEventListener('click', runClickTest);
soundTestButton.addEventListener('click', runSoundTest);

function svgNode(parent, name, attributes) {
  const node = document.createElementNS(svgNS, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  parent.append(node);
  return node;
}

const tipStyles = [];
for (const [index, key] of chapterKeys.entries()) {
  const layer = screen.querySelector(`.contour-layer[data-chapter="${key}"]`);
  const path = layer.querySelector('.screen-strand');
  const rule = deck.querySelector(`.story-beat[data-chapter="${key}"] .story-rule`);
  layer.style.setProperty('--cycle', `${8 + index}s`);
  layer.style.setProperty('--drift', `${index % 2 ? -3 : 3}px`);
  layer.style.setProperty('--drift-delay', `${index * 0.18}s`);
  layer.style.setProperty('--tip-delay', `${-index * 1.7}s`);
  layer.style.setProperty('--tip-track', `tip-${key}`);
  rule.style.setProperty('--rule-delay', `${2.4 * index}s`);
  const anchors = [];
  const tipFrames = [];
  const level = 0.16 * (index + 1);
  for (let i = 0; i < sampleCount; i++) {
    const x = 5 + (262 * i) / (sampleCount - 1);
    const y = contourY(x, level);
    const anchor = document.createElement('i');
    anchor.className = 'screen-anchor';
    anchor.style.left = `${(100 * x) / 272}%`;
    anchor.style.top = `${(100 * y) / 544}%`;
    layer.append(anchor);
    anchors.push(anchor);
    const angle = Math.atan2(contourY(x + 1, level) - y, 1);
    tipFrames.push(
      `${(100 * i) / (sampleCount - 1)}% { transform: translate3d(${(100 * x) / 272}cqw,${(100 * y) / 544}cqh,0) translateX(-100%) rotate(${angle}rad); opacity:${Math.sin((Math.PI * i) / (sampleCount - 1)).toFixed(2)}; }`
    );
  }
  tipStyles.push(`@keyframes tip-${key} { ${tipFrames.join(' ')} }`);
  const strand = { anchors, path, rule };
  strands.set(key, strand);
  if (!canDraw) continue;
  const segments = [];
  for (let x = 5; x <= 267; x += 2) segments.push(`${x} ${contourY(x, level).toFixed(2)}`);
  path.setAttribute('d', `M${segments.join(' L')}`);
  strand.group = svgNode(ink, 'g', { 'data-chapter': key });
  strand.line = svgNode(strand.group, 'polyline', { class: 'flight', pathLength: 1 });
  strand.sparks = [
    svgNode(strand.group, 'circle', { class: 'spark', r: 2.2 }),
    svgNode(strand.group, 'circle', { class: 'spark-core', r: 1.05 })
  ];
}
const tipSheet = document.createElement('style');
tipSheet.textContent = tipStyles.join('\n');
document.head.append(tipSheet);
const pool = [...strands.values()];

// Endpoints are landmarks in the two canonical scenes. Missing endpoints retract to a tip.
const track = (from, to, color, start, end, via = null) => ({ from, to, color, start, end, via });
const boundaries = [
  ['cover', 'agenda', 820, chapterKeys.map(k => track(`glass:${k}`, `rule:${k}`, k, 140, 680))],
  [
    'agenda',
    'sense',
    780,
    ['top', 'right', 'bottom', 'left', 'divider'].map((edge, i) =>
      track(`rule:${chapterKeys[i]}`, `card:${edge}`, chapterKeys[i], 70, 510)
    )
  ],
  [
    'sense',
    'wand',
    390,
    [track('card:outline', 'qr:outline', 'sense', 80, 390), track('motif:0', 'motif:0', 'sense', 80, 350)]
  ],
  [
    'wand',
    'capture',
    480,
    [track('motif:0', 'motif:0', 'capture', 0, 400), track(null, 'motif:1', 'capture', 160, 400)]
  ],
  [
    'capture',
    'light',
    420,
    [track('motif:0', 'qr:crown', 'capture', 0, 380), track('motif:1', 'motif:0', 'capture', 0, 380)]
  ],
  [
    'light',
    'connect',
    440,
    [track('qr:crown', 'motif:0', 'connect', 0, 440), track('motif:0', 'motif:1', 'connect', 100, 440)]
  ],
  [
    'connect',
    'tag',
    400,
    [track('motif:0', 'motif:0', 'connect', 0, 320), track('motif:1', 'qr:corner', 'connect', 0, 320)]
  ],
  [
    'tag',
    'respond',
    420,
    [track('motif:0', 'motif:0', 'respond', 0, 370), track('motif:1', 'motif:1', 'respond', 140, 420)]
  ],
  [
    'respond',
    'share',
    420,
    [track('motif:0', 'motif:0', 'respond', 0, 310), track('motif:1', 'motif:1', 'respond', 120, 380)]
  ],
  [
    'share',
    'adapt',
    460,
    [
      track('motif:1', 'motif:0', 'adapt', 0, 400),
      track('motif:0', 'motif:1', 'adapt', 140, 460),
      track(null, 'motif:2', 'adapt', 210, 460)
    ]
  ],
  [
    'adapt',
    'ar-space',
    400,
    [
      track('motif:0', 'qr:outline', 'adapt', 120, 400),
      track('motif:1', 'motif:0', 'adapt', 0, 370, { side: 'from', key: 'motif:0', at: 180 }),
      track('motif:2', 'motif:2', 'adapt', 120, 400)
    ]
  ],
  [
    'ar-space',
    'decision',
    500,
    ['left', 'right'].map((side, i) =>
      track(`qr:${side}`, `tree:${side}`, i ? 'respond' : 'sense', 0, 500, { side: 'to', key: 'tree:root', at: 200 })
    )
  ],
  [
    'decision',
    'native',
    420,
    [track('tree:web', null, 'sense', 0, 170), track('tree:native', 'criterion:0', 'respond', 120, 420)]
  ],
  [
    'native',
    'pipeline',
    440,
    [0, 1, 2].map(i =>
      track(`criterion:${i}`, 'ship:node', 'respond', 0, 440, { side: 'from', key: 'criteria-rule', at: 170 })
    )
  ],
  ['pipeline', 'close', 300, [track('ship:last', 'gallery:edge', 'sense', 0, 240)]]
].map(([from, to, duration, tracks]) => ({ name: `${from}-${to}`, from, to, duration, tracks }));
const pairsByName = new Map(boundaries.map(pair => [pair.name, pair]));
for (let index = 0; index < slides.length - 1; index++) {
  const from = slides[index].dataset.scene;
  const to = slides[index + 1].dataset.scene;
  const name = `${from}-${to}`;
  if (!pairsByName.has(name)) pairsByName.set(name, { name, from, to, duration: 360, tracks: [] });
}
const pickupTimes = {
  'wand-capture': 160,
  'capture-light': 140,
  'light-connect': 160,
  'tag-respond': 180,
  'respond-share': 160,
  'share-adapt': 180
};
function classifyMove(from, to, step, entry) {
  if (entry) return 'entry';
  if (from === to) return step === currentStep ? 'idle' : 'build';
  if (Math.abs(to - from) !== 1) return 'jump';
  const a = slides[Math.min(from, to)].dataset.scene;
  const b = slides[Math.max(from, to)].dataset.scene;
  return `${a}-${b}`;
}
function motionAllowed() {
  return (
    !document.hidden &&
    standardMotion.matches &&
    !reducedMotion.matches &&
    typeof Element.prototype.animate === 'function'
  );
}
function setIdle(settled = true) {
  for (const s of slides)
    s.classList.toggle('settled', settled && !activeRun && canDraw && motionAllowed() && s.matches('.active'));
}
function finishMotion(run = activeRun, settle = true) {
  if (run && (run !== activeRun || run.generation !== generation)) return;
  if (run) {
    activeRun = null;
    cancelAnimationFrame(run.frame);
    for (const handle of run.animations) handle.cancel();
    run.outgoingQRGuard?.remove();
    for (const strand of run.leased) strand.group.classList.remove('in-flight');
    slides[run.from].classList.remove('art-exit', 'map-exit');
    slides[run.to].classList.remove('build-change');
    stopSound();
  }
  setIdle(settle);
}
function animate(run, node, frames, options) {
  if (node) run.animations.push(node.animate(frames, options));
}

function syncMotionPreference() {
  finishMotion();
  if (!standardMotion.matches || reducedMotion.matches) mute();
  const disabled = !standardMotion.matches || reducedMotion.matches || !window.AudioContext;
  if (disabled && document.activeElement === soundButton) nextButton.focus({ preventScroll: true });
  soundButton.disabled = disabled;
}
syncMotionPreference();
reducedMotion.addEventListener('change', syncMotionPreference);
standardMotion.addEventListener('change', syncMotionPreference);
document.addEventListener('visibilitychange', () => finishMotion());

function fit() {
  finishMotion();
  const scale = Math.min(window.innerWidth / 1600, window.innerHeight / 900);
  deck.style.transform = `translate(-50%, -50%) scale(${scale})`;
}
window.addEventListener('resize', fit);
document.addEventListener('fullscreenchange', fit);
window.visualViewport?.addEventListener('resize', fit);
window.visualViewport?.addEventListener('scroll', () => finishMotion());
deck.addEventListener(
  'scroll',
  event => {
    if (!activeRun || !slides[current].contains(event.target)) return;
    // Resetting the destination can queue a scroll event after the new cue has started.
    if (
      event.target !== slides[current] ||
      event.target.scrollTop !== activeRun.scrollTop ||
      event.target.scrollLeft !== activeRun.scrollLeft
    )
      finishMotion();
  },
  true
);
fit();

const clamp = (value, low = 0, high = 1) => Math.max(low, Math.min(high, value));
const mix = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);
const between = (a, b, t) => ({ x: mix(a.x, b.x, t), y: mix(a.y, b.y, t) });

function pointOnLine(points, fraction) {
  const position = clamp(fraction) * (points.length - 1);
  const i = Math.floor(position);
  return between(points[i], points[Math.min(i + 1, points.length - 1)], position - i);
}

const motifSamples = new WeakMap();
const point = (x, y) => ({ x, y });
function samples(fn) {
  return Array.from({ length: sampleCount }, (_, i) => fn(i / (sampleCount - 1)));
}
function polyline(vertices) {
  const lengths = [0];
  for (let i = 1; i < vertices.length; i++)
    lengths.push(lengths[i - 1] + Math.hypot(vertices[i].x - vertices[i - 1].x, vertices[i].y - vertices[i - 1].y));
  return samples(t => {
    const d = t * lengths.at(-1);
    const i = lengths.findIndex((v, i) => i > 0 && v >= d);
    return i < 1
      ? vertices[0]
      : between(vertices[i - 1], vertices[i], (d - lengths[i - 1]) / (lengths[i] - lengths[i - 1] || 1));
  });
}
function cardSide(box, radius, side) {
  const { l, t, r, b } = box;
  const centers = [
    point(l + radius, t + radius),
    point(r - radius, t + radius),
    point(r - radius, b - radius),
    point(l + radius, b - radius)
  ];
  const arc = (n, angle) =>
    point(centers[n % 4].x + radius * Math.cos(angle), centers[n % 4].y + radius * Math.sin(angle));
  const angle = ((-135 + side * 90) * Math.PI) / 180;
  const edge = angle + Math.PI / 4;
  return samples(t => {
    if (t < 0.125) return arc(side, mix(angle, edge, t / 0.125));
    if (t > 0.875) return arc(side + 1, mix(edge, edge + Math.PI / 4, (t - 0.875) / 0.125));
    return between(arc(side, edge), arc(side + 1, edge), (t - 0.125) / 0.75);
  });
}
function measureAnchors(slide, pair, canonicalSource, origin, step) {
  const cache = new Map();
  const boxes = new Map();
  const box = (el, pad = 0) => {
    if (!boxes.has(el)) boxes.set(el, el.getBoundingClientRect());
    const r = boxes.get(el);
    return {
      l: r.left - origin.x - pad,
      r: r.right - origin.x + pad,
      t: r.top - origin.y - pad,
      b: r.bottom - origin.y + pad
    };
  };
  const line = (a, b) => samples(t => between(a, b, t));
  const top = r => line(point(r.l, r.t), point(r.r, r.t));
  const select = sel => slide.querySelector(sel);
  function measure(ref) {
    const [type, key] = ref.split(':');
    if (type === 'glass')
      return strands.get(key).anchors.map(a => {
        const b = box(a);
        return point(b.l, b.t);
      });
    if (type === 'rule') {
      const r = box(strands.get(key).rule);
      return line(point(r.l, (r.t + r.b) / 2), point(r.r, (r.t + r.b) / 2));
    }
    if (type === 'motif') {
      const path = select(`.scene-motif [data-stroke="${key}"]`);
      if (!path) return null;
      if (!motifSamples.has(path)) {
        const length = path.getTotalLength();
        motifSamples.set(
          path,
          samples(t => path.getPointAtLength(t * length))
        );
      }
      const matrix = path.getScreenCTM();
      return motifSamples.get(path).map(p => {
        const css = p.matrixTransform(matrix);
        return point(css.x - origin.x, css.y - origin.y);
      });
    }
    if (type === 'card' || type === 'qr' || type === 'gallery') {
      const card = type === 'card';
      const el = select(card ? '.chapter-code' : '.qr-frame');
      const pad = card ? 0 : 8;
      const r = box(el, pad);
      if (key === 'divider') return top(box(el.querySelector('.code-foot')));
      if (type === 'gallery') return line(point(r.r - 64, r.t), point(r.r - 12, r.t));
      const radius = Math.min(
        (r.r - r.l) / 3,
        (parseFloat(getComputedStyle(el).borderTopLeftRadius) * (r.r - r.l - 2 * pad)) / el.offsetWidth + pad
      );
      const sides = ['top', 'right', 'bottom', 'left'];
      // A card edge includes half of each adjoining corner, so all four endpoints meet.
      if (card && sides.includes(key)) return cardSide(r, radius, sides.indexOf(key));
      if (key === 'corner')
        return polyline([
          point(r.r - 56, r.t),
          point(r.r - radius, r.t),
          point(r.r, r.t + radius),
          point(r.r, r.t + 40)
        ]);
      const order = key === 'crown' ? [3, 0, 1] : key === 'left' ? [2, 3] : key === 'right' ? [0, 1] : [0, 1, 2, 3];
      const edges = order.map(side => cardSide(r, radius, side));
      return samples(t => {
        const i = Math.min(edges.length - 1, Math.floor(t * edges.length));
        return pointOnLine(edges[i], t * edges.length - i);
      });
    }
    if (type === 'tree') {
      if (key === 'native' || key === 'web') return top(box(select(`.${key}-branch`)));
      const r = box(select('.decision-connect'));
      const x = (r.l + r.r) / 2,
        y = (r.t + r.b) / 2;
      if (key === 'root') return samples(() => point(x, r.t));
      const branch = box(select(key === 'left' ? '.web-branch' : '.native-branch'));
      const end = (branch.l + branch.r) / 2;
      return polyline([point(x, r.t), point(x, y), point(end, y), point(end, r.b)]);
    }
    if (type === 'criterion')
      return Number(key) <= step ? top(box(select(`.native-signal[data-step="${key}"]`))) : null;
    if (type === 'criteria-rule') {
      const first = box(select('.native-signal'));
      const last = box(select(`.native-signal[data-step="${step}"]`));
      return line(point(first.l, first.t), point(last.r, first.t));
    }
    if (type === 'ship') {
      if (key === 'node') return top(box(select('.ship-node')));
      const arrow = select(`.ship-arrow[data-step="${step}"]`);
      if (!arrow) return top(box(select('.ship-node')));
      const r = box(arrow);
      return line(point(r.l, (r.t + r.b) / 2), point(r.r, (r.t + r.b) / 2));
    }
  }
  const remember = ref => {
    if (ref && !cache.has(ref)) cache.set(ref, measure(ref));
  };
  for (const track of pair.tracks) {
    remember(canonicalSource ? track.from : track.to);
    if (track.via?.side === (canonicalSource ? 'from' : 'to')) remember(track.via.key);
  }
  return cache;
}

function visibleBounds(origin, slide) {
  const box = slide.getBoundingClientRect();
  const stage = deck.getBoundingClientRect();
  return {
    left: Math.max(origin.left, stage.left, box.left) - origin.x,
    right: Math.min(origin.right, stage.right, box.right) - origin.x,
    top:
      Math.max(origin.top, stage.top, box.top, document.querySelector('.top-hud').getBoundingClientRect().bottom) -
      origin.y,
    bottom:
      Math.min(
        origin.bottom,
        stage.bottom,
        box.bottom,
        document.querySelector('.bottom-hud').getBoundingClientRect().top
      ) - origin.y
  };
}

// Measure the content only once. The frame loop writes geometry in overlay-local CSS pixels.
function maskContent(origin, bounds, slide, run, fadingSource) {
  const base = overlay.querySelector('.motion-bounds');
  base.setAttribute('x', bounds.left);
  base.setAttribute('y', bounds.top);
  base.setAttribute('width', Math.max(0, bounds.right - bounds.left));
  base.setAttribute('height', Math.max(0, bounds.bottom - bounds.top));
  const holes = overlay.querySelector('.motion-exclusions');
  holes.replaceChildren();
  const range = document.createRange();
  const selectors =
    'h1,h2,h3,.kicker,.lead,.cover-sub,.speaker-line,.story-beat b,.story-beat small,.sample-title,.code-foot,.device-note,.example-note,.demo-copy a,.close-links a,.decision-root,.native-signal p,.ship-node p,pre,.qr-frame';
  for (const item of slide.querySelectorAll(selectors)) {
    if (run.kind === 'cover-agenda' && run.forward) continue;
    if (run.kind === 'agenda-sense' && run.forward && item.matches('pre')) continue;
    const block = item.matches('pre,.qr-frame');
    range.selectNodeContents(item);
    const marker = item.querySelector('[data-motion-marker]');
    if (marker) range.setStartAfter(marker);
    const rects = block ? [item.getBoundingClientRect()] : range.getClientRects();
    for (const rect of rects) {
      if (!rect.width || !rect.height) continue;
      svgNode(holes, 'rect', {
        x: rect.x - origin.x - 3,
        y: rect.y - origin.y - 2,
        width: rect.width + 6,
        height: rect.height + 4,
        fill: item.matches('.qr-frame,pre') ? 'black' : '#202020'
      });
    }
  }
  const oldQR = fadingSource?.querySelector('.qr-frame');
  if (oldQR) {
    const r = oldQR.getBoundingClientRect();
    run.outgoingQRGuard = svgNode(holes, 'rect', {
      x: r.x - origin.x - 2,
      y: r.y - origin.y - 2,
      width: r.width + 4,
      height: r.height + 4,
      fill: 'black'
    });
  }
}

// Clip each segment, including segments whose two endpoints lie outside the viewport.
function visiblePoint(points, bounds) {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      dx = b.x - a.x,
      dy = b.y - a.y;
    let lo = 0,
      hi = 1;
    for (const [direction, room] of [
      [-dx, a.x - bounds.left],
      [dx, bounds.right - a.x],
      [-dy, a.y - bounds.top],
      [dy, bounds.bottom - a.y]
    ]) {
      if (!direction && room < 0) {
        hi = -1;
        break;
      }
      if (direction < 0) lo = Math.max(lo, room / direction);
      if (direction > 0) hi = Math.min(hi, room / direction);
    }
    if (lo <= hi) return between(a, b, (lo + hi) / 2);
  }
  return null;
}
function prepareRoutes(run, source, destination) {
  const left = run.forward ? source : destination;
  const right = run.forward ? destination : source;
  for (const [index, track] of run.pair.tracks.entries()) {
    let a = left.get(track.from),
      b = right.get(track.to);
    // A build that is still hidden supplies no geometry in either direction.
    if ((track.from && !a) || (track.to && !b)) continue;
    if (!a) {
      const sourceShape = left.get(run.pair.tracks[0].from);
      a = samples(() => sourceShape?.at(-1) || b[0]);
    }
    if (!b) b = samples(() => a.at(-1));
    if (run.kind === 'agenda-sense' && index === 2) a = [...a].reverse();
    const av = visiblePoint(a, run.bounds),
      bv = visiblePoint(b, run.bounds);
    if (!av && !bv) continue;
    let via = track.via ? (track.via.side === 'from' ? left : right).get(track.via.key) : null;
    let viaAt = track.via?.at;
    if (run.kind === 'agenda-sense' && (index === 1 || index === 3)) {
      // Pull the two side rails into their respective gutters before turning them upright.
      const x = b[(sampleCount - 1) / 2].x + (index === 1 ? 2 : -2);
      via = samples(t => point(x + (t - 0.5) * 3, a[0].y));
      viaAt = 250;
    }
    if (index === 0 && pickupTimes[run.kind]) {
      viaAt = pickupTimes[run.kind];
      // First lift an identifiable piece of the departing mark; then reshape it at the new edge.
      via = samples(t => {
        const lifted = between(pointOnLine(a, 0.24 + 0.76 * t), pointOnLine(b, t), 0.13);
        return point(lifted.x, lifted.y - 4);
      });
      if (run.kind === 'tag-respond') {
        const tip = via.at(-1);
        via = samples(t => point(tip.x + (t - 1) * 22, tip.y + (1 - t) * 13));
      }
    }
    const strand = pool[index];
    const local = !av || !bv;
    run.routes.push({
      track,
      a,
      b,
      via,
      viaAt,
      local,
      visible: av || bv,
      edge: av ? a : b,
      arriving: run.forward ? !!bv : !!av,
      strand,
      index
    });
    strand.group.dataset.chapter = track.color;
    strand.group.classList.add('in-flight');
    run.leased.push(strand);
  }
}
function drawRoute(run, route, elapsed) {
  const { track, strand, index } = route;
  const time = run.forward ? elapsed : run.pair.duration - elapsed;
  const at = clamp((time - track.start) / (track.end - track.start));
  let from = route.a,
    to = route.b,
    t = ease(at);
  let opacity = 1;
  const opening = run.kind === 'cover-agenda';
  const assembly = run.kind === 'agenda-sense';
  if (route.local) {
    const p = clamp(elapsed / 160);
    opacity = Math.sin(Math.PI * p);
    from = route.edge;
    to = route.edge;
    t = route.arriving ? ease(p) : 1 - ease(p);
  } else if (route.via) {
    if (time < route.viaAt) {
      to = route.via;
      t = ease(clamp((time - track.start) / (route.viaAt - track.start)));
    } else {
      from = route.via;
      t = ease(clamp((time - route.viaAt) / (track.end - route.viaAt)));
    }
  }
  const arc = opening ? Math.sin(Math.PI * t) * Math.min(24, (run.bounds.right - run.bounds.left) * 0.035) : 0;
  const coords = from.map((p, i) => {
    if (route.local) return between(route.visible, p, 0.88 + 0.12 * t);
    const q = between(p, to[i], t);
    q.y += arc * (index - 2) * 0.24 * Math.sin((Math.PI * i) / (sampleCount - 1));
    return q;
  });
  if (!route.local) {
    const end = run.forward ? track.end : run.pair.duration - track.start;
    if (opening || assembly) opacity = clamp((end + 14 - elapsed) / 16);
    else if (run.forward && track.to === null) opacity = 1 - ease(at);
    else opacity = clamp((end + 35 - elapsed) / 60);
    if (!opening && !assembly && track.from === null && at === 0) opacity = 0;
  }
  strand.line.setAttribute('points', coords.map(p => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' '));
  strand.line.setAttribute('stroke-width', opening ? 1.65 : 1.7);
  strand.line.style.opacity = opacity;
  const phase = run.forward ? at : 1 - at;
  for (const [i, spark] of strand.sparks.entries()) {
    const q = pointOnLine(coords, clamp(phase - i * 0.12));
    const b = run.bounds;
    const inset = Math.min(q.x - b.left, b.right - q.x, q.y - b.top, b.bottom - q.y);
    spark.style.opacity =
      opening || route.local ? 0 : Math.sin(Math.PI * phase) * 0.72 * opacity * clamp((inset - 6) / 4);
    spark.setAttribute(
      'transform',
      `translate(${clamp(q.x, b.left + 6, b.right - 6).toFixed(2)} ${clamp(q.y, b.top + 6, b.bottom - 6).toFixed(2)})`
    );
  }
}

function playEntry(run) {
  const pose = getComputedStyle(phone);
  animate(
    run,
    phone,
    [
      { transform: pose.getPropertyValue('--entry-pose').trim() },
      { transform: pose.getPropertyValue('--pose').trim() }
    ],
    { duration: 600, easing: 'cubic-bezier(.2,.72,.22,1)' }
  );
  animate(
    run,
    screen.querySelector('.glass-reflection'),
    [
      { opacity: 0, transform: 'translateX(-120%)' },
      { opacity: 0.95, offset: 0.35 },
      { opacity: 0, transform: 'translateX(135%)' }
    ],
    { duration: 580, easing: 'ease-out' }
  );
  for (const [i, key] of chapterKeys.entries()) {
    const strand = strands.get(key);
    animate(run, strand.path, [{ opacity: 0.28 }, { opacity: 1 }], {
      duration: 400,
      delay: i * 22,
      fill: 'backwards'
    });
  }
}

function playWelcomeCover(run) {
  const from = slides[run.from];
  const to = slides[run.to];
  from.classList.add('welcome-exit');
  const easing = 'cubic-bezier(.2,.72,.22,1)';
  animate(run, from.querySelector('.welcome-copy'), [
    { opacity: 1, transform: 'translateY(0)' },
    { opacity: 0, transform: 'translateY(-12px)' }
  ], { duration: 260, easing, fill: 'forwards' });
  animate(run, from.querySelector('.welcome-tests'), [
    { opacity: 1, transform: 'translateY(0)' },
    { opacity: 0, transform: 'translateY(10px)' }
  ], { duration: 220, easing, fill: 'forwards' });
  leave(run, from, 760);
  animate(run, to.querySelector('.cover-copy'), [
    { opacity: 0, transform: 'translateY(16px)' },
    { opacity: 1, transform: 'translateY(0)' }
  ], { delay: 300, duration: 620, easing });
  animate(run, to.querySelector('.cover-art'), [
    { opacity: 0, transform: 'translateY(22px) scale(.985)' },
    { opacity: 1, transform: 'translateY(0) scale(1)' }
  ], { delay: 150, duration: 720, easing });
}

function appear(run, node, delay, duration) {
  animate(run, node, [{ opacity: 0 }, { opacity: 1 }], { delay, duration, fill: 'backwards' });
}
function leave(run, node, duration) {
  animate(
    run,
    node,
    [
      { visibility: 'visible', opacity: 1 },
      { visibility: 'visible', opacity: 0 }
    ],
    duration
  );
  if (run.outgoingQRGuard) {
    // Protect every pixel of the outgoing white frame through the last visible fade frame.
    animate(run, run.outgoingQRGuard, [{ opacity: 1 }, { opacity: 0 }], {
      duration, easing: 'step-end', fill: 'forwards'
    });
  }
}
function revealCode(run, slide) {
  const pre = slide.querySelector('pre');
  const rect = pre.getBoundingClientRect();
  const b = run.bounds;
  const origin = overlay.getBoundingClientRect();
  if (rect.top - origin.y >= b.bottom || rect.bottom - origin.y <= b.top || !CSS.supports('clip-path', 'inset(0)'))
    return;
  const lines = Math.max(1, Math.round(pre.clientHeight / parseFloat(getComputedStyle(pre).lineHeight)));
  animate(run, pre, [{ clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0% 0)' }], {
    delay: 510,
    duration: 270,
    easing: `steps(${lines}, end)`,
    fill: 'backwards'
  });
}
function playBuild(run, slide) {
  if (run.toStep <= run.fromStep) {
    const latest = slide.querySelector(`[data-step="${run.fromStep}"]`);
    animate(run, latest, [{ opacity: 1 }, { opacity: 0 }], 150);
    return;
  }
  const signal = slide.querySelector(`.native-signal[data-step="${run.toStep}"]`);
  if (signal) {
    const rest = getComputedStyle(signal).borderTopColor;
    animate(run, signal, [{ borderTopColor: rest }, { borderTopColor: '#dec9ff' }, { borderTopColor: rest }], 160);
  } else {
    const connector = slide.querySelector(`.ship-arrow[data-step="${run.toStep}"]`);
    animate(run, connector, [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)' }], 180);
  }
}
function stagePair(run) {
  const from = slides[run.from],
    to = slides[run.to];
  const opening = run.kind === 'cover-agenda',
    assembly = run.kind === 'agenda-sense';
  if (opening && run.forward) {
    from.classList.add('art-exit');
    animate(run, phone, [run.coverPose, run.coverPose], 140);
    leave(run, from, 140);
    for (const label of to.querySelectorAll('.story-copy,.chapter-number,.story-beat b,.story-beat small'))
      appear(run, label, 680, 140);
    for (const strand of strands.values()) appear(run, strand.rule, 668, 12);
    return;
  }
  if (from.matches('.story-slide')) from.classList.add('map-exit');
  leave(run, from, assembly ? 120 : 100);
  if (opening || assembly) {
    if (!run.forward) {
      // Back immediately exposes the destination's full copy; decoration retraces its route.
      const resting = opening ? to.querySelectorAll('.screen-strand') : to.querySelectorAll('.story-rule');
      for (const stroke of resting) appear(run, stroke, run.pair.duration - 90, 90);
      return;
    }
    const card = to.querySelector('.chapter-code');
    const rest = getComputedStyle(card);
    animate(run, card, [{ backgroundColor: 'transparent' }, { backgroundColor: rest.backgroundColor }], {
      delay: 100,
      duration: 360,
      fill: 'backwards'
    });
    animate(run, card, [{ borderColor: 'transparent' }, { borderColor: rest.borderTopColor }], {
      delay: 470,
      duration: 40,
      fill: 'backwards'
    });
    appear(run, to.querySelector('.chapter-copy'), 65, 135);
    for (const label of card.querySelectorAll('.sample-title,.code-foot,.scene-motif')) appear(run, label, 360, 150);
    revealCode(run, to);
    animate(
      run,
      card.querySelector('.flick-threshold'),
      [{ backgroundColor: 'transparent' }, { backgroundColor: '#304b4f' }, { backgroundColor: 'transparent' }],
      { delay: 665, duration: 115 }
    );
    return;
  }
  const copy = to.querySelector('.chapter-copy,.demo-copy,.slide-head,.close-copy');
  if (run.forward && to.dataset.scene !== 'close') appear(run, copy, 65, 155);
  const code = to.querySelector('.chapter-code');
  if (code) appear(run, code, 45, 155);
  const qr = to.querySelector('.qr-frame');
  if (qr && to.dataset.scene !== 'close') appear(run, qr, 0, 110);
  if (run.kind === 'ar-space-decision' && run.forward) appear(run, to.querySelector('.decision-connect'), 405, 95);
  const motif = to.querySelector('.scene-motif');
  if (motif) appear(run, motif, Math.max(0, run.pair.duration - 130), 130);
  if (motif && run.forward && (run.kind === 'wand-capture' || run.kind === 'capture-light')) {
    animate(run, motif, [{ filter: 'brightness(1)' }, { filter: 'brightness(1.65)' }, { filter: 'brightness(1)' }], {
      delay: run.pair.duration - 105,
      duration: 105
    });
  }
}
function playMove(run, source, origin) {
  const to = slides[run.to];
  if (run.kind === 'welcome-cover' && run.forward) playWelcomeCover(run);
  else if (run.kind === 'entry' && slides[run.to].dataset.scene === 'cover') playEntry(run);
  else if (run.kind === 'build') playBuild(run, to);
  else if (run.pair && !run.pair.tracks.length) {
    leave(run, slides[run.from], 150);
    const copy = to.querySelector('.chapter-copy,.demo-copy,.slide-head,.close-copy');
    const code = to.querySelector('.chapter-code');
    const qr = to.querySelector('.qr-frame');
    if (copy) appear(run, copy, 55, 190);
    if (code) appear(run, code, 90, 210);
    if (qr && to.dataset.scene !== 'close') appear(run, qr, 130, 210);
  }
  else if (source) {
    const destination = measureAnchors(to, run.pair, !run.forward, origin, run.toStep);
    run.bounds = visibleBounds(origin, to);
    prepareRoutes(run, source, destination);
    const crossing = run.pair.to === 'sense' || ['wand', 'light', 'tag', 'share'].includes(run.pair.from);
    if (crossing) playBoundarySound();
    if (run.routes.length) {
      const full = run.routes.some(route => !route.local && route.track.to !== null);
      maskContent(origin, run.bounds, to, run, full ? slides[run.from] : null);
      if (full) stagePair(run);
      const duration = full ? run.pair.duration : 160;
      const start = performance.now();
      function draw(now) {
        if (activeRun !== run || run.generation !== generation) return;
        const elapsed = Math.max(0, now - start);
        for (const route of run.routes) drawRoute(run, route, elapsed);
        if (elapsed >= duration) finishMotion(run);
        else run.frame = requestAnimationFrame(draw);
      }
      draw(start);
      return;
    }
  }
  Promise.all(run.animations.map(handle => handle.finished.catch(() => {}))).then(() => finishMotion(run));
}
function uncoverOnInteraction(target) {
  if (!activeRun?.forward) return;
  if (
    (activeRun.kind === 'agenda-sense' && target?.closest?.('.active .chapter-code')) ||
    (activeRun.kind === 'cover-agenda' && target?.closest?.('.active .story-beat,.active .story-copy'))
  )
    finishMotion();
}
deck.addEventListener('pointerdown', event => uncoverOnInteraction(event.target), true);
deck.addEventListener('focusin', event => uncoverOnInteraction(event.target), true);
document.addEventListener('selectionchange', () => {
  const selection = getSelection();
  if (!selection?.isCollapsed) uncoverOnInteraction(selection?.anchorNode?.parentElement);
});

function maxStep(slide) {
  const steps = [...slide.querySelectorAll('[data-step]')].map(el => Number(el.dataset.step));
  return Math.max(steps.length ? Math.max(...steps) : 0, Number(slide.dataset.steps) || 0);
}

function paint(reversingBuild = false) {
  slides.forEach((slide, index) => {
    const active = index === current;
    if (active && slide.dataset.scene === 'welcome') slide.classList.remove('welcome-exit');
    slide.classList.toggle('active', active);
    slide.inert = !active;
    slide.setAttribute('aria-hidden', String(!active));
    slide.querySelectorAll('[data-step]').forEach(el => {
      const step = Number(el.dataset.step);
      const shown = active && step <= currentStep;
      el.inert = !shown;
      el.setAttribute('aria-hidden', String(!shown));
      el.classList.toggle('revealed', shown);
      el.classList.toggle('current-step', active && step === currentStep);
    });
  });
  progress.style.width = `${((current + 1) / slides.length) * 100}%`;
  counter.textContent = `${String(current + 1).padStart(2, '0')} / ${String(slides.length).padStart(2, '0')}`;
  const activeSlide = slides[current];
  let announcement = `Slide ${current + 1} of ${slides.length}, ${activeSlide.dataset.label}.`;
  const buildHeading = activeSlide.querySelector(`[data-step="${currentStep}"] h3`);
  if (buildHeading) {
    const prefix = reversingBuild ? 'Back to build' : 'Build';
    announcement += ` ${prefix} ${currentStep + 1} of ${maxStep(activeSlide) + 1}, ${buildHeading.textContent}.`;
  }
  if (slideStatus.textContent !== announcement) slideStatus.textContent = announcement;
  previousButton.setAttribute('aria-disabled', String(current === 0 && currentStep === 0));
  nextButton.setAttribute('aria-disabled', String(current === slides.length - 1 && currentStep === maxStep(slides[current])));
  document.title = `${slides[current].dataset.label} · Phone Superpowers`;
  document.body.classList.toggle('welcome-start', slides[current] === welcomeSlide);
  document.body.classList.toggle('welcome-color-test', slides[current] === welcomeSlide && currentStep >= 1 && welcomeSlide.classList.contains('click-tested'));
  history.replaceState(null, '', `#${current + 1}`);
}

function go(index, dir = Math.sign(index - current) || 1, step, entry = false) {
  const to = clamp(index, 0, slides.length - 1);
  const nextSlide = slides[to];
  const lastStep = maxStep(nextSlide);
  const nextStep = clamp(step ?? (dir < 0 ? lastStep : 0), 0, lastStep);
  const kind = classifyMove(current, to, nextStep, entry);
  if (kind === 'idle') return;
  const from = current;
  const forward = to > from;
  const previousSlide = slides[from];
  const pair = pairsByName.get(kind);
  const allowed = motionAllowed();
  const origin = allowed && canDraw && pair ? overlay.getBoundingClientRect() : null;
  const livePhone = origin && slides[from].dataset.scene === 'cover' ? getComputedStyle(phone) : null;
  const coverPose = livePhone ? { transform: livePhone.transform } : null;
  if (livePhone && Number(livePhone.opacity) < 1) coverPose.opacity = livePhone.opacity;
  const previousStep = currentStep;
  const source = origin ? measureAnchors(previousSlide, pair, forward, origin, previousStep) : null;
  finishMotion(activeRun, false);
  generation++;
  const reversingBuild = kind === 'build' && nextStep < currentStep;
  const focus = document.activeElement;
  if ((from !== to && previousSlide.contains(focus)) ||
      (reversingBuild && Number(focus?.closest('[data-step]')?.dataset.step) > nextStep)) {
    nextSlide.setAttribute('tabindex', '-1');
    nextSlide.focus({ preventScroll: true });
  }
  current = to;
  currentStep = nextStep;
  if (to !== from) {
    nextSlide.scrollTop = 0;
    nextSlide.scrollLeft = 0;
    if (to > 0) startTalkTimer();
  }
  if (allowed && kind === 'build') nextSlide.classList.add('build-change');
  paint(reversingBuild);
  if (from === to && nextSlide.dataset.scene === 'welcome') {
    if (nextStep > previousStep) {
      if (nextStep === 1) clickTestButton.click();
      if (nextStep === 2) soundTestButton.click();
    } else if (nextStep < previousStep) {
      if (nextStep < 2) soundTestButton.classList.remove('tested', 'sound-pulse');
      if (nextStep < 1) {
        welcomeSlide.classList.remove('click-tested');
        document.body.classList.remove('welcome-color-test');
        clickTestButton.classList.remove('tested');
      }
      welcomeStatus.textContent = 'Welcome tests reset.';
    }
  }
  if (!allowed) return;
  const run = {
    generation, kind, pair, from, to, fromStep: previousStep, toStep: nextStep, forward, coverPose, animations: [], leased: [], routes: [], frame: 0,
    scrollTop: nextSlide.scrollTop, scrollLeft: nextSlide.scrollLeft
  };
  activeRun = run;
  playMove(run, source, origin);
}

function next() {
  if (currentStep < maxStep(slides[current])) go(current, 1, currentStep + 1);
  else if (current < slides.length - 1) go(current + 1, 1);
}

function previous() {
  if (currentStep > 0) go(current, -1, currentStep - 1);
  else if (current > 0) go(current - 1, -1);
}

const editable = 'input,textarea,select,[contenteditable]:not([contenteditable="false"])';

window.addEventListener('keydown', event => {
  if (event.repeat) return;
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.target.closest?.(editable)) return;
  switch (event.key) {
    case 'ArrowRight': case ' ':
      event.preventDefault(); next(); break;
    case 'ArrowLeft':
      event.preventDefault(); previous(); break;
    case 'f': case 'F':
      event.preventDefault();
      if (document.fullscreenElement) document.exitFullscreen?.();
      else document.documentElement.requestFullscreen?.();
      break;
  }
});

window.addEventListener('hashchange', () => {
  const target = Number(location.hash.slice(1));
  if (Number.isInteger(target) && target >= 1 && target <= slides.length && target - 1 !== current) go(target - 1);
});

function urlForDemo(slide) {
  if (slide.dataset.gameUrl) return new URL(slide.dataset.gameUrl).href;
  const url = new URL('demo/', 'https://jaga3421.github.io/phone-superpowers/');
  if (slide.dataset.demoTarget) url.hash = slide.dataset.demoTarget;
  return url.href;
}
document.querySelectorAll('.demo-url').forEach(el => {
  const url = urlForDemo(el.closest('.slide'));
  el.href = url;
  el.textContent = url.replace(/^https?:\/\//, '');
});
document.querySelectorAll('.game-url').forEach(el => {
  const url = urlForDemo(el.closest('.slide'));
  el.href = url;
  el.textContent = url.replace(/^https?:\/\//, '');
});
go(current, 1, 0, true);
document.getElementById('deck-icons').addEventListener('load', () => {
  window.lucide?.createIcons({ attrs: { 'stroke-width': 1.7 } });
});

// The deck and all direct links work immediately, independently of QR rendering.
const qrLibrary = document.createElement('script');
qrLibrary.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js';
qrLibrary.async = true;
qrLibrary.onload = () => {
  document.querySelectorAll('[data-qr], [data-game-qr]').forEach(el => {
    try {
      new QRCode(el, { text: urlForDemo(el.closest('.slide')), width: 400, height: 400, correctLevel: QRCode.CorrectLevel.M });
      el.closest('.qr-frame').classList.add('qr-ready');
    } catch { /* The adjacent link remains available for unsupported URLs. */ }
  });
};
document.head.append(qrLibrary);
