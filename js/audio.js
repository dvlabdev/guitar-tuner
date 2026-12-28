const FFT_SIZE = 4096;
const RESUME_TIMEOUT_MS = 1000;

/** Microfono: apre l'ingresso e restituisce gli ultimi campioni a richiesta. */
export class Microphone {
  #stream = null;
  #context = null;
  #analyser = null;
  #buffer = new Float32Array(FFT_SIZE);

  get sampleRate() {
    return this.#context.sampleRate;
  }

  async open(onLost) {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new DOMException('Microfono non disponibile', 'NotSupportedError');
    }
    // I filtri per la voce rovinano il suono della chitarra.
    this.#stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    try {
      this.#stream.getAudioTracks()[0].addEventListener('ended', onLost);
      this.#context = new AudioContext();
      this.#analyser = new AnalyserNode(this.#context, { fftSize: FFT_SIZE });
      this.#context.createMediaStreamSource(this.#stream).connect(this.#analyser);
      // Senza un tocco dell'utente il browser può lasciare l'audio sospeso, senza errori.
      await Promise.race([
        this.#context.resume(),
        new Promise((resolve) => setTimeout(resolve, RESUME_TIMEOUT_MS)),
      ]);
      if (this.#context.state !== 'running') {
        throw new DOMException('Audio sospeso dal browser', 'InvalidStateError');
      }
    } catch (error) {
      this.close();
      throw error;
    }
  }

  /** Da chiamare al tocco, se l'avvio automatico è ancora in attesa. */
  nudge() {
    this.#context?.resume();
  }

  read() {
    this.#analyser.getFloatTimeDomainData(this.#buffer);
    return this.#buffer;
  }

  close() {
    this.#stream?.getTracks().forEach((track) => track.stop());
    this.#context?.close();
    this.#stream = this.#context = this.#analyser = null;
  }
}
