'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from './icons';

/** True when the visitor has asked their device to reduce motion; every animation here then holds still. */
export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  return reduced;
}

/** Calls `tick` every `ms` while the tab is visible and motion is allowed. */
function useTicker(ms: number, tick: () => void, enabled = true) {
  const reduced = useReducedMotion();
  const saved = useRef(tick);
  saved.current = tick;
  useEffect(() => {
    if (!enabled || reduced) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') saved.current();
    }, ms);
    return () => window.clearInterval(id);
  }, [ms, enabled, reduced]);
}

const pickOther = (n: number, not: number) => {
  if (n < 2) return not;
  const i = Math.floor(Math.random() * (n - 1));
  return i >= not ? i + 1 : i;
};

// ── Hero: photos floating in depth, a random one gliding to the front ────────

const DEPTH_SLOTS = [
  'translate3d(0%, 0%, 0px) rotateY(-6deg)',
  'translate3d(16%, -6%, -220px) rotateY(-20deg)',
  'translate3d(-16%, -8%, -280px) rotateY(16deg)',
  'translate3d(24%, -12%, -460px) rotateY(-26deg)',
  'translate3d(-24%, -14%, -520px) rotateY(22deg)',
];
const DEPTH_FILTER = ['none', 'brightness(.78)', 'brightness(.7)', 'brightness(.55) blur(1px)', 'brightness(.5) blur(1px)'];

