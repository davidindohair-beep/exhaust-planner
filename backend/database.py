import os
from pathlib import Path

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy import select

from models import (
    Base, Equipment, Plant, Task, FlowStep,
    Alat, OpnameSesi, OpnameItem, Belanja, User,
)

DATA_DIR = Path(os.getenv("DATA_DIR", "./data"))
DATA_DIR.mkdir(parents=True, exist_ok=True)

DB_PATH = DATA_DIR / "kanalpot.db"
DATABASE_URL = f"sqlite+aiosqlite:///{DB_PATH}"

engine = create_async_engine(DATABASE_URL, echo=False)
async_session = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


async def get_db():
    async with async_session() as session:
        yield session


INITIAL_EQUIPMENT = [
    {"id": 1, "name": "Mesin Las TIG/MIG", "desc": "Untuk pengelasan pipa & body knalpot", "checked": False, "priority": "Wajib"},
    {"id": 2, "name": "Mesin Bending Pipa", "desc": "Membentuk lengkungan pipa knalpot", "checked": False, "priority": "Wajib"},
    {"id": 3, "name": "Mesin Potong Pipa (Pipe Cutter)", "desc": "Memotong pipa stainless/mild steel", "checked": False, "priority": "Wajib"},
    {"id": 4, "name": "Mesin Gerinda Tangan", "desc": "Menghaluskan hasil las & potongan", "checked": False, "priority": "Wajib"},
    {"id": 5, "name": "Mesin Roll Plat", "desc": "Membentuk silinder untuk body muffler", "checked": False, "priority": "Wajib"},
    {"id": 6, "name": "Mesin Press Hidrolik", "desc": "Mencetak end-cap & flange knalpot", "checked": False, "priority": "Wajib"},
    {"id": 7, "name": "Mesin Bubut", "desc": "Membuat komponen presisi (tip, adapter)", "checked": False, "priority": "Penting"},
    {"id": 8, "name": "Mesin Drill Press", "desc": "Membuat lubang mounting & sensor O2", "checked": False, "priority": "Penting"},
    {"id": 9, "name": "Kompresor Angin", "desc": "Supply udara untuk alat pneumatik", "checked": False, "priority": "Wajib"},
    {"id": 10, "name": "Meja Kerja Las (Welding Table)", "desc": "Meja tahan panas dengan clamp", "checked": False, "priority": "Wajib"},
    {"id": 11, "name": "Jig & Fixture Custom", "desc": "Cetakan posisi untuk konsistensi produksi", "checked": False, "priority": "Penting"},
    {"id": 12, "name": "Mesin Polish / Buffing", "desc": "Memoles permukaan knalpot jadi mengkilap", "checked": False, "priority": "Opsional"},
    {"id": 13, "name": "Mesin Sandblasting", "desc": "Membersihkan permukaan sebelum coating", "checked": False, "priority": "Opsional"},
    {"id": 14, "name": "Oven Powder Coating", "desc": "Untuk finishing tahan panas (ceramic coat)", "checked": False, "priority": "Opsional"},
    {"id": 15, "name": "Alat Ukur (Caliper, Micrometer)", "desc": "Mengukur dimensi presisi komponen", "checked": False, "priority": "Wajib"},
    {"id": 16, "name": "Alat Keselamatan (APD)", "desc": "Helm las, sarung tangan, kacamata, masker", "checked": False, "priority": "Wajib"},
]

