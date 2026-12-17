// ============================================================================
// ĐẤU TRỰC TUYẾN THỜI GIAN THỰC (WebSocket / socket.io)
// Hai bạn vào CÙNG MỘT PHÒNG, cùng thấy CÙNG MỘT CÂU cùng lúc:
//   - ai bấm đáp án ĐÚNG trước → được 1 điểm, cả hai cùng sang câu kế
//   - bấm SAI → bị khoá câu đó, bạn kia vẫn được trả lời tiếp
//   - cả hai cùng sai / hết giờ → không ai được điểm, sang câu kế
// Máy chủ giữ trạng thái phòng và là bên quyết định ai nhanh hơn (theo thứ tự tin nhắn đến).
// Hết 10 câu: ghi đáp án vào hai ArenaRun rồi gọi finishRun như bình thường
// → điểm hạng, thưởng thắng/thua, thông báo dùng lại đúng logic cũ.
// ============================================================================
const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const User = require("../../models/User");
const Question = require("../../models/Question");
const ArenaRun = require("../../models/ArenaRun");
const ArenaChallenge = require("../../models/ArenaChallenge");
const { gradeAnswer } = require("../../utils/grading");
const { getAllowedOrigins } = require("../../config/corsOrigins");
const { publicQuestion } = require("./questionService");
const { finishRun } = require("./runService");
const { settleForfeit, finalizeAbandonedRun } = require("./cleanupService");
const { setIo } = require("./realtimeBus");
const { cancelLive } = require("./liveService");
const { LIVE_QUESTION_SECONDS, LIVE_START_DELAY_MS, LIVE_REVEAL_MS, LIVE_RECONNECT_MS } = require("./constants");

const JOIN_GRACE_MS = 60 * 1000; // vào phòng trễ quá 60 giây thì coi như bỏ trận
const WAIT_DROP_MS = 5000; // người đang tìm trận đóng trang quá 5 giây thì huỷ phòng chờ
const KEEP_ENDED_MS = 2 * 60 * 1000; // giữ phòng đã xong 2 phút cho bạn nào rớt mạng còn nhận được kết quả

let io = null;
const rooms = new Map(); // mã trận → phòng
const building = new Map(); // mã trận → lời hứa đang dựng phòng (tránh dựng hai lần)

const key = (id) => String(id);
const otherOf = (room, uid) => [...room.players.keys()].find((k) => k !== uid);

// ---------------------------------------------------------------- gửi tin
function emitTo(room, uid, event, payload) {
  const p = room.players.get(uid);
  if (!p) return;
  for (const sid of p.sockets) io.to(sid).emit(event, payload);
}
function emitAll(room, event, make) {
  for (const uid of room.players.keys()) emitTo(room, uid, event, make(uid));
}
function clearTimers(room) {
  clearTimeout(room.timer);
  clearTimeout(room.q?.timer);
  for (const p of room.players.values()) clearTimeout(p.offlineTimer);
}

// ---------------------------------------------------------------- dữ liệu gửi đi
const scoresFor = (room, uid) => ({ me: room.players.get(uid).wins, opp: room.players.get(otherOf(room, uid)).wins });

function revealFor(room, uid) {
  const r = room.lastReveal;
  const opp = otherOf(room, uid);
  return {
    idx: r.idx,
    reason: r.reason, // correct | timeout | bothWrong
    correctIndex: r.correctIndex,
    explanation: r.explanation,
    winner: r.winner === null ? "none" : r.winner === uid ? "me" : "opp",
    myPick: r.picks[uid]?.index ?? -1,
    oppPick: r.picks[opp]?.index ?? -1,
    scores: scoresFor(room, uid),
    total: room.questions.length,
  };
}

function questionFor(room, uid) {
  const q = room.q;
  return {
    idx: q.idx,
    total: room.questions.length,
    question: publicQuestion(q.doc), // không kèm đáp án đúng
    endsAt: q.endsAt,
    seconds: LIVE_QUESTION_SECONDS,
    serverNow: Date.now(),
    scores: scoresFor(room, uid),
    locked: q.locked.has(uid),
    oppLocked: q.locked.has(otherOf(room, uid)),
  };
}

// Ảnh của cả bộ câu (không lộ đáp án) để hai máy tải trước, sang câu là hiện ngay.
const imagesOf = (room) =>
  room.questions.flatMap((doc) => {
    const q = publicQuestion(doc);
    return [q.imageUrl, ...(q.choiceImages || [])].filter(Boolean);
  });

