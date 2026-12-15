const mongoose = require('mongoose');
const schema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    year: { type: Number, required: true, min: 2000, max: 2100 },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    status: { type: String, enum: ['draft', 'open', 'closed'], default: 'draft' },
    autoAdmitting: { type: Boolean, default: false, select: false }
  },
  { timestamps: true }
);
schema.pre('validate', function (next) {
  if (this.startDate && this.endDate && this.startDate > this.endDate)
    this.invalidate('endDate', 'Ngày kết thúc phải sau ngày bắt đầu');
  next();
});
module.exports = mongoose.model('AdmissionRound', schema);
