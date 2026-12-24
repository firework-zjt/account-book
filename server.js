import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { exec } from 'node:child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'accounts.json');
const SECURITY_FILE = path.join(DATA_DIR, 'security.json');
const BACKUPS_DIR = path.join(DATA_DIR, 'backups');
const MAX_BACKUPS = 10;
const PUBLIC_DIR = path.join(__dirname, 'public');

const HOST = '127.0.0.1';
const PORT = Number(process.env.PORT) || 3210;
const MAX_BODY_BYTES = 1024 * 1024;

const LIMITS = { title: 100, account: 200, password: 200 };
const MIN_MASTER_LENGTH = 4;
const ENC_PREFIX = 'enc:v1:';
const VERIFIER_TEXT = 'account-book-unlock-v1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

// 主密码解锁后密钥只保存在内存中，进程退出即丢失
let sessionKey = null;

function ensureDataDir() {
  fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  try {
    fs.chmodSync(DATA_DIR, 0o700);
  } catch {
    // 某些文件系统不支持修改权限，忽略
  }
}

function readAccounts() {
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
}

function backupAccounts() {
  if (!fs.existsSync(DATA_FILE)) return;
  fs.mkdirSync(BACKUPS_DIR, { recursive: true, mode: 0o700 });
  try {
    fs.chmodSync(BACKUPS_DIR, 0o700);
  } catch {
    // 忽略
  }
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const dest = path.join(BACKUPS_DIR, `accounts-${stamp}.json`);
  fs.copyFileSync(DATA_FILE, dest);
  fs.chmodSync(dest, 0o600);

  const files = fs
    .readdirSync(BACKUPS_DIR)
    .filter((name) => name.startsWith('accounts-') && name.endsWith('.json'))
    .sort();
  while (files.length > MAX_BACKUPS) {
    fs.unlinkSync(path.join(BACKUPS_DIR, files.shift()));
  }
}

