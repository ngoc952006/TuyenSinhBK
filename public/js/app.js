let token = localStorage.getItem('ts_token') || '';
let currentUser = null;
let majors = [];
let rounds = [];
let methods = [];
let announcementItems = [];

function toast(message) {
  const element = $('#toast');
  element.textContent = message;
  element.classList.add('show');
  setTimeout(() => element.classList.remove('show'), 3000);
}

function cloneTemplate(id) {
  return document.querySelector(`#${id}`).content.cloneNode(true);
}

function showModal(content) {
  $('#modalContent').replaceChildren(content);
  $('#modalBackdrop').classList.remove('hidden');
}

function closeModal() {
  $('#modalBackdrop').classList.add('hidden');
  $('#modalContent').replaceChildren();
}

function authModal(mode = 'login') {
  const isLogin = mode === 'login';
  const content = cloneTemplate('authTemplate');
  content.querySelector('[data-auth-title]').textContent = isLogin
    ? 'Đăng nhập tài khoản'
    : 'Tạo tài khoản thí sinh';
  content.querySelector('[data-auth-subtitle]').textContent = isLogin
    ? 'Đăng nhập để quản lý hồ sơ xét tuyển.'
    : 'Đăng ký để bắt đầu hành trình xét tuyển.';
  content.querySelector('[data-auth-submit]').textContent = isLogin
    ? 'Đăng nhập'
    : 'Đăng ký tài khoản';
  content.querySelector('[data-auth-switch-label]').textContent = isLogin
    ? 'Chưa có tài khoản?'
    : 'Đã có tài khoản?';
  content.querySelector('#authSwitch').textContent = isLogin ? 'Đăng ký ngay' : 'Đăng nhập';
  if (isLogin) content.querySelector('[data-register-only]').remove();
  showModal(content);
  $('#authSwitch').onclick = () => authModal(isLogin ? 'register' : 'login');
  $('#authForm').onsubmit = async (event) => {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.target));
    const button = event.target.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const result = await request(`/auth/${isLogin ? 'login' : 'register'}`, { method: 'POST', body: form });
      token = result.token;
      localStorage.setItem('ts_token', token);
      currentUser = result.data;
      closeModal();
      updateAuth();
      toast(isLogin ? 'Đăng nhập thành công' : 'Đăng ký thành công');
      setTimeout(() => {
        location.href = currentUser.role === 'candidate' ? '/portal.html' : '/admin.html';
      }, 600);
    } catch (error) {
      $('#authError').textContent = error.message;
    } finally {
      button.disabled = false;
    }
  };
}

function updateAuth() {
  const loggedIn = Boolean(token && currentUser);
  $('#loginOpen').classList.toggle('hidden', loggedIn);
  $('#registerOpen').classList.toggle('hidden', loggedIn);
  if (loggedIn) renderAccountMenu($('#accountMenu'), currentUser, logout);
  else $('#accountMenu').classList.add('hidden');
}

function logout() {
  token = '';
  currentUser = null;
  localStorage.removeItem('ts_token');
  updateAuth();
  toast('Đã đăng xuất');
}

async function loadMe() {
  if (!token) return;
  try {
    const result = await request('/auth/me');
    currentUser = result.data;
  } catch {
    token = '';
    currentUser = null;
    localStorage.removeItem('ts_token');
  }
  updateAuth();
}

async function loadMajors() {
  try {
    const result = await request('/majors?limit=100&active=true');
    majors = result.data || [];
    $('#statMajors').textContent = majors.length;
    renderMajors();
  } catch (error) {
    $('#statMajors').textContent = '0';
    const card = document.createElement('div');
    card.className = 'loading-card';
    card.textContent = `${error.message}. Không tải được danh sách ngành.`;
    $('#majorGrid').replaceChildren(card);
  }
}

