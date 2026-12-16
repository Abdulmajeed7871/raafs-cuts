import assets from './assets.generated.js';
import { services, hours } from './lib/business.js';

const serviceById = new Map(services.map(service => [service.id, service]));
const statuses = ['Requested', 'Confirmed', 'Completed', 'Cancelled'];
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/;
const dayFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Edmonton', year: 'numeric', month: '2-digit', day: '2-digit',
});
const timeFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'America/Edmonton', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const securityHeaders = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'self'; base-uri 'none'; form-action 'self'; img-src 'self' data:; object-src 'none'",
};

function json(data, status = 200) {
  return Response.json(data, { status, headers: { ...securityHeaders, 'Cache-Control': 'no-store' } });
}

function asset(path, cache = 'public, max-age=300', extraHeaders = {}) {
  const asset = assets[path];
  const headers = { ...securityHeaders, 'Content-Type': asset.type, 'Cache-Control': cache, ...extraHeaders };
  if (asset.inlineScripts?.length) {
    headers['Content-Security-Policy'] += "; script-src 'self' " + asset.inlineScripts.join(' ');
  }
  return new Response(asset.binary ? Uint8Array.from(atob(asset.data), char => char.charCodeAt(0)) : asset.data, {
    headers,
  });
}

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function toMinutes(time) {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
}

function toClock(minutes) {
  return String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0');
}

function lastBookingDay(now) {
  return dayFormat.format(now + 366 * 86400000);
}

function bookableDate(date, now) {
  return validDate(date) && date >= dayFormat.format(now) && date <= lastBookingDay(now);
}

function offeredSlots(date, service, now = Date.now()) {
  if (!bookableDate(date, now)) return [];
  const weekday = new Intl.DateTimeFormat('en-CA', { weekday: 'long', timeZone: 'UTC' })
    .format(new Date(date + 'T00:00:00Z'));
  if (!hours.days.includes(weekday)) return [];
  const today = dayFormat.format(now);
  const currentTime = timeFormat.format(now);
  const slots = [];
  for (let minute = toMinutes(hours.opens); minute + service.minutes <= toMinutes(hours.closes); minute += hours.interval) {
    const time = toClock(minute);
    if (date > today || time > currentTime) slots.push(time);
  }
  return slots;
}

async function availability(url, db) {
  const date = url.searchParams.get('date');
  const service = serviceById.get(url.searchParams.get('service'));
  if (!bookableDate(date, Date.now()) || !service) return json({ error: 'Choose a service and a valid date.' }, 400);
  const { results } = await db.prepare('SELECT starts_at, ends_at FROM confirmed_visits WHERE starts_at < ? AND ends_at > ?')
    .bind(date + 'T24:00', date + 'T00:00').all();
  const times = offeredSlots(date, service).filter(time => {
    const start = date + 'T' + time;
    const end = date + 'T' + toClock(toMinutes(time) + service.minutes);
    return !results.some(visit => start < visit.ends_at && end > visit.starts_at);
  });
  return json({ times });
}

async function allowBooking(request, db) {
  const client = request.headers.get('CF-Connecting-IP') || 'unknown-client';
  const size = 30 * 60;
  const now = Math.floor(Date.now() / 1000);
  const window = now - now % size;
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(window + ':' + client));
  const key = Array.from(new Uint8Array(hash), number => number.toString(16).padStart(2, '0')).join('');
  const hit = await db.prepare(`INSERT INTO booking_limits (client_key, window_start, count) VALUES (?, ?, 1)
    ON CONFLICT(client_key, window_start) DO UPDATE SET count = count + 1 WHERE count < 5 RETURNING count`)
    .bind(key, window).first();
  if (hit?.count === 1) await db.prepare('DELETE FROM booking_limits WHERE window_start < ?').bind(window - size).run();
  return Boolean(hit);
}

async function sendSms(env, to, body) {
  const { TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM } = env;
  if (!TWILIO_ACCOUNT_SID || !TWILIO_AUTH_TOKEN || !TWILIO_FROM || !to) return 'Not configured';
  try {
    const response = await fetch('https://api.twilio.com/2010-04-01/Accounts/' + encodeURIComponent(TWILIO_ACCOUNT_SID) + '/Messages.json', {
      method: 'POST',
      headers: { Authorization: 'Basic ' + btoa(TWILIO_ACCOUNT_SID + ':' + TWILIO_AUTH_TOKEN) },
      body: new URLSearchParams({ From: TWILIO_FROM, To: to, Body: body }),
      signal: AbortSignal.timeout(4500),
    });
    await response.body?.cancel().catch(() => {});
    return response.ok ? 'Accepted by SMS provider' : 'Failed';
  } catch {
    return 'Failed';
  }
}

