# import chromadb
# from chromadb.utils import embedding_functions
# from langchain_text_splitters import RecursiveCharacterTextSplitter

# # ============================================================
# # 🧠 SETUP CHROMA + EMBEDDING FUNCTION
# # ============================================================
# client = chromadb.PersistentClient(path="./chroma_db")

# collection = client.get_or_create_collection(
#     name="unpad_knowledge",
#     embedding_function=embedding_functions.SentenceTransformerEmbeddingFunction(
#         model_name="all-MiniLM-L6-v2"
#     )
# )

# # ============================================================
# # 📂 BACA FILE DATA
# # ============================================================
# with open("DataLiveUnpad.txt", "r", encoding="utf-8") as f:
#     text = f.read()

# # ============================================================
# # ✂️ PEMECAHAN TEKS
# # ============================================================
# # Gunakan ukuran potongan lebih kecil agar konteks lebih akurat
# splitter = RecursiveCharacterTextSplitter(
#     chunk_size=500,      # potongan kecil → retrieval lebih akurat
#     chunk_overlap=100    # sedikit overlap agar tidak putus konteks
# )

# chunks = splitter.split_text(text)

# # ============================================================
# # 💾 SIMPAN KE CHROMA
# # ============================================================
# for i, chunk in enumerate(chunks):
#     collection.add(
#         documents=[chunk],
#         ids=[f"chunk_{i}"],
#         metadatas=[{"source": "DataLiveUnpad.txt"}]
#     )

# print(f"✅ {len(chunks)} potongan teks berhasil disimpan ke ChromaDB!")

import chromadb
from chromadb.utils import embedding_functions
from langchain_text_splitters import RecursiveCharacterTextSplitter
import os

# =========================================================
# KONFIGURASI
# =========================================================
CHROMA_DB_DIR = "./chroma_db"
COLLECTION_NAME = "liveunpad_knowledge"
TEXT_FILE = "DataLiveUnpad.txt"
EMBEDDING_MODEL = "all-MiniLM-L6-v2"

# =========================================================
# INISIALISASI CLIENT
# =========================================================
print("🚀 Menginisialisasi ChromaDB client...")
client = chromadb.PersistentClient(path=CHROMA_DB_DIR)

# Setup embedding function
embedding_fn = embedding_functions.SentenceTransformerEmbeddingFunction(model_name=EMBEDDING_MODEL)

# =========================================================
# BERSIHKAN COLLECTION LAMA (JIKA ADA)
# =========================================================
try:
    existing_collections = [c.name for c in client.list_collections()]
    if COLLECTION_NAME in existing_collections:
        print(f"🧹 Menghapus collection lama: {COLLECTION_NAME}")
        client.delete_collection(name=COLLECTION_NAME)
except Exception as e:
    print(f"[Warning] Gagal menghapus collection lama: {e}")

# =========================================================
# BUAT COLLECTION BARU
# =========================================================
collection = client.get_or_create_collection(
    name=COLLECTION_NAME,
    embedding_function=embedding_fn
)
print(f"📚 Collection '{COLLECTION_NAME}' siap digunakan")

# =========================================================
# BACA FILE SUMBER
# =========================================================
if not os.path.exists(TEXT_FILE):
    raise FileNotFoundError(f"❌ File '{TEXT_FILE}' tidak ditemukan!")

print(f"📖 Membaca file: {TEXT_FILE}")
with open(TEXT_FILE, "r", encoding="utf-8") as f:
    text = f.read()

# =========================================================
# PECAH TEKS MENJADI CHUNK
# =========================================================
splitter = RecursiveCharacterTextSplitter(chunk_size=700, chunk_overlap=100)
chunks = splitter.split_text(text)
print(f"🔹 Total potongan teks yang dihasilkan: {len(chunks)}")

# =========================================================
# SIMPAN KE CHROMADB
# =========================================================
for i, chunk in enumerate(chunks):
    collection.add(
        documents=[chunk],
        ids=[f"chunk_{i}"],
        metadatas=[{"source": TEXT_FILE}]
    )

print(f"✅ {len(chunks)} potongan teks berhasil disimpan ke ChromaDB!")
print("📁 Database disimpan di:", CHROMA_DB_DIR)
