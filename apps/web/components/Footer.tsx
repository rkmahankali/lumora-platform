import Link from 'next/link';

const COLUMNS: [string, [string, string][]][] = [
  ['Book', [['Find creators', '/creators/'], ['Weddings', '/creators/?occasion=wedding&role=photographer'], ['Portraits', '/creators/?occasion=portraits&role=photographer'], ['Drone', '/creators/?role=drone'], ['Event services', '/services/']]],
  ['Earn', [['Become a creator', '/join/'], ['Creator benefits', '/earn/'], ['Fees', '/earn/#calculator']]],
  ['Business', [['Restaurants', '/creators/?occasion=food'], ['Property', '/creators/?occasion=real-estate'], ['E-commerce', '/creators/?occasion=product']]],
  ['Account', [['Log in', '/signin/'], ['Your bookings', '/bookings/'], ['Settings', '/account/']]],
];

export function Footer() {
  return (
    <footer className="footer">
      <div className="wrap">
        <Link className="logo" href="/">Lumora</Link>
        <div className="footer-cols">
          {COLUMNS.map(([title, links]) => (
            <div key={title}>
              <strong>{title}</strong>
              {links.map(([label, href]) => (
                <Link key={label} href={href}>{label}</Link>
              ))}
            </div>
          ))}
        </div>
        <p className="footer-legal">© 2026 Lumora · Where every moment finds its glory.</p>
      </div>
    </footer>
  );
}
