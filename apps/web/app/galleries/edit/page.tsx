'use client';

import { formatBytes, galleryLink, type Gallery, type GalleryItemView, type GallerySet, type UpdateGalleryInput } from '@lumora/shared';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { StorageMeter } from '@/components/GalleryBits';
import { BackLink, ErrorText, RequireAuth } from '@/components/ui';
import { uploadToGallery, type UploadProgress } from '@/lib/gallery-upload';
import { useLoad, useRuntime } from '@/lib/runtime';

const ACCEPT = 'image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm,.mov';

/** A short id for a new set, from its name. */
function setIdFor(name: string, taken: GallerySet[]) {
  const stem = name.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 10) || 'set';
  let id = stem;
  for (let n = 2; taken.some((s) => s.id === id); n++) id = `${stem.slice(0, 10)}${n}`;
  return id;
}

function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="ge-link">
      <input readOnly value={url} onFocus={(e) => e.target.select()} aria-label="Share link" />
      <button
        className="btn small"
        onClick={async () => {
          await navigator.clipboard.writeText(url);
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        }}
      >
        {copied ? 'Copied' : 'Copy link'}
      </button>
      <a className="btn small ghost" href={url} target="_blank" rel="noreferrer">Open</a>
    </div>
  );
}

function Uploader({ gallery, setId, onItem }: { gallery: Gallery; setId: string; onItem: (i: GalleryItemView) => void }) {
  const { api } = useRuntime();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [progress, setProgress] = useState<UploadProgress | null>(null);
  const [total, setTotal] = useState(0);
  const busy = !!progress && progress.done < total;

  const start = async (list: FileList | File[] | null) => {
    const files = [...(list ?? [])];
    if (!files.length || busy) return;
    setTotal(files.length);
    await uploadToGallery(api, gallery.id, setId, files, setProgress, onItem);
  };

  // Warn before leaving mid-upload.
  useEffect(() => {
    if (!busy) return;
    const stop = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', stop);
    return () => window.removeEventListener('beforeunload', stop);
  }, [busy]);

  const pct = progress && progress.total ? Math.round((progress.sent / progress.total) * 100) : 0;
  return (
    <div
      className={`ge-drop${over ? ' over' : ''}`}
      onDragOver={(e) => (e.preventDefault(), setOver(true))}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        void start(e.dataTransfer.files);
      }}
    >
      <input ref={input} type="file" multiple accept={ACCEPT} hidden onChange={(e) => (void start(e.target.files), (e.target.value = ''))} />
      {busy ? (
        <div className="stack" style={{ gap: 8, width: '100%' }}>
          <strong>Uploading {progress!.done} of {total}… {pct}%</strong>
          <div className="gm-bar"><b style={{ width: `${pct}%` }} /></div>
          <span className="faint">{progress!.current.join(', ')}</span>
        </div>
      ) : (
        <>
          <strong>Drop photos and videos here</strong>
          <span className="faint">JPEG, PNG, WebP up to 100 MB · MP4, MOV, WebM up to 5 GB</span>
          <button type="button" className="btn small" onClick={() => input.current?.click()}>Choose files</button>
          {progress && (
            <span className={progress.failed.length ? 'error' : 'faint'}>
              {progress.done - progress.failed.length} uploaded
              {progress.failed.length ? ` · ${progress.failed.length} failed: ${progress.failed.map((f) => `${f.name} (${f.error})`).join('; ')}` : ''}
            </span>
          )}
        </>
      )}
    </div>
  );
}