function writeAccounts(accounts, { backup = true } = {}) {
  ensureDataDir();
  if (backup) backupAccounts();
  const tmp = `${DATA_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(accounts, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, DATA_FILE);
  try {
    fs.chmodSync(DATA_FILE, 0o600);
  } catch {
    // 忽略
  }
}

function isEncrypted(value) {
  return typeof value === 'string' && value.startsWith(ENC_PREFIX);
}

function deriveKey(masterPassword, salt) {
  return crypto.scryptSync(masterPassword, salt, 32);
}

function encryptValue(key, plaintext) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${ENC_PREFIX}${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptValue(key, value) {
  if (!isEncrypted(value)) throw new Error('不是已加密的数据');
  const parts = value.slice(ENC_PREFIX.length).split(':');
  if (parts.length !== 3) throw new Error('加密数据格式不正确');
  const [ivHex, tagHex, dataHex] = parts;
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  return Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]).toString('utf8');
}

function readSecurity() {
  try {
    const raw = fs.readFileSync(SECURITY_FILE, 'utf8');
    const data = JSON.parse(raw);
    if (!data || typeof data.salt !== 'string' || !data.verifier || typeof data.verifier !== 'string') {
      throw new Error('安全配置文件格式不正确');
    }
    return data;
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
}

function createSecurity(masterPassword) {
  ensureDataDir();
  const salt = crypto.randomBytes(16);
  const key = deriveKey(masterPassword, salt);
  const security = {
    version: 1,
    salt: salt.toString('hex'),
    verifier: encryptValue(key, VERIFIER_TEXT),
  };
  fs.writeFileSync(SECURITY_FILE, JSON.stringify(security, null, 2), { mode: 0o600 });
  try {
    fs.chmodSync(SECURITY_FILE, 0o600);
  } catch {
    // 忽略
  }
  return key;
}

function verifyMasterPassword(masterPassword, security) {
  try {
    const key = deriveKey(masterPassword, Buffer.from(security.salt, 'hex'));
    return decryptValue(key, security.verifier) === VERIFIER_TEXT ? key : null;
  } catch {
    return null;
  }
}

function migratePlaintextPasswords(key) {
  const accounts = readAccounts();
  let changed = false;
  const migrated = accounts.map((item) => {
    if (item && typeof item.password === 'string' && item.password && !isEncrypted(item.password)) {
      changed = true;
      return { ...item, password: encryptValue(key, item.password) };
    }
    return item;
  });
  // 不备份明文旧文件，避免备份目录残留明文密码
  if (changed) writeAccounts(migrated, { backup: false });
}

function decryptRecord(record, key) {
  if (!record || typeof record !== 'object') return record;
  const out = { ...record };
  if (isEncrypted(out.password)) {
    try {
      out.password = decryptValue(key, out.password);
    } catch {
      out.password = '';
    }
  }
  return out;
}

function normalizeRecord(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { error: '数据格式不正确' };
  }
  const pick = (key) => (typeof input[key] === 'string' ? input[key].trim() : '');
  const record = {
    title: pick('title'),
    account: pick('account'),
    password: pick('password'),
  };
  if (!record.title) return { error: '请填写名称' };
  const labels = { title: '名称', account: '账户', password: '密码' };
  for (const key of Object.keys(LIMITS)) {
    if (record[key].length > LIMITS[key]) {
      return { error: `${labels[key]}不能超过 ${LIMITS[key]} 个字` };
    }
  }
  return { record };
}

function isValidDate(value) {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(data));
}

function sendError(res, status, message) {
  sendJson(res, status, { error: message });
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('请求内容过大'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (size === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(Object.assign(new Error('请求内容不是合法的 JSON'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

// 只接受 application/json，避免其他网页通过简单请求跨站写数据
function ensureJsonRequest(req) {
  const type = String(req.headers['content-type'] || '').toLowerCase();
  if (!type.includes('application/json')) {
    throw Object.assign(new Error('请求格式必须为 application/json'), { status: 415 });
  }
}

function ensureUnlocked() {
  if (!sessionKey) {
    throw Object.assign(new Error('请先输入主密码解锁'), { status: 401 });
  }
}

function backupFileName() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `accounts-backup-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}.json`;
}

async function handleAccountRoutes(req, res, pathname) {
  ensureUnlocked();

  if (pathname === '/api/accounts') {
    if (req.method === 'GET') {
      const accounts = readAccounts()
        .map((item) => decryptRecord(item, sessionKey))
        .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
      return sendJson(res, 200, { items: accounts });
    }
    if (req.method === 'POST') {
      ensureJsonRequest(req);
      const body = await readJsonBody(req);
      const { record, error } = normalizeRecord(body);
      if (error) return sendError(res, 400, error);
      const accounts = readAccounts();
      const now = new Date().toISOString();
      const base = {
        id: crypto.randomUUID(),
        title: record.title,
        account: record.account,
        createdAt: now,
        updatedAt: now,
      };
      accounts.push({
        ...base,
        password: record.password ? encryptValue(sessionKey, record.password) : '',
      });
      writeAccounts(accounts);
      return sendJson(res, 201, { item: { ...base, password: record.password } });
    }
    return sendError(res, 405, '不支持的请求方法');
  }

  const match = pathname.match(/^\/api\/accounts\/([^/]+)$/);
  if (match) {
    let id;
    try {
      id = decodeURIComponent(match[1]);
    } catch {
      return sendError(res, 400, '记录编号不正确');
    }
    const accounts = readAccounts();
    const index = accounts.findIndex((item) => item.id === id);

    if (req.method === 'PUT') {
      ensureJsonRequest(req);
      if (index === -1) return sendError(res, 404, '记录不存在或已被删除');
      const body = await readJsonBody(req);
      const { record, error } = normalizeRecord(body);
      if (error) return sendError(res, 400, error);
      const now = new Date().toISOString();
      const existing = accounts[index];
      const updated = {
        ...existing,
        title: record.title,
        account: record.account,
        password: record.password ? encryptValue(sessionKey, record.password) : '',
        updatedAt: now,
      };
      accounts[index] = updated;
      writeAccounts(accounts);
      return sendJson(res, 200, {
        item: {
          id: updated.id,
          title: updated.title,
          account: updated.account,
          password: record.password,
          createdAt: updated.createdAt,
          updatedAt: updated.updatedAt,
        },
      });
    }

    if (req.method === 'DELETE') {
      if (index === -1) return sendError(res, 404, '记录不存在或已被删除');
      accounts.splice(index, 1);
      writeAccounts(accounts);
      return sendJson(res, 200, { ok: true });
    }

    return sendError(res, 405, '不支持的请求方法');
  }

  if (pathname === '/api/export' && req.method === 'GET') {
    const security = readSecurity();
    const payload = {
      format: 'account-book-backup',
      version: 2,
      salt: security ? security.salt : '',
      exportedAt: new Date().toISOString(),
      accounts: readAccounts(),
    };
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="${backupFileName()}"`,
      'Cache-Control': 'no-store',
    });
    return res.end(JSON.stringify(payload, null, 2));
  }

  if (pathname === '/api/import' && req.method === 'POST') {
    ensureJsonRequest(req);
    const body = await readJsonBody(req);
    let list;
    let backupSalt = null;
    if (Array.isArray(body)) {
      list = body;
    } else if (body && Array.isArray(body.accounts)) {
      list = body.accounts;
      backupSalt = typeof body.salt === 'string' && body.salt ? body.salt : null;
    } else {
      return sendError(res, 400, '导入文件格式不正确，应为账号数组或包含 accounts 的对象');
    }

    const security = readSecurity();
    if (backupSalt && (!security || backupSalt !== security.salt)) {
      return sendError(res, 400, '这份备份来自其他设备或主密码，无法直接导入，请复制数据文件夹恢复');
    }

    const accounts = readAccounts();
    const existingIds = new Set(accounts.map((item) => item.id));
    let added = 0;
    let skipped = 0;
    const now = new Date().toISOString();

    for (const raw of list) {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        skipped += 1;
        continue;
      }
      const { record, error } = normalizeRecord({
        title: raw.title,
        account: raw.account,
        password: '',
      });
      if (error) {
        skipped += 1;
        continue;
      }

      const rawPassword = typeof raw.password === 'string' ? raw.password : '';
      let storedPassword = '';
      if (isEncrypted(rawPassword)) {
        try {
          decryptValue(sessionKey, rawPassword);
          storedPassword = rawPassword;
        } catch {
          skipped += 1;
          continue;
        }
      } else if (rawPassword) {
        if (rawPassword.length > LIMITS.password) {
          skipped += 1;
          continue;
        }
        storedPassword = encryptValue(sessionKey, rawPassword);
      }

      let id;
      if (typeof raw.id === 'string' && raw.id && !existingIds.has(raw.id)) {
        id = raw.id;
      } else if (typeof raw.id === 'string' && raw.id && existingIds.has(raw.id)) {
        skipped += 1;
        continue;
      } else {
        id = crypto.randomUUID();
      }
      existingIds.add(id);
      accounts.push({
        id,
        title: record.title,
        account: record.account,
        password: storedPassword,
        createdAt: isValidDate(raw.createdAt) ? raw.createdAt : now,
        updatedAt: isValidDate(raw.updatedAt) ? raw.updatedAt : now,
      });
      added += 1;
    }

    if (added > 0) writeAccounts(accounts);
    return sendJson(res, 200, { added, skipped });
  }

  return sendError(res, 404, '接口不存在');
}

