'use client';

import {useEffect, useId, useRef, useState} from 'react';
import {Bot} from 'lucide-react';
import styles from './mobile-hero-robot.module.css';

const artwork = '/homepage/robot.webp';
const waveArtwork = '/homepage/robot-wave.webp';

export function MobileHeroRobot() {
  const root = useRef<HTMLDivElement>(null);
  const id = useId();
  const [artFailed, setArtFailed] = useState(false);
  const [loadWave, setLoadWave] = useState(false);

  useEffect(() => {
    const figure = root.current;
    if (!figure) return;

    const mobile = matchMedia('(max-width: 800px)');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let visible = typeof IntersectionObserver === 'undefined';
    let waveRequested = false;

    const updateMotion = () => {
      const moving = mobile.matches && visible && !document.hidden && !reduced.matches;
      figure.dataset.motionActive = String(moving);
      if (moving && !waveRequested) {
        waveRequested = true;
        setLoadWave(true);
      }
    };

    const observer = typeof IntersectionObserver === 'undefined' ? undefined : new IntersectionObserver(([entry]) => {
      visible = entry.intersectionRatio >= .1;
      updateMotion();
    }, {threshold: .1});
    observer?.observe(figure);
    document.addEventListener('visibilitychange', updateMotion);
    mobile.addEventListener('change', updateMotion);
    reduced.addEventListener('change', updateMotion);
    updateMotion();

    return () => {
      observer?.disconnect();
      document.removeEventListener('visibilitychange', updateMotion);
      mobile.removeEventListener('change', updateMotion);
      reduced.removeEventListener('change', updateMotion);
    };
  }, [artFailed]);

  if (artFailed) {
    return <div className={styles.figure} data-mobile-hero-robot data-robot-fallback role="img" aria-label="USTA PRO quruvchi roboti">
      <Bot className={styles.fallback} aria-hidden="true" strokeWidth={1.1}/>
    </div>;
  }

  return (
    <div ref={root} className={styles.figure} data-mobile-hero-robot data-motion-active="false" role="img" aria-label="USTA PRO quruvchi roboti">
      <svg className={styles.canvas} viewBox="0 0 549 1000" aria-hidden="true">
        <defs>
          <clipPath id={`${id}-body`}>
            <path d="M0 490H92L124 460L146 416L156 379L142 339L173 307H231L238 301H333L345 307L390 315L446 274H549V1000H0Z"/>
          </clipPath>
          <clipPath id={`${id}-head`}>
            <path d="M111 0H446V255L421 271L406 280L368 295L338 305L335 321L319 329H237L231 304L194 297L164 280L130 263L111 252Z"/>
          </clipPath>
          <clipPath id={`${id}-arm`}>
            <path d="M0 245H113L120 301L152 306L170 315L166 343L154 381L159 389L150 425L128 460L96 487H0Z"/>
          </clipPath>
          <clipPath id={`${id}-forearm`}>
            <path d="M0 372L24 352L39 372L49 392L61 409L78 418L99 416L123 404L149 396L159 389L150 425L128 460L96 487H0Z"/>
          </clipPath>
        </defs>

        <g className={styles.body}>
          <image data-robot-art href={artwork} width="549" height="1000" clipPath={`url(#${id}-body)`} onError={() => setArtFailed(true)}/>
          <g className={styles.arm} data-robot-part="arm">
            <image className={styles.armRest} href={artwork} width="549" height="1000" clipPath={`url(#${id}-arm)`}/>
            {loadWave && <g className={styles.wave}>
              <image href={artwork} width="549" height="1000" clipPath={`url(#${id}-forearm)`}/>
              <image href={waveArtwork} x="-1" y="231" width="155" height="195" onLoad={() => root.current?.setAttribute('data-wave-ready', 'true')} onError={() => root.current?.setAttribute('data-wave-ready', 'false')}/>
            </g>}
          </g>
          <g className={styles.head} data-robot-part="head">
            <image href={artwork} width="549" height="1000" clipPath={`url(#${id}-head)`}/>
            <g className={styles.lids}>
              <ellipse cx="235" cy="197" rx="25" ry="34" fill="#111722"/>
              <ellipse cx="328" cy="197" rx="25" ry="34" fill="#111722"/>
              <path d="M223 198q12 7 24 0m69 0q12 7 24 0" fill="none" stroke="#73faff" strokeWidth="7" strokeLinecap="round"/>
            </g>
            <g className={styles.happyEyes}>
              <ellipse cx="235" cy="197" rx="25" ry="34" fill="#111722"/>
              <ellipse cx="328" cy="197" rx="25" ry="34" fill="#111722"/>
              <path d="M221 202q14-21 28 0m65 0q14-21 28 0" fill="none" stroke="#69f8ff" strokeWidth="9" strokeLinecap="round"/>
            </g>
          </g>
        </g>

        <g className={styles.hologram} data-robot-part="hologram">
          <path d="M421 336L350 243H543L455 336Z" fill="#64d7ff" opacity=".12"/>
          <g fill="#0d287687" stroke="#75dfff" strokeWidth="4" strokeLinejoin="round">
            <path d="M353 243l84-24 104 26-87 25z"/>
            <path d="M380 233v-58l53-32 76 20 2 73-57 18z"/>
            <path d="M380 175l53 19 76-31m-76 31v59m-53-57l53 17 76-22m-95 55v-32l17 6m22 22v-21l35-11v21m-34-32 34-12v13l-34 12z" fill="none"/>
            <path d="M373 175l57-39 88 24-82 38z"/>
          </g>
        </g>

        <g className={styles.sparkles} fill="#b8e9ff">
          <circle cx="24" cy="235" r="5"/><circle cx="480" cy="118" r="4"/>
          <circle cx="122" cy="121" r="3"/><circle cx="531" cy="283" r="4"/>
          <circle cx="502" cy="630" r="3"/>
        </g>
      </svg>
    </div>
  );
}
