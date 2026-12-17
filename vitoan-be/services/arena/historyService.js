const ArenaRun = require("../../models/ArenaRun");
const ArenaChallenge = require("../../models/ArenaChallenge");
const Question = require("../../models/Question");
const mongoose = require("mongoose");
const { notFound } = require("../../utils/httpError");
const { scoreRun } = require("./scoringService");

const PAGE_SIZE = 15;

// Đường dẫn dễ đọc cho một ván: "dau-thach-dau-toan-15-12-2026-1526-<mã>". Mã 24 ký tự cuối là khoá thật.
const KIND_SLUG = { solo: "dau-luyen-nhanh", live: "dau-truc-tuyen", duel: "dau-thach-dau" };
const plain = (t) =>
  String(t || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
function runSlug(id, kind, subject, at) {
  const t = new Date(new Date(at).getTime() + 7 * 3600000); // giờ Việt Nam
  const p2 = (n) => String(n).padStart(2, "0");
  const when = `${p2(t.getUTCDate())}-${p2(t.getUTCMonth() + 1)}-${t.getUTCFullYear()}-${p2(t.getUTCHours())}${p2(t.getUTCMinutes())}`;
  return [KIND_SLUG[kind], plain(subject), when, String(id)].filter(Boolean).join("-");
}
// Nhận cả mã thuần lẫn đường dẫn đầy đủ: lấy 24 ký tự hex ở cuối.
const idFromSlug = (slug) => (String(slug).match(/[a-f0-9]{24}$/i) || [])[0] || "";
const same = (a, b) => String(a) === String(b);
const FILTERS = ["all", "solo", "live", "duel"];

// Lịch sử trận đã chơi, chia đúng 3 chế độ trên sảnh:
//   solo = Đấu luyện nhanh · live = Đấu trực tuyến · duel = Đấu thách đấu
async function listHistory(user, { filter = "all", page = 1 } = {}) {
  const me = user._id;
  const kind = FILTERS.includes(filter) ? filter : "all";

  const [runs, challenges] = await Promise.all([
    ArenaRun.find({ student: me, status: { $ne: "playing" } }).select("score totalQuestions durationSeconds challenge createdAt finishedAt subject").sort({ createdAt: -1 }).lean(),
    ArenaChallenge.find({ $or: [{ creator: me }, { opponent: me }] }).select("creator opponent live status winner draw").populate("creator", "fullName").populate("opponent", "fullName").lean(),
  ]);
  const cById = new Map(challenges.map((c) => [String(c._id), c]));

  const kindOf = (r) => {
    if (!r.challenge) return "solo";
    const c = cById.get(String(r.challenge));
    return c?.live ? "live" : "duel";
  };
  // Trận chưa ra thắng/thua: chờ bạn, bị từ chối, hết hạn, đã huỷ...
  const stateOf = (r) => {
    const c = r.challenge && cById.get(String(r.challenge));
    if (!c || c.status === "done") return null;
    return c.status; // open | accepted | declined | expired | cancelled | waiting
  };
  const resultOf = (r) => {
    const c = r.challenge && cById.get(String(r.challenge));
    if (!c || c.status !== "done") return null;
    return c.draw ? "draw" : same(c.winner, me) ? "win" : "lose";
  };

  const counts = { all: runs.length, solo: 0, live: 0, duel: 0 };
  runs.forEach((r) => (counts[kindOf(r)] += 1));

  const matched = kind === "all" ? runs : runs.filter((r) => kindOf(r) === kind);

  // Tóm tắt cho tab đang xem
  const summary = { best: 0, avg: 0, wins: 0, draws: 0, losses: 0 };
  matched.forEach((r) => {
    summary.best = Math.max(summary.best, r.score);
    summary.avg += r.score;
    const res = resultOf(r);
    if (res === "win") summary.wins += 1;
    if (res === "draw") summary.draws += 1;
    if (res === "lose") summary.losses += 1;
  });
  summary.avg = matched.length ? Math.round((summary.avg / matched.length) * 10) / 10 : 0;

  const p = Math.max(1, parseInt(page, 10) || 1);
  const slice = matched.slice((p - 1) * PAGE_SIZE, p * PAGE_SIZE);
  const subjects = await ArenaRun.populate(slice, { path: "subject", select: "name" });

  const items = subjects.map((r) => {
    const c = r.challenge && cById.get(String(r.challenge));
    const iAmCreator = c ? same(c.creator?._id, me) : false;
    const kind = kindOf(r);
    const at = r.finishedAt || r.createdAt;
    return {
      _id: r._id,
      slug: runSlug(r._id, kind, r.subject?.name, at),
      at,
      subject: r.subject?.name || "",
      kind,
      vs: c ? (iAmCreator ? c.opponent?.fullName : c.creator?.fullName) || null : null,
      score: r.score,
      total: r.totalQuestions,
      seconds: r.durationSeconds,
      result: resultOf(r),
      state: stateOf(r),
      forfeit: !!(c && c.forfeit),
    };
  });

  return { items, total: matched.length, counts, summary, page: p, pageSize: PAGE_SIZE, hasMore: p * PAGE_SIZE < matched.length };
}


// Chi tiết một ván: điểm, thắng thua, điểm hạng và từng câu (em chọn gì, đáp án đúng, giải thích).
async function getRunDetail(user, slugOrId) {
  const me = user._id;
  const runId = idFromSlug(slugOrId);
  if (!mongoose.isValidObjectId(runId)) throw notFound("Không tìm thấy ván này");
  const run = await ArenaRun.findOne({ _id: runId, student: me }).populate("subject", "name").lean();
  if (!run || run.status === "playing") throw notFound("Không tìm thấy ván này");

  const ch = run.challenge
    ? await ArenaChallenge.findById(run.challenge).populate("creator", "fullName").populate("opponent", "fullName").lean()
    : null;
  const iAmCreator = ch ? same(ch.creator?._id, me) : false;
  const otherUser = ch ? (iAmCreator ? ch.opponent : ch.creator) : null;
  const otherRunId = ch ? (iAmCreator ? ch.opponentRun : ch.creatorRun) : null;
  const otherRun = otherRunId ? await ArenaRun.findOne({ _id: otherRunId, status: "done" }).lean() : null;
  const done = !!ch && ch.status === "done";
  const result = done ? (ch.draw ? "draw" : same(ch.winner, me) ? "win" : "lose") : null;

  // Lý do ra kết quả: bỏ dở, hơn điểm, bằng điểm thì so thời gian, hoặc hòa.
  let why = null;
  if (done) {
    const mine = run.score ?? 0;
    const theirs = otherRun ? otherRun.score ?? 0 : null;
    if (ch.forfeit) {
      const theyQuit = result === "win";
      const quitRun = theyQuit ? otherRun : run;
      const answered = quitRun ? (quitRun.answers || []).filter((x) => x.selectedIndex >= 0).length : null;
      why = {
        code: "forfeit",
        by: theyQuit ? "them" : "me",
        // Trận cũ chưa ghi lý do: thách đấu thường chỉ có thể bỏ vì quá hạn; đấu trực tuyến thì chưa rõ.
        reason: ch.forfeitReason || (ch.live ? null : "timeout"),
        quitAnswered: answered,
        total: run.totalQuestions,
        myScore: mine,
        theirScore: theirs,
        higherLoses: theirs != null && (theyQuit ? theirs > mine : mine > theirs),
      };
    } else if (result === "draw") why = { code: "draw", realtime: !!ch.realtime };
    else if (theirs != null && mine !== theirs) why = { code: "score", myScore: mine, theirScore: theirs };
    else why = { code: "speed", mySeconds: run.durationSeconds, theirSeconds: otherRun?.durationSeconds ?? null };
  }

  const qs = await Question.find({ _id: { $in: run.questions } }).lean();
  const byId = new Map(qs.map((q) => [String(q._id), q]));
  const mineBy = new Map((run.answers || []).map((a) => [String(a.question), a]));
  const theirBy = new Map(((done && otherRun?.answers) || []).map((a) => [String(a.question), a]));

  const questions = run.questions.map((id, i) => {
    const q = byId.get(String(id));
    const a = mineBy.get(String(id));
    const t = theirBy.get(String(id));
    return {
      index: i + 1,
      missing: !q,
      text: q?.text || "",
      imageUrl: q?.imageUrl || "",
      choices: q?.choices || [],
      choiceImages: q?.choiceImages || [],
      correctIndex: q ? q.correctIndex : -1,
      explanation: q?.explanation || "",
      mine: a ? { picked: a.selectedIndex, got: !!a.correct, ms: a.ms } : { picked: -1, got: false, ms: 0 },
      theirs: t ? { picked: t.selectedIndex, got: !!t.correct, ms: t.ms } : null,
    };
  });

  // Điểm hạng của ván: chỉ tách các khoản khi khớp công thức (ván bị bỏ dở tính riêng)
  const parts = scoreRun(run.answers || [], run.totalQuestions).breakdown;
  const base = parts.correct + parts.combo + parts.speed + parts.perfect;
  const duelBonus = (run.rating || 0) - base;
  const gain = { total: run.rating || 0, ...(duelBonus >= 0 && duelBonus <= 30 ? { ...parts, duel: duelBonus } : {}) };

  const kind = !ch ? "solo" : ch.live ? "live" : "duel";
  const at = run.finishedAt || run.createdAt;
  return {
    _id: run._id,
    slug: runSlug(run._id, kind, run.subject?.name, at),
    kind,
    subject: run.subject?.name || "",
    at,
    score: run.score,
    total: run.totalQuestions,
    seconds: run.durationSeconds,
    maxCombo: run.maxCombo || 0,
    lifelineUsed: !!run.lifelineUsed,
    gain,
    state: ch && !done ? ch.status : null,
    expiresAt: ch && ch.status === "open" ? ch.expiresAt : null,
    result,
    forfeit: !!(ch && ch.forfeit),
    why,
    vs: otherUser ? { id: String(otherUser._id), name: otherUser.fullName, score: done ? otherRun?.score ?? null : null, seconds: done ? otherRun?.durationSeconds ?? null : null } : null,
    questions,
  };
}

module.exports = { listHistory, getRunDetail };
