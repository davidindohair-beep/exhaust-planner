from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import DeclarativeBase, relationship


class Base(DeclarativeBase):
    pass


# ============ PLANNER ============


class Equipment(Base):
    __tablename__ = "equipment"
    id = Column(Integer, primary_key=True)
    name = Column(String, nullable=False)
    desc = Column(String, default="")
    checked = Column(Boolean, default=False)
    priority = Column(String, default="Wajib")


class Plant(Base):
    __tablename__ = "plant"
    id = Column(Integer, primary_key=True)
    name = Column(String, nullable=False)
    icon = Column(String, default="")
    tasks = relationship("Task", back_populates="plant", cascade="all, delete-orphan")


class Task(Base):
    __tablename__ = "task"
    id = Column(Integer, primary_key=True)
    plant_id = Column(Integer, ForeignKey("plant.id"), nullable=False)
    text = Column(String, nullable=False)
    done = Column(Boolean, default=False)
    plant = relationship("Plant", back_populates="tasks")


class FlowStep(Base):
    __tablename__ = "flow_step"
    id = Column(Integer, primary_key=True, autoincrement=True)
    step = Column(String, nullable=False)
    title = Column(String, nullable=False)
    desc = Column(String, default="")


# ============ INVENTARIS ============


class Alat(Base):
    __tablename__ = "alat"
    id = Column(Integer, primary_key=True, autoincrement=True)
    nama = Column(String, nullable=False)
    kategori = Column(String, default="Mesin")
    jumlah = Column(Integer, default=1)
    kondisi = Column(String, default="Baik")
    lokasi = Column(String, default="")
    catatan = Column(Text, default="")
    tanggal_beli = Column(String, nullable=True)
    kode_alat = Column(String, default="")
    merk = Column(String, default="")
    model = Column(String, default="")
    foto = Column(String, nullable=True)
    pemilik = Column(String, default="")


# ============ OPNAME ============


class OpnameSesi(Base):
    __tablename__ = "opname_sesi"
    id = Column(Integer, primary_key=True, autoincrement=True)
    tanggal_mulai = Column(String, nullable=False)
    tanggal_selesai = Column(String, nullable=True)
    status = Column(String, default="berlangsung")
    items = relationship("OpnameItem", back_populates="sesi", cascade="all, delete-orphan")


class OpnameItem(Base):
    __tablename__ = "opname_item"
    id = Column(Integer, primary_key=True, autoincrement=True)
    sesi_id = Column(Integer, ForeignKey("opname_sesi.id"), nullable=False)
    alat_id = Column(Integer, nullable=False)
    nama = Column(String, default="")
    kode_alat = Column(String, default="")
    merk = Column(String, default="")
    model_alat = Column(String, default="")
    kategori = Column(String, default="")
    lokasi = Column(String, default="")
    jumlah_sistem = Column(Integer, default=0)
    kondisi_sistem = Column(String, default="")
    jumlah_fisik = Column(Integer, nullable=True)
    kondisi_aktual = Column(String, nullable=True)
    sudah_dicek = Column(Boolean, default=False)
    catatan = Column(Text, default="")
    sesi = relationship("OpnameSesi", back_populates="items")


# ============ BELANJA ============


class Belanja(Base):
    __tablename__ = "belanja"
    id = Column(Integer, primary_key=True, autoincrement=True)
    nama = Column(String, nullable=False)
    kategori = Column(String, default="Mesin")
    jumlah = Column(Integer, default=1)
    prioritas = Column(String, default="Normal")
    estimasi_harga = Column(Integer, default=0)
    catatan = Column(Text, default="")
    sudah_beli = Column(Boolean, default=False)
    tanggal_ditambah = Column(String, default="")


# ============ KEUANGAN ============


class Transaksi(Base):
    __tablename__ = "transaksi"
    id = Column(Integer, primary_key=True, autoincrement=True)
    tipe = Column(String, nullable=False)  # "masuk" or "keluar"
    jumlah = Column(Integer, nullable=False)  # amount in Rupiah
    sumber = Column(String, default="")  # partner name or source
    keterangan = Column(String, default="")
    kategori = Column(String, default="")  # Modal, Penjualan, Bahan Baku, Operasional, etc.
    tanggal = Column(String, nullable=False)
    created_by = Column(String, default="")


# ============ USER (for auth) ============


class User(Base):
    __tablename__ = "user"
    id = Column(Integer, primary_key=True, autoincrement=True)
    username = Column(String, unique=True, nullable=False)
    password_hash = Column(String, nullable=False)
    nama = Column(String, default="")
    role = Column(String, default="user")
    created_at = Column(String, default="")
