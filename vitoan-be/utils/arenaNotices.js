// Nội dung thông báo của Đấu trường. Mỗi thông báo có:
//  - icon: khoá icon (frontend tự vẽ icon tương ứng), không dùng emoji;
//  - title / body: câu ngắn, rõ ai thắng, tỉ số theo thứ tự "em – bạn";
//  - meta: số liệu để frontend hiện bảng tỉ số, nút "Nhận thách đấu" / "Phục thù".

function clock(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

// Câu giải thích vì sao thắng/thua khi bằng số câu đúng (phân định bằng thời gian).
function tieBreakNote({ myScore, theirScore, mySeconds, theirSeconds, name }) {
  if (myScore !== theirScore) return "";
  const diff = Math.abs((mySeconds || 0) - (theirSeconds || 0));
  if (!diff) return "";
  return mySeconds < theirSeconds ? ` Cùng ${myScore} câu đúng, em nhanh hơn ${diff} giây.` : ` Cùng ${myScore} câu đúng, ${name} nhanh hơn ${diff} giây.`;
}

// Bạn nhận được lời thách đấu (người thách đã chơi xong lượt của mình).
// challengeId để khi lời mời đóng lại (hết hạn / bị huỷ / đã đấu) thì ẩn nút "Nhận thách đấu".
function challengeReceived({ challengeId, fromId, fromName, subject, score, total, seconds, hours = 24, expiresAt }) {
  const name = fromName || "Một bạn";
  return {
    type: "challenge",
    icon: "swords",
    title: `${name} thách đấu em${subject ? ` môn ${subject}` : ""}`,
    body: `Bạn ấy đúng ${score}/${total} câu trong ${clock(seconds)}. Em có ${hours} giờ để nhận lời hoặc từ chối.`,
    link: "/dau-truong",
    meta: { kind: "challenge-in", challengeId: challengeId ? String(challengeId) : undefined, expiresAt, opponentId: fromId ? String(fromId) : undefined, opponentName: name, subject, theirScore: score, total, theirSeconds: seconds },
  };
}

// Báo cho người thách: lời mời đã đóng mà không có trận (bạn từ chối / hết hạn).
function challengeClosed({ reason, opponentId, opponentName, subject, hours }) {
  const name = opponentName || "Bạn ấy";
  const sub = subject ? ` môn ${subject}` : "";
  const meta = { kind: "challenge-closed", reason, opponentId: opponentId ? String(opponentId) : undefined, opponentName: name, subject };
  if (reason === "declined") {
    return { type: "challenge-closed", icon: "clock", title: `${name} chưa nhận lời thách đấu${sub}`, body: "Bạn ấy đã từ chối lần này. Em có thể thách một bạn khác.", link: "/dau-truong", meta };
  }
  // hết hạn: thách riêng một bạn hoặc thách cả lớp
  return {
    type: "challenge-closed",
    icon: "clock",
    title: opponentId ? `Lời thách đấu gửi ${name} đã hết hạn` : `Lời thách cả lớp${sub} đã hết hạn`,
    body: opponentId ? `Sau ${hours} giờ bạn ấy chưa nhận lời${sub}. Lượt chơi của em vẫn được tính điểm.` : `Sau ${hours} giờ chưa bạn nào nhận lời. Lượt chơi của em vẫn được tính điểm.`,
    link: "/dau-truong",
    meta,
  };
}

// Trận kết thúc vì một bên không chơi xong trong thời gian quy định.
function forfeitNotice({ result, live, opponentId, opponentName, subject, minutes, ratingGain }) {
  const name = opponentName || "bạn";
  const sub = subject ? `${subject} · ` : "";
  const what = live ? "trận đấu trực tiếp" : "thách đấu";
  const meta = { kind: "forfeit", result, live: !!live, opponentId: opponentId ? String(opponentId) : undefined, opponentName: name, subject, ratingGain };
  if (result === "win") {
    return {
      type: live ? "arena-live" : "challenge-result",
      icon: "trophy",
      title: `Em thắng ${what} với ${name}`,
      body: `${sub}${name} không chơi xong ${minutes ? `trong ${minutes} phút` : "trận đấu"}.${ratingGain ? ` +${ratingGain} điểm xếp hạng.` : ""}`,
      link: "/dau-truong",
      meta,
    };
  }
  return {
    type: live ? "arena-live" : "challenge-result",
    icon: "lose",
    title: `Em đã bỏ dở ${what} với ${name}`,
    body: `${sub}Trận đấu tính là thua vì em chưa chơi xong${minutes ? ` trong ${minutes} phút` : ""}. Lần sau nhớ chơi hết các câu nhé.`,
    link: "/dau-truong",
    meta,
  };
}

// Kết quả trận (thách đấu hoặc trực tiếp) gửi cho người còn lại, nhìn từ phía người nhận ("em").
// result: "win" | "lose" | "draw" của người nhận.
function duelResult({ live, result, opponentId, opponentName, subject, myScore, theirScore, total, mySeconds, theirSeconds, ratingGain }) {
  const name = opponentName || "bạn";
  const what = live ? "trận đấu trực tiếp" : "thách đấu";
  const score = `Em ${myScore} – ${theirScore} ${name}`;
  const sub = subject ? `${subject} · ` : "";
  const gain = ratingGain ? ` +${ratingGain} điểm xếp hạng.` : "";
  const note = tieBreakNote({ myScore, theirScore, mySeconds, theirSeconds, name });
  const base = { type: live ? "arena-live" : "challenge-result", link: "/dau-truong" };
  const meta = { kind: "duel-result", live: !!live, result, opponentId: opponentId ? String(opponentId) : undefined, opponentName: name, subject, myScore, theirScore, total, mySeconds, theirSeconds, ratingGain };

  if (result === "win") {
    return { ...base, icon: "trophy", title: `Em thắng ${what} với ${name}`, body: `${sub}${score} câu đúng.${note}${gain}`, meta };
  }
  if (result === "draw") {
    return { ...base, icon: "draw", title: `Hoà ${what} với ${name}`, body: `${sub}Cả hai cùng đúng ${myScore}/${total} câu trong ${clock(mySeconds)}.${gain}`, meta };
  }
  return {
    ...base,
    icon: "lose",
    title: live ? `${name} thắng trận đấu trực tiếp` : `${name} đã vượt qua thử thách của em`,
    body: `${sub}${score} câu đúng.${note}${gain}`,
    meta,
  };
}

function weeklyPrize({ rank, reward, subject, weekLabel }) {
  return {
    type: "weekly-prize",
    icon: "medal",
    title: `Hạng ${rank} giải đấu tuần${subject ? ` · ${subject}` : ""}`,
    body: `${weekLabel ? `Tuần ${weekLabel}. ` : ""}+${reward} điểm thưởng đã được cộng vào ví.`,
    link: "/dau-truong",
    meta: { kind: "weekly-prize", rank, reward, subject },
  };
}

module.exports = { challengeReceived, challengeClosed, forfeitNotice, duelResult, weeklyPrize, clock };
