# # api_server_rag.py
# import os
# import re
# import time
# from typing import List, Optional
# from fastapi import FastAPI, HTTPException, UploadFile, File, Form
# from langchain_text_splitters import RecursiveCharacterTextSplitter
# from pydantic import BaseModel
# from fastapi.responses import JSONResponse
# import requests
# import chromadb
# from chromadb.config import Settings
# from chromadb.utils import embedding_functions
# from supabase import create_client, Client
# from fastapi.middleware.cors import CORSMiddleware

# # =========================================================
# # 🔧 KONFIGURASI DASAR
# # =========================================================
# SUPABASE_URL = os.getenv("SUPABASE_URL", "")
# SUPABASE_KEY = os.getenv("SUPABASE_KEY", "")

# OLLAMA_API_URL = os.getenv("OLLAMA_API_URL", "http://localhost:11434/api/generate")
# OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "qwen2.5:7b-instruct")

# CHROMA_PERSIST_DIR = os.getenv("CHROMA_PERSIST_DIR", "chroma_db")
# EMBEDDING_MODEL_NAME = os.getenv("EMBEDDING_MODEL_NAME", "all-MiniLM-L6-v2")

# TOP_K = int(os.getenv("RAG_TOP_K", "3"))
# MAX_PROMPT_CHARS = int(os.getenv("MAX_PROMPT_CHARS", "2500"))

# # =========================================================
# # 🔗 SUPABASE CLIENT (jika digunakan)
# # =========================================================
# supabase: Optional[Client] = None
# if SUPABASE_URL and SUPABASE_KEY:
#     try:
#         supabase = create_client(SUPABASE_URL, SUPABASE_KEY)
#     except Exception as e:
#         print(f"⚠️ Tidak bisa konek ke Supabase: {e}")
#         supabase = None

# # =========================================================
# # ⚡ FASTAPI APP SETUP
# # =========================================================
# app = FastAPI(title="RAG API - Qwen + Chroma + Ollama")
# app.add_middleware(
#     CORSMiddleware,
#     allow_origins=["*"],
#     allow_credentials=True,
#     allow_methods=["*"],
#     allow_headers=["*"],
# )

# # =========================================================
# # 🧠 CHROMA SETUP
# # =========================================================
# # Simple new-style client (recommended for new/chrome installs)
# chroma_client = chromadb.Client(Settings(persist_directory=CHROMA_PERSIST_DIR))

# embedding_fn = embedding_functions.SentenceTransformerEmbeddingFunction(
#     model_name=EMBEDDING_MODEL_NAME
# )

# COLLECTION_NAME = "lms_documents"
# try:
#     collection = chroma_client.get_collection(name=COLLECTION_NAME, embedding_function=embedding_fn)
# except Exception:
#     collection = chroma_client.create_collection(name=COLLECTION_NAME, embedding_function=embedding_fn)

# # =========================================================
# # 🧩 HELPER FUNCTIONS
# # =========================================================
# def clean_markdown_code_block(response_text: str) -> str:
#     """Hilangkan blok markdown seperti ```text```."""
#     return re.sub(r"```[a-zA-Z]*\n(.*?)\n```", r"\1", response_text, flags=re.DOTALL).strip()

# def ollama_generate(prompt: str, max_tokens: int = 512, temperature: float = 0.0) -> str:
#     """Kirim prompt ke Ollama local API."""
#     payload = {
#         "model": OLLAMA_MODEL,
#         "prompt": prompt,
#         "max_tokens": max_tokens,
#         "temperature": temperature,
#         "stream": False
#     }
#     resp = requests.post(OLLAMA_API_URL, json=payload, timeout=120)
#     resp.raise_for_status()
#     data = resp.json()
#     # tangani beberapa variasi struktur response
#     if isinstance(data, dict):
#         for key in ("response", "text", "output", "results"):
#             if key in data:
#                 val = data[key]
#                 if isinstance(val, list) and len(val) > 0:
#                     first = val[0]
#                     for sub in ("content", "text"):
#                         if sub in first:
#                             return str(first[sub]).strip()
#                     return str(first).strip()
#                 return str(val).strip()
#     return str(data).strip()

# # =========================================================
# # 📦 MODELS
# # =========================================================
# class IngestDoc(BaseModel):
#     id: str
#     text: str
#     metadata: Optional[dict] = None

# class QueryRequest(BaseModel):
#     text: str
#     top_k: Optional[int] = TOP_K

