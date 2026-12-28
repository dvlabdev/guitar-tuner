// Le armoniche servono: l'altoparlante di un telefono non riproduce la fondamentale
// delle corde gravi, ma l'orecchio la ricostruisce.
const HARMONICS = [0, 1, 0.7, 0.5, 0.35, 0.25, 0.18, 0.12, 0.08];
const VOLUME = 0.5;
const FADE_S = 0.04; // attacco e rilascio morbidi, senza schiocchi

/** Tono di riferimento continuo. */
export class Tone {
  #context = null;
  #oscillator = null;
  #gain = null;

  /** Suona la frequenza, o cambia nota se sta già suonando. */
  play(freq) {
    if (this.#oscillator) {
      this.#oscillator.frequency.setValueAtTime(freq, this.#context.currentTime);
      return;
    }
    const context = new AudioContext();
    const wave = context.createPeriodicWave(new Float32Array(HARMONICS.length), new Float32Array(HARMONICS));
    this.#context = context;
    this.#oscillator = new OscillatorNode(context, { frequency: freq, periodicWave: wave });
    this.#gain = new GainNode(context, { gain: 0 });
    this.#gain.gain.setTargetAtTime(VOLUME, context.currentTime, FADE_S);
    this.#oscillator.connect(this.#gain).connect(context.destination);
    this.#oscillator.start();
  }

  stop() {
    if (!this.#oscillator) return;
    const context = this.#context;
    this.#gain.gain.cancelScheduledValues(context.currentTime);
    this.#gain.gain.setTargetAtTime(0, context.currentTime, FADE_S);
    this.#oscillator.onended = () => context.close();
    this.#oscillator.stop(context.currentTime + FADE_S * 6);
    this.#context = this.#oscillator = this.#gain = null;
  }
}
