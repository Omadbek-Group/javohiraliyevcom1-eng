'use client';

import {useEffect, useRef, useState} from 'react';
import type {UserProfile} from './auth-screen';
import {Splash} from './splash';

export type StartupDestination =
  | {kind: 'home'; account: UserProfile}
  | {kind: 'login'}
  | {kind: 'offline'}
  | {kind: 'reset'; token: string};

const timeoutMs = 8_000;
const completionHoldMs = 180;
const androidOfflineOrigin = 'https://appassets.androidplatform.net';

class StartupError extends Error {}

async function startupDestination(signal: AbortSignal): Promise<StartupDestination> {
  const resetToken = new URLSearchParams(location.hash.slice(1)).get('reset');
  if (resetToken) return {kind: 'reset', token: resetToken};
  if (location.origin === androidOfflineOrigin) return {kind: 'login'};

  let response: Response;
  try {
    response = await fetch('/api/me', {signal, cache: 'no-store'});
  } catch (cause) {
    throw new StartupError('Sessiya serveriga ulanib bo‘lmadi.', {cause});
  }

  if (response.status === 401) return {kind: 'login'};
  if (!response.ok) throw new StartupError(`Sessiyani tekshirib bo‘lmadi (${response.status}).`);

  const profile = await response.json().catch(() => null) as Partial<UserProfile> | null;
  if (!profile || !['string', 'number'].includes(typeof profile.id) || typeof profile.name !== 'string') {
    throw new StartupError('Serverdan sessiya haqida noto‘g‘ri javob keldi.');
  }
  return {kind: 'home', account: profile as UserProfile};
}

function loadArtwork(path: string, name: string, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    function cleanup() {
      signal.removeEventListener('abort', cancel);
      image.onload = null;
      image.onerror = null;
    }
    function cancel() {
      cleanup();
      image.removeAttribute('src');
      reject(signal.reason);
    }
    function failed() {
      cleanup();
      reject(new StartupError(`${name} tasviri yuklanmadi.`));
    }
    if (signal.aborted) {
      cancel();
      return;
    }
    signal.addEventListener('abort', cancel, {once: true});
    image.onerror = failed;
    image.onload = () => {
      image.decode().then(() => {
        cleanup();
        resolve();
      }, failed);
    };
    image.src = path;
  });
}

function StartupAttempt({onComplete, retry}: {onComplete: (destination: StartupDestination) => void; retry: () => void}) {
  const [target, setTarget] = useState(0);
  const [progress, setProgress] = useState(0);
  const [destination, setDestination] = useState<StartupDestination>();
  const [error, setError] = useState<string | null>(null);
  const displayed = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    let timedOut = false;
    const timeout = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    const mark = (weight: number) => {
      if (!controller.signal.aborted) setTarget(value => value + weight);
    };

    // Hydration and the local startup configuration are ready before network work.
    setTarget(12);
    const robot = loadArtwork('/homepage/robot.webp', 'Robot', controller.signal).then(() => mark(16));
    const house = loadArtwork('/homepage/villa.webp', 'Uy', controller.signal).then(() => mark(29));
    const session = startupDestination(controller.signal).then(next => {
      mark(29);
      return next;
    });

    Promise.all([robot, house, session]).then(([, , next]) => {
      if (controller.signal.aborted) return;
      // Login and home render from the already loaded startup bundle.
      mark(10);
      setDestination(next);
    }).catch((cause: unknown) => {
      if (controller.signal.aborted && !timedOut) return;
      const message = timedOut ? 'Yuklash vaqti tugadi. Ulanishni tekshirib, qayta urining.'
        : cause instanceof StartupError ? cause.message : 'Platformani ochib bo‘lmadi.';
      console.warn('USTA PRO: ochilish to‘xtadi.', message);
      setError(message);
      controller.abort();
    }).finally(() => window.clearTimeout(timeout));

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, []);

  useEffect(() => {
    if (error || displayed.current >= target && !destination) return;
    const goal = destination ? 100 : target;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let last = performance.now();

    function update(next: number) {
      if (next <= displayed.current) return;
      displayed.current = next;
      setProgress(next);
    }

    function tick(now: number) {
      const steps = Math.floor((now - last) / 7);
      if (steps > 0) {
        update(Math.min(goal, displayed.current + steps));
        last += steps * 7;
      }
      if (displayed.current < goal) frame = requestAnimationFrame(tick);
    }

    function adjustMotion() {
      cancelAnimationFrame(frame);
      if (document.hidden || motion.matches) update(goal);
      else if (displayed.current < goal) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    }

    adjustMotion();
    document.addEventListener('visibilitychange', adjustMotion);
    motion.addEventListener('change', adjustMotion);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', adjustMotion);
      motion.removeEventListener('change', adjustMotion);
    };
  }, [target, destination, error]);

  useEffect(() => {
    if (progress !== 100 || !destination) return;
    const next = destination;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const finish = () => onComplete(next);
    const timeout = window.setTimeout(finish, document.hidden || motion.matches ? 0 : completionHoldMs);
    const onVisibility = () => {
      if (document.hidden) {
        window.clearTimeout(timeout);
        finish();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearTimeout(timeout);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [progress, destination, onComplete]);

  return <Splash progress={progress} error={error} retry={retry} onOffline={()=>onComplete({kind:'offline'})}/>;
}

export function Startup({onComplete}: {onComplete: (destination: StartupDestination) => void}) {
  const [attempt, setAttempt] = useState(0);
  return <StartupAttempt key={attempt} onComplete={onComplete} retry={() => setAttempt(value => value + 1)}/>;
}
