/* Visora · chế độ Sửa
   Bấm nút ✏️ ở góc phải dưới → sửa chữ trực tiếp trên trang → Lưu lên GitHub.
   Cần một GitHub token (fine-grained, chỉ repo visora, quyền Contents: Read and write).
   Token chỉ lưu trong trình duyệt của máy đang dùng (localStorage). */
(() => {
const REPO = 'nora-growth-log/visora', BRANCH = 'main', KEY = 'visora-gh-token';
const API = `https://api.github.com/repos/${REPO}/contents/`;
let file = decodeURIComponent(location.pathname).replace(/^\/+/, '');
if (!file || file.endsWith('/')) file += 'index.html';
if (!/\.html$/.test(file)) file += '.html';
const isHome = file === 'index.html';

const css = `
#vz-fab{position:fixed;right:18px;bottom:18px;z-index:9999;width:52px;height:52px;border-radius:50%;border:none;background:#1C1206;color:#fff;font-size:22px;box-shadow:0 8px 24px rgba(0,0,0,.25);cursor:pointer}
#vz-bar{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:9999;display:none;flex-wrap:wrap;gap:6px;align-items:center;justify-content:center;max-width:calc(100vw - 24px);background:#1C1206;color:#F3E8D8;padding:8px 10px;border-radius:16px;box-shadow:0 10px 30px rgba(0,0,0,.3);font:14px/1.4 "Segoe UI","Noto Sans",system-ui,sans-serif}
#vz-bar button{min-height:38px;border:1px solid #4A361C;background:#2A1D0E;color:#F3E8D8;border-radius:10px;padding:0 12px;font:inherit;font-weight:600;cursor:pointer}
#vz-bar button.pri{background:#EA7A0C;border-color:#EA7A0C;color:#fff}
#vz-bar .msg{padding:0 6px;max-width:320px}
body.vz-on .reveal{opacity:1!important;transform:none!important}
body.vz-on [data-vz]{outline:2px dashed rgba(234,122,12,.55);outline-offset:3px;border-radius:4px;cursor:text}
body.vz-on [data-vz]:focus{outline:2px solid #EA7A0C;background:rgba(234,122,12,.06)}
body.vz-on [data-vz].vz-dirty{outline-color:#16A34A}
#vz-dlg{position:fixed;inset:0;z-index:10000;background:rgba(0,0,0,.45);display:none;align-items:center;justify-content:center;padding:16px;font:15px/1.6 "Segoe UI","Noto Sans",system-ui,sans-serif}
#vz-dlg .box{background:#fff;color:#3F3A33;border-radius:18px;padding:22px;max-width:460px;width:100%}
#vz-dlg h3{margin:0 0 8px;color:#1C1206}
#vz-dlg ol{padding-left:20px;margin:8px 0}
#vz-dlg input{width:100%;min-height:44px;border:1px solid #E7E1D6;border-radius:10px;padding:0 12px;font:inherit;margin:8px 0}
#vz-dlg .row{display:flex;gap:8px;justify-content:flex-end;margin-top:8px}
#vz-dlg button{min-height:42px;border-radius:10px;border:1px solid #E7E1D6;background:#fff;padding:0 16px;font:inherit;font-weight:600;cursor:pointer}
#vz-dlg button.pri{background:#EA7A0C;border-color:#EA7A0C;color:#fff}
`;
document.head.appendChild(Object.assign(document.createElement('style'), {textContent: css}));
const fab = Object.assign(document.createElement('button'), {id: 'vz-fab', title: 'Sửa trang này', textContent: '✏️'});
fab.setAttribute('aria-label', 'Sửa trang này');
const bar = Object.assign(document.createElement('div'), {id: 'vz-bar'});
bar.innerHTML = `<span class="msg" id="vz-msg">Chạm vào chữ để sửa</span>
  ${isHome ? '' : '<button id="vz-add" title="Thêm một đoạn mới ngay sau khối đang chọn">＋ Đoạn mới</button><button id="vz-del" title="Xóa khối đang chọn">🗑 Xóa khối</button>'}
  <button id="vz-cancel">Hủy</button><button class="pri" id="vz-save">Lưu lên GitHub</button>`;
const dlg = Object.assign(document.createElement('div'), {id: 'vz-dlg'});
dlg.innerHTML = `<div class="box"><h3>Kết nối GitHub để lưu</h3>
  <p>Visora lưu bài sửa thẳng vào repo <b>${REPO}</b>, nên cần một token của bạn:</p>
  <ol><li>Mở <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">GitHub → Fine-grained token</a></li>
  <li>Repository access: <b>Only select repositories → visora</b></li>
  <li>Permissions → Repository → <b>Contents: Read and write</b></li>
  <li>Tạo token rồi dán vào ô dưới</li></ol>
  <input id="vz-tok" type="password" placeholder="github_pat_…" autocomplete="off">
  <p style="font-size:13px;color:#736B60;margin:0">Token chỉ lưu trên trình duyệt của máy này.</p>
  <div class="row"><button id="vz-dno">Đóng</button><button class="pri" id="vz-dok">Lưu token</button></div></div>`;
document.addEventListener('DOMContentLoaded', () => document.body.append(fab, bar, dlg));
if (document.readyState !== 'loading') document.body.append(fab, bar, dlg);

const $ = id => document.getElementById(id);
const msg = t => { $('vz-msg').textContent = t; };
const tok = () => localStorage.getItem(KEY) || '';
const b64dec = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\n/g, '')), c => c.charCodeAt(0)));
const b64enc = s => { const b = new TextEncoder().encode(s); let r = ''; for (let i = 0; i < b.length; i += 0x8000) r += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(r); };
const gh = async (path, opt = {}) => { const r = await fetch(API + path + (opt.method ? '' : `?ref=${BRANCH}&t=${Date.now()}`), {...opt, headers: {Authorization: `Bearer ${tok()}`, Accept: 'application/vnd.github+json', ...(opt.headers || {})}});
  if (!r.ok) { const e = await r.json().catch(() => ({})); throw Object.assign(new Error(e.message || r.status), {status: r.status}); } return r.json(); };

