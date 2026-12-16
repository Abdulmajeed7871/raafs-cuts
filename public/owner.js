const filters = document.getElementById('filters');
const visits = document.getElementById('visits');
const message = document.getElementById('owner-message');
const previous = document.getElementById('previous');
const next = document.getElementById('next');
const serviceNames = { haircut: 'Haircut', 'haircut-beard': 'Haircut & Beard', beard: 'Beard Trim' };
const exactTime = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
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
  const card = document.getElementById('visit').cloneNode(true);
  card.removeAttribute('id');
  card.hidden = false;
  const field = name => card.querySelector('[data-' + name + ']');
  field('name').textContent = booking.customer_name;
  field('booking').textContent = booking.status + ' · ' + serviceNames[booking.service] + ' · $' + booking.price + ' CAD';
  const requestedTime = exactTime.test(booking.preferred_window) ? booking.preferred_date + 'T' + booking.preferred_window : '';
  field('window').textContent = requestedTime
    ? 'Requested ' + dateLabel(requestedTime) + ' Edmonton time'
    : 'Requested ' + dateLabel(booking.preferred_date) + ' · ' + booking.preferred_window;
  if (booking.scheduled_at) field('appointment').textContent = 'Confirmed for ' + dateLabel(booking.scheduled_at) + ' Edmonton time';
  field('address').textContent = booking.address;
  field('phone').textContent = '+1 ' + booking.phone;
  field('phone').href = 'tel:+1' + booking.phone;
  field('notes').textContent = booking.notes;
  const form = card.querySelector('form');
  const { status, scheduledAt, completedService } = form.elements;
  status.value = booking.status;
  scheduledAt.value = booking.scheduled_at || requestedTime;
  completedService.value = booking.completed_service || booking.service;

  function showFields() {
    field('schedule').hidden = status.value !== 'Confirmed';
    scheduledAt.required = status.value === 'Confirmed';
    field('completed').hidden = status.value !== 'Completed';
  }
  showFields();
  status.addEventListener('change', showFields);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const button = form.querySelector('button');
    button.disabled = true;
    try {
      const updated = await api('bookings/' + booking.id, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...Object.fromEntries(new FormData(form)), previousStatus: booking.status }),
      });
      const replacement = visitCard(updated.booking);
      card.replaceWith(replacement);
      replacement.querySelector('[data-feedback]').textContent = 'Changes saved.';
      replacement.querySelector('button').focus();
    } catch (error) {
      field('feedback').textContent = error.message;
    } finally { button.disabled = false; }
  });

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
  return card;
}

async function load() {
  message.textContent = 'Loading appointments…';
  previous.disabled = next.disabled = true;
  const params = new URLSearchParams(new FormData(filters));
  params.set('page', page);
  try {
    const data = await api('bookings?' + params);
    visits.replaceChildren(...data.bookings.map(visitCard));
    message.textContent = data.bookings.length ? 'Page ' + (page + 1) : 'No appointments found.';
    previous.hidden = page === 0;
    next.hidden = !data.hasMore;
  } catch (error) {
    message.textContent = error.message;
  } finally { previous.disabled = next.disabled = false; }
}

filters.addEventListener('submit', event => { event.preventDefault(); page = 0; load(); });
previous.addEventListener('click', () => { page -= 1; load(); });
next.addEventListener('click', () => { page += 1; load(); });
load();
