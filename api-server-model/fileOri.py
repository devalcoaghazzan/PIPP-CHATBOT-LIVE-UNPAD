from fastapi import FastAPI
from pydantic import BaseModel
from transformers import BertTokenizer, BertForSequenceClassification
import torch
import google.generativeai as genai
import os
from supabase import create_client, Client
import re
from fastapi.middleware.cors import CORSMiddleware

# Konfigurasi API
GEMINI_API_KEY = "AIzaSyCeL3p26paYxTO6rZMMl6xyMH4S8mGLZps"
SUPABASE_URL = "https://gxowvjjwqqdlwgcezlds.supabase.co"
SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imd4b3d2amp3cXFkbHdnY2V6bGRzIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc2MDYzNzM3OCwiZXhwIjoyMDc2MjEzMzc4fQ.fsetcG5MY2wIABfxX5Ln6kXMAtJ7U9H4qJHBpP1ZxgA"

CONFIDENCE_THRESHOLD = 0.55

intent_labels = ['add_aktivitas->add_aktivitas',
                 'add_aktivitas->add_aktivitas_assignment',
                 'add_aktivitas->add_aktivitas_chat',
                 'add_aktivitas->add_aktivitas_choice',
                 'add_aktivitas->add_aktivitas_feedback',
                 'add_aktivitas->add_aktivitas_forum',
                 'add_aktivitas->add_aktivitas_glossary',
                 'add_aktivitas->add_aktivitas_h5p',
                 'add_aktivitas->add_aktivitas_lesson',
                 'add_aktivitas->add_aktivitas_wiki',
                 'add_quiz->add_quiz',
                 'add_quiz->add_quiz_essay',
                 'add_quiz->add_quiz_fillblank',
                 'add_quiz->add_quiz_import',
                 'add_quiz->add_quiz_matching',
                 'add_quiz->add_quiz_mc',
                 'add_quiz->add_quiz_truefalse',
                 'add_quiz_mc->add_quiz_mc_1',
                 'add_quiz_mc->add_quiz_mc_gt1',
                 'add_resource->add_resource',
                 'add_resource->add_resource_buku',
                 'add_resource->add_resource_file',
                 'add_resource->add_resource_folder',
                 'add_resource->add_resource_label',
                 'add_resource->add_resource_page',
                 'add_resource->add_resource_url',
                 'backup_and_restore->backup_and_restore',
                 'course->course_clarif_role',
                 'course->dosen',
                 'course->mahasiswa',
                 'enroll->enroll',
                 'enroll->enroll_clarif_role_dosen_enrollmhs',
                 'enroll->enroll_clarif_role_dosen_enrollself',
                 'gradebook->gradebook',
                 'gradebook->gradebook_addkategori',
                 'gradebook->gradebook_addskala',
                 'gradebook->gradebook_aktivitas',
                 'gradebook->gradebook_bobotnilai',
                 'gradebook->gradebook_hurufmutu',
                 'gradebook->gradebook_pendahuluan',
                 'gradebook->gradebook_rubrik',
                 'integrate_panopto->integrate_panopto',
                 'integrate_panopto->integrate_panopto_addblock',
                 'integrate_panopto->integrate_panopto_addkontenvideo',
                 'integrate_panopto->integrate_panopto_download',
                 'integrate_panopto->integrate_panopto_editvideo',
                 'integrate_panopto->integrate_panopto_recordvideo',
                 'integrate_panopto->integrate_panopto_sharevideo',
                 'integrate_panopto->integrate_panopto_statisticcheck',
                 'integrate_panopto->integrate_panopto_uploadvideo',
                 'login->login',
                 'login->account_not_found',
                 'login->login_ever',
                 'login->login_first',
                 'login->login_timeout']


# Inisialisasi Supabase Client
supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)

# Konfigurasi Gemini AI
genai.configure(api_key=GEMINI_API_KEY)

# Konfigurasi FastAPI
app = FastAPI()

# Middleware CORS untuk koneksi dengan frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Load Model IndoBERT
model = BertForSequenceClassification.from_pretrained(
    "model/indobert_intent_model")
tokenizer = BertTokenizer.from_pretrained("model/indobert_tokenizer")

device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
model.to(device)
model.eval()

print("✅ Model berhasil dimuat ulang!")

# Kelas untuk input JSON


class TextInput(BaseModel):
    text: str

# Fungsi untuk mengambil respons dari Supabase


def get_response_from_supabase(intent: str):
    response = (
        supabase
        .table("intent_responses")
        .select("response")
        .filter("intent", "eq", intent)  # force literal string match
        .execute()
    )
    if response.data:
        return response.data[0]["response"]
    return "Maaf, saya tidak mengerti pertanyaan Anda."

# Fungsi untuk memperbaiki jawaban dengan Gemini


def clean_markdown_code_block(response_text):
    # Hapus triple backticks dengan bahasa (```markdown) dan triple backticks akhir
    return re.sub(r"```[a-zA-Z]*\n(.*?)\n```", r"\1", response_text, flags=re.DOTALL).strip()


def generate_final_response(base_response):
    model = genai.GenerativeModel("gemini-2.5-flash")

    prompt = f"""
    Ubah teks berikut agar lebih natural dan mudah dimengerti tanpa mengubah maknanya, dalam kode markdown utuh.
    Hanya berikan jawaban yang lebih baik dalam format markdown:

    "{base_response}"
    """

    response = model.generate_content(prompt)

    # Bersihkan ```markdown agar tidak muncul di frontend
    return clean_markdown_code_block(response.text.strip())


@app.post("/predict-intent/")
async def predict_intent(input_data: TextInput):
    CONFIDENCE_THRESHOLD = 0.65

    # Helper: Cek apakah pertanyaan sudah ada di database
    def is_question_known(text: str) -> bool:
        res = supabase.table("questions").select(
            "question").ilike("question", f"%{text}%").execute()
        return len(res.data) > 0

    # Tokenisasi input user
    inputs = tokenizer(input_data.text, truncation=True,
                       padding=True, return_tensors="pt").to(device)

    # Prediksi intent
    with torch.no_grad():
        outputs = model(**inputs)
        predictions = torch.argmax(outputs.logits, dim=1)
        probabilities = torch.nn.functional.softmax(outputs.logits, dim=1)
        confidence_score = probabilities.max().item()

    # Intent hasil prediksi
    predicted_intent = intent_labels[predictions.item()]

    # Cek apakah pertanyaan ini pernah ada di database
    known_question = is_question_known(input_data.text)

    # Ambil response default dari Supabase
    original_response = get_response_from_supabase(predicted_intent)

    # Tentukan response final berdasarkan confidence dan apakah pertanyaan baru
    if not known_question and confidence_score < CONFIDENCE_THRESHOLD:
        # Kasus fallback → prediksi tidak yakin dan pertanyaan baru
        final_response = original_response  # langsung pakai response tabel
        print(
            f"⚠️ Pertanyaan baru & confidence rendah (fallback). Intent: {predicted_intent}, Confidence: {confidence_score:.4f}")
    else:
        # Model yakin atau pertanyaan pernah ada → perbaiki dengan Gemini
        final_response = generate_final_response(original_response)

    # Log
    print("📥 Input:", input_data.text)
    print("🧠 Intent:", predicted_intent)
    print("📊 Confidence:", confidence_score)
    print("🔁 Fallback:", not known_question and confidence_score <
          CONFIDENCE_THRESHOLD)

    return {
        "text": input_data.text,
        "predicted_intent": predicted_intent,
        "confidence": confidence_score,
        "original_response": original_response,
        "final_response": final_response
    }

