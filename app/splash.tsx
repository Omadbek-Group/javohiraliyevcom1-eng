'use client';

import { Check, CircleAlert, RotateCcw } from 'lucide-react';
import type { CSSProperties } from 'react';
import { Brand } from './branding';
import styles from './splash.module.css';

const stages = [
  { at: 0, label: 'Tayyorgarlik jarayoni…' },
  { at: 12, label: 'Modullar yuklanmoqda…' },
  { at: 28, label: 'Ma’lumotlar tayyorlanmoqda…' },
  { at: 43, label: 'Resurslar yuklanmoqda…' },
  { at: 57, label: 'Funksiyalar sozlanmoqda…' },
  { at: 72, label: 'Sessiya tekshirilmoqda…' },
  { at: 86, label: 'Sahifa tayyorlanmoqda…' },
  { at: 96, label: 'Ochilishga tayyorlanmoqda…' },
  { at: 100, label: 'Muvaffaqiyatli yuklandi!' },
] as const;

function HouseBlueprint() {
  return (
    <svg className={styles.blueprint} viewBox="0 0 640 410" fill="none" aria-hidden="true">
      <g stroke="currentColor" strokeWidth="1.3" opacity=".4" strokeDasharray="5 6">
        <path d="M70 276V84m242 257V67m247 197V65M70 105l243 63 245-65M70 276l242 65 247-77M70 303l242 64 247-78" />
        <path d="M47 103v187m-7-184 14-5m-14 193 14-8M590 91v179m-7-177 14-5m-14 184 14-5" />
      </g>
      <g stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
        <path d="m61 269 251 70 264-78-251-67L61 269Z" />
        <path d="m61 269 1 18 250 69 264-78v-17M312 339v17" />
        <path d="M111 201v68l201 55 214-64v-67M312 255v69" />
        <path d="m99 198 213 57 228-65-220-59-221 67Zm0 0v10l213 58 228-66v-10" />
        <path d="M140 125v68l172 48 191-55v-69M312 170v71" />
        <path d="m128 123 184 51 203-59-184-48-203 56Zm0 0v10l184 51 203-59v-10" />
        <path d="m153 148 143 40v37l-143-40v-37Zm175 41 159-46v35l-159 46v-35Z" />
        <path d="M190 158v37m36-26v37m35-27v37m107-39v36m40-47v36m39-47v36" />
        <path d="m130 224 161 44v41l-161-45v-40Zm203 46 172-49v34l-172 52v-37Z" />
        <path d="M171 235v40m40-29v39m40-28v39m126-39v37m42-49v36m44-49v36" />
        <path d="m365 207 128-37 42 10-129 38-41-11Zm0 0v-14l41 11 129-37v13m-129 24v14m42-26v14m42-26v14" />
      </g>
      <g fill="#acdcff">
        <circle cx="128" cy="123" r="3" />
        <circle cx="312" cy="174" r="3" />
        <circle cx="515" cy="115" r="3" />
        <circle cx="312" cy="339" r="3" />
        <circle cx="576" cy="261" r="3" />
      </g>
    </svg>
  );
}

type SplashProps = { progress: number; error: string | null; retry: () => void; onOffline: () => void };

export function Splash({ progress, error, retry, onOffline }: SplashProps) {
  const stage = stages.reduce((current, milestone, index) => progress >= milestone.at ? index : current, 0);
  const done = progress === 100 && !error;
  const fill = { '--completion': progress / 100 } as CSSProperties;

  return (
    <section className={`cinematic-splash ${styles.splash}`} aria-label="USTA PRO yuklanishi" data-stage={stage} data-done={done} data-failed={Boolean(error)}>
      <div className={styles.brand}><Brand /></div>

      <div className={styles.scene} aria-hidden="true">
        <div className={styles.grid} />
        <div className={styles.orbit} />
        <div className={styles.architecture}>
          <img className={styles.villa} src="/homepage/villa.webp" width={1672} height={941} fetchPriority="low" decoding="async" alt="" />
          <HouseBlueprint />
        </div>
        <div className={styles.particles}><i /><i /><i /><i /><i /></div>
        <div className={styles.robot}>
          <div className={styles.silhouette} />
          <img className={styles.robotImage} src="/homepage/robot.webp" width={549} height={1000} fetchPriority="high" decoding="async" alt="" />
          <span className={styles.eyeGlow} />
          <span className={styles.blink} />
          <span className={styles.thumbLight} />
        </div>
      </div>

      <div className={styles.readout}>
        <div className={styles.readoutHeader}>
          {error ? (
            <p className={styles.error} role="alert"><CircleAlert size={17} aria-hidden="true" />{error}</p>
          ) : (
            <p className={styles.status} role="status">{done && <Check size={18} aria-hidden="true" />}{stages[stage].label}</p>
          )}
          <span className={styles.percent} aria-hidden="true">{progress}%</span>
        </div>
        <div className={styles.progress} role="progressbar" aria-label="Platformani ishga tushirish" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
          <div className={styles.fill} style={fill} />
        </div>
        {error && <div className={styles.errorActions}>
          <button className={styles.retry} type="button" onClick={retry}><RotateCcw size={17} aria-hidden="true" />Qayta urinish</button>
          <button className={styles.offline} type="button" onClick={onOffline}>Oflayn vositalarni ochish</button>
        </div>}
      </div>
    </section>
  );
}