const askToken = () => new Promise(res => { dlg.style.display = 'flex'; $('vz-tok').value = ''; $('vz-tok').focus();
  $('vz-dok').onclick = () => { const v = $('vz-tok').value.trim(); if (v) localStorage.setItem(KEY, v); dlg.style.display = 'none'; res(!!v); };
  $('vz-dno').onclick = () => { dlg.style.display = 'none'; res(false); }; });

/* ---------- topic pages ---------- */
const SEL = 'h1,h2,h3,p,li,td,th,.note,.kick,.facts span,.cap,.tip>div:not(.ic),footer,dt,dd';
const pathOf = (n, root) => { const p = []; while (n && n !== root) { p.unshift([...n.parentElement.children].indexOf(n)); n = n.parentElement; } return p; };
const atPath = (root, p) => p.reduce((n, i) => n && n.children[i], root);
let state = null; // {sha, doc, pairs:[{live, src, orig}], cards}
let current = null;

const editable = (live, src) => { live.setAttribute('contenteditable', 'true'); live.setAttribute('data-vz', ''); live.spellcheck = false;
  const pr = {live, src, orig: live.innerHTML}; state.pairs.push(pr); return pr; };

async function startPage() {
  const j = await gh(file); const doc = new DOMParser().parseFromString(b64dec(j.content), 'text/html');
  state = {sha: j.sha, doc, pairs: []};
  const cands = [...doc.body.querySelectorAll(SEL)].filter(e => !e.closest('svg,script,style,nav,#vz-bar') && !e.id && e.textContent.trim());
  const top = cands.filter(e => !cands.some(o => o !== e && o.contains(e)));
  top.forEach(src => { const live = atPath(document.body, pathOf(src, doc.body)); if (live && live.tagName === src.tagName && !live.closest('#vz-bar')) editable(live, src); });
  return state.pairs.length;
}

/* ---------- home: topics.json ---------- */
async function startHome() {
  const j = await gh('topics.json'); const topics = JSON.parse(b64dec(j.content));
  state = {sha: j.sha, topics, pairs: []};
  document.querySelectorAll('#grid .card[data-id]').forEach(card => { const t = topics.find(x => x.id === card.dataset.id); if (!t) return;
    [['h2', 'title'], ['p', 'summary'], ['.cat', 'category']].forEach(([s, f]) => { const n = card.querySelector(s); if (n) { const pr = editable(n, null); pr.topic = t; pr.field = f; } }); });
  document.addEventListener('click', blockNav, true);
  return state.pairs.length;
}
const blockNav = e => { if (document.body.classList.contains('vz-on') && e.target.closest('#grid a') ) e.preventDefault(); };

async function enter() {
  if (!tok() && !(await askToken())) return;
  bar.style.display = 'flex'; fab.style.display = 'none'; msg('Đang tải bản gốc…');
  try { const n = isHome ? await startHome() : await startPage(); document.body.classList.add('vz-on'); msg(`Chạm vào chữ để sửa (${n} khối)`); }
  catch (e) { exit(); if (e.status === 401 || e.status === 403) { localStorage.removeItem(KEY); alert('Token không hợp lệ hoặc thiếu quyền. Hãy tạo lại token.'); } else alert('Không tải được bản gốc: ' + e.message); }
}
function exit(revert) {
  if (state) state.pairs.forEach(p => { if (revert && p.live.isConnected) p.live.innerHTML = p.orig; p.live.removeAttribute('contenteditable'); p.live.removeAttribute('data-vz'); p.live.classList.remove('vz-dirty'); });
  if (revert && state && state.added) state.added.forEach(n => n.remove());
  if (revert && state && state.removed) location.reload();
  document.body.classList.remove('vz-on'); bar.style.display = 'none'; fab.style.display = ''; state = null; current = null;
}
const clean = h => h.replace(/\s*contenteditable="true"/g, '').replace(/\s*data-vz=""/g, '');

