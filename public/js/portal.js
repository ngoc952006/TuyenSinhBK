let token = localStorage.getItem('ts_token') || '';
let me = null;
let applications = [];
let majors = [];
let rounds = [];
let methods = [];
const statusNames = {
  draft: 'Bản nháp',
  submitted: 'Chờ xét duyệt',
  supplement: 'Yêu cầu bổ sung',
  approved: 'Đã duyệt',
  rejected: 'Từ chối',
  admitted: 'Trúng tuyển'
};

function toast(message) {
  $('#portalToast').textContent = message;
  $('#portalToast').classList.add('show');
  setTimeout(() => $('#portalToast').classList.remove('show'), 3000);
}

function renderProfile() {
  $('#profileForm [name="fullName"]').value = me.fullName || '';
  $('#profileForm [name="phone"]').value = me.phone || '';
  $('#profileEmail').value = me.email || '';
}

function renderApplications() {
  const total = applications.length;
  const admitted = applications.filter((application) => application.status === 'admitted').length;
  const pending = applications.filter((application) =>
    ['submitted', 'supplement'].includes(application.status)
  ).length;
  $('#summary').innerHTML =
    `<div class="metric"><span>Tổng hồ sơ</span><b>${total}</b></div><div class="metric"><span>Đang xử lý</span><b>${pending}</b></div><div class="metric"><span>Trúng tuyển</span><b>${admitted}</b></div>`;
  $('#cards').innerHTML = applications.length
    ? applications
        .map((application) => {
          const editable = ['draft', 'supplement'].includes(application.status);
          const evidence = (application.evidence || [])
            .map((filename) => {
              const safeName = String(filename).split(/[\\/]/).pop();
              const url = `${API}/applications/${encodeURIComponent(application._id)}/evidence/${encodeURIComponent(safeName)}`;
              return `<a href="${url}" target="_blank" rel="noopener">Xem tệp ${esc(safeName)}</a>`;
            })
            .join(' · ');
          return `<article class="application"><div class="application-heading"><div><h2>${esc(application.major?.name || 'Ngành chưa xác định')}</h2><p>${esc(application.method?.name || '')}</p></div><span class="status ${esc(application.status)}">${esc(statusNames[application.status] || application.status)}</span></div><div class="row"><span>Đợt: ${esc(application.round?.name || '—')}</span><span>Điểm xét tuyển: <b>${Number(application.score || 0).toFixed(2)}</b></span><span>Nộp lúc: ${application.submittedAt ? new Date(application.submittedAt).toLocaleString('vi-VN') : 'Chưa nộp'}</span></div>${application.reviewNote ? `<div class="note"><b>Ghi chú từ cán bộ:</b> ${esc(application.reviewNote)}</div>` : ''}${evidence ? `<div class="evidence-list"><b>Minh chứng:</b> ${evidence}</div>` : ''}<div class="application-actions">${editable ? `<button type="button" class="secondary" data-edit="${esc(application._id)}">Chỉnh sửa / bổ sung</button><button type="button" data-submit="${esc(application._id)}">Nộp hồ sơ</button>` : ''}${application.status === 'draft' ? `<button type="button" class="danger" data-delete="${esc(application._id)}">Xóa nháp</button>` : ''}</div></article>`;
        })
        .join('')
    : '<div class="application empty-state">Bạn chưa có hồ sơ xét tuyển. Tạo hồ sơ để bắt đầu.</div>';
  document
    .querySelectorAll('[data-edit]')
    .forEach(
      (button) =>
        (button.onclick = () =>
          openApplicationForm(applications.find((item) => item._id === button.dataset.edit)))
    );
  document
    .querySelectorAll('[data-submit]')
    .forEach((button) => (button.onclick = () => submitApplication(button.dataset.submit)));
  document
    .querySelectorAll('[data-delete]')
    .forEach((button) => (button.onclick = () => deleteApplication(button.dataset.delete)));
}

