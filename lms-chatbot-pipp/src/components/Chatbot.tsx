// import React, { useState, useRef, useEffect } from "react";
// import ChatInput from "./ChatInput";
// import ChatMenu from "./ChatMenu";
// import ChatMessage from "./ChatMessage";
// import QuestionList from "./QuestionList";
// import { FaTimes } from "react-icons/fa";
// import { createClient } from "@supabase/supabase-js";

// // Import lucide-react for the search icon
// import { Search } from 'lucide-react';

// const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
// const supabaseKey = import.meta.env.VITE_SUPABASE_API_KEY;
// const supabase = createClient(supabaseUrl, supabaseKey);

// interface ChatbotProps {
//   onClose: () => void;
// }

// interface Message {
//   text: string;
//   isUser: boolean;
//   type?: string;
//   category?: string;
//   questions?: string[];
// }

// interface Question {
//   alias: string;
//   parent_intent: string;
//   question: string;
// }

// const Chatbot: React.FC<ChatbotProps> = ({ onClose }) => {
//   const [messages, setMessages] = useState<Message[]>([
//     { text: "Categories:", isUser: false, type: "category" },
//   ]);
//   const [categories, setCategories] = useState<string[]>([]);
//   const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
//   const [categoryQuestions, setCategoryQuestions] = useState<string[]>([]);
//   const [searchTerm, setSearchTerm] = useState<string>(""); // State baru untuk bilah pencarian
//   const chatContainerRef = useRef<HTMLDivElement>(null);
//   const confidenceThreshold = 0.65;

//   useEffect(() => {
//     if (chatContainerRef.current) {
//       chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
//     }
//   }, [messages]);

//   useEffect(() => {
//     const fetchCategories = async () => {
//       const { data, error } = await supabase
//         .from<Question>("questions")
//         .select("alias")
//         .neq("parent_intent", null)
//         .neq("parent_intent", "")
//         .order("parent_intent", { ascending: true });

//       if (error) {
//         console.error("Error fetching categories:", error);
//         return;
//       }

//       const uniqueCategories = Array.from(new Set((data || []).map((item) => item.alias)));
//       setCategories(uniqueCategories);
//     };

//     fetchCategories();
//   }, []);

//   const fetchQuestionsByCategory = async (category: string): Promise<string[]> => {
//     const { data, error } = await supabase
//       .from<Question>("questions")
//       .select("question")
//       .eq("alias", category);

//     if (error) {
//       console.error("Error fetching questions:", error);
//       return [];
//     }

//     return data?.map((item) => item.question) || [];
//   };

//   const handleCategorySelect = async (category: string) => {
//     const questions = await fetchQuestionsByCategory(category);
//     setSelectedCategory(category);
//     setCategoryQuestions(questions);
//     setMessages((prev) => [
//       ...prev,
//       { text: `Pertanyaan untuk kategori '${category}':`, isUser: false },
//     ]);
//   };

//   const handleBackToCategories = () => {
//     setSelectedCategory(null);
//     setCategoryQuestions([]);
//     setSearchTerm(""); // Reset search term when going back to categories
//     setMessages((prev) => [
//       ...prev,
//       { text: "Categories:", isUser: false, type: "category" },
//     ]);
//   };

//   const sendMessage = async (text: string, showUserMessage: boolean = true, fromClick: boolean = false) => {
//     if (showUserMessage) {
//       setMessages((prev) => [...prev, { text, isUser: true }]);
//     }

//     const loadingMessage: Message = { text: "", isUser: false, type: "loading" };
//     setMessages((prev) => [...prev, loadingMessage]);

//     try {
//       if (fromClick) {
//         // 🔎 Ambil intent berdasarkan pertanyaan yang diklik
//         const { data: questionData, error: qErr } = await supabase
//           .from("questions")
//           .select("intent, parent_intent")
//           .eq("question", text)
//           .maybeSingle();

//         if (qErr || !questionData) {
//           throw new Error("Intent tidak ditemukan berdasarkan pertanyaan.");
//         }

//         const { intent, parent_intent } = questionData;
//         const intentKey = parent_intent ? `${parent_intent}->${intent}` : intent;

//         // 📥 Ambil respons berdasarkan intent
//         const { data: respData, error: rErr } = await supabase
//           .from("intent_responses")
//           .select("response")
//           .eq("intent", intentKey)
//           .maybeSingle();

//         const matched = respData?.response || "⚠️ Respon tidak ditemukan.";