# # =========================================================
# # 📥 INGEST ENDPOINTS
# # =========================================================
# @app.post("/ingest/")
# async def ingest_documents(docs: List[IngestDoc]):
#     """Tambah beberapa dokumen ke Chroma."""
#     if not docs:
#         raise HTTPException(status_code=400, detail="No documents provided")

#     ids = [d.id for d in docs]
#     documents = [d.text for d in docs]
#     metadatas = [d.metadata or {} for d in docs]

#     collection.add(documents=documents, ids=ids, metadatas=metadatas)
#     chroma_client.persist()
#     return {"status": "ok", "added": len(docs)}

# @app.post("/ingest-file/")
# async def ingest_file(file: UploadFile = File(...)):
#     try:
#         content = await file.read()
#         text = content.decode("utf-8")

#         # Potong teks jadi potongan kecil agar cocok untuk vektor DB
#         text_splitter = RecursiveCharacterTextSplitter(
#             chunk_size=500,
#             chunk_overlap=50
#         )
#         texts = text_splitter.split_text(text)

#         # Simpan ke koleksi Chroma
#         collection.add(
#             documents=texts,
#             ids=[f"doc_{i}" for i in range(len(texts))]
#         )

#         return JSONResponse(content={"message": "File berhasil diingest ke ChromaDB"})
#     except Exception as e:
#         return JSONResponse(status_code=500, content={"error": str(e)})

# # =========================================================
# # 💬 QUERY ENDPOINT (RAG)
# # =========================================================
# @app.post("/query-rag/")
# async def query_rag(q: QueryRequest):
#     """
#     Query RAG: ambil top_k dokumen dari Chroma, lalu minta Qwen menjawab berdasarkan konteks.
#     """
#     user_text = q.text
#     top_k = q.top_k or TOP_K

#     # 1️⃣ Ambil dokumen relevan dari Chroma
#     results = collection.query(
#         query_texts=[user_text],
#         n_results=top_k,
#         include=["documents", "metadatas", "distances"]
#     )

#     docs = results.get("documents", [[]])[0]
#     metas = results.get("metadatas", [[]])[0]

#     # 2️⃣ Buat blok konteks
#     context_parts = []
#     for i, doc in enumerate(docs):
#         snippet = doc[:1000] + ("..." if len(doc) > 1000 else "")
#         meta = metas[i] if i < len(metas) else {}
#         context_parts.append(f"- Sumber: {meta.get('filename', 'unknown')}\n{snippet}\n")

#     context_block = "\n".join(context_parts)
#     if len(context_block) > MAX_PROMPT_CHARS:
#         context_block = context_block[:MAX_PROMPT_CHARS] + "\n...(truncated)"

#     # 3️⃣ Susun prompt untuk Qwen
#     prompt = f"""
# Kamu adalah asisten cerdas untuk Civitas Unpad.
# Gunakan konteks berikut untuk menjawab pertanyaan pengguna dengan sopan dan akurat.

# Konteks dokumen:
# {context_block}

# Pertanyaan pengguna:
# \"\"\"{user_text}\"\"\"

# Jawab dalam bahasa Indonesia secara singkat, jelas, dan profesional.
# Jika informasi tidak ada di konteks, katakan bahwa informasinya tidak tersedia.
# """

#     # 4️⃣ Panggil Ollama (Qwen)
#     try:
#         raw_answer = ollama_generate(prompt)
#         final_answer = clean_markdown_code_block(raw_answer)
#     except Exception as e:
#         raise HTTPException(status_code=500, detail=f"Ollama error: {e}")

#     return {
#         "question": user_text,
#         "retrieved_count": len(docs),
#         "answer": final_answer
#     }

# # =========================================================
# # 🩺 HEALTH CHECK
# # =========================================================
# @app.get("/health")
# async def health():
#     return {"status": "ok", "collection_size": collection.count()}

#########INI IDBAWAH API SERVER RAG SEBELUM DIUBAH KE YANG ADA TXT LOAD READDER (TPI FILE INI UDH BISA RAG DI UI LMS) ###########
# api_server_rag.py
import os
import re
import time
import traceback
from typing import List, Optional
from fastapi import FastAPI, HTTPException, UploadFile, File
from langchain_text_splitters import RecursiveCharacterTextSplitter
from pydantic import BaseModel
from fastapi.responses import JSONResponse
import requests
import chromadb
from chromadb.config import Settings
from chromadb.utils import embedding_functions
from supabase import create_client, Client
from fastapi.middleware.cors import CORSMiddleware

