let token = localStorage.getItem('ts_token') || '';
let me = null;
let page = 1;
const limit = 10;
let totalPages = 1;
let allRows = [];
const labels = {
  draft: 'Bản nháp',
  submitted: 'Chờ xét duyệt',
  supplement: 'Yêu cầu bổ sung',
  approved: 'Đã duyệt',
  rejected: 'Từ chối',
  admitted: 'Trúng tuyển'
};
const resourceConfig = {
  majors: {
    title: 'ngành',
    fields: [
      { key: 'code', label: 'Mã ngành', required: true },
      { key: 'name', label: 'Tên ngành', required: true },
      { key: 'description', label: 'Mô tả', type: 'textarea' },
      { key: 'quota', label: 'Chỉ tiêu', type: 'number', required: true, min: 0 },
      { key: 'active', label: 'Đang tuyển', type: 'checkbox' }
    ]
  },
  'admission-rounds': {
    title: 'đợt tuyển sinh',
    fields: [
      { key: 'name', label: 'Tên đợt', required: true },
      { key: 'year', label: 'Năm', type: 'number', required: true, min: 2000, max: 2100 },
      { key: 'startDate', label: 'Ngày bắt đầu', type: 'date', required: true },
      { key: 'endDate', label: 'Ngày kết thúc', type: 'date', required: true },
      { key: 'status', label: 'Trạng thái', type: 'select', options: ['draft', 'open', 'closed'] }
    ]
  },
  methods: {
    title: 'phương thức',
    fields: [
      { key: 'code', label: 'Mã phương thức', required: true },
      { key: 'name', label: 'Tên phương thức', required: true },
      { key: 'description', label: 'Mô tả', type: 'textarea' },
      { key: 'subjectCombinations', label: 'Tổ hợp môn (A00, A01, D01 – cách nhau dấu phẩy)' },
      { key: 'active', label: 'Đang áp dụng', type: 'checkbox' }
    ]
  }
};

const req = request; // hàm gọi API dùng chung (common.js)

function toast(message) {
  const element = $('#toast');
  element.textContent = message;
  element.classList.add('show');
  setTimeout(() => element.classList.remove('show'), 2600);
}

function showDashboard() {
  $('#loginPanel').classList.add('hidden');
  $('#dashboard').classList.remove('hidden');
  renderAccountMenu($('#accountMenu'), me, logout);
  document
    .querySelectorAll('.admin-only')
    .forEach((element) => element.classList.toggle('hidden', me.role !== 'admin'));
  loadFilterData();
  loadApplications();
  loadStats();
}

async function loadFilterData() {
  try {
    const [roundResult, majorResult] = await Promise.all([
      req('/admission-rounds?limit=100&sort=-createdAt'),
      req('/majors?limit=100&sort=name')
    ]);
    const rounds = roundResult.data || [];
    const majors = majorResult.data || [];
    const options = (items, selected, title) =>
      `<option value="">${title}</option>${items.map((item) => `<option value="${esc(item._id)}" ${item._id === selected ? 'selected' : ''}>${esc(item.name)}</option>`).join('')}`;
    $('#roundFilter').innerHTML = options(rounds, $('#roundFilter').value, 'Tất cả đợt');
    $('#majorFilter').innerHTML = options(majors, $('#majorFilter').value, 'Tất cả ngành');
    $('#admissionRound').innerHTML =
      rounds
        .map(
          (round) => `<option value="${esc(round._id)}">${esc(round.name)} · ${esc(round.status)}</option>`
        )
        .join('') || '<option value="">Chưa có đợt tuyển sinh</option>';
  } catch (error) {
    toast(error.message);
  }
}

function renderBars(target, items, label, value, maxValue, display = value) {
  const element = $(target);
  element.innerHTML = items.length
    ? items
        .map((item) => {
          const count = Number(value(item)) || 0;
          const percent = maxValue ? Math.max(count > 0 ? 3 : 0, (count / maxValue) * 100) : 0;
          return `<div class="bar-item"><div class="bar-label"><span>${esc(label(item))}</span><b>${esc(display(item))}</b></div><div class="bar-track"><span style="width:${Math.min(100, percent)}%"></span></div></div>`;
        })
        .join('')
    : '<p class="empty-chart">Chưa có dữ liệu.</p>';
}

