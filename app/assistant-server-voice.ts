'use client';

const captureSeconds = 15;
const replyTimeout = 23_000;

export function serverCaptureAvailable() {
  return window.isSecureContext && Boolean(navigator.mediaDevices?.getUserMedia)
    && typeof AudioContext !== 'undefined' && 'audioWorklet' in AudioContext.prototype;
}

function wav(samples: Float32Array, length: number, sampleRate: number) {
  if (length < sampleRate / 8) throw new Error('Ovoz yozilmadi. Qayta gapirib ko‘ring.');
  const ratio = sampleRate / 16000;
  const pcmLength = Math.floor(length / ratio);
  const bytes = new ArrayBuffer(44 + pcmLength * 2);
  const view = new DataView(bytes);
  const tag = (offset: number, value: string) => {
    for (let index = 0; index < value.length; index++) view.setUint8(offset + index, value.charCodeAt(index));
  };
  tag(0, 'RIFF');
  view.setUint32(4, bytes.byteLength - 8, true);
  tag(8, 'WAVE');
  tag(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 16000, true);
  view.setUint32(28, 32000, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  tag(36, 'data');
  view.setUint32(40, pcmLength * 2, true);
  for (let index = 0; index < pcmLength; index++) {
    const start = Math.floor(index * ratio);
    const end = Math.max(start + 1, Math.floor((index + 1) * ratio));
    let sum = 0;
    for (let position = start; position < end; position++) sum += samples[position];
    const value = Math.max(-1, Math.min(1, sum / (end - start)));
    view.setInt16(44 + index * 2, value < 0 ? value * 32768 : value * 32767, true);
  }
  return new Blob([bytes], {type: 'audio/wav'});
}

export function capturePcm(signal: AbortSignal, onReady: (stop: () => void) => void) {
  return new Promise<Blob>((resolve, reject) => {
    let stream: MediaStream | undefined;
    let context: AudioContext | undefined;
    let source: MediaStreamAudioSourceNode | undefined;
    let processor: AudioWorkletNode | undefined;
    let deadline: number | undefined;
    let done = false;

    function release() {
      if (done) return false;
      done = true;
      window.clearTimeout(deadline);
      signal.removeEventListener('abort', abort);
      stream?.getTracks().forEach(track => track.stop());
      try { source?.disconnect(); processor?.disconnect(); processor?.port.close(); } catch {}
      void context?.close().catch(() => {});
      return true;
    }

    function abort() { if (release()) reject(signal.reason); }
    if (signal.aborted) { abort(); return; }
    signal.addEventListener('abort', abort, {once: true});
    deadline = window.setTimeout(() => {
      if (release()) reject(new Error('Mikrofon javob bermadi. Ruxsatni tekshiring.'));
    }, 15_000);

    void (async () => {
      try {
        context = new AudioContext();
        // Request resume during the original microphone click when possible.
        const resume = context.resume();
        void resume.catch(() => {});
        const permitted = await navigator.mediaDevices.getUserMedia({audio: {channelCount: 1}, video: false});
        if (done) { permitted.getTracks().forEach(track => track.stop()); return; }
        stream = permitted;
        await context.audioWorklet.addModule('/assistant-pcm-worklet.js');
        await resume;
        if (done) return;

        const sampleRate = context.sampleRate;
        const buffer = new Float32Array(sampleRate * captureSeconds);
        let used = 0;
        let stopping = false;
        source = context.createMediaStreamSource(stream);
        processor = new AudioWorkletNode(context, 'usta-assistant-pcm');

        function complete() {
          if (!release()) return;
          try { resolve(wav(buffer, used, sampleRate)); }
          catch (error) { reject(error); }
        }

        function stop() {
          if (done || stopping) return;
          stopping = true;
          window.clearTimeout(deadline);
          deadline = window.setTimeout(complete, 200);
          processor?.port.postMessage('flush');
          stream?.getTracks().forEach(track => track.stop());
        }

        processor.port.onmessage = ({data}) => {
          if (data === 'done') { complete(); return; }
          if (!(data instanceof Float32Array)) return;
          const portion = data.subarray(0, buffer.length - used);
          buffer.set(portion, used);
          used += portion.length;
          if (used >= buffer.length) stop();
        };
        source.connect(processor);
        // The processor writes no output samples, keeping the microphone silent locally.
        processor.connect(context.destination);
        window.clearTimeout(deadline);
        deadline = window.setTimeout(stop, captureSeconds * 1000);
        onReady(stop);
      } catch (error) {
        if (!release()) return;
        const reason = error instanceof Error ? error.name : '';
        reject(new Error(reason === 'NotAllowedError' ? 'Mikrofonga ruxsat berilmadi. Brauzer sozlamalarini tekshiring.'
          : reason === 'NotFoundError' ? 'Mikrofon topilmadi.' : 'Mikrofonni ishga tushirib bo‘lmadi.'));
      }
    })();
  });
}

async function voiceRequest(path: string, init: RequestInit, signal: AbortSignal) {
  const controller = new AbortController();
  const stop = () => controller.abort(signal.reason);
  signal.addEventListener('abort', stop, {once: true});
  if (signal.aborted) stop();
  const timeout = window.setTimeout(() => controller.abort(new Error('Ovoz xizmati javob bermadi. Qayta urinib ko‘ring.')), replyTimeout);
  try {
    const response = await fetch('/api/assistant/' + path, {...init, signal: controller.signal});
    if (!response.ok) {
      const result = await response.json().catch(() => null);
      throw new Error(typeof result?.detail === 'string' ? result.detail : 'Ovoz xizmatida xatolik yuz berdi.');
    }
    if (path === 'speak') {
      if (!response.headers.get('content-type')?.startsWith('audio/')) throw new Error('Ovozli javob olinmadi.');
      return await response.blob();
    }
    const result = await response.json();
    if (typeof result?.text !== 'string' || !result.text.trim()) throw new Error('Ovoz tanilmadi. Qayta gapirib ko‘ring.');
    return result.text.trim() as string;
  } catch (error) {
    if (controller.signal.aborted) throw controller.signal.reason;
    if (error instanceof TypeError) throw new Error('Ovoz xizmatiga ulanib bo‘lmadi.');
    throw error;
  } finally {
    window.clearTimeout(timeout);
    signal.removeEventListener('abort', stop);
  }
}

export async function transcribe(wavAudio: Blob, signal: AbortSignal) {
  return await voiceRequest('transcribe', {method: 'POST', body: wavAudio, headers: {'Content-Type': 'audio/wav'}}, signal) as string;
}

export async function serverAudio(text: string, signal: AbortSignal) {
  return await voiceRequest('speak', {method: 'POST', body: JSON.stringify({text}), headers: {'Content-Type': 'application/json'}}, signal) as Blob;
}

export async function playServerSpeech(
  chunks: string[],
  signal: AbortSignal,
  onPlayback: (audio: HTMLAudioElement | null) => void,
  onAmplitude: (level: number | null) => void,
) {
  if (signal.aborted) throw signal.reason;
  const audio = new Audio();
  let context: AudioContext | undefined;
  let analyser: AnalyserNode | undefined;
  let source: MediaElementAudioSourceNode | undefined;
  let frame: number | undefined;
  let url: string | undefined;

  // A direct replay click can unlock Web Audio before the server request.
  if (typeof AudioContext !== 'undefined') {
    try { context = new AudioContext(); void context.resume().catch(() => {}); } catch {}
  }

  function clearClip() {
    if (frame !== undefined) cancelAnimationFrame(frame);
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    if (url) URL.revokeObjectURL(url);
    url = undefined;
    onAmplitude(null);
    onPlayback(null);
  }

  function measure() {
    const meter = analyser;
    if (!meter) return;
    const samples = new Uint8Array(meter.fftSize);
    let previousUpdate = 0;
    let level = 0;
    const tick = (now: number) => {
      if (signal.aborted) return;
      if (now - previousUpdate >= 42) {
        meter.getByteTimeDomainData(samples);
        let sum = 0;
        for (const sample of samples) sum += ((sample - 128) / 128) ** 2;
        const rms = audio.paused ? 0 : Math.sqrt(sum / samples.length);
        level = level * .35 + Math.min(1, rms * 2.8) * .65;
        onAmplitude(Math.round(level * 100) / 100);
        previousUpdate = now;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }

  function playClip(): Promise<void> {
    return new Promise((resolve, reject) => {
      function finish(error?: unknown) {
        window.clearTimeout(deadline);
        signal.removeEventListener('abort', abort);
        audio.onended = null;
        audio.onerror = null;
        audio.onplaying = null;
        if (error) reject(error);
        else resolve();
      }
      const abort = () => finish(signal.reason);
      const playbackError = () => finish(new Error('Ovozni ijro etib bo‘lmadi. Javobdagi ijro tugmasini bosing.'));
      const deadline = window.setTimeout(playbackError, 6 * 60_000);
      if (signal.aborted) { abort(); return; }
      signal.addEventListener('abort', abort, {once: true});
      audio.onended = () => finish();
      audio.onerror = playbackError;
      audio.onplaying = () => { if (frame === undefined) measure(); };
      onPlayback(audio);
      void audio.play().catch(playbackError);
    });
  }

  try {
    for (const content of chunks) {
      const clip = await serverAudio(content, signal);
      if (signal.aborted) throw signal.reason;
      if (!source && context?.state === 'running') {
        try {
          analyser = context.createAnalyser();
          analyser.fftSize = 256;
          source = context.createMediaElementSource(audio);
          source.connect(analyser);
          analyser.connect(context.destination);
        } catch { analyser = undefined; }
      }
      url = URL.createObjectURL(clip);
      audio.src = url;
      await playClip();
      clearClip();
      frame = undefined;
    }
  } finally {
    clearClip();
    source?.disconnect();
    analyser?.disconnect();
    void context?.close().catch(() => {});
  }
}
