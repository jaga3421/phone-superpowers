'use strict';

// ---------- helpers ----------
const $ = (sel, root = document) => root.querySelector(sel);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const listen = (target, type, fn, opts) => {
  target.addEventListener(type, fn, opts);
  return () => target.removeEventListener(type, fn, opts);
};

function status(card, msg, kind = '') {
  const el = $('.status', card);
  el.textContent = msg;
  el.dataset.kind = kind;
}
const fail = (card, err) => status(card, err?.message || String(err), 'err');

function addLog(list, text, href) {
  const li = document.createElement('li');
  if (href) {
    const a = document.createElement('a');
    a.href = href; a.textContent = text; a.target = '_blank'; a.rel = 'noopener';
    li.append(a);
  } else {
    li.textContent = text;
  }
  list.prepend(li);
}
const isUrl = s => /^https?:\/\/\S+$/i.test(s);

const hasVibrate = typeof navigator.vibrate === 'function';
function buzz(pattern) {
  navigator.vibrate?.(pattern);
}

// iOS asks for motion permission, and only from inside a tap.
async function askMotion(kind = 'orientation') {
  const E = kind === 'motion' ? window.DeviceMotionEvent : window.DeviceOrientationEvent;
  if (E && typeof E.requestPermission === 'function') {
    if (await E.requestPermission() !== 'granted') {
      throw new Error('Motion access was denied. Reload the page and tap Allow.');
    }
  }
}
// Desktop browsers fire no sensor events at all, so warn if nothing arrives.
function expectData(card, msg) {
  const state = { got: false };
  setTimeout(() => { if (!state.got) status(card, msg, 'warn'); }, 2500);
  return state;
}

let audioCtx;
function audio() {
  audioCtx ??= new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}
function whoosh() {
  const ctx = audio();
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(900, t);
  osc.frequency.exponentialRampToValueAtTime(120, t + 0.35);
  gain.gain.setValueAtTime(0.18, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.45);
}

async function backCamera() {
  return navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
}

// ---------- demo registry ----------
const demos = [];
const demo = d => demos.push(d);

// =====================================================================
// CROWD GAMES
// =====================================================================

demo({
  id: 'light-show', group: 'Crowd games',
  title: 'Torchlight SOS & disco', api: 'getUserMedia · MediaStreamTrack torch constraint',
  desc: 'Use the phone’s rear flashlight for an SOS signal or a short disco pattern. The camera stream is released when you stop.',
  html: `
    <div class="torch-demo">
      <div class="torch-emblem" aria-hidden="true"><i data-lucide="flashlight"></i></div>
      <p class="hint">Flashlight control depends on the phone and browser.</p>
    </div>
    <div class="grid2"><button class="primary" data-pat="sos">SOS</button><button data-pat="disco">Disco</button></div>
    <div class="row"><button class="stop">Stop</button></div>`,
  init(card) {
    let stream = null, track = null, run = 0;
    const sos = [];
    for (const mark of '...---...') sos.push([true, mark === '.' ? 180 : 520], [false, 180]);
    sos.push([false, 900]);

    async function release() {
      const oldTrack = track, oldStream = stream;
      track = stream = null;
      await oldTrack?.applyConstraints({ advanced: [{ torch: false }] }).catch(() => {});
      oldStream?.getTracks().forEach(item => item.stop());
    }
    async function stop() { run++; await release(); }
    async function start(pattern) {
      const token = ++run;
      await release();
      let acquired = null;
      try {
        acquired = await backCamera();
        const nextTrack = acquired.getVideoTracks()[0];
        await sleep(250);
        if (token !== run) { acquired.getTracks().forEach(item => item.stop()); return; }
        if (!nextTrack.getCapabilities?.().torch) throw new Error('Flashlight control is unavailable on this phone.');
        stream = acquired; track = nextTrack; acquired = null;
        status(card, pattern === 'sos' ? 'Sending SOS with the flashlight.' : 'Disco pattern is running.', 'ok');
        while (token === run) {
          const steps = pattern === 'sos' ? sos : [[true, 100], [false, 130 + Math.random() * 220], [true, 65], [false, 180 + Math.random() * 360]];
          for (const [on, duration] of steps) {
            if (token !== run) break;
            await track.applyConstraints({ advanced: [{ torch: on }] });
            await sleep(duration);
          }
        }
      } catch (error) {
        if (token === run) status(card, error.message || 'Could not control the flashlight. Try a phone with a rear torch.', 'warn');
        acquired?.getTracks().forEach(item => item.stop());
        await release();
      }
    }
    card.querySelectorAll('[data-pat]').forEach(button => button.addEventListener('click', () => start(button.dataset.pat)));
    $('.stop', card).addEventListener('click', async () => { await stop(); status(card, 'Torch off. Camera released.'); });
    return () => { run++; void release(); };
  },
});

demo({
  id: 'wand', group: 'Crowd games',
  title: 'Magic wand duel', api: 'DeviceMotion rotationRate · Vibration · Web Audio',
  desc: 'Swish your phone like a wand to cast a spell. The gyroscope measures how fast you flick it.',
  html: `
    <div class="spell-area"><div><div class="spell-glyph" aria-hidden="true"><i data-lucide="sparkles"></i></div><div class="spell-name">Swish to cast</div></div></div>
    <div class="meter"><i></i></div>
    <p class="big-number">Spells cast: <span class="count">0</span></p>
    <div class="row"><button class="primary start">Pick up the wand</button><button class="stop">Stop</button></div>`,
  init(card) {
    const spells = ['Agni!', 'Minnal!', 'Puyal!', 'Marina wave!', 'Paambu!', 'Ooty frost!', 'Vanakkam-ius!', 'Filter Kaapi Patronum!'];
    const area = $('.spell-area', card);
    const meter = $('.meter i', card);
    let off = null, count = 0, last = 0;

    function cast() {
      const name = spells[Math.floor(Math.random() * spells.length)];
      $('.spell-name', card).textContent = name;
      area.classList.remove('cast');
      void area.offsetWidth; // restart the animation
      area.classList.add('cast');
      $('.count', card).textContent = ++count;
      buzz([30, 30, 120]);
      whoosh();
    }

    function stop() { off?.(); off = null; meter.style.width = '0'; }

    $('.start', card).addEventListener('click', async () => {
      try {
        await askMotion('motion');
        audio();
        stop();
        const seen = expectData(card, 'No motion data. Open this on a phone.');
        off = listen(window, 'devicemotion', e => {
          const r = e.rotationRate;
          if (!r || r.alpha == null) return;
          seen.got = true;
          const speed = Math.hypot(r.alpha, r.beta, r.gamma); // degrees per second
          meter.style.width = clamp(speed / 600, 0, 1) * 100 + '%';
          const now = performance.now();
          if (speed > 350 && now - last > 700) { last = now; cast(); }
        });
        status(card, 'Wand ready. Flick your wrist!', 'ok');
      } catch (e) { fail(card, e); }
    });
    $('.stop', card).addEventListener('click', () => { stop(); status(card, ''); });
    return stop;
  },
});

