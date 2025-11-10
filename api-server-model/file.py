from fastapi import FastAPI
from pydantic import BaseModel
from fastapi.middleware.cors import CORSMiddleware
from supabase import create_client, Client
import chromadb
from chromadb.utils import embedding_functions
import subprocess
import json
import os

# Konfigurasi Supabase
SUPABASE_URL = "https://gxowvjjwqqdlwgcezlds.supabase.co"
SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imd4b3d2amp3cXFkbHdnY2V6bGRzIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc2MDYzNzM3OCwiZXhwIjoyMDc2MjEzMzc4fQ.fsetcG5MY2wIABfxX5Ln6kXMAtJ7U9H4qJHBpP1ZxgA"

supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)

# FastAPI
app = FastAPI(title="RAG Chatbot with Qwen2.5:7B and ChromaDB")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- CHROMA DB SETUP ---
chroma_client = chromadb.Client()
embedding_func = embedding_functions.DefaultEmbeddingFunction()

collection = chroma_client.get_or_create_collection(
    name="chat_knowledge",
    embedding_function=embedding_func
)


# --- MODEL OLLAMA ---
OLLAMA_MODEL = "qwen2.5:7b-instruct"


# --- DATA INPUT ---
class ChatInput(BaseModel):
    question: str


# --- FUNGSI UTILITAS ---

def run_ollama(prompt: str) -> str:
    """Menjalankan Ollama lokal dan mengembalikan output teks."""
    try:
        result = subprocess.run(
            ["ollama", "run", OLLAMA_MODEL, prompt],
            capture_output=True,
            text=True
        )
        return result.stdout.strip()
    except Exception as e:
        return f"[Error Ollama] {str(e)}"


def get_supabase_context(limit: int = 10):
    """Ambil data referensi dari Supabase (misalnya tabel intent_responses)."""
    response = supabase.table("intent_responses").select("*").limit(limit).execute()
    if response.data:
        return [item["response"] for item in response.data]
    return []


def build_rag_context(query: str, top_k: int = 3):
    """Cari konteks dari ChromaDB yang paling relevan untuk query."""
    results = collection.query(
        query_texts=[query],
        n_results=top_k
    )
    return results.get("documents", [[]])[0]


# --- ENDPOINT UNTUK UPDATE DATABASE KE CHROMA ---
@app.post("/update-chroma/")
async def update_chroma():
    """Sinkronisasi data Supabase ke ChromaDB untuk digunakan dalam RAG."""
    responses = get_supabase_context(limit=50)
    if not responses:
        return {"status": "no_data_found"}

    # Tambahkan ke Chroma
    for i, text in enumerate(responses):
        collection.add(
            documents=[text],
            ids=[f"doc_{i}"]
        )

    return {"status": "success", "total_added": len(responses)}


# --- ENDPOINT CHAT RAG ---
@app.post("/rag-chat/")
async def rag_chat(input_data: ChatInput):
    question = input_data.question

    # Ambil konteks dari ChromaDB
    context_docs = build_rag_context(question, top_k=3)
    context_text = "\n".join(context_docs)

    # Buat prompt RAG
    prompt = f"""
    Kamu adalah asisten pintar berbasis sistem RAG.
    Gunakan konteks di bawah ini untuk menjawab pertanyaan pengguna seakurat mungkin.

    === KONTEN REFERENSI ===
    {context_text}

    === PERTANYAAN ===
    {question}

    === JAWABAN ===
    """

    # Dapatkan hasil dari Qwen (via Ollama)
    answer = run_ollama(prompt)

    return {
        "question": question,
        "context_used": context_docs,
        "answer": answer
    }


@app.get("/")
async def home():
    return {"message": "✅ Qwen2.5:7B RAG API with ChromaDB & Supabase is running!"}
