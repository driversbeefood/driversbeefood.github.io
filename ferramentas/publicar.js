// DRIVERS BEEFOOD — prepara a versão online (GitHub Pages) do PROJETO DEFINITIVO
// Uso: node publicar.js            (só gera em ..\publicado)
//      node publicar.js --enviar   (gera e envia para o GitHub)
// Tudo é criptografado com AES-256-GCM usando a chave de privado\chave.txt.
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { execFileSync } = require('child_process');

const RAIZ = path.resolve(__dirname, '..');
const ORIGEM = path.resolve(RAIZ, '..', 'PROJETO DEFINITIVO', 'site');
const SAIDA = process.env.DRIVERS_SAIDA || path.join(RAIZ, 'publicado'); // DRIVERS_SAIDA: só para testes
const WEB = path.join(__dirname, 'web');
const ARQ_CHAVE = process.env.DRIVERS_CHAVE || path.join(RAIZ, 'privado', 'chave.txt');
const ENDERECO = 'https://driversbeefood.github.io/';
const ORG = 'driversbeefood';
const REPOS = { raiz: 'driversbeefood.github.io', arquivos1: 'arquivos1', arquivos2: 'arquivos2' };
const PARTE = 32 * 1024 * 1024;             // tamanho de cada pedaço criptografado
const BINARIOS = /\.(exe|zip|rar|7z|msi|dll|bin|iso)$/i;
const MIME = {
  html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml',
  pdf: 'application/pdf', txt: 'text/plain; charset=utf-8', json: 'application/json',
  zip: 'application/zip', rar: 'application/vnd.rar', exe: 'application/vnd.microsoft.portable-executable'
};

if (!fs.existsSync(ORIGEM)) { console.error('Não achei o site em: ' + ORIGEM); process.exit(1); }
fs.mkdirSync(path.dirname(ARQ_CHAVE), { recursive: true });
if (!fs.existsSync(ARQ_CHAVE)) fs.writeFileSync(ARQ_CHAVE, crypto.randomBytes(24).toString('base64url'));
const CHAVE = fs.readFileSync(ARQ_CHAVE, 'utf8').trim();
const K = crypto.createHash('sha256').update(CHAVE).digest();
const hmac = s => crypto.createHmac('sha256', K).update(s).digest();

function cifrar(dados, iv) {
  const c = crypto.createCipheriv('aes-256-gcm', K, iv);
  return Buffer.concat([iv, c.update(dados), c.final(), c.getAuthTag()]);
}
function listar(dir, base = '') {
  let r = [];
  for (const n of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? base + '/' + n.name : n.name;
    if (n.isDirectory()) r = r.concat(listar(path.join(dir, n.name), rel)); else r.push(rel);
  }
  return r;
}

// Links com o atributo "download" não passam pelo service worker: o navegador pede direto ao GitHub,
// recebe 404 e diz que o arquivo não existe no site. Online, o atributo vira ?baixar=1 e o sw.js manda baixar.
function conteudo(rel) {
  const buf = fs.readFileSync(path.join(ORIGEM, rel));
  if (!/\.html$/i.test(rel)) return buf;
  const html = buf.toString('utf8').replace(/href="([^"]+)" download>/g, 'href="$1?baixar=1">');
  if (/<a\b[^>]*\sdownload[\s=>]/i.test(html)) throw new Error('Link com atributo download não convertido em ' + rel);
  return Buffer.from(html);
}

// ---------- 1. conteúdo criptografado ----------
for (const d of Object.keys(REPOS)) fs.mkdirSync(path.join(SAIDA, d), { recursive: true });
fs.mkdirSync(path.join(SAIDA, 'raiz', 'c'), { recursive: true });

const lista = listar(ORIGEM).map(rel => ({ rel, tam: fs.statSync(path.join(ORIGEM, rel)).size }));
const grandes = lista.filter(a => BINARIOS.test(a.rel)).sort((a, b) => b.tam - a.tam || (a.rel < b.rel ? -1 : 1));
const carga = { arquivos1: 0, arquivos2: 0 }, destino = {};
// arquivo que já está publicado continua na mesma parte (não reenvia nem some durante a atualização)
const idDe = rel => { const b = fs.readFileSync(path.join(ORIGEM, rel)); return hmac('id:' + rel + ':' + crypto.createHash('sha256').update(b).digest('hex')).toString('hex').slice(0, 32); };
const novosGrandes = [];
for (const a of grandes) {
  const id = idDe(a.rel);
  const r = ['arquivos1', 'arquivos2'].find(p => fs.existsSync(path.join(SAIDA, p, id + '.0.bin')));
  if (r) { destino[a.rel] = r; carga[r] += a.tam; } else novosGrandes.push(a);
}
for (const a of novosGrandes) { const r = carga.arquivos1 <= carga.arquivos2 ? 'arquivos1' : 'arquivos2'; destino[a.rel] = r; carga[r] += a.tam; }

