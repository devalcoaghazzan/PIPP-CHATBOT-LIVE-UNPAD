// src/pages/AdminEdit.tsx
import React, { useEffect, useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";

const API_URL = "http://127.0.0.1:8000";

export default function AdminEdit() {
  const [params] = useSearchParams();
  const intent = params.get("intent");
  const parent = params.get("parent_intent");

  const [question, setQuestion] = useState("");
  const [response, setResponse] = useState("");

  const [modalType, setModalType] = useState<"success" | "error" | null>(null);
  const [modalMessage, setModalMessage] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    fetch(`${API_URL}/data`)
      .then((r) => r.json())
      .then((all) => {
        const item = all.find(
          (d: any) => d.intent === intent && d.parent_intent === parent
        );
        if (item) {
          setQuestion(item.question);
          setResponse(item.response);
        }
      });
  }, [intent, parent]);

  async function save() {
    const payload = { intent, parent_intent: parent, question, response };

    try {
      const res = await fetch(`${API_URL}/update`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        setModalType("success");
        setModalMessage("Data berhasil disimpan.");
      } else {
        setModalType("error");
        setModalMessage("Gagal menyimpan data. Silakan coba lagi.");
      }
    } catch (err) {
      setModalType("error");
      setModalMessage("Terjadi kesalahan jaringan. Coba lagi nanti.");
    }
  }

  // ketika tombol OK di modal ditekan
  function handleCloseModal() {
    if (modalType === "success") {
      setModalType(null);
      navigate("/admin");
    } else {
      setModalType(null);
    }
  }

  return (
    <div className="min-h-screen bg-gray-100 flex justify-center items-start py-10">
      <div className="w-full max-w-3xl bg-white rounded-xl shadow-md px-8 py-6">
        {/* HEADER */}
        <div className="flex flex-col gap-4 mb-6">
          <h1 className="text-2xl font-bold">Edit Question &amp; Response</h1>

          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex w-fit items-center px-4 py-2 rounded-md border border-gray-300 bg-white text-gray-700 text-sm hover:bg-gray-50"
          >
            ← Kembali
          </button>
        </div>

        {/* FORM */}
        <div className="space-y-4">
          {/* Intent */}
          <div>
            <label className="block text-sm font-semibold mb-1">Intent</label>
            <input
              type="text"
              value={intent ?? ""}
              readOnly
              className="w-full rounded-md border border-gray-300 px-3 py-2 bg-gray-100 text-gray-700"
            />
          </div>

          {/* Parent Intent */}
          <div>
            <label className="block text-sm font-semibold mb-1">
              Parent Intent
            </label>
            <input
              type="text"
              value={parent ?? ""}
              readOnly
              className="w-full rounded-md border border-gray-300 px-3 py-2 bg-gray-100 text-gray-700"
            />
          </div>

          {/* Question */}
          <div>
            <label className="block text-sm font-semibold mb-1">Question</label>
            <textarea
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              className="w-full rounded-md border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-400"
              rows={3}
            />
          </div>

          {/* Response */}
          <div>
            <label className="block text-sm font-semibold mb-1">Response</label>
            <textarea
              value={response}
              onChange={(e) => setResponse(e.target.value)}
              className="w-full rounded-md border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-400"
              rows={8}
            />
          </div>
        </div>

        {/* BUTTON SAVE */}
        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={save}
            className="px-5 py-2 rounded-md bg-blue-600 text-white font-semibold text-sm hover:bg-blue-700"
          >
            Simpan
          </button>
        </div>
      </div>

      {/* MODAL POPUP */}
      {modalType && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-lg max-w-sm w-full px-6 py-5">
            <h2
              className={`text-lg font-semibold mb-2 ${
                modalType === "success" ? "text-green-600" : "text-red-600"
              }`}
            >
              {modalType === "success" ? "Berhasil" : "Oops!"}
            </h2>
            <p className="text-sm text-gray-700 mb-4">{modalMessage}</p>
            <div className="flex justify-end">
              <button
                onClick={handleCloseModal}
                className="px-4 py-2 text-sm font-medium rounded-md bg-blue-600 text-white hover:bg-blue-700"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
