# =========================================================
# api_server_rag.py
# =========================================================
import os
import re
import traceback
from typing import List, Optional
from fastapi import FastAPI, HTTPException, UploadFile, File
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import requests
import chromadb
from chromadb.config import Settings
from chromadb.utils import embedding_functions
from langchain_text_splitters import RecursiveCharacterTextSplitter

# =========================================================
# CONFIG
# =========================================================
SUPABASE_URL = os.getenv("SUPABASE_URL", "https://gxowvjjwqqdlwgcezlds.supabase.co")
SUPABASE_KEY = os.getenv("SUPABASE_KEY", "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imd4b3d2amp3cXFkbHdnY2V6bGRzIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc2MDYzNzM3OCwiZXhwIjoyMDc2MjEzMzc4fQ.fsetcG5MY2wIABfxX5Ln6kXMAtJ7U9H4qJHBpP1ZxgA")

OLLAMA_API_URL = os.getenv("OLLAMA_API_URL", "http://localhost:11434/api/generate")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "qwen2.5:7b-instruct")

CHROMA_PERSIST_DIR = os.getenv("CHROMA_PERSIST_DIR", "chroma_db")
EMBEDDING_MODEL_NAME = os.getenv("EMBEDDING_MODEL_NAME", "all-MiniLM-L6-v2")

TOP_K = int(os.getenv("RAG_TOP_K", "3"))
MAX_PROMPT_CHARS = int(os.getenv("MAX_PROMPT_CHARS", "2500"))

DATA_FILE = "DataLiveUnpad.txt"

# =========================================================
# FastAPI setup
# =========================================================
app = FastAPI(title="RAG API - Qwen + Chroma + Ollama")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*", "http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# =========================================================
# Chroma setup
# =========================================================
try:
    chroma_client = chromadb.Client(Settings(persist_directory=CHROMA_PERSIST_DIR))
except Exception:
    chroma_client = chromadb.Client()

embedding_fn = embedding_functions.SentenceTransformerEmbeddingFunction(
    model_name=EMBEDDING_MODEL_NAME
)

COLLECTION_NAME = "lms_documents"
try:
    collection = chroma_client.get_collection(name=COLLECTION_NAME, embedding_function=embedding_fn)
except Exception:
    collection = chroma_client.create_collection(name=COLLECTION_NAME, embedding_function=embedding_fn)

print(f"[info] Chroma collection '{COLLECTION_NAME}' siap digunakan di {CHROMA_PERSIST_DIR}")

# =========================================================
# GLOBAL CONVERSATION MEMORY
# =========================================================
conversation_history = []
MAX_HISTORY = 8  # Simpan 5 percakapan terakhir

# =========================================================
# Helper Functions
# =========================================================
def clean_markdown_code_block(text: str) -> str:
    """Hapus blok ``` dari hasil model"""
    if not isinstance(text, str):
        return str(text)
    return re.sub(r"```[a-zA-Z]*\n(.*?)\n```", r"\1", text, flags=re.DOTALL).strip()


def ollama_generate(prompt: str) -> str:
    """Panggil API Ollama lokal"""
    payload = {
        "model": OLLAMA_MODEL,
        "prompt": prompt,
        "stream": False,
        "temperature": 0.0,
        "max_tokens": 512
    }
    try:
        r = requests.post(OLLAMA_API_URL, json=payload, timeout=120)
        r.raise_for_status()
        data = r.json()
        return data.get("response") or data.get("text") or str(data)
    except Exception as e:
        raise Exception(f"Ollama error: {e}")


def ingest_text_file(file_path: str):
    """Membaca file .txt dan menambahkannya ke Chroma"""
    if not os.path.exists(file_path):
        print(f"[warn] File {file_path} tidak ditemukan, lewati otomatis ingest.")
        return

    with open(file_path, "r", encoding="utf-8") as f:
        text = f.read().strip()

    if not text:
        print("[warn] File kosong, tidak ada data untuk diingest.")
        return

    splitter = RecursiveCharacterTextSplitter(chunk_size=500, chunk_overlap=50)
    chunks = splitter.split_text(text)
    ids = [f"{os.path.basename(file_path)}_{i}" for i in range(len(chunks))]
    metadatas = [{"filename": os.path.basename(file_path), "source": "datafile"} for _ in range(len(chunks))]

    collection.add(documents=chunks, ids=ids, metadatas=metadatas)
    try:
        chroma_client.persist()
    except Exception:
        pass

    print(f"[info] Berhasil ingest {len(chunks)} potongan teks dari {file_path}")


