const state = {
  accounts: [],
  keyword: '',
  editingId: null,
};

const $ = (id) => document.getElementById(id);

const els = {
  searchInput: $('searchInput'),
  stats: $('stats'),
  list: $('list'),
  empty: $('empty'),
  emptyTitle: document.querySelector('#empty .empty-title'),
  emptyDesc: document.querySelector('#empty .empty-desc'),
  emptyAddBtn: $('emptyAddBtn'),
  editor: $('editor'),
  editorForm: $('editorForm'),
  editorTitle: $('editorTitle'),
  closeEditorBtn: $('closeEditorBtn'),
  lockBtn: $('lockBtn'),
  lockDialog: $('lockDialog'),
  lockForm: $('lockForm'),
  lockTitle: $('lockTitle'),
  lockDesc: $('lockDesc'),
  lockPassword: $('lockPassword'),
  lockConfirm: $('lockConfirm'),
  lockConfirmWrap: $('lockConfirmWrap'),
  lockError: $('lockError'),
  lockSubmitBtn: $('lockSubmitBtn'),
  fieldTitle: $('fieldTitle'),
  fieldAccount: $('fieldAccount'),
  fieldPassword: $('fieldPassword'),
  togglePasswordBtn: $('togglePasswordBtn'),
  formError: $('formError'),
  importBtn: $('importBtn'),
  importInput: $('importInput'),
  exportBtn: $('exportBtn'),
  addBtn: $('addBtn'),
  cancelEditBtn: $('cancelEditBtn'),
  saveBtn: $('saveBtn'),
  toast: $('toast'),
};

async function api(path, options = {}) {
  const { noLockRedirect = false, ...fetchOptions } = options;
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...fetchOptions,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && !noLockRedirect) showLockScreen('unlock');
    throw new Error(data.error || `请求失败（${res.status}）`);
  }
  return data;
}

async function loadAccounts() {
  const { items } = await api('/api/accounts');
  state.accounts = Array.isArray(items) ? items : [];
  render();
}

function formatTime(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.add('show');
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => els.toast.classList.remove('show'), 2200);
}

async function copyText(text, message) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    textarea.remove();
  }
  showToast(message);
}

const MASK = '••••••••';

function renderValueRow(labelText, valueText, { masked = false, copyMessage }) {
  const row = document.createElement('div');
  row.className = 'card-row';

  const label = document.createElement('span');
  label.className = 'label';
  label.textContent = labelText;

  const value = document.createElement('span');
  value.className = 'field-value';
  value.textContent = masked ? MASK : valueText;

  row.append(label, value);

  if (masked) {
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'btn small quiet';
    toggle.textContent = '显示';
    toggle.addEventListener('click', () => {
      const shown = value.textContent === MASK;
      value.textContent = shown ? valueText : MASK;
      toggle.textContent = shown ? '隐藏' : '显示';
    });
    row.append(toggle);
  }

  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'btn small quiet';
  copyBtn.textContent = '复制';
  copyBtn.addEventListener('click', () => copyText(valueText, copyMessage));
  row.append(copyBtn);

  return row;
}

function avatarClass(title) {
  let hash = 0;
  for (const ch of title) hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
  return `av-${hash % 5}`;
}

