const Announcement = require('../models/Announcement');
const AdmissionRound = require('../models/AdmissionRound');
const asyncHandler = require('../utils/asyncHandler');

const notFound = (res) => res.status(404).json({ success: false, message: 'Không tìm thấy thông báo' });

// Công khai: chỉ các thông báo đã đăng.
exports.publicList = asyncHandler(async (req, res) => {
  const data = await Announcement.find({ published: true }).sort('-createdAt').populate('round');
  res.json({ success: true, data });
});

// Dành cho cán bộ/quản trị: gồm cả bản nháp.
exports.manageList = asyncHandler(async (req, res) => {
  const data = await Announcement.find().sort('-createdAt').populate('round');
  res.json({ success: true, data });
});

exports.create = asyncHandler(async (req, res) => {
  const { title, content, round, published } = req.body;
  if (round) {
    if (typeof round !== 'string' || !(await AdmissionRound.exists({ _id: round })))
      return res.status(400).json({ success: false, message: 'Đợt tuyển sinh không hợp lệ' });
  }
  const data = await Announcement.create({
    title,
    content,
    round: round || undefined,
    published,
    createdBy: req.user._id
  });
  res.status(201).json({ success: true, data });
});

exports.update = asyncHandler(async (req, res) => {
  const doc = await Announcement.findById(req.params.id);
  if (!doc) return notFound(res);
  if (req.body.round !== undefined && req.body.round) {
    if (
      typeof req.body.round !== 'string' ||
      !(await AdmissionRound.exists({ _id: req.body.round }))
    )
      return res.status(400).json({ success: false, message: 'Đợt tuyển sinh không hợp lệ' });
  }
  for (const field of ['title', 'content', 'published']) {
    if (req.body[field] !== undefined) doc[field] = req.body[field];
  }
  if (req.body.round !== undefined) doc.round = req.body.round || undefined; // chuỗi rỗng = bỏ gắn đợt
  await doc.save();
  res.json({ success: true, data: doc });
});

exports.remove = asyncHandler(async (req, res) => {
  const doc = await Announcement.findByIdAndDelete(req.params.id);
  if (!doc) return notFound(res);
  res.json({ success: true, message: 'Đã xóa' });
});
