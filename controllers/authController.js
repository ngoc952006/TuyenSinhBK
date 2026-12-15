const User = require('../models/User');
const asyncHandler = require('../utils/asyncHandler');
const signToken = require('../utils/token');
exports.register = asyncHandler(async (req, res) => {
  const { fullName, email, password, phone } = req.body;
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (
    typeof fullName !== 'string' ||
    !fullName.trim() ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) ||
    typeof password !== 'string' ||
    password.length < 6
  ) {
    return res
      .status(400)
      .json({ success: false, message: 'Vui lòng nhập họ tên, email hợp lệ và mật khẩu từ 6 ký tự' });
  }
  if (await User.findOne({ email: normalizedEmail }))
    return res.status(409).json({ success: false, message: 'Email đã được sử dụng' });
  const user = await User.create({
    fullName: fullName.trim(),
    email: normalizedEmail,
    password,
    phone,
    role: 'candidate'
  });
  res.status(201).json({
    success: true,
    token: signToken(user),
    data: { id: user._id, fullName: user.fullName, email: user.email, role: user.role }
  });
});
exports.login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const user = await User.findOne({ email: normalizedEmail }).select('+password');
  if (!user || typeof password !== 'string' || !(await user.comparePassword(password)))
    return res.status(401).json({ success: false, message: 'Email hoặc mật khẩu không đúng' });
  res.json({
    success: true,
    token: signToken(user),
    data: { id: user._id, fullName: user.fullName, email: user.email, role: user.role }
  });
});
exports.me = asyncHandler(async (req, res) => res.json({ success: true, data: req.user }));
exports.updateMe = asyncHandler(async (req, res) => {
  const { fullName, phone } = req.body;
  if (fullName !== undefined && (typeof fullName !== 'string' || !fullName.trim())) {
    return res.status(400).json({ success: false, message: 'Họ tên không hợp lệ' });
  }
  if (phone !== undefined && typeof phone !== 'string') {
    return res.status(400).json({ success: false, message: 'Số điện thoại không hợp lệ' });
  }
  if (fullName !== undefined) req.user.fullName = fullName.trim();
  if (phone !== undefined) req.user.phone = phone.trim();
  await req.user.save();
  res.json({ success: true, data: req.user });
});

exports.changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (typeof currentPassword !== 'string' || typeof newPassword !== 'string' || newPassword.length < 6) {
    return res
      .status(400)
      .json({ success: false, message: 'Vui lòng nhập mật khẩu hiện tại và mật khẩu mới từ 6 ký tự' });
  }
  if (newPassword === currentPassword) {
    return res.status(400).json({ success: false, message: 'Mật khẩu mới phải khác mật khẩu hiện tại' });
  }
  const user = await User.findById(req.user._id).select('+password');
  if (!(await user.comparePassword(currentPassword))) {
    return res.status(400).json({ success: false, message: 'Mật khẩu hiện tại không đúng' });
  }
  user.password = newPassword;
  await user.save();
  res.json({ success: true, message: 'Đã đổi mật khẩu' });
});