function renderCard(account) {
  const card = document.createElement('article');
  card.className = 'card';

  const head = document.createElement('div');
  head.className = 'card-head';

  const avatar = document.createElement('div');
  avatar.className = `card-avatar ${avatarClass(account.title)}`;
  avatar.textContent = Array.from(account.title.trim())[0] || '?';

  const title = document.createElement('h3');
  title.className = 'card-title';
  title.textContent = account.title;

  head.append(avatar, title);
  card.appendChild(head);

  const body = document.createElement('div');
  body.className = 'card-body';

  if (account.account) {
    body.appendChild(renderValueRow('账户', account.account, { copyMessage: '已复制账户' }));
  }

  if (account.password) {
    body.appendChild(
      renderValueRow('密码', account.password, { masked: true, copyMessage: '已复制密码' })
    );
  }

  if (body.childElementCount > 0) card.appendChild(body);

  const foot = document.createElement('div');
  foot.className = 'card-foot';

  const meta = document.createElement('span');
  meta.className = 'meta';
  meta.textContent = `更新于 ${formatTime(account.updatedAt)}`;

  const actions = document.createElement('div');
  actions.className = 'card-actions';

  const editBtn = document.createElement('button');
  editBtn.type = 'button';
  editBtn.className = 'btn small quiet';
  editBtn.textContent = '编辑';
  editBtn.addEventListener('click', () => openEditor(account));

  const deleteBtn = document.createElement('button');
  deleteBtn.type = 'button';
  deleteBtn.className = 'btn small quiet danger';
  deleteBtn.textContent = '删除';
  deleteBtn.addEventListener('click', () => removeAccount(account));

  actions.append(editBtn, deleteBtn);
  foot.append(meta, actions);
  card.appendChild(foot);

  return card;
}

function render() {
  const keyword = state.keyword.trim().toLowerCase();
  const items = state.accounts.filter((account) => {
    if (!keyword) return true;
    return [account.title, account.account].some((value) =>
      String(value || '').toLowerCase().includes(keyword)
    );
  });

  els.list.replaceChildren(...items.map(renderCard));
  els.empty.hidden = items.length > 0;
  els.emptyAddBtn.hidden = state.accounts.length > 0;

  if (items.length === 0 && state.accounts.length > 0) {
    els.emptyTitle.textContent = '没有匹配的记录';
    els.emptyDesc.textContent = '换个关键词试试。';
  } else {
    els.emptyTitle.textContent = '还没有记录';
    els.emptyDesc.textContent = '点击右上角“新增账号”，把常用的账号信息记下来。';
  }

  els.stats.textContent =
    state.accounts.length === items.length
      ? `共 ${state.accounts.length} 条记录`
      : `共 ${state.accounts.length} 条记录，当前显示 ${items.length} 条`;
}

function showFormError(message) {
  els.formError.textContent = message;
  els.formError.hidden = !message;
}

let lockMode = 'unlock';

function showLockError(message) {
  els.lockError.textContent = message;
  els.lockError.hidden = !message;
}

function showLockScreen(mode) {
  lockMode = mode;
  const setup = mode === 'setup';
  els.lockTitle.textContent = setup ? '设置主密码' : '输入主密码';
  els.lockDesc.textContent = setup
    ? '首次使用需要设置主密码，账号密码会用主密码加密保存在本机。请牢记主密码，忘记后无法找回。'
    : '账号密码已加密保存，输入主密码解锁查看。';
  els.lockConfirmWrap.hidden = !setup;
  els.lockSubmitBtn.textContent = setup ? '设置并进入' : '解锁';
  els.lockPassword.value = '';
  els.lockConfirm.value = '';
  showLockError('');
  if (!els.lockDialog.open) els.lockDialog.showModal();
  els.lockPassword.focus();
}

function setPasswordVisible(visible) {
  els.fieldPassword.type = visible ? 'text' : 'password';
  els.togglePasswordBtn.textContent = visible ? '隐藏' : '显示';
}

function openEditor(account = null) {
  state.editingId = account ? account.id : null;
  els.editorTitle.textContent = account ? '编辑账号' : '新增账号';
  els.fieldTitle.value = account ? account.title : '';
  els.fieldAccount.value = account ? account.account || '' : '';
  els.fieldPassword.value = account ? account.password || '' : '';
  setPasswordVisible(false);
  showFormError('');
  els.editor.showModal();
  (els.fieldTitle.value ? els.fieldAccount : els.fieldTitle).focus();
}

async function removeAccount(account) {
  if (!window.confirm(`确定删除“${account.title}”吗？此操作无法撤销。`)) return;
  try {
    await api(`/api/accounts/${encodeURIComponent(account.id)}`, { method: 'DELETE' });
    showToast('已删除');
    await loadAccounts();
  } catch (err) {
    showToast(err.message);
  }
}

els.searchInput.addEventListener('input', () => {
  state.keyword = els.searchInput.value;
  render();
});

