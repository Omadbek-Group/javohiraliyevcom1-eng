'use client';

import {useCallback, useEffect, useRef, useState} from 'react';
import {capturePcm, playServerSpeech, serverCaptureAvailable, transcribe} from './assistant-server-voice';

type RecognitionResult = {isFinal: boolean; 0: {transcript: string}};
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onstart: (() => void) | null;
  onaudiostart: (() => void) | null;
  onaudioend: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: {error: string}) => void) | null;
  onresult: ((event: {results: ArrayLike<RecognitionResult>}) => void) | null;
};

type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};

type RecognitionSession = {recognition: Recognition; timer?: number};
type SpeechSession = {utterance?: SpeechSynthesisUtterance; timer?: number; paused?: boolean};
type ServerCapture = {controller: AbortController; stop?: () => void};
type ServerPlayback = {controller: AbortController; audio?: HTMLAudioElement};

const uzbek = 'uz-UZ';
const microphoneErrors: Record<string, string> = {
  'not-allowed': 'Mikrofonga ruxsat berilmadi. Brauzer sozlamalaridan ruxsat bering.',
  'service-not-allowed': 'Bu brauzerda ovoz tanish xizmatiga ruxsat berilmagan.',
  'audio-capture': 'Mikrofon topilmadi yoki boshqa ilovada band.',
  'no-speech': 'Ovoz eshitilmadi. Qaytadan gapirib ko‘ring.',
  'language-not-supported': 'Ovoz tanish xizmati o‘zbek tilini qo‘llamaydi.',
  network: 'Ovoz tanish xizmatiga ulanib bo‘lmadi. Internetni tekshiring.',
};

function recognitionConstructor() {
  const browser = window as SpeechWindow;
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
}

function uzbekVoice() {
  const voices = window.speechSynthesis?.getVoices() ?? [];
  const supported = voices.filter(voice => /^uz(?:[-_]|$)/i.test(voice.lang));
  return supported.find(voice => voice.localService && /^uz[-_]uz$/i.test(voice.lang))
    ?? supported.find(voice => voice.localService) ?? supported[0];
}

// Short utterances avoid Chromium stalling on long speech synthesis requests.
function speechChunks(text: string, limit = 172) {
  const chunks: string[] = [];
  let rest = text.trim();
  while (rest.length > limit) {
    const head = rest.slice(0, limit + 1);
    const punctuation = Math.max(head.lastIndexOf('. '), head.lastIndexOf('? '), head.lastIndexOf('! '), head.lastIndexOf('\n'));
    const space = head.lastIndexOf(' ');
    const minimumSplit = Math.floor(limit / 3);
    const split = punctuation >= minimumSplit && punctuation < limit ? punctuation + 1 : space >= minimumSplit ? space : limit;
    chunks.push(rest.slice(0, split).trim());
    rest = rest.slice(split).trim();
  }
  if (rest) chunks.push(rest);
  return chunks;
}

function releaseRecognition(session: RecognitionSession, abort: boolean) {
  window.clearTimeout(session.timer);
  const recognition = session.recognition;
  recognition.onstart = null;
  recognition.onaudiostart = null;
  recognition.onaudioend = null;
  recognition.onend = null;
  recognition.onerror = null;
  recognition.onresult = null;
  if (abort) {
    try { recognition.abort(); } catch {}
  }
}

function releaseSpeech(session: SpeechSession, cancel: boolean) {
  window.clearTimeout(session.timer);
  const utterance = session.utterance;
  if (!utterance) return;
  utterance.onstart = null;
  utterance.onboundary = null;
  utterance.onend = null;
  utterance.onerror = null;
  if (cancel) {
    window.speechSynthesis.cancel();
    if (session.paused && window.speechSynthesis.paused) window.speechSynthesis.resume();
  }
}

