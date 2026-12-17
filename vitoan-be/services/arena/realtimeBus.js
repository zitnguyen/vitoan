// Đường gửi tin tức thời tới học sinh đang mở Đấu trường. Tách riêng để các service khác gọi được
// mà không phụ thuộc vòng vào liveRealtime.
let io = null;
const setIo = (server) => {
  io = server;
};
const pushToUser = (userId, event, payload = {}) => io?.to(`user:${userId}`).emit(event, payload);
const pushToGrade = (gradeId, event, payload = {}) => io?.to(`grade:${gradeId}`).emit(event, payload);

module.exports = { setIo, pushToUser, pushToGrade };
