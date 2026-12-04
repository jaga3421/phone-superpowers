'use strict';

const deck = document.getElementById('deck');
const slides = [...deck.querySelectorAll('.slide')];
const progress = document.getElementById('progress');
const counter = document.getElementById('counter');
let current = Math.max(0, Math.min(slides.length - 1, (Math.trunc(Number(location.hash.slice(1))) || 1) - 1));
let currentStep = 0;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const soundButton = document.getElementById('sound');
const previousButton = document.getElementById('prev');
const nextButton = document.getElementById('next');
const slideStatus = document.getElementById('slide-status');
const overlay = document.querySelector('.motion-overlay');
const ink = overlay.querySelector('.motion-ink');
const phone = deck.querySelector('.phone-hero');
const screen = phone.querySelector('.phone-screen');
const screenArt = screen.querySelector('.screen-traces');
const svgNS = 'http://www.w3.org/2000/svg';
const canDraw = typeof overlay.createSVGPoint === 'function';
const chapterKeys = ['sense', 'capture', 'connect', 'respond', 'adapt'];
const sampleCount = 9;
const strands = new Map();
let activeRun = null;
let generation = 0;
let audioContext;
let playing;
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
    talkTimer.textContent = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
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
  if (reducedMotion.matches) return;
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

function svgNode(parent, name, attributes) {
  const node = document.createElementNS(svgNS, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  parent.append(node);
  return node;
}

for (const [index, key] of chapterKeys.entries()) {
  const path = screenArt.querySelector(`[data-chapter="${key}"]`);
  const rule = deck.querySelector(`.story-beat[data-chapter="${key}"] .story-rule`);
  const level = .16 * (index + 1);
  const samples = [];
  const anchors = [];
  for (let i = 0; i < sampleCount; i++) {
    const x = 5 + 262 * i / (sampleCount - 1);
    const y = contourY(x, level);
    samples.push({ x, y });
    const anchor = document.createElement('i');
    anchor.className = 'screen-anchor';
    anchor.style.left = `${100 * x / 272}%`;
    anchor.style.top = `${100 * y / 544}%`;
    screen.append(anchor);
    anchors.push(anchor);
  }
  const strand = { anchors, samples, path, rule };
  strands.set(key, strand);
  if (!canDraw) continue;
  const segments = [];
  for (let x = 5; x <= 267; x += 2) segments.push(`${x} ${contourY(x, level).toFixed(2)}`);
  path.setAttribute('d', `M${segments.join(' L')}`);
  strand.trail = svgNode(overlay.querySelector('defs'), 'linearGradient', {
    id: `trail-${key}`, 'data-chapter': key, gradientUnits: 'userSpaceOnUse'
  });
  svgNode(strand.trail, 'stop', { offset: '0%', 'stop-color': 'var(--strand)', 'stop-opacity': 0 });
  svgNode(strand.trail, 'stop', { offset: '100%', 'stop-color': 'var(--strand)' });
  strand.group = svgNode(ink, 'g', { 'data-chapter': key });
  strand.line = svgNode(strand.group, 'polyline', { class: 'flight' });
  strand.sparks = [
    svgNode(strand.group, 'circle', { class: 'spark', 'data-chapter': key, r: 3.2 }),
    svgNode(strand.group, 'circle', { class: 'spark-core', r: 1.6 })
  ];
}

function classifyMove(from, to, step, entry) {
  if (entry) return 'entry';
  if (from === to) return step === currentStep ? 'idle' : 'build';
  if (Math.abs(to - from) !== 1) return 'jump';
  const first = slides[Math.min(from, to)];
  const second = slides[Math.max(from, to)];
  if (first.matches('.cover')) return 'opening';
  if (first.matches('.story-slide')) return 'chapter';
  if (first.matches('.capability-slide') && first.dataset.chapter === second.dataset.chapter) return 'checkpoint';
  if (first.matches('.demo-slide') && second.matches('.capability-slide')) return 'chapter';
  return 'dissolve';
}

function motionAllowed() {
  return !document.hidden && !reducedMotion.matches && typeof Element.prototype.animate === 'function';
}

function finishMotion(run = activeRun) {
  if (!run || run !== activeRun || run.generation !== generation) return;
  activeRun = null;
  cancelAnimationFrame(run.frame);
  for (const handle of run.animations) handle.cancel();
  for (const strand of run.leased) strand.group.classList.remove('in-flight');
  for (const strand of run.entrySparks) {
    const spark = strand.sparks[0];
    spark.classList.remove('screen-glint');
    strand.group.append(spark);
  }
  slides[0].classList.remove('art-exit');
  stopSound();
}

function animate(run, node, frames, options) {
  run.animations.push(node.animate(frames, options));
}

function syncMotionPreference() {
  finishMotion();
  if (reducedMotion.matches) mute();
  const disabled = reducedMotion.matches || !window.AudioContext;
  if (disabled && document.activeElement === soundButton) nextButton.focus({ preventScroll: true });
  soundButton.disabled = disabled;
}
syncMotionPreference();
reducedMotion.addEventListener('change', syncMotionPreference);
document.addEventListener('visibilitychange', () => { if (document.hidden) finishMotion(); });

function fit() {
  finishMotion();
  const scale = Math.min(window.innerWidth / 1600, window.innerHeight / 900);
  deck.style.transform = `translate(-50%, -50%) scale(${scale})`;
}
window.addEventListener('resize', fit);
document.addEventListener('fullscreenchange', fit);
window.visualViewport?.addEventListener('resize', fit);
window.visualViewport?.addEventListener('scroll', () => finishMotion());
deck.addEventListener('scroll', event => {
  if (!activeRun || !slides[current].contains(event.target)) return;
  // Resetting the destination can queue a scroll event after the new cue has started.
  if (event.target !== slides[current] || event.target.scrollTop !== activeRun.scrollTop ||
      event.target.scrollLeft !== activeRun.scrollLeft) finishMotion();
}, true);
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

function measureAnchors(slide, keys, origin) {
  const measured = new Map();
  for (const key of keys) {
    const strand = strands.get(key);
    let points;
    if (slide.matches('.cover')) {
      points = strand.anchors.map(anchor => {
        const rect = anchor.getBoundingClientRect();
        return { x: rect.x - origin.x, y: rect.y - origin.y };
      });
    } else if (slide.matches('.story-slide')) {
      const rect = strand.rule.getBoundingClientRect();
      points = strand.samples.map((_, i) => ({
        x: rect.left - origin.x + rect.width * i / (sampleCount - 1),
        y: rect.top - origin.y + rect.height / 2
      }));
    } else {
      const rect = slide.querySelector('[data-motion-marker]').getBoundingClientRect();
      points = [{ x: rect.left - origin.x + rect.width / 2, y: rect.top - origin.y + rect.height / 2 }];
    }
    measured.set(key, points);
  }
  return measured;
}

function visibleBounds(origin, slide) {
  const box = slide.getBoundingClientRect();
  const stage = deck.getBoundingClientRect();
  return {
    left: Math.max(origin.left, stage.left, box.left) - origin.x,
    right: Math.min(origin.right, stage.right, box.right) - origin.x,
    top: Math.max(origin.top, stage.top, box.top, document.querySelector('.top-hud').getBoundingClientRect().bottom) - origin.y,
    bottom: Math.min(origin.bottom, stage.bottom, box.bottom, document.querySelector('.bottom-hud').getBoundingClientRect().top) - origin.y
  };
}

// Measure the content only once. The frame loop writes geometry in overlay-local CSS pixels.
function maskContent(origin, bounds, slide) {
  const base = overlay.querySelector('.motion-bounds');
  base.setAttribute('x', bounds.left);
  base.setAttribute('y', bounds.top);
  base.setAttribute('width', Math.max(0, bounds.right - bounds.left));
  base.setAttribute('height', Math.max(0, bounds.bottom - bounds.top));
  const holes = overlay.querySelector('.motion-exclusions');
  holes.replaceChildren();
  const range = document.createRange();
  const selectors = 'h1,h2,.kicker,.lead,.cover-sub,.speaker-line,.story-beat b,.story-beat small,pre,.qr-frame';
  for (const item of slide.querySelectorAll(selectors)) {
    const block = item.matches('pre,.qr-frame');
    range.selectNodeContents(item);
    const marker = item.querySelector('[data-motion-marker]');
    if (marker) range.setStartAfter(marker);
    const rects = block ? [item.getBoundingClientRect()] : range.getClientRects();
    for (const rect of rects) {
      if (!rect.width || !rect.height) continue;
      svgNode(holes, 'rect', {
        x: rect.x - origin.x - 3, y: rect.y - origin.y - 2,
        width: rect.width + 6, height: rect.height + 4,
        fill: item.matches('.qr-frame') ? 'black' : '#272727'
      });
    }
  }
}

function prepareRoutes(run, source, destination, bounds) {
  const visible = points => points.some(p => p.x >= bounds.left && p.x <= bounds.right && p.y >= bounds.top && p.y <= bounds.bottom);
  for (const [index, key] of run.keys.entries()) {
    const strand = strands.get(key);
    const start = source.get(key);
    const end = destination.get(key);
    const startVisible = visible(start);
    const endVisible = visible(end);
    if (!startVisible && !endVisible) continue;
    const a = run.forward ? start : end;
    const b = run.forward ? end : start;
    const nearby = !startVisible || !endVisible;
    const local = endVisible ? end : start;
    // The same canonical shape and normal describe the route in both directions.
    const midpoint = pointOnLine(a, .5);
    const target = pointOnLine(b, .5);
    const dx = target.x - midpoint.x;
    const dy = target.y - midpoint.y;
    const distance = Math.hypot(dx, dy);
    const gutter = Math.max(0, Math.min(bounds.right - target.x, target.x - bounds.left,
      bounds.bottom - target.y, target.y - bounds.top));
    const arc = Math.min(32, (bounds.right - bounds.left) * .05, gutter);
    const normal = distance > 1 ? { x: -dy / distance, y: dx / distance } : { x: 1, y: 0 };
    const overlappingMarkers = !nearby && a.length === 1 && b.length === 1 && distance < 18;
    run.routes.push({ key, index, strand, a, b, arc, normal, local, nearby, endVisible, overlappingMarkers });
    run.leased.push(strand);
    strand.line.style.stroke = run.kind === 'chapter' ? `url(#trail-${key})` : '';
    strand.group.classList.add('in-flight');
  }
}

function openingShape(route, t) {
  const bend = Math.sin(Math.PI * t) * route.arc;
  return route.a.map((point, i) => {
    const p = between(point, route.b[i], t);
    const lift = bend * (.45 + .55 * Math.sin(Math.PI * i / (sampleCount - 1)));
    return { x: p.x + lift * route.normal.x, y: p.y + lift * route.normal.y };
  });
}

// The agenda strand gathers at its bright left tip. A short comet retraces the same arc on Back.
function chapterShape(route, t) {
  const start = route.a[0];
  const end = route.b[0];
  const gather = route.a.length > 1 ? .25 : 0;
  if (gather && t < gather) {
    const width = 1 - ease(t / gather);
    return route.a.map(point => between(start, point, width));
  }
  const progress = (t - gather) / (1 - gather);
  return Array.from({ length: sampleCount }, (_, i) => {
    const u = ease(clamp(progress * 1.18 - .18 * (1 - i / (sampleCount - 1))));
    const p = between(start, end, u);
    const lift = Math.sin(Math.PI * u) * route.arc;
    if (route.overlappingMarkers) return { x: p.x + lift, y: p.y - Math.sin(2 * Math.PI * u) * route.arc * .45 };
    return { x: p.x + lift * route.normal.x, y: p.y + lift * route.normal.y };
  });
}

function drawRoute(run, route, time) {
  const opening = run.kind === 'opening';
  const delay = opening ? 15 * route.index : 0;
  const p = clamp((time - delay) / (opening ? 620 : 410));
  const t = run.forward ? p : 1 - p;
  let points;
  if (route.nearby) {
    // Only the visible endpoint participates when the phone or a row has been scrolled away.
    const amount = route.endVisible ? ease(p) : 1 - ease(p);
    points = route.local.map(point => between(route.local[0], point, .75 + .25 * amount));
    if (points.length === 1) points.push({ x: points[0].x + (1 - amount) * route.arc * .5, y: points[0].y });
  } else {
    points = opening ? openingShape(route, ease(t)) : chapterShape(route, t);
  }
  const { line, sparks } = route.strand;
  if (!opening) {
    const tail = run.forward ? points[0] : points.at(-1);
    const head = run.forward ? points.at(-1) : points[0];
    const gradient = route.strand.trail;
    gradient.setAttribute('x1', tail.x);
    gradient.setAttribute('y1', tail.y);
    gradient.setAttribute('x2', head.x);
    gradient.setAttribute('y2', head.y);
  }
  line.setAttribute('points', points.map(point => `${point.x.toFixed(2)},${point.y.toFixed(2)}`).join(' '));
  line.setAttribute('stroke-width', opening ? 1.6 + Math.sin(Math.PI * p) * .8 : 2);
  const tailFade = clamp((1 - p) / (opening ? 80 / 620 : .18));
  const opacity = route.nearby && route.endVisible ? Math.sin(Math.PI * p) : tailFade;
  line.style.opacity = opacity;
  sparks.forEach((spark, i) => {
    const position = opening ? clamp(.12 + .73 * ease(t) + .025 * route.index - .17 * i) :
      (route.a.length > 1 && t < .25 ? .96 : 1) - i * .23;
    const point = pointOnLine(points, !opening && !run.forward ? 1 - position : position);
    // Offscreen particles disappear at the edge instead of accumulating on it.
    const b = run.bounds;
    const inset = Math.min(point.x - b.left, b.right - point.x, point.y - b.top, b.bottom - point.y);
    spark.style.opacity = clamp((inset - 6) / 4) * Math.sin(Math.PI * p) ** .55;
    spark.setAttribute('transform', `translate(${clamp(point.x, b.left + 6, b.right - 6).toFixed(2)} ${clamp(point.y, b.top + 6, b.bottom - 6).toFixed(2)})`);
  });
}

function playEntry(run) {
  const pose = getComputedStyle(phone);
  animate(run, phone, [
    { transform: pose.getPropertyValue('--entry-pose').trim() },
    { transform: pose.getPropertyValue('--pose').trim() }
  ], { duration: 600, easing: 'cubic-bezier(.2,.72,.22,1)' });
  animate(run, screen.querySelector('.glass-reflection'), [
    { opacity: 0, transform: 'translateX(-120%)' },
    { opacity: .95, offset: .35 },
    { opacity: 0, transform: 'translateX(135%)' }
  ], { duration: 580, easing: 'ease-out' });
  for (const [i, key] of chapterKeys.entries()) {
    const strand = strands.get(key);
    animate(run, strand.path, [{ opacity: .28 }, { opacity: 1 }], { duration: 400, delay: i * 22, fill: 'backwards' });
    if (!strand.sparks) continue;
    const spark = strand.sparks[0];
    spark.classList.add('screen-glint');
    spark.style.opacity = '';
    spark.removeAttribute('transform');
    screenArt.append(spark);
    run.entrySparks.push(strand);
    const frames = strand.samples.map((p, index) => ({
      transform: `translate(${p.x}px, ${p.y}px)`, opacity: Math.sin(Math.PI * index / (sampleCount - 1))
    }));
    animate(run, spark, frames, { duration: 435, delay: i * 27, easing: 'ease-in-out' });
  }
}

function playMove(run, source, origin) {
  const from = slides[run.from];
  const to = slides[run.to];
  if (run.kind === 'entry' || run.kind === 'jump') {
    if (to === slides[0]) playEntry(run);
  } else if (run.kind === 'checkpoint') {
    const bodies = '.chapter-copy > :not(.kicker), .demo-copy > :not(.kicker), .chapter-code, .qr-frame';
    animate(run, from, [{ visibility: 'visible', opacity: 1 }, { visibility: 'visible', opacity: 1 }], 120);
    animate(run, from.querySelector('.kicker'), [{ opacity: 0 }, { opacity: 0 }], 120);
    for (const node of from.querySelectorAll(bodies)) animate(run, node, [{ opacity: 1 }, { opacity: 0 }], 120);
    for (const node of to.querySelectorAll(bodies)) animate(run, node, [{ opacity: 0 }, { opacity: 1 }], { duration: 160, delay: 100, fill: 'backwards' });
  } else if (run.kind === 'dissolve') {
    animate(run, from, [{ visibility: 'visible', opacity: 1 }, { visibility: 'visible', opacity: 0 }], 200);
    animate(run, to, [{ opacity: 0 }, { opacity: 1 }], 200);
  } else if (source) {
    const destination = measureAnchors(to, run.keys, origin);
    run.bounds = visibleBounds(origin, to);
    maskContent(origin, run.bounds, to);
    prepareRoutes(run, source, destination, run.bounds);
    if (run.kind === 'opening') {
      if (run.forward) {
        from.classList.add('art-exit');
        // Hold the casing in the same sampled plane as the departing strands until it fades.
        animate(run, phone, [run.coverPose, run.coverPose], 120);
        animate(run, from, [{ opacity: 1, visibility: 'visible' }, { opacity: 0, visibility: 'visible' }], 120);
      } else {
        animate(run, phone, [{ opacity: .16 }, { opacity: 1 }], 180);
      }
      for (const route of run.routes) {
        const landing = run.forward ? route.strand.rule : route.strand.path;
        animate(run, landing, [{ opacity: 0 }, { opacity: 0, offset: 540 / 620 }, { opacity: 1 }],
          { duration: 620, delay: route.index * 15, fill: 'backwards' });
      }
    } else {
      playBoundarySound();
      const body = to.querySelector('.chapter-copy, .demo-copy, .story-copy');
      animate(run, body, [{ opacity: .68 }, { opacity: 1 }], 150);
      if (run.routes[0]?.overlappingMarkers) {
        animate(run, to.querySelector('[data-motion-marker]'), [
          { filter: 'brightness(1) drop-shadow(0 0 0 transparent)' },
          { filter: 'brightness(1.7) drop-shadow(0 0 3px var(--strand))', offset: .55 },
          { filter: 'brightness(1) drop-shadow(0 0 0 transparent)' }
        ], { delay: 270, duration: 140, easing: 'ease-in-out' });
      }
    }
    if (run.routes.length) {
      const duration = run.kind === 'opening' ? 680 : 410;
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
  // Always handle WAAPI cancellation. A superseded completion cannot release the new run's pool.
  Promise.all(run.animations.map(handle => handle.finished.catch(() => {}))).then(() => finishMotion(run));
}

function maxStep(slide) {
  const steps = [...slide.querySelectorAll('[data-step]')].map(el => Number(el.dataset.step));
  return steps.length ? Math.max(...steps) : 0;
}

function paint(reversingBuild = false) {
  slides.forEach((slide, index) => {
    const active = index === current;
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
  const keys = kind === 'opening' ? chapterKeys : kind === 'chapter' ? [slides[Math.max(from, to)].dataset.chapter] : [];
  const allowed = motionAllowed();
  const origin = allowed && canDraw && keys.length ? overlay.getBoundingClientRect() : null;
  // The outgoing glass might still be tilting. Sample its actual pose before releasing the old run.
  const livePhone = origin && kind === 'opening' && forward ? getComputedStyle(phone) : null;
  const coverPose = livePhone ? { transform: livePhone.transform } : null;
  // An active opacity effect flattens the glass on Back. Preserve it only during that fade.
  if (livePhone && Number(livePhone.opacity) < 1) coverPose.opacity = livePhone.opacity;
  const source = origin ? measureAnchors(previousSlide, keys, origin) : null;
  finishMotion();
  generation++;
  const reversingBuild = kind === 'build' && nextStep < currentStep;
  const focus = document.activeElement;
  if ((from !== to && previousSlide.contains(focus)) ||
      (reversingBuild && Number(focus?.closest('[data-step]')?.dataset.step) > nextStep)) {
    (dir < 0 ? previousButton : nextButton).focus({ preventScroll: true });
  }
  current = to;
  currentStep = nextStep;
  if (to !== from) {
    nextSlide.scrollTop = 0;
    nextSlide.scrollLeft = 0;
    if (to > 0) startTalkTimer();
  }
  paint(reversingBuild);
  if (!allowed || kind === 'build') return;
  const run = {
    generation, kind, from, to, keys, forward, coverPose, animations: [], leased: [], entrySparks: [], routes: [], frame: 0,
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

previousButton.addEventListener('click', previous);
nextButton.addEventListener('click', next);
const interactive = 'a,button,input,textarea,select,summary,[contenteditable]:not([contenteditable="false"])';

window.addEventListener('keydown', event => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.target.closest?.(interactive)) return;
  switch (event.key) {
    case 'ArrowRight': case 'ArrowDown': case 'PageDown': case ' ': case 'Enter':
      event.preventDefault(); next(); break;
    case 'ArrowLeft': case 'ArrowUp': case 'PageUp': case 'Backspace':
      event.preventDefault(); previous(); break;
    case 'Home': event.preventDefault(); go(0); break;
    case 'End': event.preventDefault(); go(slides.length - 1); break;
    case 'f': case 'F':
      event.preventDefault();
      if (document.fullscreenElement) document.exitFullscreen?.();
      else document.documentElement.requestFullscreen?.();
      break;
  }
});

document.addEventListener('click', event => {
  if (event.target.closest(interactive + ',pre,code,.qr-frame,.top-hud,.bottom-hud') || !getSelection().isCollapsed) return;
  if (event.clientX < window.innerWidth / 3) previous(); else next();
});

let touchStart = null;
document.addEventListener('touchstart', event => {
  touchStart = null;
  if (event.target.closest(interactive + ',pre,code') || event.touches.length !== 1) return;
  if (event.touches.length) touchStart = [event.touches[0].clientX, event.touches[0].clientY];
}, { passive: true });
document.addEventListener('touchend', event => {
  if (!touchStart || !event.changedTouches.length) return;
  const dx = event.changedTouches[0].clientX - touchStart[0];
  const dy = event.changedTouches[0].clientY - touchStart[1];
  touchStart = null;
  if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy)) {
    event.preventDefault();
    dx < 0 ? next() : previous();
  }
});

window.addEventListener('hashchange', () => {
  const target = Number(location.hash.slice(1));
  if (Number.isInteger(target) && target >= 1 && target <= slides.length && target - 1 !== current) go(target - 1);
});

function urlForDemo(slide) {
  const url = new URL('demo/', 'https://jaga3421.github.io/phone-superpowers/');
  if (slide.dataset.demoTarget) url.hash = slide.dataset.demoTarget;
  return url.href;
}
document.querySelectorAll('.demo-url').forEach(el => {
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
  document.querySelectorAll('[data-qr]').forEach(el => {
    try {
      new QRCode(el, { text: urlForDemo(el.closest('.slide')), width: 400, height: 400, correctLevel: QRCode.CorrectLevel.M });
      el.closest('.qr-frame').classList.add('qr-ready');
    } catch { /* The adjacent link remains available for unsupported URLs. */ }
  });
};
document.head.append(qrLibrary);
