package ws

import (
	"encoding/json"
	"io"
	"log/slog"
	"testing"
	"time"

	"kira/server/internal/model"
)

func testHub() *Hub {
	return &Hub{
		log:        slog.New(slog.NewTextHandler(io.Discard, nil)),
		clients:    map[*Client]struct{}{},
		devices:    map[string]*Client{},
		lastSeen:   map[string]time.Time{},
		deviceInfo: map[string]model.Device{},
	}
}

func addDevice(h *Hub, id, kind string) *Client {
	c := &Client{hub: h, role: RoleDevice, deviceID: id, send: make(chan []byte, 16)}
	h.devices[id] = c
	h.deviceInfo[id] = model.Device{ID: id, Kind: kind}
	return c
}

// Perintah gerak tidak boleh dianggap terkirim hanya karena CAM online.
// Sebelumnya CAM yang online membuat dashboard menerima ack, padahal ESP32 Dev
// (yang satu-satunya bisa menggerakkan motor) sedang mati.
func TestMoveWithoutControllerReturnsError(t *testing.T) {
	h := testHub()
	addDevice(h, "kira-01-cam", "esp32cam")
	dash := &Client{hub: h, role: RoleDashboard, send: make(chan []byte, 8)}

	h.handleDashboard(dash, []byte(`{"type":"move","dir":"forward"}`), "move")

	select {
	case raw := <-dash.send:
		var msg map[string]any
		if err := json.Unmarshal(raw, &msg); err != nil {
			t.Fatalf("json tidak valid: %v", err)
		}
		if msg["type"] != "error" {
			t.Fatalf("harus error, dapat %v", msg["type"])
		}
		if msg["message"] == "" {
			t.Fatal("pesan error kosong")
		}
	default:
		t.Fatal("dashboard tidak menerima balasan")
	}
}

func TestMoveGoesToControllerOnly(t *testing.T) {
	h := testHub()
	cam := addDevice(h, "kira-01-cam", "esp32cam")
	dev := addDevice(h, "kira-01-dev", "esp32dev")
	dash := &Client{hub: h, role: RoleDashboard, send: make(chan []byte, 8)}

	h.handleDashboard(dash, []byte(`{"type":"move","dir":"forward"}`), "move")

	if len(cam.send) != 0 {
		t.Fatal("perintah gerak tidak boleh dikirim ke CAM")
	}
	select {
	case <-dev.send:
	default:
		t.Fatal("perintah gerak tidak sampai ke controller")
	}
	select {
	case raw := <-dash.send:
		var msg map[string]any
		if err := json.Unmarshal(raw, &msg); err != nil {
			t.Fatalf("json tidak valid: %v", err)
		}
		if msg["type"] != "ack" {
			t.Fatalf("harus ack, dapat %v", msg["type"])
		}
	default:
		t.Fatal("dashboard tidak menerima ack")
	}
}

func TestPowerWithoutCamReturnsError(t *testing.T) {
	h := testHub()
	addDevice(h, "kira-01-dev", "esp32dev")
	dash := &Client{hub: h, role: RoleDashboard, send: make(chan []byte, 8)}

	h.handleDashboard(dash, []byte(`{"type":"power","on":true}`), "power")

	select {
	case raw := <-dash.send:
		var msg map[string]any
		if err := json.Unmarshal(raw, &msg); err != nil {
			t.Fatalf("json tidak valid: %v", err)
		}
		if msg["type"] != "error" {
			t.Fatalf("harus error, dapat %v", msg["type"])
		}
	default:
		t.Fatal("dashboard tidak menerima balasan")
	}
}

func TestPowerGoesToCamOnly(t *testing.T) {
	h := testHub()
	cam := addDevice(h, "kira-01-cam", "esp32cam")
	dev := addDevice(h, "kira-01-dev", "esp32dev")
	dash := &Client{hub: h, role: RoleDashboard, send: make(chan []byte, 8)}

	h.handleDashboard(dash, []byte(`{"type":"power","on":true}`), "power")

	if len(dev.send) != 0 {
		t.Fatal("perintah relay tidak boleh dikirim ke controller")
	}
	select {
	case <-cam.send:
	default:
		t.Fatal("perintah relay tidak sampai ke CAM")
	}
}
