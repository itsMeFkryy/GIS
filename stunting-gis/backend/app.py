"""
app.py — Flask backend API untuk WebGIS Stunting
Menyediakan endpoint GeoJSON dari PostgreSQL/PostGIS
"""

from flask import Flask, jsonify
from flask_cors import CORS
from config import DB_CONFIG
import psycopg2
import psycopg2.extras
import json
import os

def get_fallback_geojson():
    """Membaca data GeoJSON lokal jika database tidak terhubung"""
    try:
        path = os.path.join(os.path.dirname(__file__), "..", "data", "processed", "kresnomulyo_webgis.geojson")
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception as e:
        print(f"Error loading fallback geojson: {e}")
        return None

app = Flask(__name__)
CORS(app)


# === HELPER: Koneksi database ===
def get_db():
    """Membuka koneksi ke database PostgreSQL/PostGIS"""
    return psycopg2.connect(**DB_CONFIG)


# === HELPER: Hitung prevalensi stunting ===
def hitung_prev(jml_stunt, jml_balita):
    """Menghitung prevalensi stunting dalam persen"""
    if jml_balita == 0:
        return 0.0
    return round((jml_stunt / jml_balita) * 100, 2)


# === HELPER: Klasifikasi kategori stunting ===
def klasifikasi_stunting(prev):
    """Menentukan kategori stunting berdasarkan prevalensi"""
    if prev < 10:
        return "Rendah"
    elif prev < 20:
        return "Sedang"
    elif prev < 30:
        return "Tinggi"
    else:
        return "Sangat Tinggi"


# === HELPER: Hitung skor kerentanan ===
def hitung_sk_rentan(prev_stunt, bansos, jml_balita, sanitasi):
    """
    Skor kerentanan = (prev_stunt/100)*0.4 + (bansos/jml_balita)*0.3
                      + ((100-sanitasi)/100)*0.3
    """
    if jml_balita == 0:
        return 0.0
    skor = (prev_stunt / 100) * 0.4 \
         + (bansos / jml_balita) * 0.3 \
         + ((100 - sanitasi) / 100) * 0.3
    return round(skor, 4)


# === HELPER: Klasifikasi kerentanan ===
def klasifikasi_rentan(sk):
    """Menentukan kategori kerentanan berdasarkan skor"""
    if sk < 0.2:
        return "Aman"
    elif sk < 0.35:
        return "Waspada"
    elif sk < 0.5:
        return "Rentan"
    else:
        return "Sangat Rentan"


# === HELPER: Bangun properti lengkap dari row ===
def build_properties(row):
    """Membangun dict properti lengkap dari satu row database"""
    prev = hitung_prev(row["jml_stunt"], row["jml_balita"])
    sk = hitung_sk_rentan(prev, row["bansos"], row["jml_balita"], row["sanitasi"])
    return {
        "kode_wil":   row["kode_wil"],
        "nama_wil":   row["nama_wil"],
        "jenis_wil":  row["jenis_wil"],
        "jml_balita": row["jml_balita"],
        "jml_stunt":  row["jml_stunt"],
        "prev_stunt": prev,
        "kat_stunt":  klasifikasi_stunting(prev),
        "kat_ekon":   row["kat_ekon"],
        "air_bersih": float(row["air_bersih"]),
        "sanitasi":   float(row["sanitasi"]),
        "jamban":     float(row["jamban"]),
        "bansos":     row["bansos"],
        "jml_posyan": row["jml_posyan"],
        "sk_rentan":  sk,
        "kat_rentan": klasifikasi_rentan(sk),
        "tahun":      row.get("tahun", 2024),
        "sumber":     row.get("sumber", "Puskesmas Ambarawa")
    }


# ============================================================
# ENDPOINT: GET /api/wilayah — Semua wilayah sebagai GeoJSON
# ============================================================
@app.route("/api/wilayah", methods=["GET"])
def get_wilayah():
    """Mengembalikan GeoJSON FeatureCollection semua wilayah"""
    try:
        conn = get_db()
        cur = conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor)

        cur.execute("""
            SELECT kode_wil, nama_wil, jenis_wil,
                   jml_balita, jml_stunt, kat_ekon,
                   air_bersih, sanitasi, jamban,
                   bansos, jml_posyan, tahun, sumber,
                   ST_AsGeoJSON(geom)::json AS geometry
            FROM wilayah
            ORDER BY kode_wil
        """)
        rows = cur.fetchall()
        cur.close()
        conn.close()

        features = []
        for row in rows:
            feat = {
                "type": "Feature",
                "geometry": row["geometry"],
                "properties": build_properties(row)
            }
            features.append(feat)

        return jsonify({
            "type": "FeatureCollection",
            "features": features
        })

    except Exception as e:
        print(f"Database error in get_wilayah, trying fallback: {e}")
        fallback_data = get_fallback_geojson()
        if fallback_data:
            return jsonify(fallback_data)
        return jsonify({"error": str(e)}), 500


