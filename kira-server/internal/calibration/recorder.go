package calibration

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"log/slog"
	"math"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"sync"
	"time"

	"kira/server/internal/model"
)

// ErrInvalidID dikembalikan bila id sesi tidak sesuai format (mencegah path traversal).
var ErrInvalidID = errors.New("id sesi tidak valid")

var idPattern = regexp.MustCompile(`^\d{8}-\d{6}(-\d+)?$`)

// Recorder mencatat telemetry sensor tanah secara berkala ke file log.
// Satu "sesi" = satu jendela pengambilan sampel (default tiap 30 menit).
type Recorder struct {
	dir      string
	interval time.Duration
	window   time.Duration
	sample   time.Duration

	telemetry func() (model.Telemetry, bool)
	online    func() bool
	log       *slog.Logger

	trigger chan struct{}

	mu      sync.Mutex
	nextRun time.Time
	lastRun time.Time
	runMu   sync.Mutex
}

// New membuat Recorder. dir biasanya <DATA_DIR>/calibration.
func New(
	dir string,
	interval, window time.Duration,
	telemetry func() (model.Telemetry, bool),
	online func() bool,
	log *slog.Logger,
) (*Recorder, error) {
	if interval <= 0 {
		interval = 30 * time.Minute
	}
	if window <= 0 {
		window = 15 * time.Second
	}
	if window > interval {
		window = interval
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return nil, fmt.Errorf("buat folder log kalibrasi: %w", err)
	}
	sample := 2 * time.Second
	if window < sample {
		sample = window
	}
	r := &Recorder{
		dir:       dir,
		interval:  interval,
		window:    window,
		sample:    sample,
		telemetry: telemetry,
		online:    online,
		log:       log,
		trigger:   make(chan struct{}, 1),
	}
	r.nextRun = nextBoundary(time.Now(), interval)
	return r, nil
}

// Dir mengembalikan folder penyimpanan log.
func (r *Recorder) Dir() string { return r.dir }

// Interval mengembalikan jeda antar sesi otomatis.
func (r *Recorder) Interval() time.Duration { return r.interval }

// Window mengembalikan lama pengambilan sampel per sesi.
func (r *Recorder) Window() time.Duration { return r.window }

// NextRun mengembalikan jadwal sesi otomatis berikutnya.
func (r *Recorder) NextRun() time.Time {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.nextRun
}

// Trigger meminta sesi dijalankan sekarang tanpa mengubah jadwal otomatis.
// Tidak memblokir; hasilnya bisa dilihat lewat List/Get.
func (r *Recorder) Trigger() {
	select {
	case r.trigger <- struct{}{}:
	default: // sudah ada permintaan yang menunggu
	}
}

// Run menjalankan penjadwal sampai ctx dibatalkan. Panggil sebagai goroutine.
func (r *Recorder) Run(ctx context.Context) {
	for {
		r.mu.Lock()
		next := r.nextRun
		r.mu.Unlock()

		wait := time.Until(next)
		if wait < 0 {
			wait = 0
		}
		timer := time.NewTimer(wait)

		select {
		case <-ctx.Done():
			timer.Stop()
			return
		case <-timer.C:
			r.mu.Lock()
			last := r.lastRun
			r.mu.Unlock()
			// Sesi manual yang baru saja berjalan sudah mewakili jadwal ini.
			if last.IsZero() || time.Since(last) >= r.interval/2 {
				r.execute(ctx)
			}
			r.advance()
		case <-r.trigger:
			timer.Stop()
			r.execute(ctx)
			r.advance()
		}
	}
}

// RunOnce menjalankan satu sesi sekarang dan mengembalikan hasilnya.
func (r *Recorder) RunOnce(ctx context.Context) (Session, error) {
	return r.execute(ctx)
}

func (r *Recorder) advance() {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.nextRun = nextBoundary(time.Now(), r.interval)
}

func (r *Recorder) execute(ctx context.Context) (Session, error) {
	r.runMu.Lock()
	defer r.runMu.Unlock()

	r.mu.Lock()
	r.lastRun = time.Now()
	r.mu.Unlock()

	sess, err := r.collect(ctx)
	if err != nil {
		return Session{}, err
	}
	if err := r.save(&sess); err != nil {
		if r.log != nil {
			r.log.Warn("gagal menyimpan log kalibrasi", "err", err, "id", sess.ID)
		}
		return sess, err
	}
	if r.log != nil {
		r.log.Info("sesi kalibrasi tersimpan",
			"id", sess.ID,
			"samples", len(sess.Samples),
			"status", sess.Status,
			"avgPct", sess.AvgPct,
		)
	}
	return sess, nil
}