export function HeroStack({ images, children }: { images: string[]; children?: React.ReactNode }) {
  const [order, setOrder] = useState(() => images.map((_, i) => i));
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [hovering, setHovering] = useState(false);
  const reduced = useReducedMotion();

  useEffect(() => setOrder(images.map((_, i) => i)), [images.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const bring = useCallback((i: number) => setOrder((o) => (o[0] === i ? o : [i, ...o.filter((x) => x !== i)])), []);
  useTicker(3200, () => {
    if (order.length < 2) return;
    const back = order.slice(1);
    bring(back[Math.floor(Math.random() * back.length)]!);
  }, !hovering);

  const onMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (reduced) return;
    const r = e.currentTarget.getBoundingClientRect();
    setTilt({ x: -((e.clientY - r.top) / r.height - 0.5) * 8, y: ((e.clientX - r.left) / r.width - 0.5) * 12 });
  };

  return (
    <div className="hs-wrap">
      <figure
        className="hs"
        aria-label="Photos from shoots booked on Lumora"
        onMouseMove={onMove}
        onMouseEnter={() => setHovering(true)}
        onMouseLeave={() => {
          setHovering(false);
          setTilt({ x: 0, y: 0 });
        }}
      >
        <div className="hs-float">
          <div className="hs-tilt" style={{ transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)` }}>
            {images.map((src, i) => {
              const slot = order.indexOf(i);
              return (
                <div
                  key={src + i}
                  className={`hs-card${slot === 0 ? ' front' : ''}`}
                  style={{ transform: DEPTH_SLOTS[slot] ?? DEPTH_SLOTS[4], filter: DEPTH_FILTER[slot] ?? DEPTH_FILTER[4], zIndex: 10 - slot }}
                  aria-hidden={slot !== 0}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="" className="kb" />
                  <span className="vf-corner tl" /><span className="vf-corner tr" /><span className="vf-corner bl" /><span className="vf-corner br" />
                  <span className="vf-focus" />
                  <div className="vf-hud top">
                    <span><i className="rec" /> REC</span>
                    <span>LUMORA · {String(i + 24).padStart(2, '0')}A</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        {children}
      </figure>
      {images.length > 1 && (
        <div className="hs-dots">
          {images.map((_, i) => (
            <button key={i} type="button" className={order[0] === i ? 'on' : ''} aria-label={`Show photo ${i + 1}`} aria-pressed={order[0] === i} onClick={() => bring(i)} />
          ))}
        </div>
      )}
    </div>
  );
}

/** The live "creator arriving" card that sits over the hero photos. */
export function ArrivingCard() {
  return (
    <figcaption className="vf-card hs-card-live">
      <div className="avatar" style={{ background: '#1a0d26', boxShadow: 'inset 0 0 0 2px var(--gold)', width: 44, height: 44 }}>SC</div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <strong>Sophie is 6 min away</strong>
        <div className="faint">Wedding photographer · <Icon name="star" size={12} style={{ verticalAlign: -1 }} /> 4.9 · arriving 13:52</div>
      </div>
      <span className="vf-live">LIVE</span>
    </figcaption>
  );
}

// ── Occasions: each frame is a prism of photos that turns to its next face ──

/** Keeps a turn count per item and bumps a random one every `ms`. */
export function useRandomTurns(count: number, ms: number) {
  const [turns, setTurns] = useState<number[]>(() => Array(count).fill(0));
  const last = useRef(-1);
  useEffect(() => setTurns((t) => (t.length === count ? t : Array(count).fill(0))), [count]);
  const bump = useCallback((i: number) => {
    last.current = i;
    setTurns((t) => t.map((v, j) => (j === i ? v + 1 : v)));
  }, []);
  useTicker(ms, () => count && bump(pickOther(count, last.current < 0 ? 0 : last.current)));
  return { turns, bump };
}

export function Prism({ images, turn }: { images: string[]; turn: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [h, setH] = useState(0);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setH(el.clientHeight));
    ro.observe(el);
    setH(el.clientHeight);
    return () => ro.disconnect();
  }, []);
  const n = images.length;
  const step = 360 / Math.max(n, 1);
  // Distance from the prism's axis to each face; 0 for two faces, which simply flip.
  const apothem = n >= 3 ? h / (2 * Math.tan(Math.PI / n)) : 0;
  // A single photo has nothing to turn to, so it stays put.
  const spins = n > 1 ? turn : 0;
  const face = n ? spins % n : 0;
  return (
    <div className="prism-box" ref={box}>
      <div className="prism" style={{ transform: `translateZ(${-apothem}px) rotateX(${-spins * step}deg)` }}>
        {images.map((src, k) => (
          <div key={src + k} className="prism-face" style={{ transform: `rotateX(${k * step}deg) translateZ(${apothem}px)` }} aria-hidden={k !== face}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="" loading="lazy" />
          </div>
        ))}
      </div>
      {n > 1 && (
        <span className="prism-bars" aria-hidden="true">
          {images.map((_, k) => <i key={k} className={k === face ? 'on' : ''} />)}
        </span>
      )}
    </div>
  );
}

// ── Creators: a swaying pile of polaroids that shuffles itself ───────────────

const PILE = [
  'translate3d(0px, 0px, 0px) rotate(-3deg)',
  'translate3d(46px, -18px, -40px) rotate(7deg)',
  'translate3d(-52px, 12px, -80px) rotate(-11deg)',
  'translate3d(80px, 22px, -120px) rotate(13deg)',
  'translate3d(-70px, -26px, -160px) rotate(9deg)',
];
const THROWN = 'translate3d(105%, -12%, 60px) rotate(24deg)';
const ROLES = ['Wedding photographer', 'Event videographer', 'Portrait photographer', 'Drone & aerial', 'Brand content'];

export function PolaroidPile({ images }: { images: string[] }) {
  const [order, setOrder] = useState(() => images.map((_, i) => i));
  const [thrown, setThrown] = useState(-1);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => setOrder(images.map((_, i) => i)), [images.length]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => window.clearTimeout(timer.current), []);

  useTicker(2800, () => {
    if (order.length < 2) return;
    if (Math.random() < 0.6) {
      // Toss the top photo aside, then slip it back into the pile at random.
      const top = order[0]!;
      setThrown(top);
      timer.current = window.setTimeout(() => {
        setOrder((o) => {
          const rest = o.filter((x) => x !== top);
          rest.splice(1 + Math.floor(Math.random() * rest.length), 0, top);
          return rest;
        });
        setThrown(-1);
      }, 520);
    } else {
      const back = order.slice(1);
      const pick = back[Math.floor(Math.random() * back.length)]!;
      setOrder((o) => [pick, ...o.filter((x) => x !== pick)]);
    }
  });

  return (
    <div className="pile" aria-hidden="true">
      <div className="pile-sway">
        {images.map((src, i) => {
          const slot = order.indexOf(i);
          return (
            <div key={src + i} className="polaroid" style={{ transform: thrown === i ? THROWN : PILE[slot] ?? PILE[4], zIndex: thrown === i ? 20 : 10 - slot }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" loading="lazy" />
              <span>{ROLES[i % ROLES.length]}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
