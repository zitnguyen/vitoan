import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ChevronLeft, Clock, Flame, Swords, CheckCircle2, XCircle, Check, X } from "../../components/ui/icons.jsx";
import { arenaService } from "../../api/services";
import OwlMascot from "../../components/illustrations/OwlMascot.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import { Img3D } from "../../lib/icons3d.jsx";
import { assetUrl } from "../../lib/assetUrl.js";
import { cn } from "../../lib/utils";
import { LETTERS, countdownText, mmss } from "./arenaUi.jsx";
import Tabs from "../../components/ui/Tabs.jsx";

// Ba chế độ: cùng tên, cùng màu với ba thẻ ngoài sảnh Đấu trường.
const MODES = {
  solo: { label: "Đấu luyện nhanh", icon: (c) => <Img3D name="clock" className={c} /> },
  live: { label: "Đấu trực tuyến", icon: (c) => <Img3D name="users" className={c} /> },
  duel: { label: "Đấu thách đấu", icon: (c) => <Swords className={cn(c, "text-white")} /> },
};
// Màu dải đầu trang theo kết quả, cùng kiểu với màn kết quả sau trận.
const BANNER = {
  win: { cls: "from-emerald-500 to-teal-500", text: "Em đã thắng!" },
  draw: { cls: "from-sky-500 to-blue-500", text: "Hòa nhau!" },
  lose: { cls: "from-rose-500 to-pink-500", text: "Lần này chưa thắng" },
  solo: { cls: "from-sky-500 via-blue-500 to-violet-500", text: "" },
  wait: { cls: "from-slate-500 to-slate-600", text: "Chưa có kết quả" },
};
const GAIN_PARTS = [
  ["correct", "Câu đúng"],
  ["combo", "Thưởng đúng liên tiếp"],
  ["speed", "Trả lời nhanh"],
  ["perfect", "Tuyệt đối 10/10"],
  ["duel", "Thưởng trận đấu"],
];

const QUIT_WHY = {
  left: "thoát khỏi trận",
  disconnect: "mất kết nối quá lâu",
  idle: "ngừng chơi quá 2 phút",
  timeout: "không chơi xong trong thời gian quy định",
  absent: "không vào phòng đấu",
};

// Lý do chỉ hiện khi có người bỏ trận: một câu ngắn, chi tiết (vì sao, bỏ ở câu mấy) để trong chú thích khi rê chuột.
function whyOf(r) {
  const w = r.why;
  if (!w || w.code !== "forfeit") return null;
  const them = r.vs?.name || "Đối thủ";
  const theyQuit = w.by === "them";
  const cause = QUIT_WHY[w.reason] || "rời trận giữa chừng (thoát hoặc mất kết nối)";
  const prog = w.quitAnswered == null ? "" : w.quitAnswered === 0 ? ", chưa trả lời câu nào" : `, mới trả lời ${w.quitAnswered}/${w.total} câu`;
  return { text: theyQuit ? `${them} bỏ cuộc` : "Em bỏ cuộc", hint: `${theyQuit ? them : "Em"} ${cause}${prog}` };
}

