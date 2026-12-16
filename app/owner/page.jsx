import Script from 'next/script';

export const metadata = { title: 'Owner dashboard | Raaf’s Cuts', robots: { index: false, follow: false } };

export default function Owner() {
  return (
    <>
      <header className="header"><div className="shell nav"><a className="brand" href="/">Raaf’s Cuts<span>Mobile barber</span></a><a href="/">Back to website</a></div></header>
        <main className="shell owner">
          <h1>Owner dashboard</h1>
          <p>Review requests, record confirmed visit times and see which services each customer received.</p>
          <form className="form-grid owner-controls" id="filters">
            <label>Find a customer<input name="search" type="search" placeholder="Name or phone number" maxLength="100" /></label>
            <label>Appointment status<select name="status"><option value="">All statuses</option><option>Requested</option><option>Confirmed</option><option>Completed</option><option>Cancelled</option></select></label>
            <button type="submit" className="button small">Search appointments</button>
          </form>
          <p id="owner-message" role="status"></p>
          <div id="visits" className="owner-list"></div>
          <div className="actions"><button className="button small outline" id="previous" hidden>Previous page</button><button className="button small outline" id="next" hidden>Next page</button></div>
        </main>
        <article id="visit" className="visit" hidden>
            <h3 data-name></h3><p data-booking></p><p data-window></p><p data-appointment></p>
            <p data-address></p><p><a data-phone></a></p><p data-notes></p>
            <form>
              <label>Status<select name="status" required><option>Requested</option><option>Confirmed</option><option>Completed</option><option>Cancelled</option></select></label>
              <label data-schedule>Confirmed date and time<input type="datetime-local" name="scheduledAt" /></label>
              <label data-completed>Service provided<select name="completedService"><option value="haircut">Haircut</option><option value="haircut-beard">Haircut &amp; Beard</option><option value="beard">Beard Trim</option></select></label>
              <button type="submit" className="button small">Save changes</button>
            </form>
            <p data-feedback role="status"></p>
            <details className="history"><summary>Completed service history</summary><ul></ul><p data-empty hidden>No completed visits on record.</p></details>
          </article>
      <Script src="/owner.js?v=3" strategy="afterInteractive" type="module" />
    </>
  );
}