# =========================================================
# CONFIG
# =========================================================
SUPABASE_URL = os.getenv("SUPABASE_URL", "https://gxowvjjwqqdlwgcezlds.supabase.co")
SUPABASE_KEY = os.getenv("SUPABASE_KEY", "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imd4b3d2amp3cXFkbHdnY2V6bGRzIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc2MDYzNzM3OCwiZXhwIjoyMDc2MjEzMzc4fQ.fsetcG5MY2wIABfxX5Ln6kXMAtJ7U9H4qJHBpP1ZxgA")

OLLAMA_API_URL = os.getenv("OLLAMA_API_URL", "http://localhost:11434/api/generate")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "qwen2.5:7b-instruct")

CHROMA_PERSIST_DIR = os.getenv("CHROMA_PERSIST_DIR", "chroma_db")
EMBEDDING_MODEL_NAME = os.getenv("EMBEDDING_MODEL_NAME", "all-MiniLM-L6-v2")

TOP_K = int(os.getenv("RAG_TOP_K", "6"))
MAX_PROMPT_CHARS = int(os.getenv("MAX_PROMPT_CHARS", "2500"))

# =========================================================
# Supabase (optional)
# =========================================================
supabase: Optional[Client] = None
if SUPABASE_URL and SUPABASE_KEY:
    try:
        supabase = create_client(SUPABASE_URL, SUPABASE_KEY)
    except Exception as e:
        print(f"[warn] cannot connect to supabase: {e}")
        supabase = None

# =========================================================
# FastAPI setup
# =========================================================
app = FastAPI(title="RAG API - Qwen + Chroma + Ollama")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", "*"],  # adjust if needed
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# =========================================================
# Chroma setup (new-style)
# =========================================================
try:
    chroma_client = chromadb.Client(Settings(persist_directory=CHROMA_PERSIST_DIR))
except Exception:
    # fallback to simple constructor for older/newer versions
    chroma_client = chromadb.Client()

embedding_fn = embedding_functions.SentenceTransformerEmbeddingFunction(
    model_name=EMBEDDING_MODEL_NAME
)

COLLECTION_NAME = "lms_documents"
try:
    collection = chroma_client.get_collection(name=COLLECTION_NAME, embedding_function=embedding_fn)
except Exception:
    collection = chroma_client.create_collection(name=COLLECTION_NAME, embedding_function=embedding_fn)

print(f"[info] Chroma collection '{COLLECTION_NAME}' ready (persist_dir={CHROMA_PERSIST_DIR})")

# =========================================================
# Helpers
# =========================================================
def clean_markdown_code_block(response_text: str) -> str:
    if not isinstance(response_text, str):
        return str(response_text)
    return re.sub(r"```[a-zA-Z]*\n(.*?)\n```", r"\1", response_text, flags=re.DOTALL).strip()

def ollama_generate(prompt: str, max_tokens: int = 512, temperature: float = 0.0) -> str:
    """Call local Ollama http API. Return text (best effort)."""
    payload = {
        "model": OLLAMA_MODEL,
        "prompt": prompt,
        "max_tokens": max_tokens,
        "temperature": temperature,
        "stream": False
    }
    try:
        resp = requests.post(OLLAMA_API_URL, json=payload, timeout=120)
        resp.raise_for_status()
    except Exception as e:
        raise Exception(f"Failed calling Ollama ({e})")

    # try to extract text from common shapes
    try:
        data = resp.json()
    except Exception:
        return resp.text

    # common keys: 'response', 'text', 'output', 'results'
    if isinstance(data, dict):
        # direct text fields
        for k in ("response", "text", "content"):
            if k in data and isinstance(data[k], str):
                return data[k].strip()
        # results or output might be lists/dicts
        for k in ("results", "output", "choices"):
            if k in data:
                val = data[k]
                if isinstance(val, list) and len(val) > 0:
                    first = val[0]
                    # nested keys
                    for sub in ("content", "text", "message", "response"):
                        if isinstance(first, dict) and sub in first:
                            return str(first[sub]).strip()
                    return str(first).strip()
        # fallback: stringified dict
        return str(data)
    # non-dict
    return str(data)

