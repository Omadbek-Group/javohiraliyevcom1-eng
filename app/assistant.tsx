'use client';

import {useEffect, useId, useRef, useState, type CSSProperties, type FormEvent} from 'react';
import {
  Bot, History, LoaderCircle, Mic, MicOff, Minus, Pause, Play, Plus, RotateCcw,
  Send, Square, Trash2, Volume2, VolumeX, X,
} from 'lucide-react';
import {api, json} from './shared';
import {useAssistantVoice} from './assistant-voice';
import styles from './assistant.module.css';

type Message = {role: 'user' | 'assistant'; content: string; created: string};
type Summary = {id: string; title: string; updated: string};
type Conversation = Summary & {messages: Message[]};
type Config = {configured: boolean; guest_allowed: boolean; speech_stt?: boolean; speech_tts?: boolean};
type Reply = {content: string; conversation_id: string | null; created: string};
type Turn = {question: string; messages: Message[]; conversationId: string | null; requestId?: string};

export type CommandResult = null | {
  message: string;
  confirm?: () => string | Promise<string>;
};

type Props = {
  mode?: 'dock' | 'page';
  open?: boolean;
  accountId?: string;
  onClose?: () => void;
  onMinimize?: () => void;
  onCommand?: (text: string) => CommandResult | Promise<CommandResult>;
};

const narrowScreen = '(max-width: 800px)';
const timeFormat = new Intl.DateTimeFormat('uz-UZ', {hour: '2-digit', minute: '2-digit'});

function createMessage(role: Message['role'], content: string): Message {
  return {role, content, created: new Date().toISOString()};
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'So‘rov bajarilmadi.';
}

function savedThreadKey(owner: string) {
  return 'usta-assistant-thread:' + owner;
}

function rememberThread(owner: string | undefined, id: string | null) {
  if (!owner) return;
  try {
    if (id) localStorage.setItem(savedThreadKey(owner), id);
    else localStorage.removeItem(savedThreadKey(owner));
  } catch {}
}

function previousThread(owner: string) {
  try { return localStorage.getItem(savedThreadKey(owner)); }
  catch { return null; }
}

function useChatViewport(active: boolean) {
  const [viewport, setViewport] = useState<CSSProperties>();
  useEffect(() => {
    if (!active) return;
    const visual = window.visualViewport;
    const mobile = matchMedia(narrowScreen);
    const nav = document.querySelector('.bottom-nav');
    let frame = 0;
    let measured = '';
    const formerOverflow = document.body.style.overflow;

    function measure() {
      const height = visual?.height ?? window.innerHeight;
      const offset = Math.max(0, visual?.offsetTop ?? 0);
      const cutoff = Math.max(0, window.innerHeight - height - offset);
      const visibleNav = mobile.matches && cutoff <= 1 && nav?.getBoundingClientRect().height;
      const navHeight = Math.ceil(visibleNav || 0);
      const signature = [Math.floor(height), Math.ceil(offset), Math.ceil(cutoff), navHeight, mobile.matches].join(':');
      if (signature === measured) return;
      measured = signature;
      document.body.style.overflow = mobile.matches ? 'hidden' : formerOverflow;
      setViewport({
        '--chat-height': Math.floor(height) + 'px',
        '--chat-top': Math.ceil(offset) + 'px',
        '--chat-cutoff': Math.ceil(cutoff) + 'px',
        '--chat-nav': navHeight + 'px',
      } as CSSProperties);
    }

    function schedule() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    }

    measure();
    const observer = nav && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
    if (nav) observer?.observe(nav);
    window.addEventListener('resize', schedule);
    visual?.addEventListener('resize', schedule);
    visual?.addEventListener('scroll', schedule);
    mobile.addEventListener('change', schedule);
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      document.body.style.overflow = formerOverflow;
      window.removeEventListener('resize', schedule);
      visual?.removeEventListener('resize', schedule);
      visual?.removeEventListener('scroll', schedule);
      mobile.removeEventListener('change', schedule);
    };
  }, [active]);
  return viewport;
}

