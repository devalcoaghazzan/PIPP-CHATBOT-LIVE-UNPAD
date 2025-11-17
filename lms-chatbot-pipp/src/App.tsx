import React, { useState } from "react";
import "./components/Chatbot.css";
import "bootstrap/dist/css/bootstrap.min.css";
import Chatbot from "./components/Chatbot";
import { FaComments } from "react-icons/fa";
import './index.css';                // <-- Tailwind di sini

import { BrowserRouter, Routes, Route } from "react-router-dom";
import AdminDashboard from "./pages/AdminDashboard"; // sesuaikan path
import AdminEdit from "./pages/AdminEdit";           // sesuaikan path
import AdminLogin from "./pages/AdminLogin";
 
import ChatFullPage from "./pages/ChatFullPage";

// ====== HALAMAN UTAMA DENGAN FLOATING CHATBOT (kode kamu yang lama) ======
function Home() {
  const [isOpen, setIsOpen] = useState(false);

  const toggleChatbot = () => setIsOpen(!isOpen);

  return (
    <>
      {!isOpen && (
        <button
          onClick={toggleChatbot}
          style={{
            position: "fixed",
            bottom: "20px",
            right: "20px",
            width: "60px",
            height: "60px",
            borderRadius: "50%",
            backgroundColor: "#fd7e14",
            color: "white",
            border: "none",
            boxShadow: "0 4px 8px rgba(0,0,0,0.2)",
            cursor: "pointer",
            zIndex: 1000,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
          aria-label="Open Chatbot"
        >
          <FaComments size={30} />
        </button>
      )}

      {isOpen && (
        <div
          style={{
            position: "fixed",
            bottom: "20px",
            right: "20px",
            top: "20px",
            width: "90vw",
            maxWidth: "400px",
            maxHeight: "calc(100vh - 40px)",
            boxShadow: "0 4px 12px rgba(0,0,0,0.3)",
            borderRadius: "10px",
            backgroundColor: "white",
            zIndex: 1000,
            display: "flex",
            flexDirection: "column",
          }}
        >
          <Chatbot onClose={toggleChatbot} />
        </div>
      )}
    </>
  );
}

// ====== APP: ATUR ROUTE ======
function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* halaman dengan floating chatbot */}
        <Route path="/" element={<Home />} />

        {/* halaman admin list data */}
        <Route path="/admin" element={<AdminDashboard />} />

        {/* halaman edit pertanyaan/respon */}
        <Route path="/admin/edit" element={<AdminEdit />} />

         <Route path="/chat-full" element={<ChatFullPage />} /> {/* ⬅ halaman baru */}

         {/* Login admin */}
        <Route path="/admin/login" element={<AdminLogin />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
