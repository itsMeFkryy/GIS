"""
config.py — Konfigurasi koneksi database PostgreSQL/PostGIS
Bisa di-override dengan environment variable DB_PASSWORD
"""

import os

# Konfigurasi koneksi database PostgreSQL/PostGIS
DB_CONFIG = {
    "dbname": "stunting_gis",
    "user": "postgres",
    "password": os.environ.get("DB_PASSWORD", "postgres"),
    "host": "localhost",
    "port": 5432
}
