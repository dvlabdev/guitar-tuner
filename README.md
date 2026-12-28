# Accordatore per chitarra

Webapp installabile per accordare la chitarra in accordatura standard (E A D G B E).
L'audio viene analizzato sul dispositivo e non viene mai registrato né inviato.

**App:** https://dvlabdev.github.io/guitar-tuner/

Su Android: apri il link in Chrome, poi menu ⋮ → *Aggiungi a schermata Home*.

## Sviluppo

Serve solo Node, senza dipendenze da installare.

```
npm start   # http://localhost:8080
npm test
```

- `js/pitch.js`: rilevamento della frequenza (McLeod Pitch Method)
- `js/tuning.js`: note, corde, cents e stabilizzazione
- `js/audio.js`: microfono
- `js/ui.js`, `js/main.js`: interfaccia e ciclo principale
- `sw.js`: uso offline
