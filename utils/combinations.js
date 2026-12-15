// Tổ hợp xét tuyển → các môn tính điểm. Server dùng bảng này để tính điểm,
// không phụ thuộc vào những môn mà client gửi lên.
const SUBJECT_NAMES = {
  math: 'Toán',
  physics: 'Vật lý',
  chemistry: 'Hóa học',
  literature: 'Ngữ văn',
  english: 'Tiếng Anh'
};

const COMBINATIONS = {
  A00: ['math', 'physics', 'chemistry'],
  A01: ['math', 'physics', 'english'],
  D01: ['math', 'literature', 'english']
};

// Dạng gửi cho client: { A00: { subjects: [{ key, name }, ...] }, ... }
const describeCombinations = () =>
  Object.fromEntries(
    Object.entries(COMBINATIONS).map(([code, subjects]) => [
      code,
      { subjects: subjects.map((key) => ({ key, name: SUBJECT_NAMES[key] })) }
    ])
  );

module.exports = { SUBJECT_NAMES, COMBINATIONS, describeCombinations };
