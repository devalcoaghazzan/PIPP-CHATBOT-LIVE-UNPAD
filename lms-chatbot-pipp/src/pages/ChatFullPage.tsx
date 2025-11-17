import React, { useEffect, useRef, useState } from "react";
import { FaPaperPlane } from "react-icons/fa";
import ReactMarkdown from "react-markdown";
import rehypeRaw from "rehype-raw";
import { createClient } from "@supabase/supabase-js";
import { Search } from "lucide-react";
import { Link } from "react-router-dom"; // ⬅️ tambah ini

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
const supabaseKey = import.meta.env.VITE_SUPABASE_API_KEY as string;
const supabase = createClient(supabaseUrl, supabaseKey);

interface ChatMsg {
  id: number;
  role: "user" | "assistant";
  text: string;
  type?: "loading";
}

interface QuestionRow {
  alias: string;
  parent_intent: string | null;
  question: string;
  intent?: string | null;
}

interface IntentResponseRow {
  intent: string;
  response: string | null;
}

const confidenceThreshold = 0.65;

const ChatFullPage: React.FC = () => {
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      id: 1,
      role: "assistant",
      text: "Halo! Saya asisten LiVE Unpad. Silakan ketik pertanyaan seputar LiVE Unpad 😊",
    },
  ]);

  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const chatRef = useRef<HTMLDivElement | null>(null);

  // ---- kategori & FAQ ----
  const [categories, setCategories] = useState<string[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [categoryQuestions, setCategoryQuestions] = useState<string[]>([]);

  // auto scroll
  useEffect(() => {
    if (chatRef.current) {
      chatRef.current.scrollTop = chatRef.current.scrollHeight;
    }
  }, [messages]);

  // ambil kategori (alias) dari Supabase
  useEffect(() => {
    const fetchCategories = async () => {
      const { data, error } = await supabase
        .from<QuestionRow>("questions")
        .select("alias, parent_intent")
        .neq("parent_intent", null)
        .neq("parent_intent", "");

      if (error) {
        console.error("Error fetching categories:", error);
        return;
      }

      const uniq = Array.from(
        new Set((data || []).map((row) => row.alias).filter(Boolean))
      ) as string[];

      setCategories(uniq.sort());
    };

    fetchCategories();
  }, []);

  const fetchQuestionsByCategory = async (category: string) => {
    const { data, error } = await supabase
      .from<QuestionRow>("questions")
      .select("question")
      .eq("alias", category);

    if (error) {
      console.error("Error fetching questions:", error);
      setCategoryQuestions([]);
      return;
    }

    setCategoryQuestions((data || []).map((row) => row.question));
  };

  const handleSelectCategory = async (category: string) => {
    setSelectedCategory(category);
    await fetchQuestionsByCategory(category);
  };

  const filteredCategories = categories.filter((c) =>
    c.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // --------------------------------------------------
  // 1) KIRIM PESAN DARI INPUT (PAKAI AI + RAG)
  // --------------------------------------------------
  const sendFreeText = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isSending) return;

    setIsSending(true);

    const userMsg: ChatMsg = {
      id: Date.now(),
      role: "user",
      text: trimmed,
    };
    const loadingMsg: ChatMsg = {
      id: Date.now() + 1,
      role: "assistant",
      text: "",
      type: "loading",
    };

    setMessages((prev) => [...prev, userMsg, loadingMsg]);

    try {
      const res = await fetch("http://127.0.0.1:8000/predict-intent/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: trimmed }),
      });

      const data = await res.json();
      const confidence = data.confidence ?? 0;
      let finalText = "";

      if (confidence >= confidenceThreshold) {
        finalText = data.final_response || "Saya menemukan jawaban, tapi teksnya kosong.";
      } else {
        const ragRes = await fetch("http://127.0.0.1:8002/query-rag/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: trimmed }),
        });

        if (!ragRes.ok) {
          throw new Error("RAG server error");
        }

        const ragData = await ragRes.json();
        finalText = ragData.answer || "Maaf, saya tidak menemukan jawabannya.";
      }

      const botMsg: ChatMsg = {
        id: Date.now() + 2,
        role: "assistant",
        text: finalText,
      };

      setMessages((prev) => [
        ...prev.filter((m) => m.id !== loadingMsg.id),
        botMsg,
      ]);
    } catch (err) {
      console.error(err);
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== loadingMsg.id),
        {
          id: Date.now() + 3,
          role: "assistant",
          text: "⚠️ Terjadi kesalahan. Coba lagi nanti.",
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  // --------------------------------------------------
  // 2) KLIK PERTANYAAN SUGGESTION (PAKAI DATABASE)
  // --------------------------------------------------
  const sendFromDatabaseQuestion = async (questionText: string) => {
    if (isSending) return;
    const trimmed = questionText.trim();
    if (!trimmed) return;

    setIsSending(true);

    const userMsg: ChatMsg = {
      id: Date.now(),
      role: "user",
      text: trimmed,
    };
    const loadingMsg: ChatMsg = {
      id: Date.now() + 1,
      role: "assistant",
      text: "",
      type: "loading",
    };

    setMessages((prev) => [...prev, userMsg, loadingMsg]);

    try {
      // 1. cari intent & parent_intent dari tabel questions
      const { data: qData, error: qErr } = await supabase
        .from<QuestionRow>("questions")
        .select("intent, parent_intent")
        .eq("question", trimmed)
        .maybeSingle();

      if (qErr || !qData || !qData.intent) {
        throw new Error("Intent tidak ditemukan berdasarkan pertanyaan.");
      }

      const intent = qData.intent;
      const parentIntent = qData.parent_intent;
      const intentKey = parentIntent ? `${parentIntent}->${intent}` : intent;

      // 2. ambil response dari intent_responses
      const { data: rData, error: rErr } = await supabase
        .from<IntentResponseRow>("intent_responses")
        .select("response")
        .eq("intent", intentKey)
        .maybeSingle();

      if (rErr) {
        throw new Error("Gagal mengambil response dari intent_responses.");
      }

      const finalText =
        rData?.response || "⚠️ Respon tidak ditemukan di database.";

      const botMsg: ChatMsg = {
        id: Date.now() + 2,
        role: "assistant",
        text: finalText,
      };

      setMessages((prev) => [
        ...prev.filter((m) => m.id !== loadingMsg.id),
        botMsg,
      ]);
    } catch (err) {
      console.error(err);
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== loadingMsg.id),
        {
          id: Date.now() + 3,
          role: "assistant",
          text:
            "⚠️ Terjadi kesalahan saat mengambil jawaban dari database. Coba lagi, atau ketik pertanyaan secara manual.",
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  const handleSendFromInput = () => {
    if (!input.trim()) return;
    const current = input;
    setInput("");
    sendFreeText(current);
  };

  const handleKeyDown: React.KeyboardEventHandler<HTMLInputElement> = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendFromInput();
    }
  };

  const handleClickSuggestion = (q: string) => {
    // FAQ → jalur database
    sendFromDatabaseQuestion(q);
  };

  // --------------------------------------------------
  // RENDER
  // --------------------------------------------------
  return (
    <div className="min-h-screen flex flex-col bg-[#f8f9fa]">
      {/* HEADER KUNING FULL WIDTH */}
            {/* HEADER KUNING FULL WIDTH */}
      <header className="w-full bg-[#fbbf24] shadow-sm">
        <div className="px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-white rounded-full p-1 shadow">
              <img
                src="/src/assets/logo.png"
                alt="LiVE Unpad"
                className="w-10 h-10 rounded-full object-contain"
              />
            </div>
            <div>
              <h1 className="text-lg md:text-2xl font-semibold text-black">
                LiVE Unpad Assistant
              </h1>
              <p className="text-xs md:text-sm text-black/80">
                Tanya apa saja seputar penggunaan LiVE Unpad
              </p>
            </div>
          </div>

          {/* 🔐 Tombol Login Admin */}
         <Link
            to="/admin/login"
            style={{ textDecoration: "none", color: "white" }}
            className="px-4 py-1.5 !rounded-md text-xs md:text-sm font-semibold bg-[#f59e0b] text-white hover:bg-[#d97706] shadow-sm transition-colors "
          >
            Login Admin
          </Link>

        </div>
      </header>


      {/* MAIN: CHAT + SIDEBAR */}
      <main className="flex-1 flex justify-center min-h-0">
        <div className="w-full max-w-6xl flex flex-col md:flex-row gap-4 px-3 md:px-6 py-4 min-h-0">
          {/* CHAT BOX */}
          <section className="flex-1 flex flex-col min-h-0">
            <div
              ref={chatRef}
              className="flex-1 overflow-y-auto rounded-lg bg-white shadow-md p-4 space-y-3 min-h-0"
            >
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${
                    msg.role === "user" ? "justify-end" : "justify-start"
                  }`}
                >
                  <div
                    className={`max-w-[80%] rounded-xl px-3 py-2 text-sm md:text-base leading-relaxed shadow-sm ${
                      msg.role === "user"
                        ? "bg-blue-500 text-white"
                        : "bg-[#f5f4f4] text-slate-900"
                    }`}
                  >
                    {msg.type === "loading" ? (
                      <div className="flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-gray-500 animate-bounce" />
                        <span className="w-2 h-2 rounded-full bg-gray-500 animate-bounce [animation-delay:0.15s]" />
                        <span className="w-2 h-2 rounded-full bg-gray-500 animate-bounce [animation-delay:0.3s]" />
                      </div>
                    ) : (
                      <ReactMarkdown rehypePlugins={[rehypeRaw]}>
                        {msg.text}
                      </ReactMarkdown>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* INPUT */}
            <div className="mt-3">
              <div className="flex items-center gap-2 bg-white rounded-full shadow px-3 py-1.5">
                <input
                  type="text"
                  className="flex-1 outline-none text-sm md:text-base bg-transparent px-1"
                  placeholder="Apakah ada yang bisa dibantu?"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                />
                <button
                  onClick={handleSendFromInput}
                  disabled={isSending || !input.trim()}
                  className="flex items-center justify-center rounded-full w-10 h-10 md:w-11 md:h-11 bg-orange-500 text-white disabled:bg-orange-300 disabled:cursor-not-allowed shadow-md hover:bg-orange-600 transition-colors"
                >
                  <FaPaperPlane size={16} />
                </button>
              </div>
            </div>
          </section>

          {/* SIDEBAR KATEGORI + FAQ */}
          <aside className="w-full md:w-72 bg-white rounded-lg shadow-md p-3 flex flex-col h-[320px] md:h-auto md:max-h-[calc(100vh-140px)]">
            <h2 className="text-sm font-semibold mb-2 text-gray-800">
              Kategori Pertanyaan
            </h2>

            <div className="flex items-center gap-2 mb-2 border rounded-full px-3 py-1 text-xs">
              <Search size={14} className="text-gray-500" />
              <input
                type="text"
                className="flex-1 outline-none bg-transparent"
                placeholder="Cari kategori..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>

            <div className="flex-1 overflow-y-auto space-y-1 mt-1">
              {filteredCategories.length === 0 ? (
                <p className="text-xs text-gray-500 text-center mt-2">
                  Kategori tidak ditemukan.
                </p>
              ) : (
                filteredCategories.map((cat) => (
                  <button
                    key={cat}
                    onClick={() => handleSelectCategory(cat)}
                    className={`w-full text-left text-xs md:text-sm px-3 py-1.5 rounded-md border mb-1 hover:bg-yellow-50 ${
                      selectedCategory === cat
                        ? "border-orange-400 bg-yellow-50"
                        : "border-gray-200"
                    }`}
                  >
                    {cat}
                  </button>
                ))
              )}
            </div>

            {selectedCategory && (
              <div className="mt-2 pt-2 border-t border-gray-200">
                <p className="text-xs font-semibold mb-1 text-gray-700">
                  Pertanyaan di &quot;{selectedCategory}&quot;:
                </p>
                <div className="space-y-1 max-h-40 overflow-y-auto">
                  {categoryQuestions.length === 0 ? (
                    <p className="text-[11px] text-gray-500">
                      Tidak ada pertanyaan untuk kategori ini.
                    </p>
                  ) : (
                    categoryQuestions.slice(0, 6).map((q, idx) => (
                      <button
                        key={idx}
                        onClick={() => handleClickSuggestion(q)}
                        className="w-full text-left text-[11px] md:text-xs px-2 py-1 rounded-md border border-yellow-300 bg-yellow-50 hover:bg-yellow-100"
                      >
                        {q}
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </aside>
        </div>
      </main>
    </div>
  );
};

export default ChatFullPage;