export function useAssistantVoice({active, onTranscript, serverVoice}: {
  active: boolean;
  onTranscript: (text: string) => void;
  serverVoice?: {stt: boolean; tts: boolean};
}) {
  const serverStt = Boolean(serverVoice?.stt);
  const serverTts = Boolean(serverVoice?.tts);
  const recognitionSession = useRef<RecognitionSession | null>(null);
  const speechSession = useRef<SpeechSession | null>(null);
  const serverCapture = useRef<ServerCapture | null>(null);
  const serverPlayback = useRef<ServerPlayback | null>(null);
  const activeRef = useRef(active);
  const transcriptRef = useRef(onTranscript);
  const [listening, setListening] = useState(false);
  const [microphoneActive, setMicrophoneActive] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [paused, setPaused] = useState(false);
  const [amplitude, setAmplitude] = useState<number | null>(null);
  const [voiceEnabled, updateVoiceEnabled] = useState(false);
  const [wordBoundary, setWordBoundary] = useState(0);
  const [error, setError] = useState('');
  const [recognitionUnavailableReason, setRecognitionUnavailableReason] = useState('');
  const [speechUnavailableReason, setSpeechUnavailableReason] = useState('');
  const [capabilitiesChecked, setCapabilitiesChecked] = useState(false);
  const [canCapture, setCanCapture] = useState(false);

  useEffect(() => { transcriptRef.current = onTranscript; }, [onTranscript]);

  useEffect(() => {
    activeRef.current = active;
    if (!active) {
      setListening(false);
      setMicrophoneActive(false);
      setSpeaking(false);
      setPaused(false);
      setAmplitude(null);
      setError('');
      return;
    }

    setRecognitionUnavailableReason(!window.isSecureContext
      ? 'Mikrofon uchun HTTPS yoki localhost kerak.'
      : recognitionConstructor() ? '' : 'Bu brauzer ovoz tanishni qo‘llamaydi.');
    setCanCapture(serverCaptureAvailable());
    const refreshVoices = () => {
      const available = typeof SpeechSynthesisUtterance !== 'undefined' && Boolean(uzbekVoice());
      setSpeechUnavailableReason(available ? '' : 'Brauzerda o‘zbekcha ovoz mavjud emas.');
    };
    refreshVoices();
    setCapabilitiesChecked(true);
    window.speechSynthesis?.addEventListener('voiceschanged', refreshVoices);

    const release = () => {
      const recognition = recognitionSession.current;
      recognitionSession.current = null;
      if (recognition) releaseRecognition(recognition, true);
      const speech = speechSession.current;
      speechSession.current = null;
      if (speech) releaseSpeech(speech, true);
      serverCapture.current?.controller.abort();
      serverCapture.current = null;
      serverPlayback.current?.controller.abort();
      serverPlayback.current = null;
    };
    const visibilityChanged = () => {
      if (!document.hidden) return;
      release();
      setListening(false);
      setMicrophoneActive(false);
      setSpeaking(false);
      setPaused(false);
      setAmplitude(null);
    };
    document.addEventListener('visibilitychange', visibilityChanged);

    return () => {
      activeRef.current = false;
      window.speechSynthesis?.removeEventListener('voiceschanged', refreshVoices);
      document.removeEventListener('visibilitychange', visibilityChanged);
      release();
    };
  }, [active]);

  const finishRecognition = useCallback((session: RecognitionSession, abort: boolean, message = '') => {
    if (recognitionSession.current !== session) return;
    recognitionSession.current = null;
    releaseRecognition(session, abort);
    setListening(false);
    setMicrophoneActive(false);
    if (message) setError(message);
  }, []);

  const finishSpeech = useCallback((session: SpeechSession, cancel: boolean, message = '') => {
    if (speechSession.current !== session) return;
    speechSession.current = null;
    releaseSpeech(session, cancel);
    setSpeaking(false);
    setPaused(false);
    if (message) setError(message);
  }, []);

  const stopSpeaking = useCallback(() => {
    if (speechSession.current) finishSpeech(speechSession.current, true);
    if (serverPlayback.current) {
      serverPlayback.current.controller.abort();
      serverPlayback.current = null;
      setSpeaking(false);
      setPaused(false);
      setAmplitude(null);
    }
  }, [finishSpeech]);

  const pauseSpeaking = useCallback(() => {
    const remote = serverPlayback.current?.audio;
    if (remote) { remote.pause(); setPaused(true); return; }
    const session = speechSession.current;
    if (!session || session.paused) return;
    session.paused = true;
    window.clearTimeout(session.timer);
    window.speechSynthesis.pause();
    setPaused(true);
  }, []);

  const resumeSpeaking = useCallback(() => {
    const sessionRemote = serverPlayback.current;
    if (sessionRemote?.audio) {
      void sessionRemote.audio.play().then(() => {
        if (serverPlayback.current === sessionRemote) setPaused(false);
      }).catch(() => {
        if (serverPlayback.current !== sessionRemote) return;
        stopSpeaking();
        setError('Ovozni davom ettirib bo‘lmadi. Qayta eshiting.');
      });
      return;
    }
    const session = speechSession.current;
    if (!session?.paused) return;
    session.paused = false;
    session.timer = window.setTimeout(() => finishSpeech(session, true, 'Ovoz ijrosi to‘xtadi. Qayta eshitib ko‘ring.'), 40_000);
    window.speechSynthesis.resume();
    setPaused(false);
  }, [finishSpeech, stopSpeaking]);

  const cancelListening = useCallback(() => {
    if (serverCapture.current) {
      serverCapture.current.controller.abort();
      serverCapture.current = null;
    }
    if (recognitionSession.current) finishRecognition(recognitionSession.current, true);
    setListening(false);
    setMicrophoneActive(false);
  }, [finishRecognition]);

  const stopListening = useCallback(() => {
    const remote = serverCapture.current;
    if (remote) {
      if (remote.stop) {
        remote.stop();
        remote.stop = undefined;
        setMicrophoneActive(false);
      } else {
        remote.controller.abort();
        serverCapture.current = null;
        setListening(false);
        setMicrophoneActive(false);
      }
      return;
    }
    const session = recognitionSession.current;
    if (!session) return;
    window.clearTimeout(session.timer);
    session.timer = window.setTimeout(() => finishRecognition(session, true), 3000);
    setMicrophoneActive(false);
    try { session.recognition.stop(); }
    catch { finishRecognition(session, true); }
  }, [finishRecognition]);

  const startListening = useCallback(() => {
    if (!activeRef.current || document.hidden || recognitionSession.current || serverCapture.current) return;

    if (serverStt && canCapture) {
      const remote: ServerCapture = {controller: new AbortController()};
      serverCapture.current = remote;
      stopSpeaking();
      setError('');
      setListening(true);
      const {signal} = remote.controller;
      void capturePcm(signal, stop => {
        remote.stop = stop;
        setMicrophoneActive(true);
      }).then(async audio => {
        if (signal.aborted) return;
        remote.stop = undefined;
        setMicrophoneActive(false);
        const text = await transcribe(audio, signal);
        if (!signal.aborted && activeRef.current) transcriptRef.current(text);
      }).catch(error => {
        if (!signal.aborted) setError(error instanceof Error ? error.message : 'Ovoz tanilmadi.');
      }).finally(() => {
        if (serverCapture.current !== remote) return;
        serverCapture.current = null;
        setListening(false);
        setMicrophoneActive(false);
      });
      return;
    }

    const Constructor = recognitionConstructor();
    if (!window.isSecureContext || !Constructor) {
      setError(recognitionUnavailableReason || 'Mikrofonni ochib bo‘lmadi.');
      return;
    }

    stopSpeaking();
    setError('');
    let recognition: Recognition;
    try { recognition = new Constructor(); }
    catch { setError('Mikrofonni ochib bo‘lmadi.'); return; }
    recognition.lang = uzbek;
    recognition.continuous = false;
    recognition.interimResults = false;
    const session: RecognitionSession = {recognition};
    recognitionSession.current = session;
    setListening(true);

    recognition.onstart = () => {
      if (recognitionSession.current !== session) return;
      window.clearTimeout(session.timer);
      session.timer = window.setTimeout(stopListening, 30_000);
    };
    recognition.onaudiostart = () => {
      if (recognitionSession.current === session) setMicrophoneActive(true);
    };
    recognition.onaudioend = () => {
      if (recognitionSession.current === session) setMicrophoneActive(false);
    };
    recognition.onend = () => finishRecognition(session, false);
    recognition.onerror = event => finishRecognition(session, true,
      event.error === 'aborted' ? '' : microphoneErrors[event.error] ?? 'Ovoz tanilmadi. Qayta urinib ko‘ring.');
    recognition.onresult = event => {
      if (recognitionSession.current !== session || !activeRef.current) return;
      const transcript = Array.from(event.results)
        .filter(result => result.isFinal).map(result => result[0]?.transcript.trim() ?? '').join(' ').trim();
      if (!transcript) return;
      finishRecognition(session, true);
      transcriptRef.current(transcript);
    };
    session.timer = window.setTimeout(() => finishRecognition(session, true,
      'Mikrofon javob bermadi. Ruxsatni tekshirib, qayta urinib ko‘ring.'), 15_000);
    try { recognition.start(); }
    catch { finishRecognition(session, true, 'Mikrofonni ochib bo‘lmadi.'); }
  }, [canCapture, finishRecognition, recognitionUnavailableReason, serverStt, stopListening, stopSpeaking]);

  const speak = useCallback((text: string) => {
    if (!activeRef.current || document.hidden || !text.trim()) return;
    const selectedVoice = uzbekVoice();
    if (!selectedVoice || typeof SpeechSynthesisUtterance === 'undefined') {
      if (serverTts) {
        cancelListening();
        stopSpeaking();
        setError('');
        const remote: ServerPlayback = {controller: new AbortController()};
        serverPlayback.current = remote;
        const {signal} = remote.controller;
        void playServerSpeech(speechChunks(text, 2400), signal, audio => {
          if (serverPlayback.current !== remote) return;
          remote.audio = audio ?? undefined;
          setSpeaking(Boolean(audio));
          setPaused(false);
        }, level => {
          if (serverPlayback.current === remote) setAmplitude(level);
        }).catch(error => {
          if (!signal.aborted) setError(error instanceof Error ? error.message : 'Ovozli javob olinmadi.');
        }).finally(() => {
          if (serverPlayback.current !== remote) return;
          serverPlayback.current = null;
          setSpeaking(false);
          setPaused(false);
          setAmplitude(null);
        });
        return;
      }
      setError('Brauzerda o‘zbekcha ovoz mavjud emas. Matnni chatda o‘qishingiz mumkin.');
      return;
    }
    const voice: SpeechSynthesisVoice = selectedVoice;
    cancelListening();
    stopSpeaking();
    setError('');
    const chunks = speechChunks(text);
    const session: SpeechSession = {};
    speechSession.current = session;
    setSpeaking(true);

    function playNext(index: number) {
      if (speechSession.current !== session) return;
      releaseSpeech(session, false);
      if (index === chunks.length) {
        finishSpeech(session, false);
        return;
      }
      const utterance = new SpeechSynthesisUtterance(chunks[index]);
      utterance.voice = voice;
      utterance.lang = voice.lang.replace('_', '-');
      session.utterance = utterance;
      utterance.onstart = () => {
        if (speechSession.current !== session || session.paused) return;
        setWordBoundary(value => value + 1);
        window.clearTimeout(session.timer);
        session.timer = window.setTimeout(() => finishSpeech(session, true, 'Ovoz ijrosi to‘xtadi. Qayta eshitib ko‘ring.'), 40_000);
      };
      utterance.onboundary = () => {
        if (speechSession.current === session && !session.paused) setWordBoundary(value => value + 1);
      };
      utterance.onend = () => playNext(index + 1);
      utterance.onerror = event => finishSpeech(session, true, event.error === 'canceled' || event.error === 'interrupted'
        ? '' : 'Ovozni ijro etib bo‘lmadi. Javobdagi ijro tugmasini bosing.');
      session.timer = window.setTimeout(() => finishSpeech(session, true, 'Ovoz ijrosi boshlanmadi. Javobdagi ijro tugmasini bosing.'), 7000);
      try { window.speechSynthesis.speak(utterance); }
      catch { finishSpeech(session, true, 'Ovozni ijro etib bo‘lmadi.'); }
    }
    playNext(0);
  }, [cancelListening, finishSpeech, serverTts, stopSpeaking]);

  const setVoiceEnabled = useCallback((enabled: boolean) => {
    updateVoiceEnabled(enabled);
    if (!enabled) stopSpeaking();
  }, [stopSpeaking]);

  return {
    recognitionAvailable: capabilitiesChecked && (!recognitionUnavailableReason || (serverStt && canCapture)),
    speechAvailable: capabilitiesChecked && (!speechUnavailableReason || serverTts),
    recognitionUnavailableReason: serverStt && canCapture ? '' : recognitionUnavailableReason,
    speechUnavailableReason: serverTts ? '' : speechUnavailableReason,
    listening, microphoneActive, speaking, paused, amplitude, wordBoundary, voiceEnabled,
    setVoiceEnabled, error, clearError: () => setError(''),
    startListening, stopListening, cancelListening, speak, pauseSpeaking, resumeSpeaking, stopSpeaking,
  };
}
