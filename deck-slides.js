'use strict';

// Keep the talk and guided gallery in one deliberate demo order.
(() => {
  const deck = document.getElementById('deck');
  const agenda = deck.querySelector('[data-scene="agenda"]');
  const decision = deck.querySelector('[data-scene="decision"]');
  let node = agenda.nextElementSibling;
  while (node && node !== decision) {
    const next = node.nextElementSibling;
    node.remove();
    node = next;
  }

  const chapters = {
    sense: { n: '01', title: 'Sense & motion', className: 'sense-slide', mark: 'flick-mark', motif: 'motif-sense' },
    capture: { n: '02', title: 'Capture & create', className: 'capture-slide', mark: 'lens-mark', motif: 'motif-capture' },
    connect: { n: '03', title: 'Connect nearby', className: 'nfc-slide', mark: 'nfc-mark', motif: 'motif-connect' },
    respond: { n: '04', title: 'Respond naturally', className: 'share-slide', mark: 'share-mark', motif: 'motif-respond' },
    adapt: { n: '05', title: 'Hardware & depth', className: 'paint-slide', mark: 'stroke-mark', motif: 'motif-adapt' },
  };
  const safe = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const apiCode = (code, focus) => {
    let result = safe(code);
    for (const term of (Array.isArray(focus) ? focus : [focus]).filter(Boolean)) {
      const token = safe(term);
      result = result.replace(token, `<mark class="api-highlight">${token}</mark>`);
    }
    return result;
  };
  const motif = chapter => `<svg class="scene-motif ${chapter.motif}" viewBox="0 0 80 36" aria-hidden="true" focusable="false"><path data-stroke="0" d="M7 27 Q19 11 36 16 T72 7"/><path data-stroke="1" d="M12 31 Q25 21 39 24 T67 15"/></svg>`;
  const chapterSlide = (scene, key, title, lead, sample, detail, code, focus, foot, note = '') => {
    const c = chapters[key];
    const heading = title.split('|');
    return `<section data-scene="${scene}" class="slide capability-slide ${c.className}" data-chapter="${key}" data-label="${safe(sample)}">
      <div class="chapter-copy">
        <p class="kicker"><i class="${c.mark}" data-motion-marker aria-hidden="true"></i>${c.n} · ${c.title}</p>
        <h2>${heading[0]}<br><em>${heading[1]}</em></h2>
        <p class="lead">${lead}</p>${note}
      </div>
      <div class="chapter-code">
        ${motif(c)}
        <p class="sample-title">${sample} <span>${detail}</span></p>
        <pre><code>${apiCode(code, focus)}</code></pre>
        <p class="code-foot">${foot}</p>
      </div>
    </section>`;
  };
  const demoSlide = (scene, key, demoId, title, lead, checkpointClass, caption) => {
    const c = chapters[key];
    return `<section data-scene="${scene}" class="slide demo-slide ${checkpointClass}" data-chapter="${key}" data-label="${safe(title)}" data-demo-target="${demoId}">
      <div class="demo-copy">
        <p class="kicker"><i class="${c.mark}" data-motion-marker aria-hidden="true"></i>${c.n} · ${c.title}</p>
        <h2>${title}</h2>
        <p class="lead">${lead}</p>
        <a class="url demo-url" href="https://jaga3421.github.io/phone-superpowers/demo/#${demoId}">demo/#${demoId}</a>
      </div>
      <div class="qr-frame" aria-hidden="true">${motif(c)}<div class="qr" data-qr></div><span class="qr-caption">${caption}</span></div>
    </section>`;
  };

  const slides = [
    chapterSlide('sense', 'sense', 'Phone motion becomes|input.', 'The browser can report orientation, acceleration and rotation. A flick reads gyroscope rotation rate; a tilt reads the phone’s angle.', 'DeviceMotionEvent', 'acceleration + rotationRate', `function onMotion(event) {
  const acceleration = event.acceleration;
  const rotationRate = event.rotationRate;
  if (acceleration) showAcceleration(acceleration);
  if (rotationRate) showRotation(rotationRate);
  if (rotationRate && flicked(rotationRate)) cast();
}
addEventListener("devicemotion", onMotion);`, ['event.acceleration', 'event.rotationRate'], 'Use DeviceMotionEvent for acceleration and rotation rate. DeviceOrientationEvent exposes beta and gamma angles for tilt controls. Permission may require a user tap.'),
    demoSlide('wand', 'sense', 'wand', 'Try the magic wand.', 'Tap “Pick up the wand”, then flick your wrist. Rotation rate crosses a threshold and triggers a visual spell.', 'wand-checkpoint', 'Scan to try the magic wand'),
    chapterSlide('tilt-code', 'sense', 'Tilt the phone.|Guide the ball.', 'Use the orientation angles to steer. On a successful landing, pause the ball in the recessed target, then confirm the score with motion and haptics.', 'DeviceOrientationEvent', 'beta / gamma · navigator.vibrate()', `const onTilt = ({ beta, gamma }) => {
  if (beta == null || gamma == null) return;
  ball.x += clamp(gamma / 30, -1, 1);
  ball.y += clamp(beta / 30, -1, 1);
  if (insideTarget(ball)) celebrateAndScore();
};
addEventListener("deviceorientation", onTilt);`, ['deviceorientation', 'navigator.vibrate'], 'Ask for orientation permission from the Start button when a browser requires it. The game adds a five-second audience countdown.'),
    demoSlide('tilt', 'sense', 'tilt', 'Tilt the ball into the hole.', 'Get ready during the 5 → 1 countdown. Keep the phone level, then tilt gently. The ball settles into the deep target before the score, confetti and haptic confirmation.', 'wand-checkpoint', 'Scan to play the tilt game'),
    chapterSlide('sensor-code', 'sense', 'Read the sensors.|See the signal.', 'Show the audience the raw values behind motion experiences: acceleration measures linear movement, while the gyroscope measures angular velocity.', 'Generic Sensor API', 'Accelerometer + Gyroscope', `const accelerometer = new Accelerometer({ frequency: 30 });
const gyroscope = new Gyroscope({ frequency: 30 });
accelerometer.addEventListener("reading", () =>
  showAcceleration(accelerometer.x, accelerometer.y, accelerometer.z));
gyroscope.addEventListener("reading", () =>
  showRotation(gyroscope.x, gyroscope.y, gyroscope.z));
accelerometer.start();
gyroscope.start();`, ['new Accelerometer', 'new Gyroscope'], 'Feature-detect each sensor and keep a DeviceMotionEvent fallback. Sensor availability and permission vary by browser and device.'),
    demoSlide('sensors', 'sense', 'sensors', 'Inspect the raw sensor feed.', 'Start the feed and move the phone. Compare acceleration and gyroscope values, then connect each signal to a real interaction.', 'wand-checkpoint', 'Scan to inspect phone sensors'),

    chapterSlide('capture', 'capture', 'Use the rear|torch.', 'A camera video track can expose the flashlight LED. Use the same switch to send an SOS pattern or a restrained disco pulse.', 'MediaStreamTrack', 'torch capability + applyConstraints()', `const stream = await navigator.mediaDevices.getUserMedia({
  video: { facingMode: { ideal: "environment" } }
});
const track = stream.getVideoTracks()[0];
if (track.getCapabilities?.().torch) {
  await track.applyConstraints({ advanced: [{ torch: true }] });
}
// On stop: torch false, then stop every stream track.`, ['getUserMedia', 'applyConstraints'], 'Torch support is hardware-specific. Keep a clear unsupported-device message and always stop the camera stream.'),
    demoSlide('light', 'capture', 'light-show', 'Send a flashlight signal.', 'Choose SOS or Disco on a supported phone. Stop the pattern to turn off the torch and release the camera.', 'light-checkpoint', 'Scan to try torchlight SOS & disco'),
    chapterSlide('balloon-code', 'capture', 'A microphone can|measure a breath.', 'The analyser turns live audio into a signal. Use its amplitude to inflate a visual object, then fire a clear success state at the threshold.', 'getUserMedia + AnalyserNode', 'microphone amplitude', `const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
const context = new AudioContext();
const analyser = context.createAnalyser();
context.createMediaStreamSource(stream).connect(analyser);
analyser.getByteTimeDomainData(samples);
const rms = measureRms(samples);
balloon.style.transform = \`scale(\${1 + rms * 2})\`;
if (rms > popThreshold) popBalloon();`, ['getUserMedia', 'createAnalyser'], 'Request microphone access only after a tap. Stop the media tracks when the interaction ends.'),
    demoSlide('balloon', 'capture', 'balloon', 'Blow to pop the balloon.', 'Allow microphone access, then blow gently near the phone. The balloon grows with the sound and pops at its limit.', 'light-checkpoint', 'Scan to try the balloon demo'),
    chapterSlide('barcode-code', 'capture', 'One camera.|QR or barcode.', 'The Shape Detection API can read a QR code or product barcode from the camera stream without a third-party scanning library.', 'BarcodeDetector', 'QR + EAN-13', `const detector = new BarcodeDetector({
  formats: ["qr_code", "ean_13"]
});
const results = await detector.detect(video);
for (const result of results) {
  showScannedValue(result.format, result.rawValue);
}`, ['BarcodeDetector', 'qr_code'], 'Feature-detect BarcodeDetector, request the rear camera from a user gesture, and stop every track when scanning ends.'),
    demoSlide('barcode', 'capture', 'barcode', 'Scan a QR or barcode.', 'Point the rear camera at a QR code or an EAN-13 product barcode. The decoded value appears in the focused demo.', 'light-checkpoint', 'Scan to try QR and barcode scanning'),

    chapterSlide('connect', 'connect', 'A tap can|read a tag.', 'Web NFC reads NDEF messages from compatible tags. Credit and metro credentials are protected and aren’t exposed as readable web records.', 'Web NFC', 'NDEFReader.scan()', `if (!("NDEFReader" in window)) return showFallback();
const reader = new NDEFReader();
reader.onreading = ({ message }) => {
  for (const record of message.records) showRecord(record);
};
reader.onreadingerror = () => showNoReadableNdef();
await reader.scan();`, ['NDEFReader', 'reader.scan'], 'Use an NDEF sticker for the live test. Web NFC does not unlock payment or transit credentials.'),
    demoSlide('tag', 'connect', 'nfc', 'Read a nearby NFC tag.', 'Use an NDEF sticker for a readable result. A protected bank or metro card may be detected without exposing its contents.', 'nfc-checkpoint', 'Scan to try the NFC reader'),
    chapterSlide('bluetooth-code', 'connect', 'Pair with a|nearby gadget.', 'Web Bluetooth opens the browser’s device chooser. The user chooses a nearby BLE gadget, then the page reads only the GATT service it requested.', 'Web Bluetooth', 'requestDevice() + GATT', `const device = await navigator.bluetooth.requestDevice({
  filters: [{ services: ["battery_service"] }]
});
const server = await device.gatt.connect();
const service = await server.getPrimaryService("battery_service");
const level = await service.getCharacteristic("battery_level");
showBattery((await level.readValue()).getUint8(0));`, ['requestDevice', 'getPrimaryService'], 'Ask for only the service you need. Handle chooser cancellation and disconnect when finished.'),
    demoSlide('bluetooth', 'connect', 'bluetooth', 'Talk to a Bluetooth gadget.', 'Choose a BLE device that exposes the Battery Service. Read its level, then disconnect.', 'nfc-checkpoint', 'Scan to try Web Bluetooth'),
    chapterSlide('contacts-code', 'connect', 'Let the person|choose what to share.', 'The Contact Picker opens a native selection sheet. The page receives only the fields and contacts the person selects.', 'Contact Picker API', 'navigator.contacts.select()', `const contacts = await navigator.contacts.select(
  ["name", "tel"], { multiple: true }
);
showSelectedContacts(contacts);
// A dismissed picker is a normal user outcome.`, ['navigator.contacts.select'], 'Feature-detect the API and provide a manual-entry path where the picker is unavailable.'),
    demoSlide('contacts', 'connect', 'contacts', 'Choose a contact to share.', 'Open the phone’s contact picker, select a contact, and see only the details the person approved.', 'nfc-checkpoint', 'Scan to try the Contact Picker'),

    chapterSlide('respond', 'respond', 'Share with the|native sheet.', 'Pass a file or link to the operating system. The person chooses the destination; a web fallback keeps the action useful.', 'Web Share API', 'canShare() + navigator.share()', `if (navigator.canShare?.({ files: [file] })) {
  await navigator.share({ title: "Snapshot", files: [file] });
} else if (navigator.share) {
  await navigator.share({ title: "Snapshot", url: location.href });
} else {
  await navigator.clipboard.writeText(location.href);
}`, ['navigator.canShare', 'navigator.share'], 'Call share from a user gesture. Treat AbortError as the person dismissing the sheet.'),
    demoSlide('share', 'respond', 'share', 'Open the native share sheet.', 'Share a link or generated image, then dismiss the sheet. The recipient and destination stay with the person holding the phone.', 'share-checkpoint', 'Scan to try native sharing'),
    chapterSlide('haptics-code', 'respond', 'Make feedback|feel clear.', 'Short vibration patterns can distinguish a tap, confirmation, error and success. Always pair haptics with visible feedback.', 'Vibration API', 'navigator.vibrate(pattern)', `const patterns = {
  tap: [18],
  confirm: [24, 55, 36],
  error: [70, 55, 70, 55, 70],
  success: [30, 50, 30, 50, 100]
};
if ("vibrate" in navigator) navigator.vibrate(patterns.success);`, ['navigator.vibrate', 'patterns.success'], 'Browser vibration is not available on every device. Respect reduced-motion preferences and provide visual confirmation.'),
    demoSlide('vibrate', 'respond', 'vibrate', 'Feel the difference.', 'Tap each pattern on a supported phone. The game and status message show how vibration supports a state change.', 'share-checkpoint', 'Scan to try haptic patterns'),

    chapterSlide('device-code', 'adapt', 'Read the|device context.', 'Battery, connection quality and memory are useful hints for adapting a page. They are not stable identity or security signals.', 'Battery + Network Information', 'device capability hints', `const battery = await navigator.getBattery?.();
if (battery) showBattery(battery.level, battery.charging);
const connection = navigator.connection;
if (connection) showNetwork(connection.effectiveType, connection.saveData);
if (navigator.deviceMemory) showMemory(navigator.deviceMemory);`, ['navigator.getBattery', 'navigator.connection'], 'Feature-detect every hint. Support varies by browser; never gate security or access on these values.'),
    demoSlide('device', 'adapt', 'device', 'Inspect device hints.', 'See which hardware and network hints this browser makes available, then keep a useful fallback for the rest.', 'paint-checkpoint', 'Scan to inspect battery and network hints'),
    chapterSlide('touch-code', 'adapt', 'Every finger gets|its own pointer.', 'Pointer Events unify touch, pen and mouse input. Pointer IDs let a canvas track several fingers at once.', 'Pointer Events', 'multi-touch + pressure', `canvas.addEventListener("pointerdown", event => {
  canvas.setPointerCapture(event.pointerId);
  paint(event.pointerId, event.offsetX, event.offsetY, event.pressure);
});
canvas.addEventListener("pointermove", event => {
  if (event.buttons) paint(event.pointerId, event.offsetX, event.offsetY, event.pressure);
});`, ['setPointerCapture', 'pointerId'], 'Keep touch-action behavior intentional so the drawing surface does not fight page gestures.'),
    demoSlide('touch', 'adapt', 'touch', 'Paint with ten fingers.', 'Put several fingers on the canvas at once. Each pointer receives a color and contributes to the live count.', 'paint-checkpoint', 'Scan to try multi-touch painting'),
    chapterSlide('model-code', 'adapt', 'Place a model|in the room.', 'A single model-viewer element can offer the native AR handoff: Scene Viewer on Android and Quick Look on iOS, with a browser preview elsewhere.', 'model-viewer', 'Scene Viewer + Quick Look', `<model-viewer
  src="/models/astronaut.glb"
  ios-src="/models/astronaut.usdz"
  alt="Astronaut model"
  ar ar-modes="scene-viewer webxr quick-look"
  camera-controls>
</model-viewer>`, ['<model-viewer', 'ar-modes'], 'Ship optimized GLB/USDZ assets and test the handoff on real target phones.'),
    demoSlide('model-viewer', 'adapt', 'ar', 'Place a 3D model in the room.', 'Load the astronaut model and use the phone’s AR viewer to place it in the camera scene. No headset required.', 'paint-checkpoint', 'Scan to place a 3D model'),
    chapterSlide('adapt', 'adapt', 'Then let 3D|take flight.', 'When you need a custom live scene, WebXR can draw moving objects over the phone camera. Keep a 3D preview when immersive AR is unavailable.', 'WebXR', 'immersive-ar + transparent layer', `const session = await navigator.xr.requestSession("immersive-ar", {
  optionalFeatures: ["local-floor"]
});
const gl = canvas.getContext("webgl", { alpha: true, xrCompatible: true });
await gl.makeXRCompatible();
session.updateRenderState({ baseLayer: new XRWebGLLayer(session, gl, { alpha: true }) });
const space = await session.requestReferenceSpace("local");`, ['navigator.xr.requestSession', 'immersive-ar'], 'Start from a user gesture on a compatible phone. This is augmented reality; no VR headset is part of the audience demo.'),
    demoSlide('ar-space', 'adapt', 'ar-space', 'Watch 3D objects take flight.', 'Scan for the moving 3D preview. On a compatible Android phone, tap View in AR to layer the scene over the camera.', 'paint-checkpoint', 'Scan to see flying 3D AR'),
  ];

  const fragment = document.createDocumentFragment();
  const template = document.createElement('template');
  for (const html of slides) {
    template.innerHTML = html.trim();
    fragment.append(template.content.firstElementChild);
  }
  deck.insertBefore(fragment, decision);
})();
