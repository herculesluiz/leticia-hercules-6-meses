// Registro de acessos do site (Cloudflare Worker + D1).
// Rotas:
//   POST /hit         -> chamado pelo site a cada acesso (grava IP, país, aparelho...)
//   GET  /api/stats   -> dados do dashboard (exige o token DASHBOARD_TOKEN)
//   GET  /dashboard   -> página do dashboard (pede o token ao abrir)

const ALLOWED_ORIGIN = 'https://herculesluiz.github.io';
const DEDUPE_MS = 30 * 1000; // ignora recarregamentos do mesmo IP em menos de 30s

function corsHeaders(request) {
  const origin = request.headers.get('Origin');
  const h = { 'Vary': 'Origin' };
  if (origin === ALLOWED_ORIGIN) {
    h['Access-Control-Allow-Origin'] = origin;
    h['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
    h['Access-Control-Allow-Headers'] = 'Content-Type';
    h['Access-Control-Max-Age'] = '86400';
  }
  return h;
}

const clip = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');

async function handleHit(request, env) {
  const cors = corsHeaders(request);
  if (request.headers.get('Origin') !== ALLOWED_ORIGIN) {
    return new Response(null, { status: 403 });
  }

  let body = {};
  try { body = JSON.parse(await request.text()); } catch (_) {}

  const ip = request.headers.get('CF-Connecting-IP') || '';
  const now = Date.now();

  const last = await env.DB
    .prepare('SELECT ts FROM hits WHERE ip = ? ORDER BY id DESC LIMIT 1')
    .bind(ip).first();
  if (last && now - last.ts < DEDUPE_MS) {
    return new Response(null, { status: 204, headers: cors });
  }

  const cf = request.cf || {};
  const num = (v, max) => { const n = Number(v); return Number.isFinite(n) && n >= 0 && n <= max ? n : null; };
  await env.DB
    .prepare(
      'INSERT INTO hits (ts, ip, country, city, ua, path, referrer, model, osver, arch, screen, lang, tz, cores, mem, net) ' +
      'VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)'
    )
    .bind(
      now,
      ip,
      clip(cf.country, 8),
      clip(cf.city, 80),
      clip(request.headers.get('User-Agent') || '', 300),
      clip(body.p, 200),
      clip(body.r, 300),
      clip(body.m, 60),
      clip(body.ov, 30),
      clip(body.ar, 30),
      clip(body.sw, 30),
      clip(body.lg, 30),
      clip(body.tz, 60),
      num(body.cr, 512),
      num(body.mm, 1024),
      clip(body.cn, 10)
    )
    .run();

  return new Response(null, { status: 204, headers: cors });
}

async function sha256(text) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
}

async function isAuthorized(request, env) {
  if (!env.DASHBOARD_TOKEN) return false;
  const header = request.headers.get('Authorization') || '';
  const given = header.startsWith('Bearer ') ? header.slice(7) : '';
  const [a, b] = await Promise.all([sha256(given), sha256(env.DASHBOARD_TOKEN)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function handleStats(request, env) {
  if (!(await isAuthorized(request, env))) {
    return new Response(JSON.stringify({ error: 'unauthorized' }), {
      status: 401,
      headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }
    });
  }

  const since = Date.now() - 14 * 24 * 60 * 60 * 1000;
  const [totals, today, days, ips, recent] = await env.DB.batch([
    env.DB.prepare('SELECT COUNT(*) AS total, COUNT(DISTINCT ip) AS uniq FROM hits'),
    env.DB.prepare(
      "SELECT COUNT(*) AS n FROM hits WHERE date(ts/1000,'unixepoch','-3 hours') = date('now','-3 hours')"
    ),
    env.DB.prepare(
      "SELECT date(ts/1000,'unixepoch','-3 hours') AS d, COUNT(*) AS n, COUNT(DISTINCT ip) AS u " +
      'FROM hits WHERE ts >= ? GROUP BY d ORDER BY d'
    ).bind(since),
    env.DB.prepare(
      'SELECT ip, n, first, ts AS last, country, city, ua, model, osver, arch, screen, lang, tz, cores, mem, net FROM (' +
      'SELECT *, COUNT(*) OVER (PARTITION BY ip) AS n, MIN(ts) OVER (PARTITION BY ip) AS first, ' +
      'ROW_NUMBER() OVER (PARTITION BY ip ORDER BY id DESC) AS rn FROM hits' +
      ') WHERE rn = 1 ORDER BY ts DESC LIMIT 100'
    ),
    env.DB.prepare(
      'SELECT ts, ip, country, city, ua, path, referrer, model, osver, arch, screen, lang, tz, cores, mem, net FROM hits ORDER BY id DESC LIMIT 50'
    )
  ]);

  const out = {
    total: totals.results[0]?.total || 0,
    unique: totals.results[0]?.uniq || 0,
    today: today.results[0]?.n || 0,
    days: days.results,
    ips: ips.results,
    recent: recent.results
  };
  return new Response(JSON.stringify(out), {
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(request) });
    }
    if (url.pathname === '/hit' && request.method === 'POST') return handleHit(request, env);
    if (url.pathname === '/api/stats' && request.method === 'GET') return handleStats(request, env);
    if (url.pathname === '/dashboard' && request.method === 'GET') {
      return new Response(DASHBOARD_HTML, {
        headers: {
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'no-store',
          'x-robots-tag': 'noindex, nofollow',
          'content-security-policy':
            "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'"
        }
      });
    }
    return new Response('Not found', { status: 404 });
  }
};

