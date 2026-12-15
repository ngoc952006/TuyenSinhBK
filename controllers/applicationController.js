const Application = require('../models/Application');
const AdmissionRound = require('../models/AdmissionRound');
const Major = require('../models/Major');
const Method = require('../models/Method');
const User = require('../models/User');
const mongoose = require('mongoose');
const asyncHandler = require('../utils/asyncHandler');
const { sendApplicationResult } = require('../utils/mailer');
const { COMBINATIONS, SUBJECT_NAMES } = require('../utils/combinations');
const path = require('path');
const fs = require('fs/promises');
const allowedStatuses = ['draft', 'submitted', 'supplement', 'approved', 'rejected', 'admitted'];
// Tính điểm xét tuyển theo tổ hợp đã chọn: bắt buộc đủ các môn của tổ hợp, mỗi môn 0-10.
// Chỉ giữ lại điểm các môn thuộc tổ hợp; điểm xét tuyển là tổng các môn đó.
function scoreByCombination(method, combination, scores) {
  if (
    typeof combination !== 'string' ||
    !Object.hasOwn(COMBINATIONS, combination) ||
    !method.subjectCombinations.includes(combination)
  ) {
    return { error: 'Tổ hợp xét tuyển không hợp lệ hoặc không thuộc phương thức đã chọn' };
  }
  const kept = {};
  let total = 0;
  for (const subject of COMBINATIONS[combination]) {
    const raw = scores?.[subject];
    const value = typeof raw === 'string' && raw.trim() === '' ? NaN : Number(raw);
    if (raw === null || raw === undefined || !Number.isFinite(value) || value < 0 || value > 10) {
      return { error: `Điểm môn ${SUBJECT_NAMES[subject]} phải là số từ 0 đến 10` };
    }
    kept[subject] = value;
    total += value;
  }
  return { scores: kept, score: Math.round(total * 100) / 100 };
}

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Đọc page/limit từ query string (mặc định trang 1, 10 dòng, tối đa 100).
function readPaging(query) {
  const pageValue = Number(query.page);
  const limitValue = Number(query.limit);
  const page = Number.isSafeInteger(pageValue) && pageValue > 0 ? pageValue : 1;
  const limit = Number.isSafeInteger(limitValue) && limitValue > 0 ? Math.min(100, limitValue) : 10;
  return { page, limit };
}

// Tạo bộ lọc hồ sơ từ query string; dùng chung cho danh sách và xuất CSV.
// Trả về { filter } hoặc { error } nếu tham số không hợp lệ.
async function buildFilter(query) {
  const filter = {};
  for (const key of ['major', 'round']) {
    if (!query[key]) continue;
    // Chỉ nhận chuỗi ObjectId, tránh bị chèn toán tử Mongo như ?major[$ne]=x
    if (typeof query[key] !== 'string' || !mongoose.isValidObjectId(query[key])) {
      return { error: 'Bộ lọc ngành hoặc đợt không hợp lệ' };
    }
    filter[key] = query[key];
  }
  if (query.status) {
    if (!allowedStatuses.includes(query.status)) return { error: 'Trạng thái lọc không hợp lệ' };
    filter.status = query.status;
  }
  if (query.minScore !== undefined || query.maxScore !== undefined) {
    const min = query.minScore === undefined ? undefined : Number(query.minScore);
    const max = query.maxScore === undefined ? undefined : Number(query.maxScore);
    const invalid =
      [min, max].some((value) => value !== undefined && (!Number.isFinite(value) || value < 0)) ||
      (min !== undefined && max !== undefined && min > max);
    if (invalid) return { error: 'Khoảng điểm lọc không hợp lệ' };
    filter.score = {};
    if (min !== undefined) filter.score.$gte = min;
    if (max !== undefined) filter.score.$lte = max;
  }
  const keyword = String(query.search || '')
    .trim()
    .slice(0, 100);
  if (keyword) {
    const pattern = new RegExp(escapeRegex(keyword), 'i');
    const users = await User.find({ $or: [{ fullName: pattern }, { email: pattern }] }).select('_id');
    filter.$or = [
      { 'personalInfo.fullName': pattern },
      { candidate: { $in: users.map((user) => user._id) } }
    ];
  }
  return { filter };
}

