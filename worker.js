import assets from './assets.generated.js';

const prices = { haircut: 100, 'haircut-beard': 150, beard: 50 };
const exactTime = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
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

async function createBooking(request, db) {
  const input = await readInput(request);
  if (!input || !uuid.test(input.requestId) || typeof input.requestId !== 'string') {
    return json({ error: 'Please refresh the page and try again.' }, 400);
  }

  const receipt = { reference: input.requestId.toUpperCase().slice(0, 8) };
  const existing = await db.prepare('SELECT id FROM bookings WHERE id = ?').bind(input.requestId).first();
  if (existing) return json(receipt);

  const trimmed = key => typeof input[key] === 'string' ? input[key].trim() : '';
  const name = trimmed('name');
  const phone = trimmed('phone').replace(/[\s()+.-]/g, '').replace(/^1(?=\d{10}$)/, '');
  const address = trimmed('address');
  const notes = trimmed('notes');
  if (typeof input.service !== 'string' || !Object.hasOwn(prices, input.service)) {
    return json({ error: 'Choose a service.' }, 400);
  }
  if (typeof input.time !== 'string' || !exactTime.test(input.time)) {
    return json({ error: 'Choose a specific time for your visit.' }, 400);
  }
  const now = Date.now();
  const today = dayFormat.format(now);
  if (!validDate(input.date) || input.date < today || input.date > dayFormat.format(now + 366 * 86400000)) {
    return json({ error: 'Choose a date from today through the next year.' }, 400);
  }
  if (input.date === today && input.time <= timeFormat.format(now)) {
    return json({ error: 'Choose a time later than now in Edmonton.' }, 400);
  }
  if (!name || name.length > 100) return json({ error: 'Enter a username up to 100 characters.' }, 400);
  if (!/^\d{10}$/.test(phone)) return json({ error: 'Enter a 10-digit phone number with the area code.' }, 400);
  if (address.length < 5 || address.length > 240) return json({ error: 'Enter the street address and city for your visit.' }, 400);
  if (notes.length > 400) return json({ error: 'Keep notes to 400 characters or fewer.' }, 400);
  await db.prepare(`INSERT INTO bookings (id, service, price, preferred_date, preferred_window, customer_name, phone, address, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING`)
    .bind(input.requestId, input.service, prices[input.service], input.date, input.time, name, phone, address, notes).run();
  return json(receipt, 201);
}

async function ownerApi(request, url, db) {
  if (url.pathname === '/api/owner/bookings' && request.method === 'GET') {
    const search = (url.searchParams.get('search') || '').trim().slice(0, 100);
    const phone = search.replace(/\D/g, '');
    const digits = phone.replace(/^1(?=\d{10}$)/, '');
    const status = url.searchParams.get('status') || '';
    const page = Number(url.searchParams.get('page') || 0);
    if (!Number.isInteger(page) || page < 0 || page > 10000) return json({ error: 'Invalid page.' }, 400);
    const { results } = await db.prepare(`SELECT * FROM bookings
      WHERE (? = '' OR status = ?) AND
      (? = '' OR instr(lower(customer_name), lower(?)) > 0 OR (? <> '' AND instr(phone, ?) > 0))
      ORDER BY created_at DESC, id DESC LIMIT 41 OFFSET ?`).bind(status, status, search, search, digits, digits, page * 40).all();
    return json({ bookings: results.slice(0, 40), hasMore: results.length > 40 });
  }

  const match = url.pathname.match(/^\/api\/owner\/bookings\/([^/]+)(\/history)?$/);
  if (!match || !uuid.test(match[1])) return json({ error: 'Not found.' }, 404);
  const [, id, history] = match;
  const booking = await db.prepare('SELECT * FROM bookings WHERE id = ?').bind(id).first();
  if (!booking) return json({ error: 'Appointment not found.' }, 404);
  if (history && request.method === 'GET') {
    const { results } = await db.prepare(`SELECT completed_service,
      COALESCE(substr(scheduled_at, 1, 10), completed_at) AS visit_date
      FROM bookings WHERE phone = ? AND lower(customer_name) = lower(?) AND status = 'Completed'
      ORDER BY visit_date DESC, created_at DESC`).bind(booking.phone, booking.customer_name).all();
    return json({ history: results });
  }
  if (history || request.method !== 'PATCH') return json({ error: 'Not found.' }, 404);

  const input = await readInput(request);
  if (!input || !statuses.includes(input.status)) return json({ error: 'Choose a valid status.' }, 400);
  if (input.previousStatus !== booking.status) return json({ error: 'This visit has changed. Refresh the dashboard and try again.' }, 409);
  let scheduledAt = null;
  if (input.status === 'Confirmed') {
    scheduledAt = input.scheduledAt;
    if (typeof scheduledAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(scheduledAt)
      || !validDate(scheduledAt.slice(0, 10))) {
      return json({ error: 'Enter the date and time agreed with the customer.' }, 400);
    }
  }
  const completedService = input.status === 'Completed' ? input.completedService : null;
  if (input.status === 'Completed') {
    if (typeof completedService !== 'string' || !Object.hasOwn(prices, completedService)) {
      return json({ error: 'Choose the service you provided.' }, 400);
    }
    scheduledAt = booking.scheduled_at;
  }
  const completedAt = completedService ? booking.completed_at || dayFormat.format() : null;
  try {
    const updated = await db.prepare(`UPDATE bookings
      SET status = ?, scheduled_at = ?, completed_service = ?, completed_at = ?
      WHERE id = ? AND status = ? RETURNING *`)
      .bind(input.status, scheduledAt, completedService, completedAt, id, input.previousStatus).first();
    return updated ? json({ booking: updated }) : json({ error: 'This visit has changed. Refresh and try again.' }, 409);
  } catch (error) {
    if (String(error).includes('UNIQUE constraint failed')) return json({ error: 'Another visit is already confirmed at this time.' }, 409);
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
        return await ownerApi(request, url, env.DB);
      }
      if (url.pathname === '/api/bookings' && request.method === 'POST') return await createBooking(request, env.DB);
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