function AssistantRobot({state, wordBoundary, amplitude}: {state: string; wordBoundary: number; amplitude: number | null}) {
  const [imageFailed, setImageFailed] = useState(false);
  return <div className={styles.robot} data-state={state} aria-hidden="true">
    <div className={styles.robotHalo}/>
    {imageFailed ? <Bot size={27}/> : <div className={styles.robotArt}>
      <img src="/homepage/robot.webp" alt="" width={549} height={1000} draggable={false} onError={() => setImageFailed(true)}/>
      <span className={styles.robotBlink}/>
      {state === 'speaking' && <span key={wordBoundary} className={styles.robotMouth}
        data-measured={amplitude !== null} style={amplitude === null ? undefined : {
          '--voice-mouth': .32 + amplitude * 2,
          '--voice-opacity': Math.min(.9, amplitude * 3),
        } as CSSProperties}/>}
    </div>}
  </div>;
}

function AudioWaveform({amplitude}: {amplitude: number}) {
  const bars = useRef<HTMLDivElement>(null);
  const samples = useRef<number[]>(Array(14).fill(0));
  useEffect(() => {
    const wave = samples.current;
    wave.push(amplitude);
    wave.shift();
    Array.from(bars.current?.children ?? []).forEach((bar, index) => {
      (bar as HTMLElement).style.transform = 'scaleY(' + (0.14 + .86 * wave[index]) + ')';
    });
  }, [amplitude]);
  return <div ref={bars} className={styles.waveform} aria-hidden="true">
    {samples.current.map((_, index) => <i key={index}/>)}
  </div>;
}