async function loadPortal() {
  try {
    const profile = await request('/auth/me');
    me = profile.data;
    if (me.role === 'staff' || me.role === 'admin') {
      location.href = '/admin.html';
      return;
    }
    if (me.role !== 'candidate') throw new Error('Cổng thí sinh chỉ dành cho tài khoản thí sinh');
    const [mine, majorResult, roundResult, methodResult] = await Promise.all([
      request('/applications/mine'),
      request('/majors?limit=100&active=true'),
      request('/admission-rounds?limit=100'),
      request('/methods?limit=100&active=true')
    ]);
    applications = mine.data || [];
    majors = majorResult.data || [];
    rounds = roundResult.data || [];
    methods = methodResult.data || [];
    $('#login').classList.add('hidden');
    $('#content').classList.remove('hidden');
    renderAccountMenu($('#accountMenu'), me, logout);
    renderProfile();
    renderApplications();
  } catch (error) {
    $('#err').textContent = error.message;
    if (/token|đăng nhập|tài khoản không tồn tại/i.test(error.message)) {
      token = '';
      localStorage.removeItem('ts_token');
    }
    $('#login').classList.remove('hidden');
    $('#content').classList.add('hidden');
  }
}

async function openApplicationForm(application = null) {
  let combinations;
  try {
    combinations = await loadCombinations();
  } catch (error) {
    toast(error.message);
    return;
  }
  const now = new Date();
  const activeRounds = rounds.filter(
    (round) =>
      round.status === 'open' &&
      now >= new Date(round.startDate) &&
      now <= new Date(round.endDate).setUTCHours(23, 59, 59, 999)
  );
  const availableMajors = majors.length ? majors : application ? [application.major].filter(Boolean) : [];
  const availableMethods = methods.length ? methods : application ? [application.method].filter(Boolean) : [];
  const personal = application?.personalInfo || {};
  const scores = application?.scores || {};
  const choices = (items, selected, title) =>
    items
      .map(
        (item) =>
          `<option value="${esc(item._id)}" ${String(item._id) === String(selected || '') ? 'selected' : ''}>${esc(item.name)}${item.code ? ` (${esc(item.code)})` : ''}</option>`
      )
      .join('') || `<option value="">${esc(title)}</option>`;
  const editableRounds = activeRounds.length ? activeRounds : [application?.round].filter(Boolean);
  const form = document.createElement('dialog');
  form.className = 'application-dialog';
  form.innerHTML = `<form id="applicationEditor" method="dialog"><div class="dialog-heading"><div><small>HỒ SƠ XÉT TUYỂN</small><h2>${application ? 'Chỉnh sửa hồ sơ' : 'Tạo hồ sơ mới'}</h2></div><button type="button" class="dialog-close" aria-label="Đóng">×</button></div><div class="form-grid"><label>Ngành<select name="major" required>${choices(availableMajors, application?.major?._id, 'Chưa có ngành')}</select></label><label>Đợt tuyển sinh<select name="round" required>${choices(editableRounds, application?.round?._id, 'Chưa có đợt mở')}</select></label><label>Phương thức<select name="method" required>${choices(availableMethods, application?.method?._id, 'Chưa có phương thức')}</select></label><label>Họ tên<input name="fullName" required maxlength="100" value="${esc(personal.fullName || me.fullName)}"></label><label>Ngày sinh<input name="dob" type="date" value="${personal.dob ? new Date(personal.dob).toISOString().slice(0, 10) : ''}"></label><label>Số điện thoại<input name="phone" maxlength="30" required value="${esc(personal.phone || me.phone || '')}"></label><label>Số CCCD<input name="identityNumber" maxlength="30" value="${esc(personal.identityNumber || '')}"></label><label>Tỉnh / Thành phố<input name="province" maxlength="100" required value="${esc(personal.province || '')}"></label><label class="wide">Địa chỉ<input name="address" maxlength="250" value="${esc(personal.address || '')}"></label><label>Tổ hợp xét tuyển<select name="combination" required></select></label><div class="score-fields"></div></div><label class="file-label">Tệp minh chứng (tối đa 5 tệp, mỗi tệp 5 MB)<input name="files" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" multiple></label><p class="form-error" id="editorError" role="alert"></p><div class="dialog-actions"><button type="button" class="secondary dialog-close">Hủy</button><button type="submit">Lưu bản nháp</button></div></form>`;
  document.body.appendChild(form);
  const remove = () => form.remove();
  form.querySelectorAll('.dialog-close').forEach((button) => (button.onclick = remove));
  form.onclick = (event) => {
    if (event.target === form) remove();
  };
  form.showModal();
  const readScores = bindScoreFields(form.querySelector('#applicationEditor'), {
    methods: availableMethods,
    combinations,
    combination: application?.combination,
    scores
  });
  form.querySelector('#applicationEditor').onsubmit = async (event) => {
    event.preventDefault();
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    const data = new FormData(event.target);
    const personalInfo = Object.fromEntries(
      ['fullName', 'dob', 'identityNumber', 'province', 'phone', 'address'].map((key) => [
        key,
        data.get(key) || undefined
      ])
    );
    const { combination, scores: enteredScores } = readScores();
    try {
      const payload = {
        major: data.get('major'),
        round: data.get('round'),
        method: data.get('method'),
        combination,
        personalInfo,
        scores: enteredScores
      };
      let savedApplication = application;
      if (application)
        await request(`/applications/${application._id}`, { method: 'PUT', body: payload });
      else {
        const created = await request('/applications', { method: 'POST', body: payload });
        savedApplication = created.data;
      }
      if (savedApplication && form.querySelector('[name="files"]').files.length) {
        const files = new FormData();
        [...form.querySelector('[name="files"]').files].forEach((file) => files.append('files', file));
        await request(`/applications/${savedApplication._id}/evidence`, { method: 'POST', body: files });
      }
      form.close();
      remove();
      await loadPortal();
      toast('Đã lưu hồ sơ');
    } catch (error) {
      form.querySelector('#editorError').textContent = error.message;
      button.disabled = false;
    }
  };
}

