package calibration

import "time"

// Jakarta dipakai untuk semua cap waktu sesi (WIB). Kalau tzdata tidak ada
// di sistem, pakai offset tetap +07:00 supaya server tetap jalan.
var Jakarta = func() *time.Location {
	if loc, err := time.LoadLocation("Asia/Jakarta"); err == nil {
		return loc
	}
	return time.FixedZone("WIB", 7*60*60)
}()

// Status sesi.
const (
	StatusOK      = "ok"      // ada sampel telemetry
	StatusOffline = "offline" // ESP32 Dev tidak terhubung
	StatusEmpty   = "kosong"  // online, tapi tidak ada telemetry segar
	StatusFailed  = "gagal"   // gagal menyimpan log
)

// Sample adalah satu bacaan sensor tanah di dalam sesi.
type Sample struct {
	At      time.Time `json:"at"`
	SoilRaw int       `json:"soilRaw"`
	SoilPct int       `json:"soilPct"`
}

// Session adalah satu proses "kalibrasi" (pengamatan probe tanah).
// Satu sesi dibuat otomatis tiap 30 menit dan berisi beberapa sampel
// telemetry singkat, supaya perubahan kelembapan dari basah ke kering
// tercatat lengkap dengan tanggal dan jamnya.
type Session struct {
	ID        string    `json:"id"`
	StartedAt time.Time `json:"startedAt"`
	EndedAt   time.Time `json:"endedAt"`
	Date      string    `json:"date"`
	Time      string    `json:"time"`
	DeviceID  string    `json:"deviceId,omitempty"`
	Status    string    `json:"status"`
	Reason    string    `json:"reason,omitempty"`

	Samples []Sample `json:"samples,omitempty"`

	AvgRaw int  `json:"avgRaw"`
	AvgPct int  `json:"avgPct"`
	MinRaw int  `json:"minRaw"`
	MaxRaw int  `json:"maxRaw"`
	Dry    bool `json:"dry"`

	// DeltaPct = selisih persen terhadap sesi sebelumnya (negatif = mengering).
	DeltaPct *int `json:"deltaPct,omitempty"`

	Mode       string `json:"mode,omitempty"`
	ProbeAngle int    `json:"probeAngle"`
	DistanceCm int    `json:"distanceCm"`

	// LogPath diisi saat dibaca/dibuat, berguna untuk halaman web.
	LogPath string `json:"logPath,omitempty"`
}

// SessionCount mengembalikan jumlah sampel valid.
func (s Session) SessionCount() int { return len(s.Samples) }

// DryPct adalah ambang "kering" untuk penanda di laporan. Nilai ini hanya
// penanda laporan, bukan mengubah kalibrasi firmware.
const DryPct = 10
