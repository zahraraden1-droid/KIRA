package httpapi

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"time"

	"github.com/go-chi/chi/v5"

	"kira/server/internal/calibration"
)

// calibrationList mengembalikan sesi log terbaru (tanpa rincian sampel).
func (a *API) calibrationList(w http.ResponseWriter, r *http.Request) {
	limit := 60
	if v := r.URL.Query().Get("limit"); v != "" {
		if n, err := strconv.Atoi(v); err == nil && n > 0 && n <= 500 {
			limit = n
		}
	}

	sessions, err := a.cal.List(limit)
	if err != nil {
		a.log.Error("gagal membaca log kalibrasi", "err", err)
		writeError(w, http.StatusInternalServerError, "gagal membaca log kalibrasi")
		return
	}
	for i := range sessions {
		sessions[i].Samples = nil
	}
	if sessions == nil {
		sessions = []calibration.Session{}
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"sessions":        sessions,
		"nextRunAt":       a.cal.NextRun(),
		"intervalMinutes": int(a.cal.Interval().Minutes()),
		"windowSeconds":   int(a.cal.Window().Seconds()),
		"dryPct":          calibration.DryPct,
	})
}

// calibrationGet mengembalikan satu sesi lengkap dengan sampel.
func (a *API) calibrationGet(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	sess, err := a.cal.Get(id)
	if err != nil {
		a.calibrationError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"session": sess})
}

// calibrationPDF mengunduh laporan PDF satu sesi.
func (a *API) calibrationPDF(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	sess, err := a.cal.Get(id)
	if err != nil {
		a.calibrationError(w, err)
		return
	}

	pdf, err := calibration.BuildPDF(sess)
	if err != nil {
		a.log.Error("gagal membuat PDF kalibrasi", "err", err, "id", id)
		writeError(w, http.StatusInternalServerError, "gagal membuat PDF")
		return
	}

	w.Header().Set("Content-Type", "application/pdf")
	w.Header().Set("Content-Disposition",
		fmt.Sprintf(`attachment; filename="kalibrasi-probe-%s.pdf"`, id))
	w.Header().Set("Content-Length", strconv.Itoa(len(pdf)))
	w.Header().Set("Cache-Control", "no-store")
	_, _ = w.Write(pdf)
}

// calibrationRun menjalankan sesi sekarang (tombol "Jalankan sekarang").
func (a *API) calibrationRun(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), a.cal.Window()+15*time.Second)
	defer cancel()

	sess, err := a.cal.RunOnce(ctx)
	if err != nil {
		a.log.Error("gagal menjalankan sesi kalibrasi", "err", err)
		writeError(w, http.StatusBadGateway, "gagal menjalankan sesi kalibrasi")
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"session": sess})
}

func (a *API) calibrationError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, calibration.ErrInvalidID):
		writeError(w, http.StatusBadRequest, "id sesi tidak valid")
	case errors.Is(err, calibration.ErrNotFound):
		writeError(w, http.StatusNotFound, "sesi kalibrasi tidak ditemukan")
	default:
		a.log.Error("gagal membaca sesi kalibrasi", "err", err)
		writeError(w, http.StatusInternalServerError, "gagal membaca sesi kalibrasi")
	}
}
