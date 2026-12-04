'use strict';

// Short, practical code moments that match the talk and live demo order.
window.demoExamples = {
  wand: `const onMotion = ({ rotationRate }) => {
  if (!rotationRate) return;
  const { alpha = 0, beta = 0, gamma = 0 } = rotationRate;
  if (Math.hypot(alpha, beta, gamma) > 350) castSpell();
};
// iOS may require DeviceMotionEvent.requestPermission() from a tap.
addEventListener("devicemotion", onMotion);
// On stop: removeEventListener("devicemotion", onMotion)`,

  tilt: `const onTilt = ({ beta, gamma }) => {
  if (beta == null || gamma == null) return;
  ball.x += clamp(gamma / 30, -1, 1);
  ball.y += clamp(beta / 30, -1, 1);
  if (insideTarget(ball)) scoreAndCelebrate();
};
// Request DeviceOrientationEvent permission from a tap when required.
addEventListener("deviceorientation", onTilt);`,

  sensors: `const accel = new Accelerometer({ frequency: 30 });
const gyro = new Gyroscope({ frequency: 30 });
accel.addEventListener("reading", () => showAcceleration(accel.x, accel.y, accel.z));
gyro.addEventListener("reading", () => showRotation(gyro.x, gyro.y, gyro.z));
accel.start();
gyro.start();
// Stop both sensors when this view closes.`,

  'light-show': `const stream = await navigator.mediaDevices.getUserMedia({
  video: { facingMode: { ideal: "environment" } }, audio: false
});
const track = stream.getVideoTracks()[0];
if (!track.getCapabilities?.().torch) throw new Error("Torch unavailable");
await track.applyConstraints({ advanced: [{ torch: true }] });
// For SOS / disco, alternate torch on and off with timed patterns.
await track.applyConstraints({ advanced: [{ torch: false }] });
stream.getTracks().forEach(track => track.stop());`,

  balloon: `const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
const context = new AudioContext();
const analyser = context.createAnalyser();
context.createMediaStreamSource(stream).connect(analyser);
const samples = new Uint8Array(analyser.fftSize);
function tick() {
  analyser.getByteTimeDomainData(samples);
  const rms = measureRms(samples);
  balloon.style.transform = \`scale(\${1 + rms * 2})\`;
  if (rms > popThreshold) popBalloon();
  requestAnimationFrame(tick);
}
tick(); // Stop the stream and close AudioContext when done.`,

  barcode: `const stream = await navigator.mediaDevices.getUserMedia({
  video: { facingMode: { ideal: "environment" } }, audio: false
});
video.srcObject = stream;
await video.play();
const detector = new BarcodeDetector({ formats: ["qr_code", "ean_13"] });
const [result] = await detector.detect(video);
if (result) showScannedValue(result.rawValue);
// On stop: stream.getTracks().forEach(track => track.stop())`,

  nfc: `if (!("NDEFReader" in window)) throw new Error("Web NFC unavailable");
const reader = new NDEFReader();
reader.onreading = ({ message }) => {
  for (const record of message.records) showRecord(record);
};
reader.onreadingerror = () => showMessage("No readable NDEF data");
await reader.scan(); // Call from a user gesture.
// Web NFC reads NDEF; protected payment/transit data isn't exposed.`,

  bluetooth: `const device = await navigator.bluetooth.requestDevice({
  filters: [{ services: ["battery_service"] }]
});
const server = await device.gatt.connect();
const service = await server.getPrimaryService("battery_service");
const level = await service.getCharacteristic("battery_level");
const value = await level.readValue();
showBattery(value.getUint8(0));
device.gatt.disconnect();`,

  contacts: `const contacts = await navigator.contacts.select(
  ["name", "tel"], { multiple: true }
);
// The user chooses exactly which contacts to share.
showSelectedContacts(contacts);`,

  share: `const file = new File([pngBlob], "snapshot.png", { type: "image/png" });
if (navigator.canShare?.({ files: [file] })) {
  await navigator.share({ title: "My snapshot", files: [file] });
} else if (navigator.share) {
  await navigator.share({ title: "My snapshot", url: location.href });
} else {
  await navigator.clipboard.writeText(location.href);
}`,

  vibrate: `const patterns = {
  tap: [18],
  confirm: [24, 55, 36],
  error: [70, 55, 70, 55, 70],
  success: [30, 50, 30, 50, 100]
};
if ("vibrate" in navigator) navigator.vibrate(patterns.success);
// Keep a visible state for devices without browser vibration support.`,

  device: `const battery = await navigator.getBattery?.();
if (battery) showBattery(battery.level, battery.charging);
const connection = navigator.connection;
if (connection) showNetwork(connection.effectiveType, connection.saveData);
if (navigator.deviceMemory) showMemoryHint(navigator.deviceMemory);
// These are hints; never treat them as identity or access controls.`,

  touch: `canvas.addEventListener("pointerdown", event => {
  canvas.setPointerCapture(event.pointerId);
  paint(event.pointerId, event.offsetX, event.offsetY, event.pressure);
});
canvas.addEventListener("pointermove", event => {
  if (event.buttons) paint(event.pointerId, event.offsetX, event.offsetY, event.pressure);
});
// Pointer IDs track simultaneous fingers.`,

  ar: `<model-viewer
  src="/models/astronaut.glb"
  ios-src="/models/astronaut.usdz"
  alt="Astronaut model"
  ar ar-modes="scene-viewer webxr quick-look"
  camera-controls>
</model-viewer>
<!-- One model; browser hands off to the platform AR viewer. -->`,

  'ar-space': `const session = await navigator.xr.requestSession("immersive-ar", {
  optionalFeatures: ["local-floor"]
});
const gl = canvas.getContext("webgl", { alpha: true, xrCompatible: true });
await gl.makeXRCompatible();
session.updateRenderState({ baseLayer: new XRWebGLLayer(session, gl, { alpha: true }) });
const space = await session.requestReferenceSpace("local");
session.requestAnimationFrame((time, frame) => renderFlyingObjects(time, frame, space));`,
};

// Highlight the browser API call discussed in each demo.
window.demoExampleFocus = {
  wand: 'devicemotion', tilt: 'deviceorientation', sensors: 'Accelerometer',
  'light-show': 'getUserMedia', balloon: 'getUserMedia', barcode: 'BarcodeDetector',
  nfc: 'NDEFReader', bluetooth: 'navigator.bluetooth.requestDevice',
  contacts: 'navigator.contacts.select', share: 'navigator.share',
  vibrate: 'navigator.vibrate', device: 'navigator.getBattery',
  touch: 'setPointerCapture', ar: '<model-viewer', 'ar-space': 'immersive-ar',
};
