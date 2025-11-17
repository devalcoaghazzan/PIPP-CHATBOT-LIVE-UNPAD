import os
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from supabase import create_client, Client
from dotenv import load_dotenv
from pydantic import BaseModel
import bcrypt

load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_API_KEY = os.getenv("SUPABASE_API_KEY")
# API_KEY = os.getenv("GEMINI_API_KEY") or "AIzaSyCeL3p26paYxTO6rZMMl6xyMH4S8mGLZps" # BARU TAMBAHAN UTK RAG

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

supabase: Client = create_client(SUPABASE_URL, SUPABASE_API_KEY)


def clean_intent(value: str) -> str:
    """Normalize intent key: strip, lowercase, remove surrounding spaces."""
    if not value:
        return ""
    # keep arrows "->" but remove spaces around them and overall whitespace
    v = value.strip()
    # replace any sequence of whitespace with nothing except preserve '->'
    # ensure canonical arrow without spaces
    v = v.replace("->", "->")  # no-op to show intent
    # remove spaces
    v = "".join(v.split())
    return v.lower()



class AdminLoginBody(BaseModel):
    username: str
    password: str


@app.post("/admin/login")
async def admin_login(body: AdminLoginBody):
    username = body.username.strip()
    password = body.password.strip()

    if not username or not password:
        return JSONResponse(
            status_code=400,
            content={"detail": "Username dan password wajib diisi."},
        )

    # Ambil user dari Supabase
    resp = (
        supabase.table("admin_users")
        .select("username, password_hash")
        .eq("username", username)
        .execute()
    )

    rows = resp.data or []
    if not rows:
        # username tidak ditemukan
        return JSONResponse(
            status_code=401,
            content={"detail": "Username atau password salah."},
        )

    admin = rows[0]
    stored_hash = (admin.get("password_hash") or "").encode("utf-8")

    # ✅ Cek password yang diketik user dengan hash di database
    if not bcrypt.checkpw(password.encode("utf-8"), stored_hash):
        return JSONResponse(
            status_code=401,
            content={"detail": "Username atau password salah."},
        )

    # kalau lolos cek bcrypt → sukses login
    return {"ok": True}









@app.get("/data")
async def get_data():
    # Ambil semua data dari tabel questions
    questions_response = supabase.table("questions").select(
        "question,intent,parent_intent"
    ).execute()
    questions = questions_response.data or []

    # Ambil semua response dari intent_responses (ambil semua, lalu match di server)
    responses_response = supabase.table("intent_responses").select("intent,response").execute()
    responses = responses_response.data or []

    # Mapping intent (cleaned) -> response
    intent_to_response = {}
    print("\n📦 Raw data dari intent_responses:")
    for r in responses:
        raw_intent = (r.get("intent") or "")
        resp = r.get("response") or ""
        cleaned = clean_intent(raw_intent)
        intent_to_response[cleaned] = resp
        print(f"  '{raw_intent}' -> cleaned: '{cleaned}'")

    combined = []
    for q in questions:
        raw_intent = q.get("intent") or ""
        raw_parent = q.get("parent_intent") or ""
        # create cleaned parts
        intent_clean = clean_intent(raw_intent)
        parent_clean = clean_intent(raw_parent)

        if intent_clean and parent_clean:
            chosen_intent_raw = f"{raw_parent}->{raw_intent}"
            chosen_clean = f"{parent_clean}->{intent_clean}"
        else:
            chosen_intent_raw = raw_intent or raw_parent
            chosen_clean = intent_clean or parent_clean

        response_text = None
        debug_note = None

        # 1) exact match on cleaned chosen
        if chosen_clean and chosen_clean in intent_to_response:
            response_text = intent_to_response[chosen_clean]
            debug_note = "exact chosen"
        else:
            # 2) fallback: find any key that endswith '->child' (matching child)
            if intent_clean:
                suffix = f"->{intent_clean}"
                for k, v in intent_to_response.items():
                    if k.endswith(suffix):
                        response_text = v
                        debug_note = f"matched by suffix '{suffix}' from key '{k}'"
                        break

            # 3) fallback: find any key that equals child only or endswith child (without arrow)
            if response_text is None and intent_clean:
                for k, v in intent_to_response.items():
                    if k == intent_clean or k.endswith(intent_clean):
                        response_text = v
                        debug_note = f"matched by child-only '{intent_clean}' from key '{k}'"
                        break

            # 4) fallback: if parent exists, try match parent->* (any child) — keep last resort
            if response_text is None and parent_clean:
                prefix = f"{parent_clean}->"
                for k, v in intent_to_response.items():
                    if k.startswith(prefix):
                        response_text = v
                        debug_note = f"matched by parent prefix '{prefix}' from key '{k}'"
                        break

        if response_text is None:
            response_text = "⚠️ No response found."
            print(f"❌ No response for: { (raw_parent + '->' + raw_intent) if raw_parent else raw_intent } (cleaned: '{chosen_clean}')")
        else:
            print(f"✅ Matched: {(raw_parent + '->' + raw_intent) if raw_parent else raw_intent}  <-- ({debug_note})")

        combined.append({
            "question": str(q.get("question") or ""),
            "intent": raw_intent,
            "parent_intent": raw_parent,
            "response": response_text
        })

    return JSONResponse(content=combined)


