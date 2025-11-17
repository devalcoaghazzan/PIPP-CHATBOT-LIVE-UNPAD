// src/pages/AdminDashboard.tsx
import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";


const API_URL = "http://127.0.0.1:8000";

interface Item {
  intent: string;
  parent_intent: string;
  question: string;
  response: string;
}

interface ConfirmState {
  message: string;
  onConfirm: () => void;
}

export default function AdminDashboard() {
    const navigate = useNavigate();              // ✅ TAMBAH INI
  const [allData, setAllData] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [parentFilter, setParentFilter] = useState("");
  const [limit, setLimit] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [addIntent, setAddIntent] = useState("");
  const [addParentSelect, setAddParentSelect] = useState("");
  const [addNewParent, setAddNewParent] = useState("");
  const [addQuestion, setAddQuestion] = useState("");
  const [addResponse, setAddResponse] = useState("");

  const [alertMessage, setAlertMessage] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);

  // ----------------------------------------------------
  // Fetch data dari backend
  // ----------------------------------------------------
  async function fetchData() {
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/data`);
      if (!res.ok) throw new Error("HTTP error " + res.status);
      const json: Item[] = await res.json();
      setAllData(json);
    } catch (err) {
      console.error(err);
      setAlertMessage("Gagal memuat data. Pastikan server FastAPI (port 8000) sedang berjalan.");
    } finally {
      setLoading(false);
    }
  }

   useEffect(() => {
    const loggedIn = localStorage.getItem("live_admin_logged_in") === "true";
    if (!loggedIn) {
      navigate("/admin/login");
    }
  }, [navigate]);

  useEffect(() => {
    fetchData();
  }, []);

  // ----------------------------------------------------
  // Derive daftar parent unik
  // ----------------------------------------------------
  const parentOptions = useMemo(() => {
    const set = new Set<string>();
    allData.forEach((d) => {
      if (d.parent_intent) set.add(d.parent_intent);
    });
    return Array.from(set).sort();
  }, [allData]);

  // ----------------------------------------------------
  // Filter + pagination
  // ----------------------------------------------------
  const filteredData = useMemo(() => {
    const s = search.toLowerCase();

    return allData.filter((item) => {
      const matchesSearch =
        (item.question && item.question.toLowerCase().includes(s)) ||
        (item.intent && item.intent.toLowerCase().includes(s)) ||
        (item.parent_intent && item.parent_intent.toLowerCase().includes(s));

      const matchesParent =
        !parentFilter || (item.parent_intent && item.parent_intent === parentFilter);

      return matchesSearch && matchesParent;
    });
  }, [allData, search, parentFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredData.length / limit));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * limit;
  const pageData = filteredData.slice(startIndex, startIndex + limit);

  useEffect(() => {
    setCurrentPage(1); // reset ke page 1 kalau filter/search/limit berubah
  }, [search, parentFilter, limit]);

  // ----------------------------------------------------
  // Helper alert / confirm
  // ----------------------------------------------------
  const showAlert = (msg: string) => setAlertMessage(msg);

  const showConfirm = (message: string, onConfirm: () => void) =>
    setConfirmState({ message, onConfirm });

  // ----------------------------------------------------
  // Tambah data
  // ----------------------------------------------------
  const handleOpenModal = () => {
    setIsModalOpen(true);
    setAddIntent("");
    setAddParentSelect("");
    setAddNewParent("");
    setAddQuestion("");
    setAddResponse("");
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
  };

  const handleSubmitAdd = async (e: React.FormEvent) => {
    e.preventDefault();

    const intent = addIntent.trim();
    const question = addQuestion.trim();
    const response = addResponse.trim();
    const parent_intent = addParentSelect || addNewParent.trim();

    if (!intent || !question) {
      showAlert("Intent dan Pertanyaan wajib diisi.");
      return;
    }

    if (!addParentSelect && !addNewParent.trim()) {
      showAlert("Jika memilih '-- Tambah Baru --', parent intent baru tidak boleh kosong.");
      return;
    }

    try {
      const res = await fetch(`${API_URL}/add`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ intent, parent_intent, question, response }),
      });

      if (!res.ok) {
        const text = await res.text();
        showAlert(`Gagal menambahkan data: ${text}`);
      } else {
        showAlert("Data berhasil ditambahkan!");
        handleCloseModal();
        await fetchData();
      }
    } catch (err) {
      console.error(err);
      showAlert("Terjadi kesalahan saat menambahkan data.");
    }
  };

  // ----------------------------------------------------
  // Hapus data
  // ----------------------------------------------------
  const handleDelete = (item: Item) => {
    const intentKey =
      item.intent && item.parent_intent
        ? `${item.parent_intent}->${item.intent}`
        : item.intent || item.parent_intent;

    if (!intentKey) {
      showAlert("Tidak bisa menghapus: intent kosong.");
      return;
    }

    showConfirm(`Anda yakin ingin menghapus intent "${intentKey}"?`, async () => {
      try {
        const res = await fetch(`${API_URL}/delete`, {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ intent: intentKey }),
        });

        if (!res.ok) {
          showAlert("Gagal menghapus data.");
        } else {
          showAlert("Berhasil dihapus!");
          await fetchData();
        }
      } catch (err) {
        console.error(err);
        showAlert("Terjadi kesalahan saat menghapus data.");
      }
    });
  };

  // ----------------------------------------------------
  // Render
  // ----------------------------------------------------
return (
    <div className="min-h-screen flex flex-col bg-[#f8f9fa]">
      {/* HEADER KUNING – konsisten dengan ChatFullPage */}
      <header className="w-full bg-[#fbbf24] shadow-sm">
        <div className="max-w-6xl mx-auto px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-white !rounded-full p-1 shadow">
              <img
                src="/src/assets/logo.png"
                alt="LiVE Unpad"
                className="w-10 h-10 !rounded-full object-contain"
              />
            </div>
            <div className="leading-tight">
              <p className="text-xs font-semibold text-black/70">
                Panel Admin
              </p>
              <h1 className="text-xl md:text-2xl font-bold text-black">
                Database Pertanyaan
              </h1>
              <p className="text-[11px] md:text-xs text-black/80 mt-0.5">
                Tambah, cari, dan kelola intent beserta respon yang digunakan chatbot.
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              localStorage.removeItem("live_admin_logged_in");
              navigate("/admin/login");
            }}
            className="px-4 py-1.5 !rounded-md text-xs md:text-sm font-semibold bg-[#f59e0b] text-white hover:bg-[#d97706] shadow-sm transition-colors "
                
          >
            Logout
          </button>
        </div>
      </header>

      {/* MAIN CONTENT */}
      <main className="flex-1 px-4 py-6">
        <div className="max-w-6xl mx-auto">
          {/* Judul halaman */}
          <div className="mb-4 flex items-center justify-between">
            
          </div>

          {/* Toolbar atas: search, filter parent, limit, tambah data */}
          <div className="mb-5 flex flex-col md:flex-row justify-between items-stretch md:items-end gap-4">
            <div className="flex-1">
        
              <input
                type="text"
                placeholder="Cari pertanyaan, intent, atau parent..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full border border-gray-200 !rounded-lg px-4 py-2 text-sm
                           focus:outline-none focus:ring-2 focus:ring-[#f97316]/60 shadow-sm bg-white"
              />
            </div>

            <div className="flex flex-wrap gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1 mr-1 ">
                  Filter Parent
                </label>
                <select
                  value={parentFilter}
                  onChange={(e) => setParentFilter(e.target.value)}
                  className="border border-gray-200 !rounded-lg px-3 py-2 text-sm
                             focus:outline-none focus:ring-2 focus:ring-[#f97316]/60 shadow-sm bg-white"
                >
                  <option value="">Semua Parent</option>
                  {parentOptions.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1 mr-1">
                  Tampilkan Baris
                </label>
                <select
                  value={limit}
                  onChange={(e) => setLimit(Number(e.target.value))}
                  className="border border-gray-200 !rounded-lg px-3 py-2 text-sm
                             focus:outline-none focus:ring-2 focus:ring-[#f97316]/60 shadow-sm bg-white"
                >
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                  <option value={500}>500</option>
                </select>
              </div>

              <div className="self-end">
                <button
                  onClick={handleOpenModal}
                  className="inline-flex items-center justify-center gap-1
                             bg-[#22c55e] text-white px-4 py-2 !rounded-full text-sm font-semibold
                             shadow-md hover:bg-[#16a34a] transition-colors"
                >
                  + Tambah Data
                </button>
              </div>
            </div>
          </div>

          {/* List data / kartu */}
          {loading ? (
            <p className="text-center text-gray-600 py-8">Memuat data...</p>
          ) : pageData.length === 0 ? (
            <p className="text-center text-gray-600 py-8">
              Tidak ada data yang ditemukan.
            </p>
          ) : (
            <>
              <div className="space-y-4 mb-6">
                {pageData.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex flex-col md:flex-row bg-white rounded-2xl shadow-sm border border-gray-100
                               p-4 md:p-5 items-start justify-between
                               transition-transform duration-150 ease-out hover:-translate-y-[1px] hover:shadow-md"
                  >
                    {/* Left: question + tags */}
                    <div className="w-full md:w-1/2 pr-0 md:pr-4 md:border-r md:border-dashed md:border-gray-200 mb-4 md:mb-0">
                      <p className="mb-2 font-semibold text-gray-900 text-sm md:text-base">
                        {item.question}
                      </p>
                      <div className="flex flex-wrap gap-2 mt-1">
                        {item.intent && (
                          <span className="inline-flex items-center px-2.5 py-0.5 !rounded-full
                                           bg-orange-100 text-orange-700 text-[11px] font-semibold">
                            Intent: {item.intent}
                          </span>
                        )}
                        {item.parent_intent && (
                          <span className="inline-flex items-center px-2.5 py-0.5 !rounded-full
                                           bg-emerald-100 text-emerald-700 text-[11px] font-semibold">
                            Parent: {item.parent_intent}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Right: response + buttons */}
                    <div className="w-full md:w-1/2 pl-0 md:pl-4 flex flex-col gap-2">
                      <p className="text-gray-700 break-words whitespace-pre-wrap text-sm md:text-[15px]">
                        {item.response || "⚠️ Tidak ada respon ditemukan."}
                      </p>

                      <div className="flex gap-2 mt-3 md:mt-2 justify-end">
                        <button
                          onClick={() =>
                            (window.location.href = `/admin/edit?intent=${encodeURIComponent(
                              item.intent
                            )}&parent_intent=${encodeURIComponent(
                              item.parent_intent
                            )}`)
                          }
                          className="px-4 py-1.5 !rounded-full text-xs md:text-sm font-semibold
                                     bg-[#f59e0b] text-white hover:bg-[#d97706]
                                     shadow-sm transition-colors"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => handleDelete(item)}
                          className="px-4 py-1.5 !rounded-full text-xs md:text-sm font-semibold
                                     bg-red-500 text-white hover:bg-red-600
                                     shadow-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                          disabled={!item.intent && !item.parent_intent}
                        >
                          Hapus
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex justify-center gap-2 mt-2">
                  {safePage > 1 && (
                    <button
                      onClick={() => setCurrentPage(safePage - 1)}
                      className="px-3 md:px-4 py-1.5 !rounded-full text-xs md:text-sm
                                 bg-white text-gray-700 border border-gray-200
                                 hover:bg-gray-100 shadow-sm transition-colors"
                    >
                      Prev
                    </button>
                  )}

                  {Array.from({ length: totalPages }).map((_, i) => {
                    const page = i + 1;
                    const maxButtons = 5;
                    const half = Math.floor(maxButtons / 2);
                    let start = Math.max(1, safePage - half);
                    let end = Math.min(totalPages, start + maxButtons - 1);
                    if (end - start + 1 < maxButtons) {
                      start = Math.max(1, end - maxButtons + 1);
                    }
                    if (page < start || page > end) return null;

                    return (
                      <button
                        key={page}
                        onClick={() => setCurrentPage(page)}
                        className={`px-3 md:px-4 py-1.5 !rounded-full text-xs md:text-sm shadow-sm transition-colors ${
                          page === safePage
                            ? "bg-[#f97316] text-white"
                            : "bg-white text-gray-700 border border-gray-200 hover:bg-gray-100"
                        }`}
                      >
                        {page}
                      </button>
                    );
                  })}

                  {safePage < totalPages && (
                    <button
                      onClick={() => setCurrentPage(safePage + 1)}
                      className="px-3 md:px-4 py-1.5 !rounded-full text-xs md:text-sm
                                 bg-white text-gray-700 border border-gray-200
                                 hover:bg-gray-100 shadow-sm transition-colors"
                    >
                      Next
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </main>

      {/* Modal Tambah Data */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-xl p-6">
            <h2 className="text-xl font-semibold mb-4 text-gray-800">
              Tambah Data
            </h2>

            <form className="space-y-4" onSubmit={handleSubmitAdd}>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Intent
                </label>
                <input
                  type="text"
                  value={addIntent}
                  onChange={(e) => setAddIntent(e.target.value)}
                  required
                  className="w-full border border-gray-300 px-3 py-2 rounded-md text-sm
                             focus:outline-none focus:ring-2 focus:ring-[#f97316]/60"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Parent Intent
                </label>
                <select
                  value={addParentSelect}
                  onChange={(e) => {
                    setAddParentSelect(e.target.value);
                    if (e.target.value) setAddNewParent("");
                  }}
                  className="w-full border border-gray-300 px-3 py-2 rounded-md text-sm
                             focus:outline-none focus:ring-2 focus:ring-[#f97316]/60"
                >
                  <option value="">-- Tambah Baru --</option>
                  {parentOptions.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>

                {!addParentSelect && (
                  <input
                    type="text"
                    value={addNewParent}
                    onChange={(e) => setAddNewParent(e.target.value)}
                    className="mt-2 w-full border border-gray-300 px-3 py-2 rounded-md text-sm
                               focus:outline-none focus:ring-2 focus:ring-[#f97316]/60"
                    placeholder="Masukkan parent intent baru"
                  />
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Pertanyaan
                </label>
                <textarea
                  rows={2}
                  value={addQuestion}
                  onChange={(e) => setAddQuestion(e.target.value)}
                  className="w-full border border-gray-300 px-3 py-2 rounded-md text-sm
                             focus:outline-none focus:ring-2 focus:ring-[#f97316]/60"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Respon
                </label>
                <textarea
                  rows={3}
                  value={addResponse}
                  onChange={(e) => setAddResponse(e.target.value)}
                  className="w-full border border-gray-300 px-3 py-2 rounded-md text-sm
                             focus:outline-none focus:ring-2 focus:ring-[#f97316]/60"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="px-4 py-2 !rounded-full text-sm font-medium
                             bg-gray-200 text-gray-800 hover:bg-gray-300 transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 !rounded-full text-sm font-semibold
                             bg-[#f97316] text-white hover:bg-[#ea580c] transition-colors"
                >
                  Simpan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Custom Alert */}
      {alertMessage && (
        <div className="fixed inset-0 flex items-center justify-center bg-black/40 z-[60]">
          <div className="bg-white p-6 rounded-2xl shadow-xl max-w-md w-[90%] text-center">
            <h3 className="font-bold text-lg mb-3 text-gray-800">
              Pemberitahuan
            </h3>
            <p className="mb-5 text-sm text-gray-700 whitespace-pre-wrap">
              {alertMessage}
            </p>
            <button
              onClick={() => setAlertMessage(null)}
              className="px-4 py-2 !rounded-full text-sm font-semibold
                         bg-[#f97316] text-white hover:bg-[#ea580c] transition-colors"
            >
              OK
            </button>
          </div>
        </div>
      )}

      {/* Custom Confirm */}
      {confirmState && (
        <div className="fixed inset-0 flex items-center justify-center bg-black/40 z-[70]">
          <div className="bg-white p-6 rounded-2xl shadow-xl max-w-md w-[90%] text-center">
            <h3 className="font-bold text-lg mb-3 text-gray-800">
              Konfirmasi
            </h3>
            <p className="mb-5 text-sm text-gray-700 whitespace-pre-wrap">
              {confirmState.message}
            </p>
            <div className="flex justify-center gap-3">
              <button
                onClick={() => setConfirmState(null)}
                className="px-4 py-2 !rounded-full text-sm font-medium
                           bg-gray-200 text-gray-800 hover:bg-gray-300 transition-colors"
              >
                Batal
              </button>
              <button
                onClick={async () => {
                  const fn = confirmState.onConfirm;
                  setConfirmState(null);
                  await fn();
                }}
                className="px-4 py-2 !rounded-full text-sm font-semibold
                           bg-red-500 text-white hover:bg-red-600 transition-colors"
              >
                Hapus
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