// Toàn bộ trạng thái hiện tại: gửi khi vào phòng hoặc khi nối lại sau khi rớt mạng.
function snapshot(room, uid) {
  const me = room.players.get(uid);
  const opp = room.players.get(otherOf(room, uid));
  return {
    phase: room.phase,
    total: room.questions.length,
    serverNow: Date.now(),
    me: { name: me.name },
    opp: { name: opp.name, online: opp.online },
    scores: scoresFor(room, uid),
    marks: room.results.map((r) => (r.winner === null ? "none" : r.winner === uid ? "me" : "opp")),
    startsAt: room.startsAt || null,
    images: imagesOf(room),
    question: room.q && (room.phase === "question" || room.phase === "reveal") ? questionFor(room, uid) : null,
    reveal: room.phase === "reveal" ? revealFor(room, uid) : null,
  };
}

// ---------------------------------------------------------------- dựng phòng
async function buildRoom(challengeId, userId) {
  let ch = null;
  // người ghép sau tạo xong lượt của mình rồi mới lưu opponentRun: đợi tối đa ~1,5 giây
  for (let i = 0; i < 5; i++) {
    ch = await ArenaChallenge.findOne({ _id: challengeId, live: true, realtime: true, status: "accepted" }).lean();
    if (!ch || (ch.creatorRun && ch.opponentRun)) break;
    await new Promise((r) => setTimeout(r, 300));
  }
  if (!ch || !ch.opponent) throw new Error("Trận đấu này không còn nữa");
  if (![ch.creator, ch.opponent].some((id) => key(id) === key(userId))) throw new Error("Em không thuộc trận đấu này");

  const [docs, creator, opponent] = await Promise.all([
    Question.find({ _id: { $in: ch.questions } }).lean(),
    User.findById(ch.creator).select("fullName").lean(),
    User.findById(ch.opponent).select("fullName").lean(),
  ]);
  const questions = ch.questions.map((id) => docs.find((d) => key(d._id) === key(id))).filter(Boolean);
  if (!questions.length) throw new Error("Trận này chưa có câu hỏi");

  const mk = (id, name, runId) => [key(id), { id: key(id), name: name || "Bạn", runId, sockets: new Set(), online: false, wins: 0, offlineTimer: null }];
  const room = {
    key: key(ch._id),
    chId: ch._id,
    players: new Map([mk(ch.creator, creator?.fullName, ch.creatorRun), mk(ch.opponent, opponent?.fullName, ch.opponentRun)]),
    questions,
    phase: "lobby", // lobby → starting → question ⇄ reveal → ended
    results: [], // mỗi câu: { winner, picks, durationMs }
    q: null,
    lastReveal: null,
    startsAt: null,
    ended: false,
    final: {}, // kết quả cuối từng người (gửi lại nếu họ nối lại muộn)
  };
  // ai không vào phòng trong 60 giây → bỏ trận
  for (const p of room.players.values()) p.offlineTimer = setTimeout(() => dropPlayer(room, p.id, "absent"), JOIN_GRACE_MS);
  return room;
}

async function getRoom(challengeId, userId) {
  const k = key(challengeId);
  if (rooms.has(k)) return rooms.get(k);
  if (!building.has(k)) {
    building.set(
      k,
      buildRoom(challengeId, userId)
        .then((room) => {
          rooms.set(k, room);
          return room;
        })
        .finally(() => building.delete(k)),
    );
  }
  return building.get(k);
}

// ---------------------------------------------------------------- diễn biến trận
function maybeStart(room) {
  if (room.phase !== "lobby") return;
  if (![...room.players.values()].every((p) => p.online)) return;
  room.phase = "starting";
  room.startsAt = Date.now() + LIVE_START_DELAY_MS;
  emitAll(room, "live:starting", () => ({ startsAt: room.startsAt, serverNow: Date.now(), images: imagesOf(room) }));
  room.timer = setTimeout(() => nextQuestion(room), LIVE_START_DELAY_MS);
}

function nextQuestion(room) {
  if (room.ended) return;
  const idx = room.results.length;
  if (idx >= room.questions.length) {
    finishMatch(room);
    return;
  }
  const now = Date.now();
  room.phase = "question";
  room.q = { idx, doc: room.questions[idx], startedAt: now, endsAt: now + LIVE_QUESTION_SECONDS * 1000, locked: new Set(), picks: {}, closed: false };
  room.q.timer = setTimeout(() => closeQuestion(room, null, "timeout"), LIVE_QUESTION_SECONDS * 1000 + 400); // +0,4s cho mạng chậm
  emitAll(room, "live:question", (uid) => questionFor(room, uid));
}