//         setMessages((prev) => {
//           const filtered = prev.filter((msg) => msg !== loadingMessage);
//           return [
//             ...filtered,
//             { text: matched, isUser: false },
//             { text: "", isUser: false, type: "followup" },
//           ];
//         });
//       } else {
//         // 🤖 Prediksi intent untuk input bebas
//         const response = await fetch("http://127.0.0.1:8000/predict-intent/", {
//           method: "POST",
//           headers: { "Content-Type": "application/json" },
//           body: JSON.stringify({ text }),
//         });

//         const data = await response.json();
//         const confidence = data.confidence || 0;

//         const finalResponse =
//           confidence >= confidenceThreshold
//             ? data.final_response
//             : "🤖 Maaf, saya belum mengenali pertanyaan tersebut.";

//         setMessages((prev) => {
//           const filtered = prev.filter((msg) => msg !== loadingMessage);
//           return [
//             ...filtered,
//             { text: finalResponse, isUser: false },
//             { text: "", isUser: false, type: "followup" },
//           ];
//         });
//       }
//     } catch (error) {
//       console.error("Error sending message:", error);
//       setMessages((prev) => {
//         const filtered = prev.filter((msg) => msg !== loadingMessage);
//         return [...filtered, { text: "⚠️ Terjadi kesalahan. Coba lagi nanti.", isUser: false }];
//       });
//     }
//   };

//   // Filter kategori berdasarkan searchTerm
//   const filteredCategories = categories.filter((category) =>
//     category.toLowerCase().includes(searchTerm.toLowerCase())
//   );

//   return (
//     <div className="container-fluid rounded shadow p-0 d-flex flex-column" style={{ maxWidth: "400px", height: "93.5vh", minHeight: "93.5vh", maxHeight: "93.5vh", paddingTop: "20px", paddingBottom: "20px", overflow: "hidden", boxSizing: "border-box" }}>
//       <div className="bg-warning text-white p-3 text-center rounded-top flex-shrink-0">
//         <div className="d-flex align-items-center justify-content-between">
//           <div className="d-flex align-items-center">
//             {/* Path logo Anda dikembalikan ke src/assets/logo.png */}
//             <img src="src/assets/logo.png" alt="Chatbot Logo" className="img-fluid me-2 bg-white" style={{ width: "50px", height: "50px", borderRadius: "50%" }} />
//             <h2 className="m-0">Live Unpad</h2>
//           </div>
//           <button
//             onClick={onClose}
//             style={{ background: "transparent", border: "none", color: "white", fontSize: "24px", cursor: "pointer" }}
//             aria-label="Close Chatbot"
//           >
//             <FaTimes />
//           </button>
//         </div>
//       </div>

//       <div ref={chatContainerRef} className="overflow-auto chat-message p-4 flex-grow-1" style={{ minHeight: 0, overflowY: "auto" }}>
//         {messages.map((msg, index) => (
//           <React.Fragment key={index}>
//             <ChatMessage message={msg}>
//               {msg.type === "loading" && (
//                 <div className="loading-dots">
//                   <span></span><span></span><span></span>
//                 </div>
//               )}
//               {msg.type === "followup" && (
//                 <button className="btn btn-sm btn-outline-primary mb-2" onClick={handleBackToCategories}>
//                   ← Kembali
//                 </button>
//               )}
//               {msg.type === "category" && (
//                 <div>
//                   {/* Bagian yang diubah: Menambahkan bilah pencarian dengan kelas Bootstrap */}
//                   <div className="d-flex align-items-center mb-3">
//                     <div className="input-group input-group-sm flex-grow-1"> {/* input-group untuk ikon */}
//                       <span className="input-group-text" style={{ background: 'white', borderColor: '#ced4da' }}>
//                         <Search size={18} />
//                       </span>
//                       <input
//                         type="text"
//                         placeholder="Cari kategori..."
//                         className="form-control" // Kelas form-control sudah cukup
//                         value={searchTerm}
//                         onChange={(e) => setSearchTerm(e.target.value)}
//                       />
//                     </div>
//                   </div>
//                   {/* Menggunakan filteredCategories */}
//                   {filteredCategories.length > 0 ? (
//                     <ChatMenu onSelect={(category) => handleCategorySelect(category)} categories={filteredCategories} />
//                   ) : (
//                     <p className="text-muted text-center mt-3">Kategori tidak ditemukan.</p>
//                   )}
//                 </div>
//               )}
//               {msg.text.includes("Pertanyaan untuk kategori") && selectedCategory && (
//                 <div>
//                   <button className="btn btn-sm btn-outline-primary mb-2" onClick={handleBackToCategories}>
//                     ← Kembali
//                   </button>
//                   <QuestionList questions={categoryQuestions} onSelect={(q) => sendMessage(q, true, true)} />
//                 </div>
//               )}
//             </ChatMessage>
//           </React.Fragment>
//         ))}
//       </div>

