require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const morgan = require('morgan');
const connectDB = require('./config/db');
const errorHandler = require('./middleware/error');
const resourceRoutes = require('./routes/resourceRoutes');
const Major = require('./models/Major');
const AdmissionRound = require('./models/AdmissionRound');
const Method = require('./models/Method');
const applicationController = require('./controllers/applicationController');
const { protect, authorize } = require('./middleware/auth');
const { describeCombinations } = require('./utils/combinations');

const app = express();

// Sau reverse proxy (Render, Nginx...) đặt TRUST_PROXY=1 để rate limit đọc đúng IP người dùng.
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || 1);

// Helmet: trang HTML có CSP chặt (chỉ cho phép script cùng nguồn và Google Fonts);
// API chỉ nhận các header bảo mật còn lại để không ảnh hưởng việc xem tệp minh chứng.
const pageSecurity = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:'],
      upgradeInsecureRequests: null
    }
  }
});
const apiSecurity = helmet({ contentSecurityPolicy: false });
app.use((req, res, next) => (req.path.startsWith('/api/') ? apiSecurity : pageSecurity)(req, res, next));

// Giới hạn số lần gọi: chặn dò mật khẩu ở đăng nhập/đăng ký và gọi API quá dồn dập.
const limiter = (limit, windowMs) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === 'test',
    handler: (req, res) =>
      res.status(429).json({ success: false, message: 'Quá nhiều yêu cầu, vui lòng thử lại sau ít phút' })
  });
app.use(
  ['/api/v1/auth/login', '/api/v1/auth/register'],
  limiter(Number(process.env.AUTH_RATE_LIMIT) || 30, 15 * 60 * 1000)
);
app.use('/api/', limiter(Number(process.env.API_RATE_LIMIT) || 300, 60 * 1000));

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use((req, res, next) => {
  if (req.is('application/json') && req.body !== undefined && (typeof req.body !== 'object' || req.body === null || Array.isArray(req.body))) {
    return res.status(400).json({ success: false, message: 'Dữ liệu JSON không hợp lệ' });
  }
  next();
});
const corsOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
app.use(
  cors({
    origin: corsOrigins.length
      ? (origin, callback) => (!origin || corsOrigins.includes(origin) ? callback(null, true) : callback(null, false))
      : undefined
  })
);
app.use(morgan('dev'));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/health', (req, res) => res.json({ success: true, message: 'Tuyen Sinh API' }));

app.use('/api/v1/auth', require('./routes/authRoutes'));
app.get('/api/v1/combinations', (req, res) => res.json({ success: true, data: describeCombinations() }));
app.get(
  '/api/v1/majors/:id/applications',
  protect,
  authorize('staff', 'admin'),
  applicationController.listByMajor
);
app.use('/api/v1/majors', resourceRoutes(Major, ['name', 'code']));
app.use('/api/v1/admission-rounds', resourceRoutes(AdmissionRound, ['name']));
app.use('/api/v1/methods', resourceRoutes(Method, ['name', 'code']));
app.use('/api/v1/applications', require('./routes/applicationRoutes'));
app.use('/api/v1/announcements', require('./routes/announcementRoutes'));

app.use((req, res) => res.status(404).json({ success: false, message: 'Endpoint không tồn tại' }));
app.use(errorHandler);

const port = process.env.PORT || 5000;

if (require.main === module) {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    console.error('JWT_SECRET cần có ít nhất 32 ký tự. Hãy cấu hình tệp .env.');
    process.exit(1);
  }
  connectDB()
    .then(() => app.listen(port, () => console.log(`API running on port ${port}`)))
    .catch((err) => {
      console.error('Không thể khởi động ứng dụng:', err.message);
      process.exit(1);
    });
}

module.exports = app;