function owner(request, env) {
  const identity = request.headers.get('oai-authenticated-user-id');
  const email = request.headers.get('oai-authenticated-user-email');
  return Boolean(identity && email && env.OWNER_EMAIL && email.toLowerCase() === env.OWNER_EMAIL.toLowerCase());
}

async function readInput(request) {
  if (!request.headers.get('Content-Type')?.startsWith('application/json')) return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let body = '';
  let bytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > 8192) { await reader.cancel(); return null; }
    body += decoder.decode(value, { stream: true });
  }
  try {
    const input = JSON.parse(body + decoder.decode());
    return input && typeof input === 'object' && !Array.isArray(input) ? input : null;
  } catch { return null; }
}

async function createBooking(request, env) {
  const db = env.DB;
  const input = await readInput(request);
  if (!input || typeof input.requestId !== 'string' || !uuid.test(input.requestId) || (input.website && input.website !== '')) {
    return json({ error: 'Please refresh the page and try again.' }, 400);
  }

  const receipt = { reference: input.requestId.toUpperCase().slice(0, 8) };
  const existing = await db.prepare('SELECT id FROM bookings WHERE id = ?').bind(input.requestId).first();
  if (existing) return json(receipt);
  if (input.quoteRequest !== true) return json({ error: 'The form has changed. Refresh the page to request a quote.' }, 400);

  const trimmed = key => typeof input[key] === 'string' ? input[key].trim() : '';
  const name = trimmed('name');
  const phone = trimmed('phone').replace(/[\s()+.-]/g, '').replace(/^1(?=\d{10}$)/, '');
  const address = trimmed('address');
  const notes = trimmed('notes');
  const service = serviceById.get(input.service);
  if (!service) {
    return json({ error: 'Choose a service.' }, 400);
  }
  if (!name || name.length > 100) return json({ error: 'Enter your name, up to 100 characters.' }, 400);
  if (!/^\d{10}$/.test(phone)) return json({ error: 'Enter a 10-digit phone number with the area code.' }, 400);
  if (address.length < 5 || address.length > 240) return json({ error: 'Enter a street address or neighbourhood and the city for your visit.' }, 400);
  if (notes.length > 400) return json({ error: 'Keep notes to 400 characters or fewer.' }, 400);
  const inserted = await db.prepare(`INSERT INTO bookings
    (id, service, price, preferred_date, preferred_window, customer_name, phone, address, notes, sms_consent, duration_minutes, quote_required)
    VALUES (?, ?, 0, '', '', ?, ?, ?, ?, ?, ?, 1)
    ON CONFLICT(id) DO NOTHING RETURNING id`)
    .bind(input.requestId, service.id, name, phone, address, notes, Number(input.smsConsent === 'yes'), service.minutes).first();
  if (!inserted) return json(receipt);
  const notice = await sendSms(env, env.BOOKING_ALERT_PHONE,
    'Raaf\'s Cuts: New ' + service.name + ' quote request. Open the owner dashboard. Ref ' + receipt.reference + '.');
  await db.prepare('UPDATE bookings SET owner_sms = ? WHERE id = ?').bind(notice, inserted.id).run();
  return json(receipt, 201);
}

async function updateQuote(request, env, booking) {
  const input = await readInput(request);
  if (!input || !['record', 'text'].includes(input.action) || typeof input.amount !== 'string'
    || !/^\d{1,6}(?:\.\d{1,2})?$/.test(input.amount) || Number(input.amount) <= 0) {
    return json({ error: 'Enter a positive quote in CAD, using up to two decimal places.' }, 400);
  }
  if (!booking.quote_required || booking.status !== 'Requested') {
    return json({ error: 'Quotes can be changed while the request is open.' }, 409);
  }
  const textQuote = input.action === 'text';
  if (textQuote && !booking.sms_consent) return json({ error: 'The customer chose phone contact. Call them to give the quote.' }, 400);
  const cents = Math.round(Number(input.amount) * 100);
  const quoteStatus = textQuote ? 'Pending' : 'Shared by phone';
  const now = Date.now();
  const updated = await env.DB.prepare(`UPDATE bookings SET quote_cents = ?, quote_status = ?, quote_attempt_at = ?, revision = revision + 1
    WHERE id = ? AND revision = ? AND (quote_status <> 'Pending' OR quote_attempt_at < ?) RETURNING *`)
    .bind(cents, quoteStatus, now, booking.id, input.revision ?? -1, now - 120000).first();
  if (!updated) return json({ error: 'This request has changed or a text is being sent. Refresh the dashboard and try again.' }, 409);
  if (textQuote) {
    const amount = (cents / 100).toLocaleString('en-CA', { style: 'currency', currency: 'CAD' });
    updated.quote_status = await sendSms(env, '+1' + booking.phone,
      'Raaf\'s Cuts: Your quote for ' + serviceById.get(booking.service).name + ' is ' + amount +
      ' CAD. Call 780-901-9095 to accept and arrange a visit. Ref ' + booking.id.slice(0, 8).toUpperCase() + '.');
    await env.DB.prepare('UPDATE bookings SET quote_status = ? WHERE id = ? AND quote_status = ? AND quote_attempt_at = ?')
      .bind(updated.quote_status, booking.id, 'Pending', now).run();
  }
  return json({ booking: updated });
}

