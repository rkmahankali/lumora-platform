'use client';

import { DRONE_SHOTS, type DroneShot } from '@lumora/shared';
import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from './Motion3D';

/** Flight path drawn on the mini-map for each camera move (100×60 box). */
const PATHS: Record<DroneShot['id'], string> = {
  orbit: 'M50 12 A22 18 0 1 1 49.9 12',
  dronie: 'M50 48 L50 30 L50 10',
  topdown: 'M14 12 H86 V24 H14 V36 H86 V48 H14',
  reveal: 'M20 50 Q40 46 50 30 T80 12',
  flyover: 'M8 46 C30 40 50 28 92 14',
};

/**
 * A drone's camera feed: an aerial photo moved in 3D to show what each shot looks like,
 * with the pilot's HUD and a mini-map of the flight path. It plays a random shot over a
 * random photo every few seconds until the visitor picks one.
 */
export function DroneMonitor({ images }: { images: string[] }) {
  const reduced = useReducedMotion();
  const [shot, setShot] = useState(0);
  const [photo, setPhoto] = useState(0);
  const [held, setHeld] = useState(false);
  const [secs, setSecs] = useState(0);
  const resume = useRef<number | undefined>(undefined);

  useEffect(() => {
    const id = window.setInterval(() => setSecs((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, []);
  useEffect(() => () => window.clearTimeout(resume.current), []);

  useEffect(() => {
    if (held || reduced) return;
    const id = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      setShot((s) => (s + 1 + Math.floor(Math.random() * (DRONE_SHOTS.length - 1))) % DRONE_SHOTS.length);
      setPhoto((p) => (images.length > 1 ? (p + 1 + Math.floor(Math.random() * (images.length - 1))) % images.length : 0));
      setSecs(0);
    }, 7000);
    return () => window.clearInterval(id);
  }, [held, reduced, images.length]);

  const pick = (i: number) => {
    setShot(i);
    setPhoto((p) => (images.length > 1 ? (p + 1) % images.length : 0));
    setSecs(0);
    // Hold the chosen shot for a while, then go back to playing random ones.
    setHeld(true);
    window.clearTimeout(resume.current);
    resume.current = window.setTimeout(() => setHeld(false), 20000);
  };

  const s = DRONE_SHOTS[shot]!;
  const src = images[photo % Math.max(images.length, 1)];
  const clock = `00:${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;

  return (
    <div className="dm-wrap">
      <figure className="dm" aria-label={`Drone camera preview: ${s.name}. ${s.blurb}`}>
        <div className="dm-cam">
          {/* Keyed so each new shot restarts its camera move from the beginning. */}
          <div key={`${s.id}-${photo}`} className={`dm-ground shot-${s.id}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {src && <img src={src} alt="" />}
          </div>
          {s.id === 'reveal' && <div key={`wall-${photo}`} className="dm-wall" aria-hidden="true" />}
        </div>
        <div className="dm-hud" aria-hidden="true">
          <div className="dm-top">
            <span><i className="rec" /> REC {clock}</span>
            <span>4K · 30 FPS</span>
            <span className="dm-batt"><span className="dm-cell"><b style={{ width: `${88 - (secs % 40)}%` }} /></span> {88 - (secs % 40)}%</span>
          </div>
          <span className="dm-grid" />
          <span className="dm-cross" />
          <div className="dm-side left"><small>ALT</small><strong>{s.altitude}</strong><small>SPD</small><strong>{s.speed}</strong></div>
          <div className="dm-side right"><small>GIMBAL</small><strong>{s.gimbal}</strong><small>MODE</small><strong>{s.name.toUpperCase()}</strong></div>
          <svg className="dm-map" viewBox="0 0 100 60">
            <rect x="0.5" y="0.5" width="99" height="59" rx="6" />
            <path d={PATHS[s.id]} />
            <circle r="3.2">
              <animateMotion dur="5s" repeatCount="indefinite" path={PATHS[s.id]} />
            </circle>
          </svg>
          <div className="dm-shot"><span className="dm-live">LIVE PREVIEW</span> {s.name}</div>
        </div>
      </figure>
      <div className="dm-shots" role="tablist" aria-label="Drone shots">
        {DRONE_SHOTS.map((x, i) => (
          <button key={x.id} type="button" role="tab" aria-selected={i === shot} className={i === shot ? 'on' : ''} onClick={() => pick(i)}>
            {x.name}
          </button>
        ))}
      </div>
      <p className="dm-blurb">{s.blurb}</p>
    </div>
  );
}