//       <ChatInput onSend={(text) => sendMessage(text, true, false)} />
//     </div>
//   );
// };

// export default Chatbot;

import React, { useState, useRef, useEffect } from "react";
import ChatInput from "./ChatInput";
import ChatMenu from "./ChatMenu";
import ChatMessage from "./ChatMessage";
import QuestionList from "./QuestionList";
import { FaTimes } from "react-icons/fa";
import { createClient } from "@supabase/supabase-js";
import { Search } from "lucide-react";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_API_KEY;
const supabase = createClient(supabaseUrl, supabaseKey);

interface ChatbotProps {
  onClose: () => void;
}

interface Message {
  text: string;
  isUser: boolean;
  type?: string;
  category?: string;
  questions?: string[];
}

interface Question {
  alias: string;
  parent_intent: string;
  question: string;
}

const Chatbot: React.FC<ChatbotProps> = ({ onClose }) => {
  const [messages, setMessages] = useState<Message[]>([
    { text: "Categories:", isUser: false, type: "category" },
  ]);
  const [categories, setCategories] = useState<string[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [categoryQuestions, setCategoryQuestions] = useState<string[]>([]);
  const [searchTerm, setSearchTerm] = useState<string>("");
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const confidenceThreshold = 0.65;

  // Scroll otomatis ke bawah saat ada pesan baru
  useEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [messages]);

  // Ambil kategori dari Supabase
  useEffect(() => {
    const fetchCategories = async () => {
      const { data, error } = await supabase
        .from<Question>("questions")
        .select("alias")
        .neq("parent_intent", null)
        .neq("parent_intent", "")
        .order("parent_intent", { ascending: true });

      if (error) {
        console.error("Error fetching categories:", error);
        return;
      }

      const uniqueCategories = Array.from(
        new Set((data || []).map((item) => item.alias))
      );
      setCategories(uniqueCategories);
    };

    fetchCategories();
  }, []);

  // Ambil pertanyaan berdasarkan kategori
  const fetchQuestionsByCategory = async (category: string): Promise<string[]> => {
    const { data, error } = await supabase
      .from<Question>("questions")
      .select("question")
      .eq("alias", category);

    if (error) {
      console.error("Error fetching questions:", error);
      return [];
    }

    return data?.map((item) => item.question) || [];
  };

  const handleCategorySelect = async (category: string) => {
    const questions = await fetchQuestionsByCategory(category);
    setSelectedCategory(category);
    setCategoryQuestions(questions);
    setMessages((prev) => [
      ...prev,
      { text: `Pertanyaan untuk kategori '${category}':`, isUser: false },
    ]);
  };

  const handleBackToCategories = () => {
    setSelectedCategory(null);
    setCategoryQuestions([]);
    setSearchTerm("");
    setMessages((prev) => [
      ...prev,
      { text: "Categories:", isUser: false, type: "category" },
    ]);
  };

  // 🧠 Fungsi kirim pesan (Supabase + RAG fallback)
  const sendMessage = async (
    text: string,
    showUserMessage: boolean = true,
    fromClick: boolean = false
  ) => {
    if (showUserMessage) {
      setMessages((prev) => [...prev, { text, isUser: true }]);
    }

    const loadingMessage: Message = { text: "", isUser: false, type: "loading" };
    setMessages((prev) => [...prev, loadingMessage]);

    try {
      let finalResponse = "";

      if (fromClick) {
        // 🔹 Jawaban dari pertanyaan FAQ yang diklik
        const { data: questionData, error: qErr } = await supabase
          .from("questions")
          .select("intent, parent_intent")
          .eq("question", text)
          .maybeSingle();

        if (qErr || !questionData) {
          throw new Error("Intent tidak ditemukan berdasarkan pertanyaan.");
        }

        const { intent, parent_intent } = questionData;
        const intentKey = parent_intent ? `${parent_intent}->${intent}` : intent;

        const { data: respData, error: rErr } = await supabase
          .from("intent_responses")
          .select("response")
          .eq("intent", intentKey)
          .maybeSingle();

        finalResponse = respData?.response || "⚠️ Respon tidak ditemukan.";
      } else {
        // 🔹 Prediksi intent input bebas dari model FastAPI (localhost:8000)
        const response = await fetch("http://127.0.0.1:8000/predict-intent/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
        });

        const data = await response.json();
        const confidence = data.confidence || 0;

        if (confidence >= confidenceThreshold) {
          finalResponse = data.final_response;
        } else {
          // 🔸 Fallback ke RAG (localhost:8002)
          const ragResponse = await fetch("http://127.0.0.1:8002/query-rag/", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text }),
          });

          if (!ragResponse.ok) {
            throw new Error("RAG server error");
          }

          const ragData = await ragResponse.json();
          finalResponse = ragData.answer || "Maaf, saya tidak menemukan jawabannya.";
        }
      }

      setMessages((prev) => {
        const filtered = prev.filter((msg) => msg !== loadingMessage);
        return [
          ...filtered,
          { text: finalResponse, isUser: false },
          { text: "", isUser: false, type: "followup" },
        ];
      });
    } catch (error) {
      console.error("Error sending message:", error);
      setMessages((prev) => {
        const filtered = prev.filter((msg) => msg !== loadingMessage);
        return [
          ...filtered,
          {
            text: "⚠️ Terjadi kesalahan. Coba lagi nanti.",
            isUser: false,
          },
        ];
      });
    }
  };

  // Filter kategori berdasarkan pencarian
  const filteredCategories = categories.filter((category) =>
    category.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div
      className="container-fluid rounded shadow p-0 d-flex flex-column"
      style={{
        maxWidth: "400px",
        height: "93.5vh",
        minHeight: "93.5vh",
        maxHeight: "93.5vh",
        paddingTop: "20px",
        paddingBottom: "20px",
        overflow: "hidden",
        boxSizing: "border-box",
      }}
    >
      <div className="bg-warning text-white p-3 text-center rounded-top flex-shrink-0">
        <div className="d-flex align-items-center justify-content-between">
          <div className="d-flex align-items-center">
            <img
              src="src/assets/logo.png"
              alt="Chatbot Logo"
              className="img-fluid me-2 bg-white"
              style={{
                width: "50px",
                height: "50px",
                borderRadius: "50%",
              }}
            />
            <h2 className="m-0">Live Unpad</h2>
          </div>
          <button
            onClick={onClose}
            style={{
              background: "transparent",
              border: "none",
              color: "white",
              fontSize: "24px",
              cursor: "pointer",
            }}
            aria-label="Close Chatbot"
          >
            <FaTimes />
          </button>
        </div>
      </div>

      {/* Chat Container */}
      <div
        ref={chatContainerRef}
        className="overflow-auto chat-message p-4 flex-grow-1"
        style={{ minHeight: 0, overflowY: "auto" }}
      >
        {messages.map((msg, index) => (
          <React.Fragment key={index}>
            <ChatMessage message={msg}>
              {msg.type === "loading" && (
                <div className="loading-dots">
                  <span></span>
                  <span></span>
                  <span></span>
                </div>
              )}
              {msg.type === "followup" && (
                <button
                  className="btn btn-sm btn-outline-primary mb-2"
                  onClick={handleBackToCategories}
                >
                  ← Kembali
                </button>
              )}
              {msg.type === "category" && (
                <div>
                  {/* 🔍 Pencarian kategori */}
                  <div className="d-flex align-items-center mb-3">
                    <div className="input-group input-group-sm flex-grow-1">
                      <span
                        className="input-group-text"
                        style={{
                          background: "white",
                          borderColor: "#ced4da",
                        }}
                      >
                        <Search size={18} />
                      </span>
                      <input
                        type="text"
                        placeholder="Cari kategori..."
                        className="form-control"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                      />
                    </div>
                  </div>
                  {filteredCategories.length > 0 ? (
                    <ChatMenu
                      onSelect={(category) => handleCategorySelect(category)}
                      categories={filteredCategories}
                    />
                  ) : (
                    <p className="text-muted text-center mt-3">
                      Kategori tidak ditemukan.
                    </p>
                  )}
                </div>
              )}
              {msg.text.includes("Pertanyaan untuk kategori") &&
                selectedCategory && (
                  <div>
                    <button
                      className="btn btn-sm btn-outline-primary mb-2"
                      onClick={handleBackToCategories}
                    >
                      ← Kembali
                    </button>
                    <QuestionList
                      questions={categoryQuestions}
                      onSelect={(q) => sendMessage(q, true, true)}
                    />
                  </div>
                )}
            </ChatMessage>
          </React.Fragment>
        ))}
      </div>

      {/* Input pesan */}
      <ChatInput onSend={(text) => sendMessage(text, true, false)} />
    </div>
  );
};

export default Chatbot;
