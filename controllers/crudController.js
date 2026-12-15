const asyncHandler = require('../utils/asyncHandler');
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
exports.list = (Model, searchable = []) =>
  asyncHandler(async (req, res) => {
    const pageValue = Number(req.query.page),
      limitValue = Number(req.query.limit);
    const page = Number.isSafeInteger(pageValue) && pageValue > 0 ? pageValue : 1;
    const limit = Number.isSafeInteger(limitValue) && limitValue > 0 ? Math.min(100, limitValue) : 10;
    const filter = {};
    if (req.query.active !== undefined && Model.schema.path('active'))
      filter.active = req.query.active === 'true';
    if (req.query.q && searchable.length)
      filter.$or = searchable.map((field) => ({
        [field]: { $regex: escapeRegex(String(req.query.q).slice(0, 100)), $options: 'i' }
      }));
    const sort = ['createdAt', '-createdAt', 'name', '-name', 'code', '-code'].includes(req.query.sort)
      ? req.query.sort
      : '-createdAt';
    const [data, total] = await Promise.all([
      Model.find(filter)
        .sort(sort)
        .skip((page - 1) * limit)
        .limit(limit),
      Model.countDocuments(filter)
    ]);
    res.json({ success: true, data, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  });
exports.get = (Model) =>
  asyncHandler(async (req, res) => {
    const doc = await Model.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false, message: 'Không tìm thấy dữ liệu' });
    res.json({ success: true, data: doc });
  });
exports.create = (Model, fields = []) =>
  asyncHandler(async (req, res) => {
    const values = Object.fromEntries(Object.entries(req.body).filter(([key]) => fields.includes(key)));
    res.status(201).json({ success: true, data: await Model.create(values) });
  });
exports.update = (Model, fields = []) =>
  asyncHandler(async (req, res) => {
    const changes = Object.fromEntries(Object.entries(req.body).filter(([key]) => fields.includes(key)));
    if (!Object.keys(changes).length)
      return res.status(400).json({ success: false, message: 'Không có trường dữ liệu hợp lệ để cập nhật' });
    const doc = await Model.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false, message: 'Không tìm thấy dữ liệu' });
    doc.set(changes);
    await doc.save();
    res.json({ success: true, data: doc });
  });
exports.remove = (Model, inUse) =>
  asyncHandler(async (req, res) => {
    const doc = await Model.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false, message: 'Không tìm thấy dữ liệu' });
    if (inUse && (await inUse(doc._id)))
      return res
        .status(409)
        .json({ success: false, message: 'Không thể xóa dữ liệu đang được hồ sơ hoặc thông báo sử dụng' });
    await doc.deleteOne();
    res.json({ success: true, message: 'Đã xóa' });
  });
