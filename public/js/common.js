// Mã dùng chung cho cả 3 trang: trang chủ, cổng thí sinh và dashboard quản trị.

const API = '/api/v1';
const $ = (selector) => document.querySelector(selector);
const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]
  );

// Gọi API, tự gắn token đăng nhập; ném Error với thông báo của server nếu thất bại.
async function request(path, options = {}) {
  const token = localStorage.getItem('ts_token');
  const headers = { ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  const isForm = options.body instanceof FormData;
  if (options.body && !isForm) headers['Content-Type'] = 'application/json';
  const response = await fetch(API + path, {
    ...options,
    headers,
    body: options.body && !isForm ? JSON.stringify(options.body) : options.body
  });
  const json = await response.json().catch(() => ({ message: 'Phản hồi không hợp lệ' }));
  if (!response.ok) throw new Error(json.message || 'Có lỗi xảy ra');
  return json;
}

// Thông báo nhỏ tự biến mất.
function flash(message) {
  const element = document.createElement('div');
  element.className = 'flash';
  element.setAttribute('role', 'status');
  element.textContent = message;
  document.body.appendChild(element);
  requestAnimationFrame(() => element.classList.add('show'));
  setTimeout(() => {
    element.classList.remove('show');
    setTimeout(() => element.remove(), 300);
  }, 2800);
}

// Tạo hộp thoại <dialog> dùng chung, trả về phần tử đã mở.
function buildDialog(className, html) {
  const dialog = document.createElement('dialog');
  dialog.className = `confirm-dialog ${className}`;
  dialog.innerHTML = html;
  document.body.appendChild(dialog);
  dialog.addEventListener('close', () => dialog.remove());
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close('cancel');
  });
  dialog
    .querySelectorAll('.confirm-cancel')
    .forEach((button) => (button.onclick = () => dialog.close('cancel')));
  dialog.showModal();
  return dialog;
}

// Hộp thoại xác nhận thay cho confirm(); trả về Promise<boolean>.
function confirmBox(message, okText = 'Xác nhận') {
  return new Promise((resolve) => {
    const dialog = buildDialog(
      'confirm-simple',
      `<form method="dialog"><p>${esc(message)}</p><div class="confirm-actions"><button type="button" class="confirm-cancel">Hủy</button><button type="submit" value="ok" class="confirm-ok">${esc(okText)}</button></div></form>`
    );
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'ok'));
    dialog.querySelector('.confirm-cancel').focus();
  });
}

// Hộp thoại đổi mật khẩu (dùng được ở mọi trang khi đã đăng nhập).
function openChangePassword() {
  const dialog = buildDialog(
    'password-dialog',
    `<form><h3>Đổi mật khẩu</h3>
      <label>Mật khẩu hiện tại<input name="currentPassword" type="password" required autocomplete="current-password"></label>
      <label>Mật khẩu mới<input name="newPassword" type="password" minlength="6" required autocomplete="new-password"></label>
      <label>Nhập lại mật khẩu mới<input name="confirm" type="password" minlength="6" required autocomplete="new-password"></label>
      <p class="confirm-error" role="alert"></p>
      <div class="confirm-actions"><button type="button" class="confirm-cancel">Hủy</button><button type="submit" class="confirm-ok">Lưu mật khẩu</button></div></form>`
  );
  const form = dialog.querySelector('form');
  const error = dialog.querySelector('.confirm-error');
  form.onsubmit = async (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    if (data.newPassword !== data.confirm) {
      error.textContent = 'Mật khẩu nhập lại không khớp';
      return;
    }
    const button = form.querySelector('[type="submit"]');
    button.disabled = true;
    try {
      await request('/auth/password', {
        method: 'PATCH',
        body: { currentPassword: data.currentPassword, newPassword: data.newPassword }
      });
      dialog.close('ok');
      flash('Đã đổi mật khẩu');
    } catch (err) {
      error.textContent = err.message;
      button.disabled = false;
    }
  };
}

const roleNames = { admin: 'Quản trị viên', staff: 'Cán bộ tuyển sinh', candidate: 'Thí sinh' };

