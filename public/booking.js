const form = document.getElementById('booking');
const message = document.getElementById('booking-message');
const summary = document.getElementById('booking-summary');
const receiptPanel = document.getElementById('booking-receipt');
const submit = form.querySelector('button[type=submit]');
const cart = document.getElementById('cart');
const cartCount = document.getElementById('cart-count');
const savedItem = document.getElementById('saved-item');
const savedEmpty = document.getElementById('saved-empty');
const requests = document.getElementById('request-receipts');
const storageKey = 'rafs-cuts-booking-cart';
const radios = form.elements.service;
const services = new Map(Array.from(radios, input => [input.value, input.dataset]));
const bookingDate = new Intl.DateTimeFormat('en-CA', { dateStyle: 'medium', timeZone: 'UTC' });
const bookingTime = new Intl.DateTimeFormat('en-CA', { timeStyle: 'short', timeZone: 'UTC' });
const exactTime = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const state = { service: '', receipts: [] };

function priceLabel(service, price = services.get(service).price) {
  return services.get(service).name + ' · $' + price + ' CAD';
}

function dateLabel({ date, time, window }) {
  const label = bookingDate.format(new Date(date + 'T00:00:00Z'));
  return time ? label + ' at ' + bookingTime.format(new Date(date + 'T' + time + 'Z')) + ' Edmonton time' : label + ' · ' + window;
}

function showForm(service = radios.value) {
  radios.value = service;
  summary.textContent = priceLabel(service);
  receiptPanel.hidden = true;
  form.hidden = false;
}

try {
  const stored = JSON.parse(localStorage.getItem(storageKey));
  if (stored && services.has(stored.service)) state.service = stored.service;
  if (Array.isArray(stored?.receipts)) state.receipts = stored.receipts.filter(receipt =>
    receipt && services.has(receipt.service) && /^[A-F0-9]{8}$/.test(receipt.reference)
    && /^\d{4}-\d{2}-\d{2}$/.test(receipt.date) && Number.isFinite(Date.parse(receipt.date))
    && (typeof receipt.time === 'string' ? exactTime.test(receipt.time) : typeof receipt.window === 'string')
  );
} catch {
  // The cart still works during this visit if browser storage is unavailable.
}

function renderCart() {
  const selected = services.get(state.service);
  const total = Number(Boolean(selected)) + state.receipts.length;
  cartCount.hidden = total === 0;
  cartCount.textContent = total;
  savedItem.hidden = !selected;
  savedEmpty.hidden = Boolean(selected);
  if (selected) document.getElementById('saved-service-name').textContent = priceLabel(state.service);
  document.getElementById('requests-empty').hidden = state.receipts.length > 0;
  document.getElementById('receipts-help').hidden = state.receipts.length === 0;
  requests.replaceChildren(...state.receipts.map(receipt => {
    const item = document.createElement('li');
    const name = document.createElement('strong');
    const date = document.createElement('span');
    const reference = document.createElement('span');
    name.textContent = priceLabel(receipt.service, receipt.price);
    date.textContent = dateLabel(receipt);
    reference.textContent = 'Request ' + receipt.reference;
    item.append(name, date, reference);
    return item;
  }));
}

function updateCart() {
  try { localStorage.setItem(storageKey, JSON.stringify(state)); } catch {
    document.getElementById('receipts-help').textContent = 'Receipts are available while this page stays open. Raf will call to confirm each visit.';
  }
  renderCart();
}

document.getElementById('open-cart').addEventListener('click', () => cart.showModal());
document.getElementById('view-receipt').addEventListener('click', () => cart.showModal());
document.getElementById('close-cart').addEventListener('click', () => cart.close());
document.getElementById('book-again').addEventListener('click', () => {
  showForm();
  form.querySelector('input:checked').focus();
});
document.getElementById('save-service').addEventListener('click', () => {
  state.service = radios.value;
  updateCart();
  cart.showModal();
});
document.getElementById('remove-service').addEventListener('click', () => {
  state.service = '';
  updateCart();
  document.getElementById('close-cart').focus();
});
document.getElementById('continue-booking').addEventListener('click', () => {
  cart.close();
  showForm(state.service);
  form.querySelector('input:checked').focus({ preventScroll: true });
});
showForm(state.service || radios.value);
renderCart();

const today = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Edmonton', year: 'numeric', month: '2-digit', day: '2-digit',
}).format();
form.elements.date.min = today;
let attempt;

document.querySelectorAll('[data-service], [data-book-form]').forEach(link => {
  link.addEventListener('click', () => showForm(link.dataset.service || radios.value));
});

form.addEventListener('change', event => {
  if (event.target.name === 'service') summary.textContent = priceLabel(radios.value);
});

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
      body: JSON.stringify({ ...payload, requestId: attempt.id }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'We couldn’t send your request. Please try again.');
    const { service, date, time } = payload;
    const receipt = { service, date, time, price: services.get(service).price, reference: result.reference };
    state.receipts = [
      receipt,
      ...state.receipts.filter(receipt => receipt.reference !== result.reference),
    ].slice(0, 20);
    if (state.service === service) state.service = '';
    updateCart();
    form.reset();
    if (state.service) radios.value = state.service;
    attempt = undefined;
    document.getElementById('receipt-service').textContent = priceLabel(receipt.service, receipt.price);
    document.getElementById('receipt-date').textContent = dateLabel(receipt);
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
    submit.textContent = 'Send request';
  }
});