@app.put("/update")
async def update_data(request: Request):
    body = await request.json()
    intent = (body.get("intent") or "").strip()
    parent_intent = (body.get("parent_intent") or "").strip()
    question_text = body.get("question", "")
    response_text = body.get("response", "")

    if not intent:
        return JSONResponse(content={"error": "Intent is required"}, status_code=400)

    # Update questions table
    query = supabase.table("questions").update({"question": question_text})
    if parent_intent:
        query = query.eq("intent", intent).eq("parent_intent", parent_intent)
    else:
        query = query.eq("intent", intent)
    q_res = query.execute()
    print("Update questions result:", q_res)

    # Update intent_responses: try exact parent->intent, else try intent-only
    full_intent_key = f"{parent_intent}->{intent}" if parent_intent else intent
    update_resp = supabase.table("intent_responses").update(
        {"response": response_text}
    ).eq("intent", full_intent_key).execute()

    # Jika tidak ada row terupdate, coba update dengan intent-only
    if not update_resp.data:
        print(f"⚠️ No row updated for exact key '{full_intent_key}', trying intent-only '{intent}'")
        update_resp2 = supabase.table("intent_responses").update(
            {"response": response_text}
        ).eq("intent", intent).execute()
        print("Fallback update result:", update_resp2)
    else:
        print("Updated intent_responses for:", full_intent_key)

    return {"status": "updated", "intent": full_intent_key}


@app.post("/add")
async def add_data(request: Request):
    body = await request.json()
    intent = body.get("intent")
    parent_intent = body.get("parent_intent")
    question = body.get("question")
    response = body.get("response")

    if not intent:
        return JSONResponse(content={"error": "Intent diperlukan"}, status_code=400)

    alias = None
    if parent_intent:
        existing = supabase.table("questions").select("alias").eq("parent_intent", parent_intent).limit(1).execute()
        if existing.data:
            alias = existing.data[0]["alias"]
        else:
            alias = parent_intent.replace("_", " ").title()

    supabase.table("questions").insert([{
        "intent": intent,
        "parent_intent": parent_intent,
        "question": question,
        "alias": alias
    }]).execute()

    full_intent_key = f"{parent_intent}->{intent}" if parent_intent else intent
    supabase.table("intent_responses").insert([{
        "intent": full_intent_key,
        "response": response
    }]).execute()

    print(f"✅ Added new intent: {full_intent_key}")
    return {"status": "success", "intent": full_intent_key}


@app.delete("/delete")
async def delete_intent(request: Request):
    body = await request.json()
    intent = body.get("intent")
    if not intent:
        return JSONResponse(content={"error": "Intent is required"}, status_code=400)

    supabase.table("intent_responses").delete().eq("intent", intent).execute()

    if "->" in intent:
        parent, child = intent.split("->", 1)
        supabase.table("questions").delete().eq("intent", child).eq("parent_intent", parent).execute()
    else:
        supabase.table("questions").delete().eq("intent", intent).execute()

    print(f"🗑 Deleted intent: {intent}")
    return {"status": "deleted", "intent": intent}