demo({
  id: 'balloon', group: 'Crowd games',
  title: 'Blow to pop the balloon', api: 'getUserMedia audio · Web Audio AnalyserNode',
  desc: 'Blow into the microphone to pump up the balloon. Keep going until it pops. Great for a 30-second audience race.',
  html: `
    <div class="balloon-wrap"><div class="balloon-shape" aria-hidden="true"></div></div>
    <div class="meter"><i></i></div>
    <p class="big-number">Pops: <span class="count">0</span></p>
    <div class="row"><button class="primary start">Start mic</button><button class="stop">Stop</button></div>`,
  init(card) {
    const balloon = $('.balloon-shape', card);
    const meter = $('.meter i', card);
    let stream, source, raf, size = 1, pops = 0, popping = false;

    function stop() {
      cancelAnimationFrame(raf);
      source?.disconnect();
      stream?.getTracks().forEach(t => t.stop());
      stream = source = null;
      meter.style.width = '0';
    }

    $('.start', card).addEventListener('click', async () => {
      try {
        stop();
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
        });
        const ctx = audio();
        source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 1024;
        source.connect(analyser);
        const buf = new Uint8Array(analyser.fftSize);
        status(card, 'Blow on the mic. Hard!', 'ok');

        const tick = () => {
          analyser.getByteTimeDomainData(buf);
          let sum = 0;
          for (const v of buf) sum += ((v - 128) / 128) ** 2;
          const level = Math.sqrt(sum / buf.length);
          meter.style.width = clamp(level * 4, 0, 1) * 100 + '%';
          if (!popping) {
            size = level > 0.06 ? size + level * 0.12 : Math.max(1, size - 0.006);
            balloon.style.transform = `scale(${size})`;
            if (size > 3.4) {
              popping = true;
              balloon.classList.add('popped');
              $('.count', card).textContent = ++pops;
              buzz(250);
              setTimeout(() => { size = 1; balloon.classList.remove('popped'); balloon.style.transform = ''; popping = false; }, 900);
            }
          }
          raf = requestAnimationFrame(tick);
        };
        tick();
      } catch (e) { fail(card, e); }
    });
    $('.stop', card).addEventListener('click', () => { stop(); status(card, ''); });
    return stop;
  },
});

demo({
  id: 'tilt', group: 'Crowd games',
  title: 'Tilt the ball into the hole', api: 'DeviceOrientationEvent · beta / gamma · Vibration API',
  desc: 'A five-second countdown gives everyone time to get ready. Tilt the phone to guide the ball into the recessed target; a scored landing pauses, celebrates and vibrates.',
  html: `
    <div class="tilt-box"><div class="goal"></div><div class="ball"></div><div class="tilt-countdown" aria-live="polite"></div><div class="confetti-layer" aria-hidden="true"></div></div>
    <p class="big-number">Score: <span class="count">0</span></p>
    <div class="row"><button class="primary start">Start game</button><button class="stop">Stop</button></div>`,
  init(card) {
    const box = $('.tilt-box', card), ball = $('.ball', card), goal = $('.goal', card);
    const countdown = $('.tilt-countdown', card), confetti = $('.confetti-layer', card);
    const R = 0.05;
    let off = null, raf, game = 0, x = 0.5, y = 0.5, vx = 0, vy = 0, ax = 0, ay = 0, gx = 0, gy = 0, score = 0, settling = false;

    function newGoal() {
      do { gx = 0.12 + Math.random() * 0.76; gy = 0.12 + Math.random() * 0.76; }
      while (Math.hypot(gx - x, gy - y) < 0.3);
      goal.style.left = gx * 100 + '%';
      goal.style.top = gy * 100 + '%';
    }

    function frame() {
      if (settling) return;
      vx = (vx + ax * 0.0012) * 0.97;
      vy = (vy + ay * 0.0012) * 0.97;
      x += vx; y += vy;
      if (x < R) { x = R; vx = -vx * 0.5; }
      if (x > 1 - R) { x = 1 - R; vx = -vx * 0.5; }
      if (y < R) { y = R; vy = -vy * 0.5; }
      if (y > 1 - R) { y = 1 - R; vy = -vy * 0.5; }
      ball.style.left = x * 100 + '%';
      ball.style.top = y * 100 + '%';
      if (Math.hypot(x - gx, y - gy) < 0.065) { void celebrate(game); return; }
      raf = requestAnimationFrame(frame);
    }

    function stop() {
      game++;
      off?.(); off = null; cancelAnimationFrame(raf); settling = false;
      countdown.textContent = ''; confetti.replaceChildren();
      ball.classList.remove('in-hole'); goal.classList.remove('scored');
    }

    function burst() {
      confetti.replaceChildren();
      for (let i = 0; i < 28; i++) {
        const piece = document.createElement('i');
        piece.style.setProperty('--angle', `${Math.random() * 360}deg`);
        piece.style.setProperty('--distance', `${28 + Math.random() * 115}px`);
        piece.style.setProperty('--spin', `${Math.random() * 540 - 270}deg`);
        piece.style.setProperty('--delay', `${Math.random() * 90}ms`);
        piece.dataset.tone = String(i % 4);
        confetti.append(piece);
      }
      setTimeout(() => confetti.replaceChildren(), 950);
    }

    async function celebrate(token) {
      if (settling || token !== game) return;
      settling = true; cancelAnimationFrame(raf);
      x = gx; y = gy;
      ball.style.left = `${gx * 100}%`; ball.style.top = `${gy * 100}%`;
      goal.classList.add('scored'); ball.classList.add('in-hole');
      status(card, 'In the hole. Hold…', 'ok');
      await sleep(850);
      if (token !== game) return;
      $('.count', card).textContent = ++score;
      buzz([45, 55, 120]);
      burst();
      status(card, 'Nice shot. Score updated.', 'ok');
      await sleep(950);
      if (token !== game) return;
      ball.classList.remove('in-hole'); goal.classList.remove('scored');
      x = y = 0.5; vx = vy = 0;
      newGoal(); settling = false;
      raf = requestAnimationFrame(frame);
    }

    newGoal();
    $('.start', card).addEventListener('click', async () => {
      try {
        const token = ++game;
        off?.(); off = null; cancelAnimationFrame(raf); settling = false;
        countdown.textContent = ''; confetti.replaceChildren();
        ball.classList.remove('in-hole'); goal.classList.remove('scored');
        x = y = 0.5; vx = vy = ax = ay = 0;
        await askMotion();
        for (let seconds = 5; seconds > 0; seconds--) {
          if (token !== game) return;
          countdown.textContent = String(seconds);
          status(card, 'Get ready…');
          await sleep(1000);
        }
        if (token !== game) return;
        countdown.textContent = 'GO';
        setTimeout(() => { if (token === game) countdown.textContent = ''; }, 550);
        const seen = expectData(card, 'No tilt data. Open this on a phone.');
        off = listen(window, 'deviceorientation', e => {
          if (e.beta == null) return;
          seen.got = true;
          ax = clamp(e.gamma / 30, -1, 1);
          ay = clamp(e.beta / 30, -1, 1);
        });
        frame();
        status(card, 'Tilt the phone and guide the ball to the target.', 'ok');
      } catch (e) { fail(card, e); }
    });
    $('.stop', card).addEventListener('click', () => { stop(); status(card, 'Game stopped.'); });
    return stop;
  },
});