# =========================================================
# Pydantic Models
# =========================================================
class IngestDoc(BaseModel):
    id: str
    text: str
    metadata: Optional[dict] = None

class QueryRequest(BaseModel):
    text: str
    top_k: Optional[int] = TOP_K

# =========================================================
# Endpoints - ingest
# =========================================================
@app.post("/ingest/")
async def ingest_documents(docs: List[IngestDoc]):
    if not docs:
        raise HTTPException(status_code=400, detail="No documents provided")
    ids = [d.id for d in docs]
    documents = [d.text for d in docs]
    metadatas = [d.metadata or {} for d in docs]
    try:
        collection.add(documents=documents, ids=ids, metadatas=metadatas)
        chroma_client.persist()
        return {"status": "ok", "added": len(docs)}
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/ingest-file/")
async def ingest_file(file: UploadFile = File(...)):
    """
    Upload a plain .txt file via form-data (key: file).
    This will chunk the text and add to Chroma with metadata including filename.
    """
    try:
        content = await file.read()
        try:
            text = content.decode("utf-8")
        except Exception:
            text = content.decode("latin-1", errors="ignore")

        # chunk
        splitter = RecursiveCharacterTextSplitter(chunk_size=500, chunk_overlap=50)
        chunks = splitter.split_text(text)

        # prepare ids & metadatas
        ids = [f"{file.filename}_{i}" for i in range(len(chunks))]
        metadatas = [{"filename": file.filename, "source": "upload"} for _ in range(len(chunks))]

        # add
        collection.add(documents=chunks, ids=ids, metadatas=metadatas)
        # persist to disk
        try:
            chroma_client.persist()
        except Exception:
            # not all chroma client builds need explicit persist; ignore if fails
            pass

        return JSONResponse(content={"status": "ok", "message": f"File {file.filename} ingested", "chunks": len(chunks)})
    except Exception as e:
        traceback.print_exc()
        return JSONResponse(status_code=500, content={"error": str(e)})

# =========================================================
# Endpoint - query
# =========================================================
@app.post("/query-rag/")
async def query_rag(q: QueryRequest):
    user_text = q.text
    top_k = q.top_k or TOP_K

    try:
        # retrieve
        results = collection.query(
            query_texts=[user_text],
            n_results=top_k,
            include=["documents", "metadatas", "distances"]
        )
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Chroma query failed: {e}")

    # parse results safely
    docs = []
    metas = []
    try:
        docs = results.get("documents", [[]])[0]
        metas = results.get("metadatas", [[]])[0]
    except Exception:
        # fallback if different structure
        try:
            docs = results["documents"][0]
            metas = results.get("metadatas", [None])[0]
        except Exception:
            docs = []
            metas = []

    # prepare context
    context_parts = []
    for i, doc in enumerate(docs):
        snippet = (doc[:1000] + ("..." if len(doc) > 1000 else "")) if isinstance(doc, str) else str(doc)
        meta = metas[i] if i < len(metas) and metas else {}
        filename = meta.get("filename") if isinstance(meta, dict) else None
        context_parts.append(f"- Sumber: {filename or 'unknown'}\n{snippet}\n")

    context_block = "\n".join(context_parts).strip()
    if not context_block:
        context_block = "(Tidak ada konteks relevan ditemukan di database.)"

    if len(context_block) > MAX_PROMPT_CHARS:
        context_block = context_block[:MAX_PROMPT_CHARS] + "\n...(truncated)"

    prompt = f"""
Kamu adalah asisten cerdas untuk Civitas Unpad.
Gunakan konteks berikut untuk menjawab pertanyaan pengguna dengan sopan dan akurat.

Konteks dokumen:
{context_block}

Pertanyaan pengguna:
\"\"\"{user_text}\"\"\"

Jawab dalam bahasa Indonesia secara singkat, jelas, dan profesional.
Jika informasi tidak ada di konteks, jelaskan bahwa informasinya tidak tersedia.
"""

    # call Ollama
    try:
        raw_answer = ollama_generate(prompt)
        final_answer = clean_markdown_code_block(raw_answer)
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Ollama error: {e}")

    return {
        "question": user_text,
        "retrieved_count": len(docs),
        "answer": final_answer,
        "context_used": context_parts
    }

# =========================================================
# Health
# =========================================================
@app.get("/health")
async def health():
    try:
        size = collection.count()
    except Exception:
        size = None
    return {"status": "ok", "collection_size": size}