const manifesto = { v: 1, gerado: new Date().toISOString(), arquivos: {} };
const usados = { raiz: new Set(), arquivos1: new Set(), arquivos2: new Set() };
let novos = 0;
for (const a of lista) {
  const buf = conteudo(a.rel);
  const sha = crypto.createHash('sha256').update(buf).digest('hex');
  const id = hmac('id:' + a.rel + ':' + sha).toString('hex').slice(0, 32);
  const repo = destino[a.rel] || 'raiz';
  const pasta = repo === 'raiz' ? path.join(SAIDA, 'raiz', 'c') : path.join(SAIDA, repo);
  const n = Math.max(1, Math.ceil(buf.length / PARTE));
  for (let i = 0; i < n; i++) {
    const nome = id + '.' + i + '.bin';
    usados[repo].add(nome);
    const alvo = path.join(pasta, nome);
    if (fs.existsSync(alvo)) continue; // mesmo conteúdo = mesmo arquivo: não reenvia
    const iv = hmac('iv:' + sha + ':' + i).subarray(0, 12);
    fs.writeFileSync(alvo, cifrar(buf.subarray(i * PARTE, (i + 1) * PARTE), iv));
    novos++;
  }
  const ext = (a.rel.split('.').pop() || '').toLowerCase();
  manifesto.arquivos[a.rel] = {
    id, n, s: buf.length, t: MIME[ext] || 'application/octet-stream',
    d: repo === 'raiz' ? 'c/' : repo + '/', b: BINARIOS.test(a.rel) ? 1 : 0
  };
}
// apaga pedaços que não são mais usados
let removidos = 0;
for (const [repo, set] of Object.entries(usados)) {
  const pasta = repo === 'raiz' ? path.join(SAIDA, 'raiz', 'c') : path.join(SAIDA, repo);
  for (const f of fs.readdirSync(pasta)) if (f.endsWith('.bin') && !set.has(f)) { fs.unlinkSync(path.join(pasta, f)); removidos++; }
}
fs.writeFileSync(path.join(SAIDA, 'raiz', 'm.bin'), cifrar(Buffer.from(JSON.stringify(manifesto)), crypto.randomBytes(12)));

// ---------- 2. páginas abertas (sem conteúdo): entrada, service worker ----------
const indice = fs.readFileSync(path.join(ORIGEM, 'index.html'), 'utf8');
const banner = (indice.match(/<header class="banner"[\s\S]*?<\/header>/) || [''])[0];
const icone = (indice.match(/<link rel="icon"[^>]*>/) || [''])[0];
const entrada = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="referrer" content="no-referrer">
<title>BEEFOOD – Driver Bee</title>
${icone}
<link rel="stylesheet" href="estilo.css">
<script src="tema.js"></script>
<style>
  .entrada { position:relative; z-index:2; max-width:520px; margin:48px auto; padding:0 16px; }
  .entrada .cartao-e { background:var(--card); border:3px solid var(--preto); border-radius:18px; padding:28px; text-align:center; box-shadow:0 6px 0 rgba(30,26,18,.3); }
  .entrada h2 { margin:0 0 10px; font-size:26px; }
  .entrada p { margin:0; font-size:17px; }
  .carregando { text-align:center; font-weight:700; font-size:18px; position:relative; z-index:2; margin-top:40px; }
</style>
</head>
<body>
  <div class="enxame" id="enxame" aria-hidden="true"></div>
  ${banner}
  <main class="entrada">
    <p class="carregando" id="carregando">Abrindo… 🐝</p>
    <div class="cartao-e" id="cartao" hidden role="alert">
      <h2 id="titulo">Acesso restrito</h2>
      <p id="msg">Use o link que você recebeu do suporte BeeFood.</p>
    </div>
  </main>
  <script>new MutationObserver(function(){document.getElementById('carregando').hidden=!document.getElementById('cartao').hidden;}).observe(document.getElementById('cartao'),{attributes:true});</script>
  <script src="abelhas.js"></script>
  <script src="entrada.js"></script>