function PhotosTab({ gallery, items, save, onItems }: { gallery: Gallery; items: GalleryItemView[]; save: (p: UpdateGalleryInput) => Promise<void>; onItems: (fn: (i: GalleryItemView[]) => GalleryItemView[]) => void }) {
  const { api } = useRuntime();
  const [setId, setSetId] = useState(gallery.sets[0]!.id);
  const [error, setError] = useState<string | null>(null);
  const set = gallery.sets.find((s) => s.id === setId) ?? gallery.sets[0]!;
  const shown = items.filter((i) => i.setId === set.id);

  const addSet = async () => {
    const name = prompt('Name the new set (e.g. Ceremony, Reception, Portraits)')?.trim();
    if (!name) return;
    const id = setIdFor(name, gallery.sets);
    await save({ sets: [...gallery.sets, { id, name: name.slice(0, 40) }] });
    setSetId(id);
  };
  const renameSet = async () => {
    const name = prompt('Rename this set', set.name)?.trim();
    if (name) await save({ sets: gallery.sets.map((s) => (s.id === set.id ? { ...s, name: name.slice(0, 40) } : s)) });
  };
  const removeSet = async () => {
    if (!confirm(`Remove the set “${set.name}”? Its ${shown.length} items move to “${gallery.sets.find((s) => s.id !== set.id)!.name}”.`)) return;
    const rest = gallery.sets.filter((s) => s.id !== set.id);
    await save({ sets: rest });
    onItems((all) => all.map((i) => (i.setId === set.id ? { ...i, setId: rest[0]!.id } : i)));
    setSetId(rest[0]!.id);
  };
  const act = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div className="stack">
      <div className="row ge-sets" role="tablist" aria-label="Sets">
        {gallery.sets.map((s) => (
          <button key={s.id} role="tab" aria-selected={s.id === set.id} className={`chip ${s.id === set.id ? 'on' : ''}`} onClick={() => setSetId(s.id)}>
            {s.name} <span style={{ opacity: 0.6 }}>{items.filter((i) => i.setId === s.id).length}</span>
          </button>
        ))}
        <button className="chip" onClick={() => act(addSet)}>+ Add set</button>
        <span style={{ flex: 1 }} />
        <button className="btn small ghost" onClick={() => act(renameSet)}>Rename set</button>
        {gallery.sets.length > 1 && <button className="btn small ghost" onClick={() => act(removeSet)}>Remove set</button>}
      </div>
      <Uploader gallery={gallery} setId={set.id} onItem={(item) => onItems((all) => [...all, item])} />
      <ErrorText error={error} />
      {!shown.length && <p className="muted" style={{ margin: 0 }}>Nothing in “{set.name}” yet.</p>}
      <div className="ge-grid">
        {shown.map((i) => (
          <figure key={i.id} className="ge-item">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={i.thumbUrl} alt={i.filename} loading="lazy" />
            {i.kind === 'video' && <span className="ge-play" aria-label="Video">▶</span>}
            {gallery.coverItemId === i.id && <span className="badge ge-cover">Cover</span>}
            <figcaption>
              <span title={i.filename}>{i.filename}</span>
              <span className="faint">{formatBytes(i.bytes)}</span>
            </figcaption>
            <div className="ge-actions">
              {i.kind === 'photo' && gallery.coverItemId !== i.id && (
                <button className="btn small" onClick={() => act(() => save({ coverItemId: i.id }))}>Make cover</button>
              )}
              {gallery.sets.length > 1 && (
                <select
                  aria-label="Move to set"
                  value={i.setId}
                  onChange={(e) => {
                    const to = e.target.value;
                    void act(async () => {
                      await api.moveGalleryItem(gallery.id, i.id, to);
                      onItems((all) => all.map((x) => (x.id === i.id ? { ...x, setId: to } : x)));
                    });
                  }}
                >
                  {gallery.sets.map((s) => <option key={s.id} value={s.id}>Move to {s.name}</option>)}
                </select>
              )}
              <button
                className="btn small danger"
                onClick={() =>
                  confirm(`Delete ${i.filename}? This can’t be undone.`) &&
                  act(async () => {
                    await api.deleteGalleryItem(gallery.id, i.id);
                    onItems((all) => all.filter((x) => x.id !== i.id));
                  })
                }
              >
                Delete
              </button>
            </div>
          </figure>
        ))}
      </div>
    </div>
  );
}

