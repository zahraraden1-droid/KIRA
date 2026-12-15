# ESP32-CAM dengan ML lokal

1. Salin `secrets.h.example` menjadi `secrets.h`. Isi Wi-Fi dan samakan `DEVICE_TOKEN` dengan konfigurasi kira-server. Simpan file ini hanya di perangkat pengembang.
2. Sesuaikan `BACKEND_HOST` dengan IP laptop di jaringan Wi-Fi. Alamat awalnya `192.168.8.2`.
3. Jalankan kira-server di port 8080 dan `python kira-ml-service/main.py` dari root proyek di port 8000. Pastikan kedua port dapat dijangkau kamera.
4. Buka `ESP32CAMVision.ino` di Arduino IDE. Gunakan AI Thinker ESP32-CAM, ArduinoJson 7 dan WebSockets (Links2004). Upload firmware lalu gunakan perintah scan dari dashboard.

Saat scan, kamera mengirim JPEG ke `POST /predict`. Model mengklasifikasi seluruh foto. Sesuaikan `TARGET_DEFAULT` dengan label penyakit model yang digunakan. Jika label cocok dan skor minimal 40%, kamera mengunggah snapshot dengan header `X-Kira-Inference: local` agar backend melewati analisis kedua.
