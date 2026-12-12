package calibration

import (
	"bytes"
	"context"
	"log/slog"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"kira/server/internal/model"
)

func testSession() Session {
	start := time.Date(2026, 12, 12, 14, 30, 0, 0, Jakarta)
	s := Session{
		ID:         "20261212-143000",
		StartedAt:  start,
		EndedAt:    start.Add(15 * time.Second),
		Date:       "12-12-2026",
		Time:       "14:30",
		DeviceID:   "kira-01-dev",
		Status:     StatusOK,
		Mode:       "auto",
		ProbeAngle: 25,
		DistanceCm: 8,
		AvgRaw:     2100,
		AvgPct:     42,
		MinRaw:     2050,
		MaxRaw:     2150,
	}
	for i := 0; i < 5; i++ {
		s.Samples = append(s.Samples, Sample{
			At:      start.Add(time.Duration(i) * 2 * time.Second),
			SoilRaw: 2050 + i*25,
			SoilPct: 42 + i,
		})
	}
	return s
}

func TestBuildPDF(t *testing.T) {
	pdf, err := BuildPDF(testSession())
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.HasPrefix(pdf, []byte("%PDF-1.4")) {
		t.Fatal("bukan PDF")
	}
	if !bytes.HasSuffix(pdf, []byte("%%EOF\n")) {
		t.Fatal("trailer PDF tidak lengkap")
	}
	for _, want := range []string{"startxref", "KIRA", "20261212-143000", "Lembap"} {
		if !bytes.Contains(pdf, []byte(want)) {
			t.Fatalf("PDF tidak memuat %q", want)
		}
	}
	for _, b := range pdf {
		if b > 126 {
			t.Fatalf("PDF berisi byte non-ASCII: %d", b)
		}
	}
}

func TestBuildPDFLotsOfSamples(t *testing.T) {
	s := testSession()
	start := s.StartedAt
	s.Samples = nil
	for i := 0; i < 120; i++ {
		s.Samples = append(s.Samples, Sample{
			At:      start.Add(time.Duration(i) * time.Minute),
			SoilRaw: 2000 + i,
			SoilPct: i % 100,
		})
	}
	pdf, err := BuildPDF(s)
	if err != nil {
		t.Fatal(err)
	}
	if n := bytes.Count(pdf, []byte("/Type /Page ")); n < 2 {
		t.Fatalf("harus lebih dari satu halaman, dapat %d", n)
	}
}

func TestRecorderSaveListGet(t *testing.T) {
	dir := t.TempDir()
	log := slog.New(slog.NewTextHandler(os.Stderr, nil))
	r, err := New(dir, 30*time.Minute, 15*time.Second,
		func() (model.Telemetry, bool) { return model.Telemetry{}, false },
		func() bool { return false }, log)
	if err != nil {
		t.Fatal(err)
	}

	s := testSession()
	s.DeltaPct = intPtr(-3)
	if err := r.save(&s); err != nil {
		t.Fatal(err)
	}

	list, err := r.List(10)
	if err != nil {
		t.Fatal(err)
	}
	if len(list) != 1 || list[0].ID != s.ID {
		t.Fatalf("list salah: %+v", list)
	}
	if list[0].LogPath != "2026/12/12/20261212-143000.log" {
		t.Fatalf("log path salah: %q", list[0].LogPath)
	}

	got, err := r.Get(s.ID)
	if err != nil {
		t.Fatal(err)
	}
	if got.AvgPct != 42 || len(got.Samples) != 5 {
		t.Fatalf("isi sesi salah: %+v", got)
	}
	if got.DeltaPct == nil || *got.DeltaPct != -3 {
		t.Fatalf("delta salah: %v", got.DeltaPct)
	}

	raw, err := os.ReadFile(filepath.Join(dir, "2026/12/12/20261212-143000.log"))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(raw), "14:30:00") {
		t.Fatalf("log tidak memuat jam: %s", raw)
	}
}

func TestRecorderRejectsBadID(t *testing.T) {
	r, err := New(t.TempDir(), time.Minute, time.Second,
		func() (model.Telemetry, bool) { return model.Telemetry{}, false },
		func() bool { return false }, nil)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := r.Get("../../etc/passwd"); err != ErrInvalidID {
		t.Fatalf("harus ErrInvalidID, dapat %v", err)
	}
}

func TestNextBoundary(t *testing.T) {
	loc := Jakarta
	now := time.Date(2026, 12, 12, 14, 7, 0, 0, loc)
	next := nextBoundary(now, 30*time.Minute)
	want := time.Date(2026, 12, 12, 14, 30, 0, 0, loc)
	if !next.Equal(want) {
		t.Fatalf("next = %v, want %v", next, want)
	}
	now = time.Date(2026, 12, 12, 23, 45, 0, 0, loc)
	next = nextBoundary(now, 30*time.Minute)
	want = time.Date(2026, 12, 13, 0, 0, 0, 0, loc)
	if !next.Equal(want) {
		t.Fatalf("next tengah malam = %v, want %v", next, want)
	}
}

func TestRunOnceCollectsTelemetry(t *testing.T) {
	dir := t.TempDir()
	now := time.Now()
	r, err := New(dir, 30*time.Minute, 30*time.Millisecond,
		func() (model.Telemetry, bool) {
			return model.Telemetry{
				DeviceID:  "dev",
				Soil:      55,
				SoilRaw:   1800,
				Ch2:       25,
				Mode:      "auto",
				CreatedAt: time.Now().UTC(),
			}, true
		},
		func() bool { return true }, slog.Default())
	if err != nil {
		t.Fatal(err)
	}
	if r.sample > 30*time.Millisecond {
		r.sample = 10 * time.Millisecond
	}
	_ = now

	sess, err := r.RunOnce(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if sess.Status != StatusOK || len(sess.Samples) == 0 {
		t.Fatalf("sesi tidak berisi sampel: %+v", sess)
	}
	if sess.AvgPct != 55 || sess.DeviceID != "dev" {
		t.Fatalf("ringkasan salah: %+v", sess)
	}
}

func intPtr(v int) *int { return &v }
