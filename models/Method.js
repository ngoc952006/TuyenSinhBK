const mongoose = require('mongoose');
const { COMBINATIONS } = require('../utils/combinations');
module.exports = mongoose.model(
  'Method',
  new mongoose.Schema(
    {
      name: { type: String, required: true },
      code: { type: String, required: true, unique: true, uppercase: true },
      description: String,
      subjectCombinations: [
        {
          type: String,
          trim: true,
          uppercase: true,
          enum: {
            values: Object.keys(COMBINATIONS),
            message: 'Tổ hợp {VALUE} không hợp lệ (chỉ nhận: ' + Object.keys(COMBINATIONS).join(', ') + ')'
          }
        }
      ],
      active: { type: Boolean, default: true }
    },
    { timestamps: true }
  )
);