// Một bên trong trận đấu với bạn: bên thắng nổi lên bằng thẻ trắng.
function Side({ name, score, total, seconds, win, quit }) {
  return (
    <div className={cn("relative rounded-2xl px-3 pb-3 pt-5 text-center transition", win ? "bg-white text-slate-800 shadow-elevation-2" : "bg-white/15 text-white")}>
      {win && <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-amber-400 px-2.5 py-0.5 text-[0.7rem] font-black uppercase tracking-wide text-white shadow">Thắng</span>}
      {quit && <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-slate-800/80 px-2.5 py-0.5 text-[0.7rem] font-black uppercase tracking-wide text-white">Bỏ trận</span>}
      <p className={cn("truncate text-sm font-bold", win ? "text-slate-500" : "text-white/85")}>{name}</p>
      <p className="font-display text-5xl font-black leading-tight sm:text-6xl">
        {score}
        <span className={cn("text-2xl", win ? "text-slate-400" : "text-white/70")}>/{total}</span>
      </p>
      <p className={cn("flex items-center justify-center gap-1 text-xs font-bold", win ? "text-slate-500" : "text-white/80")}>
        <Clock className="h-3.5 w-3.5" /> {mmss(seconds || 0)}
      </p>
    </div>
  );
}

function pendingText(r) {
  if (!r.state) return "";
  const who = r.vs?.name || "Bạn ấy";
  if (r.state === "open") return `Đang chờ ${r.vs?.name ? `bạn ${who}` : "cả lớp"} nhận lời${r.expiresAt ? ` · còn ${countdownText(r.expiresAt)}` : ""}`;
  if (r.state === "accepted") return `${who} đang chơi, chưa có kết quả`;
  if (r.state === "declined") return `${who} đã từ chối lời thách`;
  if (r.state === "expired") return r.kind === "live" ? "Cả hai chưa chơi xong nên không có kết quả" : "Lời thách hết hạn, chưa ai nhận";
  if (r.state === "cancelled") return "Em đã huỷ lời thách này";
  return "";
}

// Một đáp án: cùng kiểu ô đáp án khi làm bài, chỉ để xem.
function ChoiceTile({ text, image, letter, isMine, isRight, theirs }) {
  const wrongMine = isMine && !isRight;
  return (
    <div
      className={cn(
        "relative flex min-h-[4rem] items-center gap-3 rounded-2xl py-2.5 pl-3 pr-10 ring-2",
        isRight ? "border-primary bg-primary/10 text-primary ring-primary/40" : wrongMine ? "bg-red-50 text-red-600 ring-red-300" : "bg-white text-slate-600 ring-slate-200",
      )}
    >
      <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-base font-black", isRight ? "bg-primary text-white" : wrongMine ? "bg-red-400 text-white" : "bg-slate-100 text-slate-500")}>{letter}</span>
      {image && <img src={assetUrl(image)} alt="" className="h-12 w-12 shrink-0 rounded-lg object-contain" />}
      <span className="min-w-0 flex-1 break-words font-display text-lg font-extrabold leading-snug">{text}</span>
      {(isRight || wrongMine) && <span className="absolute right-3 top-3">{isRight ? <CheckCircle2 className="h-5 w-5 text-primary" /> : <XCircle className="h-5 w-5 text-red-500" />}</span>}
      <span className="absolute bottom-1 right-2 flex flex-col items-end text-[0.7rem] font-extrabold leading-tight">
        {isMine && <span className={isRight ? "text-primary" : "text-red-500"}>Em chọn</span>}
        {theirs && <span className="text-violet-600">{theirs}</span>}
      </span>
    </div>
  );
}

function QuestionCard({ q, theirName, innerRef }) {
  const got = q.mine.got;
  const skipped = q.mine.picked < 0;
  return (
    <article ref={innerRef} className="scroll-mt-24 rounded-3xl bg-white p-4 shadow-elevation-1 sm:p-6">
      <header className="flex items-center gap-2">
        <span className="font-display text-lg font-bold text-slate-800">Câu hỏi số {q.index}</span>
        <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-extrabold", got ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-600")}>{got ? "Đúng" : skipped ? "Chưa trả lời" : "Sai"}</span>
        {q.mine.ms > 0 && (
          <span className="ml-auto flex items-center gap-1 text-xs font-semibold text-slate-400">
            <Clock className="h-3.5 w-3.5" /> {(q.mine.ms / 1000).toFixed(1)} giây
          </span>
        )}
      </header>
      {q.missing ? (
        <p className="mt-3 text-sm font-semibold text-slate-400">Câu hỏi này không còn trong hệ thống.</p>
      ) : (
        <>
          <p className="mt-3 whitespace-pre-line text-xl font-semibold leading-snug text-slate-800 sm:text-2xl">{q.text}</p>
          {q.imageUrl && (
            <div className="mt-3 flex justify-center rounded-2xl bg-slate-50 p-2 ring-1 ring-slate-100">
              <img src={assetUrl(q.imageUrl)} alt="" className="max-h-60 object-contain" />
            </div>
          )}
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {q.choices.map((c, i) => (
              <ChoiceTile
                key={i}
                text={c}
                image={q.choiceImages?.[i]}
                letter={LETTERS[i]}
                isMine={q.mine.picked === i}
                isRight={q.correctIndex === i}
                theirs={q.theirs && q.theirs.picked === i ? `${theirName || "Bạn"} chọn` : ""}
              />
            ))}
          </div>
          {q.explanation && (
            <p className="mt-3 rounded-2xl bg-amber-50 px-4 py-2.5 text-sm font-semibold leading-relaxed text-amber-900 ring-1 ring-amber-100">{q.explanation}</p>
          )}
        </>
      )}
    </article>
  );
}