const DASHBOARD_HTML = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Acessos do site</title>
<style>
  :root{
    --bg:#FAF3EF; --card:#FFFDFB; --ink:#3B2E2F; --soft:#6B5A57; --rose:#B8697A; --line:#E9DAD3;
  }
  @media (prefers-color-scheme: dark){
    :root{ --bg:#1D1617; --card:#271E20; --ink:#F3E8E2; --soft:#B7A39E; --rose:#E08A9C; --line:#3A2D2F; }
  }
  *{box-sizing:border-box;margin:0;padding:0}
  body{background:var(--bg);color:var(--ink);font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;padding:20px 16px 60px}
  main{max-width:980px;margin:0 auto}
  h1{font-size:1.35rem;font-weight:600;margin-bottom:4px}
  .sub{color:var(--soft);font-size:.85rem;margin-bottom:22px}
  .cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-bottom:22px}
  .card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px 16px}
  .card b{display:block;font-size:1.9rem;font-weight:600;color:var(--rose);line-height:1.1}
  .card span{color:var(--soft);font-size:.8rem}
  h2{font-size:.95rem;font-weight:600;margin:26px 0 10px}
  .panel{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px 16px;overflow-x:auto}
  .bars{display:flex;align-items:flex-end;gap:6px;height:130px}
  .bar{flex:1;min-width:14px;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;height:100%}
  .bar i{display:block;width:100%;background:var(--rose);border-radius:4px 4px 0 0;min-height:2px;opacity:.85}
  .bar small{font-size:.65rem;color:var(--soft);margin-top:4px;white-space:nowrap}
  .bar em{font-style:normal;font-size:.7rem;color:var(--ink);margin-bottom:2px}
  table{width:100%;border-collapse:collapse;font-size:.82rem}
  th,td{text-align:left;padding:7px 8px;border-bottom:1px solid var(--line);white-space:nowrap}
  th{color:var(--soft);font-weight:500}
  td.wrap{white-space:normal;word-break:break-word;min-width:160px;max-width:280px}
  tr:last-child td{border-bottom:none}
  #login{max-width:340px;margin:18vh auto 0;text-align:center}
  #login input{width:100%;padding:11px 12px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--ink);font-size:1rem;margin:14px 0 10px}
  button{background:var(--rose);color:#fff;border:0;border-radius:10px;padding:11px 18px;font-size:.95rem;cursor:pointer;width:100%}
  .err{color:#C2453D;font-size:.85rem;min-height:1.2em;margin-top:8px}
  .top{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
  .top button{width:auto;padding:7px 14px;font-size:.8rem;background:transparent;color:var(--rose);border:1px solid var(--line)}
  .hidden{display:none}
</style>
</head>
<body>
<div id="login">
  <h1>Acessos do site</h1>
  <p class="sub">Digite sua senha para ver o dashboard.</p>
  <input id="token" type="password" placeholder="Senha" autocomplete="current-password">
  <button id="enter">Entrar</button>
  <div class="err" id="err"></div>
</div>

<main id="app" class="hidden">
  <div class="top">
    <div>
      <h1>Acessos do site</h1>
      <p class="sub" id="updated"></p>
    </div>
    <button id="refresh">Atualizar</button>
  </div>
  <div class="cards">
    <div class="card"><b id="c-total">0</b><span>acessos no total</span></div>
    <div class="card"><b id="c-unique">0</b><span>IPs diferentes</span></div>
    <div class="card"><b id="c-today">0</b><span>acessos hoje</span></div>
  </div>

  <h2>Últimos 14 dias</h2>
  <div class="panel"><div class="bars" id="bars"></div></div>

  <h2>Por IP</h2>
  <div class="panel"><table>
    <thead><tr><th>IP</th><th>Acessos</th><th>Local</th><th>Aparelho</th><th>Tela</th><th>Detalhes</th><th>Idioma · fuso</th><th>Primeiro</th><th>Último</th></tr></thead>
    <tbody id="ips"></tbody>
  </table></div>

  <h2>Acessos recentes</h2>
  <div class="panel"><table>
    <thead><tr><th>Quando</th><th>IP</th><th>Local</th><th>Aparelho</th><th>Tela</th><th>Detalhes</th><th>Idioma · fuso</th><th>Origem</th></tr></thead>
    <tbody id="recent"></tbody>
  </table></div>
</main>

<script>
(function(){
  var KEY = 'tracker_token';
  var $ = function(id){ return document.getElementById(id); };

  function td(text, cls){
    var c = document.createElement('td');
    c.textContent = text;
    if (cls) c.className = cls;
    return c;
  }
  function fmt(ts){
    return new Date(ts).toLocaleString('pt-BR', {
      timeZone:'America/Sao_Paulo', day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit'
    });
  }
  var IPHONES = {
    '320x568@2':'5, 5s, SE 1', '375x667@2':'6, 6s, 7, 8, SE 2, SE 3', '414x736@3':'6 Plus, 7 Plus, 8 Plus',
    '375x812@3':'X, XS, 11 Pro, 12 mini, 13 mini', '414x896@2':'XR, 11', '414x896@3':'XS Max, 11 Pro Max',
    '390x844@3':'12, 12 Pro, 13, 13 Pro, 14', '428x926@3':'12 Pro Max, 13 Pro Max, 14 Plus',
    '393x852@3':'14 Pro, 15, 15 Pro, 16', '430x932@3':'14 Pro Max, 15 Plus, 15 Pro Max, 16 Plus',
    '402x874@3':'16 Pro, 17, 17 Pro', '440x956@3':'16 Pro Max, 17 Pro Max', '420x912@3':'Air'
  };
  function osName(ua){
    if (ua.indexOf('iPhone') > -1) return 'iPhone';
    if (ua.indexOf('iPad') > -1) return 'iPad';
    if (ua.indexOf('Android') > -1) return 'Android';
    if (ua.indexOf('Windows') > -1) return 'Windows';
    if (ua.indexOf('Mac OS X') > -1 || ua.indexOf('Macintosh') > -1) return 'Mac';
    if (ua.indexOf('Linux') > -1) return 'Linux';
    return '?';
  }
  function browserName(ua){
    if (ua.indexOf('SamsungBrowser') > -1) return 'Samsung Internet';
    if (ua.indexOf('Edg/') > -1 || ua.indexOf('EdgA/') > -1 || ua.indexOf('EdgiOS/') > -1) return 'Edge';
    if (ua.indexOf('OPR/') > -1) return 'Opera';
    if (ua.indexOf('CriOS') > -1 || ua.indexOf('Chrome') > -1) return 'Chrome';
    if (ua.indexOf('FxiOS') > -1 || ua.indexOf('Firefox') > -1) return 'Firefox';
    if (ua.indexOf('Safari') > -1) return 'Safari';
    return '';
  }
  function device(r){
    var ua = r.ua || '';
    var os = osName(ua), parts = [];
    var major = parseInt(r.osver, 10);
    var guess = (os === 'iPhone' && !r.model) ? IPHONES[r.screen] : '';
    if (r.model) parts.push(r.model);
    else if (guess) parts.push('iPhone (provável: ' + guess + ')');
    var osLabel = os;
    if (os === 'Windows' && major) osLabel = major >= 13 ? 'Windows 11' : 'Windows 10';
    else if (major) osLabel = os + ' ' + major;
    parts.push(guess ? 'iOS' : osLabel);
    var br = browserName(ua);
    if (br) parts.push(br);
    return parts.join(' · ');
  }
  function extras(r){
    var a = [];
    if (r.cores) a.push(r.cores + ' núcleos');
    if (r.mem) a.push('~' + r.mem + ' GB');
    if (r.net) a.push(r.net);
    if (r.arch) a.push(r.arch);
    return a.join(' · ') || '—';
  }
  function langTz(r){
    return [r.lang, r.tz].filter(Boolean).join(' · ') || '—';
  }
  function place(r){
    return [r.city, r.country].filter(Boolean).join(', ') || '—';
  }
  function origin(r){
    if (!r.referrer) return 'direto';
    try { return new URL(r.referrer).hostname; } catch(e){ return r.referrer; }
  }

  function renderBars(days){
    var map = {}; days.forEach(function(d){ map[d.d] = d.n; });
    var list = [], now = Date.now() - 3*3600*1000;
    for (var i = 13; i >= 0; i--){
      var key = new Date(now - i*86400000).toISOString().slice(0,10);
      list.push({ d:key, n: map[key] || 0 });
    }
    var max = Math.max.apply(null, list.map(function(x){ return x.n; }).concat([1]));
    var box = $('bars'); box.textContent = '';
    list.forEach(function(x){
      var col = document.createElement('div'); col.className = 'bar';
      var num = document.createElement('em'); num.textContent = x.n || '';
      var bar = document.createElement('i'); bar.style.height = Math.round(x.n / max * 90) + '%';
      var lab = document.createElement('small'); lab.textContent = x.d.slice(8); col.title = x.d.slice(8) + '/' + x.d.slice(5,7) + ': ' + x.n;
      col.appendChild(num); col.appendChild(bar); col.appendChild(lab);
      box.appendChild(col);
    });
  }

  function render(s){
    $('c-total').textContent = s.total;
    $('c-unique').textContent = s.unique;
    $('c-today').textContent = s.today;
    renderBars(s.days);

    var ips = $('ips'); ips.textContent = '';
    s.ips.forEach(function(r){
      var tr = document.createElement('tr');
      tr.appendChild(td(r.ip || '—'));
      tr.appendChild(td(r.n));
      tr.appendChild(td(place(r)));
      tr.appendChild(td(device(r), 'wrap'));
      tr.appendChild(td(r.screen || '—'));
      tr.appendChild(td(extras(r)));
      tr.appendChild(td(langTz(r)));
      tr.appendChild(td(fmt(r.first)));
      tr.appendChild(td(fmt(r.last)));
      ips.appendChild(tr);
    });

    var rec = $('recent'); rec.textContent = '';
    s.recent.forEach(function(r){
      var tr = document.createElement('tr');
      tr.appendChild(td(fmt(r.ts)));
      tr.appendChild(td(r.ip || '—'));
      tr.appendChild(td(place(r)));
      tr.appendChild(td(device(r), 'wrap'));
      tr.appendChild(td(r.screen || '—'));
      tr.appendChild(td(extras(r)));
      tr.appendChild(td(langTz(r)));
      tr.appendChild(td(origin(r), 'wrap'));
      rec.appendChild(tr);
    });
    $('updated').textContent = 'Atualizado às ' +
      new Date().toLocaleTimeString('pt-BR', { timeZone:'America/Sao_Paulo', hour:'2-digit', minute:'2-digit' });
  }

  function load(token, fromLogin){
    return fetch('/api/stats', { headers:{ Authorization:'Bearer ' + token }, cache:'no-store' })
      .then(function(res){
        if (res.status === 401){
          try { sessionStorage.removeItem(KEY); } catch(e){}
          $('app').classList.add('hidden'); $('login').classList.remove('hidden');
          if (fromLogin) $('err').textContent = 'Senha incorreta.';
          return null;
        }
        if (!res.ok) throw new Error('erro ' + res.status);
        return res.json();
      })
      .then(function(data){
        if (!data) return;
        try { sessionStorage.setItem(KEY, token); } catch(e){}
        $('login').classList.add('hidden'); $('app').classList.remove('hidden');
        render(data);
      })
      .catch(function(){ $('err').textContent = 'Não foi possível carregar os dados.'; });
  }

  $('enter').addEventListener('click', function(){
    $('err').textContent = '';
    var t = $('token').value.trim();
    if (t) load(t, true);
  });
  $('token').addEventListener('keydown', function(e){ if (e.key === 'Enter') $('enter').click(); });
  $('refresh').addEventListener('click', function(){
    var t = ''; try { t = sessionStorage.getItem(KEY) || ''; } catch(e){}
    if (t) load(t, false);
  });

  var saved = ''; try { saved = sessionStorage.getItem(KEY) || ''; } catch(e){}
  if (saved) load(saved, false);
})();
</script>
</body>
</html>`;