func (r *Recorder) collect(ctx context.Context) (Session, error) {
	startedAt := time.Now()
	deadline := startedAt.Add(r.window)

	var (
		samples   []Sample
		last      model.Telemetry
		haveLast  bool
		sawOnline bool
	)

	ticker := time.NewTicker(r.sample)
	defer ticker.Stop()

	record := func(now time.Time) {
		if r.online != nil && r.online() {
			sawOnline = true
		}
		t, ok := r.telemetry()
		if !ok || t.CreatedAt.IsZero() {
			return
		}
		if time.Since(t.CreatedAt) > 10*time.Second { // data basi
			return
		}
		if r.online != nil && !r.online() {
			return
		}
		samples = append(samples, Sample{
			At:      now,
			SoilRaw: t.SoilRaw,
			SoilPct: t.Soil,
		})
		last = t
		haveLast = true
	}

	record(startedAt)
	for {
		select {
		case <-ctx.Done():
			return Session{}, ctx.Err()
		case now := <-ticker.C:
			record(now)
			if !now.Before(deadline) {
				goto done
			}
		}
	}

done:
	endedAt := time.Now()
	sess := Session{
		StartedAt: startedAt.In(Jakarta),
		EndedAt:   endedAt.In(Jakarta),
		Samples:   samples,
	}
	sess.Date = sess.StartedAt.Format("02-01-2006")
	sess.Time = sess.StartedAt.Format("15:04")
	sess.ID = r.uniqueID(sess.StartedAt.Format("20060102-150405"))

	if haveLast {
		sess.DeviceID = last.DeviceID
		sess.Mode = last.Mode
		sess.ProbeAngle = last.Ch2
		sess.DistanceCm = last.Distance
	}

	switch {
	case len(samples) > 0:
		sess.Status = StatusOK
		sumRaw, sumPct := 0, 0
		sess.MinRaw, sess.MaxRaw = samples[0].SoilRaw, samples[0].SoilRaw
		for _, s := range samples {
			sumRaw += s.SoilRaw
			sumPct += s.SoilPct
			if s.SoilRaw < sess.MinRaw {
				sess.MinRaw = s.SoilRaw
			}
			if s.SoilRaw > sess.MaxRaw {
				sess.MaxRaw = s.SoilRaw
			}
		}
		sess.AvgRaw = int(math.Round(float64(sumRaw) / float64(len(samples))))
		sess.AvgPct = int(math.Round(float64(sumPct) / float64(len(samples))))
		sess.Dry = sess.AvgPct < DryPct
	case sawOnline:
		sess.Status = StatusEmpty
		sess.Reason = "ESP32 Dev online, tetapi belum ada telemetry segar saat sesi berjalan."
	default:
		sess.Status = StatusOffline
		sess.Reason = "ESP32 Dev tidak terhubung saat sesi berjalan."
	}

	sess.DeltaPct = r.deltaPct(&sess)
	return sess, nil
}

// deltaPct membandingkan rata-rata sesi ini dengan sesi OK terakhir.
// Nilai negatif berarti tanah mengering.
func (r *Recorder) deltaPct(sess *Session) *int {
	if sess.Status != StatusOK {
		return nil
	}
	prev, err := r.List(20)
	if err != nil {
		return nil
	}
	for _, p := range prev {
		if p.Status != StatusOK || p.ID == sess.ID {
			continue
		}
		d := sess.AvgPct - p.AvgPct
		return &d
	}
	return nil
}

func (r *Recorder) uniqueID(base string) string {
	id := base
	for i := 2; ; i++ {
		if _, err := os.Stat(r.jsonPath(id)); errors.Is(err, fs.ErrNotExist) {
			return id
		}
		id = fmt.Sprintf("%s-%d", base, i)
	}
}

func (r *Recorder) jsonPath(id string) string {
	day, ok := dayFromID(id)
	if !ok {
		return filepath.Join(r.dir, id+".json")
	}
	return filepath.Join(r.dir, day, id+".json")
}

func (r *Recorder) save(sess *Session) error {
	day, _ := dayFromID(sess.ID)
	dir := filepath.Join(r.dir, day)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return err
	}

	raw, err := json.MarshalIndent(sess, "", "  ")
	if err != nil {
		return err
	}
	raw = append(raw, '\n')

	if err := writeAtomic(filepath.Join(dir, sess.ID+".json"), raw); err != nil {
		return err
	}
	sess.LogPath = filepath.ToSlash(filepath.Join(day, sess.ID+".log"))
	if err := writeAtomic(filepath.Join(dir, sess.ID+".log"), []byte(textLog(sess))); err != nil {
		return err
	}
	return nil
}