INITIAL_PLANTS = [
    {
        "id": 1, "name": "Area Pemotongan & Persiapan Material", "icon": "scissors",
        "tasks": [
            {"id": 101, "text": "Setup meja potong & mesin pipe cutter"},
            {"id": 102, "text": "Rak penyimpanan raw material (pipa, plat)"},
            {"id": 103, "text": "Area inspeksi material masuk (QC incoming)"},
            {"id": 104, "text": "Sistem pelabelan material per batch"},
        ],
    },
    {
        "id": 2, "name": "Area Bending & Forming", "icon": "wrench",
        "tasks": [
            {"id": 201, "text": "Instalasi mesin bending pipa"},
            {"id": 202, "text": "Instalasi mesin roll plat"},
            {"id": 203, "text": "Setup mesin press hidrolik"},
            {"id": 204, "text": "Penyimpanan jig & die bending"},
        ],
    },
    {
        "id": 3, "name": "Area Pengelasan (Welding Station)", "icon": "zap",
        "tasks": [
            {"id": 301, "text": "Setup booth las dengan exhaust ventilasi"},
            {"id": 302, "text": "Instalasi mesin las TIG & MIG"},
            {"id": 303, "text": "Meja las dengan fixture & clamp"},
            {"id": 304, "text": "Supply gas argon & tabung penyimpanan"},
            {"id": 305, "text": "Area penyimpanan kawat las & consumables"},
        ],
    },
    {
        "id": 4, "name": "Area Machining & Finishing", "icon": "settings",
        "tasks": [
            {"id": 401, "text": "Setup mesin bubut untuk komponen presisi"},
            {"id": 402, "text": "Area gerinda & deburring"},
            {"id": 403, "text": "Station polishing & buffing"},
            {"id": 404, "text": "Area sandblasting (ruang tertutup)"},
        ],
    },
    {
        "id": 5, "name": "Area Coating & Pengecatan", "icon": "palette",
        "tasks": [
            {"id": 501, "text": "Ruang spray booth dengan ventilasi"},
            {"id": 502, "text": "Oven powder coating / ceramic coating"},
            {"id": 503, "text": "Area pengeringan & curing"},
            {"id": 504, "text": "Penyimpanan cat & bahan kimia (terpisah)"},
        ],
    },
    {
        "id": 6, "name": "Area Quality Control & Testing", "icon": "search",
        "tasks": [
            {"id": 601, "text": "Meja inspeksi dimensi (caliper, micrometer)"},
            {"id": 602, "text": "Alat uji kebocoran (leak test)"},
            {"id": 603, "text": "Area uji suara / sound test (jika custom)"},
            {"id": 604, "text": "Dokumentasi & form QC pass/fail"},
        ],
    },
    {
        "id": 7, "name": "Area Assembly & Packing", "icon": "package",
        "tasks": [
            {"id": 701, "text": "Meja assembly komponen akhir"},
            {"id": 702, "text": "Area labeling & branding produk"},
            {"id": 703, "text": "Station packing & wrapping"},
            {"id": 704, "text": "Rak penyimpanan finished goods"},
        ],
    },
    {
        "id": 8, "name": "Area Pendukung (Support)", "icon": "building",
        "tasks": [
            {"id": 801, "text": "Ruang office & admin produksi"},
            {"id": 802, "text": "Toilet & area istirahat pekerja"},
            {"id": 803, "text": "Gudang sparepart & consumables"},
            {"id": 804, "text": "Sistem kelistrikan 3 phase & grounding"},
            {"id": 805, "text": "APAR & jalur evakuasi darurat"},
        ],
    },
]

INITIAL_FLOW = [
    {"step": "01", "title": "Material Masuk", "desc": "Pipa SS/Mild Steel, Plat, Glasswool"},
    {"step": "02", "title": "Pemotongan", "desc": "Cutting pipa & plat sesuai ukuran"},
    {"step": "03", "title": "Bending & Forming", "desc": "Pembentukan pipa & body muffler"},
    {"step": "04", "title": "Pengelasan", "desc": "Welding komponen menjadi satu unit"},
    {"step": "05", "title": "Machining", "desc": "Bubut tip, drill lubang sensor"},
    {"step": "06", "title": "Finishing", "desc": "Gerinda, polish, sandblasting"},
    {"step": "07", "title": "Coating", "desc": "Powder coat / Ceramic coat tahan panas"},
    {"step": "08", "title": "Quality Control", "desc": "Inspeksi dimensi, leak test, sound test"},
    {"step": "09", "title": "Assembly & Packing", "desc": "Labeling, branding, packaging"},
    {"step": "10", "title": "Ready to Ship", "desc": "Simpan di gudang / kirim ke customer"},
]


async def init_db():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    # Migrate: add missing columns to existing tables
    import aiosqlite
    async with aiosqlite.connect(str(DB_PATH)) as db:
        # Add pemilik column to alat if not exists
        cursor = await db.execute("PRAGMA table_info(alat)")
        columns = [row[1] for row in await cursor.fetchall()]
        if "pemilik" not in columns:
            await db.execute("ALTER TABLE alat ADD COLUMN pemilik TEXT DEFAULT ''")
            await db.commit()

    async with async_session() as session:
        # Seed equipment if empty
        result = await session.execute(select(Equipment).limit(1))
        if not result.scalars().first():
            for e in INITIAL_EQUIPMENT:
                session.add(Equipment(**e))
            await session.commit()

        # Seed plants & tasks if empty
        result = await session.execute(select(Plant).limit(1))
        if not result.scalars().first():
            for p in INITIAL_PLANTS:
                plant = Plant(id=p["id"], name=p["name"], icon=p["icon"])
                session.add(plant)
                await session.flush()
                for t in p["tasks"]:
                    session.add(Task(id=t["id"], plant_id=p["id"], text=t["text"], done=False))
            await session.commit()

        # Seed flow if empty
        result = await session.execute(select(FlowStep).limit(1))
        if not result.scalars().first():
            for f in INITIAL_FLOW:
                session.add(FlowStep(step=f["step"], title=f["title"], desc=f["desc"]))
            await session.commit()
