'use strict';

// Short, practical starting points shown beside each live demo.
window.demoExamples = {
  'light-show': `const stream = await navigator.mediaDevices.getUserMedia({
  video: { facingMode: { ideal: "environment" } }
});
const track = stream.getVideoTracks()[0];
if (!track.getCapabilities?.().torch) throw new Error("No torch");
await track.applyConstraints({ advanced: [{ torch: true }] });
// On stop: turn the torch off, then stream.getTracks().forEach(t => t.stop())`,

  wand: `if (typeof DeviceMotionEvent.requestPermission === "function") {
  if (await DeviceMotionEvent.requestPermission() !== "granted") return;
}
const onMotion = ({ rotationRate }) => {
  if (!rotationRate) return;
  const { alpha = 0, beta = 0, gamma = 0 } = rotationRate;
  if (Math.hypot(alpha, beta, gamma) > 350) castSpell();
};
addEventListener("devicemotion", onMotion);
// On stop: removeEventListener("devicemotion", onMotion)`,

  balloon: `const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
const context = new AudioContext();
const analyser = context.createAnalyser();
context.createMediaStreamSource(stream).connect(analyser);
const samples = new Uint8Array(analyser.fftSize);
function tick() {
  analyser.getByteTimeDomainData(samples);
  const rms = Math.sqrt(samples.reduce((s, x) => s + ((x - 128) / 128) ** 2, 0) / samples.length);
  balloon.style.transform = \`scale(\${1 + rms * 2})\`;
  requestAnimationFrame(tick);
}
tick();
// On stop: stream.getTracks().forEach(t => t.stop()); context.close()`,

  tilt: `if (typeof DeviceOrientationEvent.requestPermission === "function") {
  if (await DeviceOrientationEvent.requestPermission() !== "granted") return;
}
addEventListener("deviceorientation", ({ beta, gamma }) => {
  if (beta == null || gamma == null) return;
  ball.x += Math.max(-1, Math.min(1, gamma / 45));
  ball.y += Math.max(-1, Math.min(1, beta / 45));
  draw();
});`,

  shake: `let lastShake = 0;
addEventListener("devicemotion", ({ accelerationIncludingGravity: a }) => {
  if (!a || a.x == null || a.y == null || a.z == null) return;
  const force = Math.hypot(a.x, a.y, a.z);
  const now = performance.now();
  if (force > 22 && now - lastShake > 500) {
    lastShake = now;
    addPointToSelectedTeam();
  }
});`,

  compass: `const position = await new Promise((resolve, reject) =>
  navigator.geolocation.getCurrentPosition(resolve, reject));
const targetBearing = bearingToMarina(position.coords);
addEventListener("deviceorientation", e => {
  const heading = e.webkitCompassHeading ??
    (e.absolute && e.alpha != null ? (360 - e.alpha) % 360 : null);
  if (heading == null) return; // Compass fields vary by browser.
  arrow.style.rotate = \`\${targetBearing - heading}deg\`;
});`,

  vibrate: `function tapHaptic() {
  if ("vibrate" in navigator) navigator.vibrate(80);
  // Haptic feedback is not exposed consistently across browsers.
  // Keep the control understandable when no haptic API is available.
}`,

  nfc: `if (!("NDEFReader" in window)) throw new Error("Web NFC unavailable");
const reader = new NDEFReader();
reader.onreading = ({ message }) => {
  for (const record of message.records) showRecord(record.recordType, record);
};
reader.onreadingerror = () => showMessage("No readable NDEF data. Some payment and transit cards protect their contents.");
await reader.scan(); // Call from a user gesture on a supported device.
// Web NFC reads NDEF records; it doesn't expose payment credentials.
// To write: await reader.write({ records: [{ recordType: "url", data: location.href }] });`,

  barcode: `const stream = await navigator.mediaDevices.getUserMedia({
  video: { facingMode: { ideal: "environment" } }
});
video.srcObject = stream;
await video.play();
const detector = new BarcodeDetector({ formats: ["qr_code", "ean_13"] });
const [code] = await detector.detect(video);
if (code) showScannedValue(code.rawValue);
// On stop: stream.getTracks().forEach(t => t.stop())`,

  contacts: `if (!navigator.contacts?.select) throw new Error("Contact Picker unavailable");
try {
  const contacts = await navigator.contacts.select(["name", "tel"], { multiple: true });
  showOnlyFieldsTheUserSelected(contacts);
} catch (error) {
  if (error.name !== "AbortError") throw error;
}`,

  otp: `const controller = new AbortController();
setTimeout(() => controller.abort(), 60_000);
try {
  const credential = await navigator.credentials.get({
    otp: { transport: ["sms"] }, signal: controller.signal
  });
  otpInput.value = credential.code;
} catch (error) {
  if (error.name !== "AbortError") throw error;
}`,

  speech: `const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
if (!SpeechRecognition) throw new Error("Speech recognition unavailable");
const recognition = new SpeechRecognition();
recognition.lang = "ta-IN";
recognition.onresult = event => {
  const words = event.results[0][0].transcript.toLowerCase();
  applyVoiceCommand(words);
};
recognition.start(); // Start from a user gesture.`,

  share: `const file = new File([pngBlob], "snapshot.png", { type: "image/png" });
if (navigator.canShare?.({ files: [file] })) {
  await navigator.share({ title: "My drawing", files: [file] });
} else if (navigator.share) {
  await navigator.share({ title: "My drawing", url: location.href });
} else {
  downloadOrCopy(file); // A useful fallback for browsers without sharing.
}`,

  wakelock: `let lock;
async function keepScreenAwake() {
  if (!navigator.wakeLock) return;
  lock = await navigator.wakeLock.request("screen");
  lock.addEventListener("release", () => { lock = null; });
}
// Call after a user gesture; release with await lock?.release() when done.`,

  bluetooth: `const device = await navigator.bluetooth.requestDevice({
  filters: [{ services: ["battery_service"] }]
});
const server = await device.gatt.connect();
const service = await server.getPrimaryService("battery_service");
const level = await service.getCharacteristic("battery_level");
const value = await level.readValue();
showBattery(value.getUint8(0));
// Disconnect when finished: device.gatt.disconnect()`,

  sensors: `if (!("Accelerometer" in window)) throw new Error("Sensor unavailable");
const sensor = new Accelerometer({ frequency: 30 });
sensor.addEventListener("reading", () => {
  showVector(sensor.x, sensor.y, sensor.z);
});
sensor.addEventListener("error", event => showError(event.error));
sensor.start();
// Stop when the view closes: sensor.stop()`,

  touch: `canvas.addEventListener("pointerdown", event => {
  canvas.setPointerCapture(event.pointerId);
  paintAt(event.offsetX, event.offsetY, event.pressure);
});
canvas.addEventListener("pointermove", event => {
  if (event.buttons) paintAt(event.offsetX, event.offsetY, event.pressure);
});
// Pointer Events give each active finger its own pointerId.`,

  device: `if (navigator.getBattery) {
  const battery = await navigator.getBattery();
  showBattery(battery.level, battery.charging);
}
const connection = navigator.connection;
if (connection) showNetworkHint(connection.effectiveType);
// Treat these values as hints; avoid using them as identity or access controls.`,

  orientation: `await document.documentElement.requestFullscreen();
try {
  await screen.orientation.lock("landscape");
} catch {
  showRotateDeviceHint(); // Locking is not available in every browser.
}
// Start from a user gesture; unlock or exit fullscreen when the mode ends.`,

  fold: `if (navigator.devicePosture) {
  const update = () => showPosture(navigator.devicePosture.type);
  navigator.devicePosture.addEventListener("change", update);
  update();
}
// Also use CSS viewport-segment environment variables where supported.
// Keep a normal responsive layout for devices without fold information.`,

  ar: `<model-viewer
  src="/models/astronaut.glb"
  ios-src="/models/astronaut.usdz"
  alt="Astronaut model"
  ar
  ar-modes="scene-viewer webxr quick-look"
  camera-controls>
</model-viewer>
<!-- Add the model-viewer web component and test AR on real devices. -->`
};

