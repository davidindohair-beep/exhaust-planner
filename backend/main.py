import os
from contextlib import asynccontextmanager
from datetime import datetime

from fastapi import Depends, FastAPI, WebSocket, WebSocketDisconnect, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel
from typing import Optional
from sqlalchemy import select, func, delete
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload
from pathlib import Path

from database import get_db, init_db, engine, INITIAL_EQUIPMENT, INITIAL_PLANTS, INITIAL_FLOW, DATA_DIR
from models import Equipment, Plant, Task, FlowStep, Alat, OpnameSesi, OpnameItem, Belanja, Transaksi, User
from auth import get_current_user, get_current_user_optional, hash_password, create_access_token, verify_password
from websocket_manager import manager


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    # Seed default admin user
    from database import async_session
    async with async_session() as session:
        result = await session.execute(select(User).limit(1))
        if not result.scalars().first():
            session.add(User(
                username="admin",
                password_hash=hash_password("admin123"),
                nama="Administrator",
                role="admin",
                created_at=datetime.now().strftime("%Y-%m-%d %H:%M"),
            ))
            await session.commit()
    yield
    await engine.dispose()


app = FastAPI(title="Knalpot Production Planner API", lifespan=lifespan)

ALLOWED_ORIGINS = os.getenv("CORS_ORIGINS", "http://localhost:3000").split(",")

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ============ PYDANTIC SCHEMAS ============


class AlatCreate(BaseModel):
    nama: str
    kategori: str
    jumlah: int = 1
    kondisi: str = "Baik"
    lokasi: str = ""
    catatan: str = ""
    tanggal_beli: Optional[str] = None
    kode_alat: str = ""
    merk: str = ""
    model: str = ""
    foto: Optional[str] = None
    pemilik: str = ""


class AlatUpdate(BaseModel):
    nama: Optional[str] = None
    kategori: Optional[str] = None
    jumlah: Optional[int] = None
    kondisi: Optional[str] = None
    lokasi: Optional[str] = None
    catatan: Optional[str] = None
    tanggal_beli: Optional[str] = None
    kode_alat: Optional[str] = None
    merk: Optional[str] = None
    model: Optional[str] = None
    foto: Optional[str] = None
    pemilik: Optional[str] = None


class OpnameCek(BaseModel):
    jumlah_fisik: int
    kondisi_aktual: str = "Baik"
    catatan: str = ""


class BelanjaCreate(BaseModel):
    nama: str
    kategori: str = "Mesin"
    jumlah: int = 1
    prioritas: str = "Normal"
    estimasi_harga: int = 0
    catatan: str = ""


class BelanjaUpdate(BaseModel):
    nama: Optional[str] = None
    kategori: Optional[str] = None
    jumlah: Optional[int] = None
    prioritas: Optional[str] = None
    estimasi_harga: Optional[int] = None
    catatan: Optional[str] = None


class TransaksiCreate(BaseModel):
    tipe: str  # "masuk" or "keluar"
    jumlah: int
    sumber: str = ""
    keterangan: str = ""
    kategori: str = ""
    tanggal: Optional[str] = None


class AuthLogin(BaseModel):
    username: str
    password: str


class AuthRegister(BaseModel):
    username: str
    password: str
    nama: str = ""


# ============ AUTH ROUTES ============


@app.post("/api/auth/register")
async def register(data: AuthRegister, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    if current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Hanya admin yang bisa mendaftarkan user baru")
    existing = await db.execute(select(User).where(User.username == data.username))
    if existing.scalars().first():
        raise HTTPException(status_code=400, detail="Username sudah dipakai")
    user = User(
        username=data.username,
        password_hash=hash_password(data.password),
        nama=data.nama,
        role="user",
        created_at=datetime.now().strftime("%Y-%m-%d %H:%M"),
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)
    return {"id": user.id, "username": user.username, "nama": user.nama, "role": user.role}


@app.post("/api/auth/login")
async def login(data: AuthLogin, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(User).where(User.username == data.username))
    user = result.scalars().first()
    if not user or not verify_password(data.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Username atau password salah")
    token = create_access_token({"sub": str(user.id), "username": user.username, "role": user.role})
    return {"access_token": token, "token_type": "bearer", "user": {"id": user.id, "username": user.username, "nama": user.nama, "role": user.role}}


@app.get("/api/auth/me")
async def get_me(current_user: User = Depends(get_current_user)):
    return {"id": current_user.id, "username": current_user.username, "nama": current_user.nama, "role": current_user.role}


# ============ WEBSOCKET ============


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(websocket)


# ============ FILE UPLOAD ============


UPLOADS_DIR = DATA_DIR / "uploads"
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)

ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".gif"}