async function save() {
  const dirty = state.pairs.filter(p => p.live.innerHTML !== p.orig);
  if (!dirty.length && !state.structural) { msg('Chưa có thay đổi nào'); return; }
  msg('Đang lưu…'); $('vz-save').disabled = true;
  try {
    if (isHome) {
      dirty.forEach(p => { p.topic[p.field] = p.live.textContent.trim(); });
      const r = await gh('topics.json', {method: 'PUT', body: JSON.stringify({message: 'Sửa danh sách chủ đề', branch: BRANCH, sha: state.sha, content: b64enc(JSON.stringify(state.topics, null, 1) + '\n')})});
      state.sha = r.content.sha;
    } else {
      dirty.forEach(p => { if (p.src) p.src.innerHTML = clean(p.live.innerHTML); });
      const html = '<!DOCTYPE html>\n' + state.doc.documentElement.outerHTML + '\n';
      const r = await gh(file, {method: 'PUT', body: JSON.stringify({message: 'Sửa nội dung: ' + file, branch: BRANCH, sha: state.sha, content: b64enc(html)})});
      state.sha = r.content.sha; state.structural = false;
    }
    state.pairs.forEach(p => { p.orig = p.live.innerHTML; p.live.classList.remove('vz-dirty'); });
    msg('✅ Đã lưu. Trang công khai cập nhật sau ~1 phút.');
  } catch (e) { msg(e.status === 409 ? 'Bản trên GitHub vừa đổi. Hủy rồi mở lại để sửa tiếp.' : '❌ Lỗi khi lưu: ' + e.message); }
  $('vz-save').disabled = false;
}

function addPara() {
  if (!current) { msg('Chạm vào một khối trước'); return; }
  const tag = /^(P|LI|DD)$/.test(current.live.tagName) ? current.live.tagName.toLowerCase() : 'p';
  const live = document.createElement(tag); live.textContent = 'Đoạn mới…';
  const src = state.doc.createElement(tag); src.textContent = '';
  if (current.src.tagName.toLowerCase() === tag && current.src.className) { src.className = current.src.className; live.className = current.src.className; }
  current.live.after(live); current.src.after(src);
  const pr = editable(live, src); pr.orig = ''; (state.added = state.added || []).push(live); state.structural = true;
  live.classList.add('vz-dirty'); live.focus(); document.getSelection().selectAllChildren(live);
}
function delBlock() {
  if (!current) { msg('Chạm vào một khối trước'); return; }
  if (!confirm('Xóa khối này? (chỉ mất hẳn khi bấm Lưu)')) return;
  current.live.remove(); current.src.remove(); state.pairs = state.pairs.filter(p => p !== current); current = null; state.structural = true; state.removed = true; msg('Đã xóa khối. Bấm Lưu để ghi lại.');
}

document.addEventListener('focusin', e => { if (!state) return; const p = state.pairs.find(x => x.live === e.target.closest('[data-vz]')); if (p) current = p; });
document.addEventListener('input', e => { const n = e.target.closest && e.target.closest('[data-vz]'); if (n && state) { const p = state.pairs.find(x => x.live === n); n.classList.toggle('vz-dirty', p && n.innerHTML !== p.orig); } });
document.addEventListener('paste', e => { if (!e.target.closest || !e.target.closest('[data-vz]')) return; e.preventDefault(); document.execCommand('insertText', false, (e.clipboardData || window.clipboardData).getData('text/plain')); });
document.addEventListener('keydown', e => { const n = e.target.closest && e.target.closest('[data-vz]'); if (n && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (!isHome) addPara(); } });
window.addEventListener('beforeunload', e => { if (state && (state.structural || state.pairs.some(p => p.live.innerHTML !== p.orig))) { e.preventDefault(); e.returnValue = ''; } });

document.addEventListener('click', e => {
  const id = e.target.id;
  if (id === 'vz-fab') enter();
  else if (id === 'vz-cancel') { const changed = state && (state.structural || state.pairs.some(p => p.live.innerHTML !== p.orig)); if (!changed || confirm('Bỏ các thay đổi chưa lưu?')) exit(true); }
  else if (id === 'vz-save') save();
  else if (id === 'vz-add') addPara();
  else if (id === 'vz-del') delBlock();
});
})();