async function handleApi(req, res, pathname) {
  if (pathname === '/api/state' && req.method === 'GET') {
    return sendJson(res, 200, {
      configured: readSecurity() !== null,
      unlocked: sessionKey !== null,
    });
  }

  if (pathname === '/api/setup' && req.method === 'POST') {
    ensureJsonRequest(req);
    if (readSecurity()) return sendError(res, 400, '已经设置过主密码');
    const body = await readJsonBody(req);
    const master = typeof body.password === 'string' ? body.password : '';
    if (master.length < MIN_MASTER_LENGTH) {
      return sendError(res, 400, `主密码至少需要 ${MIN_MASTER_LENGTH} 位`);
    }
    if (master.length > 200) return sendError(res, 400, '主密码不能超过 200 位');
    const key = createSecurity(master);
    sessionKey = key;
    migratePlaintextPasswords(key);
    return sendJson(res, 200, { ok: true });
  }

  if (pathname === '/api/unlock' && req.method === 'POST') {
    ensureJsonRequest(req);
    const security = readSecurity();
    if (!security) return sendError(res, 400, '还没有设置主密码');
    const body = await readJsonBody(req);
    const master = typeof body.password === 'string' ? body.password : '';
    const key = verifyMasterPassword(master, security);
    if (!key) return sendError(res, 401, '主密码不正确');
    sessionKey = key;
    migratePlaintextPasswords(key);
    return sendJson(res, 200, { ok: true });
  }

  if (pathname === '/api/lock' && req.method === 'POST') {
    sessionKey = null;
    return sendJson(res, 200, { ok: true });
  }

  return handleAccountRoutes(req, res, pathname);
}

function serveStatic(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return sendError(res, 405, '不支持的请求方法');
  }
  let rel;
  try {
    rel = decodeURIComponent(pathname);
  } catch {
    return sendError(res, 400, '请求地址不正确');
  }
  if (rel === '/') rel = '/index.html';
  const filePath = path.resolve(PUBLIC_DIR, `.${rel}`);
  if (filePath !== PUBLIC_DIR && !filePath.startsWith(PUBLIC_DIR + path.sep)) {
    return sendError(res, 403, '禁止访问');
  }
  fs.readFile(filePath, (err, content) => {
    if (err) {
      if (err.code === 'ENOENT' || err.code === 'EISDIR') return sendError(res, 404, '页面不存在');
      return sendError(res, 500, '读取文件失败');
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(req.method === 'HEAD' ? undefined : content);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${HOST}:${PORT}`);
    if (url.pathname.startsWith('/api/')) {
      await handleApi(req, res, url.pathname);
    } else {
      serveStatic(req, res, url.pathname);
    }
  } catch (err) {
    if (!err.status) console.error(err);
    if (!res.headersSent) {
      sendError(res, err.status || 500, err.status ? err.message : '服务器内部错误');
    } else {
      res.end();
    }
  }
});

function openBrowser(url) {
  const cmd =
    process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'start ""' : 'xdg-open';
  exec(`${cmd} "${url}"`, (err) => {
    if (err) console.log(`请手动在浏览器打开：${url}`);
  });
}

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`端口 ${PORT} 已被占用，可以使用其他端口启动：PORT=3211 node server.js`);
  } else {
    console.error('服务启动失败：', err.message);
  }
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  const address = `http://${HOST}:${PORT}`;
  console.log(`账号小本已启动：${address}`);
  if (process.env.NO_OPEN !== '1') openBrowser(address);
});
