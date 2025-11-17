// src/pages/AdminLogin.tsx
import React, { useState } from "react";
import { useNavigate, Link } from "react-router-dom";

const API_URL = "http://127.0.0.1:8000";

const AdminLogin: React.FC = () => {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch(`${API_URL}/admin/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ username, password }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setError(data?.detail || "Username atau password salah.");
        setLoading(false);
        return;
      }

      // sukses login
      localStorage.setItem("live_admin_logged_in", "true");
      navigate("/admin");
    } catch (err) {
      console.error(err);
      setError("Tidak bisa terhubung ke server. Pastikan backend berjalan.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#f3f4f6] px-4">
      {/* CARD LOGIN */}
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl px-8 py-7 space-y-5 border border-gray-100">
        <h2 className="text-2xl font-semibold text-center text-gray-800 mb-2">
          Login Admin
        </h2>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-md px-3 py-2">
            {error}
          </div>
        )}

        <form className="space-y-4" onSubmit={handleSubmit}>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Username
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full border border-[#f97316]/40 rounded-md px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#f97316]/70 focus:border-[#f97316]"
              placeholder="Masukkan username admin"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Password
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full border border-[#f97316]/40 rounded-md px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#f97316]/70 focus:border-[#f97316]"
              placeholder="Masukkan password"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-[#f97316] hover:bg-[#ea580c] text-white font-semibold py-2.5 rounded-md shadow-md transition disabled:opacity-60"
          >
            {loading ? "Memproses..." : "Login"}
          </button>
        </form>

        <Link
          to="/chat-full"
          style={{ textDecoration: "none" }}
          className="block text-center w-full bg-[#f97316] hover:bg-[#ea580c] text-white font-semibold py-2.5 rounded-md shadow-md transition text-sm "
        >
          ← Kembali ke Chat
        </Link>

        <p className="text-center text-xs text-gray-500 mt-1">
          Hanya untuk admin LiVE Unpad. Jangan bagikan kredensial ini ke orang lain.
        </p>
      </div>
    </div>
  );
};

export default AdminLogin;