async function validateSelection({ major, round, method }) {
  const [selectedMajor, selectedRound, selectedMethod] = await Promise.all([
    Major.findOne({ _id: major, active: true }),
    AdmissionRound.findById(round),
    Method.findOne({ _id: method, active: true })
  ]);
  if (!selectedMajor || !selectedMethod)
    return { error: 'Ngành hoặc phương thức không tồn tại hay đã ngừng tuyển' };
  const endOfClosingDate = selectedRound ? new Date(selectedRound.endDate) : null;
  if (endOfClosingDate) endOfClosingDate.setUTCHours(23, 59, 59, 999);
  if (
    !selectedRound ||
    selectedRound.status !== 'open' ||
    new Date() < selectedRound.startDate ||
    new Date() > endOfClosingDate
  ) {
    return { error: 'Đợt tuyển sinh chưa mở hoặc đã đóng' };
  }
  return { method: selectedMethod };
}
exports.create = asyncHandler(async (req, res) => {
  const { major, round, method, personalInfo, scores } = req.body;
  const selection = await validateSelection({ major, round, method });
  if (selection.error) return res.status(400).json({ success: false, message: selection.error });
  const result = scoreByCombination(selection.method, req.body.combination, scores);
  if (result.error) return res.status(400).json({ success: false, message: result.error });
  const doc = await Application.create({
    candidate: req.user._id,
    major,
    round,
    method,
    combination: req.body.combination,
    personalInfo,
    scores: result.scores,
    score: result.score
  });
  res.status(201).json({ success: true, data: doc });
});
exports.updateMine = asyncHandler(async (req, res) => {
  const doc = await Application.findOne({ _id: req.params.id, candidate: req.user._id });
  if (!doc) return res.status(404).json({ success: false, message: 'Không tìm thấy hồ sơ' });
  if (!['draft', 'supplement'].includes(doc.status))
    return res
      .status(400)
      .json({ success: false, message: 'Chỉ hồ sơ nháp hoặc được yêu cầu bổ sung mới có thể chỉnh sửa' });
  const selection = await validateSelection({
    major: req.body.major ?? doc.major,
    round: req.body.round ?? doc.round,
    method: req.body.method ?? doc.method
  });
  if (selection.error) return res.status(400).json({ success: false, message: selection.error });
  if (req.body.personalInfo !== undefined) doc.personalInfo = req.body.personalInfo;
  // Đổi phương thức, tổ hợp hoặc điểm thì tính lại điểm xét tuyển ở server.
  if (['method', 'combination', 'scores'].some((field) => req.body[field] !== undefined)) {
    const combination = req.body.combination ?? doc.combination;
    const result = scoreByCombination(selection.method, combination, req.body.scores ?? doc.scores);
    if (result.error) return res.status(400).json({ success: false, message: result.error });
    doc.combination = combination;
    doc.scores = result.scores;
    doc.score = result.score;
  }
  for (const field of ['major', 'round', 'method'])
    if (req.body[field] !== undefined) doc[field] = req.body[field];
  await doc.save();
  res.json({ success: true, data: doc });
});
exports.mine = asyncHandler(async (req, res) => {
  const data = await Application.find({ candidate: req.user._id })
    .sort('-createdAt')
    .populate('major round method');
  res.json({ success: true, data });
});
async function listApplications(req, res, query) {
  const { page, limit } = readPaging(query);
  const { filter, error } = await buildFilter(query);
  if (error) return res.status(400).json({ success: false, message: error });
  const sort = ['score', '-score', 'createdAt', '-createdAt', 'submittedAt', '-submittedAt'].includes(
    query.sort
  )
    ? query.sort
    : '-score';
  const [data, total] = await Promise.all([
    Application.find(filter)
      .populate('candidate', 'fullName email phone')
      .populate('major round method')
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit),
    Application.countDocuments(filter)
  ]);
  res.json({ success: true, data, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
}

exports.list = asyncHandler((req, res) => listApplications(req, res, req.query));

// Danh sách hồ sơ của một ngành: GET /majors/:id/applications?sort=-score
exports.listByMajor = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id) || !(await Major.exists({ _id: req.params.id }))) {
    return res.status(404).json({ success: false, message: 'Không tìm thấy ngành' });
  }
  return listApplications(req, res, { ...req.query, major: req.params.id });
});
exports.stats = asyncHandler(async (req, res) => {
  const filter = {};
  for (const key of ['round', 'major']) {
    if (req.query[key]) {
      if (!mongoose.isValidObjectId(req.query[key]))
        return res.status(400).json({ success: false, message: 'Bộ lọc ngành hoặc đợt không hợp lệ' });
      filter[key] = new mongoose.Types.ObjectId(req.query[key]);
    }
  }
  const [statuses, majors, rounds, admittedMajors, provinces] = await Promise.all([
    Application.aggregate([{ $match: filter }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    Application.aggregate([{ $match: filter }, { $group: { _id: '$major', count: { $sum: 1 } } }]),
    Application.aggregate([{ $match: filter }, { $group: { _id: '$round', count: { $sum: 1 } } }]),
    Application.aggregate([
      { $match: { ...filter, status: 'admitted' } },
      { $group: { _id: '$major', count: { $sum: 1 } } }
    ]),
    Application.aggregate([
      { $match: filter },
      { $group: { _id: '$personalInfo.province', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 10 }
    ])
  ]);
  const [majorDocs, roundDocs] = await Promise.all([
    Major.find(filter.major ? { _id: filter.major } : {}).select('name code quota active'),
    AdmissionRound.find(filter.round ? { _id: filter.round } : {}).select('name year status')
  ]);
  const countFor = (items, id) => items.find((item) => String(item._id) === String(id))?.count || 0;
  const statusCounts = Object.fromEntries(allowedStatuses.map((status) => [status, 0]));
  for (const item of statuses) statusCounts[item._id] = item.count;
  res.json({
    success: true,
    data: {
      total: Object.values(statusCounts).reduce((sum, count) => sum + count, 0),
      statuses: statusCounts,
      majors: majorDocs.map((doc) => ({
        ...doc.toObject(),
        count: countFor(majors, doc._id),
        admitted: countFor(admittedMajors, doc._id)
      })),
      provinces: provinces.map((item) => ({ name: item._id || 'Chưa khai báo', count: item.count })),
      rounds: roundDocs.map((doc) => ({ ...doc.toObject(), count: countFor(rounds, doc._id) }))
    }
  });
});
exports.review = asyncHandler(async (req, res) => {
  const allowed = ['supplement', 'approved', 'rejected'];
  if (!allowed.includes(req.body.status))
    return res.status(400).json({ success: false, message: 'Trạng thái duyệt không hợp lệ' });
  if (
    req.body.reviewNote !== undefined &&
    (typeof req.body.reviewNote !== 'string' || req.body.reviewNote.length > 2000)
  )
    return res.status(400).json({ success: false, message: 'Ghi chú không hợp lệ hoặc quá dài' });
  const doc = await Application.findById(req.params.id);
  if (!doc) return res.status(404).json({ success: false, message: 'Không tìm thấy hồ sơ' });
  if (!['submitted', 'supplement'].includes(doc.status))
    return res
      .status(400)
      .json({ success: false, message: 'Chỉ hồ sơ đã nộp hoặc đang bổ sung mới được xử lý' });
  doc.status = req.body.status;
  doc.reviewNote = req.body.reviewNote ?? '';
  doc.reviewedBy = req.user._id;
  await doc.save();
  // Gửi email báo kết quả cho thí sinh; lỗi hoặc chưa cấu hình SMTP không ảnh hưởng việc duyệt.
  await doc.populate([{ path: 'candidate', select: 'fullName email' }, { path: 'major', select: 'code name' }, { path: 'round', select: 'name' }]);
  const email = await sendApplicationResult(doc, doc.status);
  doc.depopulate('candidate');
  doc.depopulate('major');
  doc.depopulate('round');
  res.json({ success: true, data: doc, email });
});
exports.uploadEvidence = asyncHandler(async (req, res) => {
  const doc = await Application.findOne({ _id: req.params.id, candidate: req.user._id });
  const removeUploadedFiles = async () =>
    Promise.all(
      (req.files || []).map((file) =>
        fs.unlink(file.path).catch((error) => {
          if (error.code !== 'ENOENT') throw error;
        })
      )
    );
  if (!doc) {
    await removeUploadedFiles();
    return res.status(404).json({ success: false, message: 'Không tìm thấy hồ sơ' });
  }
  if (!['draft', 'supplement'].includes(doc.status)) {
    await removeUploadedFiles();
    return res
      .status(400)
      .json({ success: false, message: 'Chỉ hồ sơ nháp hoặc được yêu cầu bổ sung mới nhận minh chứng' });
  }
  if (!req.files?.length) return res.status(400).json({ success: false, message: 'Chưa chọn tệp' });
  if (doc.evidence.length + req.files.length > 5) {
    await removeUploadedFiles();
    return res.status(400).json({ success: false, message: 'Mỗi hồ sơ được tải tối đa 5 tệp minh chứng' });
  }
  const filenames = req.files.map((file) => file.filename);
  try {
    const updated = await Application.findOneAndUpdate(
      {
        _id: doc._id,
        candidate: req.user._id,
        status: { $in: ['draft', 'supplement'] },
        $expr: { $lte: [{ $size: { $ifNull: ['$evidence', []] } }, 5 - filenames.length] }
      },
      { $push: { evidence: { $each: filenames } } },
      { new: true }
    );
    if (!updated) {
      await removeUploadedFiles();
      return res.status(400).json({ success: false, message: 'Mỗi hồ sơ được tải tối đa 5 tệp minh chứng' });
    }
    return res.json({ success: true, data: updated.evidence });
  } catch (error) {
    await removeUploadedFiles();
    throw error;
  }
});
exports.downloadEvidence = asyncHandler(async (req, res) => {
  const filename = path.basename(req.params.filename);
  const doc = await Application.findOne({ _id: req.params.id, evidence: filename });
  if (!doc) return res.status(404).json({ success: false, message: 'Không tìm thấy tệp minh chứng' });
  if (req.user.role === 'candidate' && String(doc.candidate) !== String(req.user._id)) {
    return res.status(403).json({ success: false, message: 'Bạn không có quyền xem tệp này' });
  }
  res.sendFile(path.join(__dirname, '..', 'uploads', filename), (error) => {
    if (error && !res.headersSent)
      res.status(error.statusCode || 404).json({ success: false, message: 'Không thể tải tệp minh chứng' });
  });
});
exports.submit = asyncHandler(async (req, res) => {
  const doc = await Application.findOne({ _id: req.params.id, candidate: req.user._id });
  if (!doc) return res.status(404).json({ success: false, message: 'Không tìm thấy hồ sơ' });
  if (!['draft', 'supplement'].includes(doc.status))
    return res.status(400).json({ success: false, message: 'Hồ sơ không ở trạng thái có thể nộp' });
  const selection = await validateSelection({ major: doc.major, round: doc.round, method: doc.method });
  if (selection.error) return res.status(400).json({ success: false, message: selection.error });
  const result = scoreByCombination(selection.method, doc.combination, doc.scores);
  if (result.error) {
    return res.status(400).json({ success: false, message: `Hồ sơ chưa hợp lệ để nộp: ${result.error}` });
  }
  doc.score = result.score;
  doc.status = 'submitted';
  doc.submittedAt = new Date();
  await doc.save();
  res.json({ success: true, data: doc });
});

// Xét tuyển tự động theo chỉ tiêu của từng ngành trong một đợt.
exports.autoAdmit = asyncHandler(async (req, res) => {
  const roundId = req.params.roundId;
  const round = await AdmissionRound.findOneAndUpdate(
    { _id: roundId, status: 'closed', autoAdmitting: { $ne: true } },
    { $set: { autoAdmitting: true } },
    { new: true }
  );
  if (!round) {
    const existing = await AdmissionRound.findById(roundId);
    if (!existing) return res.status(404).json({ success: false, message: 'Không tìm thấy đợt tuyển sinh' });
    if (existing.status !== 'closed')
      return res.status(400).json({ success: false, message: 'Cần đóng đợt tuyển sinh trước khi xét tuyển tự động' });
    return res.status(409).json({ success: false, message: 'Đợt tuyển sinh đang được xét tuyển tự động' });
  }

  try {
    const majors = await Major.find({ active: true });
    const summary = [];
    const admittedIds = [];
    let totalAdmitted = 0;

    for (const major of majors) {
      const alreadyAdmitted = await Application.countDocuments({
        round: roundId,
        major: major._id,
        status: 'admitted'
      });
      const candidates = await Application.find({
        round: roundId,
        major: major._id,
        status: { $in: ['submitted', 'approved'] }
      }).sort({ score: -1, submittedAt: 1, createdAt: 1 });

      const remainingSeats = Math.max(0, major.quota - alreadyAdmitted);
      const winners = candidates.slice(0, remainingSeats);
      const winnerIds = winners.map((item) => item._id);
      if (winnerIds.length) {
        await Application.updateMany(
          { _id: { $in: winnerIds }, status: { $in: ['submitted', 'approved'] } },
          { $set: { status: 'admitted', reviewNote: 'Trúng tuyển theo kết quả xét tuyển tự động.' } }
        );
      }
      admittedIds.push(...winnerIds);
      totalAdmitted += winners.length;
      summary.push({
        major: { id: major._id, code: major.code, name: major.name },
        quota: major.quota,
        eligible: candidates.length,
        admitted: winners.length,
        cutoffScore: winners.length ? winners[winners.length - 1].score : null,
        previouslyAdmitted: alreadyAdmitted
      });
    }

    const emails = { sent: 0, skipped: 0, failed: 0 };
    const admitted = await Application.find({ _id: { $in: admittedIds } })
      .populate('candidate', 'fullName email')
      .populate('major', 'code name')
      .populate('round', 'name');
    for (let i = 0; i < admitted.length; i += 5) {
      const results = await Promise.all(
        admitted.slice(i, i + 5).map((item) => sendApplicationResult(item, 'admitted'))
      );
      results.forEach((result) => (emails[result] += 1));
    }

    res.json({
      success: true,
      message: `Đã xét tuyển tự động ${totalAdmitted} hồ sơ`,
      data: { round: { id: round._id, name: round.name }, totalAdmitted, summary, emails }
    });
  } finally {
    await AdmissionRound.updateOne({ _id: round._id }, { $set: { autoAdmitting: false } });
  }
});

// Xuất toàn bộ hồ sơ theo bộ lọc hiện tại ra CSV (mở được bằng Excel).
exports.exportCsv = asyncHandler(async (req, res) => {
  const { filter, error } = await buildFilter(req.query);
  if (error) return res.status(400).json({ success: false, message: error });

  const rows = await Application.find(filter)
    .populate('candidate', 'fullName email')
    .populate('major', 'code name')
    .populate('round', 'name year')
    .populate('method', 'code name')
    .sort('-createdAt');

  const cell = (value) => {
    let text = String(value ?? '')
      .replace(/[\r\n]+/g, ' ')
      .replace(/"/g, '""');
    if (/^\s*[=+\-@]|^\t/.test(text)) text = `'${text}`;
    return `"${text}"`;
  };
  const headers = [
    'Ma ho so',
    'Ho ten',
    'Email',
    'So dien thoai',
    'Ngay sinh',
    'Ma nganh',
    'Nganh',
    'Dot tuyen sinh',
    'Phuong thuc',
    'Diem xet tuyen',
    'Trang thai',
    'Ngay nop',
    'Ghi chu'
  ];
  const lines = [
    headers,
    ...rows.map((item) => [
      item._id,
      item.personalInfo?.fullName || item.candidate?.fullName,
      item.candidate?.email,
      item.personalInfo?.phone,
      item.personalInfo?.dob ? new Date(item.personalInfo.dob).toLocaleDateString('vi-VN') : '',
      item.major?.code,
      item.major?.name,
      item.round?.name,
      item.method?.name,
      item.score,
      item.status,
      item.submittedAt ? new Date(item.submittedAt).toLocaleString('vi-VN') : '',
      item.reviewNote
    ])
  ]
    .map((row) => row.map(cell).join(','))
    .join('\r\n');

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="danh-sach-ho-so-tuyen-sinh.csv"');
  res.send('\uFEFF' + lines);
});

// Xem chi tiết một hồ sơ: cán bộ/quản trị xem được tất cả, thí sinh chỉ xem hồ sơ của mình.
exports.getOne = asyncHandler(async (req, res) => {
  const doc = await Application.findById(req.params.id)
    .populate('candidate', 'fullName email phone')
    .populate('major round method');
  const isOwner = String(doc?.candidate?._id) === String(req.user._id);
  if (!doc || (req.user.role === 'candidate' && !isOwner)) {
    return res.status(404).json({ success: false, message: 'Không tìm thấy hồ sơ' });
  }
  res.json({ success: true, data: doc });
});

// Thí sinh xóa hồ sơ nháp của mình (kèm các tệp minh chứng đã tải lên).
exports.removeDraft = asyncHandler(async (req, res) => {
  const doc = await Application.findOne({ _id: req.params.id, candidate: req.user._id });
  if (!doc) return res.status(404).json({ success: false, message: 'Không tìm thấy hồ sơ' });
  if (doc.status !== 'draft') {
    return res.status(400).json({ success: false, message: 'Chỉ xóa được hồ sơ ở trạng thái nháp' });
  }
  const uploadDir = path.join(__dirname, '..', 'uploads');
  await Promise.all(
    doc.evidence.map((name) =>
      fs.unlink(path.join(uploadDir, path.basename(name))).catch((error) => {
        if (error.code !== 'ENOENT') throw error;
      })
    )
  );
  await doc.deleteOne();
  res.json({ success: true, message: 'Đã xóa hồ sơ nháp' });
});
