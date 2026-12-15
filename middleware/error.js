module.exports = (err, req, res, next) => {
  let status = err.statusCode || 500;
  let message = status >= 500 ? 'Lỗi máy chủ' : err.message || 'Yêu cầu không hợp lệ';
  if (err.name === 'ValidationError') {
    status = 400;
    message = Object.values(err.errors)
      .map((e) => e.message)
      .join(', ');
  }
  if (err.code === 11000) {
    status = 409;
    message = 'Dữ liệu đã tồn tại';
  }
  if (err.name === 'CastError') {
    status = 400;
    message = 'ID không hợp lệ';
  }
  if (err.name === 'MulterError') {
    status = 400;
    message = err.code === 'LIMIT_FILE_SIZE' ? 'Tệp vượt quá giới hạn 5 MB' : 'Tệp tải lên không hợp lệ';
  }
  if (status >= 500) console.error(err);
  res.status(status).json({ success: false, message });
};
