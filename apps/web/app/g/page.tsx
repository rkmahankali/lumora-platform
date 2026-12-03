'use client';

import { ApiError, type GalleryItemView, type PublicGallery } from '@lumora/shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useReducedMotion } from '@/components/Motion3D';
import { useRuntime } from '@/lib/runtime';

type Load =
  | { state: 'loading' }
  | { state: 'code'; message: string }
  | { state: 'gone'; message: string }
  | { state: 'ready'; gallery: PublicGallery };

interface Visitor {
  name: string;
  email: string;
}

const VISITOR_KEY = 'lumora.gallery.visitor';
const codeKey = (token: string) => `lumora.gallery.code.${token}`;

/** The share token, from /g/<token> (live links) or /g/?t=<token> (local dev). */
function readToken() {
  const seg = location.pathname.split('/')[2];
  if (seg && seg !== 'index.html') return decodeURIComponent(seg);
  return new URLSearchParams(location.search).get('t') ?? '';
}

function prettyDate(d?: string) {
  if (!d) return '';
  return new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

const Heart = ({ on }: { on: boolean }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
    <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
  </svg>
);
const DownloadIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 4v11 M7 10l5 5 5-5 M5 20h14" />
  </svg>
);

function CodeGate({ message, onCode }: { message: string; onCode: (code: string) => void }) {
  const [code, setCode] = useState('');
  return (
    <main className="gv-gate">
      <form
        className="gv-gate-card"
        onSubmit={(e) => {
          e.preventDefault();
          onCode(code.trim());
        }}
      >
        <span className="gv-brand">Lumora · Client gallery</span>
        <h1>This gallery is private</h1>
        <p>{message}</p>
        <input autoFocus value={code} onChange={(e) => setCode(e.target.value)} placeholder="Access code" aria-label="Access code" autoCapitalize="characters" />
        <button className="btn gold">Open gallery</button>
      </form>
    </main>
  );
}

function VisitorForm({ onDone, onCancel }: { onDone: (v: Visitor) => void; onCancel: () => void }) {
  const [v, setV] = useState<Visitor>({ name: '', email: '' });
  return (
    <div className="gv-modal" role="dialog" aria-modal="true" aria-labelledby="gv-visitor-title" onClick={onCancel}>
      <form
        className="gv-gate-card"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          onDone({ name: v.name.trim(), email: v.email.trim() });
        }}
      >
        <h2 id="gv-visitor-title">Save your favourites</h2>
        <p>Your photographer sees the photos you heart, so they know which to edit, print or put in the album.</p>
        <input required autoFocus placeholder="Your name" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} aria-label="Your name" />
        <input required type="email" placeholder="Your email" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} aria-label="Your email" />
        <div className="row">
          <button className="btn gold">Continue</button>
          <button type="button" className="btn ghost-light" onClick={onCancel}>Cancel</button>
        </div>
      </form>
    </div>
  );
}

function Lightbox({
  items,
  index,
  onIndex,
  onClose,
  favs,
  onFav,
  onDownload,
  allowDownloads,
}: {
  items: GalleryItemView[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
  favs: Set<string>;
  onFav: (item: GalleryItemView) => void;
  onDownload: (item: GalleryItemView) => void;
  allowDownloads: boolean;
}) {
  const item = items[index]!;
  const touch = useRef<number | null>(null);
  const go = useCallback((d: number) => onIndex((index + d + items.length) % items.length), [index, items.length, onIndex]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', key);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', key);
      document.body.style.overflow = '';
    };
  }, [go, onClose]);

  return (
    <div
      className="gv-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={item.filename}
      onTouchStart={(e) => (touch.current = e.touches[0]!.clientX)}
      onTouchEnd={(e) => {
        if (touch.current === null) return;
        const dx = e.changedTouches[0]!.clientX - touch.current;
        if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
        touch.current = null;
      }}
    >
      <div className="gv-lb-top">
        <span>{index + 1} / {items.length}</span>
        <div className="row" style={{ gap: 6 }}>
          <button className={`gv-icon${favs.has(item.id) ? ' on' : ''}`} onClick={() => onFav(item)} aria-pressed={favs.has(item.id)} aria-label="Favourite">
            <Heart on={favs.has(item.id)} />
          </button>
          {allowDownloads && (
            <button className="gv-icon" onClick={() => onDownload(item)} aria-label="Download">
              <DownloadIcon />
            </button>
          )}
          <button className="gv-icon" onClick={onClose} aria-label="Close">✕</button>
        </div>
      </div>
      <div className="gv-lb-stage" onClick={onClose}>
        {item.kind === 'video' ? (
          <video key={item.id} src={item.videoUrl} poster={item.webUrl} controls autoPlay playsInline onClick={(e) => e.stopPropagation()} />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={item.id} src={item.webUrl} alt={item.filename} onClick={(e) => e.stopPropagation()} />
        )}
      </div>
      {items.length > 1 && (
        <>
          <button className="gv-nav prev" onClick={() => go(-1)} aria-label="Previous">‹</button>
          <button className="gv-nav next" onClick={() => go(1)} aria-label="Next">›</button>
        </>
      )}
    </div>
  );
}

