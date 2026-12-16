import { createServer } from 'node:http';
import { mkdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { Readable } from 'node:stream';
import worker from '../dist/server/index.js';

const port = Number(process.env.RAF_PREVIEW_PORT || 4173);
const origin = 'http://127.0.0.1:' + port;
mkdirSync('.local', { recursive: true });
const sqlite = new DatabaseSync('.local/preview.sqlite');
if (!sqlite.prepare("SELECT 1 FROM sqlite_master WHERE name = 'bookings'").get()) {
  sqlite.exec(readFileSync('drizzle/0000_bookings.sql', 'utf8'));
}
const env = {
  OWNER_EMAIL: 'raf@preview.invalid',
  DB: {
    prepare(query) {
      const statement = sqlite.prepare(query);
      return {
        bind(...params) {
          return {
            first: async () => statement.get(...params) ?? null,
            all: async () => ({ results: statement.all(...params) }),
            run: async () => statement.run(...params),
          };
        },
      };
    },
  },
};

createServer(async (incoming, outgoing) => {
  try {
    const url = new URL(incoming.url, origin);
    const headers = new Headers(incoming.headers);
    headers.delete('oai-authenticated-user-id');
    headers.delete('oai-authenticated-user-email');
    if (url.pathname === '/signin-with-chatgpt') {
      outgoing.writeHead(302, { Location: '/owner', 'Set-Cookie': 'preview_owner=1; Path=/; HttpOnly; SameSite=Strict' }).end();
      return;
    }
    if (headers.get('cookie')?.split(/;\s*/).includes('preview_owner=1')) {
      headers.set('oai-authenticated-user-id', 'local-preview-owner');
      headers.set('oai-authenticated-user-email', env.OWNER_EMAIL);
    }
    const init = { method: incoming.method, headers };
    if (!['GET', 'HEAD'].includes(incoming.method)) {
      init.body = Readable.toWeb(incoming);
      init.duplex = 'half';
    }
    const response = await worker.fetch(new Request(url, init), env);
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    if (response.body) Readable.fromWeb(response.body).pipe(outgoing);
    else outgoing.end();
  } catch {
    outgoing.writeHead(500).end('Preview unavailable');
  }
}).listen(port, '127.0.0.1', () => console.log('Local preview ' + origin));