demo({
  id: 'vibrate', group: 'API tour',
  title: 'Vibration & haptics', api: 'Vibration API · navigator.vibrate(pattern)',
  desc: 'Compare clear interaction patterns: a tap, a confirmation, an error and a success pulse. Support varies by device; pair haptics with a visible state.',
  html: `
    <div class="grid2">
      <button data-p="tap">Tap</button>
      <button data-p="confirm">Confirm</button>
      <button data-p="error">Error</button>
      <button data-p="success">Success</button>
    </div>
    <p class="hint haptic-result" aria-live="polite">Choose a pattern to feel the difference.</p>`,
  init(card) {
    const patterns = {
      tap: [18],
      confirm: [24, 55, 36],
      error: [70, 55, 70, 55, 70],
      success: [30, 50, 30, 50, 100],
    };
    if (!hasVibrate) status(card, 'This browser has no Vibration API. The pattern buttons still demonstrate the interaction.', 'warn');
    card.querySelectorAll('[data-p]').forEach(button => button.addEventListener('click', () => {
      navigator.vibrate?.(patterns[button.dataset.p]);
      $('.haptic-result', card).textContent = `${button.textContent.trim()} pattern${hasVibrate ? ' played' : ' selected'} · ${patterns[button.dataset.p].join(' / ')} ms`;
      status(card, hasVibrate ? 'Pattern sent to the device.' : 'This device does not expose browser vibration.', hasVibrate ? 'ok' : 'warn');
    }));
    return () => {
      navigator.vibrate?.(0);
    };
  },
});

demo({
  id: 'nfc', group: 'API tour',
  title: 'Read an NFC tag', api: 'Web NFC · NDEFReader.scan()',
  desc: 'Read the NDEF records from a nearby tag. Payment and transit credentials often keep their contents protected from web pages.',
  html: `
    <div class="row"><button class="primary scan">Scan a tag</button></div>
    <p class="hint nfc-note">For a reliable demo, use an NDEF sticker. A bank or metro card may be detected by the phone but still hide its protected data from web pages.</p>
    <div class="row"><button class="stop">Stop scanning</button></div>
    <ul class="log"></ul>`,
  init(card) {
    if (!('NDEFReader' in window)) {
      $('.scan', card).disabled = true;
      $('.stop', card).disabled = true;
      status(card, 'Web NFC is unavailable in this browser. Use Chrome on an NFC-enabled Android phone with an NDEF sticker.', 'warn');
      return;
    }
    const log = $('.log', card);
    let ctrl = null;

    const decode = rec => {
      if (rec.recordType === 'text') return new TextDecoder(rec.encoding || 'utf-8').decode(rec.data);
      if (rec.recordType === 'url' || rec.recordType === 'absolute-url') return new TextDecoder().decode(rec.data);
      return `${rec.recordType} (${rec.data?.byteLength || 0} bytes)`;
    };

    function stop() { ctrl?.abort(); ctrl = null; }

    $('.scan', card).addEventListener('click', async () => {
      try {
        stop();
        ctrl = new AbortController();
        const reader = new NDEFReader();
        reader.onreading = ({ message }) => {
          buzz(60);
          if (!message.records.length) addLog(log, 'Tag found, but it contains no readable NDEF records.');
          for (const rec of message.records) {
            const value = decode(rec);
            addLog(log, value, isUrl(value) ? value : null);
          }
          status(card, message.records.length ? `Read ${message.records.length} NDEF record${message.records.length === 1 ? '' : 's'}.` : 'Tag found; no readable records.', message.records.length ? 'ok' : 'warn');
        };
        reader.onreadingerror = () => {
          addLog(log, 'No readable NDEF data. Payment and transit cards may keep their data protected; try an NDEF sticker.');
          status(card, 'Tag seen, but it did not provide a readable NDEF message.', 'warn');
        };
        await reader.scan({ signal: ctrl.signal });
        status(card, 'Hold a tag to the back of your phone.', 'ok');
      } catch (e) {
        if (e.name === 'NotAllowedError') status(card, 'NFC permission was not granted. Tap Scan and allow access to try again.', 'warn');
        else if (e.name === 'NotSupportedError') {
          addLog(log, 'Web NFC does not support this device or tag type. Try Chrome on NFC-enabled Android with an NDEF sticker.');
          status(card, 'This device or tag type is not supported by Web NFC.', 'warn');
        } else if (e.name === 'NotReadableError') {
          addLog(log, 'This card or tag does not expose a readable NDEF message to the browser. Use an NDEF sticker for the demo.');
          status(card, 'No readable NDEF message. Payment and transit credentials stay protected.', 'warn');
        } else fail(card, e);
      }
    });

    $('.stop', card).addEventListener('click', () => { stop(); status(card, 'Stopped.'); });
    return stop;
  },
});

