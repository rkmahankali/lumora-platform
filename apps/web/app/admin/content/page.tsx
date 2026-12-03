'use client';

import {
  CREW_ROLES,
  DEFAULT_CONTENT,
  MEDIA_TYPES,
  OCCASIONS,
  siteContentSchema,
  type ContentRecord,
  type CrewRole,
  type Occasion,
  type SiteContent,
} from '@lumora/shared';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { ErrorText, RequireAuth } from '@/components/ui';
import { useLoad, useRuntime } from '@/lib/runtime';

type Path = (string | number)[];

function setIn<T>(obj: T, path: Path, value: unknown): T {
  if (!path.length) return value as T;
  const [head, ...rest] = path;
  const copy: any = Array.isArray(obj) ? [...(obj as unknown[])] : { ...(obj as object) };
  copy[head as any] = setIn(copy[head as any], rest, value);
  return copy;
}

/** Text, image and toggle fields bound to one path in the content draft. */
function useField(draft: SiteContent, setDraft: (d: SiteContent) => void) {
  const get = (path: Path) => path.reduce<any>((o, k) => o?.[k as any], draft);
  const set = (path: Path) => (v: unknown) => setDraft(setIn(draft, path, v));
  return { get, set };
}

function ImageField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const { api } = useRuntime();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    setBusy(true);
    setError(null);
    try {
      if (!(MEDIA_TYPES as readonly string[]).includes(file.type)) throw new Error('Use a JPEG, PNG, WebP or AVIF image.');
      const { url, fields, publicUrl } = await api.createMediaUpload(file.name, file.type);
      const form = new FormData();
      Object.entries(fields).forEach(([k, v]) => form.append(k, v));
      form.append('file', file);
      const res = await fetch(url, { method: 'POST', body: form });
      if (!res.ok) throw new Error(`Upload failed (${res.status}). Images must be under 10 MB.`);
      onChange(publicUrl);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="img-field">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {value ? <img src={value} alt="" /> : <div className="img-empty">No image</div>}
      <div className="stack" style={{ gap: 6 }}>
        <label>{label}<input value={value} onChange={(e) => onChange(e.target.value)} placeholder="/images/… or https://…" /></label>
        <label className="btn small ghost" style={{ justifySelf: 'start', cursor: 'pointer' }}>
          {busy ? 'Uploading…' : 'Upload image'}
          <input type="file" accept={MEDIA_TYPES.join(',')} hidden disabled={busy} onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        </label>
        <ErrorText error={error} />
      </div>
    </div>
  );
}

/** The extra photos a section rotates through after its main image. */
function MoreImages({ value, onChange }: { value: string[] | undefined; onChange: (v: string[]) => void }) {
  const list = value ?? [];
  return (
    <div className="stack" style={{ gap: 10 }}>
      <span className="faint">More photos to rotate through, up to 4. They move in a random order after the main image.</span>
      {list.map((src, i) => (
        <div key={i} className="stack" style={{ gap: 4 }}>
          <ImageField label={`Photo ${i + 2}`} value={src} onChange={(v) => onChange(list.map((x, j) => (j === i ? v : x)))} />
          <button type="button" className="chip" style={{ justifySelf: 'start' }} onClick={() => onChange(list.filter((_, j) => j !== i))}>Remove photo {i + 2}</button>
        </div>
      ))}
      {list.length < 4 && (
        <button type="button" className="btn small ghost" style={{ justifySelf: 'start' }} onClick={() => onChange([...list, ''])}>Add a photo</button>
      )}
    </div>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <details className="cms-section" open>
      <summary>
        <strong>{title}</strong>
        {hint && <span className="faint">{hint}</span>}
      </summary>
      <div className="stack">{children}</div>
    </details>
  );
}