function SettingsTab({ gallery, save }: { gallery: Gallery; save: (p: UpdateGalleryInput) => Promise<void> }) {
  const { api } = useRuntime();
  const router = useRouter();
  const [f, setF] = useState({
    title: gallery.title,
    clientName: gallery.clientName,
    clientEmail: gallery.clientEmail ?? '',
    eventDate: gallery.eventDate ?? '',
    accessCode: gallery.accessCode ?? '',
    expiresAt: gallery.expiresAt ?? '',
    allowDownloads: gallery.allowDownloads,
  });
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setState('saving');
    setError(null);
    try {
      await save(f);
      setState('saved');
    } catch (err) {
      setError((err as Error).message);
      setState('idle');
    }
  };

  return (
    <div className="stack">
      <form className="card stack" onSubmit={submit} onChange={() => setState('idle')}>
        <h3>Details</h3>
        <label>Gallery title<input required maxLength={80} value={f.title} onChange={set('title')} /></label>
        <div className="row">
          <label style={{ flex: 1, minWidth: 200 }}>Client name<input required maxLength={80} value={f.clientName} onChange={set('clientName')} /></label>
          <label style={{ flex: 1, minWidth: 200 }}>Client email<input type="email" value={f.clientEmail} onChange={set('clientEmail')} /></label>
          <label style={{ width: 180 }}>Event date<input type="date" value={f.eventDate} onChange={set('eventDate')} /></label>
        </div>
        <h3 style={{ marginTop: 8 }}>Access</h3>
        <div className="row">
          <label style={{ flex: 1, minWidth: 200 }}>
            Access code (optional)
            <input value={f.accessCode} onChange={set('accessCode')} placeholder="e.g. KEW2026" pattern="[A-Za-z0-9]{4,20}" title="4 to 20 letters or numbers" />
          </label>
          <label style={{ width: 200 }}>Link expires after<input type="date" value={f.expiresAt} onChange={set('expiresAt')} /></label>
        </div>
        <label className="row" style={{ display: 'flex', color: 'var(--text)', fontSize: 15 }}>
          <input type="checkbox" checked={f.allowDownloads} onChange={set('allowDownloads')} style={{ width: 18, height: 18 }} />
          Let visitors download photos, videos and whole sets
        </label>
        <ErrorText error={error} />
        <button className="btn" style={{ justifySelf: 'start' }} disabled={state === 'saving'}>
          {state === 'saving' ? 'Saving…' : state === 'saved' ? 'Saved' : 'Save settings'}
        </button>
      </form>
      <div className="card stack">
        <h3>Delete gallery</h3>
        <p className="muted" style={{ margin: 0 }}>Removes every photo and video and frees {formatBytes(gallery.bytes)}. The link stops working at once.</p>
        <button
          className="btn danger"
          style={{ justifySelf: 'start' }}
          onClick={async () => {
            if (prompt(`Type DELETE to remove “${gallery.title}” and its ${gallery.itemCount} items for good.`) !== 'DELETE') return;
            await api.deleteGallery(gallery.id);
            router.replace('/galleries/');
          }}
        >
          Delete gallery
        </button>
      </div>
    </div>
  );
}

