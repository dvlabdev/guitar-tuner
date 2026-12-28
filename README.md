# Guitar tuner

An installable web app for tuning a guitar: standard, drop D, double drop D, drop C,
half and full step down, DADGAD, open D, open E and open G.
Swipe the notes sideways to change tuning, or swipe slightly and hold to pick one from a fan.
The settings choose which tunings appear there, and let you create up to 8 of your own.
With a capo set, notes and reference tones move up to the pitch you hear.
Chromatic mode recognises any note on the neck.
The reference pitch can be set from A = 415 to 466 Hz.
The intonation check compares each open string with its 12th fret and shows which way to move the saddle. It is offered once every string is in tune, and is always in the settings.
Audio is analysed on the device and is never recorded or sent anywhere.

**App:** https://dvlabdev.github.io/guitar-tuner/

On Android: open the link in Chrome, then menu ⋮ → *Add to Home screen*.
On iPhone: open the link in Safari, then Share → *Add to Home Screen*.

## Development

You only need Node; there are no dependencies to install.

```
npm start   # http://localhost:8080
npm test
npm run stamp   # after changing any app file, before publishing
```

The stamp updates the version in `sw.js`, which is what makes installed copies update. `npm test` fails if it is missing.

- `js/pitch.js`: pitch detection (McLeod Pitch Method)
- `js/tuning.js`: notes, strings, smoothing, in-tune confirmation and scale
- `js/intonation.js`: intonation check at the 12th fret
- `js/audio.js`: microphone
- `js/level.js`: microphone level shown while waiting
- `js/tone.js`: reference tone
- `js/storage.js`: saved preferences
- `js/dial.js`: swipe to change tuning
- `js/fan.js`: swipe and hold to pick a tuning
- `js/tunings.js`: choice of the tunings to show
- `js/custom.js`, `js/editor.js`: tunings created by the user
- `js/capo.js`: capo panel
- `js/panel.js`: bottom panels and About
- `js/settings.js`: settings panel
- `js/theme.js`: light and dark theme
- `js/ui.js`, `js/main.js`: interface and main loop
- `js/update.js`: updates the installed app
- `sw.js`: offline support