</body>
</html>
`;
const R = path.join(SAIDA, 'raiz');
fs.writeFileSync(path.join(R, 'index.html'), entrada);
for (const f of ['sw.js', 'manter.js', 'entrada.js']) fs.copyFileSync(path.join(WEB, f), path.join(R, f));
for (const f of ['estilo.css', 'abelhas.js', 'tema.js']) fs.copyFileSync(path.join(ORIGEM, f), path.join(R, f));
fs.writeFileSync(path.join(R, '404.html'), `<!DOCTYPE html><meta charset="utf-8"><meta name="robots" content="noindex"><title>BEEFOOD – Driver Bee</title>
<script>var p=location.pathname;location.replace(p.indexOf('/p/')===0?'/?ir='+encodeURIComponent(p):'/');</script>`);
for (const d of Object.keys(REPOS)) {
  fs.writeFileSync(path.join(SAIDA, d, '.nojekyll'), '');
  fs.writeFileSync(path.join(SAIDA, d, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
}
fs.writeFileSync(path.join(SAIDA, 'arquivos1', 'README.md'), 'Arquivos criptografados do site DRIVERS BEEFOOD (parte 1).\n');
fs.writeFileSync(path.join(SAIDA, 'arquivos2', 'README.md'), 'Arquivos criptografados do site DRIVERS BEEFOOD (parte 2).\n');
// cópia das ferramentas (sem chave) para ficar guardada no GitHub
fs.mkdirSync(path.join(R, 'ferramentas', 'web'), { recursive: true });
fs.copyFileSync(__filename, path.join(R, 'ferramentas', 'publicar.js'));
for (const f of fs.readdirSync(WEB)) fs.copyFileSync(path.join(WEB, f), path.join(R, 'ferramentas', 'web', f));
fs.writeFileSync(path.join(R, 'README.md'), 'Site DRIVERS BEEFOOD. Conteúdo criptografado: só abre com o link privado do time de suporte.\n');

// ---------- 3. links do time ----------
if (!process.env.DRIVERS_CHAVE) fs.writeFileSync(path.join(RAIZ, 'privado', 'LINKS DO TIME.txt'),
`DRIVERS BEEFOOD · LINK PRIVADO DO TIME
======================================
Envie este link só para o time do suporte. Quem abrir uma vez fica com acesso
guardado no navegador; depois basta digitar ${ENDERECO.replace('https://', '')}.
Sem o link, o site mostra "Acesso restrito".

${ENDERECO}#chave=${CHAVE}
`);

const mb = n => (n / 1048576).toFixed(1) + ' MB';
const tamPasta = d => listar(d).filter(f => !f.startsWith('.git/')).reduce((s, f) => s + fs.statSync(path.join(d, f)).size, 0);
console.log(`${lista.length} arquivos no site · ${novos} pedaços novos · ${removidos} removidos`);
for (const d of Object.keys(REPOS)) console.log(`  ${REPOS[d].padEnd(26)} ${mb(tamPasta(path.join(SAIDA, d)))}`);

// ---------- 4. envio (opcional) ----------
if (process.argv.includes('--enviar')) {
  for (const [d, repo] of Object.entries(REPOS)) {
    const dir = path.join(SAIDA, d);
    const git = (...a) => execFileSync('git', a, { cwd: dir, stdio: ['ignore', 'pipe', 'pipe'], env: Object.assign({}, process.env, { GIT_TERMINAL_PROMPT: '0' }) }).toString();
    if (!fs.existsSync(path.join(dir, '.git'))) {
      git('init', '-q', '-b', 'main');
      git('config', 'user.name', 'Drivers BeeFood');
      git('config', 'user.email', 'drivers-beefood@users.noreply.github.com');
      git('config', 'core.autocrlf', 'false');
      git('config', 'http.postBuffer', '1048576000');
      git('remote', 'add', 'origin', `https://github.com/${ORG}/${repo}.git`);
    }
    git('add', '-A');
    if (!git('status', '--porcelain').trim()) { console.log(repo + ': nada novo'); continue; }
    git('commit', '-q', '-m', 'Atualização ' + new Date().toLocaleString('pt-BR'));
    console.log(repo + ': enviando…');
    execFileSync('git', ['push', '-q', '-u', 'origin', 'main'], { cwd: dir, stdio: 'inherit', env: Object.assign({}, process.env, { GIT_TERMINAL_PROMPT: '0' }) });
    console.log(repo + ': enviado ✓');
  }
}