# ============================================================
# ENDPOINT: GET /api/wilayah/<kode> — Detail satu wilayah
# ============================================================
@app.route("/api/wilayah/<kode>", methods=["GET"])
def get_wilayah_detail(kode):
    """Mengembalikan GeoJSON Feature detail satu wilayah"""
    try:
        conn = get_db()
        cur = conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor)

        cur.execute("""
            SELECT kode_wil, nama_wil, jenis_wil,
                   jml_balita, jml_stunt, kat_ekon,
                   air_bersih, sanitasi, jamban,
                   bansos, jml_posyan, tahun, sumber,
                   ST_AsGeoJSON(geom)::json AS geometry
            FROM wilayah
            WHERE kode_wil = %s
        """, (kode,))
        row = cur.fetchone()
        cur.close()
        conn.close()

        if not row:
            return jsonify({"error": "Wilayah tidak ditemukan"}), 404

        return jsonify({
            "type": "Feature",
            "geometry": row["geometry"],
            "properties": build_properties(row)
        })

    except Exception as e:
        print(f"Database error in get_wilayah_detail, trying fallback: {e}")
        fallback_data = get_fallback_geojson()
        if fallback_data:
            for feat in fallback_data.get("features", []):
                if feat["properties"]["kode_wil"] == kode:
                    return jsonify(feat)
            return jsonify({"error": "Wilayah tidak ditemukan (fallback)"}), 404
        return jsonify({"error": str(e)}), 500


# ============================================================
# ENDPOINT: GET /api/posyandu — Titik posyandu sebagai GeoJSON
# ============================================================
@app.route("/api/posyandu", methods=["GET"])
def get_posyandu():
    """Mengembalikan GeoJSON FeatureCollection titik posyandu"""
    try:
        conn = get_db()
        cur = conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor)

        cur.execute("""
            SELECT nama, alamat,
                   ST_AsGeoJSON(geom)::json AS geometry
            FROM posyandu
            ORDER BY nama
        """)
        rows = cur.fetchall()
        cur.close()
        conn.close()

        features = []
        for row in rows:
            feat = {
                "type": "Feature",
                "geometry": row["geometry"],
                "properties": {
                    "nama": row["nama"],
                    "alamat": row.get("alamat", "-")
                }
            }
            features.append(feat)

        return jsonify({
            "type": "FeatureCollection",
            "features": features
        })

    except Exception as e:
        print(f"Database error in get_posyandu, trying fallback: {e}")
        return jsonify({
            "type": "FeatureCollection",
            "features": [
                {
                    "type": "Feature",
                    "geometry": {"type": "Point", "coordinates": [104.914883, -5.425924]},
                    "properties": {"nama": "Posyandu Karang Anyar", "alamat": "Dusun 1 - Karang Anyar"}
                },
                {
                    "type": "Feature",
                    "geometry": {"type": "Point", "coordinates": [104.906920, -5.423204]},
                    "properties": {"nama": "Posyandu Sumber Sari", "alamat": "Dusun 2 - Sumber Sari"}
                }
            ]
        })


# ============================================================
# ENDPOINT: GET /api/faskes — Titik fasilitas kesehatan
# ============================================================
@app.route("/api/faskes", methods=["GET"])
def get_faskes():
    """Mengembalikan GeoJSON FeatureCollection fasilitas kesehatan"""
    try:
        conn = get_db()
        cur = conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor)

        cur.execute("""
            SELECT nama, jenis, alamat,
                   ST_AsGeoJSON(geom)::json AS geometry
            FROM faskes
            ORDER BY nama
        """)
        rows = cur.fetchall()
        cur.close()
        conn.close()

        features = []
        for row in rows:
            feat = {
                "type": "Feature",
                "geometry": row["geometry"],
                "properties": {
                    "nama": row["nama"],
                    "jenis": row.get("jenis", "-"),
                    "alamat": row.get("alamat", "-")
                }
            }
            features.append(feat)

        return jsonify({
            "type": "FeatureCollection",
            "features": features
        })

    except Exception as e:
        print(f"Database error in get_faskes, trying fallback: {e}")
        return jsonify({
            "type": "FeatureCollection",
            "features": [
                {
                    "type": "Feature",
                    "geometry": {"type": "Point", "coordinates": [104.972, -5.372]},
                    "properties": {"nama": "Puskesmas Pembantu Ambarawa", "jenis": "Puskesmas Pembantu", "alamat": "Jl. Raya Kresnomulyo"}
                }
            ]
        })


