const filters = document.getElementById('filters');
const visits = document.getElementById('visits');
const message = document.getElementById('owner-message');
const previous = document.getElementById('previous');
const next = document.getElementById('next');
const serviceNames = { haircut: 'Haircut', 'haircut-beard': 'Haircut & Beard', beard: 'Beard Trim' };
const exactTime = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const cad = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' });
let page = 0;

function dateLabel(value) {
  const [date, time] = value.split('T');
  const formatted = new Intl.DateTimeFormat('en-CA', { dateStyle: 'medium', timeZone: 'UTC' })
    .format(new Date(date + 'T00:00:00Z'));
  if (!time) return formatted;
  const clock = new Intl.DateTimeFormat('en-CA', { timeStyle: 'short', timeZone: 'UTC' })
    .format(new Date(date + 'T' + time + 'Z'));
  return formatted + ' at ' + clock;
}

async function api(path, options) {
  const response = await fetch('/api/owner/' + path, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}

function visitCard(booking) {
  const card = document.getElementById('visit').content.firstElementChild.cloneNode(true);
  const field = name => card.querySelector('[data-' + name + ']');
  field('name').textContent = booking.customer_name;
  field('booking').textContent = booking.status + ' · ' + serviceNames[booking.service];
  const requestedTime = booking.preferred_date && exactTime.test(booking.preferred_window)
    ? booking.preferred_date + 'T' + booking.preferred_window : '';
  if (booking.quote_required) {
    field('window').textContent = booking.quote_cents
      ? 'Quote ' + cad.format(booking.quote_cents / 100) + ' CAD · ' + booking.quote_status
      : 'Quote requested';
  } else if (booking.preferred_date) {
    field('window').textContent = requestedTime
      ? 'Requested ' + dateLabel(requestedTime) + ' Edmonton time'
      : 'Requested ' + dateLabel(booking.preferred_date) + ' · ' + booking.preferred_window;
  }
  if (booking.scheduled_at) field('appointment').textContent = 'Confirmed for ' + dateLabel(booking.scheduled_at) + ' Edmonton time';
  field('address').textContent = booking.address;
  field('address').href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(booking.address);
  field('phone').textContent = '+1 ' + booking.phone;
  field('phone').href = 'tel:+1' + booking.phone;
  field('notes').textContent = booking.notes;
  field('sms').textContent = [
    booking.owner_sms && 'Owner alert: ' + booking.owner_sms,
    booking.confirmation_sms && 'Customer confirmation: ' + booking.confirmation_sms,
  ].filter(Boolean).join(' · ');
  const quoteForm = field('quote-form');
  const form = field('visit-form');
  const { status, scheduledAt, completedService, ownerNote, visitAddress } = form.elements;
  quoteForm.hidden = !booking.quote_required || booking.status !== 'Requested';
  quoteForm.elements.amount.value = booking.quote_cents ? (booking.quote_cents / 100).toFixed(2) : '';
  field('text-quote').hidden = !booking.sms_consent;
  field('quote-help').textContent = booking.sms_consent
    ? 'Confirm a visit after the customer accepts the quote.'
    : 'Call the customer to share the quote, then record it here.';
  ownerNote.value = booking.owner_note;
  status.value = booking.status;
  scheduledAt.value = booking.scheduled_at || requestedTime;
  visitAddress.value = booking.address;
  completedService.value = booking.completed_service || booking.service;

  function showFields() {
    field('schedule').hidden = status.value !== 'Confirmed';
    scheduledAt.required = status.value === 'Confirmed';
    visitAddress.required = status.value === 'Confirmed' && Boolean(booking.quote_required);
    field('visit-address').hidden = !visitAddress.required;
    field('completed').hidden = status.value !== 'Completed';
  }
  showFields();
  status.addEventListener('change', showFields);
  async function save(event) {
    event.preventDefault();
    const isQuote = event.currentTarget === quoteForm;
    const payload = Object.fromEntries(new FormData(event.currentTarget));
    if (isQuote) payload.action = event.submitter?.value || 'record';
    const buttons = card.querySelectorAll('form button');
    buttons.forEach(button => { button.disabled = true; });
    try {
      const { booking: updated } = await api('bookings/' + booking.id + (isQuote ? '/quote' : ''), {
        method: isQuote ? 'POST' : 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, revision: booking.revision }),
      });
      const feedback = !isQuote ? 'Changes saved.' : {
        'Shared by phone': 'Phone quote recorded.',
        'Accepted by SMS provider': 'Quote sent to the SMS provider.',
      }[updated.quote_status] || 'Quote saved. The text could not be sent. Call the customer or try again.';
      await load(feedback, updated.id);
    } catch (error) {
      field('feedback').textContent = error.message;
    } finally { buttons.forEach(button => { button.disabled = false; }); }
  }
  form.addEventListener('submit', save);
  quoteForm.addEventListener('submit', save);

  const history = card.querySelector('details');
  history.addEventListener('toggle', async () => {
    if (!history.open) return;
    const list = history.querySelector('ul');
    try {
      const data = await api('bookings/' + booking.id + '/history');
      list.replaceChildren(...data.history.map(row => {
        const item = document.createElement('li');
        item.textContent = dateLabel(row.visit_date) + ' · ' + serviceNames[row.completed_service];
        return item;
      }));
      field('empty').textContent = 'No completed visits on record.';
      field('empty').hidden = data.history.length > 0;
    } catch (error) {
      field('empty').textContent = error.message;
      field('empty').hidden = false;
    }
  });
  card.dataset.bookingId = booking.id;
  return card;
}

let latestLoad = 0;
async function load(feedback = '', focusId = '') {
  const request = ++latestLoad;
  message.textContent = 'Loading appointments…';
  previous.disabled = next.disabled = true;
  const params = new URLSearchParams(new FormData(filters));
  params.set('page', page);
  try {
    const data = await api('bookings?' + params);
    if (request !== latestLoad) return;
    visits.replaceChildren(...data.bookings.map(visitCard));
    message.textContent = feedback || (data.bookings.length ? 'Page ' + (page + 1) : 'No appointments found.');
    if (focusId) (visits.querySelector('[data-booking-id="' + focusId + '"] [data-visit-form] button') || filters.elements.view).focus();
    previous.hidden = page === 0;
    next.hidden = !data.hasMore;
  } catch (error) {
    if (request === latestLoad) message.textContent = error.message;
  } finally {
    if (request === latestLoad) previous.disabled = next.disabled = false;
  }
}

filters.addEventListener('submit', event => { event.preventDefault(); page = 0; load(); });
filters.elements.view.addEventListener('change', () => { page = 0; load(); });
previous.addEventListener('click', () => { page -= 1; load(); });
next.addEventListener('click', () => { page += 1; load(); });
load();
