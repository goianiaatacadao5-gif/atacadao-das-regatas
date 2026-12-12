'use strict';
/* ATACADÃO DAS REGATAS — servidor
 * Regras da loja ficam AQUI (preço, frete, mínimo, WhatsApp). O navegador nunca define valores. */
const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
let sharp = null; try { sharp = require('sharp'); } catch (e) { console.warn('[aviso] sharp indisponível: uploads serão salvos sem otimização.'); }

const RULES = Object.freeze({
  storeName: 'ATACADÃO DAS REGATAS',
  unitPrice: 10.0,
  shipping: 30.0,
  minPieces: 10,
  maxPieces: 5000,
  maxPerLine: 1000,
  whatsapp: '5562991475492',
  whatsappDisplay: '(62) 99147-5492',
  sizes: ['P', 'M', 'G', 'GG', 'G1']
});

const PORT = process.env.PORT || 3000;
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'products.json');
const SEED_FILE = path.join(__dirname, 'seed', 'products.json');
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.createHash('sha256').update('sess:' + ADMIN_PASSWORD).digest('hex');
const IS_PROD = process.env.NODE_ENV === 'production';

/* Persistência opcional via GitHub (ideal para plano gratuito do Render) */
const GH_TOKEN = process.env.GITHUB_TOKEN || '';
const GH_REPO = process.env.GITHUB_REPO || ''; // formato: usuario/repositorio
const GH_BRANCH = process.env.GITHUB_BRANCH || 'main';
const GH_ENABLED = Boolean(GH_TOKEN && GH_REPO);

fs.mkdirSync(UPLOAD_DIR, { recursive: true });
if (!fs.existsSync(DB_FILE) && fs.existsSync(SEED_FILE)) {
  fs.copyFileSync(SEED_FILE, DB_FILE);
}

let products = fs.existsSync(DB_FILE) ? JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) : [];
let ghQueue = Promise.resolve();

function saveLocal() {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(products, null, 2));
  fs.renameSync(tmp, DB_FILE);
}

async function ghGetFile(repoPath) {
  const [owner, repo] = GH_REPO.split('/');
  const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${repoPath}?ref=${encodeURIComponent(GH_BRANCH)}`;
  const res = await fetch(url, {
    headers: {
      'Authorization': `Bearer ${GH_TOKEN}`,
      'Accept': 'application/vnd.github+json',
      'User-Agent': 'atacadao-das-regatas-server'
    }
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GitHub GET ${repoPath} falhou (${res.status})`);
  return res.json();
}

