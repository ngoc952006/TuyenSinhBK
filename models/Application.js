const mongoose = require('mongoose');
const schema = new mongoose.Schema(
  {
    candidate: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    major: { type: mongoose.Schema.Types.ObjectId, ref: 'Major', required: true },
    round: { type: mongoose.Schema.Types.ObjectId, ref: 'AdmissionRound', required: true },
    method: { type: mongoose.Schema.Types.ObjectId, ref: 'Method', required: true },
    personalInfo: {
      fullName: { type: String, required: true, trim: true, maxlength: 100 },
      dob: Date,
      identityNumber: { type: String, trim: true, maxlength: 30 },
      province: { type: String, trim: true, maxlength: 100 },
      phone: { type: String, trim: true, maxlength: 30 },
      address: { type: String, trim: true, maxlength: 250 }
    },
    combination: { type: String, trim: true, uppercase: true },
    scores: {
      math: { type: Number, min: 0, max: 10 },
      literature: { type: Number, min: 0, max: 10 },
      english: { type: Number, min: 0, max: 10 },
      physics: { type: Number, min: 0, max: 10 },
      chemistry: { type: Number, min: 0, max: 10 }
    },
    score: { type: Number, default: 0 },
    evidence: [String],
    status: {
      type: String,
      enum: ['draft', 'submitted', 'supplement', 'approved', 'rejected', 'admitted'],
      default: 'draft'
    },
    reviewNote: String,
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    submittedAt: Date
  },
  { timestamps: true }
);
schema.index({ candidate: 1, round: 1, major: 1 }, { unique: true });
module.exports = mongoose.model('Application', schema);