export default function GalleryViewer() {
  const { api, ready } = useRuntime();
  const reduced = useReducedMotion();
  const [token, setToken] = useState('');
  const [code, setCode] = useState<string | undefined>(undefined);
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [setId, setSetId] = useState<'all' | 'favs' | string>('all');
  const [open, setOpen] = useState<number | null>(null);
  const [visitor, setVisitor] = useState<Visitor | null>(null);
  const [asking, setAsking] = useState<GalleryItemView | null>(null);
  const [favs, setFavs] = useState<Set<string>>(new Set());
  const [toast, setToast] = useState<string | null>(null);
  const counted = useRef(false);
  const grid = useRef<HTMLDivElement>(null);

  // Token, saved code and visitor come from the URL and this browser.
  useEffect(() => {
    const t = readToken();
    setToken(t);
    const fromHash = new URLSearchParams(location.hash.slice(1)).get('code');
    setCode(fromHash ?? sessionStorage.getItem(codeKey(t)) ?? undefined);
    try {
      setVisitor(JSON.parse(localStorage.getItem(VISITOR_KEY) ?? 'null') as Visitor | null);
    } catch {
      /* storage unavailable */
    }
  }, []);

  const fetchGallery = useCallback(async () => {
    if (!ready || !token) return;
    try {
      const visit = !counted.current;
      const { gallery } = await api.openGallery(token, code, visit);
      counted.current = true;
      if (code) sessionStorage.setItem(codeKey(token), code);
      setLoad({ state: 'ready', gallery });
      document.title = `${gallery.title} · ${gallery.creator.name}`;
    } catch (e) {
      const err = e as ApiError;
      if (err.needsCode) setLoad({ state: 'code', message: err.message });
      else setLoad({ state: 'gone', message: err.status === 404 || err.status === 410 ? err.message : 'We couldn’t open this gallery. Check your connection and try again.' });
    }
  }, [api, ready, token, code]);

  useEffect(() => {
    void fetchGallery();
    // Photo links last a few hours; refresh them quietly while the page stays open.
    const t = setInterval(fetchGallery, 45 * 60 * 1000);
    return () => clearInterval(t);
  }, [fetchGallery]);

  useEffect(() => {
    if (!ready || !token || !visitor || load.state !== 'ready') return;
    api.galleryFavourites(token, visitor.email, code).then((r) => setFavs(new Set(r.itemIds)), () => undefined);
  }, [api, ready, token, visitor, code, load.state]);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((t) => (t === msg ? null : t)), 3500);
  };

  const gallery = load.state === 'ready' ? load.gallery : null;
  const shown = useMemo(() => {
    if (!gallery) return [];
    if (setId === 'favs') return gallery.items.filter((i) => favs.has(i.id));
    return setId === 'all' ? gallery.items : gallery.items.filter((i) => i.setId === setId);
  }, [gallery, setId, favs]);

  const toggleFav = async (item: GalleryItemView, who = visitor) => {
    if (!who) return setAsking(item);
    const on = !favs.has(item.id);
    setFavs((f) => {
      const n = new Set(f);
      if (on) n.add(item.id);
      else n.delete(item.id);
      return n;
    });
    try {
      const r = await api.setGalleryFavourite(token, { ...who, itemId: item.id, on }, code);
      setFavs(new Set(r.itemIds));
    } catch (e) {
      flash((e as Error).message);
    }
  };

  const download = async (item: GalleryItemView) => {
    try {
      const { url } = await api.galleryDownload(token, item.id, code);
      location.href = url;
    } catch (e) {
      flash((e as Error).message);
    }
  };

  const downloadZip = async (which?: string) => {
    try {
      const { jobId } = await api.startGalleryZip(token, which, code);
      flash('Preparing your download… large galleries can take a few minutes.');
      for (let i = 0; i < 200; i++) {
        await new Promise((r) => setTimeout(r, i < 5 ? 2000 : 5000));
        const z = await api.galleryZip(token, jobId, code);
        if (z.ready && z.url) {
          setToast(null);
          location.href = z.url;
          return;
        }
      }
      flash('This download is taking longer than usual. Try again in a few minutes.');
    } catch (e) {
      flash((e as Error).message);
    }
  };

  const share = async () => {
    const url = location.origin + location.pathname + location.search;
    try {
      if (navigator.share) await navigator.share({ title: gallery?.title, url });
      else {
        await navigator.clipboard.writeText(url);
        flash('Link copied');
      }
    } catch {
      /* share sheet closed */
    }
  };

  if (load.state === 'loading') return <main className="gv-gate"><div className="gv-loading" aria-label="Loading gallery" /></main>;
  if (load.state === 'code') return <CodeGate message={load.message} onCode={(c) => (setLoad({ state: 'loading' }), setCode(c))} />;
  if (load.state === 'gone') {
    return (
      <main className="gv-gate">
        <div className="gv-gate-card">
          <span className="gv-brand">Lumora · Client gallery</span>
          <h1>Gallery unavailable</h1>
          <p>{load.message}</p>
        </div>
      </main>
    );
  }

  const g = load.gallery;
  const activeSet = setId !== 'all' && setId !== 'favs' ? g.sets.find((s) => s.id === setId) : undefined;
  return (
    <div className="gv">
      <header className={`gv-cover${reduced ? '' : ' moving'}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {g.cover && <img src={g.cover.webUrl} alt="" />}
        <div className="gv-cover-text">
          <span className="gv-brand">{g.creator.name}</span>
          <h1>{g.title}</h1>
          <p>{[g.clientName, prettyDate(g.eventDate)].filter(Boolean).join(' · ')}</p>
          <button className="btn gold" onClick={() => grid.current?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' })}>View gallery</button>
        </div>
      </header>

      <nav className="gv-bar">
        <strong className="gv-bar-name">{g.creator.name}</strong>
        <div className="gv-sets" role="tablist" aria-label="Sets">
          <button role="tab" aria-selected={setId === 'all'} className={setId === 'all' ? 'on' : ''} onClick={() => setSetId('all')}>All</button>
          {g.sets.length > 1 &&
            g.sets.map((s) => (
              <button key={s.id} role="tab" aria-selected={setId === s.id} className={setId === s.id ? 'on' : ''} onClick={() => setSetId(s.id)}>{s.name}</button>
            ))}
          <button role="tab" aria-selected={setId === 'favs'} className={setId === 'favs' ? 'on' : ''} onClick={() => setSetId('favs')}>
            <Heart on={setId === 'favs'} /> {favs.size}
          </button>
        </div>
        <div className="row" style={{ gap: 6 }}>
          {g.allowDownloads && (
            <button className="btn small gold" onClick={() => downloadZip(activeSet?.id)}>
              <DownloadIcon /> {activeSet ? `Download ${activeSet.name}` : 'Download all'}
            </button>
          )}
          <button className="btn small ghost-light" onClick={share}>Share</button>
        </div>
      </nav>

      <main className="gv-grid" ref={grid}>
        {!shown.length && <p className="gv-empty">{setId === 'favs' ? 'Tap the heart on any photo to keep it here.' : 'Photos are on their way.'}</p>}
        {shown.map((item, i) => (
          <figure key={item.id} className="gv-item" style={{ aspectRatio: item.width && item.height ? `${item.width} / ${item.height}` : undefined, animationDelay: `${Math.min(i, 12) * 40}ms` }}>
            <button className="gv-open" onClick={() => setOpen(i)} aria-label={`Open ${item.filename}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={item.thumbUrl} alt="" loading="lazy" />
              {item.kind === 'video' && <span className="gv-play" aria-hidden="true">▶</span>}
            </button>
            <div className="gv-item-actions">
              <button className={`gv-icon${favs.has(item.id) ? ' on' : ''}`} onClick={() => toggleFav(item)} aria-pressed={favs.has(item.id)} aria-label="Favourite">
                <Heart on={favs.has(item.id)} />
              </button>
              {g.allowDownloads && (
                <button className="gv-icon" onClick={() => download(item)} aria-label="Download">
                  <DownloadIcon />
                </button>
              )}
            </div>
          </figure>
        ))}
      </main>

      <footer className="gv-foot">
        {g.expiresAt && <span>Available until {prettyDate(g.expiresAt)} · </span>}
        Delivered with <a href="/">Lumora</a>
      </footer>

      {open !== null && shown[open] && (
        <Lightbox
          items={shown}
          index={open}
          onIndex={setOpen}
          onClose={() => setOpen(null)}
          favs={favs}
          onFav={toggleFav}
          onDownload={download}
          allowDownloads={g.allowDownloads}
        />
      )}
      {asking && (
        <VisitorForm
          onCancel={() => setAsking(null)}
          onDone={(v) => {
            setVisitor(v);
            try {
              localStorage.setItem(VISITOR_KEY, JSON.stringify(v));
            } catch {
              /* storage unavailable */
            }
            const item = asking;
            setAsking(null);
            void toggleFav(item, v);
          }}
        />
      )}
      {toast && <div className="gv-toast" role="status">{toast}</div>}
    </div>
  );
}
