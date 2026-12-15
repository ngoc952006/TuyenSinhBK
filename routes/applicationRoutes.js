const router = require('express').Router();
const fs = require('fs/promises');
const c = require('../controllers/applicationController');
const { protect, authorize } = require('../middleware/auth');
const upload = require('../middleware/upload');

const candidate = authorize('candidate');
const staff = authorize('staff', 'admin');
const admin = authorize('admin');

// Nhận tối đa 5 tệp minh chứng. Nếu multer báo lỗi thì xóa các tệp đã lưu rồi chuyển lỗi đi.
const receiveEvidence = (req, res, next) => {
  upload.array('files', 5)(req, res, async (error) => {
    if (!error) return next();
    await Promise.all((req.files || []).map((file) => fs.unlink(file.path).catch(() => {})));
    next(error);
  });
};

router.use(protect);

// Thí sinh
router.post('/', candidate, c.create);
router.get('/mine', candidate, c.mine);

// Cán bộ / quản trị. Các đường dẫn cố định phải đặt trước '/:id'.
router.get('/stats', staff, c.stats);
router.get('/export/csv', staff, c.exportCsv);
router.get('/', staff, c.list);
router.post('/auto-admit/:roundId', admin, c.autoAdmit);

// Thao tác theo id hồ sơ
router.get('/:id', c.getOne);
router.put('/:id', candidate, c.updateMine);
router.delete('/:id', candidate, c.removeDraft);
router.post('/:id/submit', candidate, c.submit);
router.post('/:id/evidence', candidate, receiveEvidence, c.uploadEvidence);
router.get('/:id/evidence/:filename', c.downloadEvidence);
router.patch('/:id/review', staff, c.review);

module.exports = router;