function renderStats(data) {
  $('#total').textContent = data.total || 0;
  for (const status of ['submitted', 'approved', 'supplement', 'rejected', 'admitted']) {
    $(`#${status}`).textContent = data.statuses?.[status] || 0;
  }
  const statusItems = Object.entries(data.statuses || {})
    .filter(([, count]) => count > 0)
    .map(([status, count]) => ({ status, count }));
  renderBars(
    '#statusChart',
    statusItems,
    (item) => labels[item.status] || item.status,
    (item) => item.count,
    Math.max(1, ...statusItems.map((item) => item.count))
  );
  renderBars(
    '#majorChart',
    data.majors || [],
    (item) => item.name || 'Ngành đã xóa',
    (item) => item.count,
    Math.max(1, ...(data.majors || []).map((item) => item.count))
  );
  renderBars(
    '#roundChart',
    data.rounds || [],
    (item) => item.name || 'Đợt đã xóa',
    (item) => item.count,
    Math.max(1, ...(data.rounds || []).map((item) => item.count))
  );
  renderBars(
    '#provinceChart',
    data.provinces || [],
    (item) => item.name,
    (item) => item.count,
    Math.max(1, ...(data.provinces || []).map((item) => item.count))
  );
  renderBars(
    '#quotaChart',
    data.majors || [],
    (item) => item.name || 'Ngành',
    (item) => item.admitted || 0,
    Math.max(1, ...(data.majors || []).map((item) => Number(item.quota) || 0)),
    (item) => `${item.admitted || 0} / ${item.quota ?? 0}`
  );
}

async function loadStats() {
  const query = new URLSearchParams();
  if ($('#roundFilter').value) query.set('round', $('#roundFilter').value);
  if ($('#majorFilter').value) query.set('major', $('#majorFilter').value);
  try {
    const result = await req(`/applications/stats?${query}`);
    renderStats(result.data || {});
  } catch (error) {
    toast(error.message);
  }
}

function queryFilters(query) {
  if ($('#majorFilter').value) query.set('major', $('#majorFilter').value);
  if ($('#roundFilter').value) query.set('round', $('#roundFilter').value);
  if ($('#status').value) query.set('status', $('#status').value);
  if ($('#search').value.trim()) query.set('search', $('#search').value.trim());
}

async function loadApplications() {
  const query = new URLSearchParams({ page, limit, sort: $('#sort').value });
  queryFilters(query);
  try {
    const result = await req(`/applications?${query}`);
    allRows = result.data || [];
    totalPages = result.pagination?.pages || 1;
    renderApplications();
    $('#pageInfo').textContent = `Trang ${page} / ${totalPages}`;
  } catch (error) {
    toast(error.message);
    $('#rows').innerHTML = `<tr><td colspan="7">${esc(error.message)}</td></tr>`;
  }
}

function renderApplications() {
  $('#rows').innerHTML = allRows.length
    ? allRows
        .map(
          (application) =>
            `<tr><td><b>${esc(application.personalInfo?.fullName || application.candidate?.fullName || '—')}</b><div class="muted">${esc(application.candidate?.email || '')}</div><div class="muted">${esc(application.personalInfo?.phone || '')}</div></td><td>${esc(application.major?.name || '—')}</td><td>${esc(application.round?.name || '—')}</td><td><b>${Number(application.score || 0).toFixed(2)}</b></td><td><span class="status ${esc(application.status)}">${esc(labels[application.status] || application.status)}</span></td><td>${application.submittedAt ? new Date(application.submittedAt).toLocaleDateString('vi-VN') : '—'}</td><td><div class="actions">${['submitted', 'supplement'].includes(application.status) ? `<button class="btn primary" data-review="${esc(application._id)}">Xử lý</button>` : ''}<button class="btn ghost" data-details="${esc(application._id)}">Chi tiết</button></div></td></tr>`
        )
        .join('')
    : '<tr><td colspan="7">Không có hồ sơ phù hợp.</td></tr>';
  document
    .querySelectorAll('[data-review]')
    .forEach(
      (button) =>
        (button.onclick = () => openReview(allRows.find((item) => item._id === button.dataset.review)))
    );
  document
    .querySelectorAll('[data-details]')
    .forEach(
      (button) =>
        (button.onclick = () => showDetails(allRows.find((item) => item._id === button.dataset.details)))
    );
}

