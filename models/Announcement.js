const mongoose = require('mongoose');
module.exports = mongoose.model(
  'Announcement',
  new mongoose.Schema(
    {
      title: { type: String, required: true, trim: true, maxlength: 200 },
      content: { type: String, required: true, trim: true, maxlength: 10000 },
      round: { type: mongoose.Schema.Types.ObjectId, ref: 'AdmissionRound' },
      published: { type: Boolean, default: false },
      createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }
    },
    { timestamps: true }
  )
);
