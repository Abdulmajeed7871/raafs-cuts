import Script from 'next/script';

const services = [
  { id: 'haircut', name: 'Haircut', price: 100, description: 'A cut tailored to your style.', icon: 'scissors' },
  { id: 'haircut-beard', name: 'Haircut & Beard', price: 150, description: 'A cut and beard trim in one visit.', icon: 'combo' },
  { id: 'beard', name: 'Beard Trim', price: 50, description: 'A tidy trim and a clean outline.', icon: 'beard' },
];

const business = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: 'Raaf’s Cuts',
  description: 'Mobile barber for at-home haircuts and beard trims in Edmonton, Alberta.',
  telephone: '+17809019095',
  areaServed: { '@type': 'City', name: 'Edmonton' },
  hasOfferCatalog: {
    '@type': 'OfferCatalog',
    name: 'Mobile barber services',
    itemListElement: services.map(({ name, price }) => ({
      '@type': 'Offer', price, priceCurrency: 'CAD', itemOffered: { '@type': 'Service', name },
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
            <button type="button" className="nav-cart" id="open-cart" aria-haspopup="dialog">Cart<span id="cart-count" hidden /></button>
            <a className="button small outline" href="#book" data-book-form>Book a visit</a>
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
                <a className="button" href="#book" data-book-form>Book a home visit</a>
              </div>
            </div>
            <div className="hero-media" aria-hidden="true">
              <img src="/barber-tools.png" alt="" fetchPriority="high" width="1254" height="1254" />
            </div>
            <a className="hero-phone text-link" href="tel:+17809019095">Call 780-901-9095</a>
          </section>

          <section className="menu-section" id="services" aria-labelledby="services-title">
            <div className="menu-heading">
              <h2 id="services-title">Choose a service</h2>
              <p className="menu-caption">Prices in CAD</p>
            </div>
            <ul className="service-list">
              {services.map(service => (
                <li key={service.id}>
                  <a className="service-row" href="#book" data-service={service.id} aria-label={'Book ' + service.name + ', $' + service.price + ' CAD'}>
                    <span className={'service-art ' + service.icon} aria-hidden="true">
                      {service.icon === 'beard' ? <span /> : '✂'}
                    </span>
                    <div><h3>{service.name}</h3><p>{service.description}</p></div>
                    <strong>{'$'}{service.price}</strong>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <section className="book-section" id="book" aria-labelledby="booking-title">
          <div className="shell booking">
            <div className="booking-copy">
              <h2 id="booking-title">Book a home visit</h2>
              <p className="intro">Choose a date and exact time. Raf will call to confirm.</p>
              <a className="text-link" href="tel:+17809019095">Prefer to call? 780-901-9095</a>
            </div>
            <div>
            <form id="booking" className="form-card">
              <fieldset>
                <legend>Choose a service</legend>
                <div className="choices">
                  {services.map(service => (
                    <label key={service.id}>
                      <input type="radio" name="service" value={service.id} data-name={service.name} data-price={service.price} required defaultChecked={service.id === 'haircut'} />
                      <span>{service.name} <strong>{'$'}{service.price}</strong></span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className="form-grid">
                <label>Date<input type="date" name="date" required aria-describedby="time-help" /></label>
                <label>Time<input type="time" name="time" required aria-describedby="time-help" /></label>
              </div>
              <p className="field-help" id="time-help">Edmonton time</p>
              <div className="form-grid">
                <label>Username<input type="text" name="name" autoComplete="nickname" maxLength="100" required /></label>
                <label>Phone<input type="tel" name="phone" autoComplete="tel" maxLength="30" required /></label>
              </div>
              <label>Address<input name="address" autoComplete="street-address" minLength="5" maxLength="240" placeholder="Street, unit and city" required /></label>
              <label>Notes <span className="optional">(optional)</span><textarea name="notes" maxLength="400" rows="2" placeholder="Parking or building access" /></label>
              <p className="booking-summary" id="booking-summary" aria-live="polite">{services[0].name + ' · $' + services[0].price + ' CAD'}</p>
              <div className="form-actions">
                <button type="submit" className="button">Send request</button>
                <button type="button" className="button outline" id="save-service">Save to cart</button>
              </div>
              <p className="booking-error" id="booking-message" role="alert" hidden />
            </form>
            <section className="form-card booking-receipt" id="booking-receipt" aria-labelledby="receipt-title" hidden>
              <h3 id="receipt-title" tabIndex={-1}>Request sent</h3>
              <p>Raf will call to confirm your appointment.</p>
              <div className="booking-summary">
                <strong id="receipt-service" />
                <span id="receipt-date" />
                <span id="receipt-reference" />
              </div>
              <div className="form-actions">
                <button type="button" className="button" id="view-receipt" aria-haspopup="dialog">Open cart</button>
                <button type="button" className="button outline" id="book-again">Book another visit</button>
              </div>
            </section>
            </div>
          </div>
        </section>
      </main>
      <footer>
        <div className="shell footer">
          <Brand />
          <a href="tel:+17809019095">Call 780-901-9095</a>
          <a href="/owner">Owner dashboard</a>
        </div>
      </footer>
      <dialog className="cart-panel" id="cart" aria-labelledby="cart-title">
        <div className="cart-header">
          <h2 id="cart-title">Booking cart</h2>
          <button type="button" className="button small outline" id="close-cart">Close</button>
        </div>
        <section aria-labelledby="saved-title">
          <h3 id="saved-title">Saved service</h3>
          <p id="saved-empty">Your cart is empty. Choose a service to get started.</p>
          <div id="saved-item" hidden>
            <p id="saved-service-name" />
            <div className="form-actions">
              <a href="#book" className="button small" id="continue-booking">Continue booking</a>
              <button type="button" className="button small outline" id="remove-service">Remove</button>
            </div>
          </div>
        </section>
        <section aria-labelledby="sent-title">
          <h3 id="sent-title">Requests you’ve sent</h3>
          <p id="requests-empty">Your booking receipts will appear here.</p>
          <ul id="request-receipts" className="receipt-list" />
          <p className="field-help" id="receipts-help" hidden>Receipts are saved on this device. Raf will call to confirm each visit.</p>
        </section>
      </dialog>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(business).replace(/</g, '\\u003c') }} />
      <Script src="/booking.js?v=5" strategy="afterInteractive" type="module" />
    </div>
  );
}