function openDialog(html, onSubmit, className = '') {
  const dialog = document.createElement('dialog');
  dialog.className = `admin-dialog ${className}`.trim();
  if (typeof html === 'string') dialog.innerHTML = html;
  else dialog.append(html);
  document.body.appendChild(dialog);
  const close = () => {
    dialog.close();
    dialog.remove();
  };
  dialog.querySelectorAll('[data-close]').forEach((button) => (button.onclick = close));
  dialog.onclick = (event) => {
    if (event.target === dialog) close();
  };
  dialog.showModal();
  if (onSubmit) dialog.querySelector('form').onsubmit = (event) => onSubmit(event, dialog, close);
  return dialog;
}

function openReview(application) {
  if (!application) return;
  const statusOptions = ['supplement', 'approved', 'rejected']
    .map(
      (status) =>
        `<option value="${status}" ${status === application.status ? 'selected' : ''}>${labels[status]}</option>`
    )
    .join('');
  openDialog(
    `<form><div class="dialog-heading"><div><small>XỬ LÝ HỒ SƠ</small><h2>${esc(application.personalInfo?.fullName || application.candidate?.fullName || 'Thí sinh')}</h2></div><button type="button" class="dialog-close" data-close>×</button></div><label>Trạng thái<select name="status">${statusOptions}</select></label><label>Ghi chú cho thí sinh<textarea name="reviewNote" maxlength="2000" rows="4">${esc(application.reviewNote || '')}</textarea></label><p class="form-error" role="alert"></p><div class="dialog-actions"><button type="button" class="btn ghost" data-close>Hủy</button><button class="btn primary" type="submit">Lưu xử lý</button></div></form>`,
    async (event, dialog, close) => {
      event.preventDefault();
      const button = dialog.querySelector('[type="submit"]');
      button.disabled = true;
      const form = Object.fromEntries(new FormData(event.target));
      try {
        await req(`/applications/${encodeURIComponent(application._id)}/review`, {
          method: 'PATCH',
          body: form
        });
        close();
        toast('Đã cập nhật hồ sơ');
        await Promise.all([loadApplications(), loadStats()]);
      } catch (error) {
        dialog.querySelector('.form-error').textContent = error.message;
        button.disabled = false;
      }
    }
  );
}