async function ghPutFile(repoPath, buffer, message) {
  const [owner, repo] = GH_REPO.split('/');
  const existing = await ghGetFile(repoPath).catch(() => null);
  const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${repoPath}`;
  const body = {
    message,
    content: Buffer.from(buffer).toString('base64'),
    branch: GH_BRANCH,
    ...(existing && existing.sha ? { sha: existing.sha } : {})
  };
  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      'Authorization': `Bearer ${GH_TOKEN}`,
      'Accept': 'application/vnd.github+json',
      'Content-Type': 'application/json',
      'User-Agent': 'atacadao-das-regatas-server'
    },
    body: JSON.stringify(body)
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`GitHub PUT ${repoPath} falhou (${res.status}): ${errText}`);
  }
}

function enqueueGitHub(task) {
  if (!GH_ENABLED) return Promise.resolve();
  ghQueue = ghQueue.then(task).catch(err => {
    console.error('[github-sync]', err.message);
  });
  return ghQueue;
}

async function syncProductsFromGitHubOnBoot() {
  if (!GH_ENABLED) return;
  try {
    const remote = await ghGetFile('data/products.json');
    if (remote && remote.content) {
      const decoded = Buffer.from(remote.content, 'base64').toString('utf8');
      const parsed = JSON.parse(decoded);
      if (Array.isArray(parsed)) {
        products = parsed;
        saveLocal();
        console.log('[github-sync] Catálogo carregado do GitHub.');
      }
    }
  } catch (err) {
    console.warn('[github-sync] Não foi possível ler data/products.json no boot:', err.message);
  }
}

function save() {
  saveLocal();
  if (GH_ENABLED) {
    const snapshot = JSON.stringify(products, null, 2);
    enqueueGitHub(() => ghPutFile('data/products.json', Buffer.from(snapshot, 'utf8'), 'Atualiza catálogo via painel admin'));
  }
}

const money = n => 'R$ ' + n.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const clean = (v, max = 120) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);

/* ---------- app ---------- */
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '200kb' }));
app.use((req, res, next) => {
  res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'SAMEORIGIN', 'Referrer-Policy': 'strict-origin-when-cross-origin' });
  next();
});

/* limitador simples por IP */
const hits = new Map();
function limit(name, max, windowMs) {
  return (req, res, next) => {
    const k = name + ':' + req.ip, now = Date.now();
    const arr = (hits.get(k) || []).filter(t => now - t < windowMs);
    if (arr.length >= max) return res.status(429).json({ error: 'Muitas tentativas. Aguarde um pouco e tente de novo.' });
    arr.push(now); hits.set(k, arr); next();
  };
}
setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (!v.some(t => now - t < 3600e3)) hits.delete(k); }, 600e3).unref();

/* ---------- API pública ---------- */
const publicProduct = p => ({ id: p.id, model: p.model, name: p.name, color: p.color, colorHex: p.colorHex, images: p.images, description: p.description, sizes: p.sizes });
app.get('/api/config', (req, res) => {
  const { unitPrice, shipping, minPieces, whatsappDisplay, whatsapp, sizes, storeName } = RULES;
  res.json({ unitPrice, shipping, minPieces, whatsappDisplay, whatsapp, sizes, storeName });
});
app.get('/api/products', (req, res) => {
  res.set('Cache-Control', 'no-cache');
  res.json(products.filter(p => p.active).map(publicProduct));
});

/* valida carrinho e calcula tudo no servidor */
function priceCart(rawItems) {
  if (!Array.isArray(rawItems) || !rawItems.length) throw new Error('Seu carrinho está vazio.');
  if (rawItems.length > 400) throw new Error('Carrinho grande demais.');
  const lines = []; let pieces = 0;
  for (const it of rawItems) {
    const p = products.find(x => x.id === String(it && it.id) && x.active);
    if (!p) throw new Error('Um dos produtos do carrinho não está mais disponível. Atualize a página.');
    const size = String(it.size);
    if (!p.sizes.includes(size)) throw new Error(`Tamanho ${clean(size, 5)} indisponível para ${p.name}.`);
    const qty = Number(it.qty);
    if (!Number.isInteger(qty) || qty < 1 || qty > RULES.maxPerLine) throw new Error('Quantidade inválida no carrinho.');
    const ex = lines.find(l => l.p.id === p.id && l.size === size);
    if (ex) ex.qty += qty; else lines.push({ p, size, qty });
    pieces += qty;
  }
  if (pieces > RULES.maxPieces) throw new Error(`Para pedidos acima de ${RULES.maxPieces} peças, chame a loja no WhatsApp.`);
  const subtotal = pieces * RULES.unitPrice;
  return { lines, pieces, subtotal, shipping: RULES.shipping, total: subtotal + RULES.shipping };
}

const UFS = ['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'];
function validateCustomer(c) {
  c = c || {};
  const d = {
    nome: clean(c.nome, 100), whatsapp: String(c.whatsapp || '').replace(/\D/g, ''), cep: String(c.cep || '').replace(/\D/g, ''),
    estado: clean(c.estado, 2).toUpperCase(), cidade: clean(c.cidade, 80), bairro: clean(c.bairro, 80), rua: clean(c.rua, 120),
    numero: clean(c.numero, 15), complemento: clean(c.complemento, 80), referencia: clean(c.referencia, 120)
  };
  const err = {};
  if (d.nome.split(/\s+/).filter(Boolean).length < 2) err.nome = 'Informe seu nome completo.';
  if (!/^\d{10,11}$/.test(d.whatsapp.replace(/^55(?=\d{10,11}$)/, ''))) err.whatsapp = 'Informe um WhatsApp válido com DDD.';
  if (!/^\d{8}$/.test(d.cep)) err.cep = 'CEP deve ter 8 números.';
  if (!UFS.includes(d.estado)) err.estado = 'Escolha o estado.';
  if (d.cidade.length < 2) err.cidade = 'Informe a cidade.';
  if (d.bairro.length < 2) err.bairro = 'Informe o bairro.';
  if (d.rua.length < 2) err.rua = 'Informe a rua ou avenida.';
  if (!d.numero) err.numero = 'Informe o número (ou S/N).';
  if (d.referencia.length < 3) err.referencia = 'Informe um ponto de referência.';
  return { d, err };
}

function buildMessage(d, cart) {
  const fmtCep = d.cep.replace(/^(\d{5})(\d{3})$/, '$1-$2');
  const L = [];
  L.push('*NOVO PEDIDO — ATACADÃO DAS REGATAS*', '', '*DADOS DO CLIENTE:*', '', `Nome completo: ${d.nome}`, `WhatsApp: ${d.whatsapp}`, '',
    '*ENDEREÇO DE ENTREGA:*', '', `CEP: ${fmtCep}`, `Estado: ${d.estado}`, `Cidade: ${d.cidade}`, `Bairro: ${d.bairro}`, `Rua: ${d.rua}`, `Número: ${d.numero}`,
    `Complemento: ${d.complemento || '—'}`, `Ponto de referência: ${d.referencia}`, '', '*PRODUTOS ESCOLHIDOS:*', '');
  cart.lines.forEach((l, i) => {
    L.push(`Produto ${i + 1}:`, `Modelo: ${l.p.model}`, `Cor: ${l.p.color}`, `Tamanho: ${l.size}`, `Quantidade: ${l.qty}`, '');
  });
  L.push('*RESUMO DA COMPRA:*', '', `Quantidade total de peças: ${cart.pieces}`, `Valor unitário: ${money(RULES.unitPrice)}`, `Subtotal: ${money(cart.subtotal)}`,
    `Frete fixo: ${money(cart.shipping)}`, '', `*VALOR TOTAL DO PEDIDO: ${money(cart.total)}*`);
  return L.join('\n');
}

function summary(cart) {
  return { pieces: cart.pieces, unitPrice: RULES.unitPrice, subtotal: cart.subtotal, shipping: cart.shipping, total: cart.total, missing: Math.max(0, RULES.minPieces - cart.pieces) };
}

app.post('/api/cart/price', limit('price', 120, 60e3), (req, res) => {
  try { res.json(summary(priceCart(req.body && req.body.items))); } catch (e) { res.status(400).json({ error: e.message }); }
});

app.post('/api/checkout', limit('checkout', 20, 60e3), (req, res) => {
  try {
    const cart = priceCart(req.body && req.body.items);
    if (cart.pieces < RULES.minPieces) return res.status(400).json({ error: `Pedido mínimo: ${RULES.minPieces} peças. Faltam ${RULES.minPieces - cart.pieces}.` });
    const { d, err } = validateCustomer(req.body && req.body.customer);
    if (Object.keys(err).length) return res.status(422).json({ error: 'Confira os campos destacados.', fields: err });
    const message = buildMessage(d, cart);
    const url = `https://wa.me/${RULES.whatsapp}?text=${encodeURIComponent(message)}`;
    res.json({ url, message, ...summary(cart) });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

/* ---------- administração ---------- */
const COOKIE = 'adm';
const sign = v => crypto.createHmac('sha256', SESSION_SECRET).update(v).digest('hex');
function makeToken() { const exp = String(Date.now() + 8 * 3600e3); return exp + '.' + sign(exp); }
function validToken(t) {
  if (!t) return false; const [exp, sig] = t.split('.'); if (!exp || !sig) return false;
  const ok = sig.length === 64 && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(sign(exp)));
  return ok && Number(exp) > Date.now();
}
const cookies = req => Object.fromEntries((req.headers.cookie || '').split(';').map(c => c.trim().split('=')).filter(a => a[0]).map(a => [a[0], a.slice(1).join('=')]));
function auth(req, res, next) {
  if (!ADMIN_PASSWORD) return res.status(503).json({ error: 'Painel desativado: defina a variável ADMIN_PASSWORD no servidor.' });
  if (!validToken(cookies(req)[COOKIE])) return res.status(401).json({ error: 'Faça login.' });
  if (req.method !== 'GET' && req.get('X-Requested-With') !== 'admin') return res.status(403).json({ error: 'Requisição inválida.' });
  next();
}
app.post('/api/admin/login', limit('login', 8, 5 * 60e3), (req, res) => {
  if (!ADMIN_PASSWORD) return res.status(503).json({ error: 'Painel desativado: defina a variável ADMIN_PASSWORD no servidor.' });
  const a = crypto.createHash('sha256').update(String(req.body && req.body.password || '')).digest();
  const b = crypto.createHash('sha256').update(ADMIN_PASSWORD).digest();
  if (!crypto.timingSafeEqual(a, b)) return res.status(401).json({ error: 'Senha incorreta.' });
  res.set('Set-Cookie', `${COOKIE}=${makeToken()}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${IS_PROD ? '; Secure' : ''}`);
  res.json({ ok: true });
});
app.post('/api/admin/logout', (req, res) => { res.set('Set-Cookie', `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`); res.json({ ok: true }); });
app.get('/api/admin/session', (req, res) => res.json({ enabled: !!ADMIN_PASSWORD, logged: !!ADMIN_PASSWORD && validToken(cookies(req)[COOKIE]) }));
app.get('/api/admin/products', auth, (req, res) => res.json(products));