// Đóng câu hiện tại: có người thắng (đúng trước) hoặc không ai được điểm.
function closeQuestion(room, winnerUid, reason) {
  const q = room.q;
  if (!q || q.closed || room.ended) return;
  q.closed = true;
  clearTimeout(q.timer);
  room.phase = "reveal";
  if (winnerUid) room.players.get(winnerUid).wins += 1;
  room.results.push({ winner: winnerUid, picks: q.picks, durationMs: Date.now() - q.startedAt });
  room.lastReveal = { idx: q.idx, winner: winnerUid, reason, correctIndex: q.doc.correctIndex, explanation: q.doc.explanation || "", picks: q.picks };
  emitAll(room, "live:reveal", (uid) => revealFor(room, uid));
  room.timer = setTimeout(() => nextQuestion(room), LIVE_REVEAL_MS);
}

// Một bạn bấm đáp án. Toàn bộ quyết định nằm ở đây và chạy đồng bộ → tin đến trước thắng.
function handleAnswer(socket, selectedIndex) {
  const room = rooms.get(socket.data.roomKey);
  const uid = String(socket.data.user._id);
  const q = room?.q;
  if (!room || room.phase !== "question" || !q || q.closed || q.locked.has(uid)) return;
  const idx = Number.isInteger(selectedIndex) ? selectedIndex : -1;
  if (idx < 0 || idx >= (q.doc.choices?.length || 0)) return;

  q.picks[uid] = { index: idx, ms: Math.min(Date.now() - q.startedAt, LIVE_QUESTION_SECONDS * 1000) };
  if (gradeAnswer(q.doc, { selectedIndex: idx })) {
    closeQuestion(room, uid, "correct"); // đúng trước → được điểm, cả hai sang câu kế
    return;
  }
  q.locked.add(uid); // sai: khoá câu này, bạn kia vẫn được trả lời
  emitTo(room, uid, "live:wrong", { idx: q.idx, selectedIndex: idx });
  emitTo(room, otherOf(room, uid), "live:oppWrong", { idx: q.idx });
  if (q.locked.size >= room.players.size) closeQuestion(room, null, "bothWrong");
}

// ---------------------------------------------------------------- kết thúc
// Ghi đáp án các câu đã chơi vào ArenaRun của từng người (câu chưa chơi để finishRun tính sai).
async function writeAnswers(room) {
  for (const p of room.players.values()) {
    const run = await ArenaRun.findById(p.runId);
    if (!run || run.status !== "playing") continue;
    run.answers = room.results.map((r, i) => {
      const pick = r.picks[p.id];
      return { question: room.questions[i]._id, selectedIndex: pick ? pick.index : -1, correct: r.winner === p.id, ms: pick ? pick.ms : r.durationMs };
    });
    await run.save();
  }
}

function endLater(room) {
  setTimeout(() => rooms.delete(room.key), KEEP_ENDED_MS);
}

// Đủ câu: chấm hai lượt bằng logic cũ rồi báo kết quả cho cả hai.
async function finishMatch(room) {
  if (room.ended) return;
  room.ended = true;
  room.phase = "ended";
  clearTimers(room);
  try {
    await writeAnswers(room);
    const results = {};
    for (const uid of room.players.keys()) results[uid] = await finishRun({ _id: uid }, room.players.get(uid).runId);
    const ch = await ArenaChallenge.findById(room.chId).lean();
    const runs = await ArenaRun.find({ _id: { $in: [...room.players.values()].map((p) => p.runId) } }).select("student score").lean();
    for (const uid of room.players.keys()) {
      const mine = runs.find((r) => key(r.student) === uid);
      const theirs = runs.find((r) => key(r.student) !== uid);
      const final = { result: ch.draw ? "draw" : key(ch.winner) === uid ? "win" : "lose", myScore: mine?.score ?? 0, theirScore: theirs?.score ?? 0, forfeit: false };
      room.final[uid] = { result: results[uid], final };
      emitTo(room, uid, "live:end", room.final[uid]);
    }
  } catch (err) {
    console.error("[live] lỗi chốt trận:", err);
    emitAll(room, "live:error", () => ({ message: "Không chốt được kết quả trận đấu" }));
  }
  endLater(room);
}