// Menu thả xuống gắn với tên tài khoản (mở khi hover, click hoặc dùng bàn phím).
function renderAccountMenu(container, user, onLogout) {
  const links =
    user.role === 'candidate'
      ? [
          { href: '/portal.html', text: 'Cổng thí sinh' },
          { href: '/portal.html#profile', text: 'Thông tin tài khoản' }
        ]
      : [{ href: '/admin.html', text: 'Dashboard' }];
  if (!['/', '/index.html'].includes(location.pathname)) links.push({ href: '/', text: 'Trang tuyển sinh' });
  const items = links
    .filter((link) => link.href !== location.pathname)
    .map((link) => `<li><a href="${link.href}">${link.text}</a></li>`)
    .join('');

  container.innerHTML = `<button type="button" class="account-trigger" aria-haspopup="true" aria-expanded="false">${esc(user.fullName)}<span class="caret" aria-hidden="true">▾</span></button>
    <ul class="account-menu">
      <li class="account-info"><b>${esc(user.email || '')}</b>${esc(roleNames[user.role] || user.role)}</li>
      ${items}
      <li><button type="button" data-action="password">Đổi mật khẩu</button></li>
      <li><button type="button" class="danger" data-action="logout">Đăng xuất</button></li>
    </ul>`;
  container.classList.remove('hidden', 'open');

  const trigger = container.querySelector('.account-trigger');
  trigger.onclick = (event) => {
    event.stopPropagation();
    trigger.setAttribute('aria-expanded', container.classList.toggle('open'));
  };
  container.querySelector('[data-action="logout"]').onclick = onLogout;
  container.querySelector('[data-action="password"]').onclick = () => {
    container.classList.remove('open');
    openChangePassword();
  };

  if (window.accountMenuBound) return;
  window.accountMenuBound = true;
  document.addEventListener('click', (event) => {
    document.querySelectorAll('.account.open').forEach((menu) => {
      if (!menu.contains(event.target)) menu.classList.remove('open');
    });
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    document.querySelectorAll('.account.open').forEach((menu) => menu.classList.remove('open'));
    if (document.activeElement?.closest('.account')) document.activeElement.blur();
  });
}

// ---- Tổ hợp xét tuyển: chọn phương thức → chọn tổ hợp → nhập điểm các môn của tổ hợp ----
const subjectNames = {
  math: 'Toán',
  physics: 'Vật lý',
  chemistry: 'Hóa học',
  literature: 'Ngữ văn',
  english: 'Tiếng Anh'
};
let combinationCache = null;

// Bảng tổ hợp → môn học lấy từ server (một nguồn duy nhất để server và giao diện luôn khớp).
async function loadCombinations() {
  if (!combinationCache) combinationCache = (await request('/combinations')).data;
  return combinationCache;
}

// Gắn logic chọn tổ hợp cho một form. Form cần có select[name=method], select[name=combination]
// và một phần tử .score-fields. Trả về hàm đọc { combination, scores } khi gửi form.
function bindScoreFields(form, { methods, combinations, combination = '', scores = {}, wrap = false }) {
  const methodSelect = form.elements.method;
  const comboSelect = form.elements.combination;
  const holder = form.querySelector('.score-fields');
  const typed = { ...scores }; // nhớ điểm đã nhập khi đổi tổ hợp có môn trùng nhau

  const renderScores = () => {
    holder.querySelectorAll('input').forEach((input) => (typed[input.dataset.subject] = input.value));
    const subjects = combinations[comboSelect.value]?.subjects || [];
    holder.innerHTML = subjects
      .map(({ key, name }) => {
        const input = `<input data-subject="${key}" type="number" min="0" max="10" step="0.05" required value="${esc(typed[key] ?? '')}">`;
        return wrap
          ? `<div class="form-group"><label>${esc(name)}</label>${input}</div>`
          : `<label>${esc(name)}${input}</label>`;
      })
      .join('');
  };

  const renderCombinations = (preferred) => {
    const method = methods.find((item) => String(item._id) === methodSelect.value);
    const codes = (method?.subjectCombinations || []).filter((code) => combinations[code]);
    comboSelect.innerHTML =
      codes
        .map(
          (code) =>
            `<option value="${code}">${code} – ${esc(combinations[code].subjects.map((subject) => subject.name).join(', '))}</option>`
        )
        .join('') || '<option value="">Phương thức này chưa có tổ hợp</option>';
    if (codes.includes(preferred)) comboSelect.value = preferred;
    renderScores();
  };

  methodSelect.addEventListener('change', () => renderCombinations(comboSelect.value));
  comboSelect.addEventListener('change', renderScores);
  renderCombinations(combination);

  return () => {
    const result = {};
    holder
      .querySelectorAll('input')
      .forEach((input) => (result[input.dataset.subject] = Number(input.value)));
    return { combination: comboSelect.value, scores: result };
  };
}
