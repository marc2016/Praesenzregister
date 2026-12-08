// Nachgebautes GitHub (OAuth + API) für die Tests. Start: node tests/e2e/github-attrappe.js <port>
// Die Anmeldeseite hat Felder für ID, Login, Name und E-Mail; Code und Token tragen diese Daten.
import http from 'node:http';

const PORT = Number(process.argv[2]) || 3101;
const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const dec = (s) => JSON.parse(Buffer.from(String(s), 'base64url').toString('utf8'));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const json = (res, code, daten) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(daten)); };

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  let body = '';
  for await (const c of req) body += c;

  if (url.pathname === '/login/oauth/authorize') {
    const p = url.searchParams;
    if (p.get('client_id') !== 'test-client') return json(res, 400, { error: 'falsche client_id' });
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(`<!doctype html><title>GitHub-Attrappe</title><h1>Bei GitHub anmelden</h1>
      <form method="get" action="/login/oauth/erlauben">
        <input type="hidden" name="redirect_uri" value="${esc(p.get('redirect_uri'))}">
        <input type="hidden" name="state" value="${esc(p.get('state'))}">
        <input type="hidden" name="scope" value="${esc(p.get('scope'))}">
        <label>ID <input name="id"></label><label>Login <input name="login"></label>
        <label>Name <input name="name"></label><label>E-Mail <input name="email"></label>
        <label><input type="checkbox" name="verified" checked> bestätigt</label>
        <button name="aktion" value="ok">Authorize</button><button name="aktion" value="nein">Cancel</button>
      </form>`);
  }
  if (url.pathname === '/login/oauth/erlauben') {
    const p = url.searchParams;
    const ziel = new URL(p.get('redirect_uri'));
    if (p.get('aktion') === 'nein') ziel.searchParams.set('error', 'access_denied');
    else ziel.searchParams.set('code', enc({ id: Number(p.get('id')), login: p.get('login'), name: p.get('name') || null, email: p.get('email'), verified: p.get('verified') === 'on', scope: p.get('scope') }));
    ziel.searchParams.set('state', p.get('state'));
    res.writeHead(302, { Location: ziel.toString() });
    return res.end();
  }
  if (url.pathname === '/login/oauth/access_token' && req.method === 'POST') {
    const d = JSON.parse(body || '{}');
    if (d.client_id !== 'test-client' || d.client_secret !== 'test-geheim') return json(res, 200, { error: 'incorrect_client_credentials' });
    if (!d.code || d.code === 'kaputt') return json(res, 200, { error: 'bad_verification_code' });
    return json(res, 200, { access_token: d.code, token_type: 'bearer', scope: 'read:user,user:email' });
  }
  const token = (req.headers.authorization || '').replace(/^Bearer /, '');
  if (url.pathname === '/api/user') {
    if (!token) return json(res, 401, {});
    const u = dec(token);
    return json(res, 200, { id: u.id, login: u.login, name: u.name });
  }
  if (url.pathname === '/api/user/emails') {
    if (!token) return json(res, 401, {});
    const u = dec(token);
    return json(res, 200, u.email ? [{ email: 'alt@noreply.example', primary: false, verified: false }, { email: u.email, primary: true, verified: u.verified }] : []);
  }
  json(res, 404, { message: 'Not Found' });
}).listen(PORT, () => console.log(`GitHub-Attrappe auf ${PORT}`));
