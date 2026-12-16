const form = document.getElementById('booking');
const message = document.getElementById('booking-message');
const receiptPanel = document.getElementById('booking-receipt');
const submit = form.querySelector('button[type=submit]');
const requests = document.getElementById('request-receipts');
const storageKey = 'raafs-cuts-requests';
const radios = form.elements.service;
const services = new Map(Array.from(radios, input => [input.value, input.dataset]));
const bookingDate = new Intl.DateTimeFormat('en-CA', { dateStyle: 'medium', timeZone: 'UTC' });
const bookingTime = new Intl.DateTimeFormat('en-CA', { timeStyle: 'short', timeZone: 'UTC' });
const exactTime = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
let receipts = [];

function dateLabel({ date, time, window }) {
  const label = bookingDate.format(new Date(date + 'T00:00:00Z'));
  return time ? label + ' at ' + bookingTime.format(new Date(date + 'T' + time + 'Z')) + ' Edmonton time' : label + ' · ' + window;
}

function showForm(service = radios.value) {
  radios.value = service;
  receiptPanel.hidden = true;
  form.hidden = false;
}

try {
  const oldState = JSON.parse(localStorage.getItem('rafs-cuts-booking-cart'));
  const stored = JSON.parse(localStorage.getItem(storageKey)) ?? oldState?.receipts;
  if (Array.isArray(stored)) receipts = stored.filter(receipt =>
    receipt && services.has(receipt.service) && /^[A-F0-9]{8}$/.test(receipt.reference)
    && (receipt.kind === 'quote' || (
      /^\d{4}-\d{2}-\d{2}$/.test(receipt.date) && Number.isFinite(Date.parse(receipt.date))
      && (typeof receipt.time === 'string' ? exactTime.test(receipt.time) : typeof receipt.window === 'string')
    ))
  ).slice(0, 20);
} catch {
  // Receipts can still be displayed for the current page.
}

function renderReceipts() {
  document.getElementById('requests-empty').hidden = receipts.length > 0;
  document.getElementById('receipts-help').hidden = receipts.length === 0;
  requests.replaceChildren(...receipts.map(receipt => {
    const item = document.createElement('li');
    const name = document.createElement('strong');
    const date = document.createElement('span');
    const reference = document.createElement('span');
    name.textContent = services.get(receipt.service).name;
    date.textContent = receipt.kind === 'quote' ? 'Quote requested' : dateLabel(receipt);
    reference.textContent = 'Request ' + receipt.reference;
    item.append(name, date, reference);
    return item;
  }));
}

function saveReceipts() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(receipts));
    localStorage.removeItem('rafs-cuts-booking-cart');
  } catch {
    document.getElementById('receipts-help').textContent = 'Receipts are available while this page stays open.';
  }
  renderReceipts();
}

let attempt;

document.getElementById('book-again').addEventListener('click', () => {
  showForm();
  form.querySelector('input:checked').focus();
});
document.querySelectorAll('[data-service], [data-book-form]').forEach(link => {
  link.addEventListener('click', () => showForm(link.dataset.service || radios.value));
});
renderReceipts();

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (submit.disabled) return;
  message.hidden = true;
  const payload = Object.fromEntries(new FormData(form));
  const signature = JSON.stringify(payload);
  if (attempt?.signature !== signature) attempt = { signature, id: crypto.randomUUID() };
  submit.disabled = true;
  submit.textContent = 'Sending…';
  try {
    const response = await fetch('/api/bookings', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, requestId: attempt.id, quoteRequest: true }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'We couldn’t send your request. Please try again.');
    const receipt = { service: payload.service, kind: 'quote', reference: result.reference };
    receipts = [
      receipt,
      ...receipts.filter(receipt => receipt.reference !== result.reference),
    ].slice(0, 20);
    saveReceipts();
    form.reset();
    attempt = undefined;
    document.getElementById('receipt-service').textContent = services.get(receipt.service).name;
    document.getElementById('receipt-next-step').textContent = payload.smsConsent === 'yes'
      ? 'Raaf will text or call you with your quote.'
      : 'Raaf will call you with your quote.';
    document.getElementById('receipt-reference').textContent = 'Reference ' + receipt.reference;
    form.hidden = true;
    receiptPanel.hidden = false;
    document.getElementById('receipt-title').focus();
  } catch (error) {
    message.textContent = error instanceof TypeError || error instanceof SyntaxError
      ? 'We couldn’t send your request. Please try again.' : error.message;
    message.hidden = false;
  } finally {
    submit.disabled = false;
    submit.textContent = 'Request my quote';
  }
});
