const nodemailer = require('nodemailer');

// Gửi email thông báo kết quả hồ sơ. Chưa cấu hình SMTP thì bỏ qua, lỗi SMTP không làm hỏng việc duyệt hồ sơ.
// Hàm sendApplicationResult luôn trả về 'sent' | 'skipped' | 'failed' và không bao giờ ném lỗi.
const STATUS_TEXT = {
  supplement: {
    subject: 'Hồ sơ tuyển sinh cần bổ sung',
    headline: 'Hồ sơ của bạn cần bổ sung thông tin',
    body: 'Cán bộ tuyển sinh yêu cầu bạn bổ sung hồ sơ. Vui lòng đăng nhập, chỉnh sửa theo ghi chú và nộp lại.'
  },
  approved: {
    subject: 'Hồ sơ tuyển sinh đã được duyệt',
    headline: 'Hồ sơ của bạn đã được duyệt',
    body: 'Hồ sơ hợp lệ và đang chờ xét tuyển theo chỉ tiêu của ngành.'
  },
  rejected: {
    subject: 'Kết quả hồ sơ tuyển sinh',
    headline: 'Hồ sơ của bạn không được duyệt',
    body: 'Rất tiếc, hồ sơ của bạn chưa đáp ứng điều kiện xét tuyển.'
  },
  admitted: {
    subject: 'Chúc mừng! Bạn đã trúng tuyển',
    headline: 'Chúc mừng bạn đã trúng tuyển',
    body: 'Bạn đã trúng tuyển theo kết quả xét tuyển. Vui lòng theo dõi thông báo của nhà trường để làm thủ tục nhập học.'
  }
};

const escapeHtml = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

let cached;
function getTransporter() {
  if (!process.env.SMTP_HOST) return null;
  const key = [process.env.SMTP_HOST, process.env.SMTP_PORT, process.env.SMTP_USER].join('|');
  if (cached?.key === key) return cached.transporter;
  const port = Number(process.env.SMTP_PORT) || 587;
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : port === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000
  });
  cached = { key, transporter };
  return transporter;
}

function buildMessage(application, status) {
  const text = STATUS_TEXT[status];
  const name = application.personalInfo?.fullName || application.candidate?.fullName || 'bạn';
  const major = application.major?.name ? `${application.major.name} (${application.major.code})` : '';
  const round = application.round?.name || '';
  const note = application.reviewNote || '';
  const link = `${process.env.APP_URL || 'http://localhost:5000'}/portal.html`;

  const lines = [`Xin chào ${name},`, '', text.body];
  if (major) lines.push('', `Ngành: ${major}`);
  if (round) lines.push(`Đợt tuyển sinh: ${round}`);
  if (note) lines.push('', `Ghi chú của cán bộ: ${note}`);
  lines.push('', `Xem chi tiết tại cổng thí sinh: ${link}`, '', 'Trường Cao đẳng Bách Khoa');

  const html =
    `<p>Xin chào <strong>${escapeHtml(name)}</strong>,</p>` +
    `<h3>${escapeHtml(text.headline)}</h3><p>${escapeHtml(text.body)}</p>` +
    (major ? `<p>Ngành: <strong>${escapeHtml(major)}</strong></p>` : '') +
    (round ? `<p>Đợt tuyển sinh: ${escapeHtml(round)}</p>` : '') +
    (note ? `<p>Ghi chú của cán bộ: ${escapeHtml(note)}</p>` : '') +
    `<p><a href="${escapeHtml(link)}">Xem chi tiết tại cổng thí sinh</a></p>` +
    `<p>Trường Cao đẳng Bách Khoa</p>`;
  return { subject: text.subject, text: lines.join('\n'), html };
}

// application cần populate sẵn candidate (fullName, email), major, round.
async function sendApplicationResult(application, status = application.status) {
  try {
    const transporter = getTransporter();
    if (!transporter || !STATUS_TEXT[status]) return 'skipped';
    const to = application.candidate?.email;
    if (!to) return 'skipped';
    const message = buildMessage(application, status);
    await transporter.sendMail({
      from: process.env.MAIL_FROM || process.env.SMTP_USER || 'no-reply@tuyensinh.local',
      to,
      ...message
    });
    return 'sent';
  } catch (error) {
    console.error('Gửi email thất bại:', error.message);
    return 'failed';
  }
}

module.exports = { sendApplicationResult, buildMessage };
