import Script from 'next/script';

export const metadata = { title: 'Owner dashboard | Raaf’s Cuts', robots: { index: false, follow: false } };

export default function Owner() {
  return (
    <>
      <header className="header"><div className="shell nav"><a className="brand" href="/">Raaf’s Cuts<span>Mobile barber</span></a><a href="/">Back to website</a></div></header>
        <main className="shell owner">
          <h1>Owner dashboard</h1>
          <p>Send quotes, confirm visit times after customers agree, and review completed services.</p>
          <form className="form-grid owner-controls" id="filters">
            <label>Find a customer<input name="search" type="search" placeholder="Name or phone number" maxLength="100" /></label>
            <label>View<select name="view"><option value="action">Needs action</option><option value="today">Today</option><option value="all">All appointments</option></select></label>
            <label>Appointment status<select name="status"><option value="">All statuses</option><option>Requested</option><option>Confirmed</option><option>Completed</option><option>Cancelled</option></select></label>
            <button type="submit" className="button small">Search appointments</button>
          </form>
          <p id="owner-message" role="status"></p>
          <div id="visits" className="owner-list"></div>
          <div className="actions"><button className="button small outline" id="previous" hidden>Previous page</button><button className="button small outline" id="next" hidden>Next page</button></div>
        </main>
        <template id="visit" dangerouslySetInnerHTML={{ __html: `
          <article class="visit">
            <h3 data-name></h3><p data-booking></p><p data-window></p><p data-appointment></p>
            <p><a data-address target="_blank" rel="noopener noreferrer"></a></p><p><a data-phone></a></p><p data-notes></p>
            <p data-sms></p>
            <form data-quote-form hidden>
              <label>Quote in CAD<input name="amount" type="number" min="0.01" max="999999.99" step="0.01" inputmode="decimal" required /></label>
              <button type="submit" value="text" class="button small" data-text-quote>Text quote</button>
              <button type="submit" value="record" class="button small outline">Record quote shared by phone</button>
              <p class="field-help" data-quote-help></p>
            </form>
            <form data-visit-form>
              <label>Status<select name="status" required><option>Requested</option><option>Confirmed</option><option>Completed</option><option>Cancelled</option></select></label>
              <label data-schedule>Confirmed date and time<input type="datetime-local" name="scheduledAt" step="1800" /></label>
              <label data-visit-address>Confirmed visit address<input name="visitAddress" maxlength="240" /></label>
              <label data-completed>Service provided<select name="completedService"><option value="haircut">Haircut</option><option value="haircut-beard">Haircut &amp; Beard</option><option value="beard">Beard Trim</option></select></label>
              <label>Private note or cancellation reason<textarea name="ownerNote" maxlength="400" rows="2"></textarea></label>
              <button type="submit" class="button small">Save changes</button>
            </form>
            <p data-feedback role="status"></p>
            <details class="history"><summary>Completed service history</summary><ul></ul><p data-empty hidden>No completed visits on record.</p></details>
          </article>` }} />
      <Script src="/owner.js?v=5" strategy="afterInteractive" type="module" />
    </>
  );
}
