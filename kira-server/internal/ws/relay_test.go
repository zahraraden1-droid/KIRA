package ws

import (
	"bytes"
	"encoding/base64"
	"strconv"
	"strings"
	"testing"
)

// TestEnqueueDeviceChunksForRelay memastikan gateway radio menerima mapping
// besar sebagai potongan RCH:<seq>:<last>:<base64> yang bisa disusun ulang.
func TestEnqueueDeviceChunksForRelay(t *testing.T) {
	c := &Client{relay: true, send: make(chan []byte, 64)}

	data := make([]byte, 8000)
	for i := range data {
		data[i] = byte('a' + i%26)
	}
	c.enqueueDevice(data)

	var got []byte
	last := false
	for !last {
		select {
		case msg := <-c.send:
			if !bytes.HasPrefix(msg, []byte("RCH:")) {
				t.Fatalf("pesan bukan potongan: %q", msg[:min(len(msg), 20)])
			}
			parts := strings.SplitN(string(msg[4:]), ":", 3)
			if len(parts) != 3 {
				t.Fatalf("format potongan salah: %q", msg)
			}
			if _, err := strconv.Atoi(parts[0]); err != nil {
				t.Fatalf("seq bukan angka: %q", parts[0])
			}
			chunk, err := base64.StdEncoding.DecodeString(parts[2])
			if err != nil {
				t.Fatalf("base64 salah: %v", err)
			}
			got = append(got, chunk...)
			last = parts[1] == "1"
		default:
			t.Fatal("potongan belum lengkap")
		}
	}
	if !bytes.Equal(got, data) {
		t.Fatalf("hasil susunan %d byte, mau %d byte", len(got), len(data))
	}
}

func TestEnqueueDeviceRawForNonRelay(t *testing.T) {
	c := &Client{send: make(chan []byte, 4)}
	data := bytes.Repeat([]byte("x"), relayChunkSize+10)
	c.enqueueDevice(data)

	select {
	case msg := <-c.send:
		if !bytes.Equal(msg, data) {
			t.Fatal("device non-relay harus menerima pesan utuh")
		}
	default:
		t.Fatal("tidak ada pesan")
	}
}

func TestEnqueueDeviceSmallStaysRaw(t *testing.T) {
	c := &Client{relay: true, send: make(chan []byte, 4)}
	data := []byte(`{"type":"servo","ch0":90}`)
	c.enqueueDevice(data)

	select {
	case msg := <-c.send:
		if !bytes.Equal(msg, data) {
			t.Fatalf("pesan kecil berubah: %q", msg)
		}
	default:
		t.Fatal("tidak ada pesan")
	}
}
