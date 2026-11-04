/* studio.js — 工作室邏輯
 *
 * 資料來源永遠是 library/_meta/index.json（單一真相）。
 * 工作室不持有自己的資料——它只是 library/ 的一個視圖。
 *
 * 檔案系統讀取策略：
 *   1. 先試 fetch（需要用 HTTP 伺服器開啟，見 studio/serve.mjs）
 *   2. 失敗則提示使用者啟動伺服器
 * 直接用 file:// 開啟時瀏覽器會擋跨目錄 fetch，這是刻意的安全限制，不繞過。
 */

const state = {
  index: null,
  assets: [],
  filter: 'all',
  query: '',
  selected: null,
};

const $ = (id) => document.getElementById(id);

/* ---------- 讀取索引 ---------- */

async function loadIndex() {
  try {
    const res = await fetch('../library/_meta/index.json', { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    state.index = await res.json();
    state.assets = state.index.assets || [];
    render();

    const at = state.index.generatedAt
      ? new Date(state.index.generatedAt).toLocaleString('zh-TW', { hour12: false })
      : '未知';
    $('index-status').textContent = `${state.assets.length} 份資產 ｜ 索引於 ${at}`;

    // 首次載入時自動選中第一份資產，讓主區不是空的。
    // 若使用者已經在瀏覽（例如只是重整），保留他的選擇。
    if (!state.selected && state.assets.length) {
      select(state.assets[0].id);
    }
  } catch (err) {
    $('index-status').innerHTML =
      `無法讀取索引（${err.message}）<br>請用 <code>node studio/serve.mjs</code> 啟動`;
    $('index-status').style.color = 'var(--red)';
    $('asset-list').innerHTML =
      '<li style="padding:14px 10px;font-size:12px;color:var(--fg-faint);line-height:1.7">' +
      '直接開啟 HTML 檔案時，瀏覽器基於安全理由禁止讀取其他目錄的檔案——這是刻意的限制。<br><br>' +
      '請在專案根目錄執行：<br>' +
      '<code style="color:var(--accent)">node studio/serve.mjs</code><br><br>' +
      '然後打開它顯示的網址。</li>';
  }
}

/* ---------- 渲染清單 ---------- */

function render() {
  const counts = { all: state.assets.length, style: 0, interface: 0, principle: 0, component: 0, composition: 0 };
  for (const a of state.assets) counts[a.type] = (counts[a.type] || 0) + 1;
  for (const k of Object.keys(counts)) {
    const el = $('c-' + k);
    if (el) el.textContent = counts[k];
  }

  const q = state.query.trim().toLowerCase();
  const list = state.assets.filter((a) => {
    if (state.filter !== 'all' && a.type !== state.filter) return false;
    if (!q) return true;
    return (
      a.id.toLowerCase().includes(q) ||
      (a.name || '').toLowerCase().includes(q) ||
      (a.oneLiner || '').toLowerCase().includes(q) ||
      (a.tags || []).some((t) => t.toLowerCase().includes(q))
    );
  });

  const ul = $('asset-list');
  ul.innerHTML = '';

  if (!list.length) {
    ul.innerHTML =
      `<li style="padding:14px 10px;font-size:12px;color:var(--fg-faint);line-height:1.7">` +
      (state.assets.length
        ? '沒有符合條件的資產。'
        : '還沒有任何資產。<br>請 AI 用 <code>curator</code> 技能建立第一份。') +
      '</li>';
    return;
  }

  for (const a of list) {
    const li = document.createElement('li');
    li.className = 'asset-item' + (state.selected === a.id ? ' selected' : '');
    li.innerHTML =
      `<div class="asset-item-name"><span class="dot ${a.status}"></span>${esc(a.name || a.id)}</div>` +
      `<div class="asset-item-id">${esc(a.type)}/${esc(a.id)} · v${esc(a.version)}</div>`;
    li.onclick = () => select(a.id);
    ul.appendChild(li);
  }
}

/* ---------- 詳情 ---------- */

async function select(id) {
  const a = state.assets.find((x) => x.id === id);
  if (!a) return;
  state.selected = id;
  render();

  $('empty-state').hidden = true;
  $('detail').hidden = false;

  $('d-name').textContent = a.name || a.id;
  const badge = $('d-status');
  badge.textContent = a.status;
  badge.className = 'badge ' + a.status;
  $('d-oneliner').textContent = a.oneLiner || a.whenToUse || '（尚無一句話說明）';

  $('d-meta').innerHTML = (a.tags || []).map((t) => `<span class="tag">${esc(t)}</span>`).join('');

  $('d-kv').innerHTML = [
    ['id', a.id],
    ['type', a.type],
    ['version', a.version],
    ['status', a.status],
    ['extractable', a.extractable ? '✓ 是' : '✗ 否'],
    ['updated', a.updated || '—'],
    ['preview', a.hasPreview ? '✓ 有' : '—'],
    ['tokens', a.hasTokens ? '✓ 有' : '—'],
    ['related', (a.related || []).join(', ') || '—'],
  ].map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(String(v))}</dd>`).join('');

  $('d-actions').innerHTML = a.status === 'stable' && a.extractable
    ? '<div style="font-size:11px;color:var(--green);line-height:1.6">✓ 此資產可抽取<br>用 <code>extractor</code> 技能</div>'
    : `<div style="font-size:11px;color:var(--yellow);line-height:1.6">✗ 目前不可抽取<br>需要 status: stable</div>`;

  // 說明分頁
  try {
    const res = await fetch(`../${a.path}/ASSET.md`, { cache: 'no-store' });
    $('d-doc').textContent = res.ok ? await res.text() : '讀不到 ASSET.md';
  } catch {
    $('d-doc').textContent = '讀不到 ASSET.md（請用 node studio/serve.mjs 開啟）';
  }

  // 參數分頁
  if (a.hasTokens) {
    try {
      const res = await fetch(`../${a.path}/tokens.json`, { cache: 'no-store' });
      $('d-tokens').textContent = res.ok
        ? JSON.stringify(await res.json(), null, 2)
        : '讀不到 tokens.json';
    } catch {
      $('d-tokens').textContent = '讀不到 tokens.json';
    }
  } else {
    $('d-tokens').textContent = '此資產沒有 tokens.json。\n\n風格類資產應該要有——「柔和一點」不是參數，「blur: 20px」才是。';
  }

  // 預覽分頁
  const frame = $('d-preview');
  if (a.hasPreview) {
    frame.src = `../${a.path}/preview.html`;
    frame.style.display = 'block';
    $('preview-hint').textContent = '';
  } else {
    frame.removeAttribute('src');
    frame.style.display = 'none';
    $('preview-hint').textContent = '此資產沒有 preview.html。抽象的東西（尤其原理類）必須附可視示例——說不清的，就做一個能看的。';
  }

  renderAgentPrompt(a);
}

/* ---------- AI 指令 ---------- */

function renderAgentPrompt(a) {
  const skill = { style: 'curator', interface: 'curator', principle: 'curator',
                  component: 'extractor', composition: 'composer' }[a.type] || 'curator';

  $('d-agent').textContent =
`請使用 ${skill} 技能處理這份資產。

資產: ${a.id}
類型: ${a.type}
版本: ${a.version}
狀態: ${a.status}
路徑: ${a.path}
適用時機: ${a.whenToUse || '（未填）'}

請先讀取 ${a.path}/ASSET.md，完全依其中的意圖與規則行事，
不要憑自己的設計偏好調整。${a.status !== 'stable' ? '\n注意：此資產尚未 stable，僅供參考，不可抽取或作為交付基礎。' : ''}`;
}

/* ---------- 事件 ---------- */

$('filters').addEventListener('click', (e) => {
  const btn = e.target.closest('.filter');
  if (!btn) return;
  document.querySelectorAll('.filter').forEach((b) => b.classList.remove('active'));
  btn.classList.add('active');
  state.filter = btn.dataset.type;
  render();
});

$('search').addEventListener('input', (e) => {
  state.query = e.target.value;
  render();
});

$('btn-reload').onclick = loadIndex;

// 規格不開新分頁：瀏覽器對 .md 會直接下載而非顯示，
// 那對「我想看看資產要怎麼寫」這個意圖毫無幫助。改在空狀態區就地展開。
let specBusy = false;

$('btn-template').onclick = async () => {
  const btn = $('btn-template');
  const existing = $('spec-box');

  // 已展開 → 收合（收合後可再次展開，不永久鎖住）
  if (existing) {
    existing.remove();
    btn.textContent = '看資產模板';
    return;
  }

  if (specBusy) return;   // 防止連點造成重複請求
  specBusy = true;
  btn.textContent = '載入中…';

  try {
    const res = await fetch('../library/_meta/ASSET-SPEC.md', { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();

    const box = document.createElement('pre');
    box.id = 'spec-box';
    box.className = 'doc';
    box.style.cssText = 'text-align:left;margin-top:24px;max-height:50vh;overflow-y:auto';
    box.textContent = text;

    $('empty-state').appendChild(box);
    btn.textContent = '收合規格';
    box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } catch (err) {
    btn.textContent = '看資產模板';
    alert('讀不到 ASSET-SPEC.md：' + err.message);
  } finally {
    specBusy = false;
  }
};

$('btn-copy').onclick = async () => {
  const btn = $('btn-copy');
  try {
    await navigator.clipboard.writeText($('d-agent').textContent);
    btn.textContent = '已複製 ✓';
    setTimeout(() => { btn.textContent = '複製指令'; }, 1800);
  } catch {
    btn.textContent = '複製失敗，請手動選取';
    setTimeout(() => { btn.textContent = '複製指令'; }, 1800);
  }
};

$('tabs').addEventListener('click', (e) => {
  const tab = e.target.closest('.tab');
  if (!tab) return;
  document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
  document.querySelectorAll('.pane').forEach((p) => p.classList.remove('active'));
  tab.classList.add('active');
  $('pane-' + tab.dataset.pane).classList.add('active');
});

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

loadIndex();