function showDetails(application) {
  if (!application) return;
  const personal = application.personalInfo || {};
  const scores = application.scores || {};
  const evidence =
    (application.evidence || [])
      .map((filename) => {
        const name = String(filename).split(/[\\/]/).pop();
        return `<button type="button" class="text-btn" data-evidence="${esc(name)}">${esc(name)}</button>`;
      })
      .join('') || 'Chưa có';
  const dialog = openDialog(
    `<div class="dialog-heading"><div><small>CHI TIẾT HỒ SƠ</small><h2>${esc(personal.fullName || application.candidate?.fullName || 'Thí sinh')}</h2></div><button type="button" class="dialog-close" data-close>×</button></div><dl class="details-grid"><dt>Email</dt><dd>${esc(application.candidate?.email || '—')}</dd><dt>Số điện thoại</dt><dd>${esc(personal.phone || '—')}</dd><dt>Ngày sinh</dt><dd>${personal.dob ? new Date(personal.dob).toLocaleDateString('vi-VN') : '—'}</dd><dt>Địa chỉ</dt><dd>${esc([personal.address, personal.province].filter(Boolean).join(', ') || '—')}</dd><dt>Ngành / đợt</dt><dd>${esc(application.major?.name || '—')} / ${esc(application.round?.name || '—')}</dd><dt>Phương thức</dt><dd>${esc(application.method?.name || '—')}</dd><dt>Điểm xét tuyển</dt><dd>${Number(application.score || 0).toFixed(2)} (${esc(
      [
        application.combination,
        Object.entries(scores)
          .map(([key, value]) => `${subjectNames[key] || key} ${value}`)
          .join(', ')
      ]
        .filter(Boolean)
        .join(': ') || '—'
    )})</dd><dt>Trạng thái</dt><dd>${esc(labels[application.status] || application.status)}</dd><dt>Ghi chú</dt><dd>${esc(application.reviewNote || '—')}</dd><dt>Minh chứng</dt><dd class="evidence-actions">${evidence}</dd></dl>`
  );
  dialog.querySelectorAll('[data-evidence]').forEach((button) => {
    button.onclick = async () => {
      try {
        const response = await fetch(
          `${API}/applications/${encodeURIComponent(application._id)}/evidence/${encodeURIComponent(button.dataset.evidence)}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (!response.ok) throw new Error('Không thể tải tệp minh chứng');
        const url = URL.createObjectURL(await response.blob());
        const link = document.createElement('a');
        link.href = url;
        link.download = button.dataset.evidence;
        link.click();
        URL.revokeObjectURL(url);
      } catch (error) {
        toast(error.message);
      }
    };
  });
}

async function loadResource(resource) {
  const target = $(`#${resource === 'admission-rounds' ? 'rounds' : resource}Table`);
  if (!target) return;
  try {
    const result = await req(`/${resource}?limit=100&sort=-createdAt`);
    const fields = resourceConfig[resource].fields.slice(
      0,
      resource === 'majors' ? 4 : resource === 'admission-rounds' ? 5 : 4
    );
    target.innerHTML = `<div class="card table-card"><div class="table-scroll"><table class="resource-table"><thead><tr>${fields.map((field) => `<th>${esc(field.label)}</th>`).join('')}<th>Thao tác</th></tr></thead><tbody>${(result.data || []).map((item) => `<tr>${fields.map((field) => `<td>${esc(Array.isArray(item[field.key]) ? item[field.key].join(', ') : item[field.key])}</td>`).join('')}<td><div class="resource-actions"><button class="btn ghost" data-edit-resource="${esc(item._id)}">Sửa</button><button class="btn ghost" data-delete-resource="${esc(item._id)}">Xóa</button></div></td></tr>`).join('') || `<tr><td colspan="${fields.length + 1}">Chưa có dữ liệu.</td></tr>`}</tbody></table></div></div>`;
    target
      .querySelectorAll('[data-edit-resource]')
      .forEach((button) => (button.onclick = () => editResource(resource, button.dataset.editResource)));
    target
      .querySelectorAll('[data-delete-resource]')
      .forEach((button) => (button.onclick = () => deleteResource(resource, button.dataset.deleteResource)));
  } catch (error) {
    target.innerHTML = `<div class="card resource-error">${esc(error.message)}</div>`;
  }
}

function resourceForm(resource, current = {}) {
  return resourceConfig[resource].fields
    .map((field) => {
      const value = current[field.key];
      if (field.type === 'checkbox')
        return `<label class="checkbox-label"><input name="${field.key}" type="checkbox" ${value === undefined ? 'checked' : value ? 'checked' : ''}>${esc(field.label)}</label>`;
      if (field.type === 'select')
        return `<label>${esc(field.label)}<select name="${field.key}">${field.options.map((option) => `<option value="${option}" ${option === value ? 'selected' : ''}>${option}</option>`).join('')}</select></label>`;
      if (field.type === 'textarea')
        return `<label>${esc(field.label)}<textarea name="${field.key}" rows="3">${esc(value || '')}</textarea></label>`;
      const dateValue =
        field.type === 'date' && value ? new Date(value).toISOString().slice(0, 10) : (value ?? '');
      return `<label>${esc(field.label)}<input name="${field.key}" type="${field.type || 'text'}" value="${esc(dateValue)}" ${field.required ? 'required' : ''} ${field.min !== undefined ? `min="${field.min}"` : ''} ${field.max !== undefined ? `max="${field.max}"` : ''}></label>`;
    })
    .join('');
}

async function saveResource(resource, id, dialog, close) {
  const form = dialog.querySelector('form');
  const values = Object.fromEntries(new FormData(form));
  for (const field of resourceConfig[resource].fields) {
    const input = form.elements[field.key];
    if (field.type === 'checkbox') values[field.key] = input.checked;
    if (field.type === 'number') values[field.key] = Number(values[field.key]);
    if (field.key === 'subjectCombinations')
      values[field.key] = (values[field.key] || '')
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean);
  }
  const button = form.querySelector('[type="submit"]');
  button.disabled = true;
  try {
    await req(`/${resource}${id ? `/${encodeURIComponent(id)}` : ''}`, {
      method: id ? 'PUT' : 'POST',
      body: values
    });
    close();
    toast(`Đã ${id ? 'cập nhật' : 'thêm'} ${resourceConfig[resource].title}`);
    await loadResource(resource);
    await loadFilterData();
    await Promise.all([loadStats(), loadApplications()]);
  } catch (error) {
    dialog.querySelector('.form-error').textContent = error.message;
    button.disabled = false;
  }
}

function createResource(resource, current = {}, id = '') {
  openDialog(
    `<form><div class="dialog-heading"><div><small>QUẢN LÝ DỮ LIỆU</small><h2>${id ? 'Chỉnh sửa' : 'Thêm'} ${esc(resourceConfig[resource].title)}</h2></div><button type="button" class="dialog-close" data-close>×</button></div><div class="resource-form-grid">${resourceForm(resource, current)}</div><p class="form-error" role="alert"></p><div class="dialog-actions"><button type="button" class="btn ghost" data-close>Hủy</button><button class="btn primary" type="submit">Lưu</button></div></form>`,
    (event, dialog, close) => {
      event.preventDefault();
      saveResource(resource, id, dialog, close);
    }
  );
}

async function editResource(resource, id) {
  try {
    const result = await req(`/${resource}/${encodeURIComponent(id)}`);
    createResource(resource, result.data, id);
  } catch (error) {
    toast(error.message);
  }
}

async function deleteResource(resource, id) {
  if (
    !(await confirmBox(
      'Xóa dữ liệu này? Hệ thống sẽ từ chối nếu còn hồ sơ hoặc thông báo đang tham chiếu.',
      'Xóa'
    ))
  )
    return;
  try {
    await req(`/${resource}/${encodeURIComponent(id)}`, { method: 'DELETE' });
    toast('Đã xóa dữ liệu');
    await loadResource(resource);
    await loadFilterData();
    await Promise.all([loadStats(), loadApplications()]);
  } catch (error) {
    toast(error.message);
  }
}

async function runAutoAdmission() {
  const id = $('#admissionRound').value;
  if (!id) return toast('Chưa có đợt tuyển sinh');
  if (
    !(await confirmBox(
      'Xét tuyển tự động theo chỉ tiêu cho đợt đã đóng? Thao tác sẽ cập nhật trạng thái hồ sơ đủ điều kiện.',
      'Xét tuyển'
    ))
  )
    return;
  try {
    const result = await req(`/applications/auto-admit/${encodeURIComponent(id)}`, { method: 'POST' });
    const data = result.data;
    $('#admissionResult').innerHTML =
      `<div class="result-grid"><div class="result-item"><b>${esc(result.message)}</b></div>${data.summary.map((item) => `<div class="result-item"><b>${esc(item.major.name)}</b><br>Chỉ tiêu: ${item.quota} · Đủ điều kiện: ${item.eligible} · Trúng tuyển thêm: ${item.admitted} · Đã trúng tuyển: ${item.previouslyAdmitted} · Điểm chuẩn tạm tính: ${item.cutoffScore ?? '—'}</div>`).join('')}</div>`;
    toast('Đã hoàn tất xét tuyển');
    await Promise.all([loadApplications(), loadStats()]);
  } catch (error) {
    toast(error.message);
  }
}

async function exportApplicationsCsv() {
  const query = new URLSearchParams();
  queryFilters(query);
  try {
    const response = await fetch(`${API}/applications/export/csv?${query}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!response.ok) {
      const result = await response.json().catch(() => ({}));
      throw new Error(result.message || 'Không thể xuất dữ liệu');
    }
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = url;
    link.download = 'danh-sach-ho-so-tuyen-sinh.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast('Đã xuất danh sách hồ sơ');
  } catch (error) {
    toast(error.message);
  }
}

// ---- Thông báo tuyển sinh: admin và cán bộ được đăng/sửa, chỉ admin được xóa ----
let announcementRows = [];
let roundOptions = [];

async function loadAnnouncementTable() {
  const target = $('#announcementsTable');
  try {
    const [list, roundResult] = await Promise.all([
      req('/announcements/manage'),
      req('/admission-rounds?limit=100&sort=-createdAt')
    ]);
    announcementRows = list.data || [];
    roundOptions = roundResult.data || [];
    const rows = announcementRows
      .map(
        (item) =>
          `<tr><td><b>${esc(item.title)}</b></td><td>${esc(item.round?.name || '—')}</td><td><span class="status ${item.published ? 'approved' : 'draft'}">${item.published ? 'Đã đăng' : 'Bản nháp'}</span></td><td>${new Date(item.createdAt).toLocaleDateString('vi-VN')}</td><td><div class="resource-actions"><button class="btn ghost" data-edit-announcement="${esc(item._id)}">Sửa</button>${me.role === 'admin' ? `<button class="btn ghost" data-delete-announcement="${esc(item._id)}">Xóa</button>` : ''}</div></td></tr>`
      )
      .join('');
    target.innerHTML = `<div class="card table-card"><div class="table-scroll"><table class="resource-table"><thead><tr><th>Tiêu đề</th><th>Đợt</th><th>Trạng thái</th><th>Ngày tạo</th><th>Thao tác</th></tr></thead><tbody>${rows || '<tr><td colspan="5">Chưa có thông báo.</td></tr>'}</tbody></table></div></div>`;
    target
      .querySelectorAll('[data-edit-announcement]')
      .forEach(
        (button) =>
          (button.onclick = () =>
            openAnnouncementForm(
              announcementRows.find((item) => item._id === button.dataset.editAnnouncement)
            ))
      );
    target
      .querySelectorAll('[data-delete-announcement]')
      .forEach((button) => (button.onclick = () => deleteAnnouncement(button.dataset.deleteAnnouncement)));
  } catch (error) {
    target.innerHTML = `<div class="card resource-error">${esc(error.message)}</div>`;
  }
}

function openAnnouncementForm(item = null) {
  const content = document.querySelector('#announcementFormTemplate').content.cloneNode(true);
  content.querySelector('[data-announcement-form-title]').textContent =
    item ? 'Chỉnh sửa thông báo' : 'Thêm thông báo';
  content.querySelector('[data-announcement-save]').textContent = item ? 'Cập nhật' : 'Lưu thông báo';
  content.querySelector('[name="title"]').value = item?.title || '';
  content.querySelector('[name="content"]').value = item?.content || '';
  content.querySelector('[name="published"]').checked = item?.published || false;
  const roundSelect = content.querySelector('[data-announcement-round]');
  roundOptions.forEach((round) => {
    const option = document.createElement('option');
    option.value = round._id;
    option.textContent = round.name;
    option.selected = item?.round?._id === round._id;
    roundSelect.appendChild(option);
  });
  const contentInput = content.querySelector('[name="content"]');
  const contentCount = content.querySelector('[data-content-count]');
  contentCount.textContent = `${contentInput.value.length}/10000`;
  contentInput.addEventListener('input', () => {
    contentCount.textContent = `${contentInput.value.length}/10000`;
  });
  openDialog(content, async (event, dialog, close) => {
      event.preventDefault();
      const form = event.target;
      const button = form.querySelector('[type="submit"]');
      button.disabled = true;
      const body = {
        title: form.elements.title.value.trim(),
        content: form.elements.content.value.trim(),
        round: form.elements.round.value,
        published: form.elements.published.checked
      };
      try {
        await req(item ? `/announcements/${encodeURIComponent(item._id)}` : '/announcements', {
          method: item ? 'PUT' : 'POST',
          body
        });
        close();
        toast(item ? 'Đã cập nhật thông báo' : 'Đã thêm thông báo');
        await loadAnnouncementTable();
      } catch (error) {
        dialog.querySelector('.form-error').textContent = error.message;
        button.disabled = false;
      }
    }, 'announcement-admin-dialog');
}

async function deleteAnnouncement(id) {
  if (!(await confirmBox('Xóa thông báo này? Thao tác không thể hoàn tác.', 'Xóa'))) return;
  try {
    await req(`/announcements/${encodeURIComponent(id)}`, { method: 'DELETE' });
    toast('Đã xóa thông báo');
    await loadAnnouncementTable();
  } catch (error) {
    toast(error.message);
  }
}

$('#newAnnouncement').onclick = () => openAnnouncementForm();

$('#loginForm').onsubmit = async (event) => {
  event.preventDefault();
  $('#loginError').textContent = '';
  try {
    const result = await req('/auth/login', {
      method: 'POST',
      body: Object.fromEntries(new FormData(event.target))
    });
    token = result.token;
    localStorage.setItem('ts_token', token);
    me = result.data;
    if (!['staff', 'admin'].includes(me.role)) {
      token = '';
      localStorage.removeItem('ts_token');
      throw new Error('Tài khoản không có quyền cán bộ/quản trị');
    }
    showDashboard();
  } catch (error) {
    $('#loginError').textContent = error.message;
  }
};

function logout() {
  token = '';
  me = null;
  localStorage.removeItem('ts_token');
  location.href = '/';
}

document.querySelectorAll('.tab').forEach(
  (button) =>
    (button.onclick = () => {
      document.querySelectorAll('.tab').forEach((tab) => tab.classList.toggle('active', tab === button));
      document.querySelectorAll('.tab-panel').forEach((panel) => panel.classList.add('hidden'));
      $(`#tab-${button.dataset.tab}`).classList.remove('hidden');
      if (['majors', 'methods'].includes(button.dataset.tab)) loadResource(button.dataset.tab);
      if (button.dataset.tab === 'rounds') loadResource('admission-rounds');
      if (button.dataset.tab === 'announcements') loadAnnouncementTable();
    })
);
document
  .querySelectorAll('[data-create]')
  .forEach((button) => (button.onclick = () => createResource(button.dataset.create)));
$('#refresh').onclick = () => {
  page = 1;
  loadStats();
  loadApplications();
};
$('#roundFilter').onchange = $('#majorFilter').onchange = () => {
  page = 1;
  loadStats();
  loadApplications();
};
$('#status').onchange = $('#sort').onchange = () => {
  page = 1;
  loadApplications();
};
let searchTimer;
$('#search').oninput = () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    page = 1;
    loadApplications();
  }, 350);
};
$('#exportCsv').onclick = exportApplicationsCsv;
$('#prev').onclick = () => {
  if (page > 1) {
    page -= 1;
    loadApplications();
  }
};
$('#next').onclick = () => {
  if (page < totalPages) {
    page += 1;
    loadApplications();
  }
};
$('#runAdmission').onclick = runAutoAdmission;

(async () => {
  if (!token) return;
  try {
    const result = await req('/auth/me');
    me = result.data;
    if (['staff', 'admin'].includes(me.role)) showDashboard();
    else {
      token = '';
      localStorage.removeItem('ts_token');
    }
  } catch {
    token = '';
    localStorage.removeItem('ts_token');
  }
})();