function renderMajors() {
  const query = ($('#majorSearch').value || '').toLowerCase();
  const list = majors.filter((major) => `${major.name} ${major.code}`.toLowerCase().includes(query));
  const cards = document.createDocumentFragment();
  if (!list.length) {
    const empty = document.createElement('div');
    empty.className = 'loading-card';
    empty.textContent = 'Không tìm thấy ngành phù hợp.';
    cards.appendChild(empty);
  } else {
    list.forEach((major, index) => {
      const card = cloneTemplate('majorCardTemplate');
      card.querySelector('[data-major-name]').textContent = major.name;
      card.querySelector('[data-major-description]').textContent =
        major.description || 'Chương trình đào tạo gắn với thực tiễn, phát triển kiến thức và kỹ năng nghề nghiệp.';
      card.querySelector('[data-major-code]').textContent = major.code;
      card.querySelector('[data-major-quota]').textContent = major.quota ?? '—';
      card.querySelector('.major-icon').textContent = ['⌘', '▣', '⌁', '◈', '✦', '⌬'][index % 6];
      card.querySelectorAll('[data-major-detail]').forEach((element) => {
        element.dataset.majorDetail = major._id;
        if (element.classList.contains('major-detail-button'))
          element.setAttribute('aria-label', `Xem chi tiết ngành ${major.name}`);
      });
      cards.appendChild(card);
    });
  }
  $('#majorGrid').replaceChildren(cards);
  document.querySelectorAll('[data-major-detail]').forEach((element) => {
    element.onclick = () => openMajorDetail(element.dataset.majorDetail);
  });
}

function openMajorDetail(majorId) {
  const major = majors.find((item) => String(item._id) === String(majorId));
  if (!major) {
    toast('Không tìm thấy thông tin ngành');
    return;
  }
  const content = cloneTemplate('majorDetailTemplate');
  content.querySelector('[data-major-detail-name]').textContent = major.name;
  content.querySelector('[data-major-detail-code]').textContent = `Mã ngành ${major.code}`;
  content.querySelector('[data-major-detail-quota]').textContent = major.quota ?? '—';
  content.querySelector('[data-major-detail-status]').textContent = major.active ? 'Đang tuyển' : 'Tạm ngừng';
  content.querySelector('[data-major-detail-description]').textContent =
    major.description || 'Chương trình đào tạo gắn với thực tiễn, phát triển kiến thức và kỹ năng nghề nghiệp cần thiết cho thị trường lao động.';
  content.querySelector('#majorDetailApply').disabled = !major.active;
  showModal(content);
  $('#majorDetailClose').onclick = closeModal;
  $('#majorDetailApply').onclick = () => {
    closeModal();
    openApplication(major._id);
  };
}

async function loadAnnouncements() {
  try {
    const result = await request('/announcements');
    const items = (result.data || []).filter((item) => item.published);
    announcementItems = items;
    $('#statAnnouncements').textContent = items.length;
    const cards = document.createDocumentFragment();
    if (!items.length) {
      const empty = document.createElement('div');
      empty.className = 'loading-card';
      empty.textContent = 'Chưa có thông báo mới.';
      cards.appendChild(empty);
    } else {
      items.slice(0, 6).forEach((item) => {
        const card = cloneTemplate('announcementCardTemplate');
        const date = new Date(item.createdAt);
        const button = card.querySelector('[data-announcement-detail]');
        button.dataset.announcementDetail = item._id;
        button.setAttribute('aria-label', `Xem chi tiết: ${item.title}`);
        card.querySelector('[data-announcement-date]').dateTime = date.toISOString();
        card.querySelector('[data-announcement-day]').textContent = date.toLocaleDateString('vi-VN', {
          day: '2-digit'
        });
        card.querySelector('[data-announcement-month]').textContent = date.toLocaleDateString('vi-VN', {
          month: 'long',
          year: 'numeric'
        });
        card.querySelector('[data-announcement-round]').textContent = item.round?.name || 'Thông báo chung';
        card.querySelector('[data-announcement-title]').textContent = item.title;
        card.querySelector('[data-announcement-excerpt]').textContent =
          item.content.length > 150 ? `${item.content.slice(0, 150).trim()}...` : item.content;
        cards.appendChild(card);
      });
    }
    $('#announcementList').replaceChildren(cards);
    document.querySelectorAll('[data-announcement-detail]').forEach((element) => {
      element.onclick = () => openAnnouncementDetail(element.dataset.announcementDetail);
    });
  } catch (error) {
    $('#statAnnouncements').textContent = '0';
    const card = document.createElement('div');
    card.className = 'loading-card';
    card.textContent = error.message;
    $('#announcementList').replaceChildren(card);
  }
}