# =========================================================
# Model Schemas
# =========================================================
class QueryRequest(BaseModel):
    text: str
    top_k: Optional[int] = TOP_K


# =========================================================
# Endpoint - Ingest File
# =========================================================
@app.post("/ingest-file/")
async def ingest_file(file: UploadFile = File(...)):
    """Upload file .txt baru untuk diingest ke Chroma"""
    try:
        content = await file.read()
        text = content.decode("utf-8", errors="ignore")
        splitter = RecursiveCharacterTextSplitter(chunk_size=500, chunk_overlap=50)
        chunks = splitter.split_text(text)

        ids = [f"{file.filename}_{i}" for i in range(len(chunks))]
        metadatas = [{"filename": file.filename, "source": "upload"} for _ in range(len(chunks))]

        collection.add(documents=chunks, ids=ids, metadatas=metadatas)
        chroma_client.persist()

        return {"message": f"File {file.filename} berhasil diingest ke ChromaDB", "chunks": len(chunks)}
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


# =========================================================
# Endpoint - Query RAG (dengan global conversation memory)
# =========================================================
@app.post("/query-rag/")
async def query_rag(q: QueryRequest):
    user_text = q.text
    top_k = q.top_k or TOP_K

    # Simpan pertanyaan user ke history
    conversation_history.append({"role": "user", "content": user_text})
    if len(conversation_history) > MAX_HISTORY * 2:
        del conversation_history[0]

    # Ambil konteks dari dokumen
    try:
        results = collection.query(
            query_texts=[user_text],
            n_results=top_k,
            include=["documents", "metadatas", "distances"]
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Chroma query error: {e}")

    docs = results.get("documents", [[]])[0]
    metas = results.get("metadatas", [[]])[0]

    context_parts = []
    for i, doc in enumerate(docs):
        snippet = doc[:1000] + ("..." if len(doc) > 1000 else "")
        meta = metas[i] if i < len(metas) else {}
        context_parts.append(f"- Sumber: {meta.get('filename', 'unknown')}\n{snippet}\n")

    context_block = "\n".join(context_parts) or "(Tidak ada konteks relevan ditemukan.)"
    if len(context_block) > MAX_PROMPT_CHARS:
        context_block = context_block[:MAX_PROMPT_CHARS] + "\n...(truncated)"

    # Gabungkan history percakapan sebelumnya
    history_text = "\n".join([f"{m['role'].capitalize()}: {m['content']}" for m in conversation_history[-MAX_HISTORY*2:]])

    prompt = f"""
Kamu adalah asisten AI untuk Civitas Universitas Padjadjaran (LIVE Unpad).
Gunakan konteks dokumen dan riwayat percakapan untuk menjawab pertanyaan pengguna secara profesional, jelas, dan relevan.

=== Riwayat Percakapan ===
{history_text}

=== Konteks Dokumen ===
{context_block}

Pertanyaan Terbaru:
\"\"\"{user_text}\"\"\"

Jawab dalam bahasa Indonesia yang sopan dan natural.
"""

    # Panggil Ollama
    try:
        answer = ollama_generate(prompt)
        final_answer = clean_markdown_code_block(answer)
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Ollama error: {e}")

    # Simpan jawaban ke history
    conversation_history.append({"role": "assistant", "content": final_answer})

    return {
        "question": user_text,
        "retrieved_count": len(docs),
        "answer": final_answer,
        "history_count": len(conversation_history)
    }


# =========================================================
# Health Check
# =========================================================
@app.get("/health")
async def health():
    try:
        count = collection.count()
    except Exception:
        count = None
    return {"status": "ok", "collection_size": count}


# =========================================================
# Auto-ingest saat startup
# =========================================================
@app.on_event("startup")
async def startup_event():
    ingest_text_file(DATA_FILE)
    print("[startup] Auto-ingest selesai dan server siap digunakan.")
