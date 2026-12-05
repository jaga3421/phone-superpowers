(() => {
  const game = document.querySelector('#game');
  const canvas = document.querySelector('#xr-canvas');
  const overlay = document.querySelector('#xr-overlay');
  const intro = document.querySelector('#intro');
  const result = document.querySelector('#result');
  const startButton = document.querySelector('#start-game');
  const closeButton = document.querySelector('#close-game');
  const introCloseButton = document.querySelector('#intro-close');
  const playAgainButton = document.querySelector('#play-again');
  const closeResultButton = document.querySelector('#close-result');
  const scoreNode = document.querySelector('#score');
  const timerNode = document.querySelector('#timer');
  const ammoNode = document.querySelector('#ammo');
  const finalTimeNode = document.querySelector('#final-time');
  const resultTitle = document.querySelector('#result-title');
  const resultKicker = document.querySelector('#result-kicker');
  const resultCopy = document.querySelector('#result-copy');
  const arError = document.querySelector('#ar-error');
  const hintText = document.querySelector('#hint-text');
  const liveStatus = document.querySelector('#live-status');
  const confettiCanvas = document.querySelector('#confetti');
  const TOTAL_ROUNDS = 20;
  const TOTAL_TARGETS = 20;
  const TARGET_HITS = 15;
  const COLORS = [
    [0.12, 0.78, 0.92], [0.65, 0.40, 0.98], [0.96, 0.31, 0.65], [1.0, 0.69, 0.24],
    [0.24, 0.91, 0.67], [0.30, 0.58, 1.0], [0.98, 0.43, 0.40], [0.78, 0.88, 0.29]
  ];
  let gl = null;
  let program = null;
  let sphereBuffer = null;
  let sphereIndexBuffer = null;
  let sphereIndexCount = 0;
  let stringBuffer = null;
  let locations = null;
  let xrSession = null;
  let referenceSpace = null;
  let targets = [];
  let score = 0;
  let rounds = TOTAL_ROUNDS;
  let startedAt = 0;
  let active = false;
  let starting = false;
  let latestRay = null;
  let activeBullet = null;
  let audioContext = null;
  let confettiFrame = 0;
  let torchStream = null;
  let torchTimer = 0;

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
    return `${String(Math.floor(tenths / 600)).padStart(2, '0')}:${String(Math.floor(tenths / 10) % 60).padStart(2, '0')}.${tenths % 10}`;
  }

  function updateClock() {
    if (active) timerNode.textContent = formatTime(performance.now() - startedAt);
  }

  function vibrate(pattern) {
    try { navigator.vibrate?.(pattern); } catch { /* Haptics are optional. */ }
  }

  function makeTargets() {
    const list = [];
    for (let i = 0; i < TOTAL_TARGETS; i += 1) {
      const angle = (Math.PI * 2 * i) / TOTAL_TARGETS;
      const radius = 2.55 + ((i * 7) % 6) * 0.33;
      const height = 0.25 + ((i * 3) % 7) * 0.25;
      list.push({
        id: i,
        x: Math.sin(angle) * radius,
        y: height,
        z: -Math.cos(angle) * radius,
        color: COLORS[(i * 5 + Math.floor(i / 3)) % COLORS.length],
        popped: false,
        size: 0.23 + (i % 3) * 0.025
      });
    }
    return list;
  }

  function compileShader(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const message = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error(message || 'WebGL shader compilation failed.');
    }
    return shader;
  }

  function initGL() {
    if (program) return;
    if (!gl) throw new Error('WebGL is not available on this device.');
    const vertex = compileShader(gl.VERTEX_SHADER, `
      attribute vec3 aPosition;
      attribute vec3 aNormal;
      uniform mat4 uModelView;
      uniform mat4 uProjection;
      varying vec3 vNormal;
      varying vec3 vViewPosition;
      void main() {
        vec4 viewPosition = uModelView * vec4(aPosition, 1.0);
        vNormal = normalize(mat3(uModelView) * aNormal);
        vViewPosition = viewPosition.xyz;
        gl_Position = uProjection * viewPosition;
      }
    `);
    const fragment = compileShader(gl.FRAGMENT_SHADER, `
      precision mediump float;
      uniform vec3 uColor;
      uniform float uAlpha;
      varying vec3 vNormal;
      varying vec3 vViewPosition;
      void main() {
        vec3 n = normalize(vNormal);
        vec3 l = normalize(vec3(-0.4, 0.75, 0.9));
        vec3 v = normalize(-vViewPosition);
        float diffuse = max(dot(n, l), 0.0);
        float specular = pow(max(dot(reflect(-l, n), v), 0.0), 24.0);
        float rim = pow(1.0 - max(dot(n, v), 0.0), 2.0);
        vec3 color = uColor * (0.25 + 0.78 * diffuse) + vec3(0.75) * specular * 0.55 + uColor * rim * 0.24;
        gl_FragColor = vec4(color, uAlpha);
      }
    `);
    program = gl.createProgram();
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'WebGL program linking failed.');
    gl.useProgram(program);
    locations = {
      position: gl.getAttribLocation(program, 'aPosition'),
      normal: gl.getAttribLocation(program, 'aNormal'),
      modelView: gl.getUniformLocation(program, 'uModelView'),
      projection: gl.getUniformLocation(program, 'uProjection'),
      color: gl.getUniformLocation(program, 'uColor'),
      alpha: gl.getUniformLocation(program, 'uAlpha')
    };
    const geometry = sphereGeometry(18, 24);
    sphereBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, sphereBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, geometry.vertices, gl.STATIC_DRAW);
    sphereIndexBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, sphereIndexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geometry.indices, gl.STATIC_DRAW);
    sphereIndexCount = geometry.indices.length;
    stringBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, stringBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, -1.02, 0, 0, -2.55, 0]), gl.STATIC_DRAW);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);
  }

  function sphereGeometry(latitudes, longitudes) {
    const vertices = [];
    const indices = [];
    for (let lat = 0; lat <= latitudes; lat += 1) {
      const theta = (lat * Math.PI) / latitudes;
      const sinTheta = Math.sin(theta);
      const cosTheta = Math.cos(theta);
      for (let lon = 0; lon <= longitudes; lon += 1) {
        const phi = (lon * Math.PI * 2) / longitudes;
        const x = Math.cos(phi) * sinTheta;
        const y = cosTheta;
        const z = Math.sin(phi) * sinTheta;
        vertices.push(x, y, z, x, y, z);
      }
    }
    for (let lat = 0; lat < latitudes; lat += 1) {
      for (let lon = 0; lon < longitudes; lon += 1) {
        const first = lat * (longitudes + 1) + lon;
        const second = first + longitudes + 1;
        indices.push(first, second, first + 1, second, second + 1, first + 1);
      }
    }
    return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices) };
  }

  function identity() {
    return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  }

  function multiply(a, b) {
    const out = new Float32Array(16);
    for (let col = 0; col < 4; col += 1) {
      for (let row = 0; row < 4; row += 1) {
        out[col * 4 + row] = a[row] * b[col * 4] + a[4 + row] * b[col * 4 + 1] + a[8 + row] * b[col * 4 + 2] + a[12 + row] * b[col * 4 + 3];
      }
    }
    return out;
  }

  function balloonMatrix(target, now, scaleFactor = 1) {
    const phase = target.id * 1.8;
    const yaw = Math.sin(now * 0.0011 + phase) * 0.18;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const sx = target.size * 0.78 * scaleFactor;
    const sy = target.size * 1.05 * scaleFactor;
    const sz = target.size * 0.72 * scaleFactor;
    const m = identity();
    m[0] = c * sx; m[2] = -s * sx;
    m[5] = sy;
    m[8] = s * sz; m[10] = c * sz;
    m[12] = target.x + Math.sin(now * 0.0018 + phase) * 0.11;
    m[13] = target.y + Math.sin(now * 0.006 + phase) * 0.14;
    m[14] = target.z + Math.cos(now * 0.0016 + phase) * 0.10;
    return m;
  }

  function balloonPosition(target, now) {
    const phase = target.id * 1.8;
    return {
      x: target.x + Math.sin(now * 0.0018 + phase) * 0.11,
      y: target.y + Math.sin(now * 0.006 + phase) * 0.14,
      z: target.z + Math.cos(now * 0.0016 + phase) * 0.10
    };
  }

  function bindSphere() {
    gl.bindBuffer(gl.ARRAY_BUFFER, sphereBuffer);
    gl.vertexAttribPointer(locations.position, 3, gl.FLOAT, false, 24, 0);
    gl.vertexAttribPointer(locations.normal, 3, gl.FLOAT, false, 24, 12);
    gl.enableVertexAttribArray(locations.position);
    gl.enableVertexAttribArray(locations.normal);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, sphereIndexBuffer);
  }

  function drawBalloon(viewMatrix, projection, target, now, scaleFactor = 1, alpha = 1, includeString = true) {
    const model = balloonMatrix(target, now, scaleFactor);
    gl.uniformMatrix4fv(locations.modelView, false, multiply(viewMatrix, model));
    gl.uniformMatrix4fv(locations.projection, false, projection);
    gl.uniform3fv(locations.color, target.color);
    gl.uniform1f(locations.alpha, alpha);
    bindSphere();
    gl.drawElements(gl.TRIANGLES, sphereIndexCount, gl.UNSIGNED_SHORT, 0);
    if (!includeString) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, stringBuffer);
    gl.vertexAttribPointer(locations.position, 3, gl.FLOAT, false, 0, 0);
    gl.disableVertexAttribArray(locations.normal);
    gl.vertexAttrib3f(locations.normal, 0, 0, 1);
    gl.uniform3f(locations.color, 0.82, 0.88, 0.96);
    gl.uniform1f(locations.alpha, 0.76 * alpha);
    gl.drawArrays(gl.LINES, 0, 2);
    gl.enableVertexAttribArray(locations.normal);
  }

  function renderFrame(now, frame) {
    const session = frame.session;
    session.requestAnimationFrame(renderFrame);
    updateClock();
    const pose = frame.getViewerPose(referenceSpace);
    if (!pose) return;
    const baseLayer = session.renderState.baseLayer;
    gl.bindFramebuffer(gl.FRAMEBUFFER, baseLayer.framebuffer);
    latestRay = null;
    for (const view of pose.views) {
      const viewport = baseLayer.getViewport(view);
      gl.viewport(viewport.x, viewport.y, viewport.width, viewport.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const viewMatrix = view.transform.inverse.matrix;
      const viewerMatrix = view.transform.matrix;
      if (!latestRay) {
        const dx = -viewerMatrix[8], dy = -viewerMatrix[9], dz = -viewerMatrix[10];
        const length = Math.hypot(dx, dy, dz) || 1;
        latestRay = { origin: [viewerMatrix[12], viewerMatrix[13], viewerMatrix[14]], direction: [dx / length, dy / length, dz / length] };
      }
      for (const target of targets) {
        if (target.popped) continue;
        if (target.burstAt) {
          const progress = Math.min(1, (now - target.burstAt) / 280);
          if (progress >= 1) target.popped = true;
          else drawBalloon(viewMatrix, view.projectionMatrix, target, now, 1 + progress * 1.4, 1 - progress, true);
        } else drawBalloon(viewMatrix, view.projectionMatrix, target, now);
      }
      if (activeBullet) {
        const progress = Math.min(1, (now - activeBullet.start) / 190);
        if (progress >= 1) activeBullet = null;
        else {
          const d = activeBullet.distance * progress;
          const colors = [[1, 0.22, 0.035], [1, 0.53, 0.08], [1, 0.92, 0.42]];
          for (let i = 0; i < 3; i += 1) {
            const trailD = Math.max(0, d - i * 0.055);
            drawBalloon(viewMatrix, view.projectionMatrix, {
              id: 100 + i, x: activeBullet.origin[0] + activeBullet.direction[0] * trailD,
              y: activeBullet.origin[1] + activeBullet.direction[1] * trailD,
              z: activeBullet.origin[2] + activeBullet.direction[2] * trailD,
              size: 0.026 - i * 0.004, color: colors[i]
            }, now, 0.62, 1 - i * 0.18, false);
          }
        }
      }
    }
  }

  function ensureAudio() {
    const AudioContextType = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextType) return;
    audioContext ??= new AudioContextType();
    audioContext.resume().catch(() => {});
  }

  function popSound() {
    if (!audioContext) return;
    const duration = 0.14;
    const buffer = audioContext.createBuffer(1, Math.floor(audioContext.sampleRate * duration), audioContext.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 2;
    const noise = audioContext.createBufferSource();
    const filter = audioContext.createBiquadFilter();
    const envelope = audioContext.createGain();
    const now = audioContext.currentTime;
    noise.buffer = buffer;
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(760, now);
    filter.frequency.exponentialRampToValueAtTime(180, now + duration);
    envelope.gain.setValueAtTime(0.34, now);
    envelope.gain.exponentialRampToValueAtTime(0.001, now + duration);
    noise.connect(filter).connect(envelope).connect(audioContext.destination);
    noise.start(now);
    noise.stop(now + duration);
  }

  function errorSound() {
    if (!audioContext) return;
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const now = audioContext.currentTime;
    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(220, now);
    oscillator.frequency.exponentialRampToValueAtTime(115, now + 0.16);
    gain.gain.setValueAtTime(0.13, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    oscillator.connect(gain).connect(audioContext.destination);
    oscillator.start(now);
    oscillator.stop(now + 0.19);
  }

  function rayHitTarget(ray) {
    if (!ray) return null;
    let nearest = null;
    let nearestDistance = Infinity;
    for (const target of targets) {
      if (target.popped) continue;
      const position = balloonPosition(target, performance.now());
      const vx = position.x - ray.origin[0];
      const vy = position.y - ray.origin[1];
      const vz = position.z - ray.origin[2];
      const distance = vx * ray.direction[0] + vy * ray.direction[1] + vz * ray.direction[2];
      if (distance <= 0) continue;
      const dx = vx - ray.direction[0] * distance;
      const dy = vy - ray.direction[1] * distance;
      const dz = vz - ray.direction[2] * distance;
      const radius = target.size * 0.76;
      if (dx * dx + dy * dy + dz * dz <= radius * radius && distance < nearestDistance) {
        nearest = { target, distance };
        nearestDistance = distance;
      }
    }
    return nearest;
  }

  function shoot() {
    if (!active || result.hidden === false) return;
    rounds = Math.max(0, rounds - 1);
    renderAmmo();
    const hit = rayHitTarget(latestRay);
    activeBullet = latestRay ? {
      origin: [...latestRay.origin], direction: [...latestRay.direction],
      distance: hit?.distance ?? 5.5, start: performance.now()
    } : null;
    if (hit) {
      hit.target.burstAt = performance.now();
      score += 1;
      burstConfetti();
      scoreNode.textContent = String(score).padStart(2, '0');
      liveStatus.textContent = `Balloon burst. ${score} of ${TARGET_HITS} hits. ${rounds} rounds remain.`;
      popSound();
      vibrate([24, 18, 46]);
      if (score >= TARGET_HITS) finish(true);
    } else {
      liveStatus.textContent = `Miss. ${rounds} rounds remain.`;
      errorSound();
      vibrate([90, 45, 90]);
      game.classList.remove('miss');
      void game.offsetWidth;
      game.classList.add('miss');
      window.setTimeout(() => game.classList.remove('miss'), 260);
    }
    if (active && rounds === 0) finish(false);
  }

  async function beginGame() {
    if (starting || active) return;
    arError.hidden = true;
    starting = true;
    startButton.disabled = true;
    startButton.querySelector('span').textContent = 'Opening AR…';
    ensureAudio();
    try {
      if (!gl) gl = canvas.getContext('webgl', { alpha: true, antialias: true, depth: true, xrCompatible: true, preserveDrawingBuffer: false });
      if (!gl) throw new Error('WebGL is not available on this device.');
      if (!navigator.xr?.requestSession) throw new Error('WebXR is not available in this browser.');
      const request = navigator.xr.requestSession('immersive-ar', {
        requiredFeatures: ['local', 'dom-overlay'],
        domOverlay: { root: overlay }
      });
      const session = await request;
      xrSession = session;
      await gl.makeXRCompatible();
      initGL();
      const layer = new XRWebGLLayer(session, gl, { alpha: true, depth: true, antialias: true });
      session.updateRenderState({ baseLayer: layer });
      referenceSpace = await session.requestReferenceSpace('local');
      targets = makeTargets();
      score = 0;
      rounds = TOTAL_ROUNDS;
      scoreNode.textContent = '00';
      timerNode.textContent = '00:00.0';
      renderAmmo();
      active = true;
      startingAt();
      intro.hidden = true;
      result.hidden = true;
      hintText.textContent = 'TURN TO FIND · CENTER · TAP TO FIRE';
      liveStatus.textContent = 'Tracked AR started. Twenty balloons are fixed around you. Turn the phone to find them.';
      session.addEventListener('end', () => {
        if (xrSession === session) xrSession = null;
        if (active) {
          active = false;
          intro.hidden = false;
          startButton.disabled = false;
          startButton.querySelector('span').textContent = 'Start AR game';
          arError.hidden = false;
          arError.textContent = 'AR session ended. Tap Start AR game to begin again.';
          liveStatus.textContent = 'AR session ended.';
        }
      }, { once: true });
      session.requestAnimationFrame(renderFrame);
    } catch (error) {
      if (xrSession) {
        try { await xrSession.end(); } catch { /* Session may already have ended. */ }
        xrSession = null;
      }
      arError.hidden = false;
      arError.textContent = error?.message?.includes('WebXR') || error?.name === 'NotSupportedError'
        ? 'Tracked AR is not available here. Try a WebXR-capable Android phone/browser.'
        : 'Could not start tracked AR. Check camera and motion permissions, then try again.';
      liveStatus.textContent = arError.textContent;
    } finally {
      starting = false;
      startButton.disabled = false;
      startButton.querySelector('span').textContent = 'Start AR game';
    }
  }

  function startingAt() {
    startedAt = performance.now();
  }

  function finish(won) {
    if (!active) return;
    active = false;
    const elapsed = performance.now() - startedAt;
    timerNode.textContent = formatTime(elapsed);
    finalTimeNode.textContent = formatTime(elapsed);
    if (won) {
      resultKicker.textContent = '15 TARGETS · COMPLETE';
      resultTitle.textContent = 'Orbit cleared.';
      resultCopy.textContent = 'Your time from the start button to the fifteenth balloon burst.';
      liveStatus.textContent = `Success. Fifteen balloons in ${formatTime(elapsed)}.`;
      vibrate([50, 25, 90, 25, 180]);
      window.setTimeout(() => {
        result.hidden = false;
        launchConfetti();
        game.classList.add('disco');
        window.setTimeout(() => game.classList.remove('disco'), 4500);
        const finishedSession = xrSession;
        if (finishedSession) finishedSession.end().then(startDiscoTorch).catch(() => {});
        else startDiscoTorch();
      }, 300);
    } else {
      result.hidden = false;
      resultKicker.textContent = 'ROUNDS COMPLETE';
      resultTitle.textContent = 'Out of rounds.';
      resultCopy.textContent = `You burst ${score} of ${TARGET_HITS}. Turn and try a new run.`;
      liveStatus.textContent = `Out of rounds. ${score} balloons burst.`;
    }
  }

  async function startDiscoTorch() {
    if (!navigator.mediaDevices?.getUserMedia) return;
    try {
      torchStream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' } } });
      const track = torchStream.getVideoTracks()[0];
      if (!track?.getCapabilities?.().torch) return stopTorch();
      const stopAt = Date.now() + 4200;
      const pulse = async () => {
        if (!torchStream || Date.now() >= stopAt) return stopTorch();
        try {
          await track.applyConstraints({ advanced: [{ torch: true }] });
          torchTimer = setTimeout(async () => {
            if (!torchStream) return;
            try { await track.applyConstraints({ advanced: [{ torch: false }] }); } catch { /* Track may have ended. */ }
            torchTimer = setTimeout(pulse, 170);
          }, 150);
        } catch { stopTorch(); }
      };
      pulse();
    } catch { /* CSS disco remains as the visual fallback if torch access is unavailable. */ }
  }

  function stopTorch() {
    clearTimeout(torchTimer);
    if (!torchStream) return;
    for (const track of torchStream.getTracks()) {
      try {
        const pending = track.applyConstraints?.({ advanced: [{ torch: false }] });
        pending?.catch(() => {});
      } catch { /* Optional device capability. */ }
      track.stop();
    }
    torchStream = null;
  }

  function burstConfetti() {
    const ctx = confettiCanvas.getContext('2d');
    if (!ctx) return;
    const rect = overlay.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    confettiCanvas.width = rect.width * dpr;
    confettiCanvas.height = rect.height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const colors = ['#75e5ed', '#f278c3', '#a793ff', '#ffe08a'];
    const pieces = Array.from({ length: 18 }, () => ({
      x: rect.width / 2, y: rect.height / 2,
      vx: -3.2 + Math.random() * 6.4, vy: -3.8 + Math.random() * 6.2,
      size: 2 + Math.random() * 3, color: colors[Math.floor(Math.random() * colors.length)]
    }));
    const start = performance.now();
    const draw = (now) => {
      const elapsed = now - start;
      ctx.clearRect(0, 0, rect.width, rect.height);
      for (const p of pieces) {
        p.x += p.vx; p.y += p.vy; p.vy += 0.08;
        ctx.globalAlpha = Math.max(0, 1 - elapsed / 620);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x, p.y, p.size, p.size * 1.5);
      }
      ctx.globalAlpha = 1;
      if (elapsed < 640) confettiFrame = requestAnimationFrame(draw);
      else ctx.clearRect(0, 0, rect.width, rect.height);
    };
    cancelAnimationFrame(confettiFrame);
    confettiFrame = requestAnimationFrame(draw);
  }

  function launchConfetti() {
    stopConfetti();
    const ctx = confettiCanvas.getContext('2d');
    if (!ctx) return;
    const rect = overlay.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    confettiCanvas.width = rect.width * dpr;
    confettiCanvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);
    const colors = ['#75e5ed', '#f278c3', '#a793ff', '#ffe08a', '#eef7ff'];
    const pieces = Array.from({ length: 110 }, () => ({
      x: Math.random() * rect.width, y: -Math.random() * rect.height * .5,
      vx: -2.8 + Math.random() * 5.6, vy: 2 + Math.random() * 4,
      gravity: .035 + Math.random() * .07, width: 3 + Math.random() * 4,
      height: 5 + Math.random() * 7, spin: Math.random() * Math.PI,
      spinSpeed: -.12 + Math.random() * .24,
      color: colors[Math.floor(Math.random() * colors.length)], alpha: 1
    }));
    const start = performance.now();
    const draw = (now) => {
      ctx.clearRect(0, 0, rect.width, rect.height);
      for (const p of pieces) {
        p.x += p.vx; p.y += p.vy; p.vy += p.gravity; p.spin += p.spinSpeed;
        p.alpha = Math.max(0, 1 - (now - start) / 4200);
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.spin);
        ctx.globalAlpha = p.alpha; ctx.fillStyle = p.color;
        ctx.fillRect(-p.width / 2, -p.height / 2, p.width, p.height); ctx.restore();
      }
      if (now - start < 4300) confettiFrame = requestAnimationFrame(draw);
      else ctx.clearRect(0, 0, rect.width, rect.height);
    };
    confettiFrame = requestAnimationFrame(draw);
  }

  function stopConfetti() {
    cancelAnimationFrame(confettiFrame);
    confettiCanvas.getContext('2d')?.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
  }

  async function startAgain() {
    stopTorch();
    stopConfetti();
    game.classList.remove('disco', 'miss');
    result.hidden = true;
    intro.hidden = false;
    arError.hidden = true;
    startButton.disabled = false;
    startButton.querySelector('span').textContent = 'Start AR game';
    if (xrSession) {
      try { await xrSession.end(); } catch { /* Session may already have ended. */ }
    }
    beginGame();
  }

  async function closeGame() {
    active = false;
    stopTorch();
    stopConfetti();
    if (xrSession) {
      const session = xrSession;
      xrSession = null;
      try { await session.end(); } catch { /* Session may already have ended. */ }
    }
    if (audioContext) audioContext.close().catch(() => {});
    if (window.opener) {
      window.close();
      window.setTimeout(() => { window.location.href = './'; }, 200);
    } else {
      window.location.href = './';
    }
  }

  overlay.addEventListener('pointerdown', (event) => {
    if (!active || !result.hidden || !event.isPrimary) return;
    if (event.target.closest('button, .game-hud')) return;
    event.preventDefault();
    shoot();
  });
  startButton.addEventListener('click', beginGame);
  playAgainButton.addEventListener('click', startAgain);
  closeButton.addEventListener('click', closeGame);
  introCloseButton.addEventListener('click', closeGame);
  closeResultButton.addEventListener('click', closeGame);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopTorch(); });
  window.addEventListener('pagehide', () => {
    stopTorch();
    if (xrSession) xrSession.end().catch(() => {});
    audioContext?.close().catch(() => {});
  });
  window.addEventListener('resize', stopConfetti);
  renderAmmo();
})();