@app.post("/api/upload")
async def upload_file(file: UploadFile = File(...), current_user: User = Depends(get_current_user)):
    ext = Path(file.filename).suffix.lower() if file.filename else ""
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=400, detail=f"Tipe file tidak diizinkan. Gunakan: {', '.join(ALLOWED_EXTENSIONS)}")
    import uuid
    filename = f"{uuid.uuid4().hex}{ext}"
    filepath = UPLOADS_DIR / filename
    content = await file.read()
    with open(filepath, "wb") as f:
        f.write(content)
    return {"filename": filename, "url": f"/api/uploads/{filename}"}


@app.get("/api/uploads/{filename}")
async def serve_upload(filename: str):
    filepath = UPLOADS_DIR / filename
    if not filepath.exists() or not filepath.is_file():
        raise HTTPException(status_code=404, detail="File tidak ditemukan")
    return FileResponse(filepath)


# ============ PLANNER ROUTES ============


@app.get("/")
async def root():
    return {"message": "Knalpot Production Planner API", "version": "2.0.0"}


@app.get("/api/data")
async def get_all_data(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    equip_result = await db.execute(select(Equipment).order_by(Equipment.id))
    equipment = [{"id": e.id, "name": e.name, "desc": e.desc, "checked": e.checked, "priority": e.priority} for e in equip_result.scalars().all()]

    plant_result = await db.execute(select(Plant).options(selectinload(Plant.tasks)).order_by(Plant.id))
    plants = []
    for p in plant_result.scalars().all():
        plants.append({
            "id": p.id, "name": p.name, "icon": p.icon,
            "tasks": [{"id": t.id, "text": t.text, "done": t.done} for t in sorted(p.tasks, key=lambda x: x.id)]
        })

    flow_result = await db.execute(select(FlowStep).order_by(FlowStep.id))
    flow = [{"step": f.step, "title": f.title, "desc": f.desc} for f in flow_result.scalars().all()]

    return {"equipment": equipment, "plants": plants, "flow": flow}


@app.get("/api/stats")
async def get_stats(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    equip_result = await db.execute(select(Equipment))
    equipment = equip_result.scalars().all()
    equip_done = sum(1 for e in equipment if e.checked)
    equip_total = len(equipment)

    task_result = await db.execute(select(Task))
    tasks = task_result.scalars().all()
    tasks_done = sum(1 for t in tasks if t.done)
    tasks_total = len(tasks)

    total_items = equip_total + tasks_total
    total_done = equip_done + tasks_done
    return {
        "overall_progress": round(total_done / total_items * 100) if total_items else 0,
        "equipment_progress": round(equip_done / equip_total * 100) if equip_total else 0,
        "plant_progress": round(tasks_done / tasks_total * 100) if tasks_total else 0,
        "equipment_done": equip_done,
        "equipment_total": equip_total,
        "tasks_done": tasks_done,
        "tasks_total": tasks_total,
        "total_done": total_done,
        "total_items": total_items,
    }


@app.get("/api/equipment")
async def get_equipment(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(Equipment).order_by(Equipment.id))
    return [{"id": e.id, "name": e.name, "desc": e.desc, "checked": e.checked, "priority": e.priority} for e in result.scalars().all()]


@app.patch("/api/equipment/{equip_id}/toggle")
async def toggle_equipment(equip_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(Equipment).where(Equipment.id == equip_id))
    e = result.scalars().first()
    if not e:
        raise HTTPException(status_code=404, detail="Not found")
    e.checked = not e.checked
    await db.commit()
    await db.refresh(e)
    await manager.broadcast({"type": "update", "resource": "planner"})
    return {"id": e.id, "name": e.name, "desc": e.desc, "checked": e.checked, "priority": e.priority}


@app.get("/api/plants")
async def get_plants(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(Plant).options(selectinload(Plant.tasks)).order_by(Plant.id))
    plants = []
    for p in result.scalars().all():
        plants.append({
            "id": p.id, "name": p.name, "icon": p.icon,
            "tasks": [{"id": t.id, "text": t.text, "done": t.done} for t in sorted(p.tasks, key=lambda x: x.id)]
        })
    return plants


@app.patch("/api/plants/{plant_id}/tasks/{task_id}/toggle")
async def toggle_task(plant_id: int, task_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(Task).where(Task.id == task_id, Task.plant_id == plant_id))
    t = result.scalars().first()
    if not t:
        raise HTTPException(status_code=404, detail="Not found")
    t.done = not t.done
    await db.commit()
    await db.refresh(t)
    await manager.broadcast({"type": "update", "resource": "planner"})
    return {"id": t.id, "text": t.text, "done": t.done}


@app.get("/api/flow")
async def get_flow(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(FlowStep).order_by(FlowStep.id))
    return [{"step": f.step, "title": f.title, "desc": f.desc} for f in result.scalars().all()]


@app.post("/api/reset")
async def reset_data(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    # Delete existing planner data
    await db.execute(delete(Task))
    await db.execute(delete(Plant))
    await db.execute(delete(Equipment))
    await db.execute(delete(FlowStep))
    await db.flush()

    # Re-seed
    for e in INITIAL_EQUIPMENT:
        db.add(Equipment(**e))
    for p in INITIAL_PLANTS:
        plant = Plant(id=p["id"], name=p["name"], icon=p["icon"])
        db.add(plant)
        await db.flush()
        for t in p["tasks"]:
            db.add(Task(id=t["id"], plant_id=p["id"], text=t["text"], done=False))
    for f in INITIAL_FLOW:
        db.add(FlowStep(step=f["step"], title=f["title"], desc=f["desc"]))
    await db.commit()
    await manager.broadcast({"type": "update", "resource": "planner"})
    return {"message": "Reset successful"}


# ============ INVENTARIS ALAT ============


def alat_to_dict(a: Alat) -> dict:
    return {
        "id": a.id, "nama": a.nama, "kategori": a.kategori, "jumlah": a.jumlah,
        "kondisi": a.kondisi, "lokasi": a.lokasi, "catatan": a.catatan,
        "tanggal_beli": a.tanggal_beli, "kode_alat": a.kode_alat,
        "merk": a.merk, "model": a.model, "foto": a.foto,
        "pemilik": a.pemilik or "",
    }


@app.get("/api/inventaris")
async def get_inventaris(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(Alat).order_by(Alat.id))
    return [alat_to_dict(a) for a in result.scalars().all()]


@app.get("/api/inventaris/stats")
async def get_inventaris_stats(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(Alat))
    items = result.scalars().all()
    total = len(items)
    total_unit = sum(a.jumlah for a in items)
    baik = sum(1 for a in items if a.kondisi == "Baik")
    perlu_service = sum(1 for a in items if a.kondisi == "Perlu Service")
    rusak = sum(1 for a in items if a.kondisi == "Rusak")
    kategori_count: dict[str, int] = {}
    for a in items:
        kategori_count[a.kategori] = kategori_count.get(a.kategori, 0) + 1
    return {
        "total_alat": total, "total_unit": total_unit,
        "baik": baik, "perlu_service": perlu_service, "rusak": rusak,
        "per_kategori": kategori_count,
    }


@app.post("/api/inventaris")
async def add_alat(data_alat: AlatCreate, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    alat = Alat(
        nama=data_alat.nama, kategori=data_alat.kategori, jumlah=data_alat.jumlah,
        kondisi=data_alat.kondisi, lokasi=data_alat.lokasi, catatan=data_alat.catatan,
        tanggal_beli=data_alat.tanggal_beli, kode_alat=data_alat.kode_alat,
        merk=data_alat.merk, model=data_alat.model, foto=data_alat.foto,
        pemilik=data_alat.pemilik,
    )
    db.add(alat)
    await db.commit()
    await db.refresh(alat)
    await manager.broadcast({"type": "update", "resource": "inventaris"})
    return alat_to_dict(alat)


@app.patch("/api/inventaris/{alat_id}")
async def update_alat(alat_id: int, updates: AlatUpdate, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(Alat).where(Alat.id == alat_id))
    alat = result.scalars().first()
    if not alat:
        raise HTTPException(status_code=404, detail="Not found")
    update_dict = updates.model_dump(exclude_none=True)
    for key, val in update_dict.items():
        setattr(alat, key, val)
    await db.commit()
    await db.refresh(alat)
    await manager.broadcast({"type": "update", "resource": "inventaris"})
    return alat_to_dict(alat)


@app.delete("/api/inventaris/{alat_id}")
async def delete_alat(alat_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(Alat).where(Alat.id == alat_id))
    alat = result.scalars().first()
    if not alat:
        raise HTTPException(status_code=404, detail="Not found")
    await db.delete(alat)
    await db.commit()
    await manager.broadcast({"type": "update", "resource": "inventaris"})
    return {"message": "Deleted"}


# ============ STOK OPNAME ============


def opname_item_to_dict(item: OpnameItem) -> dict:
    return {
        "alat_id": item.alat_id, "nama": item.nama, "kode_alat": item.kode_alat,
        "merk": item.merk, "model": item.model_alat, "kategori": item.kategori,
        "lokasi": item.lokasi, "jumlah_sistem": item.jumlah_sistem,
        "kondisi_sistem": item.kondisi_sistem, "jumlah_fisik": item.jumlah_fisik,
        "kondisi_aktual": item.kondisi_aktual, "sudah_dicek": item.sudah_dicek,
        "catatan": item.catatan,
    }


def sesi_to_dict(sesi: OpnameSesi) -> dict:
    return {
        "id": sesi.id, "tanggal_mulai": sesi.tanggal_mulai,
        "tanggal_selesai": sesi.tanggal_selesai, "status": sesi.status,
        "items": [opname_item_to_dict(i) for i in sorted(sesi.items, key=lambda x: x.id)],
    }


@app.get("/api/opname/aktif")
async def get_opname_aktif(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(
        select(OpnameSesi).where(OpnameSesi.status == "berlangsung").options(selectinload(OpnameSesi.items))
    )
    sesi = result.scalars().first()
    if not sesi:
        return None
    return sesi_to_dict(sesi)


@app.post("/api/opname/mulai")
async def mulai_opname(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    existing = await db.execute(select(OpnameSesi).where(OpnameSesi.status == "berlangsung"))
    if existing.scalars().first():
        raise HTTPException(status_code=400, detail="Sudah ada sesi opname yang sedang berlangsung")

    inv_result = await db.execute(select(Alat).order_by(Alat.id))
    alat_list = inv_result.scalars().all()

    sesi = OpnameSesi(
        tanggal_mulai=datetime.now().strftime("%Y-%m-%d %H:%M"),
        status="berlangsung",
    )
    db.add(sesi)
    await db.flush()

    for alat in alat_list:
        db.add(OpnameItem(
            sesi_id=sesi.id, alat_id=alat.id, nama=alat.nama,
            kode_alat=alat.kode_alat, merk=alat.merk, model_alat=alat.model,
            kategori=alat.kategori, lokasi=alat.lokasi,
            jumlah_sistem=alat.jumlah, kondisi_sistem=alat.kondisi,
        ))
    await db.commit()

    result = await db.execute(
        select(OpnameSesi).where(OpnameSesi.id == sesi.id).options(selectinload(OpnameSesi.items))
    )
    sesi = result.scalars().first()
    await manager.broadcast({"type": "update", "resource": "opname"})
    return sesi_to_dict(sesi)


@app.patch("/api/opname/cek/{alat_id}")
async def cek_opname_item(alat_id: int, cek: OpnameCek, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    sesi_result = await db.execute(select(OpnameSesi).where(OpnameSesi.status == "berlangsung"))
    sesi = sesi_result.scalars().first()
    if not sesi:
        raise HTTPException(status_code=400, detail="Tidak ada sesi opname aktif")

    result = await db.execute(select(OpnameItem).where(OpnameItem.sesi_id == sesi.id, OpnameItem.alat_id == alat_id))
    item = result.scalars().first()
    if not item:
        raise HTTPException(status_code=404, detail="Alat tidak ditemukan dalam sesi opname")

    item.jumlah_fisik = cek.jumlah_fisik
    item.kondisi_aktual = cek.kondisi_aktual
    item.catatan = cek.catatan
    item.sudah_dicek = True
    await db.commit()
    await db.refresh(item)
    await manager.broadcast({"type": "update", "resource": "opname"})
    return opname_item_to_dict(item)


@app.patch("/api/opname/uncek/{alat_id}")
async def uncek_opname_item(alat_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    sesi_result = await db.execute(select(OpnameSesi).where(OpnameSesi.status == "berlangsung"))
    sesi = sesi_result.scalars().first()
    if not sesi:
        raise HTTPException(status_code=400, detail="Tidak ada sesi opname aktif")

    result = await db.execute(select(OpnameItem).where(OpnameItem.sesi_id == sesi.id, OpnameItem.alat_id == alat_id))
    item = result.scalars().first()
    if not item:
        raise HTTPException(status_code=404, detail="Alat tidak ditemukan")

    item.jumlah_fisik = None
    item.kondisi_aktual = None
    item.catatan = ""
    item.sudah_dicek = False
    await db.commit()
    await db.refresh(item)
    await manager.broadcast({"type": "update", "resource": "opname"})
    return opname_item_to_dict(item)


@app.post("/api/opname/selesai")
async def selesai_opname(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(
        select(OpnameSesi).where(OpnameSesi.status == "berlangsung").options(selectinload(OpnameSesi.items))
    )
    sesi = result.scalars().first()
    if not sesi:
        raise HTTPException(status_code=400, detail="Tidak ada sesi opname aktif")

    sesi.tanggal_selesai = datetime.now().strftime("%Y-%m-%d %H:%M")
    sesi.status = "selesai"

    # Update inventaris
    for opname_item in sesi.items:
        if opname_item.sudah_dicek:
            alat_result = await db.execute(select(Alat).where(Alat.id == opname_item.alat_id))
            alat = alat_result.scalars().first()
            if alat:
                alat.jumlah = opname_item.jumlah_fisik
                alat.kondisi = opname_item.kondisi_aktual

    await db.commit()
    await manager.broadcast({"type": "update", "resource": "opname"})
    await manager.broadcast({"type": "update", "resource": "inventaris"})
    return sesi_to_dict(sesi)


@app.post("/api/opname/batal")
async def batal_opname(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(
        select(OpnameSesi).where(OpnameSesi.status == "berlangsung").options(selectinload(OpnameSesi.items))
    )
    sesi = result.scalars().first()
    if not sesi:
        raise HTTPException(status_code=400, detail="Tidak ada sesi opname aktif")

    await db.delete(sesi)
    await db.commit()
    await manager.broadcast({"type": "update", "resource": "opname"})
    return {"message": "Sesi opname dibatalkan"}


@app.get("/api/opname/riwayat")
async def get_opname_riwayat(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(
        select(OpnameSesi).where(OpnameSesi.status == "selesai")
        .options(selectinload(OpnameSesi.items)).order_by(OpnameSesi.id.desc())
    )
    return [sesi_to_dict(s) for s in result.scalars().all()]


# ============ DAFTAR BELANJA ============


def belanja_to_dict(b: Belanja) -> dict:
    return {
        "id": b.id, "nama": b.nama, "kategori": b.kategori, "jumlah": b.jumlah,
        "prioritas": b.prioritas, "estimasi_harga": b.estimasi_harga,
        "catatan": b.catatan, "sudah_beli": b.sudah_beli,
        "tanggal_ditambah": b.tanggal_ditambah,
    }


@app.get("/api/belanja")
async def get_belanja_list(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(Belanja).order_by(Belanja.id))
    return [belanja_to_dict(b) for b in result.scalars().all()]


@app.get("/api/belanja/stats")
async def get_belanja_stats(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(Belanja))
    items = result.scalars().all()
    total = len(items)
    sudah = sum(1 for i in items if i.sudah_beli)
    belum = total - sudah
    total_harga = sum(i.estimasi_harga * i.jumlah for i in items if not i.sudah_beli)
    urgent = sum(1 for i in items if i.prioritas == "Urgent" and not i.sudah_beli)
    return {"total": total, "sudah_beli": sudah, "belum_beli": belum, "total_estimasi": total_harga, "urgent": urgent}


@app.post("/api/belanja")
async def add_belanja(data: BelanjaCreate, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    item = Belanja(
        nama=data.nama, kategori=data.kategori, jumlah=data.jumlah,
        prioritas=data.prioritas, estimasi_harga=data.estimasi_harga,
        catatan=data.catatan, sudah_beli=False,
        tanggal_ditambah=datetime.now().strftime("%Y-%m-%d"),
    )
    db.add(item)
    await db.commit()
    await db.refresh(item)
    await manager.broadcast({"type": "update", "resource": "belanja"})
    return belanja_to_dict(item)


@app.patch("/api/belanja/{item_id}/toggle")
async def toggle_belanja(item_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(Belanja).where(Belanja.id == item_id))
    item = result.scalars().first()
    if not item:
        raise HTTPException(status_code=404, detail="Not found")
    item.sudah_beli = not item.sudah_beli
    await db.commit()
    await db.refresh(item)
    await manager.broadcast({"type": "update", "resource": "belanja"})
    return belanja_to_dict(item)


@app.patch("/api/belanja/{item_id}")
async def update_belanja(item_id: int, updates: BelanjaUpdate, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(Belanja).where(Belanja.id == item_id))
    item = result.scalars().first()
    if not item:
        raise HTTPException(status_code=404, detail="Not found")
    update_dict = updates.model_dump(exclude_none=True)
    for key, val in update_dict.items():
        setattr(item, key, val)
    await db.commit()
    await db.refresh(item)
    await manager.broadcast({"type": "update", "resource": "belanja"})
    return belanja_to_dict(item)


@app.delete("/api/belanja/{item_id}")
async def delete_belanja(item_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(Belanja).where(Belanja.id == item_id))
    item = result.scalars().first()
    if not item:
        raise HTTPException(status_code=404, detail="Not found")
    await db.delete(item)
    await db.commit()
    await manager.broadcast({"type": "update", "resource": "belanja"})
    return {"message": "Deleted"}


# ============ KEUANGAN ============


def transaksi_to_dict(t: Transaksi) -> dict:
    return {
        "id": t.id, "tipe": t.tipe, "jumlah": t.jumlah, "sumber": t.sumber,
        "keterangan": t.keterangan, "kategori": t.kategori,
        "tanggal": t.tanggal, "created_by": t.created_by,
    }


@app.get("/api/keuangan")
async def get_transaksi_list(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(Transaksi).order_by(Transaksi.id.desc()))
    return [transaksi_to_dict(t) for t in result.scalars().all()]


@app.get("/api/keuangan/stats")
async def get_keuangan_stats(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(Transaksi))
    items = result.scalars().all()
    total_masuk = sum(t.jumlah for t in items if t.tipe == "masuk")
    total_keluar = sum(t.jumlah for t in items if t.tipe == "keluar")
    saldo = total_masuk - total_keluar
    per_sumber: dict[str, int] = {}
    for t in items:
        if t.tipe == "masuk" and t.sumber:
            per_sumber[t.sumber] = per_sumber.get(t.sumber, 0) + t.jumlah
    return {
        "total_masuk": total_masuk, "total_keluar": total_keluar,
        "saldo": saldo, "jumlah_transaksi": len(items),
        "per_sumber": per_sumber,
    }


@app.post("/api/keuangan")
async def add_transaksi(data: TransaksiCreate, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    t = Transaksi(
        tipe=data.tipe, jumlah=data.jumlah, sumber=data.sumber,
        keterangan=data.keterangan, kategori=data.kategori,
        tanggal=data.tanggal or datetime.now().strftime("%Y-%m-%d"),
        created_by=current_user.nama or current_user.username,
    )
    db.add(t)
    await db.commit()
    await db.refresh(t)
    await manager.broadcast({"type": "update", "resource": "keuangan"})
    return transaksi_to_dict(t)


@app.patch("/api/keuangan/{transaksi_id}")
async def update_transaksi(transaksi_id: int, data: TransaksiCreate, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(Transaksi).where(Transaksi.id == transaksi_id))
    t = result.scalars().first()
    if not t:
        raise HTTPException(status_code=404, detail="Not found")
    t.tipe = data.tipe
    t.jumlah = data.jumlah
    t.sumber = data.sumber
    t.keterangan = data.keterangan
    t.kategori = data.kategori
    if data.tanggal:
        t.tanggal = data.tanggal
    await db.commit()
    await db.refresh(t)
    await manager.broadcast({"type": "update", "resource": "keuangan"})
    return transaksi_to_dict(t)


@app.delete("/api/keuangan/{transaksi_id}")
async def delete_transaksi(transaksi_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(Transaksi).where(Transaksi.id == transaksi_id))
    t = result.scalars().first()
    if not t:
        raise HTTPException(status_code=404, detail="Not found")
    await db.delete(t)
    await db.commit()
    await manager.broadcast({"type": "update", "resource": "keuangan"})
    return {"message": "Deleted"}


# ============ EXPORT ============


@app.get("/api/inventaris/export")
async def export_inventaris(format: str = "csv", db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(Alat).order_by(Alat.id))
    items = result.scalars().all()
    from export import generate_csv, generate_pdf
    headers = ["ID", "Nama", "Kategori", "Jumlah", "Kondisi", "Lokasi", "Merk", "Model", "Kode Alat", "Tanggal Beli", "Catatan"]
    rows = [[a.id, a.nama, a.kategori, a.jumlah, a.kondisi, a.lokasi, a.merk, a.model, a.kode_alat, a.tanggal_beli or "", a.catatan] for a in items]
    if format == "pdf":
        return generate_pdf("Laporan Inventaris Alat", headers, rows, f"inventaris_{datetime.now().strftime('%Y%m%d')}.pdf")
    return generate_csv(headers, rows, f"inventaris_{datetime.now().strftime('%Y%m%d')}.csv")


@app.get("/api/opname/riwayat/{sesi_id}/export")
async def export_opname(sesi_id: int, format: str = "csv", db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(
        select(OpnameSesi).where(OpnameSesi.id == sesi_id).options(selectinload(OpnameSesi.items))
    )
    sesi = result.scalars().first()
    if not sesi:
        raise HTTPException(status_code=404, detail="Sesi tidak ditemukan")
    from export import generate_csv, generate_pdf
    headers = ["Nama", "Kode", "Kategori", "Jml Sistem", "Jml Fisik", "Kondisi Sistem", "Kondisi Aktual", "Sudah Dicek", "Catatan"]
    rows = [[i.nama, i.kode_alat, i.kategori, i.jumlah_sistem, i.jumlah_fisik or "-", i.kondisi_sistem, i.kondisi_aktual or "-", "Ya" if i.sudah_dicek else "Tidak", i.catatan] for i in sesi.items]
    fname = f"opname_{sesi.tanggal_mulai.replace(' ', '_').replace(':', '-')}"
    if format == "pdf":
        return generate_pdf(f"Laporan Opname - {sesi.tanggal_mulai}", headers, rows, f"{fname}.pdf")
    return generate_csv(headers, rows, f"{fname}.csv")


@app.get("/api/belanja/export")
async def export_belanja(format: str = "csv", db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(Belanja).order_by(Belanja.id))
    items = result.scalars().all()
    from export import generate_csv, generate_pdf
    headers = ["ID", "Nama", "Kategori", "Jumlah", "Prioritas", "Estimasi Harga", "Sudah Beli", "Tanggal", "Catatan"]
    rows = [[b.id, b.nama, b.kategori, b.jumlah, b.prioritas, b.estimasi_harga, "Ya" if b.sudah_beli else "Tidak", b.tanggal_ditambah, b.catatan] for b in items]
    if format == "pdf":
        return generate_pdf("Daftar Belanja", headers, rows, f"belanja_{datetime.now().strftime('%Y%m%d')}.pdf")
    return generate_csv(headers, rows, f"belanja_{datetime.now().strftime('%Y%m%d')}.csv")


@app.get("/api/keuangan/export")
async def export_keuangan(format: str = "csv", db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(Transaksi).order_by(Transaksi.id.desc()))
    items = result.scalars().all()
    from export import generate_csv, generate_pdf

    total_masuk = sum(t.jumlah for t in items if t.tipe == "masuk")
    total_keluar = sum(t.jumlah for t in items if t.tipe == "keluar")
    saldo = total_masuk - total_keluar

    headers = ["ID", "Tipe", "Jumlah (Rp)", "Partner", "Kategori", "Keterangan", "Tanggal", "Dicatat Oleh"]
    rows = [[t.id, "Masuk" if t.tipe == "masuk" else "Keluar", f"{t.jumlah:,}".replace(",", "."), t.sumber, t.kategori, t.keterangan, t.tanggal, t.created_by] for t in items]
    # Add summary rows
    rows.append(["", "", "", "", "", "", "", ""])
    rows.append(["", "TOTAL MASUK", f"{total_masuk:,}".replace(",", "."), "", "", "", "", ""])
    rows.append(["", "TOTAL KELUAR", f"{total_keluar:,}".replace(",", "."), "", "", "", "", ""])
    rows.append(["", "SALDO", f"{saldo:,}".replace(",", "."), "", "", "", "", ""])

    fname = f"keuangan_{datetime.now().strftime('%Y%m%d')}"
    if format == "pdf":
        return generate_pdf("Laporan Keuangan - Knalpot Production", headers, rows, f"{fname}.pdf")
    return generate_csv(headers, rows, f"{fname}.csv")


@app.get("/api/keuangan/whatsapp-text")
async def keuangan_whatsapp_text(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(Transaksi).order_by(Transaksi.id.desc()))
    items = result.scalars().all()

    total_masuk = sum(t.jumlah for t in items if t.tipe == "masuk")
    total_keluar = sum(t.jumlah for t in items if t.tipe == "keluar")
    saldo = total_masuk - total_keluar

    def fmt(n: int) -> str:
        return f"Rp {n:,}".replace(",", ".")

    lines = ["*LAPORAN KEUANGAN*", f"Knalpot Production Planner", f"Tanggal: {datetime.now().strftime('%d/%m/%Y')}", ""]
    lines.append(f"*Total Masuk:* {fmt(total_masuk)}")
    lines.append(f"*Total Keluar:* {fmt(total_keluar)}")
    lines.append(f"*Saldo:* {fmt(saldo)}")
    lines.append("")

    # Per partner summary
    per_sumber: dict[str, int] = {}
    for t in items:
        if t.tipe == "masuk" and t.sumber:
            per_sumber[t.sumber] = per_sumber.get(t.sumber, 0) + t.jumlah
    if per_sumber:
        lines.append("*Modal per Partner:*")
        for name, amount in per_sumber.items():
            lines.append(f"  - {name}: {fmt(amount)}")
        lines.append("")

    # Recent transactions (last 10)
    recent = items[:10]
    if recent:
        lines.append("*Transaksi Terakhir:*")
        for t in recent:
            icon = "+" if t.tipe == "masuk" else "-"
            lines.append(f"  {icon} {fmt(t.jumlah)} | {t.sumber} | {t.kategori} | {t.tanggal}")

    return {"text": "\n".join(lines)}