// One short API token is highlighted in each example, matching the live demo.
window.demoExampleFocus = {
  'light-show': 'getUserMedia', wand: 'devicemotion', balloon: 'getUserMedia', tilt: 'deviceorientation',
  shake: 'devicemotion', compass: 'deviceorientation', vibrate: 'navigator.vibrate', nfc: 'NDEFReader',
  barcode: 'BarcodeDetector', contacts: 'navigator.contacts.select', otp: 'navigator.credentials.get',
  speech: 'SpeechRecognition', share: 'navigator.share', wakelock: 'navigator.wakeLock.request',
  bluetooth: 'requestDevice', sensors: 'Accelerometer', touch: 'setPointerCapture', device: 'navigator.getBattery',
  orientation: 'requestFullscreen', fold: 'navigator.devicePosture', ar: '<model-viewer', 'ar-space': 'immersive-ar',
};

window.demoExamples['ar-space'] = `if (!navigator.xr || !await navigator.xr.isSessionSupported("immersive-ar")) {
  show3DPreview(); // Keep the scene usable without camera AR.
} else {
  const session = await navigator.xr.requestSession("immersive-ar", {
    optionalFeatures: ["local-floor"]
  });
  const gl = canvas.getContext("webgl", { alpha: true, xrCompatible: true });
  await gl.makeXRCompatible();
  session.updateRenderState({ baseLayer: new XRWebGLLayer(session, gl, { alpha: true }) });
  const space = await session.requestReferenceSpace("local");
  session.requestAnimationFrame((time, frame) => renderFlyingObjects(time, frame, space));
}`;
