import Script from 'next/script';
import { hours, services } from '../lib/business';

const business = {
  '@context': 'https://schema.org',
  '@type': 'LocalBusiness',
  name: 'Raaf’s Cuts',
  description: 'Mobile barber for at-home haircuts and beard trims in Edmonton, Alberta.',
  telephone: '+17809019095',
  areaServed: { '@type': 'City', name: 'Edmonton' },
  openingHoursSpecification: {
    '@type': 'OpeningHoursSpecification', dayOfWeek: hours.days, opens: hours.opens, closes: hours.closes,
  },
  hasOfferCatalog: {
    '@type': 'OfferCatalog',
    name: 'Mobile barber services',
    itemListElement: services.map(({ name }) => ({
      '@type': 'Offer', itemOffered: { '@type': 'Service', name },
    })),
  },
};

function Brand() {
  return <a className="brand" href="/">Raaf’s Cuts <span>Mobile barber</span></a>;
}

export default function Home() {
  return (
    <div className="site">
      <a className="skip" href="#main">Skip to content</a>
      <header className="header">
        <div className="shell nav">
          <Brand />
          <nav aria-label="Main navigation">
            <a className="nav-link" href="#services">Services</a>
            <a className="button small outline" href="#my-requests">My requests</a>
            <a className="button small outline" href="#book" data-book-form>Get a quote</a>
          </nav>
        </div>
      </header>
      <main id="main">
        <div className="shell booking-home">
          <section className="hero" aria-labelledby="headline">
            <div className="hero-copy">
              <p className="eyebrow">Edmonton, Alberta</p>
              <h1 id="headline">Raaf’s<br />Cuts</h1>
              <p className="intro">Haircuts and beard trims at your home or seniors’ residence in Edmonton.</p>
              <div className="actions">
                <a className="button" href="#book" data-book-form>Request a quote</a>
              </div>
              <a className="hero-phone text-link" href="tel:+17809019095">Call 780-901-9095</a>
            </div>
          </section>

          <section className="menu-section" id="services" aria-labelledby="services-title">
            <div className="menu-heading">
              <h2 id="services-title">Choose a service</h2>
            </div>
            <ul className="service-list">
              {services.map(service => (
                <li key={service.id}>
                  <a className="service-row" href="#book" data-service={service.id} aria-label={'Request a quote for ' + service.name}>
                    <div><h3>{service.name}</h3><p>{service.description}</p><p className="service-duration">About {service.minutes} min</p></div>
                    <span className="service-arrow" aria-hidden="true">→</span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <section className="shell steps" aria-labelledby="steps-title">
          <h2 id="steps-title">How it works</h2>
          <ol><li>Choose your service</li><li>Share your location</li><li>Get a quote from Raaf</li></ol>
        </section>

        <section className="book-section" id="book" aria-labelledby="booking-title">
          <div className="shell booking">
            <div className="booking-copy">
              <h2 id="booking-title">Request a quote</h2>
              <p className="intro">Tell Raaf which service you’d like and where to go. He’ll send you a quote by text or call you. If it works for you, you’ll arrange a time together.</p>
              <p>Monday–Saturday, 9 a.m.–6 p.m. Edmonton time</p>
              <a className="text-link" href="tel:+17809019095">Prefer to call? 780-901-9095</a>
            </div>
            <div>
            <form id="booking" className="form-card">
              <fieldset>
                <legend>Choose a service</legend>
                <div className="choices">
                  {services.map(service => (
                    <label key={service.id}>
                      <input type="radio" name="service" value={service.id} data-name={service.name} required defaultChecked={service.id === 'haircut'} />
                      <span>{service.name}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className="form-grid">
                <label>Your name<input type="text" name="name" autoComplete="name" maxLength="100" required /></label>
                <label>Phone<input type="tel" name="phone" autoComplete="tel" maxLength="30" required /></label>
              </div>
              <label>Service location<input name="address" autoComplete="street-address" minLength="5" maxLength="240" placeholder="Street address and city, or neighbourhood and city" required /></label>
              <label>Notes <span className="optional">(optional)</span><textarea name="notes" maxLength="400" rows="2" placeholder="Parking or building access" /></label>
              <div hidden><label>Leave this blank<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
              <label className="sms-opt-in"><input type="checkbox" name="smsConsent" value="yes" /> Text me my quote and appointment updates (optional)</label>
              <div className="form-actions">
                <button type="submit" className="button">Request my quote</button>
              </div>
              <p className="field-help">Raaf uses your contact details and location to prepare your quote and arrange your visit.</p>
              <p className="booking-error" id="booking-message" role="alert" hidden />
            </form>
            <section className="form-card booking-receipt" id="booking-receipt" aria-labelledby="receipt-title" hidden>
              <h3 id="receipt-title" tabIndex={-1}>Quote request sent</h3>
              <p id="receipt-next-step">Raaf will contact you with your quote.</p>
              <div className="booking-summary">
                <strong id="receipt-service" />
                <span id="receipt-reference" />
              </div>
              <div className="form-actions">
                <a className="button" href="#my-requests">My requests</a>
                <button type="button" className="button outline" id="book-again">Request another quote</button>
              </div>
            </section>
            </div>
          </div>
        </section>
        <section className="shell requests-section" id="my-requests" aria-labelledby="requests-title">
          <h2 id="requests-title">My requests</h2>
          <p id="requests-empty">Your quote request receipts will appear here.</p>
          <ul id="request-receipts" className="receipt-list" />
          <p className="field-help" id="receipts-help" hidden>Request receipts are saved on this device.</p>
        </section>
        <section className="shell about-section" aria-labelledby="about-title">
          <div className="about-heading">
            <p className="eyebrow">About Raaf</p>
            <h2 id="about-title">Professional barbering at your door</h2>
          </div>
          <div className="about-copy">
            <p className="intro">I’m Raaf, an Edmonton barber with <strong>10 years of professional experience.</strong> I bring that experience and my tools to your home, seniors’ residence, or another location that works for you.</p>
            <p>Arrange a visit for yourself or someone you care for.</p>
            <div className="actions">
              <a className="button small" href="#book" data-book-form>Request a quote</a>
              <a className="text-link" href="tel:+17809019095">Call 780-901-9095</a>
            </div>
          </div>
        </section>
        <section className="shell faq-section" aria-labelledby="faq-title">
          <h2 id="faq-title">Before your visit</h2>
          <details><summary>What does Raaf bring?</summary><p>Raaf brings his haircut and beard-trimming tools. Mention any special setup or access instructions in your request.</p></details>
          <details><summary>How do I change or cancel a visit?</summary><p>Call <a href="tel:+17809019095">780-901-9095</a> as soon as you know your plans have changed.</p></details>
          <details><summary>Can I book for someone in a seniors’ residence?</summary><p>Yes. Include the residence name and any visitor instructions when you request your quote.</p></details>
          <details><summary>Which areas do you cover?</summary><p>Raaf visits addresses in Edmonton. Call to check whether a location outside Edmonton can be arranged.</p></details>
        </section>
      </main>
      <footer>
        <div className="shell footer">
          <Brand />
          <a href="tel:+17809019095">Call 780-901-9095</a>
        </div>
      </footer>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(business).replace(/</g, '\\u003c') }} />
      <Script src="/booking.js?v=7" strategy="afterInteractive" type="module" />
    </div>
  );
}