func writeAtomic(path string, data []byte) error {
	tmp := path + ".tmp"
	if err := os.WriteFile(tmp, data, 0o644); err != nil {
		return err
	}
	return os.Rename(tmp, path)
}

// List mengembalikan sesi terbaru lebih dulu.
func (r *Recorder) List(limit int) ([]Session, error) {
	var out []Session

	err := filepath.WalkDir(r.dir, func(path string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if d.IsDir() || !strings.HasSuffix(d.Name(), ".json") {
			return nil
		}
		s, err := readSession(path)
		if err != nil {
			return nil // lewati file rusak
		}
		s.LogPath = strings.TrimSuffix(relPath(r.dir, path), ".json") + ".log"
		out = append(out, s)
		return nil
	})
	if err != nil {
		return nil, err
	}

	sort.Slice(out, func(i, j int) bool { return out[i].StartedAt.After(out[j].StartedAt) })
	if limit > 0 && len(out) > limit {
		out = out[:limit]
	}
	return out, nil
}

// Get membaca satu sesi berdasarkan id.
func (r *Recorder) Get(id string) (Session, error) {
	if !idPattern.MatchString(id) {
		return Session{}, ErrInvalidID
	}
	path := r.jsonPath(id)
	s, err := readSession(path)
	if err != nil {
		if errors.Is(err, fs.ErrNotExist) {
			return Session{}, ErrNotFound
		}
		return Session{}, err
	}
	s.LogPath = strings.TrimSuffix(relPath(r.dir, path), ".json") + ".log"
	return s, nil
}

// ErrNotFound dikembalikan bila sesi tidak ada di disk.
var ErrNotFound = errors.New("sesi kalibrasi tidak ditemukan")

func readSession(path string) (Session, error) {
	raw, err := os.ReadFile(path)
	if err != nil {
		return Session{}, err
	}
	var s Session
	if err := json.Unmarshal(raw, &s); err != nil {
		return Session{}, err
	}
	return s, nil
}

func relPath(root, path string) string {
	rel, err := filepath.Rel(root, path)
	if err != nil {
		return path
	}
	return filepath.ToSlash(rel)
}

// dayFromID mengambil folder YYYY/MM/DD dari id YYYYMMDD-HHMMSS.
func dayFromID(id string) (string, bool) {
	if len(id) < 8 || !idPattern.MatchString(id) {
		return "", false
	}
	d := id[:8]
	return filepath.Join(d[:4], d[4:6], d[6:8]), true
}

func nextBoundary(now time.Time, interval time.Duration) time.Time {
	local := now.In(Jakarta)
	midnight := time.Date(local.Year(), local.Month(), local.Day(), 0, 0, 0, 0, Jakarta)
	n := local.Sub(midnight)/interval + 1
	return midnight.Add(n * interval)
}

func textLog(s *Session) string {
	var b strings.Builder
	b.WriteString("# KIRA - Log Kalibrasi Probe Tanah\n")
	fmt.Fprintf(&b, "# Sesi      : %s\n", s.ID)
	fmt.Fprintf(&b, "# Tanggal   : %s\n", s.StartedAt.In(Jakarta).Format("02-01-2006"))
	fmt.Fprintf(&b, "# Jam (WIB) : %s\n", s.StartedAt.In(Jakarta).Format("15:04:05"))
	fmt.Fprintf(&b, "# Status    : %s\n", s.Status)
	if s.Reason != "" {
		fmt.Fprintf(&b, "# Catatan   : %s\n", s.Reason)
	}
	if s.DeviceID != "" {
		fmt.Fprintf(&b, "# Device    : %s\n", s.DeviceID)
	}
	if s.Status == StatusOK {
		fmt.Fprintf(&b, "# Ringkasan : rata-rata raw=%d, persen=%d%%, min=%d, max=%d\n",
			s.AvgRaw, s.AvgPct, s.MinRaw, s.MaxRaw)
	}
	b.WriteString("#\n# waktu (WIB)         soil_raw   soil_pct\n")
	for _, sm := range s.Samples {
		fmt.Fprintf(&b, "  %s   %8d   %5d%%\n",
			sm.At.In(Jakarta).Format("2006-01-02 15:04:05"), sm.SoilRaw, sm.SoilPct)
	}
	return b.String()
}