demo({
  id: 'barcode', group: 'API tour',
  title: 'Native QR & barcode scanner', api: 'BarcodeDetector (Shape Detection API)',
  desc: 'The phone’s own scanner, no JS library. Point it at any QR code, UPI code or the barcode on a biscuit packet.',
  html: `
    <video class="cam" playsinline muted></video>
    <div class="row"><button class="primary start">Start camera</button><button class="stop">Stop</button></div>
    <ul class="log"></ul>`,
  init(card) {
    if (!('BarcodeDetector' in window)) { status(card, 'This browser does not expose BarcodeDetector here. A JavaScript scanner library is another option.', 'warn'); return; }
    const video = $('video', card), log = $('.log', card);
    let stream, timer, busy = false;
    const seen = new Set();

    function stop() {
      clearInterval(timer);
      stream?.getTracks().forEach(t => t.stop());
      stream = null;
      video.srcObject = null;
    }

    $('.start', card).addEventListener('click', async () => {
      try {
        stop();
        const formats = await BarcodeDetector.getSupportedFormats();
        const detector = new BarcodeDetector({ formats });
        stream = await backCamera();
        video.srcObject = stream;
        await video.play();
        status(card, `Scanning for ${formats.length} formats…`, 'ok');
        timer = setInterval(async () => {
          if (busy || video.readyState < 2) return;
          busy = true;
          try {
            for (const code of await detector.detect(video)) {
              if (seen.has(code.rawValue)) continue;
              seen.add(code.rawValue);
              buzz(40);
              addLog(log, `${code.format}: ${code.rawValue}`, isUrl(code.rawValue) ? code.rawValue : null);
            }
          } finally { busy = false; }
        }, 250);
      } catch (e) { fail(card, e); }
    });
    $('.stop', card).addEventListener('click', () => { stop(); status(card, ''); });
    return stop;
  },
});

demo({
  id: 'contacts', group: 'API tour',
  title: 'Contact picker', api: 'navigator.contacts.select()',
  desc: 'Opens the phone’s own contact picker. The page only gets the contacts you tick, nothing else. Nothing here leaves your phone.',
  html: `<div class="row"><button class="primary pick">Pick contacts</button></div><ul class="log"></ul>`,
  init(card) {
    if (!('contacts' in navigator)) { status(card, 'This browser does not expose the Contact Picker. Offer manual entry as a fallback.', 'warn'); return; }
    const log = $('.log', card);
    $('.pick', card).addEventListener('click', async () => {
      try {
        const available = await navigator.contacts.getProperties();
        const props = ['name', 'tel', 'email'].filter(p => available.includes(p));
        const people = await navigator.contacts.select(props, { multiple: true });
        log.textContent = '';
        for (const p of people) {
          addLog(log, [p.name?.[0], p.tel?.[0], p.email?.[0]].filter(Boolean).join(' · ') || '(no details)');
        }
        status(card, `You shared ${people.length} contact${people.length === 1 ? '' : 's'}.`, 'ok');
      } catch (e) { fail(card, e); }
    });
  },
});

demo({
  id: 'share', group: 'API tour',
  title: 'Native share sheet (with files)', api: 'navigator.share · canShare({ files })',
  desc: 'Share a link or sticker with the phone’s share sheet. On browsers without Web Share, copy the link instead.',
  html: `<div class="row"><button class="primary link">Share this page</button><button class="img">Share a sticker</button></div>
    <input class="share-url" type="url" readonly aria-label="Page URL for manual copying" hidden>`,
  init(card) {
    const urlField = $('.share-url', card);
    urlField.value = publicDemoUrl('share');
    urlField.hidden = typeof navigator.share === 'function';
    $('.img', card).hidden = !navigator.canShare || !navigator.share;
    const ignoreCancel = e => { if (e.name !== 'AbortError') fail(card, e); };

    $('.link', card).addEventListener('click', async () => {
      const url = publicDemoUrl('share');
      urlField.value = url;
      if (typeof navigator.share === 'function') {
        try {
          await navigator.share({ title: 'Phone Superpowers', url });
          return;
        } catch (error) {
          if (error.name === 'AbortError') return;
        }
      }
      urlField.hidden = false;
      try {
        await navigator.clipboard.writeText(url);
        status(card, 'Page link copied.', 'ok');
      } catch {
        urlField.focus();
        urlField.select();
        status(card, 'Copy the selected URL to share this page.');
      }
    });

    $('.img', card).addEventListener('click', async () => {
      try {
        const c = document.createElement('canvas');
        c.width = c.height = 1080;
        const g = c.getContext('2d');
        const grad = g.createLinearGradient(0, 0, 1080, 1080);
        grad.addColorStop(0, '#ff9f0a');
        grad.addColorStop(1, '#ff375f');
        g.fillStyle = grad;
        g.fillRect(0, 0, 1080, 1080);
        g.fillStyle = '#fff';
        g.textAlign = 'center';
        g.font = '260px system-ui';
        g.fillText('WEB', 540, 470);
        g.font = 'bold 84px system-ui';
        g.fillText('I have phone', 540, 680);
        g.fillText('superpowers', 540, 780);
        g.font = '48px system-ui';
        g.fillText('#ChennaiWebDev', 540, 930);
        const blob = await new Promise(r => c.toBlob(r, 'image/png'));
        const file = new File([blob], 'phone-superpowers.png', { type: 'image/png' });
        if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: 'Phone Superpowers' });
        else status(card, 'This browser can share links but not files.', 'warn');
      } catch (e) { ignoreCancel(e); }
    });
  },
});

demo({
  id: 'bluetooth', group: 'API tour',
  title: 'Talk to Bluetooth gadgets', api: 'Web Bluetooth (GATT)',
  desc: 'Pair with a smartwatch, earbuds, fitness band or BLE bulb straight from the page and read its battery level.',
  html: `<div class="row"><button class="primary scan">Find a device</button><button class="stop">Disconnect</button></div><dl class="readout"><dt>Device</dt><dd class="dev">–</dd><dt>Battery</dt><dd class="bat">–</dd></dl>`,
  init(card) {
    if (!('bluetooth' in navigator)) { status(card, 'This browser does not expose Web Bluetooth. Keep a manual pairing or setup path.', 'warn'); return; }
    let device = null;
    function stop() { device?.gatt?.disconnect(); device = null; }

    $('.scan', card).addEventListener('click', async () => {
      try {
        stop();
        device = await navigator.bluetooth.requestDevice({
          acceptAllDevices: true,
          optionalServices: ['battery_service'],
        });
        $('.dev', card).textContent = device.name || '(unnamed device)';
        $('.bat', card).textContent = '…';
        status(card, 'Connecting…');
        const server = await device.gatt.connect();
        try {
          const svc = await server.getPrimaryService('battery_service');
          const level = await (await svc.getCharacteristic('battery_level')).readValue();
          $('.bat', card).textContent = level.getUint8(0) + '%';
          status(card, 'Connected and read the battery straight off the gadget.', 'ok');
        } catch {
          $('.bat', card).textContent = 'not shared';
          status(card, 'Connected! This device doesn’t share a battery level.', 'warn');
        }
      } catch (e) { if (e.name !== 'NotFoundError') fail(card, e); }
    });
    $('.stop', card).addEventListener('click', () => { stop(); status(card, 'Disconnected.'); });
    return stop;
  },
});