function openAnnouncementDetail(announcementId) {
  const item = announcementItems.find(
    (announcement) => String(announcement._id) === String(announcementId)
  );
  if (!item) {
    toast('Không tìm thấy thông báo');
    return;
  }
  const date = new Date(item.createdAt).toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
  const content = cloneTemplate('announcementDetailTemplate');
  content.querySelector('[data-announcement-detail-title]').textContent = item.title;
  content.querySelector('[data-announcement-detail-round]').textContent =
    item.round?.name || 'Thông báo chung';
  const detailDate = content.querySelector('[data-announcement-detail-date]');
  detailDate.dateTime = new Date(item.createdAt).toISOString();
  detailDate.textContent = `Ngày đăng: ${date}`;
  content.querySelector('[data-announcement-detail-content]').textContent = item.content;
  showModal(content);
  $('#announcementDetailClose').onclick = closeModal;
}

async function loadAdmissionData() {
  try {
    const [roundResult, methodResult] = await Promise.all([
      request('/admission-rounds?limit=100&sort=-startDate'),
      request('/methods?limit=100&active=true')
    ]);
    rounds = roundResult.data || [];
    methods = methodResult.data || [];
    const now = new Date();
    const openRounds = rounds.filter(
      (round) =>
        round.status === 'open' &&
        now >= new Date(round.startDate) &&
        now <= new Date(round.endDate).setUTCHours(23, 59, 59, 999)
    );
    const statMethods = $('#statMethods');
    const statRounds = $('#statRounds');
    const heroYear = $('#heroYear');
    if (statMethods) statMethods.textContent = methods.length;
    if (statRounds) statRounds.textContent = openRounds.length;
    if (openRounds[0] && heroYear)
      heroYear.textContent = `${openRounds[0].year} – ${Number(openRounds[0].year) + 1}`;
    const columns = document.createElement('div');
    columns.className = 'admission-columns';
    const roundColumn = document.createElement('div');
    const roundTitle = document.createElement('h3');
    roundTitle.textContent = 'Đợt tuyển sinh';
    roundColumn.appendChild(roundTitle);
    if (rounds.length) {
      rounds.forEach((round) => {
        const card = cloneTemplate('roundCardTemplate');
        card.querySelector('[data-round-name]').textContent = round.name;
        card.querySelector('[data-round-period]').textContent =
          `${round.year} · ${new Date(round.startDate).toLocaleDateString('vi-VN')} – ${new Date(round.endDate).toLocaleDateString('vi-VN')}`;
        const status = card.querySelector('[data-round-status]');
        status.classList.add(round.status);
        status.textContent = round.status === 'open' ? 'Đang mở' : round.status === 'closed' ? 'Đã đóng' : 'Sắp mở';
        roundColumn.appendChild(card);
      });
    } else {
      const empty = document.createElement('p');
      empty.textContent = 'Chưa có đợt tuyển sinh.';
      roundColumn.appendChild(empty);
    }
    const methodColumn = document.createElement('div');
    const methodTitle = document.createElement('h3');
    methodTitle.textContent = 'Phương thức xét tuyển';
    methodColumn.appendChild(methodTitle);
    if (methods.length) {
      methods.forEach((method) => {
        const card = cloneTemplate('methodCardTemplate');
        card.querySelector('[data-method-name]').textContent = method.name;
        card.querySelector('[data-method-description]').textContent =
          method.description || (method.subjectCombinations || []).join(' · ') || 'Thông tin chi tiết đang được cập nhật.';
        methodColumn.appendChild(card);
      });
    } else {
      const empty = document.createElement('p');
      empty.textContent = 'Chưa có phương thức xét tuyển.';
      methodColumn.appendChild(empty);
    }
    columns.append(roundColumn, methodColumn);
    $('#admissionInfo').replaceChildren(columns);
    if (!openRounds.length) {
      const notice = document.createElement('p');
      notice.className = 'admission-notice';
      notice.textContent = 'Hiện chưa có đợt nhận hồ sơ đang mở.';
      $('#admissionInfo').appendChild(notice);
    }
  } catch (error) {
    rounds = [];
    methods = [];
    $('#statMethods').textContent = '0';
    $('#statRounds').textContent = '0';
    const card = document.createElement('div');
    card.className = 'loading-card';
    card.textContent = `${error.message}. Không tải được thông tin tuyển sinh.`;
    $('#admissionInfo').replaceChildren(card);
  }
}