// Một bạn bỏ trận / mất kết nối quá lâu: bạn còn lại thắng.
async function dropPlayer(room, loserUid, reason = "disconnect") {
  if (room.ended) return;
  const winnerUid = otherOf(room, loserUid);
  const winner = room.players.get(winnerUid);
  room.ended = true;
  room.phase = "ended";
  clearTimers(room);
  try {
    await writeAnswers(room);
    const ch = await ArenaChallenge.findById(room.chId).lean();
    if (!winner.online) {
      // cả hai đều vắng → không ai thắng
      const r = await ArenaChallenge.updateOne({ _id: ch._id, status: "accepted" }, { $set: { status: "expired", respondedAt: new Date() } });
      if (r.modifiedCount) await Promise.all([...room.players.values()].map((p) => finalizeAbandonedRun(p.runId)));
      return;
    }
    if (!(await settleForfeit(ch, winnerUid, { reason }))) return; // đã được xử ở nơi khác
    const result = await finishRun({ _id: winnerUid }, winner.runId);
    const loserRun = await ArenaRun.findById(room.players.get(loserUid).runId).select("score").lean();
    room.final[winnerUid] = { result, final: { result: "win", myScore: result.score, theirScore: loserRun?.score ?? 0, forfeit: true } };
    emitTo(room, winnerUid, "live:end", room.final[winnerUid]);
  } catch (err) {
    console.error("[live] lỗi xử thua:", err);
  } finally {
    endLater(room);
  }
}

// ---------------------------------------------------------------- khởi động
function attach(server) {
  const allowed = getAllowedOrigins();
  io = new Server(server, {
    cors: { origin: (origin, cb) => cb(null, !origin || allowed.length === 0 || allowed.includes(origin)), credentials: true },
  });
  setIo(io);

  // Đăng nhập bằng cùng access token với API.
  io.use(async (socket, next) => {
    try {
      const decoded = jwt.verify(socket.handshake.auth?.token || "", process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select("fullName role isActive status grade").lean();
      if (!user || !user.isActive || user.status !== "active" || user.role !== "Student") return next(new Error("unauthorized"));
      socket.data.user = user;
      next();
    } catch {
      next(new Error("unauthorized"));
    }
  });

  io.on("connection", (socket) => {
    const uid = String(socket.data.user._id);
    socket.join(`user:${uid}`); // nhận tin "đã ghép trận", "có lời thách"...
    if (socket.data.user.grade) socket.join(`grade:${socket.data.user.grade}`);

    // Đang ở màn "tìm đối thủ": ghi nhớ để huỷ phòng chờ nếu đóng trang.
    socket.on("arena:waiting", (payload) => {
      socket.data.waiting = payload?.challengeId || null;
    });

    socket.on("live:join", async (payload, ack) => {
      try {
        const room = await getRoom(payload?.challengeId, uid);
        const p = room.players.get(uid);
        if (!p) throw new Error("Em không thuộc trận đấu này");
        socket.join(room.key);
        socket.data.roomKey = room.key;
        p.sockets.add(socket.id);
        const wasOffline = !p.online;
        p.online = true;
        clearTimeout(p.offlineTimer);
        ack?.({ ok: true });
        if (room.ended) {
          if (room.final[uid]) socket.emit("live:end", room.final[uid]);
          else socket.emit("live:gone", { message: "Trận đấu đã kết thúc" });
          return;
        }
        socket.emit("live:state", snapshot(room, uid));
        if (wasOffline) emitTo(room, otherOf(room, uid), "live:oppStatus", { online: true });
        maybeStart(room);
      } catch (err) {
        ack?.({ ok: false, message: err.message || "Không vào được phòng" });
      }
    });

    socket.on("live:answer", (payload) => handleAnswer(socket, payload?.selectedIndex));

    // Nút Thoát: bạn kia thắng.
    socket.on("live:leave", () => {
      const room = rooms.get(socket.data.roomKey);
      if (room) dropPlayer(room, uid, "left");
    });

    socket.on("disconnect", () => {
      const waiting = socket.data.waiting;
      if (waiting) {
        setTimeout(async () => {
          const others = await io.in(`user:${uid}`).fetchSockets();
          if (others.some((s) => s.data.waiting === waiting)) return; // đã nối lại
          cancelLive({ _id: uid }, waiting).catch(() => {}); // chỉ xoá nếu phòng còn đang chờ
        }, WAIT_DROP_MS);
      }
      const room = rooms.get(socket.data.roomKey);
      const p = room?.players.get(uid);
      if (!p) return;
      p.sockets.delete(socket.id);
      if (p.sockets.size > 0 || room.ended) return;
      p.online = false;
      emitTo(room, otherOf(room, uid), "live:oppStatus", { online: false, graceMs: LIVE_RECONNECT_MS });
      clearTimeout(p.offlineTimer);
      p.offlineTimer = setTimeout(() => dropPlayer(room, uid), LIVE_RECONNECT_MS); // không nối lại kịp → thua
    });
  });
}

module.exports = { attach };