demo({
  id: 'sensors', group: 'API tour',
  title: 'Raw sensor feed', api: 'Generic Sensor API (Accelerometer, Gyroscope, …)',
  desc: 'Direct access to the phone’s sensors at 60 Hz. The light sensor and magnetometer may need a Chrome flag.',
  html: `<dl class="readout sensor-out"></dl><div class="row"><button class="primary start">Start sensors</button><button class="stop">Stop</button></div>`,
  init(card) {
    const out = $('.sensor-out', card);
    const kinds = [
      ['Accelerometer', s => `x ${s.x.toFixed(1)}  y ${s.y.toFixed(1)}  z ${s.z.toFixed(1)} m/s²`],
      ['LinearAccelerationSensor', s => `x ${s.x.toFixed(1)}  y ${s.y.toFixed(1)}  z ${s.z.toFixed(1)} m/s²`],
      ['Gyroscope', s => `x ${s.x.toFixed(2)}  y ${s.y.toFixed(2)}  z ${s.z.toFixed(2)} rad/s`],
      ['AbsoluteOrientationSensor', s => `q [${s.quaternion.map(v => v.toFixed(2)).join(', ')}]`],
      ['Magnetometer', s => `x ${s.x.toFixed(0)}  y ${s.y.toFixed(0)}  z ${s.z.toFixed(0)} µT`],
      ['AmbientLightSensor', s => `${Math.round(s.illuminance)} lux`],
    ];
    const cells = {};
    for (const [name] of kinds) {
      const dt = document.createElement('dt');
      dt.textContent = name.replace('Sensor', '');
      const dd = document.createElement('dd');
      dd.textContent = name in window ? 'ready' : 'not in this browser';
      out.append(dt, dd);
      cells[name] = dd;
    }
    let running = [];
    function stop() { running.forEach(s => s.stop()); running = []; }

    $('.start', card).addEventListener('click', () => {
      stop();
      for (const [name, fmt] of kinds) {
        if (!(name in window)) continue;
        try {
          const s = new window[name]({ frequency: 60 });
          s.addEventListener('reading', () => { cells[name].textContent = fmt(s); });
          s.addEventListener('error', e => { cells[name].textContent = e.error.name === 'NotReadableError' ? 'no hardware' : e.error.message; });
          s.start();
          running.push(s);
        } catch (e) { cells[name].textContent = e.message; }
      }
      status(card, running.length ? 'Move the phone around.' : 'No Generic Sensor API is available here. Use the standard motion events when supported.', running.length ? 'ok' : 'warn');
    });
    $('.stop', card).addEventListener('click', () => { stop(); status(card, ''); });
    return stop;
  },
});

demo({
  id: 'touch', group: 'API tour',
  title: 'Ten-finger paint', api: 'Pointer Events (multi-touch, pressure)',
  desc: 'Every finger gets its own colour. Put your whole hand on it, or pass the phone to a friend and paint together.',
  html: `<canvas class="paint"></canvas><div class="row"><span class="fingers">Fingers: 0 (most: 0)</span><button class="clear">Clear</button></div>`,
  init(card) {
    const canvas = $('canvas', card);
    const g = canvas.getContext('2d');
    const palette = ['#ff9f0a', '#ff375f', '#30d158', '#0a84ff', '#bf5af2', '#ffd60a', '#64d2ff', '#ff453a', '#ac8e68', '#f2f2f7'];
    const active = new Map();
    let colourIx = 0, most = 0;

    function size() {
      const dpr = window.devicePixelRatio || 1;
      const r = canvas.getBoundingClientRect();
      canvas.width = r.width * dpr;
      canvas.height = r.height * dpr;
      g.scale(dpr, dpr);
      g.lineCap = g.lineJoin = 'round';
    }
    size();
    const count = () => {
      most = Math.max(most, active.size);
      $('.fingers', card).textContent = `Fingers: ${active.size} (most: ${most})`;
    };
    const point = e => {
      const r = canvas.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };

    canvas.addEventListener('pointerdown', e => {
      canvas.setPointerCapture(e.pointerId);
      active.set(e.pointerId, { colour: palette[colourIx++ % palette.length], at: point(e) });
      count();
      buzz(8);
    });
    canvas.addEventListener('pointermove', e => {
      const p = active.get(e.pointerId);
      if (!p) return;
      const next = point(e);
      g.strokeStyle = p.colour;
      g.lineWidth = 4 + (e.pressure || 0.5) * 24;
      g.beginPath();
      g.moveTo(...p.at);
      g.lineTo(...next);
      g.stroke();
      p.at = next;
    });
    const up = e => { active.delete(e.pointerId); count(); };
    ['pointerup', 'pointercancel'].forEach(t => canvas.addEventListener(t, up));
    $('.clear', card).addEventListener('click', () => { g.clearRect(0, 0, canvas.width, canvas.height); most = 0; count(); });
    window.addEventListener('resize', size);
  },
});

