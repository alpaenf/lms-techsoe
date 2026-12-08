# Planning Pengembangan: Mode Ujian *Offline-First* & Optimasi Kapasitas Server

Dokumen ini membedah akar masalah dari kendala lapangan saat pelaksanaan ujian serentak serta menyusun rencana pengembangan bertahap untuk **mengurangi beban server**, **menjamin tidak ada jawaban hilang saat submit**, dan **mendukung pengerjaan offline dengan sinkronisasi otomatis saat sinyal kembali**.

---

## 1. Bedah Akar Masalah (*Root Cause Analysis*)

Berdasarkan audit kode saat ini pada alur ujian siswa ([StudentExamController.php](file:///c:/TECHSOE%20PROJECT/lms-techsoe-sdn9/app/Http/Controllers/StudentExamController.php), [Take.jsx](file:///c:/TECHSOE%20PROJECT/lms-techsoe-sdn9/resources/js/Pages/Student/Exams/Take.jsx), [ExamController.php](file:///c:/TECHSOE%20PROJECT/lms-techsoe-sdn9/app/Http/Controllers/ExamController.php), [NotificationDropdown.jsx](file:///c:/TECHSOE%20PROJECT/lms-techsoe-sdn9/resources/js/Components/NotificationDropdown.jsx), dan [Exam.php](file:///c:/TECHSOE%20PROJECT/lms-techsoe-sdn9/app/Models/Exam.php)), ditemukan penyebab pasti dari ketiga keluhan di lapangan:

### A. Mengapa "Server Sering Sibuk" saat Ujian Berlangsung?
1. **Auto-Save Agresif Setiap 10 Detik (Termasuk Soal Kosong & Tidak Berubah):**
   - Di [Take.jsx](file:///c:/TECHSOE%20PROJECT/lms-techsoe-sdn9/resources/js/Pages/Student/Exams/Take.jsx#L88-L99), `setInterval` menembak `POST /student/exams/attempts/{attempt}/save` setiap **10 detik** untuk soal yang sedang terbuka—meskipun siswa tidak mengubah jawaban atau jawabannya masih kosong (`''`). Ditambah request saat klik nomor soal (`goToQuestion`) dan `onBlur`.
   - Pada 60–100 siswa bersamaan, server menerima **6–10+ write request per detik secara terus-menerus** hanya dari auto-save yang sebagian besar redundan.
2. **Write & Query Berlebihan pada Endpoint `saveAnswer`:**
   - Di [`StudentExamController@saveAnswer`](file:///c:/TECHSOE%20PROJECT/lms-techsoe-sdn9/app/Http/Controllers/StudentExamController.php#L291-L349), setiap simpan 1 soal mengeksekusi: query `Student`, query `ExamQuestion`, `StudentAnswer::updateOrCreate`, **INSERT baru ke `exam_access_logs` (`event_type = 'auto_save'`)**, lalu query `COUNT(*)` lewat `getAnsweredCount()`.
   - Tabel `exam_access_logs` tumbuh sangat cepat dengan ribuan baris `auto_save` saat ujian berlangsung.
3. **Polling Latar Belakang di Halaman Ujian & Monitor:**
   - [NotificationDropdown.jsx](file:///c:/TECHSOE%20PROJECT/lms-techsoe-sdn9/resources/js/Components/NotificationDropdown.jsx#L43-L48) melakukan polling `GET /notifications` tiap **45 detik** di setiap browser siswa yang sedang mengerjakan ujian (karena halaman `Take.jsx` dibungkus `AuthenticatedLayout`).
   - [`ExamController@monitor`](file:///c:/TECHSOE%20PROJECT/lms-techsoe-sdn9/app/Http/Controllers/ExamController.php#L818-L837) memiliki **query N+1** (melakukan query `StudentExamAttempt` dan `getAnsweredCount()` satu per satu untuk setiap siswa) dan di-refresh otomatis tiap **20 detik** oleh [Monitor.jsx](file:///c:/TECHSOE%20PROJECT/lms-techsoe-sdn9/resources/js/Pages/Exams/Monitor.jsx#L22-L28).
4. **Session & Cache Berbasis Database di Shared Hosting:**
   - Konfigurasi default `.env.example` menggunakan `SESSION_DRIVER=database` dan `CACHE_STORE=database`. Setiap request harus membaca/mengunci baris tabel `sessions` di MySQL, memperparah antrean koneksi saat traffic serentak.
5. **Bug Timer React (`[timeLeft]` Dependency):**
   - Di [Take.jsx](file:///c:/TECHSOE%20PROJECT/lms-techsoe-sdn9/resources/js/Pages/Student/Exams/Take.jsx#L47-L68), `useEffect` countdown bergantung pada `[timeLeft]`, sehingga `setInterval` dihancurkan dan dibuat ulang **setiap 1 detik**, dan berpotensi menembak `handleAutoSubmit()` lebih dari sekali saat waktu habis.

---

### B. Mengapa "Di Layar Sudah Tersimpan, Tapi Saat Dikirim Banyak yang Tidak Terjawab"?
1. **Warna Hijau Navigator Hanya Membaca Memori Lokal (Bukan Status Server):**
   - Di [Take.jsx](file:///c:/TECHSOE%20PROJECT/lms-techsoe-sdn9/resources/js/Pages/Student/Exams/Take.jsx#L656-L665), indikator kotak hijau ("Sudah dijawab") dan progres menjawab membaca state memori React `studentAnswers`, bukan status apakah jawaban benar-benar sudah masuk ke server.
2. **Tidak Ada *Local Persistence* & *Retry Queue* untuk Soal yang Sudah Ditinggalkan:**
   - Interval 10 detik di [Take.jsx](file:///c:/TECHSOE%20PROJECT/lms-techsoe-sdn9/resources/js/Pages/Student/Exams/Take.jsx#L90-L95) **hanya mencoba menyimpan `curQ` (soal yang sedang terbuka saat itu)**.
   - Jika siswa menjawab soal #3 saat sinyal putus atau server sibuk (`saveAnswerApi` gagal), lalu pindah ke soal #4 yang kebetulan berhasil tersimpan:
     - Status global `saveStatus` langsung berubah kembali menjadi **"Tersimpan"** (menutupi kegagalan soal #3).
     - Soal #3 **tidak pernah dicoba kirim ulang lagi** oleh aplikasi.
   - Jika browser sempat ter-refresh/crash, seluruh jawaban yang belum terkirim di React state langsung hilang karena belum disimpan di `IndexedDB` / `localStorage`.
3. **Final `submit()` Mengirim Payload Kosong `{}`:**
   - Di [Take.jsx](file:///c:/TECHSOE%20PROJECT/lms-techsoe-sdn9/resources/js/Pages/Student/Exams/Take.jsx#L177), saat siswa klik **"Ya, Kumpulkan"**, frontend memanggil `router.post(route('student.exams.submit', attempt.id), {})` tanpa menyertakan `studentAnswers`.
   - Backend [`StudentExamController@submit`](file:///c:/TECHSOE%20PROJECT/lms-techsoe-sdn9/app/Http/Controllers/StudentExamController.php#L351-L389) hanya menghitung jawaban yang sempat tersimpan di tabel `student_answers`—sehingga soal yang gagal auto-save sebelumnya langsung dianggap kosong/tidak terjawab.

---

## 2. Target Arsitektur Baru: *Offline-First Exam Engine*

```mermaid
flowchart TD
    A["Siswa Klik Mulai / Buka Ujian"] --> B["Unduh Paket Soal + Pre-cache Gambar Soal & Opsi"]
    B --> C["Simpan Utuh ke IndexedDB Lokal (Tanpa Kunci Jawaban)"]
    C --> D["Siswa Mengerjakan (Online / Offline 100% Jalan)"]
    D --> E["Setiap Klik Jawaban Langsung Tersimpan di IndexedDB (Status: Pending Sync)"]
    E --> F{"Cek Koneksi & Perubahan (Dirty Queue)"}
    F -- "Online & Ada Perubahan" --> G["Batch Sync (1 Request untuk Semua Pending) -> Server Upsert"]
    G -- "Sukses 200" --> H["Tandai Soal: Synced di Server"]
    G -- "Offline / Server Sibuk 503" --> I["Simpan Tetap di Antrean + Auto-Retry Saat Sinyal Kembali"]
    D --> J["Siswa Klik Kumpulkan / Waktu Habis"]
    J --> K{"Online?"}
    K -- "Ya" --> L["Kirim SELURUH Jawaban Final ke POST /submit -> Hitung Skor"]
    K -- "Tidak (Offline / Sibuk)" --> M["Kunci Jawaban di Perangkat -> Layar Antrean Auto-Kirim Saat Sinyal Ada"]
    M -- "Sinyal Kembali / Klik Kirim Ulang" --> L
```

---

## 3. Rencana Pengembangan Bertahap (5 Fase)

### Fase 1 — Penyelamatan Kritis: *Guaranteed No-Loss Submit* & Batch Sync (Prioritas Tinggi)
Tujuan: Memastikan **tidak pernah ada lagi jawaban yang hilang** saat dikumpulkan serta memotong beban tulis server hingga **80–90%**.

1. **Kirim Seluruh Jawaban pada Final Submit (`Take.jsx` & `StudentExamController@submit`):**
   - Ubah `handleConfirmSubmit` dan `handleAutoSubmit` agar mengirimkan **seluruh `answers` yang ada di perangkat** dalam body `POST /student/exams/attempts/{attempt}/submit`.
   - Di backend `submit()` dan `autoSubmit()`, lakukan validasi dan **bulk upsert seluruh jawaban** dalam satu transaksi `DB::transaction()` sebelum `calculateScore()`.
2. **Ganti Auto-Save 1-per-1 Menjadi Endpoint *Batch Sync* (`syncBatch`):**
   - Tambah route baru `POST /student/exams/attempts/{attempt}/sync-batch` (`student.exams.sync-batch`).
   - Backend memvalidasi kepemilikan attempt & daftar `question_id` milik ujian tersebut, melakukan perhitungan benar/salah, lalu mengeksekusi **1 kali `StudentAnswer::upsert(...)`** untuk semua jawaban yang dikirim.
   - Hapus `ExamAccessLog::create` untuk event `auto_save` (cukup update `updated_at` atau kolom `last_synced_at` pada `student_exam_attempts`).
3. **Perbaiki Keamanan Payload & Timer React:**
   - Di `StudentExamController@takeExam`: pastikan kolom `correct_answer` disembunyikan (`$questions->makeHidden(['correct_answer'])`) sebelum dikirim ke frontend dan disimpan di IndexedDB.
   - Perbaiki `useEffect` timer countdown di `Take.jsx` agar tidak me-recreate `setInterval` setiap detik, menggunakan timestamp target monotonic (`Date.now()` / `performance.now()`) agar akurat walau tab ponsel sempat *sleep*, serta lindungi `autoSubmit` dengan `useRef` agar tidak terkirim ganda.

---

### Fase 2 — Mesin Penyimpanan *Offline-First* di Browser (`IndexedDB` + *Smart Retry Queue*)
Tujuan: Siswa dapat terus mengerjakan ujian dengan aman meski koneksi putus-nyambung atau Wi-Fi mati total di tengah sesi.

1. **Modul Storage Lokal (`resources/js/utils/examOfflineStore.js`):**
   - Gunakan `IndexedDB` (dengan fallback `localStorage`) terisolasi per `attempt_id` dan `user_id` untuk menyimpan:
     - Snapshot paket soal lengkap + `question_order` + info ujian + sisa waktu.
     - Jawaban siswa (`answersMap`).
     - Daftar antrean belum tersinkron (`dirtyIds`) & status per-soal: `synced` (hijau solid / centang ganda), `pending` (kuning / tersimpan di HP), atau `empty`.
     - State pengumpulan offline (`isFinalizedOffline`, `clientSubmittedAt`, `elapsedSeconds`).
2. **Algoritma *Smart Batch Sync* & *Auto-Retry*:**
   - **Tidak ada lagi polling buta tiap 10 detik saat siswa diam.**
   - Sinkronisasi hanya berjalan bila `dirtyIds.size > 0`:
     - *Debounced sync*: 3–4 detik setelah siswa berhenti mengetik / memilih opsi, atau saat pindah soal (jika menumpuk >= 3 perubahan atau jeda >= 15 detik sejak sync terakhir).
     - *Periodic flush*: cek setiap **30–45 detik** hanya jika masih ada `dirtyIds` yang tertunda.
     - *Auto-flush saat online*: `window.addEventListener('online', ...)` langsung mengirim seluruh `dirtyIds` saat sinyal kembali.
     - *Exponential Backoff*: jika server merespons `503`/`500`/`429` atau *network error*, tunda retry (5s -> 15s -> 30s -> 60s) tanpa menghapus `dirtyIds`.
3. **Indikator UI Transparan di `Take.jsx`:**
   - Badge status jaringan & sinkronisasi real-time di header:
     - `Online • Semua tersimpan di server`
     - `Mode Offline • N jawaban tersimpan aman di perangkat (menunggu sinyal)`
     - `Server Sibuk • Menyimpan ulang otomatis...`
   - Pada Navigator Soal, bedakan dengan jelas antara soal **Sudah masuk server**, **Tersimpan di HP (belum terkirim)**, dan **Belum dijawab**.
   - Pada Modal Konfirmasi Kumpulkan, tampilkan jumlah jawaban yang baru tersimpan lokal vs sudah di server.

---

### Fase 3 — Mode Offline Penuh, Caching Aset (PWA/Service Worker), & Pengumpulan Tertunda
Tujuan: Jika siswa mengalami putus sinyal total sejak awal/tengah hingga akhir ujian (atau halaman sempat ter-reload saat offline), aplikasi tetap terbuka, gambar soal tetap tampil, dan jawaban otomatis terkirim saat sinyal kembali.

1. **Pre-cache Paket Soal, Aset Vite, & Gambar Soal (`public/sw-exam.js`):**
   - Registrasikan Service Worker ringan khusus aset aplikasi & ujian:
     - Saat halaman `Take.jsx` dibuka (online), lakukan **background prefetch** seluruh URL gambar soal (`question_images`) dan gambar opsi (`option_images`) ke Cache Storage browser agar saat sinyal hilang di nomor-nomor berikutnya, gambar tidak pecah/gagal muat.
     - Cache shell halaman ujian + bundle JS/CSS Vite agar browser tidak menampilkan error "No Internet" bila siswa tidak sengaja me-refresh halaman saat offline.
2. **Alur "Selesai Offline & Antrean Kirim Otomatis":**
   - Ketika siswa klik **"Kumpulkan Ujian"** atau waktu habis **saat perangkat offline / server gagal merespons**:
     - Sistem mengunci lembar jawaban lokal (`isFinalizedOffline = true`) dan mencatat `client_finished_at` + durasi terpakai agar tidak bisa diubah lagi oleh siswa.
     - Halaman beralih ke **Layar Menunggu Sinyal / Antrean Terkirim**:
       - Menampilkan ringkasan berapa soal terisi yang sudah aman di perangkat.
       - Otomatis mencoba mengirim (`POST /student/exams/attempts/{attempt}/submit`) begitu event `online` terdeteksi dan berulang otomatis tiap 10–15 detik sampai server membalas sukses (`200`), lalu otomatis redirect ke halaman Hasil Ujian.
       - Menyediakan tombol manual **"Kirim Sekarang"** jika siswa sudah pindah ke area bersinyal / hotspot guru.
       - Menyediakan tombol darurat **"Unduh Backup Jawaban (.json)"** di layar tunggu sebagai langkah terakhir jika baterai HP hampir habis / perangkat harus ditutup sebelum mendapat sinyal (file backup bisa diimpor oleh admin/guru lewat fitur *Pulihkan Jawaban Siswa*).
3. **Dukungan Backend untuk *Offline Grace Period* & *Token Refresh*:**
   - Tambah migrasi kolom pada `student_exam_attempts`:
     - `last_synced_at` (`timestamp nullable`)
     - `client_finished_at` (`timestamp nullable`)
     - `is_offline_submission` (`boolean default false`)
   - **Toleransi Batas Waktu Pengiriman Offline:**
     - Pada [`StudentExamController@saveAnswer`](file:///c:/TECHSOE%20PROJECT/lms-techsoe-sdn9/app/Http/Controllers/StudentExamController.php#L304-L308) saat ini, jika `isTimeUp()` bernilai `true` (misal ujian selesai jam 09.00, lalu sinyal baru muncul jam 09.10), server langsung menutup attempt dan **menolak payload jawaban terakhir**.
     - Perubahan: pada endpoint `syncBatch` dan `submit`, jika attempt berstatus `in_progress` dan melewati `started_at + duration` namun masih dalam batas toleransi pengiriman offline (misal **grace period 30–120 menit** atau batas `exam.end_time + grace_period` yang dapat diatur guru), server **tetap menerima & menyimpan seluruh payload jawaban akhir tersebut** sebelum menutup attempt.
   - **Pencegahan `419 Page Expired` (CSRF & Session Habis):**
     - Jika siswa offline lama (> 2 jam melebihi `SESSION_LIFETIME=120`), CSRF token atau session login bisa kedaluwarsa saat sinyal kembali.
     - Tambahkan endpoint ringan `GET /sanctum/csrf-cookie` atau `/ping-session` + auto-retry CSRF refresh pada interceptor Axios sebelum mengirim batch/submit akhir, serta perpanjang `SESSION_LIFETIME` saat ujian atau sediakan layar re-login tanpa menghapus data IndexedDB lokal!

---

### Fase 4 — Optimasi Server, Database, & Caching (Mengatasi "Server Sibuk")
Tujuan: Membuat server cPanel tetap ringan dan responsif meski diakses puluhan hingga ratusan siswa secara bersamaan.

1. **Optimasi Query & Endpoint Controller:**
   - **Matikan Polling Layout saat Ujian:** Tambahkan prop `hideHeaderPolling` (atau deteksi route `student.exams.take`) di [AuthenticatedLayout.jsx](file:///c:/TECHSOE%20PROJECT/lms-techsoe-sdn9/resources/js/Layouts/AuthenticatedLayout.jsx) agar `NotificationDropdown` dan `ScheduleReminderToast` tidak menembak server setiap 45 detik selama siswa ujian.
   - **Perbaiki N+1 Query di `ExamController@monitor`:** Ganti loop per-siswa menjadi query agregat `StudentExamAttempt::where('exam_id', $exam->id)->withCount([...])` dan naikkan interval refresh otomatis di [Monitor.jsx](file:///c:/TECHSOE%20PROJECT/lms-techsoe-sdn9/resources/js/Pages/Exams/Monitor.jsx) dari 20 detik menjadi 45–60 detik (atau tombol refresh manual).
   - **Optimasi `Exam::$appends`:** Hilangkan query tersembunyi di `getTotalPointsAttribute()` dan `getTargetClassLabelAttribute()` ([Exam.php](file:///c:/TECHSOE%20PROJECT/lms-techsoe-sdn9/app/Models/Exam.php#L40-L68)) dengan memanfaatkan relasi yang sudah ter-load (`questions_sum_points`, `relationLoaded('questions')`, `relationLoaded('classes')`).
   - **Cache Soal Paket Ujian:** Cache daftar `exam_questions` per `exam_id` menggunakan `Cache::remember("exam_questions_{$exam->id}", 3600, ...)` (di-invalidate saat guru tambah/edit/hapus soal), sehingga 100 siswa yang menekan "Mulai Ujian" bersamaan tidak menghantam query tabel soal berulang kali.
2. **Optimasi Konfigurasi Produksi Hosting/cPanel:**
   - Rekomendasi pengaturan `.env` produksi:
     - Ubah `SESSION_DRIVER=file` (menghindari *row locking* tabel `sessions` di MySQL saat banyak request paralel; alternatif: `cookie` / `redis` bila tersedia).
     - Ubah `CACHE_STORE=file` (atau `redis`) dan pastikan `APP_DEBUG=false`.
   - Tambahkan aturan header `Cache-Control: public, max-age=604800` (atau via `.htaccess`) untuk aset `/storage/exam-questions/*` dan `/storage/exam-options/*` agar gambar soal yang sama tidak diunduh berulang kali dari server PHP/Apache.
3. **Menyiapkan *Exam Package* Sebelum Jam Ujian (Pre-Download untuk Daerah Sinyal Sulit):**
   - Menambahkan tombol **"Siapkan Paket Offline"** pada halaman detail ujian siswa (`Student/Exams/Show.jsx`) sebelum ujian dimulai (atau otomatis saat halaman `Show` dibuka saat waktu ujian sudah dekat) untuk melakukan *pre-cache* gambar soal dan aset Vite terlebih dahulu sebelum siswa masuk ruangan dengan sinyal lemah.
   - *(Opsional Fase Lanjutan)* Fitur **Import Backup Jawaban Siswa** di halaman Monitoring Guru (`ExamController`), untuk mengunggah berkas `.json` cadangan bila ada perangkat siswa yang tetap tidak mendapat sinyal hingga jam ujian berakhir.

---

### Fase 5 — Pengujian & Verifikasi Menyeluruh
1. **PHPUnit Feature Tests:**
   - Uji `syncBatch`: menyimpan banyak jawaban sekaligus (PG, PGK MCMA, PGK Kategori, Isian, Essay) dalam 1 request, memverifikasi hasil `points_earned` & `is_correct`.
   - Uji `submit` & `autoSubmit` dengan payload jawaban lengkap: memastikan jawaban yang sebelumnya belum ter-sync tetap ikut masuk sebelum perhitungan skor.
   - Uji *offline grace period*: memastikan submit yang tiba terlambat dalam batas toleransi tetap diterima utuh.
   - Uji keamanan: memastikan `correct_answer` tidak ikut terkirim dalam payload `takeExam()`.
2. **Simulasi Browser (*DevTools Network Throttling & Offline*):**
   - Simulasi *Slow 3G* + *Offline* di tengah ujian -> isi semua soal -> klik Kumpulkan saat offline -> nyalakan koneksi kembali -> verifikasi auto-sync mengirim seluruh jawaban dan hasil ujian menampilkan skor lengkap tanpa ada soal yang kosong.
   - Uji reload/tutup tab saat offline -> buka ulang -> verifikasi jawaban dan sisa waktu tetap aman terbaca dari IndexedDB.

---

## Ringkasan Dampak Perubahan

| Aspek | Kondisi Saat Ini | Setelah Pembaruan |
| :--- | :--- | :--- |
| **Frekuensi Request Save** | Tiap 10 detik walau diam / kosong + saat klik navigasi | Hanya saat ada perubahan (`dirty queue`), batch tiap 30–45 detik / jeda ketik + auto-flush saat online |
| **Beban DB per Save** | Query user + soal + upsert + **insert access log** + count | 1 query auth/attempt + 1 **bulk upsert** (tanpa spam log `auto_save`) |
| **Submit Akhir** | Mengirim `{}` kosong (bergantung autosave sebelumnya) | Mengirim **seluruh paket jawaban lokal** sebagai pengaman final |
| **Putus Sinyal / Offline** | Gagal simpan hanya `console.error`, soal sebelumnya hilang | Disimpan di **IndexedDB** + **Service Worker Cache**, antre kirim otomatis saat sinyal kembali |
| **Status Indikator Siswa** | Hijau di navigator = lokal saja (sering mengecoh siswa) | Dibedakan jelas: Tersimpan di HP (`pending`) vs Tersimpan di Server (`synced`) |

---

## Poin Keputusan Sebelum Eksekusi Kode
1. **Batas Toleransi (*Grace Period*) Pengiriman Offline:** Berapa menit toleransi yang diinginkan setelah waktu ujian berakhir agar jawaban siswa yang baru mendapat sinyal masih diterima sistem secara otomatis (misal: **60 menit** atau **hingga pukul 23.59 hari ujian**)?
2. **Fitur Backup File JSON + Upload oleh Guru:** Apakah perlu disertakan langsung pada iterasi ini agar jika ada HP siswa yang gagal terkoneksi hingga ujian usai, guru/proktor bisa mengimpor file backup jawabannya?
3. **Lingkup Pengerjaan:** Apakah langsung dikerjakan berurutan mulai dari **Fase 1 & 2** (paling krusial & aman langsung dipakai minggu ini) lalu dilanjutkan **Fase 3 & 4**?