function Editor({ live, onPublished }: { live: ContentRecord; onPublished: (r: ContentRecord) => void }) {
  const { api, contentVersion } = useRuntime();
  const [draft, setDraft] = useState<SiteContent>(live.content);
  const [base, setBase] = useState(live.version);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const history = useLoad((a) => a.contentHistory(), [base]);
  const { get, set } = useField(draft, setDraft);

  const dirty = JSON.stringify(draft) !== JSON.stringify(live.content);
  const validation = useMemo(() => siteContentSchema.safeParse(draft), [draft]);
  const problems = validation.success ? [] : validation.error.issues.slice(0, 4).map((i) => `${i.path.join(' › ')}: ${i.message}`);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => dirty && e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  async function publish() {
    setBusy(true);
    setError(null);
    setMsg(null);
    try {
      const rec = await api.publishContent(draft, base);
      setBase(rec.version);
      onPublished(rec);
      setMsg(`Published version ${rec.version}. Open pages and the app update within about 20 seconds.`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function loadVersion(v: number) {
    const rec = await api.contentVersion(v);
    setDraft(rec.content);
    setMsg(`Loaded version ${v} into the editor. Publish to roll back to it.`);
  }

  const text = (path: Path, label: string, opts: { area?: boolean; max?: number } = {}) => (
    <label>
      {label}
      {opts.area ? (
        <textarea value={get(path) ?? ''} maxLength={opts.max} onChange={(e) => set(path)(e.target.value)} />
      ) : (
        <input value={get(path) ?? ''} maxLength={opts.max} onChange={(e) => set(path)(e.target.value)} />
      )}
    </label>
  );
  const toggle = (path: Path, label: string) => (
    <label className="toggle">
      <input type="checkbox" checked={!!get(path)} onChange={(e) => set(path)(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
  const percent = (path: Path, label: string) => (
    <label>
      {label}
      <input type="number" min={0} max={50} step={1} value={Math.round((get(path) ?? 0) * 100)} onChange={(e) => set(path)(Number(e.target.value) / 100)} />
    </label>
  );
  const move = <T,>(list: T[], i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= list.length) return list;
    const copy = [...list];
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
    return copy;
  };

  return (
    <div className="cms">
      <div className="cms-main stack">
        <Section title="Announcement bar" hint="The thin strip above every page">
          {toggle(['announcement', 'enabled'], 'Show the announcement')}
          {text(['announcement', 'text'], 'Message', { max: 140 })}
          <div className="row">
            <div style={{ flex: 1 }}>{text(['announcement', 'linkLabel'], 'Link label', { max: 40 })}</div>
            <div style={{ flex: 1 }}>{text(['announcement', 'href'], 'Link (e.g. /creators/)', { max: 200 })}</div>
          </div>
        </Section>

        <Section title="Home hero" hint="Web home page and app home">
          {text(['hero', 'eyebrow'], 'Small line above the headline', { max: 60 })}
          {text(['hero', 'headline'], 'Headline (the last word is set in italic)', { max: 90 })}
          {text(['hero', 'subhead'], 'Supporting text', { area: true, max: 240 })}
          {text(['hero', 'ctaLabel'], 'Button label', { max: 40 })}
          <ImageField label="Hero image" value={draft.hero.image} onChange={set(['hero', 'image'])} />
          <MoreImages value={draft.hero.images} onChange={set(['hero', 'images'])} />
        </Section>

        <Section title="Offers" hint="Changes the price clients pay on new bookings">
          <div className="row">
            {toggle(['offers', 'firstBooking', 'enabled'], 'First-booking offer')}
            <div style={{ width: 160 }}>{percent(['offers', 'firstBooking', 'rate'], 'Discount %')}</div>
            <label style={{ width: 160 }}>
              Cap (£)
              <input type="number" min={0} max={1000} value={draft.offers.firstBooking.capPence / 100} onChange={(e) => set(['offers', 'firstBooking', 'capPence'])(Math.round(Number(e.target.value) * 100))} />
            </label>
          </div>
          <div className="row">
            {toggle(['offers', 'crew', 'enabled'], 'Crew offer')}
            <div style={{ width: 160 }}>{percent(['offers', 'crew', 'rate'], 'Discount %')}</div>
            <label style={{ width: 160 }}>
              Minimum crew
              <input type="number" min={2} max={5} value={draft.offers.crew.minCrew} onChange={(e) => set(['offers', 'crew', 'minCrew'])(Number(e.target.value))} />
            </label>
          </div>
        </Section>

        <Section title="Explore cards" hint="“What are you capturing?” — drag order with the arrows">
          {draft.explore.map((e, i) => (
            <div key={i} className="cms-item">
              <div className="row" style={{ justifyContent: 'space-between' }}>
                {toggle(['explore', i, 'enabled'], `Card ${i + 1}`)}
                <div className="row">
                  <button className="chip" onClick={() => setDraft({ ...draft, explore: move(draft.explore, i, -1) })} aria-label="Move up">↑</button>
                  <button className="chip" onClick={() => setDraft({ ...draft, explore: move(draft.explore, i, 1) })} aria-label="Move down">↓</button>
                  <button className="chip" onClick={() => setDraft({ ...draft, explore: draft.explore.filter((_, j) => j !== i) })}>Remove</button>
                </div>
              </div>
              <div className="row">
                <div style={{ flex: 2 }}>{text(['explore', i, 'title'], 'Title', { max: 60 })}</div>
                <label style={{ flex: 1 }}>Occasion
                  <select value={e.occasion} onChange={(ev) => set(['explore', i, 'occasion'])(ev.target.value as Occasion)}>
                    {Object.entries(OCCASIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </label>
                <label style={{ flex: 1 }}>Search role
                  <select value={e.role} onChange={(ev) => set(['explore', i, 'role'])(ev.target.value as CrewRole)}>
                    {Object.entries(CREW_ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </label>
              </div>
              {text(['explore', i, 'blurb'], 'Short description', { max: 160 })}
              <ImageField label="Image" value={e.image} onChange={set(['explore', i, 'image'])} />
              <MoreImages value={e.images} onChange={set(['explore', i, 'images'])} />
            </div>
          ))}
          <button className="btn small ghost" style={{ justifySelf: 'start' }} disabled={draft.explore.length >= 16} onClick={() => setDraft({ ...draft, explore: [...draft.explore, { ...DEFAULT_CONTENT.explore[0]!, title: 'New card' }] })}>
            Add card
          </button>
        </Section>

        <Section title="Rate cards" hint="Prices are calculated from live creator rates and offers">
          {draft.rateCards.map((r, i) => (
            <div key={i} className="cms-item">
              <div className="row" style={{ justifyContent: 'space-between' }}>
                {toggle(['rateCards', i, 'enabled'], `Card ${i + 1}`)}
                <div className="row">
                  <button className="chip" onClick={() => setDraft({ ...draft, rateCards: move(draft.rateCards, i, -1) })} aria-label="Move up">↑</button>
                  <button className="chip" onClick={() => setDraft({ ...draft, rateCards: move(draft.rateCards, i, 1) })} aria-label="Move down">↓</button>
                </div>
              </div>
              <div className="row">
                <div style={{ flex: 2 }}>{text(['rateCards', i, 'name'], 'Package name', { max: 60 })}</div>
                <label style={{ flex: 1 }}>Creator
                  <select value={r.role} onChange={(ev) => set(['rateCards', i, 'role'])(ev.target.value as CrewRole)}>
                    {Object.entries(CREW_ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </label>
                <label style={{ width: 110 }}>Hours
                  <input type="number" min={1} max={12} value={r.hours} onChange={(ev) => set(['rateCards', i, 'hours'])(Number(ev.target.value))} />
                </label>
              </div>
              <label>
                What&apos;s included (one per line)
                <textarea value={r.includes.join('\n')} onChange={(ev) => set(['rateCards', i, 'includes'])(ev.target.value.split('\n').slice(0, 5))} />
              </label>
              <ImageField label="Image" value={r.image} onChange={set(['rateCards', i, 'image'])} />
            </div>
          ))}
        </Section>

        <Section title="Dronography" hint="Drone camera preview on the home page">
          {toggle(['drone', 'enabled'], 'Show the drone section')}
          {text(['drone', 'eyebrow'], 'Small line above the headline', { max: 60 })}
          {text(['drone', 'headline'], 'Headline (the last word is set in italic)', { max: 90 })}
          {text(['drone', 'subhead'], 'Supporting text', { area: true, max: 240 })}
          {text(['drone', 'ctaLabel'], 'Button label', { max: 40 })}
          <ImageField label="Aerial photo 1" value={draft.drone.image} onChange={set(['drone', 'image'])} />
          <MoreImages value={draft.drone.images} onChange={set(['drone', 'images'])} />
        </Section>

        <Section title="Creators band" hint="Polaroid pile on the home page">
          {text(['creators', 'headline'], 'Headline', { max: 90 })}
          {text(['creators', 'subhead'], 'Supporting text', { area: true, max: 240 })}
          {text(['creators', 'ctaLabel'], 'Button label', { max: 40 })}
          <ImageField label="Main photo" value={draft.creators.image} onChange={set(['creators', 'image'])} />
          <MoreImages value={draft.creators.images} onChange={set(['creators', 'images'])} />
        </Section>

        <Section title="Mobile app" hint="Promo card on the app home">
          {text(['app', 'promoTitle'], 'Promo title', { max: 60 })}
          {text(['app', 'promoBody'], 'Promo text', { max: 140 })}
        </Section>
      </div>

      <aside className="cms-side">
        <div className="card stack">
          <strong>Publishing</strong>
          <span className="faint">Live version {base}{contentVersion !== base ? ` · this browser shows ${contentVersion}` : ''}</span>
          {problems.map((p) => <span key={p} className="error">{p}</span>)}
          <button className="btn" disabled={busy || !dirty || !validation.success} onClick={publish}>{busy ? 'Publishing…' : dirty ? 'Publish changes' : 'No changes'}</button>
          <button className="btn small ghost" disabled={!dirty} onClick={() => setDraft(live.content)}>Discard changes</button>
          <button className="btn small ghost" onClick={() => setDraft(DEFAULT_CONTENT)}>Load defaults</button>
          <ErrorText error={error} />
          {msg && <span className="notice">{msg}</span>}
          <div className="row">
            <Link className="link-muted" href="/" target="_blank">Open website ↗</Link>
            <Link className="link-muted" href="/earn/" target="_blank">Creators page ↗</Link>
          </div>
        </div>
        <div className="card stack">
          <strong>History</strong>
          {history.data?.versions.length ? (
            history.data.versions.map((v) => (
              <div key={v.version} className="row" style={{ justifyContent: 'space-between' }}>
                <span className="faint">v{v.version} · {new Date(v.updatedAt).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' })}<br />{v.updatedBy}</span>
                <button className="btn small ghost" onClick={() => loadVersion(v.version)}>Load</button>
              </div>
            ))
          ) : (
            <span className="faint">Nothing published yet. The site is showing the built-in defaults.</span>
          )}
        </div>
      </aside>
    </div>
  );
}

function ContentAdmin() {
  const me = useLoad((a) => a.me(), []);
  const live = useLoad((a) => a.getContent(), []);
  const [record, setRecord] = useState<ContentRecord | null>(null);
  useEffect(() => {
    if (live.data) setRecord(live.data);
  }, [live.data]);

  if (me.data && !me.data.isAdmin) {
    return <main className="wrap"><h2>Admins only</h2><p className="muted">Ask an existing admin to add you to the admins group.</p></main>;
  }
  return (
    <main className="wrap stack">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div>
          <span className="eyebrow">Admin</span>
          <h2 style={{ margin: 0 }}>Website and app content</h2>
        </div>
        <Link className="btn small ghost" href="/admin/verifications/">Creator verifications</Link>
      </div>
      <ErrorText error={me.error ?? live.error} />
      {record && <Editor key={record.version} live={record} onPublished={setRecord} />}
    </main>
  );
}

export default function ContentAdminPage() {
  return <RequireAuth><ContentAdmin /></RequireAuth>;
}