demo({
  id: 'device', group: 'API tour',
  title: 'Battery, network & device hints', api: 'getBattery · navigator.connection · deviceMemory',
  desc: 'The page can see battery level, charging, whether you’re on 4G or Wi‑Fi, and roughly how powerful the phone is. Plug in the charger and watch it update.',
  html: `<dl class="readout dev-out"></dl>`,
  init(card) {
    const out = $('.dev-out', card);
    const rows = {};
    const set = (k, v) => {
      if (!rows[k]) {
        const dt = document.createElement('dt');
        dt.textContent = k;
        rows[k] = document.createElement('dd');
        out.append(dt, rows[k]);
      }
      rows[k].textContent = v;
    };
    const offs = [];

    if (navigator.getBattery) {
      navigator.getBattery().then(b => {
        const upd = () => {
          set('Battery', `${Math.round(b.level * 100)}%`);
          set('Charging', b.charging ? 'yes ' : 'no');
        };
        upd();
        offs.push(listen(b, 'levelchange', upd), listen(b, 'chargingchange', () => { upd(); buzz(50); }));
      });
    } else set('Battery', 'hidden by this browser');

    const c = navigator.connection;
    const net = () => {
      set('Online', navigator.onLine ? 'yes' : 'no');
      if (c) {
        set('Network', c.effectiveType ? c.effectiveType.toUpperCase() + (c.type ? ` (${c.type})` : '') : '–');
        set('Speed', c.downlink != null ? `~${c.downlink} Mbps, ${c.rtt} ms` : '–');
        set('Data saver', c.saveData ? 'on' : 'off');
      } else set('Network', 'hidden by this browser');
    };
    net();
    if (c) offs.push(listen(c, 'change', net));
    offs.push(listen(window, 'online', net), listen(window, 'offline', net));

    set('CPU cores', navigator.hardwareConcurrency ?? '–');
    set('RAM (rounded)', navigator.deviceMemory ? `${navigator.deviceMemory} GB+` : 'hidden');
    set('Screen', `${screen.width}×${screen.height} @${window.devicePixelRatio}x`);
    set('Touch points', navigator.maxTouchPoints);
  },
});

demo({
  id: 'ar', group: 'API tour',
  title: 'Put a 3D model in the room', api: 'WebXR / Scene Viewer / Quick Look via <model-viewer>',
  desc: 'Place a life-size astronaut on the stage floor. Load the model, then tap the AR button in the corner.',
  html: `<div class="ar-slot"></div><div class="row"><button class="primary load">Load 3D model</button></div>`,
  init(card) {
    $('.load', card).addEventListener('click', () => {
      $('.load', card).disabled = true;
      status(card, 'Loading…');
      const s = document.createElement('script');
      s.type = 'module';
      s.src = 'https://cdn.jsdelivr.net/npm/@google/model-viewer@3.5.0/dist/model-viewer.min.js';
      s.onload = () => {
        const mv = document.createElement('model-viewer');
        mv.setAttribute('src', 'https://modelviewer.dev/shared-assets/models/Astronaut.glb');
        mv.setAttribute('alt', 'An astronaut');
        for (const a of ['ar', 'camera-controls', 'auto-rotate']) mv.setAttribute(a, '');
        mv.setAttribute('ar-modes', 'webxr scene-viewer quick-look');
        mv.setAttribute('loading', 'eager');
        mv.addEventListener('error', () => status(card, 'Couldn’t download the 3D model.', 'err'));
        mv.addEventListener('load', () => status(card, mv.canActivateAR ? 'Tap the AR button in the corner of the model.' : 'Model loaded. AR is not available on this browser or device.', mv.canActivateAR ? 'ok' : 'warn'));
        $('.ar-slot', card).append(mv);
      };
      s.onerror = () => { $('.load', card).disabled = false; status(card, 'Couldn’t load the 3D viewer. Check the connection.', 'err'); };
      document.head.append(s);
    });
  },
});

