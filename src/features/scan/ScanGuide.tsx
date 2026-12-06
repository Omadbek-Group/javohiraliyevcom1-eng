import { useEffect, useState } from 'react';
import { useT } from '../../core/i18n';
import { scanI18n } from './i18n';
import './guide.css';

const STEPS = ['top', 'bottom', 'walk', 'door'] as const;
const STEP_MS = 2200;

/** Looping how-to-film animation: a phone frames the wall's top edge, then the bottom, then turns around the room. */
export function ScanGuide() {
  const t = useT(scanI18n);
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setI((k) => (k + 1) % STEPS.length), STEP_MS);
    return () => clearInterval(id);
  }, []);
  const step = STEPS[i]!;
  return (
    <figure className="sguide" aria-live="polite">
      <div className={`sguide__stage sguide__stage--${step}`} aria-hidden="true">
        <div className="sguide__room">
          <span className="sguide__edge sguide__edge--top" />
          <span className="sguide__edge sguide__edge--bottom" />
          <span className="sguide__door" />
        </div>
        <div className="sguide__phone"><span className="sguide__dots" /></div>
      </div>
      <figcaption className="sguide__text">{t(`video.guide.${step}`)}</figcaption>
    </figure>
  );
}