# ============================================================
# ENDPOINT: GET /api/statistik — Ringkasan statistik
# ============================================================
@app.route("/api/statistik", methods=["GET"])
def get_statistik():
    """Mengembalikan JSON ringkasan statistik stunting"""
    try:
        conn = get_db()
        cur = conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor)

        cur.execute("""
            SELECT kode_wil, nama_wil, jml_balita, jml_stunt,
                   air_bersih, sanitasi, bansos
            FROM wilayah
        """)
        rows = cur.fetchall()
        cur.close()
        conn.close()

        # Hitung statistik agregat
        total_balita = sum(r["jml_balita"] for r in rows)
        total_stunt = sum(r["jml_stunt"] for r in rows)
        prev_total = round((total_stunt / total_balita) * 100, 2) if total_balita > 0 else 0
        rata_air = round(sum(float(r["air_bersih"]) for r in rows) / len(rows), 1) if rows else 0
        rata_san = round(sum(float(r["sanitasi"]) for r in rows) / len(rows), 1) if rows else 0

        # Klasifikasi per wilayah
        kat_rendah = 0
        kat_sedang = 0
        kat_tinggi = 0
        kat_sangat = 0
        rentan_list = []

        for r in rows:
            prev = hitung_prev(r["jml_stunt"], r["jml_balita"])
            kat = klasifikasi_stunting(prev)
            if kat == "Rendah":
                kat_rendah += 1
            elif kat == "Sedang":
                kat_sedang += 1
            elif kat == "Tinggi":
                kat_tinggi += 1
            else:
                kat_sangat += 1

            sk = hitung_sk_rentan(prev, r["bansos"], r["jml_balita"], float(r["sanitasi"]))
            rentan_list.append({
                "nama_wil":   r["nama_wil"],
                "prev_stunt": prev,
                "sk_rentan":  sk,
                "kat_rentan": klasifikasi_rentan(sk)
            })

        # Top 3 wilayah paling rentan
        rentan_list.sort(key=lambda x: x["sk_rentan"], reverse=True)
        top_rentan = rentan_list[:3]

        return jsonify({
            "total_balita":  total_balita,
            "total_stunting": total_stunt,
            "prev_total":    prev_total,
            "rata_air":      rata_air,
            "rata_sanitasi": rata_san,
            "total_wilayah": len(rows),
            "kat_rendah":    kat_rendah,
            "kat_sedang":    kat_sedang,
            "kat_tinggi":    kat_tinggi,
            "kat_sangat":    kat_sangat,
            "top_rentan":    top_rentan
        })

    except Exception as e:
        print(f"Database error in get_statistik, trying fallback: {e}")
        fallback_data = get_fallback_geojson()
        if fallback_data:
            features = fallback_data.get("features", [])
            total_balita = sum(f["properties"]["jml_balita"] for f in features)
            total_stunt = sum(f["properties"]["jml_stunt"] for f in features)
            prev_total = round((total_stunt / total_balita) * 100, 2) if total_balita > 0 else 0
            rata_air = round(sum(f["properties"]["air_bersih"] for f in features) / len(features), 1) if features else 0
            rata_san = round(sum(f["properties"]["sanitasi"] for f in features) / len(features), 1) if features else 0

            kat_rendah = sum(1 for f in features if f["properties"]["kat_stunt"] == "Rendah")
            kat_sedang = sum(1 for f in features if f["properties"]["kat_stunt"] == "Sedang")
            kat_tinggi = sum(1 for f in features if f["properties"]["kat_stunt"] == "Tinggi")
            kat_sangat = sum(1 for f in features if f["properties"]["kat_stunt"] == "Sangat Tinggi")

            rentan_list = [{
                "nama_wil": f["properties"]["nama_wil"],
                "prev_stunt": f["properties"]["prev_stunt"],
                "sk_rentan": f["properties"]["sk_rentan"],
                "kat_rentan": f["properties"]["kat_rentan"]
            } for f in features]
            rentan_list.sort(key=lambda x: x["sk_rentan"], reverse=True)

            return jsonify({
                "total_balita":  total_balita,
                "total_stunting": total_stunt,
                "prev_total":    prev_total,
                "rata_air":      rata_air,
                "rata_sanitasi": rata_san,
                "total_wilayah": len(features),
                "kat_rendah":    kat_rendah,
                "kat_sedang":    kat_sedang,
                "kat_tinggi":    kat_tinggi,
                "kat_sangat":    kat_sangat,
                "top_rentan":    rentan_list[:3]
            })
        return jsonify({"error": str(e)}), 500


# === Main entry point ===
if __name__ == "__main__":
    print("[GIS] WebGIS Stunting API -- http://localhost:5005")
    app.run(debug=True, host="0.0.0.0", port=5005)