demo({
  id: 'ar-space', group: 'Adapt the experience',
  title: 'Watch 3D objects take flight', api: 'WebXR AR · immersive-ar · transparent XRWebGLLayer',
  desc: 'Three bright 3D objects drift through a live phone-camera view on compatible Android devices. The animated preview works on every screen, with no headset required.',
  html: `<div class="ar-stage" role="img" aria-label="Animated three-dimensional objects flying through a scene">
    <div class="ar-flight ar-flight-one" aria-hidden="true"><div class="ar-cube"><i></i><i></i><i></i><i></i><i></i><i></i></div></div>
    <div class="ar-flight ar-flight-two" aria-hidden="true"><div class="ar-orb"></div></div>
    <div class="ar-flight ar-flight-three" aria-hidden="true"><div class="ar-ring"><i></i></div></div>
    <div class="ar-horizon" aria-hidden="true"></div>
    <p>3D flight preview <span>· no headset</span></p>
  </div><div class="row"><button class="primary enter-ar"><i data-lucide="orbit"></i> View in AR</button></div>`,
  init(card) {
    const button = $('.enter-ar', card);
    let session;
    let gl;
    let raf;
    let program;
    let meshes = [];
    let positionLocation;
    let matrixLocation;
    let colorLocation;
    const vertexShader = `attribute vec3 position; uniform mat4 mvp; varying float light; void main(){ gl_Position=mvp*vec4(position,1.0); light=0.72+0.28*max(0.0,position.y); }`;
    const fragmentShader = `precision mediump float; uniform vec3 tint; varying float light; void main(){ gl_FragColor=vec4(tint*light,0.94); }`;
    const cubeVertices = new Float32Array([
      -1,-1,1, 1,-1,1, 1,1,1, -1,-1,1, 1,1,1, -1,1,1,
      1,-1,-1, -1,-1,-1, -1,1,-1, 1,-1,-1, -1,1,-1, 1,1,-1,
      -1,1,1, 1,1,1, 1,1,-1, -1,1,1, 1,1,-1, -1,1,-1,
      -1,-1,-1, 1,-1,-1, 1,-1,1, -1,-1,-1, 1,-1,1, -1,-1,1,
      1,-1,1, 1,-1,-1, 1,1,-1, 1,-1,1, 1,1,-1, 1,1,1,
      -1,-1,-1, -1,-1,1, -1,1,1, -1,-1,-1, -1,1,1, -1,1,-1,
    ]);
    const octaVertices = new Float32Array([
      0,1,0, -1,0,0, 0,0,1, 0,1,0, 0,0,1, 1,0,0,
      0,1,0, 1,0,0, 0,0,-1, 0,1,0, 0,0,-1, -1,0,0,
      0,-1,0, 0,0,1, -1,0,0, 0,-1,0, 1,0,0, 0,0,1,
      0,-1,0, 0,0,-1, 1,0,0, 0,-1,0, -1,0,0, 0,0,-1,
    ]);
    const objects = [
      { mesh: 'cube', color: [0.43, 0.88, 0.83], x: -0.34, y: 0.12, z: -1.55, size: 0.14, speed: 0.0009, phase: 0 },
      { mesh: 'octa', color: [0.62, 0.65, 1.0], x: 0.38, y: 0.42, z: -2.05, size: 0.19, speed: 0.0007, phase: 2.2 },
      { mesh: 'cube', color: [0.94, 0.53, 0.82], x: 0.08, y: -0.24, z: -1.25, size: 0.095, speed: 0.0011, phase: 4.1 },
    ];
    function compile(type, source) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source); gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      return shader;
    }
    function multiply(a, b) {
      const out = new Float32Array(16);
      for (let col = 0; col < 4; col++) for (let row = 0; row < 4; row++)
        out[col * 4 + row] = a[row] * b[col * 4] + a[4 + row] * b[col * 4 + 1] + a[8 + row] * b[col * 4 + 2] + a[12 + row] * b[col * 4 + 3];
      return out;
    }
    function translation(x, y, z) {
      return new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, x,y,z,1]);
    }
    function modelMatrix(time, object) {
      const t = time * object.speed + object.phase;
      const angle = t * 1.4;
      const c = Math.cos(angle), s = Math.sin(angle);
      const rotation = new Float32Array([c,0,-s,0, 0,1,0,0, s,0,c,0, 0,0,0,1]);
      const size = object.size;
      const scale = new Float32Array([size,0,0,0, 0,size,0,0, 0,0,size,0, 0,0,0,1]);
      const x = object.x + Math.sin(t) * 0.22;
      const y = object.y + Math.sin(t * 1.7) * 0.16;
      const z = object.z + Math.cos(t * 0.8) * 0.22;
      return multiply(translation(x, y, z), multiply(rotation, scale));
    }
    async function enter() {
      if (!navigator.xr || !await navigator.xr.isSessionSupported('immersive-ar')) {
        throw new Error('Live camera AR is not available on this device. The animated 3D preview still works; try the model-viewer demo for platform AR.');
      }
      gl = document.createElement('canvas').getContext('webgl', { xrCompatible: true, alpha: true, premultipliedAlpha: false });
      if (!gl) throw new Error('WebGL is unavailable in this browser.');
      const vs = compile(gl.VERTEX_SHADER, vertexShader), fs = compile(gl.FRAGMENT_SHADER, fragmentShader);
      program = gl.createProgram(); gl.attachShader(program, vs); gl.attachShader(program, fs); gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
      positionLocation = gl.getAttribLocation(program, 'position');
      matrixLocation = gl.getUniformLocation(program, 'mvp');
      colorLocation = gl.getUniformLocation(program, 'tint');
      meshes = [['cube', cubeVertices], ['octa', octaVertices]].map(([name, vertices]) => {
        const buffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
        return { name, buffer, count: vertices.length / 3 };
      });
      session = await navigator.xr.requestSession('immersive-ar', { optionalFeatures: ['local-floor'] });
      await gl.makeXRCompatible();
      session.updateRenderState({ baseLayer: new XRWebGLLayer(session, gl, { alpha: true }) });
      const space = await session.requestReferenceSpace('local');
      status(card, 'Camera AR is active. Move the phone to see the objects travel through the room.', 'ok');
      const draw = (time, frame) => {
        if (!session) return;
        const pose = frame.getViewerPose(space);
        if (pose) {
          gl.bindFramebuffer(gl.FRAMEBUFFER, session.renderState.baseLayer.framebuffer);
          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
          gl.enable(gl.DEPTH_TEST);
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
          gl.useProgram(program);
          for (const view of pose.views) {
            const viewport = session.renderState.baseLayer.getViewport(view);
            gl.viewport(viewport.x, viewport.y, viewport.width, viewport.height);
            for (const object of objects) {
              const mesh = meshes.find(item => item.name === object.mesh);
              gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
              gl.enableVertexAttribArray(positionLocation);
              gl.vertexAttribPointer(positionLocation, 3, gl.FLOAT, false, 0, 0);
              const model = modelMatrix(time, object);
              gl.uniformMatrix4fv(matrixLocation, false, multiply(view.projectionMatrix, multiply(view.transform.inverse.matrix, model)));
              gl.uniform3fv(colorLocation, object.color);
              gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
            }
          }
        }
        raf = session.requestAnimationFrame(draw);
      };
      session.addEventListener('end', () => {
        session = null;
        cancelAnimationFrame(raf);
        button.disabled = false;
        status(card, 'AR session ended. The 3D flight preview is still available.', '');
      });
      raf = session.requestAnimationFrame(draw);
    }
    button.addEventListener('click', () => {
      button.disabled = true;
      enter().catch(error => {
        button.disabled = false;
        status(card, error.message, 'warn');
      });
    });
    const explainFallback = () => {
      button.disabled = true;
      const label = [...button.childNodes].find(node => node.nodeType === Node.TEXT_NODE);
      if (label) label.textContent = ' AR needs a compatible phone';
      status(card, 'This browser cannot open live camera AR. Watch the flying 3D objects above, or open the model-viewer demo for Scene Viewer / Quick Look AR.', 'warn');
    };
    if (!navigator.xr?.isSessionSupported) explainFallback();
    else navigator.xr.isSessionSupported('immersive-ar').then(supported => { if (!supported) explainFallback(); }).catch(explainFallback);
    return () => { session?.end(); };
  },
});

// ---------- guided, chapter-aligned gallery ----------
const demoChapters = [
  { title: 'Sense & motion', ids: ['wand', 'tilt', 'sensors'] },
  { title: 'Capture & create', ids: ['light-show', 'balloon', 'barcode'] },
  { title: 'Connect nearby', ids: ['nfc', 'bluetooth', 'contacts'] },
  { title: 'Respond naturally', ids: ['share', 'vibrate'] },
  { title: 'Hardware & depth', ids: ['device', 'touch', 'ar', 'ar-space'] },
];
const iconNames = {
  wand: 'move-up-right', tilt: 'move-3d', sensors: 'gauge',
  'light-show': 'flashlight', balloon: 'audio-lines', barcode: 'scan-line', nfc: 'radio',
  bluetooth: 'bluetooth', contacts: 'contact-round', share: 'share-2',
  vibrate: 'vibrate', touch: 'pointer', device: 'battery',
  ar: 'box', 'ar-space': 'orbit',
};
const iconSvg = (name) => `<i class="demo-icon" data-lucide="${name}" aria-hidden="true"></i>`;
const actionIcons = {
  wand: 'move-up-right', balloon: 'mic', tilt: 'move-3d',
  'light-show': 'flashlight', vibrate: 'vibrate', nfc: 'radio', barcode: 'scan-line', contacts: 'contact-round',
  share: 'share-2', bluetooth: 'bluetooth', sensors: 'gauge', touch: 'pointer', device: 'battery', ar: 'box', 'ar-space': 'orbit',
};
function addActionIcons(card, id) {
  const add = (button, name) => {
    if (!button || button.querySelector('[data-lucide]')) return;
    const icon = document.createElement('i'); icon.dataset.lucide = name; icon.setAttribute('aria-hidden', 'true');
    button.prepend(icon); button.classList.add('icon-action');
  };
  card.querySelectorAll('[data-pat]').forEach(button => add(button, ({ sos: 'radio', disco: 'sparkles' })[button.dataset.pat]));
  card.querySelectorAll('[data-p]').forEach(button => add(button, ({ tap: 'hand', confirm: 'circle-check', error: 'circle-alert', success: 'badge-check' })[button.dataset.p]));
  card.querySelectorAll('.start, .load, .enter-ar').forEach(button => add(button, button.classList.contains('enter-ar') ? 'orbit' : button.classList.contains('load') ? 'box' : actionIcons[id] || 'play'));
  card.querySelectorAll('.stop').forEach(button => add(button, 'square'));
}
const byId = new Map(demos.map(item => [item.id, item]));
const orderedIds = demoChapters.flatMap(chapter => chapter.ids);
if (orderedIds.length !== demos.length || new Set(orderedIds).size !== demos.length || orderedIds.some(id => !byId.has(id))) {
  throw new Error('Demo chapter order must include each demo exactly once.');
}