function normalize(b, base = {}) {
  const out = { ...base };
  if (b.name !== undefined) out.name = clean(b.name, 100);
  if (b.model !== undefined) out.model = clean(b.model, 60);
  if (b.color !== undefined) out.color = clean(b.color, 40);
  if (b.colorHex !== undefined) out.colorHex = /^#[0-9a-fA-F]{6}$/.test(b.colorHex) ? b.colorHex : (base.colorHex || '#cccccc');
  if (b.description !== undefined) out.description = clean(b.description, 400);
  if (b.active !== undefined) out.active = !!b.active;
  if (b.sizes !== undefined) out.sizes = RULES.sizes.filter(s => Array.isArray(b.sizes) && b.sizes.includes(s));
  if (b.images !== undefined) out.images = (Array.isArray(b.images) ? b.images : []).filter(u => /^\/(img\/p|img|uploads)\/[\w.-]+\.(webp|jpg|jpeg|png)$/i.test(u)).slice(0, 8);
  if (!out.name || !out.model || !out.color) throw new Error('Preencha nome, modelo e cor.');
  if (!out.sizes || !out.sizes.length) throw new Error('Marque pelo menos um tamanho.');
  if (!out.images || !out.images.length) throw new Error('Adicione pelo menos uma foto.');
  return out;
}
app.post('/api/admin/products', auth, (req, res) => {
  try {
    const p = normalize({ active: true, sizes: RULES.sizes, colorHex: '#cccccc', description: '', ...req.body });
    p.id = 'p-' + crypto.randomBytes(5).toString('hex');
    products.unshift(p); save(); res.json(p);
  } catch (e) { res.status(400).json({ error: e.message }); }
});
app.put('/api/admin/products/:id', auth, (req, res) => {
  const i = products.findIndex(p => p.id === req.params.id);
  if (i < 0) return res.status(404).json({ error: 'Produto não encontrado.' });
  try { products[i] = normalize(req.body, products[i]); save(); res.json(products[i]); } catch (e) { res.status(400).json({ error: e.message }); }
});
app.delete('/api/admin/products/:id', auth, (req, res) => {
  const n = products.length; products = products.filter(p => p.id !== req.params.id);
  if (products.length === n) return res.status(404).json({ error: 'Produto não encontrado.' });
  save(); res.json({ ok: true });
});

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1 } });
app.post('/api/admin/upload', auth, upload.single('foto'), async (req, res) => {
  try {
    if (!req.file) throw new Error('Envie uma imagem.');
    if (!/^image\/(jpeg|png|webp)$/.test(req.file.mimetype)) throw new Error('Use JPG, PNG ou WEBP.');
    const id = 'u-' + crypto.randomBytes(6).toString('hex');
    if (sharp) {
      const mainBuf = await sharp(req.file.buffer).rotate().resize(900, 1200, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
      const thumbBuf = await sharp(req.file.buffer).rotate().resize(480, 640, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 74 }).toBuffer();
      const mainName = `${id}.webp`;
      const thumbName = `${id}-t.webp`;
      fs.writeFileSync(path.join(UPLOAD_DIR, mainName), mainBuf);
      fs.writeFileSync(path.join(UPLOAD_DIR, thumbName), thumbBuf);
      if (GH_ENABLED) {
        await Promise.all([
          enqueueGitHub(() => ghPutFile(`data/uploads/${mainName}`, mainBuf, `Upload ${mainName}`)),
          enqueueGitHub(() => ghPutFile(`data/uploads/${thumbName}`, thumbBuf, `Upload ${thumbName}`))
        ]);
      }
      return res.json({ url: `/uploads/${mainName}` });
    }
    const ext = req.file.mimetype === 'image/png' ? 'png' : req.file.mimetype === 'image/webp' ? 'webp' : 'jpg';
    const fileName = `${id}.${ext}`;
    fs.writeFileSync(path.join(UPLOAD_DIR, fileName), req.file.buffer);
    if (GH_ENABLED) {
      await enqueueGitHub(() => ghPutFile(`data/uploads/${fileName}`, req.file.buffer, `Upload ${fileName}`));
    }
    res.json({ url: `/uploads/${fileName}` });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

/* ---------- arquivos estáticos ---------- */
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '30d', immutable: true }));
app.use('/img', express.static(path.join(__dirname, 'public/img'), { maxAge: '30d' }));
app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, 'public/admin.html')));
app.use(express.static(path.join(__dirname, 'public'), { maxAge: '5m', extensions: ['html'] }));
app.use((req, res) => res.status(404).sendFile(path.join(__dirname, 'public/index.html')));

if (require.main === module) {
  (async () => {
    await syncProductsFromGitHubOnBoot();
    app.listen(PORT, () => {
      console.log(`${RULES.storeName} no ar: http://localhost:${PORT}`);
      console.log(ADMIN_PASSWORD ? `Painel: http://localhost:${PORT}/admin` : '[aviso] ADMIN_PASSWORD não definida — painel administrativo desativado.');
    });
  })();
}
module.exports = { app, RULES, priceCart, buildMessage };
