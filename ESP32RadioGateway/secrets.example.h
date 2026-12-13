#pragma once

// Salin file ini menjadi secrets.h (nama sama, tanpa ".example") lalu isi.
// secrets.h TIDAK ikut di-commit.

#define WIFI_SSID    "KIRA"
#define WIFI_PASS    "GANTI_PASSWORD_WIFI"

// IP/host server KIRA (laptop yang menjalankan kira-server).
#define BACKEND_HOST "192.168.1.10"
#define BACKEND_PORT 8080

// Harus sama dengan DEVICE_TOKEN di .env backend.
#define DEVICE_TOKEN "GANTI_DEVICE_TOKEN"
