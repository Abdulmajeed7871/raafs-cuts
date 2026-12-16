import '../public/style.css';

const title = 'Mobile Barber in Edmonton | At-Home Haircuts | Raaf’s Cuts';
const description = 'Haircuts and beard trims at your home or seniors’ residence in Edmonton. Request a quote from Raaf’s Cuts or call 780-901-9095.';

export const metadata = {
  title,
  description,
  openGraph: { title, description, type: 'website', locale: 'en_CA', siteName: 'Raaf’s Cuts' },
};

export const viewport = { themeColor: '#372017' };

export default function Layout({ children }) {
  return <html lang="en-CA"><body>{children}</body></html>;
}
