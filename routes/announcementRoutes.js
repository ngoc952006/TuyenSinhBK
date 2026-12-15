const router = require('express').Router();
const c = require('../controllers/announcementController');
const { protect, authorize } = require('../middleware/auth');

router.get('/', c.publicList); // công khai: chỉ thông báo đã đăng
router.get('/manage', protect, authorize('admin', 'staff'), c.manageList); // gồm cả bản nháp
router.post('/', protect, authorize('admin', 'staff'), c.create);
router.put('/:id', protect, authorize('admin', 'staff'), c.update);
router.delete('/:id', protect, authorize('admin'), c.remove);

module.exports = router;