els.addBtn.addEventListener('click', () => openEditor());
els.emptyAddBtn.addEventListener('click', () => openEditor());
els.cancelEditBtn.addEventListener('click', () => els.editor.close());
els.closeEditorBtn.addEventListener('click', () => els.editor.close());

els.togglePasswordBtn.addEventListener('click', () => {
  setPasswordVisible(els.fieldPassword.type === 'password');
});

els.editor.addEventListener('click', (event) => {
  if (event.target !== els.editor) return;
  const rect = els.editor.getBoundingClientRect();
  const inside =
    event.clientX >= rect.left &&
    event.clientX <= rect.right &&
    event.clientY >= rect.top &&
    event.clientY <= rect.bottom;
  if (!inside) els.editor.close();
});

els.editorForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const payload = {
    title: els.fieldTitle.value.trim(),
    account: els.fieldAccount.value.trim(),
    password: els.fieldPassword.value.trim(),
  };
  if (!payload.title) {
    showFormError('请填写名称');
    els.fieldTitle.focus();
    return;
  }

  els.saveBtn.disabled = true;
  try {
    if (state.editingId) {
      await api(`/api/accounts/${encodeURIComponent(state.editingId)}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      showToast('已保存修改');
    } else {
      await api('/api/accounts', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      showToast('已新增记录');
    }
    els.editor.close();
    await loadAccounts();
  } catch (err) {
    showFormError(err.message);
  } finally {
    els.saveBtn.disabled = false;
  }
});

els.exportBtn.addEventListener('click', () => {
  const anchor = document.createElement('a');
  anchor.href = '/api/export';
  anchor.download = '';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
});

els.importBtn.addEventListener('click', () => els.importInput.click());

els.importInput.addEventListener('change', async () => {
  const file = els.importInput.files[0];
  els.importInput.value = '';
  if (!file) return;

  try {
    const text = await file.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error('文件不是合法的 JSON');
    }
    const result = await api('/api/import', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    showToast(`导入完成：新增 ${result.added} 条，跳过 ${result.skipped} 条`);
    await loadAccounts();
  } catch (err) {
    showToast(err.message);
  }
});

els.lockBtn.addEventListener('click', async () => {
  try {
    await api('/api/lock', { method: 'POST', body: JSON.stringify({}), noLockRedirect: true });
  } catch (err) {
    showToast(err.message);
    return;
  }
  state.accounts = [];
  state.keyword = '';
  els.searchInput.value = '';
  render();
  showLockScreen('unlock');
});

els.lockDialog.addEventListener('cancel', (event) => event.preventDefault());

els.lockForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const password = els.lockPassword.value;
  if (!password) {
    showLockError('请输入主密码');
    els.lockPassword.focus();
    return;
  }
  if (lockMode === 'setup') {
    if (password.length < 4) {
      showLockError('主密码至少需要 4 位');
      els.lockPassword.focus();
      return;
    }
    if (password !== els.lockConfirm.value) {
      showLockError('两次输入的主密码不一致');
      els.lockConfirm.focus();
      return;
    }
  }

  els.lockSubmitBtn.disabled = true;
  try {
    if (lockMode === 'setup') {
      await api('/api/setup', {
        method: 'POST',
        body: JSON.stringify({ password }),
        noLockRedirect: true,
      });
    } else {
      await api('/api/unlock', {
        method: 'POST',
        body: JSON.stringify({ password }),
        noLockRedirect: true,
      });
    }
    els.lockDialog.close();
    els.lockPassword.value = '';
    els.lockConfirm.value = '';
    await loadAccounts();
  } catch (err) {
    showLockError(err.message);
  } finally {
    els.lockSubmitBtn.disabled = false;
  }
});

(async function init() {
  try {
    const status = await api('/api/state', { noLockRedirect: true });
    if (status.configured && status.unlocked) {
      await loadAccounts();
    } else {
      showLockScreen(status.configured ? 'unlock' : 'setup');
    }
  } catch (err) {
    showToast(`加载失败：${err.message}`);
  }
})();
