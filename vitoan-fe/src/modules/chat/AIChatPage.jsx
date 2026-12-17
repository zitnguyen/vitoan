import { useEffect, useRef, useState } from "react";
import { Send, Mic, Plus, Trash2 } from "../../components/ui/icons.jsx";
import { chatService } from "../../api/services";
import OwlMascot from "../../components/illustrations/OwlMascot.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import { cn } from "../../lib/utils";
import ChatReply from "./ChatReply.jsx";

function useSpeechRecognition(onResult) {
  const recognitionRef = useRef(null);
  const [listening, setListening] = useState(false);
  const [supported] = useState(() => "webkitSpeechRecognition" in window || "SpeechRecognition" in window);

  function start() {
    if (!supported) return;
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SpeechRecognition();
    recognition.lang = "vi-VN";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (e) => onResult(e.results[0][0].transcript);
    recognition.onend = () => setListening(false);
    recognition.onerror = () => setListening(false);
    recognitionRef.current = recognition;
    recognition.start();
    setListening(true);
  }

  function stop() {
    recognitionRef.current?.stop();
    setListening(false);
  }

  return { supported, listening, start, stop };
}

export default function AIChatPage() {
  const [conversations, setConversations] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [remaining, setRemaining] = useState(null); // số câu còn được hỏi hôm nay
  const [loadingList, setLoadingList] = useState(true);
  const scrollRef = useRef(null);
  const [showAll, setShowAll] = useState(false);

  const { supported: micSupported, listening, start, stop } = useSpeechRecognition((text) =>
    setInput((prev) => (prev ? `${prev} ${text}` : text))
  );

  function loadList() {
    return chatService.list().then((res) => {
      setConversations(res.data);
      setLoadingList(false);
    });
  }

  useEffect(() => {
    loadList();
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: showAll ? el.scrollHeight : 0, behavior: "smooth" });
  }, [messages, sending, showAll]);

  function openConversation(id) {
    setActiveId(id);
    setError("");
    chatService.getOne(id).then((res) => setMessages(res.data.messages));
  }

  function newConversation() {
    setActiveId(null);
    setMessages([]);
    setError("");
  }

  const visibleMessages = showAll ? messages : messages.slice(-2);

  function handleSend(e) {
    e.preventDefault();
    return sendText(input);
  }

  async function sendText(raw) {
    const text = raw.trim();
    if (!text || sending) return;
    setSending(true);
    setError("");
    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: text, _id: `tmp-${Date.now()}` }]);
    try {
      const res = await chatService.send(activeId, text);
      setMessages((prev) => [...prev, { role: "assistant", content: res.data.reply, _id: `tmp-a-${Date.now()}` }]);
      if (!activeId) setActiveId(res.data.conversationId);
      await loadList();
      if (typeof res.data.remaining === "number") setRemaining(res.data.remaining);
    } catch (err) {
      // Lỗi thì bỏ tin vừa gửi khỏi khung chat và trả câu hỏi về ô nhập để em gửi lại, không phải gõ lại.
      setMessages((prev) => prev.filter((m) => !String(m._id).startsWith("tmp-") || m.role !== "user" || m.content !== text));
      setInput(text);
      setError(err.apiMessage || "Cú đang bận, em thử lại sau một lúc nhé!");
    } finally {
      setSending(false);
    }
  }

  async function handleDelete(id) {
    await chatService.remove(id);
    if (activeId === id) newConversation();
    await loadList();
  }

  return (
    <div className="flex h-full flex-col">
      <div className="page grid min-h-0 flex-1 grid-cols-1 gap-4 py-4 lg:grid-cols-[260px_1fr] max-lg:grid-rows-[auto_minmax(0,1fr)]">
        <div className="flex min-h-0 flex-col rounded-3xl bg-white p-4 shadow-elevation-1 max-lg:max-h-60">
          <button
            type="button"
            onClick={newConversation}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white hover:bg-primary-dark"
          >
            <Plus className="h-4 w-4" /> Cuộc trò chuyện mới
          </button>
          <div className="mt-3 min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {loadingList ? (
              <div className="flex justify-center py-4">
                <Spinner />
              </div>
            ) : conversations.length === 0 ? (
              <p className="px-2 py-3 text-caption text-slate-400">Chưa có cuộc trò chuyện nào.</p>
            ) : (
              conversations.map((c) => (
                <div
                  key={c._id}
                  className={cn(
                    "group flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-sm",
                    activeId === c._id ? "bg-primary/10 text-primary font-bold" : "text-slate-600 hover:bg-slate-50"
                  )}
                >
                  <button type="button" onClick={() => openConversation(c._id)} className="min-w-0 flex-1 text-left">
                    <span className="block truncate">{c.title}</span>
                    {(c.updatedAt || c.createdAt) && (
                      <span className="block text-xs font-semibold text-slate-400">
                        {new Date(c.updatedAt || c.createdAt).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" })}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(c._id)}
                    title="Xoá cuộc trò chuyện"
                    aria-label="Xoá cuộc trò chuyện"
                    className="shrink-0 text-slate-300 opacity-0 hover:text-red-500 group-hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="flex min-h-0 flex-col rounded-3xl bg-white shadow-elevation-1">
          <div className="flex items-center gap-2.5 border-b border-slate-100 px-5 py-4">
            <OwlMascot className="h-9 w-9" animated={false} />
            <div>
              <h1 className="font-display font-bold text-slate-800">Hỏi đáp cùng trợ lý AI</h1>
              <p className="text-caption text-slate-400">Trợ lý học tập AI của ViToan</p>
            </div>
          </div>

          <div ref={scrollRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-5 py-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {messages.length === 0 && (
              <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
                <OwlMascot className="h-28 w-28" />
                <p className="font-display text-2xl font-black text-[#0b2340]">Chào em! Cú ViToan đây</p>
                <p className="max-w-sm font-semibold text-slate-500">Em muốn hỏi gì nào?</p>
                <div className="mt-2 flex max-w-lg flex-wrap justify-center gap-2">
                  {[
                    "Phép cộng có nhớ là gì?",
                    "Làm sao để so sánh hai số?",
                    "Từ chỉ sự vật là gì?",
                    "Khi nào viết ch, khi nào viết tr?",
                  ].map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => sendText(q)}
                      className="rounded-full bg-gradient-to-r from-sky-50 to-violet-50 px-4 py-2 text-sm font-bold text-slate-600 ring-1 ring-slate-200 transition hover:-translate-y-0.5 hover:text-primary hover:ring-primary/40"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {messages.length > 2 && (
              <button
                type="button"
                onClick={() => setShowAll((v) => !v)}
                className="mx-auto block rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-500 hover:text-primary"
              >
                {showAll ? "Chỉ xem câu mới nhất" : `Xem lại ${messages.length - 2} tin trước`}
              </button>
            )}
            {visibleMessages.map((m, idx) => (
              <div key={m._id || idx} className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
                <div
                  className={cn(
                    "rounded-2xl px-4 py-2.5 text-sm",
                    m.role === "user" ? "max-w-[80%]" : "max-w-[92%] md:max-w-[85%]",
                    m.role === "user" ? "bg-primary text-white" : "bg-slate-100 text-slate-700"
                  )}
                >
                  {m.role === "user" ? m.content : <ChatReply text={m.content} />}
                </div>
              </div>
            ))}
            {sending && (
              <div className="flex justify-start">
                <div className="rounded-2xl bg-slate-100 px-4 py-2.5 text-sm text-slate-400">Đang trả lời...</div>
              </div>
            )}
          </div>

          {error && <p className="px-5 pb-1 text-sm font-semibold text-red-600">{error}</p>}
          {!error && remaining !== null && remaining <= 5 && <p className="px-5 pb-1 text-sm font-semibold text-amber-600">Hôm nay em còn {remaining} câu hỏi.</p>}

          <form onSubmit={handleSend} className="flex items-center gap-2 border-t border-slate-100 p-3">
            {micSupported && (
              <button
                type="button"
                onClick={() => (listening ? stop() : start())}
                aria-label="Hỏi bằng giọng nói"
                className={cn(
                  "flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition",
                  listening ? "bg-red-100 text-red-500" : "bg-slate-100 text-slate-500 hover:bg-primary/10 hover:text-primary"
                )}
              >
                <Mic className="h-4 w-4" />
              </button>
            )}
            <input
              type="text"
              aria-label="Nhập câu hỏi của em"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Nhập câu hỏi của em..."
              className="flex-1 rounded-full border border-slate-200 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
            <button
              type="submit"
              aria-label="Gửi"
              disabled={!input.trim() || sending}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-white transition hover:bg-primary-dark disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
