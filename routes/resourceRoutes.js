const express = require('express');
const crud = require('../controllers/crudController');
const { protect, authorize } = require('../middleware/auth');
const Application = require('../models/Application');
const Announcement = require('../models/Announcement');

// Tạo Router riêng cho từng tài nguyên để tránh dùng chung một Router.
module.exports = (Model, searchable = []) => {
  const router = express.Router();
  const fields = Object.keys(Model.schema.paths).filter(
    (key) => !['_id', '__v', 'createdAt', 'updatedAt', 'autoAdmitting'].includes(key)
  );
  router.get('/', crud.list(Model, searchable));
  router.get('/:id', crud.get(Model));
  router.post('/', protect, authorize('admin'), crud.create(Model, fields));
  router.put('/:id', protect, authorize('admin'), crud.update(Model, fields));
  router.delete(
    '/:id',
    protect,
    authorize('admin'),
    crud.remove(Model, async (id) => {
      if (Model.modelName === 'Major') return Application.exists({ major: id });
      if (Model.modelName === 'AdmissionRound')
        return Promise.all([Application.exists({ round: id }), Announcement.exists({ round: id })]).then(
          (results) => results.some(Boolean)
        );
      if (Model.modelName === 'Method') return Application.exists({ method: id });
      return false;
    })
  );
  return router;
};