async function ownerApi(request, url, env) {
  const db = env.DB;
  if (url.pathname === '/api/owner/bookings' && request.method === 'GET') {
    const search = (url.searchParams.get('search') || '').trim().slice(0, 100);
    const phone = search.replace(/\D/g, '');
    const digits = phone.replace(/^1(?=\d{10}$)/, '');
    const status = url.searchParams.get('status') || '';
    const view = url.searchParams.get('view') || 'action';
    const today = dayFormat.format();
    const now = today + 'T' + timeFormat.format();
    const page = Number(url.searchParams.get('page') || 0);
    if (!Number.isInteger(page) || page < 0 || page > 10000) return json({ error: 'Invalid page.' }, 400);
    const { results } = await db.prepare(`SELECT * FROM bookings
      WHERE (? = '' OR status = ?) AND (
        ? = 'all' OR
        (? = 'action' AND (status = 'Requested' OR (status = 'Confirmed' AND scheduled_at >= ?))) OR
        (? = 'today' AND COALESCE(substr(scheduled_at, 1, 10), completed_at, preferred_date) = ?)
      ) AND
      (? = '' OR instr(lower(customer_name), lower(?)) > 0 OR (? <> '' AND instr(phone, ?) > 0))
      ORDER BY CASE
        WHEN status = 'Requested' AND quote_required = 1 AND quote_status NOT IN ('Shared by phone', 'Accepted by SMS provider') THEN 0
        WHEN status = 'Requested' AND quote_required = 0 THEN 0
        WHEN status = 'Confirmed' THEN 1 WHEN status = 'Requested' THEN 2 ELSE 3 END,
        CASE WHEN status = 'Confirmed' THEN scheduled_at END, created_at DESC, id DESC LIMIT 41 OFFSET ?`)
      .bind(status, status, view, view, now, view, today, search, search, digits, digits, page * 40).all();
    return json({ bookings: results.slice(0, 40), hasMore: results.length > 40 });
  }

  const match = url.pathname.match(/^\/api\/owner\/bookings\/([^/]+)(\/history|\/quote)?$/);
  if (!match || !uuid.test(match[1])) return json({ error: 'Not found.' }, 404);
  const [, id, action] = match;
  const booking = await db.prepare('SELECT * FROM bookings WHERE id = ?').bind(id).first();
  if (!booking) return json({ error: 'Appointment not found.' }, 404);
  if (action === '/quote' && request.method === 'POST') return await updateQuote(request, env, booking);
  if (action === '/history' && request.method === 'GET') {
    const { results } = await db.prepare(`SELECT completed_service,
      COALESCE(substr(scheduled_at, 1, 10), completed_at) AS visit_date
      FROM bookings WHERE phone = ? AND lower(customer_name) = lower(?) AND status = 'Completed'
      ORDER BY visit_date DESC, created_at DESC`).bind(booking.phone, booking.customer_name).all();
    return json({ history: results });
  }
  if (action || request.method !== 'PATCH') return json({ error: 'Not found.' }, 404);

  const input = await readInput(request);
  if (!input || !statuses.includes(input.status)) return json({ error: 'Choose a valid status.' }, 400);
  if (input.revision !== booking.revision) return json({ error: 'This visit has changed. Refresh the dashboard and try again.' }, 409);
  const ownerNote = typeof input.ownerNote === 'string' ? input.ownerNote.trim() : '';
  if (ownerNote.length > 400) return json({ error: 'Keep the private note to 400 characters or fewer.' }, 400);
  let scheduledAt = null;
  let visitAddress = booking.address;
  if (input.status === 'Confirmed') {
    if (booking.quote_required && !['Shared by phone', 'Accepted by SMS provider'].includes(booking.quote_status)) {
      return json({ error: 'Share the quote first. Confirm only after the customer agrees.' }, 400);
    }
    if (booking.quote_required) {
      visitAddress = typeof input.visitAddress === 'string' ? input.visitAddress.trim() : '';
      if (visitAddress.length < 5 || visitAddress.length > 240) {
        return json({ error: 'Enter the visit address agreed with the customer.' }, 400);
      }
    }
    scheduledAt = input.scheduledAt;
    if (typeof scheduledAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(scheduledAt)
      || !validDate(scheduledAt.slice(0, 10))) {
      return json({ error: 'Enter the date and time agreed with the customer.' }, 400);
    }
    if ((booking.status !== 'Confirmed' || booking.scheduled_at !== scheduledAt)
      && !offeredSlots(scheduledAt.slice(0, 10), { minutes: booking.duration_minutes }).includes(scheduledAt.slice(11))) {
      return json({ error: 'Choose a future 30-minute start during working hours that fits the service.' }, 400);
    }
  }
  const completedService = input.status === 'Completed' ? input.completedService : null;
  if (input.status === 'Completed') {
    if (!serviceById.has(completedService)) {
      return json({ error: 'Choose the service you provided.' }, 400);
    }
    scheduledAt = booking.scheduled_at;
  }
  if (input.status === 'Cancelled') scheduledAt = booking.scheduled_at;
  const completedAt = completedService ? booking.completed_at || dayFormat.format() : null;
  const newConfirmation = input.status === 'Confirmed' && (booking.status !== 'Confirmed' || scheduledAt !== booking.scheduled_at);
  const confirmationSms = newConfirmation ? (booking.sms_consent ? 'Pending' : 'Customer did not opt in') : booking.confirmation_sms;
  try {
    const updated = await db.prepare(`UPDATE bookings
      SET status = ?, scheduled_at = ?, completed_service = ?, completed_at = ?, owner_note = ?, confirmation_sms = ?, address = ?, revision = revision + 1
      WHERE id = ? AND revision = ? RETURNING *`)
      .bind(input.status, scheduledAt, completedService, completedAt, ownerNote, confirmationSms, visitAddress, id, input.revision).first();
    if (!updated) return json({ error: 'This visit has changed. Refresh and try again.' }, 409);
    if (newConfirmation && booking.sms_consent) {
      updated.confirmation_sms = await sendSms(env, '+1' + booking.phone,
        'Raaf\'s Cuts: Your ' + serviceById.get(booking.service).name + ' is confirmed for ' +
        scheduledAt.replace('T', ' at ') + ' Edmonton time. Questions? Call 780-901-9095.');
      await db.prepare(`UPDATE bookings SET confirmation_sms = ?
        WHERE id = ? AND status = 'Confirmed' AND scheduled_at = ? AND confirmation_sms = 'Pending'`)
        .bind(updated.confirmation_sms, id, scheduledAt).run();
    }
    return json({ booking: updated });
  } catch (error) {
    if (/booking_overlap|UNIQUE constraint failed/.test(String(error))) return json({ error: 'This visit overlaps another confirmed appointment. Choose a different time.' }, 409);
    throw error;
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (request.method !== 'GET' && request.headers.get('Origin') !== url.origin) {
        return json({ error: 'Open the website directly and try again.' }, 403);
      }
      if (url.pathname === '/owner' && request.method === 'GET') {
        if (!request.headers.get('oai-authenticated-user-id')) return Response.redirect(url.origin + '/signin-with-chatgpt?return_to=%2Fowner', 302);
        return owner(request, env) ? asset('/owner.html', 'no-store', { 'X-Robots-Tag': 'noindex' }) : json({ error: 'Only Raf can access the owner dashboard.' }, 403);
      }
      if (url.pathname.startsWith('/api/owner/')) {
        if (!owner(request, env)) return json({ error: 'Only Raf can access customer records.' }, 403);
        return await ownerApi(request, url, env);
      }
      if (url.pathname === '/api/availability' && request.method === 'GET') return await availability(url, env.DB);
      if (url.pathname === '/api/bookings' && request.method === 'POST') {
        if (!await allowBooking(request, env.DB)) return json({ error: 'Too many requests. Try again later or call 780-901-9095.' }, 429);
        return await createBooking(request, env);
      }
      if (request.method === 'GET' && url.pathname === '/robots.txt') {
        return new Response('User-agent: *\nDisallow: /api/\nSitemap: ' + new URL('/sitemap.xml', url).href + '\n',
          { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      }
      if (request.method === 'GET' && url.pathname === '/sitemap.xml') {
        return new Response('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>'
          + new URL('/', url).href + '</loc></url></urlset>', { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
      }
      if (request.method === 'GET' && url.pathname === '/index.html') return Response.redirect(new URL('/', url), 301);
      if (request.method === 'GET' && url.pathname === '/') {
        return asset('/index.html', 'public, max-age=300', { Link: '<' + new URL('/', url).href + '>; rel="canonical"' });
      }
      const path = url.pathname;
      if (request.method === 'GET' && path !== '/owner.html' && Object.hasOwn(assets, path)) {
        const cache = path === '/owner.js' || path === '/booking.js' ? 'no-cache' : undefined;
        return asset(path, cache);
      }
      return json({ error: 'Page not found.' }, 404);
    } catch (error) {
      console.error('Raaf’s Cuts request failed', error.name);
      return json({ error: 'Something went wrong. Please try again shortly.' }, 500);
    }
  },
};
