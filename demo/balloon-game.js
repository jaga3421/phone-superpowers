(() => {
  const game = document.querySelector('#game');
  const arena = document.querySelector('#arena');
  const intro = document.querySelector('#intro');
  const result = document.querySelector('#result');
  const startButton = document.querySelector('#start-game');
  const closeButton = document.querySelector('#close-game');
  const playAgainButton = document.querySelector('#play-again');
  const closeResultButton = document.querySelector('#close-result');
  const introCloseButton = document.querySelector('#intro-close');
  const scoreNode = document.querySelector('#score');
  const timerNode = document.querySelector('#timer');
  const ammoNode = document.querySelector('#ammo');
  const finalTimeNode = document.querySelector('#final-time');
  const resultTitle = document.querySelector('#result-title');
  const resultKicker = document.querySelector('#result-kicker');
  const resultCopy = document.querySelector('#result-copy');
  const liveStatus = document.querySelector('#live-status');
  const shotFlash = document.querySelector('#shot-flash');
  const confettiCanvas = document.querySelector('#confetti');
  const worldFeed = document.querySelector('#world-feed');
  const cameraError = document.querySelector('#camera-error');
  const balloons = [...document.querySelectorAll('.balloon-hitbox')];
  const TOTAL_ROUNDS = 20;
  const TARGET_HITS = 10;
  const palette = [190, 273, 333, 45, 215];
  let score = 0;
  let rounds = TOTAL_ROUNDS;
  let startedAt = 0;
  let clockFrame = 0;
  let active = false;
  let cameraStream = null;
  let cameraStarting = false;
  let torchTimeout = 0;
  let confettiFrame = 0;
  let shotTimer = 0;

  if (window.lucide?.createIcons) window.lucide.createIcons();

  function renderAmmo() {
    ammoNode.replaceChildren();
    for (let i = 0; i < TOTAL_ROUNDS; i += 1) {
      const dot = document.createElement('i');
      dot.className = `ammo-dot${i >= rounds ? ' spent' : ''}`;
      dot.setAttribute('aria-hidden', 'true');
      ammoNode.append(dot);
    }
    ammoNode.setAttribute('aria-label', `${rounds} rounds remaining`);
  }

  function formatTime(ms) {
    const tenths = Math.floor(ms / 100);
    const minutes = Math.floor(tenths / 600);
    const seconds = Math.floor(tenths / 10) % 60;
    const fraction = tenths % 10;
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${fraction}`;
  }

  function tick() {
    if (!active) return;
    timerNode.textContent = formatTime(performance.now() - startedAt);
    clockFrame = requestAnimationFrame(tick);
  }

  function vibrate(pattern) {
    try { navigator.vibrate?.(pattern); } catch { /* Haptics are optional. */ }
  }

  function setAim(event) {
    const rect = arena.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, event.clientX - rect.left));
    const y = Math.max(0, Math.min(rect.height, event.clientY - rect.top));
    arena.style.setProperty('--aim-x', `${x}px`);
    arena.style.setProperty('--aim-y', `${y}px`);
  }

  function showShot() {
    shotFlash.classList.remove('fire');
    void shotFlash.offsetWidth;
    shotFlash.classList.add('fire');
    clearTimeout(shotTimer);
    shotTimer = setTimeout(() => shotFlash.classList.remove('fire'), 320);
  }

  function respawn(balloon) {
    if (!active) return;
    balloon.classList.remove('burst');
    balloon.style.setProperty('--x', `${14 + Math.random() * 72}%`);
    balloon.style.setProperty('--y', `${20 + Math.random() * 62}%`);
    balloon.style.setProperty('--scale', `${.64 + Math.random() * .45}`);
    balloon.style.setProperty('--yaw', `${-18 + Math.random() * 36}deg`);
    balloon.style.setProperty('--hue', palette[Math.floor(Math.random() * palette.length)]);
    balloon.style.setProperty('--duration', `${3.8 + Math.random() * 2}s`);
    balloon.style.setProperty('--delay', `${-Math.random() * 2}s`);
    balloon.disabled = false;
    balloon.setAttribute('aria-label', 'Shoot balloon');
  }

  function addBalloonBurst(balloon) {
    balloon.classList.add('burst');
    balloon.disabled = true;
    score += 1;
    scoreNode.textContent = String(score).padStart(2, '0');
    liveStatus.textContent = `Balloon burst. ${score} of ${TARGET_HITS} targets. ${rounds} rounds remain.`;
    vibrate([24, 18, 46]);
    window.setTimeout(() => respawn(balloon), 350);
    if (score >= TARGET_HITS) finish(true);
  }

  function addMiss() {
    arena.classList.remove('miss');
    void arena.offsetWidth;
    arena.classList.add('miss');
    liveStatus.textContent = `Miss. ${rounds} rounds remain.`;
    vibrate([90, 45, 90]);
  }

  function handleShot(event) {
    if (!active || event.button > 0) return;
    event.preventDefault();
    setAim(event);
    showShot();
    rounds = Math.max(0, rounds - 1);
    renderAmmo();
    const balloon = event.target.closest('.balloon-hitbox');
    if (balloon && !balloon.disabled && !balloon.classList.contains('burst')) addBalloonBurst(balloon);
    else addMiss();
    if (active && rounds === 0) finish(false);
  }

  async function openCamera() {
    if (cameraStream?.active) return true;
    if (!navigator.mediaDevices?.getUserMedia) {
      cameraError.hidden = false;
      liveStatus.textContent = 'Camera access is unavailable. Open this game on HTTPS in a supported browser.';
      return false;
    }
    cameraStarting = true;
    startButton.disabled = true;
    startButton.querySelector('span').textContent = 'Opening camera…';
    cameraError.hidden = true;
    try {
      cameraStream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }
      });
      worldFeed.srcObject = cameraStream;
      await worldFeed.play();
      cameraStarting = false;
      startButton.disabled = false;
      startButton.querySelector('span').textContent = 'Start game';
      return true;
    } catch {
      cameraStarting = false;
      startButton.disabled = false;
      startButton.querySelector('span').textContent = 'Try camera again';
      cameraStream?.getTracks().forEach((track) => track.stop());
      cameraStream = null;
      worldFeed.srcObject = null;
      cameraError.hidden = false;
      liveStatus.textContent = 'Camera access was not available. Allow camera access and try again.';
      return false;
    }
  }

  async function startGame() {
    if (cameraStarting) return;
    if (!await openCamera()) return;
    stopTorch();
    stopConfetti();
    game.classList.remove('disco');
    score = 0;
    rounds = TOTAL_ROUNDS;
    startedAt = performance.now();
    active = true;
    scoreNode.textContent = '00';
    timerNode.textContent = '00:00.0';
    renderAmmo();
    balloons.forEach((balloon) => {
      balloon.disabled = false;
      balloon.classList.remove('burst');
    });
    intro.hidden = true;
    result.hidden = true;
    liveStatus.textContent = 'Game started. Hit ten balloons with twenty rounds.';
    cancelAnimationFrame(clockFrame);
    tick();
  }

  function finish(won) {
    if (!active) return;
    active = false;
    cancelAnimationFrame(clockFrame);
    const elapsed = performance.now() - startedAt;
    timerNode.textContent = formatTime(elapsed);
    finalTimeNode.textContent = formatTime(elapsed);
    result.hidden = false;
    if (won) {
      resultKicker.textContent = '10 TARGETS · COMPLETE';
      resultTitle.textContent = 'Orbit cleared.';
      resultCopy.textContent = 'Your time from the start button to the tenth balloon burst.';
      liveStatus.textContent = `Success. Ten balloons in ${formatTime(elapsed)}. Twenty rounds total.`;
      vibrate([50, 25, 90, 25, 180]);
      launchConfetti();
      game.classList.add('disco');
      startDiscoTorch();
    } else {
      resultKicker.textContent = 'ROUNDS COMPLETE';
      resultTitle.textContent = 'Out of rounds.';
      resultCopy.textContent = `You burst ${score} of ${TARGET_HITS}. Try a new run.`;
      liveStatus.textContent = `Out of rounds. ${score} balloons burst.`;
      vibrate([150, 60, 150]);
    }
  }

  async function startDiscoTorch() {
    const track = cameraStream?.getVideoTracks()[0];
    const caps = track?.getCapabilities?.();
    if (!track || !caps?.torch) return;
    const until = Date.now() + 4200;
    const pulse = async () => {
      if (!cameraStream || Date.now() >= until) return stopTorch();
      try {
        await track.applyConstraints({ advanced: [{ torch: true }] });
        torchTimeout = window.setTimeout(async () => {
          if (!cameraStream) return;
          try { await track.applyConstraints({ advanced: [{ torch: false }] }); } catch { /* Track may have ended. */ }
          torchTimeout = window.setTimeout(pulse, 170);
        }, 150);
      } catch {
        stopTorch();
      }
    };
    pulse();
  }

  function stopTorch() {
    clearTimeout(torchTimeout);
    const track = cameraStream?.getVideoTracks()[0];
    try {
      const pending = track?.applyConstraints?.({ advanced: [{ torch: false }] });
      pending?.catch(() => {});
    } catch { /* Optional device capability. */ }
  }

  function launchConfetti() {
    stopConfetti();
    const ctx = confettiCanvas.getContext('2d');
    if (!ctx) return;
    const rect = arena.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    confettiCanvas.width = rect.width * dpr;
    confettiCanvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);
    const colors = ['#75e5ed', '#f278c3', '#a793ff', '#ffe08a', '#eef7ff'];
    const pieces = Array.from({ length: 100 }, () => ({
      x: Math.random() * rect.width,
      y: -Math.random() * rect.height * .5,
      vx: -2.6 + Math.random() * 5.2,
      vy: 2 + Math.random() * 4,
      gravity: .035 + Math.random() * .07,
      width: 3 + Math.random() * 4,
      height: 5 + Math.random() * 7,
      spin: Math.random() * Math.PI,
      spinSpeed: -.12 + Math.random() * .24,
      color: colors[Math.floor(Math.random() * colors.length)],
      alpha: 1
    }));
    const start = performance.now();
    const draw = (now) => {
      ctx.clearRect(0, 0, rect.width, rect.height);
      const age = now - start;
      for (const p of pieces) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += p.gravity;
        p.spin += p.spinSpeed;
        p.alpha = Math.max(0, 1 - age / 4200);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.spin);
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.width / 2, -p.height / 2, p.width, p.height);
        ctx.restore();
      }
      if (age < 4300) confettiFrame = requestAnimationFrame(draw);
      else ctx.clearRect(0, 0, rect.width, rect.height);
    };
    confettiFrame = requestAnimationFrame(draw);
  }

  function stopConfetti() {
    cancelAnimationFrame(confettiFrame);
    const ctx = confettiCanvas.getContext('2d');
    ctx?.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
  }

  function closeGame() {
    active = false;
    cancelAnimationFrame(clockFrame);
    stopTorch();
    if (cameraStream) {
      for (const track of cameraStream.getTracks()) track.stop();
      cameraStream = null;
      worldFeed.srcObject = null;
    }
    stopConfetti();
    game.classList.remove('disco');
    if (window.opener) {
      window.close();
      window.setTimeout(() => { window.location.href = './'; }, 200);
    } else {
      window.location.href = './';
    }
  }

  arena.addEventListener('pointermove', setAim, { passive: true });
  arena.addEventListener('pointerdown', handleShot);
  startButton.addEventListener('click', startGame);
  playAgainButton.addEventListener('click', startGame);
  closeButton.addEventListener('click', closeGame);
  closeResultButton.addEventListener('click', closeGame);
  introCloseButton.addEventListener('click', closeGame);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopTorch();
  });
  window.addEventListener('resize', stopConfetti);
  window.addEventListener('pagehide', () => {
    stopTorch();
    cameraStream?.getTracks().forEach((track) => track.stop());
  });
  renderAmmo();
})();
