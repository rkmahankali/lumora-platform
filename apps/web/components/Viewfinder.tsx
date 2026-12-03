import { Icon } from './icons';

/**
 * Hero visual: the shot seen through a camera viewfinder, with a live "creator arriving"
 * card. The image comes from admin-editable content.
 */
export function Viewfinder({ image }: { image: string }) {
  return (
    <figure className="vf" aria-label="A booked photographer, Sophie, arriving in 6 minutes">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={image} alt="" />
      <span className="vf-corner tl" /><span className="vf-corner tr" /><span className="vf-corner bl" /><span className="vf-corner br" />
      <span className="vf-focus" />
      <div className="vf-hud top">
        <span><i className="rec" /> REC</span>
        <span>LUMORA · 24A</span>
      </div>
      <div className="vf-hud bottom">
        <span>f/1.8</span><span>1/250</span><span>ISO 200</span><span className="vf-meter">−2 · · ◆ · · +2</span>
      </div>
      <figcaption className="vf-card">
        <div className="avatar" style={{ background: '#1a0d26', boxShadow: 'inset 0 0 0 2px var(--gold)', width: 44, height: 44 }}>SC</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <strong>Sophie is 6 min away</strong>
          <div className="faint">Wedding photographer · <Icon name="star" size={12} style={{ verticalAlign: -1 }} /> 4.9 · arriving 13:52</div>
        </div>
        <span className="vf-live">LIVE</span>
      </figcaption>
    </figure>
  );
}