async function openApplication(majorId = '') {
  if (!token) {
    authModal('login');
    toast('Đăng nhập tài khoản thí sinh trước nhé');
    return;
  }
  if (!currentUser) await loadMe();
  if (currentUser?.role !== 'candidate') {
    toast('Chức năng nộp hồ sơ dành cho thí sinh');
    return;
  }
  if (!rounds.length || !methods.length) await loadAdmissionData();
  const now = new Date();
  const openRounds = rounds.filter(
    (round) =>
      round.status === 'open' &&
      now >= new Date(round.startDate) &&
      now <= new Date(round.endDate).setUTCHours(23, 59, 59, 999)
  );
  if (!openRounds.length || !methods.length || !majors.length) {
    toast('Hiện chưa đủ thông tin ngành, phương thức hoặc đợt đang mở để đăng ký');
    return;
  }
  let combinations;
  try {
    combinations = await loadCombinations();
  } catch (error) {
    toast(error.message);
    return;
  }
  const content = cloneTemplate('applicationTemplate');
  const majorSelect = content.querySelector('[data-application-major]');
  majors.forEach((major) => {
    const option = document.createElement('option');
    option.value = major._id;
    option.textContent = `${major.name} (${major.code})`;
    option.selected = String(major._id) === String(majorId);
    majorSelect.appendChild(option);
  });
  const roundSelect = content.querySelector('[data-application-round]');
  openRounds.forEach((round) => {
    const option = document.createElement('option');
    option.value = round._id;
    option.textContent = `${round.name} – ${round.year}`;
    roundSelect.appendChild(option);
  });
  const methodSelect = content.querySelector('[data-application-method]');
  methods.forEach((method) => {
    const option = document.createElement('option');
    option.value = method._id;
    option.textContent = method.name;
    methodSelect.appendChild(option);
  });
  content.querySelector('[data-application-full-name]').value = currentUser.fullName;
  showModal(content);
  const readScores = bindScoreFields($('#applicationForm'), { methods, combinations, wrap: true });
  $('#applicationForm').onsubmit = async (event) => {
    event.preventDefault();
    const button = event.target.querySelector('button[type="submit"]');
    button.disabled = true;
    const form = new FormData(event.target);
    const { combination, scores } = readScores();
    const personalInfo = Object.fromEntries(
      ['fullName', 'dob', 'phone', 'identityNumber', 'province', 'address'].map((key) => [
        key,
        form.get(key) || undefined
      ])
    );
    try {
      await request('/applications', {
        method: 'POST',
        body: {
          major: form.get('major'),
          round: form.get('round'),
          method: form.get('method'),
          combination,
          personalInfo,
          scores
        }
      });
      closeModal();
      toast('Đã tạo hồ sơ nháp. Mở Cổng thí sinh để kiểm tra và nộp hồ sơ.');
      setTimeout(() => {
        location.href = '/portal.html';
      }, 800);
    } catch (error) {
      $('#applicationError').textContent = error.message;
      button.disabled = false;
    }
  };
}

$('#loginOpen').onclick = () => authModal('login');
$('#registerOpen').onclick = () => authModal('register');
$('#modalClose').onclick = closeModal;
$('#modalBackdrop').onclick = (event) => {
  if (event.target.id === 'modalBackdrop') closeModal();
};
$('#majorSearch').oninput = renderMajors;
$('#heroApply').onclick = () => openApplication();
$('#bandApply').onclick = () => openApplication();
$('#whyApply').onclick = () => openApplication();
$('#mobileMenu').onclick = () => $('.topbar').classList.toggle('menu-open');

(async () => {
  await loadMe();
  updateAuth();
  await Promise.all([loadMajors(), loadAnnouncements(), loadAdmissionData()]);
})();
