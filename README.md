# Guitar tuner

An installable web app for tuning a guitar to standard tuning (E A D G B E).
Audio is analysed on the device and is never recorded or sent anywhere.

**App:** https://dvlabdev.github.io/guitar-tuner/

On Android: open the link in Chrome, then menu ⋮ → *Add to Home screen*.

## Development

You only need Node; there are no dependencies to install.

```
npm start   # http://localhost:8080
npm test
```

- `js/pitch.js`: pitch detection (McLeod Pitch Method)
- `js/tuning.js`: notes, strings, smoothing, in-tune confirmation and scale
- `js/audio.js`: microphone
- `js/ui.js`, `js/main.js`: interface and main loop
- `sw.js`: offline support
