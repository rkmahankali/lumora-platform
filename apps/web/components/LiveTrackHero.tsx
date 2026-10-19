import { Icon } from './icons';

/**
 * The hero visual: a live "your creator is on the way" card, drawn in SVG so it ships
 * with the static HTML (no image download) and themes with light/dark mode.
 */
export function LiveTrackHero() {
  return (
    <div className="track" aria-label="A booked photographer, Sophie, arriving in 6 minutes on a live map">
      <svg className="track-map" viewBox="0 0 480 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect width="480" height="400" className="m-land" />
        <rect x="300" y="40" width="150" height="110" rx="10" className="m-park" />
        <rect x="30" y="250" width="120" height="120" rx="10" className="m-park" />
        <path d="M0 120 H480 M0 300 H480 M120 0 V400 M260 0 V400 M390 0 V400 M0 40 L200 400" className="m-road" />
        <path d="M0 210 H480 M330 0 V400" className="m-road m-road-major" />
        <path d="M90 330 C 130 300, 150 230, 200 212 S 300 210, 330 170 S 340 110, 372 92" className="m-route" />
        <circle cx="372" cy="92" r="16" className="m-dest-halo" />
        <circle cx="372" cy="92" r="7" className="m-dest" />
        <g className="m-car">
          <circle cx="200" cy="212" r="22" className="m-car-halo" />
          <circle cx="200" cy="212" r="10" className="m-car-dot" />
        </g>
      </svg>
      <div className="track-eta">
        <span className="track-eta-num">6</span>
        <span>min away</span>
      </div>
      <div className="track-card">
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <div className="avatar" style={{ background: '#1a0d26', boxShadow: 'inset 0 0 0 2px #E9B84A' }}>SC</div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <strong>Sophie Clarke</strong>
            <div className="faint">Wedding photographer · <Icon name="star" size={12} style={{ verticalAlign: -1 }} /> 4.9</div>
          </div>
          <span className="pill-dark">
            <Icon name="chat" size={16} />
          </span>
        </div>
        <div className="track-steps">
          {['Booked', 'En route', 'Shooting', 'Editing', 'Delivered'].map((s, i) => (
            <span key={s} className={i <= 1 ? 'on' : ''}>{s}</span>
          ))}
        </div>
      </div>
    </div>
  );
}
