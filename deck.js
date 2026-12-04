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
const particles = [...document.querySelectorAll('.particle-field i')];
let transitions = [];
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
const pen = canvas.getContext('2d');
if (pen) {
  pen.scale(canvas.width / 272, canvas.height / 544);
  for (let i = 0; i < 110; i++) {
    const t = i / 109;
    const hue = 163 + 106 * t;
    pen.strokeStyle = `hsla(${hue}, 78%, ${64 + 12 * Math.sin(t * Math.PI)}%, .83)`;
    pen.lineWidth = 1.1;
    pen.beginPath();
    for (let x = -2; x <= 274; x += 2) {
      const y = 54 + 420 * t + 88 * Math.sin(x / 83 + t * 5.2)
        + 44 * Math.cos(x / 103 - t * 6.1);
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

function boundaryAccent() {
  if (document.hidden || reducedMotion.matches) return;
  particles.forEach((particle, index) => {
    const dx = getComputedStyle(particle).getPropertyValue('--dx').trim() || '0px';
    const dy = getComputedStyle(particle).getPropertyValue('--dy').trim() || '0px';
    transitions.push(particle.animate([
      { opacity: 0, transform: 'translate3d(0,0,0) scale(.2)' },
      { opacity: index % 4 === 0 ? .96 : .72, transform: 'translate3d(0,0,0) scale(1)', offset: .18 },
      { opacity: .42, transform: `translate3d(${dx},${dy},0) scale(.72)`, offset: .72 },
      { opacity: 0, transform: `translate3d(${dx},${dy},-180px) scale(0)` }
    ], { duration: 860, delay: index * 11, easing: 'cubic-bezier(.16,.7,.26,1)' }));
  });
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

function cancelTransitions() {
  transitions.forEach(animation => animation.cancel());
  transitions = [];
  stopSound();
}
function syncMotionPreference() {
  cancelTransitions();
  if (reducedMotion.matches) mute();
  soundButton.disabled = reducedMotion.matches || !window.AudioContext;
}
syncMotionPreference();
reducedMotion.addEventListener('change', syncMotionPreference);
document.addEventListener('visibilitychange', () => { if (document.hidden) cancelTransitions(); });

function fit() {
  const scale = Math.min(window.innerWidth / 1600, window.innerHeight / 900);
  deck.style.transform = `translate(-50%, -50%) scale(${scale})`;
}
window.addEventListener('resize', fit);
fit();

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

function go(index, dir = Math.sign(index - current) || 1) {
  const previousSlide = slides[current];
  const nextIndex = Math.max(0, Math.min(slides.length - 1, index));
  const nextSlide = slides[nextIndex];
  cancelTransitions();
  current = nextIndex;
  if (nextIndex > 0) startTalkTimer();
  currentStep = dir < 0 ? maxStep(nextSlide) : 0;
  paint();
  if (nextSlide === previousSlide) return;
  nextSlide.scrollTop = 0;
  if (reducedMotion.matches || document.hidden) return;
  const first = dir > 0 ? previousSlide : nextSlide;
  const second = dir > 0 ? nextSlide : previousSlide;
  const ending = first.matches('.decision-slide, .native-slide, .capacitor-slide, .close-slide') ||
    second.matches('.decision-slide, .native-slide, .capacitor-slide, .close-slide');
  const checkpoint = first.matches('.capability-slide') && first.nextElementSibling === second && second.matches('.demo-slide');

  if (checkpoint) {
    // Keep the identical chapter label still while the body and QR exchange places.
    const content = '.chapter-copy > :not(.kicker), .demo-copy > :not(.kicker), .chapter-code, .qr-frame';
    transitions.push(previousSlide.animate([
      { visibility: 'visible', opacity: 1 }, { visibility: 'visible', opacity: 1 }
    ], 120));
    previousSlide.querySelectorAll(content).forEach(el => {
      transitions.push(el.animate([{ opacity: 1 }, { opacity: 0 }], 120));
    });
    nextSlide.querySelectorAll(content).forEach(el => {
      transitions.push(el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, delay: 100, fill: 'backwards' }));
    });
    return;
  }

  const exitShift = ending || previousSlide.matches('.demo-slide') ? 0 : -12 * dir;
  const enterShift = ending || nextSlide.matches('.demo-slide') ? 0 : 18 * dir;
  transitions.push(previousSlide.animate([
    { opacity: 1, visibility: 'visible', transform: 'translate3d(0,0,0) rotateY(0deg)' },
    { opacity: 0, visibility: 'visible', transform: `translate3d(${exitShift}px,0,-130px) rotateY(${-dir * 2.5}deg)` }
  ], { duration: ending ? 200 : 120, easing: 'ease-out' }));
  transitions.push(nextSlide.animate([
    { opacity: 0, transform: `translate3d(${enterShift}px,0,-180px) rotateY(${dir * 3}deg)` },
    { opacity: 1, transform: 'translate3d(0,0,0) rotateY(0deg)' }
  ], { duration: ending ? 200 : 260, delay: ending ? 0 : 100, fill: 'backwards', easing: 'ease-out' }));
  if (!ending && nextSlide.matches('.capability-slide')) boundaryAccent();
}
function next() {
  if (currentStep < maxStep(slides[current])) {
    currentStep++;
    paint();
  } else if (current < slides.length - 1) go(current + 1, 1);
}
function previous() {
  if (currentStep > 0) {
    currentStep--;
    paint(true);
  } else if (current > 0) go(current - 1, -1);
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
paint();
if (window.lucide) lucide.createIcons({ attrs: { 'stroke-width': 1.7 } });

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