function AssistantSession({
  mode = 'page', open = true, accountId, onClose, onMinimize, onCommand,
}: Props) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [config, setConfig] = useState<Config>();
  const [connected, setConnected] = useState(false);
  const [configProblem, setConfigProblem] = useState(false);
  const [history, setHistory] = useState<Summary[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyBusy, setHistoryBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Summary | null>(null);
  const [confirmation, setConfirmation] = useState<NonNullable<CommandResult> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [retryTurn, setRetryTurn] = useState<Turn | null>(null);
  const [playingMessage, setPlayingMessage] = useState<number | null>(null);
  const [reconnect, setReconnect] = useState(0);
  const [leaving, setLeaving] = useState(false);

  const pending = useRef<AbortController | null>(null);
  const historyRequest = useRef<AbortController | null>(null);
  const historyVersion = useRef(0);
  const exitTimer = useRef(0);
  const restored = useRef(false);
  const dialog = useRef<HTMLElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const active = useRef(open);
  active.current = open && !leaving;
  const mounted = useRef(true);
  const labelId = useId();
  const inputId = useId();
  const viewport = useChatViewport(mode === 'dock' && open);

  const voice = useAssistantVoice({
    active: open && !leaving,
    serverVoice: {
      stt: Boolean(config?.speech_stt && (accountId || config.guest_allowed)),
      tts: Boolean(config?.speech_tts && (accountId || config.guest_allowed)),
    },
    onTranscript(question) {
      if (text.trim() || pending.current || historyRequest.current || confirmation || historyOpen) {
        setText(previous => [previous.trim(), question].filter(Boolean).join(' ').slice(0, 3000));
      } else {
        void ask(question);
      }
    },
  });
  const voiceEnabled = useRef(voice.voiceEnabled);
  voiceEnabled.current = voice.voiceEnabled;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      window.clearTimeout(exitTimer.current);
      pending.current?.abort();
      historyRequest.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 8000);
    let disposed = false;
    const version = historyVersion.current;
    setConfigProblem(false);

    const configuration = api<Config>('assistant/config', {signal: controller.signal})
      .then(value => {if (!disposed) setConfig(value);})
      .catch(() => {if (!disposed) setConfigProblem(true);});
    const conversations = accountId ?
      api<Summary[]>('assistant/conversations', {signal: controller.signal, cache: 'no-store'}).then(async rows => {
        if (controller.signal.aborted) return;
        if (historyVersion.current === version) setHistory(rows);
        const id = previousThread(accountId);
        if (restored.current || !id || !rows.some(row => row.id === id)) return;
        restored.current = true;
        if (pending.current || historyRequest.current) return;
        setHistoryBusy(true);
        try {
          const thread = await api<Conversation>('assistant/conversations/' + id, {signal: controller.signal, cache: 'no-store'});
          if (!controller.signal.aborted) {
            setMessages(thread.messages);
            setConversationId(thread.id);
          } else {
            restored.current = false;
          }
        } catch {
          restored.current = false;
          if (!disposed) setError('Oxirgi suhbatni ochib bo‘lmadi.');
        } finally {
          if (!disposed) setHistoryBusy(false);
        }
      }).catch(() => {if (!disposed) setError('Suhbatlarni yuklab bo‘lmadi.');}) : null;

    void Promise.allSettled([configuration, conversations]).then(() => window.clearTimeout(timeout));
    return () => {
      disposed = true;
      controller.abort();
      window.clearTimeout(timeout);
      setHistoryBusy(false);
    };
  }, [accountId, open, reconnect]);

  useEffect(() => {
    if (open && mode === 'dock') dialog.current?.focus({preventScroll: true});
  }, [mode, open]);

  useEffect(() => {
    if (open && !historyOpen) log.current?.scrollTo({top: log.current.scrollHeight});
  }, [messages, busy, open, historyOpen]);

  function clearThread() {
    restored.current = true;
    setMessages([]);
    setConversationId(null);
    setText('');
    setConfirmation(null);
    setError('');
    setRetryTurn(null);
    setHistoryOpen(false);
    voice.cancelListening();
    voice.stopSpeaking();
    rememberThread(accountId, null);
  }

  function dismiss(close?: () => void) {
    if (!close || leaving) return;
    active.current = false;
    voice.cancelListening();
    voice.stopSpeaking();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      close();
      return;
    }
    setLeaving(true);
    exitTimer.current = window.setTimeout(() => {
      setLeaving(false);
      close();
    }, 135);
  }

  function receive(content: string, created: string, count: number) {
    setMessages(previous => [...previous, {role: 'assistant', content, created}]);
    if (active.current && voiceEnabled.current) {
      setPlayingMessage(count);
      voice.speak(content);
    }
  }

  async function run(turn: Turn) {
    if (pending.current || historyRequest.current || confirmation) return;
    const controller = new AbortController();
    pending.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), 65_000);
    setBusy(true);
    setError('');
    setRetryTurn(null);
    setMessages(turn.messages);
    voice.stopSpeaking();
    voice.clearError();

    try {
      const command = await onCommand?.(turn.question);
      if (controller.signal.aborted) throw new Error('So‘rov bekor qilindi.');
      if (command) {
        if (command.confirm) {
          setConfirmation(command);
        } else {
          receive(command.message, new Date().toISOString(), turn.messages.length);
        }
        return;
      }

      const result = await api<Reply>('assistant', {
        ...json('POST', {
          messages: turn.messages.slice(-19).map(({role, content}) => ({role, content})),
          conversation_id: turn.conversationId,
          request_id: turn.requestId,
        }),
        signal: controller.signal,
      });
      if (controller.signal.aborted) throw new Error('So‘rov bekor qilindi.');
      if (!result.content?.trim()) throw new Error('AI yordamchidan bo‘sh javob keldi.');
      setConnected(true);
      setConfigProblem(false);
      setConversationId(result.conversation_id);
      rememberThread(accountId, result.conversation_id);
      receive(result.content, result.created, turn.messages.length);

      if (accountId && result.conversation_id) {
        historyVersion.current++;
        const summary = {id: result.conversation_id, title: turn.messages[0].content.slice(0, 80), updated: result.created};
        setHistory(previous => {
          const existing = previous.find(thread => thread.id === summary.id);
          return [{...summary, title: existing?.title ?? summary.title}, ...previous.filter(thread => thread.id !== summary.id)];
        });
      }
    } catch (cause) {
      if (!mounted.current) return;
      setConnected(false);
      setError(controller.signal.aborted ? 'Javob olish vaqti tugadi. Qayta urinib ko‘ring.' : errorMessage(cause));
      setRetryTurn(turn);
    } finally {
      window.clearTimeout(timeout);
      if (pending.current === controller) pending.current = null;
      if (mounted.current) setBusy(false);
    }
  }

  async function ask(question: string) {
    const content = question.trim().slice(0, 3000);
    if (!content || pending.current || historyRequest.current || historyBusy || confirmation) return;
    restored.current = true;
    setText('');
    await run({
      question: content,
      messages: [...messages, createMessage('user', content)],
      conversationId,
      requestId: crypto.randomUUID?.(),
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void ask(text);
  }

  async function confirmCommand() {
    if (!confirmation?.confirm || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setError('');
    setConfirmation(null);
    try {
      const detail = await confirmation.confirm();
      if (mounted.current && !controller.signal.aborted) {
        receive(detail, new Date().toISOString(), messages.length);
      }
    } catch (cause) {
      if (mounted.current) setError(errorMessage(cause));
    } finally {
      if (pending.current === controller) pending.current = null;
      if (mounted.current) setBusy(false);
    }
  }

  async function manageHistory(action: 'open' | 'delete', id: string) {
    if (pending.current || historyRequest.current) return;
    restored.current = true;
    setHistoryBusy(true);
    setError('');
    const controller = new AbortController();
    historyRequest.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), 8000);
    try {
      if (action === 'open') {
        const thread = await api<Conversation>('assistant/conversations/' + id, {signal: controller.signal, cache: 'no-store'});
        if (controller.signal.aborted) return;
        setConversationId(thread.id);
        setMessages(thread.messages);
        setText('');
        setConfirmation(null);
        setRetryTurn(null);
        setHistoryOpen(false);
        voice.stopSpeaking();
        rememberThread(accountId, thread.id);
      } else {
        await api('assistant/conversations/' + id, {method: 'DELETE', signal: controller.signal});
        if (controller.signal.aborted) return;
        historyVersion.current++;
        setHistory(previous => previous.filter(thread => thread.id !== id));
        if (conversationId === id) clearThread();
      }
    } catch (cause) {
      if (mounted.current) setError(controller.signal.aborted ? 'So‘rov vaqti tugadi.' : errorMessage(cause));
    } finally {
      window.clearTimeout(timeout);
      if (historyRequest.current === controller) historyRequest.current = null;
      if (mounted.current) {
        setDeleteTarget(null);
        setHistoryBusy(false);
      }
    }
  }

  function toggleHistory() {
    voice.cancelListening();
    setHistoryOpen(previous => !previous);
    setDeleteTarget(null);
  }

  function play(message: Message, index: number) {
    setPlayingMessage(index);
    voice.speak(message.content);
  }

  if (!open) return null;
  const robotState = voice.microphoneActive ? 'listening' : voice.speaking && !voice.paused ? 'speaking' : busy ? 'thinking'
    : error || voice.error ? 'error' : messages.at(-1)?.role === 'assistant' ? 'success' : 'idle';
  const connection = configProblem ? 'Ulanish yo‘q' : connected ? 'Ulangan' : !config ? 'Tekshirilmoqda…'
    : !config.configured ? 'AI modeli sozlanmagan' : !accountId && !config.guest_allowed ? 'AI suhbat uchun hisobga kiring' : 'Model sozlangan';
  const blockSend = busy || historyBusy || Boolean(confirmation);
  const feedback = error || voice.error;

  return (
    <section
      className={'ai-usta-chat ' + styles.chat + ' ' + (mode === 'dock' ? styles.dock : styles.page)}
      role={mode === 'dock' ? 'dialog' : undefined}
      aria-labelledby={labelId}
      data-leaving={leaving}
      style={viewport}
      tabIndex={mode === 'dock' ? -1 : undefined}
      ref={dialog}
      onKeyDown={event => {
        if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
          if (historyOpen) setHistoryOpen(false);
          else dismiss(onMinimize ?? onClose);
        }
      }}
    >
      <header className={styles.header}>
        <div className={styles.logo} aria-hidden="true"><AssistantRobot state={robotState} wordBoundary={voice.wordBoundary} amplitude={voice.amplitude}/></div>
        <div className={styles.heading}>
          <h2 id={labelId}>AI Usta</h2>
          <p data-connected={connected}><span aria-hidden="true"/>{connection}</p>
        </div>
        <div className={styles.headerButtons}>
          <button type="button" aria-label="Suhbatlar" title="Suhbatlar" aria-expanded={historyOpen} onClick={toggleHistory}><History size={18}/></button>
          {mode === 'dock' && onMinimize && <button type="button" aria-label="AI Ustani kichraytirish" title="Kichraytirish" onClick={() => dismiss(onMinimize)}><Minus size={19}/></button>}
          {mode === 'dock' && onClose && <button type="button" aria-label="AI Ustani yopish" title="Yopish" onClick={() => dismiss(onClose)}><X size={20}/></button>}
        </div>
      </header>

      {historyOpen ? (
        <section className={styles.history} aria-label="Saqlangan suhbatlar">
          <div className={styles.historyHeading}>
            <h3>Suhbatlar</h3>
            <button type="button" onClick={clearThread} disabled={busy || historyBusy}><Plus size={17}/> Yangi suhbat</button>
          </div>
          {!accountId ? <p>Suhbat tarixini saqlash uchun hisobga kiring.</p> : history.length === 0 && <p>Saqlangan suhbatlar yo‘q.</p>}
          {history.map(thread => (
            <div className={styles.thread} key={thread.id}>
              <button type="button" aria-current={thread.id === conversationId ? 'true' : undefined} disabled={busy || historyBusy}
                onClick={() => void manageHistory('open', thread.id)}>
                <span>{thread.title}</span>
                <time dateTime={thread.updated}>{new Date(thread.updated).toLocaleDateString('uz-UZ')}</time>
              </button>
              <button type="button" aria-label={thread.title + ' suhbatini o‘chirish'} disabled={busy || historyBusy}
                onClick={() => setDeleteTarget(thread)}><Trash2 size={16}/></button>
            </div>
          ))}
          {deleteTarget && <div className={styles.decision}>
            <p>«{deleteTarget.title}» suhbatini o‘chirasizmi?</p>
            <button type="button" disabled={historyBusy} onClick={() => setDeleteTarget(null)}>Bekor qilish</button>
            <button type="button" className={styles.danger} disabled={historyBusy}
              onClick={() => void manageHistory('delete', deleteTarget.id)}>O‘chirish</button>
          </div>}
        </section>
      ) : (
        <div className={'ai-chat-messages ' + styles.messages} role="log" aria-label="Chat xabarlari" ref={log} tabIndex={0}>
          {messages.length === 0 && <div className={styles.empty}>
            <AssistantRobot state={robotState} wordBoundary={voice.wordBoundary} amplitude={voice.amplitude}/>
            <p>Qurilish yoki loyihangiz haqida savol bering.</p>
          </div>}
          {messages.map((message, index) => {
            const time = new Date(message.created);
            const playing = voice.speaking && playingMessage === index;
            const paused = voice.paused && playingMessage === index;
            return <article className={styles.message} data-role={message.role} key={index + '-' + message.created}>
              {message.role === 'assistant' && <span className={styles.avatar} aria-hidden="true"><Bot size={15}/></span>}
              <div className={styles.bubble}>
                <div className={styles.messageMeta}>
                  <strong>{message.role === 'user' ? 'Siz' : 'AI Usta'}</strong>
                  {!Number.isNaN(time.getTime()) && <time dateTime={message.created}>{timeFormat.format(time)}</time>}
                </div>
                <p>{message.content}</p>
                {message.role === 'assistant' && voice.speechAvailable && (
                  <div className={styles.audioActions}>
                    <button type="button" className={styles.play}
                      aria-label={paused ? 'Audio ijrosini davom ettirish' : playing ? 'Audio ijrosini vaqtincha to‘xtatish' : 'Javobni qayta eshitish'}
                      onClick={() => paused ? voice.resumeSpeaking() : playing ? voice.pauseSpeaking() : play(message, index)}>
                      {paused ? <Play size={16}/> : playing ? <Pause size={16}/> : <Volume2 size={16}/>}
                      {paused ? 'Davom ettirish' : playing ? 'Pauza' : 'Eshitish'}
                    </button>
                    {(playing || paused) && <button type="button" className={styles.play} aria-label="Audio ijrosini to‘xtatish"
                      onClick={voice.stopSpeaking}><Square size={16}/></button>}
                    {playing && !paused && voice.amplitude !== null && <AudioWaveform amplitude={voice.amplitude}/>}
                  </div>
                )}
              </div>
            </article>;
          })}
          {busy && <p className={styles.thinking} data-thinking="true" role="status"><LoaderCircle size={17}/> AI javob tayyorlamoqda…</p>}
          {voice.microphoneActive && <p className={styles.thinking} role="status"><Mic size={17}/> Tinglanyapti…</p>}
        </div>
      )}

      {confirmation && <div className={styles.decision}>
        <p>{confirmation.message}</p>
        <button type="button" onClick={() => setConfirmation(null)}>Bekor qilish</button>
        <button type="button" className={styles.send} onClick={() => void confirmCommand()}>Tasdiqlash</button>
      </div>}

      {feedback && <div className={styles.feedback} role="alert">
        <p>{feedback}</p>
        {retryTurn && !busy ? <button type="button" onClick={() => void run(retryTurn)}><RotateCcw size={16}/> Qayta urinish</button> :
          <button type="button" aria-label="Xabarni yopish" onClick={() => {setError('');voice.clearError();}}><X size={17}/></button>}
      </div>}
      {configProblem && !feedback && <div className={styles.feedback}>
        <p>AI xizmati holatini tekshirib bo‘lmadi.</p>
        <button type="button" onClick={() => setReconnect(value => value + 1)}><RotateCcw size={16}/> Qayta ulanish</button>
      </div>}

      {!historyOpen && <form className={'ai-chat-composer ' + styles.composer} onSubmit={submit}>
        <label className="sr-only" htmlFor={inputId}>Savolingiz</label>
        <div className={styles.inputRow}>
          <textarea id={inputId} value={text} onChange={event => setText(event.target.value)}
            placeholder="Savol yozing..." maxLength={3000} rows={1}
            onKeyDown={event => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}/>
          <button type="button" aria-label={voice.listening ? 'Ovoz yozishni to‘xtatish' : 'Mikrofonni yoqish'}
            aria-pressed={voice.listening} title={voice.recognitionUnavailableReason || undefined}
            disabled={!voice.recognitionAvailable || blockSend}
            className={voice.listening ? styles.recording : ''}
            onClick={voice.listening ? voice.stopListening : voice.startListening}>
            {voice.listening ? <MicOff size={19}/> : <Mic size={19}/>}
          </button>
          <button type="submit" aria-label="Xabar yuborish" disabled={blockSend || !text.trim()}
            className={styles.send}><Send size={19}/></button>
        </div>
        <div className={styles.voiceRow}>
          <button type="button" className={styles.voiceToggle} aria-pressed={voice.voiceEnabled}
            aria-label={voice.voiceEnabled ? 'Ovozli javobni o‘chirish' : 'Ovozli javobni yoqish'}
            disabled={!voice.speechAvailable} onClick={() => voice.setVoiceEnabled(!voice.voiceEnabled)}>
            {voice.voiceEnabled ? <Volume2 size={16}/> : <VolumeX size={16}/>}
            {!voice.speechAvailable ? 'O‘zbekcha ovoz mavjud emas' : voice.voiceEnabled ? 'Ovozli javob yoqilgan' : 'Ovozli javob o‘chiq'}
          </button>
          {!voice.recognitionAvailable && voice.recognitionUnavailableReason && <small>{voice.recognitionUnavailableReason}</small>}
        </div>
      </form>}
    </section>
  );
}

export function Assistant(props: Props) {
  return <AssistantSession key={props.accountId ?? 'guest'} {...props}/>;
}