function ActivityTab({ gallery, items, favourites }: { gallery: Gallery; items: GalleryItemView[]; favourites: { name: string; email: string; itemIds: string[]; updatedAt: string }[] }) {
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  return (
    <div className="stack">
      <div className="ge-kpis">
        <div className="card"><span className="faint">Views</span><strong>{gallery.views}</strong></div>
        <div className="card"><span className="faint">Downloads</span><strong>{gallery.downloads}</strong></div>
        <div className="card"><span className="faint">Items</span><strong>{gallery.itemCount}</strong></div>
        <div className="card"><span className="faint">Size</span><strong>{formatBytes(gallery.bytes)}</strong></div>
      </div>
      <div className="card stack">
        <h3>Favourites</h3>
        {!favourites.length && <p className="muted" style={{ margin: 0 }}>When your client hearts photos, their picks show up here.</p>}
        {favourites.map((f) => {
          const picks = f.itemIds.map((id) => byId.get(id)).filter((x): x is GalleryItemView => !!x);
          return (
            <div key={f.email} className="stack" style={{ gap: 8 }}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <span><strong>{f.name}</strong> <span className="faint">{f.email} · {picks.length} favourites</span></span>
                <button className="btn small ghost" onClick={() => navigator.clipboard.writeText(picks.map((p) => p.filename).join('\n'))}>Copy file names</button>
              </div>
              <div className="ge-favs">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {picks.map((p) => <img key={p.id} src={p.thumbUrl} alt={p.filename} title={p.filename} loading="lazy" />)}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function EditInner() {
  const id = useSearchParams().get('id') ?? '';
  const { api } = useRuntime();
  const { data, error } = useLoad((a) => a.getGallery(id), [id]);
  const [gallery, setGallery] = useState<Gallery | null>(null);
  const [items, setItems] = useState<GalleryItemView[]>([]);
  const [tab, setTab] = useState<'photos' | 'settings' | 'activity'>('photos');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [origin, setOrigin] = useState('');

  useEffect(() => setOrigin(location.origin), []);
  useEffect(() => {
    if (!data) return;
    setGallery(data.gallery);
    setItems(data.items);
  }, [data]);

  if (error) return <main className="wrap stack"><BackLink href="/galleries/">Galleries</BackLink><ErrorText error={error} /></main>;
  if (!gallery || !data) return <main className="wrap muted">Loading gallery…</main>;

  const save = async (patch: UpdateGalleryInput) => {
    setGallery((await api.updateGallery(gallery.id, patch)).gallery);
  };
  const usedNow = data.storage.usedBytes - data.items.reduce((s, i) => s + i.bytes, 0) + items.reduce((s, i) => s + i.bytes, 0);
  const url = galleryLink(origin, gallery.token);

  return (
    <main className="wrap stack">
      <BackLink href="/galleries/">Galleries</BackLink>
      <div className="ge-head">
        <div style={{ minWidth: 0 }}>
          <div className="row" style={{ gap: 10 }}>
            <h2 style={{ margin: 0 }}>{gallery.title}</h2>
            {gallery.published ? <span className="badge ok">Live</span> : <span className="badge plain">Draft</span>}
          </div>
          <div className="faint">{gallery.clientName}{gallery.eventDate ? ` · ${gallery.eventDate}` : ''} · {items.length} items</div>
        </div>
        <button
          className={`btn ${gallery.published ? 'ghost' : 'gold'}`}
          onClick={() => save({ published: !gallery.published }).catch((e: Error) => setSaveError(e.message))}
        >
          {gallery.published ? 'Unpublish' : 'Publish gallery'}
        </button>
      </div>
      <div className="card stack" style={{ gap: 10 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <strong>Live link</strong>
          <span className="faint">
            {gallery.published ? 'Anyone with the link can view' : 'Publish to let your client open it'}
            {gallery.accessCode ? ' · access code on' : ''}
            {gallery.expiresAt ? ` · until ${gallery.expiresAt}` : ''}
          </span>
        </div>
        <CopyLink url={url} />
      </div>
      <ErrorText error={saveError} />
      <div className="row ge-tabs" role="tablist">
        {(['photos', 'settings', 'activity'] as const).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
            {t === 'photos' ? 'Photos & videos' : t === 'settings' ? 'Settings' : 'Activity'}
          </button>
        ))}
      </div>
      {tab === 'photos' && <PhotosTab gallery={gallery} items={items} save={save} onItems={setItems} />}
      {tab === 'settings' && <SettingsTab gallery={gallery} save={save} />}
      {tab === 'activity' && <ActivityTab gallery={gallery} items={items} favourites={data.favourites} />}
      <StorageMeter used={usedNow} quota={data.storage.quotaBytes} />
    </main>
  );
}

export default function EditGalleryPage() {
  return (
    <RequireAuth>
      <Suspense fallback={<main className="wrap muted">Loading gallery…</main>}>
        <EditInner />
      </Suspense>
    </RequireAuth>
  );
}
