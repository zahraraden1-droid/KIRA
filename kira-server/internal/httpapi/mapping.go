package httpapi

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

// Batas kecil supaya dokumen JSON tetap muat di RAM ESP32 saat diparse
// (firmware menyimpan maksimal 48 langkah).
const maxMappingBytes = 32 << 10 // 32 KB

// MappingMeta adalah ringkasan file mapping yang sedang aktif.
type MappingMeta struct {
	Filename  string    `json:"filename"`
	Size      int       `json:"size"`
	UpdatedAt time.Time `json:"updatedAt"`
	Name      string    `json:"name,omitempty"`
	Steps     int       `json:"steps"`
	Loop      bool      `json:"loop"`
}

// mappingStore menyimpan SATU file mapping terakhir. Upload baru akan
// mengganti file lama (tidak menumpuk riwayat).
type mappingStore struct {
	mu   sync.RWMutex
	file string
	raw  []byte
	meta MappingMeta
}

func newMappingStore(file string) *mappingStore {
	m := &mappingStore{file: file}
	m.load()
	return m
}

func (m *mappingStore) load() {
	b, err := os.ReadFile(m.file)
	if err != nil || len(b) == 0 {
		return
	}
	if err := m.set(b, filepath.Base(m.file), time.Now()); err != nil {
		// File rusak tidak boleh membuat server gagal start.
		_ = os.Remove(m.file)
	}
}

func (m *mappingStore) set(raw []byte, filename string, updatedAt time.Time) error {
	raw = []byte(strings.TrimSpace(string(raw)))
	if len(raw) == 0 {
		return errors.New("file mapping kosong")
	}
	if len(raw) > maxMappingBytes {
		return errors.New("file mapping terlalu besar (maks. 32 KB)")
	}
	if !json.Valid(raw) {
		return errors.New("file mapping bukan JSON yang valid")
	}

	var doc struct {
		Name  string            `json:"name"`
		Loop  *bool             `json:"loop"`
		Steps []json.RawMessage `json:"steps"`
	}
	if err := json.Unmarshal(raw, &doc); err != nil {
		return errors.New("file mapping harus berupa objek JSON")
	}
	if doc.Steps == nil {
		return errors.New("file mapping wajib punya array \"steps\"")
	}
	if len(doc.Steps) == 0 {
		return errors.New("array \"steps\" masih kosong")
	}
	if len(doc.Steps) > 48 {
		return errors.New("terlalu banyak langkah (maks. 48)")
	}

	loop := true
	if doc.Loop != nil {
		loop = *doc.Loop
	}
	if strings.TrimSpace(filename) == "" {
		filename = "mapping.json"
	}
	filename = filepath.Base(filename)
	if !strings.HasSuffix(strings.ToLower(filename), ".json") {
		filename += ".json"
	}

	if err := os.MkdirAll(filepath.Dir(m.file), 0o755); err != nil {
		return err
	}
	if err := os.WriteFile(m.file, raw, 0o644); err != nil {
		return err
	}

	m.mu.Lock()
	m.raw = append([]byte(nil), raw...)
	m.meta = MappingMeta{
		Filename:  filename,
		Size:      len(raw),
		UpdatedAt: updatedAt.UTC(),
		Name:      doc.Name,
		Steps:     len(doc.Steps),
		Loop:      loop,
	}
	m.mu.Unlock()
	return nil
}

func (m *mappingStore) get() ([]byte, MappingMeta) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	return append([]byte(nil), m.raw...), m.meta
}

func (m *mappingStore) clear() error {
	m.mu.Lock()
	m.raw = nil
	m.meta = MappingMeta{}
	m.mu.Unlock()
	if err := os.Remove(m.file); err != nil && !errors.Is(err, os.ErrNotExist) {
		return err
	}
	return nil
}

// GET /api/mapping (sesi) — file mapping aktif + metadata.
func (a *API) mappingGet(w http.ResponseWriter, r *http.Request) {
	raw, meta := a.mapping.get()
	if len(raw) == 0 {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"mapping": json.RawMessage(raw),
		"meta":    meta,
	})
}

// POST /api/mapping (sesi) — unggah satu file JSON (multipart field "file"
// atau body JSON mentah). File lama langsung diganti.
func (a *API) mappingUpload(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, maxMappingBytes+8<<10)

	var raw []byte
	var filename string

	if strings.HasPrefix(r.Header.Get("Content-Type"), "multipart/form-data") {
		if err := r.ParseMultipartForm(maxMappingBytes + 8<<10); err != nil {
			writeError(w, http.StatusBadRequest, "multipart tidak valid")
			return
		}
		file, header, err := r.FormFile("file")
		if err != nil {
			file, header, err = r.FormFile("mapping")
		}
		if err != nil {
			writeError(w, http.StatusBadRequest, "field file wajib ada")
			return
		}
		defer file.Close()
		raw, err = io.ReadAll(io.LimitReader(file, maxMappingBytes+1))
		if err != nil {
			writeError(w, http.StatusBadRequest, "gagal membaca file")
			return
		}
		filename = header.Filename
	} else {
		var err error
		raw, err = io.ReadAll(io.LimitReader(r.Body, maxMappingBytes+1))
		if err != nil {
			writeError(w, http.StatusBadRequest, "gagal membaca body")
			return
		}
		filename = firstNonEmpty(r.URL.Query().Get("filename"), "mapping.json")
	}

	if err := a.mapping.set(raw, filename, time.Now()); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	raw, meta := a.mapping.get()
	a.hub.SetMapping(raw)
	a.hub.BroadcastMapping(raw)
	a.hub.Broadcast(map[string]any{
		"type": "mapping_updated",
		"meta": meta,
	})
	a.log.Info("mapping diperbarui", "file", meta.Filename, "steps", meta.Steps, "bytes", meta.Size)
	writeJSON(w, http.StatusCreated, map[string]any{
		"mapping": json.RawMessage(raw),
		"meta":    meta,
	})
}

// DELETE /api/mapping (sesi) — hapus mapping aktif.
func (a *API) mappingDelete(w http.ResponseWriter, r *http.Request) {
	if err := a.mapping.clear(); err != nil {
		writeError(w, http.StatusInternalServerError, "gagal menghapus mapping")
		return
	}
	a.hub.SetMapping(nil)
	a.hub.BroadcastMappingClear()
	a.hub.Broadcast(map[string]any{"type": "mapping_updated", "meta": nil})
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}
