require('dotenv').config();
const connectDB = require('../config/db');
const User = require('../models/User');
const Major = require('../models/Major');
const AdmissionRound = require('../models/AdmissionRound');
const Method = require('../models/Method');

(async () => {
  try {
    await connectDB();
    const accounts = [
      { fullName: 'Admin Demo', email: 'admin@example.com', password: '123456', role: 'admin' },
      { fullName: 'Can bo Demo', email: 'staff@example.com', password: '123456', role: 'staff' },
      { fullName: 'Thi sinh Demo', email: 'candidate@example.com', password: '123456', role: 'candidate' }
    ];
    for (const account of accounts) {
      const existing = await User.findOne({ email: account.email });
      if (!existing) await User.create(account);
    }
    await Major.updateOne(
      { code: 'CNTT' },
      { $setOnInsert: { name: 'Công nghệ thông tin', quota: 120 } },
      { upsert: true }
    );
    await Major.updateOne(
      { code: 'QTKD' },
      { $setOnInsert: { name: 'Quản trị kinh doanh', quota: 80 } },
      { upsert: true }
    );
    await AdmissionRound.updateOne(
      { name: 'Đợt tuyển sinh 2026' },
      {
        $setOnInsert: {
          year: 2026,
          startDate: new Date('2026-01-01'),
          endDate: new Date('2026-12-31'),
          status: 'open'
        }
      },
      { upsert: true }
    );
    await Method.updateOne(
      { code: 'HOCBA' },
      { $setOnInsert: { name: 'Xét tuyển học bạ', subjectCombinations: ['A00', 'A01', 'D01'] } },
      { upsert: true }
    );
    await Method.updateOne(
      { code: 'THPT' },
      { $setOnInsert: { name: 'Xét điểm thi tốt nghiệp THPT', subjectCombinations: ['A00', 'A01', 'D01'] } },
      { upsert: true }
    );
    console.log('Seed complete (existing users, applications and resources were preserved)');
    await require('mongoose').disconnect();
  } catch (error) {
    console.error('Seed failed:', error.message);
    process.exitCode = 1;
  }
})();