// Xem lại một ván đã chơi, cùng giao diện với màn kết quả và màn làm bài.
export default function RunDetailPage() {
  const { slug } = useParams();
  const nav = useNavigate();
  const [run, setRun] = useState(null);
  const [error, setError] = useState("");
  const [onlyWrong, setOnlyWrong] = useState(false);
  const [refs] = useState(() => new Map());

  useEffect(() => {
    let live = true;
    setRun(null);
    setError("");
    arenaService
      .runDetail(slug)
      .then((r) => {
        if (!live) return;
        setRun(r.data);
        // Link cũ chỉ có mã thì đổi sang đường dẫn đầy đủ.
        if (r.data.slug && r.data.slug !== slug) nav(`/dau-truong/van/${r.data.slug}`, { replace: true });
      })
      .catch((e) => live && setError(e.apiMessage || "Không tải được ván này"));
    return () => {
      live = false;
    };
  }, [slug, nav]);

  const shown = useMemo(() => (run ? run.questions.filter((q) => !onlyWrong || !q.mine.got) : []), [run, onlyWrong]);

  if (error)
    return (
      <div className="page mx-auto max-w-3xl py-16 text-center">
        <OwlMascot className="mx-auto h-24 w-24" covering />
        <p className="mt-3 font-bold text-rose-500">{error}</p>
        <Link to="/dau-truong?lichsu=all" className="mt-4 inline-block font-extrabold text-primary underline">
          Về lịch sử trận đấu
        </Link>
      </div>
    );
  if (!run) return <Spinner />;

  const m = MODES[run.kind];
  const pending = pendingText(run);
  const why = whyOf(run);
  const b = run.result ? BANNER[run.result] : run.kind === "solo" ? BANNER.solo : BANNER.wait;
  const wrongCount = run.questions.filter((q) => !q.mine.got).length;
  const parts = GAIN_PARTS.filter(([k]) => run.gain[k] > 0);
  const hasVs = run.vs && run.vs.score != null;
  const when = new Date(run.at);
  const p2 = (n) => String(n).padStart(2, "0");
  const whenText = `${p2(when.getHours())}:${p2(when.getMinutes())} · ${p2(when.getDate())}/${p2(when.getMonth() + 1)}/${when.getFullYear()}`;
  const jump = (i) => refs.get(i)?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <div className="page space-y-5">
      <Link to="/dau-truong?lichsu=all" className="inline-flex items-center gap-1 text-sm font-extrabold text-slate-500 hover:text-slate-800">
        <ChevronLeft className="h-4 w-4" /> Lịch sử trận đấu
      </Link>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_23rem] xl:grid-cols-[minmax(0,1fr)_26rem]">
        <div className="min-w-0 space-y-5 lg:col-start-1 lg:row-start-1">
      {/* Dải đầu trang: giống màn kết quả sau trận */}
      <section className={cn("relative overflow-clip rounded-[1.5rem] bg-gradient-to-br p-5 text-white shadow-elevation-2 sm:p-6", b.cls)}>
        <div aria-hidden className="pointer-events-none absolute -right-12 -top-16 h-56 w-56 rounded-full bg-white/15 blur-2xl" />
        <div className="relative flex flex-wrap items-center gap-x-3 gap-y-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/20">{m.icon("h-7 w-7")}</span>
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-2xl font-black leading-tight sm:text-3xl">{b.text || m.label}</h1>
            <p className="text-sm font-semibold text-white/85">
              {b.text ? `${m.label} · ` : ""}
              {run.subject} · {whenText}
            </p>
          </div>
          {run.vs ? (
            <Link to={`/dau-truong?thach=${run.vs.id}`} className="basis-full shrink-0 rounded-full bg-white px-5 py-2 text-center sm:basis-auto font-display text-base font-black text-slate-800 shadow-elevation-1 transition hover:-translate-y-0.5">
              {run.result === "lose" ? "Phục thù" : "Thách đấu lại"}
            </Link>
          ) : (
            <Link to="/dau-truong" className="basis-full shrink-0 rounded-full bg-white px-5 py-2 text-center sm:basis-auto font-display text-base font-black text-slate-800 shadow-elevation-1 transition hover:-translate-y-0.5">
              Chơi lại
            </Link>
          )}
        </div>

        {hasVs ? (
          <div className="relative mt-5 grid grid-cols-[1fr_auto_1fr] items-stretch gap-2 sm:gap-4">
            <Side name="Em" score={run.score} total={run.total} seconds={run.seconds} win={run.result === "win"} quit={run.forfeit && run.result === "lose"} />
            <span className="flex items-center font-display text-lg font-black text-white/70">VS</span>
            <Side name={run.vs.name} score={run.vs.score} total={run.total} seconds={run.vs.seconds} win={run.result === "lose"} quit={run.forfeit && run.result === "win"} />
          </div>
        ) : (
          <p className="relative mt-4 font-display text-6xl font-black drop-shadow">
            {run.score}
            <span className="text-3xl text-white/70">/{run.total}</span>
          </p>
        )}

        <div className="relative mt-4 flex flex-wrap gap-2 text-sm font-bold">
          {!hasVs && (
            <span className="flex items-center gap-1 rounded-full bg-white/20 px-3 py-1">
              <Clock className="h-4 w-4" /> {mmss(run.seconds || 0)}
            </span>
          )}
          {run.maxCombo >= 3 && (
            <span className="flex items-center gap-1 rounded-full bg-white/20 px-3 py-1">
              <Flame className="h-4 w-4" /> {run.maxCombo} câu đúng liên tiếp
            </span>
          )}
          {run.vs && !hasVs && <span className="rounded-full bg-white/20 px-3 py-1">với {run.vs.name}</span>}
          {pending && <span className="rounded-full bg-white/20 px-3 py-1">{pending}</span>}
        </div>
      </section>

      {why && (
        <section className="flex items-center gap-3 rounded-2xl bg-amber-50 px-4 py-2.5 ring-1 ring-amber-200" title={why.hint}>
          <span className="shrink-0 whitespace-nowrap rounded-full bg-amber-400 px-2.5 py-0.5 text-xs font-black uppercase tracking-wide text-white">Lý do</span>
          <p className="font-display text-base font-black text-amber-900">{why.text}</p>
        </section>
      )}
        </div>
        <aside className="space-y-5 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:sticky lg:top-24 lg:self-start">
        {/* Bản đồ câu hỏi: bấm số để nhảy tới câu */}
        <section className="rounded-3xl bg-white p-5 shadow-elevation-1">
          <div className="flex items-baseline justify-between">
            <p className="font-display text-lg font-black text-slate-800">Các câu hỏi</p>
            <p className="text-sm font-bold text-emerald-600">
              Đúng {run.score}/{run.total}
            </p>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {run.questions.map((q) => (
              <button
                key={q.index}
                type="button"
                onClick={() => {
                  setOnlyWrong(false);
                  setTimeout(() => jump(q.index), 0);
                }}
                aria-label={`Câu ${q.index}: ${q.mine.got ? "đúng" : "sai"}`}
                className={cn("flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold text-white transition hover:scale-105", q.mine.got ? "bg-emerald-500" : "bg-rose-400")}
              >
                {q.mine.got ? <Check className="h-4 w-4" /> : <X className="h-4 w-4" />}
              </button>
            ))}
          </div>
          <Tabs
            size="sm"
            className="mt-4"
            value={onlyWrong ? "wrong" : "all"}
            onChange={(k) => setOnlyWrong(k === "wrong")}
            items={[
              { key: "all", label: "Tất cả", count: run.questions.length },
              { key: "wrong", label: "Câu sai", count: wrongCount },
            ]}
          />
        </section>
        {/* Điểm hạng của ván */}
        <section className="rounded-3xl bg-white p-5 shadow-elevation-1">
          <p className="font-display text-lg font-black text-slate-800">Điểm xếp hạng +{run.gain.total}</p>
          {parts.length === 0 && <p className="mt-2 text-sm font-semibold text-slate-400">Ván này chưa được cộng điểm.</p>}
          {parts.length > 0 && (
            <ul className="mt-2 space-y-1 text-sm font-semibold text-slate-600">
              {parts.map(([k, label]) => (
                <li key={k} className="flex justify-between">
                  <span>{label}</span>
                  <b>+{run.gain[k]}</b>
                </li>
              ))}
            </ul>
          )}
        </section>

        </aside>
        <div className="min-w-0 space-y-5 lg:col-start-1 lg:row-start-2">
      <div className="space-y-4">
        {shown.length === 0 ? (
          <p className="rounded-3xl bg-emerald-50 py-8 text-center font-extrabold text-emerald-700">Em đúng hết, không có câu sai!</p>
        ) : (
          shown.map((q) => <QuestionCard key={q.index} q={q} theirName={run.vs?.name} innerRef={(el) => (el ? refs.set(q.index, el) : refs.delete(q.index))} />)
        )}
      </div>
        </div>
      </div>
    </div>
  );
}
