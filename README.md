# Phone Superpowers

**Your phone can do _that_ from a browser?** Phone-only web APIs most devs have never used, each with a live demo. Built for a talk at the Chennai web dev meetup.

By Jagadeesh Jayachandran, Lead Developer at Turing, for Chennai Web Engineering.

- **Slides:** https://jaga3421.github.io/phone-superpowers/ (welcome begins with click and sound tests; Left Arrow: previous; Right Arrow or Space: next; `F`: fullscreen)
- **Demos:** https://jaga3421.github.io/phone-superpowers/demo/
- **Balloon Orbit AR game:** https://jaga3421.github.io/phone-superpowers/demo/balloon-game.html (full-screen camera AR; camera access begins when the player taps Start)

Open the demos on your phone and move through one focused experience at a time. Each code spotlight highlights the API call behind that demo. API availability depends on the browser, device, secure context and permissions, so feature-detect and try the actual target devices.

## Capability chapters and live demos

The deck and demo gallery use the same order: Sense & motion, Capture & create, Connect nearby, Respond naturally, then Hardware & depth. The 15 focused demos cover phone motion and raw sensors, the rear torch, microphone input, QR and barcode scanning, NFC, Bluetooth, contact selection, native sharing, haptics, device hints, multi-touch, model-viewer AR and a final flying-object WebXR AR scene.

The examples are starting points, not a promise that every API is available everywhere. Handle permission denial, missing hardware, API errors and browser-specific behavior.

## Run locally

No build step. Any static server works, but most of these APIs need HTTPS (or `localhost`):

```bash
python3 -m http.server 8000
```

Slide links and QR codes use the public GitHub Pages address so they open on audience phones, including during a local preview. Before the talk, open torch, sensor and AR demos on target phones. Camera AR needs a compatible Android browser; the animated 3D preview works without a headset when live AR is unavailable. Web NFC reads NDEF tags. Bank and transit cards may protect their contents and not expose NDEF records. See [TODO.md](TODO.md).

To test on a phone over your LAN you need HTTPS. The GitHub Pages link is the easiest way.