async function deleteApplication(id) {
  if (!(await confirmBox('Xóa hồ sơ nháp này? Các tệp minh chứng đã tải lên cũng sẽ bị xóa.', 'Xóa hồ sơ')))
    return;
  try {
    await request(`/applications/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await loadPortal();
    toast('Đã xóa hồ sơ nháp');
  } catch (error) {
    toast(error.message);
  }
}

async function submitApplication(id) {
  const application = applications.find((item) => item._id === id);
  if (!application) return;
  if (
    !(await confirmBox(
      'Nộp hồ sơ này để cán bộ tiếp nhận xét duyệt? Sau khi nộp bạn không thể chỉnh sửa cho tới khi được yêu cầu bổ sung.',
      'Nộp hồ sơ'
    ))
  )
    return;
  try {
    await request(`/applications/${encodeURIComponent(id)}/submit`, { method: 'POST' });
    await loadPortal();
    toast('Đã nộp hồ sơ');
  } catch (error) {
    toast(error.message);
  }
}

$('#loginForm').onsubmit = async (event) => {
  event.preventDefault();
  $('#err').textContent = '';
  try {
    const result = await request('/auth/login', {
      method: 'POST',
      body: Object.fromEntries(new FormData(event.target))
    });
    token = result.token;
    localStorage.setItem('ts_token', token);
    await loadPortal();
  } catch (error) {
    $('#err').textContent = error.message;
  }
};

$('#profileForm').onsubmit = async (event) => {
  event.preventDefault();
  const form = Object.fromEntries(new FormData(event.target));
  try {
    const result = await request('/auth/me', { method: 'PATCH', body: form });
    me = result.data;
    renderProfile();
    $('#profileMessage').textContent = 'Đã cập nhật thông tin tài khoản.';
  } catch (error) {
    $('#profileMessage').textContent = error.message;
  }
};

$('#newApplication').onclick = () => openApplicationForm();
function logout() {
  token = '';
  localStorage.removeItem('ts_token');
  location.href = '/';
}

if (token) loadPortal();
