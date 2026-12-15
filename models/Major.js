const mongoose = require('mongoose');
module.exports = mongoose.model(
  'Major',
  new mongoose.Schema(
    {
      code: { type: String, required: true, unique: true, trim: true, uppercase: true },
      name: { type: String, required: true, trim: true },
      description: String,
      quota: {
        type: Number,
        required: true,
        min: 0,
        validate: { validator: Number.isInteger, message: 'Chỉ tiêu phải là số nguyên không âm' }
      },
      active: { type: Boolean, default: true }
    },
    { timestamps: true }
  )
);
