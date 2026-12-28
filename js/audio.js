const FFT_SIZE = 4096;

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
      await this.#context.resume();
    } catch (error) {
      this.close();
      throw error;
    }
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