let chapterIndex = 0;
let demoIndex = 0;
let cleanupCurrent;
const main = $('#demos');
const pageMenu = $('#page-menu');
const pageProgress = $('#page-progress');
const publicBase = 'https://jaga3421.github.io/phone-superpowers/';
const publicDemoUrl = id => `${publicBase}demo/${id ? `#${encodeURIComponent(id)}` : ''}`;

function chapterFor(id) { return demoChapters.findIndex(chapter => chapter.ids.includes(id)); }
function escapeHtml(value) { return value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]); }
function renderPageMenu() {
  if (!pageMenu.options.length) {
    pageMenu.innerHTML = demoChapters.map(chapter =>
      `<optgroup label="${chapter.title}">${chapter.ids.map(id => `<option value="${id}">${byId.get(id).title}</option>`).join('')}</optgroup>`
    ).join('');
    pageMenu.addEventListener('change', event => {
      const chapter = chapterFor(event.target.value);
      if (chapter >= 0) showDemo(chapter, demoChapters[chapter].ids.indexOf(event.target.value));
    });
  }
}
function renderCurrentDemo(updateUrl = false) {
  const chapter = demoChapters[chapterIndex];
  const id = chapter.ids[demoIndex];
  const d = byId.get(id);
  cleanupCurrent?.(); cleanupCurrent = undefined;
  main.innerHTML = `
    <div class="chapter-heading"><span class="chapter-index">${String(chapterIndex + 1).padStart(2, '0')}</span><div><p class="kicker">${chapter.title}</p><h2>${d.title}</h2></div></div>
    <section class="feature-card" id="demo-feature" data-demo="${d.id}">
      <div class="feature-title">${iconSvg(iconNames[d.id] || 'sparkles')}<div><span class="feature-api"></span><p class="desc"></p></div></div>
      <div class="demo-ui">${d.html}</div>
      <p class="status" role="status" aria-live="polite"></p>
      <details class="code-example"><summary><span>API spotlight</span><span class="code-api"></span></summary><pre><code></code></pre></details>
    </section>`;
  $('.feature-api', main).textContent = d.api;
  $('.desc', main).textContent = d.desc;
  const code = window.demoExamples?.[d.id] || 'Example coming soon.';
  const focus = window.demoExampleFocus?.[d.id];
  const escaped = escapeHtml(code);
  $('.code-example code', main).innerHTML = focus && code.includes(focus)
    ? escaped.replace(escapeHtml(focus), `<mark>${escapeHtml(focus)}</mark>`)
    : escaped;
  $('.code-api', main).textContent = focus || d.api;
  try { cleanupCurrent = d.init(main.querySelector('.feature-card')); } catch (error) { fail(main.querySelector('.feature-card'), error); }
  addActionIcons(main.querySelector('.feature-card'), id);
  renderPageMenu();
  pageMenu.value = id;
  const pageNumber = orderedIds.indexOf(id) + 1;
  pageProgress.textContent = `${String(chapterIndex + 1).padStart(2, '0')} · ${chapter.title}  /  ${String(pageNumber).padStart(2, '0')} of ${orderedIds.length}`;
  $('#previous-page').disabled = pageNumber === 1;
  $('#next-page').disabled = pageNumber === orderedIds.length;
  if (window.lucide) lucide.createIcons({ attrs: { 'stroke-width': 1.7 } });
  if (updateUrl) history.replaceState(null, '', `${location.pathname}${location.search}#${id}`);
}
function showDemo(chapter, index, updateUrl = true) {
  chapterIndex = (chapter + demoChapters.length) % demoChapters.length;
  demoIndex = Math.max(0, Math.min(demoChapters[chapterIndex].ids.length - 1, index));
  renderCurrentDemo(updateUrl);
}
function stepDemo(direction) {
  const nextIndex = demoIndex + direction;
  if (nextIndex >= 0 && nextIndex < demoChapters[chapterIndex].ids.length) return showDemo(chapterIndex, nextIndex);
  if (direction > 0 && chapterIndex < demoChapters.length - 1) return showDemo(chapterIndex + 1, 0);
  if (direction < 0 && chapterIndex > 0) return showDemo(chapterIndex - 1, demoChapters[chapterIndex - 1].ids.length - 1);
}
function render() {
  const hash = decodeURIComponent(location.hash.slice(1));
  const chapter = chapterFor(hash);
  if (chapter >= 0) { chapterIndex = chapter; demoIndex = demoChapters[chapter].ids.indexOf(hash); }
  renderCurrentDemo(false);
}

function setupChrome() {
  if (!window.isSecureContext) $('#insecure').hidden = false;
  $('#previous-page').addEventListener('click', () => stepDemo(-1));
  $('#next-page').addEventListener('click', () => stepDemo(1));
}

render();
setupChrome();
window.addEventListener('hashchange', () => {
  const id = decodeURIComponent(location.hash.slice(1));
  const chapter = chapterFor(id);
  if (chapter >= 0) showDemo(chapter, demoChapters[chapter].ids.indexOf(id), false);
});
if (new URLSearchParams(location.search).get('view') === 'code') {
  const codePanel = $('.code-example', main);
  if (codePanel) codePanel.open = true;
}
