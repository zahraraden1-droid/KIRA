package calibration

import (
	"bytes"
	"fmt"
	"strconv"
	"strings"
	"time"
)

// Generator PDF kecil tanpa dependensi eksternal: cukup teks, garis, dan
// kotak untuk laporan satu sesi kalibrasi.
const (
	pageW  = 595.28 // A4
	pageH  = 841.89
	margin = 46.0
)

type rgb struct{ r, g, b float64 }

var (
	colInk     = rgb{0.09, 0.15, 0.19}
	colMuted   = rgb{0.42, 0.48, 0.51}
	colLine    = rgb{0.85, 0.88, 0.87}
	colPanel   = rgb{0.95, 0.97, 0.96}
	colHead    = rgb{0.06, 0.17, 0.23}
	colHeadTxt = rgb{0.94, 0.98, 0.97}
	colAqua    = rgb{0.16, 0.72, 0.66}
	colOk      = rgb{0.13, 0.55, 0.42}
	colWarn    = rgb{0.78, 0.52, 0.12}
	colBad     = rgb{0.72, 0.27, 0.28}
	colWhite   = rgb{1, 1, 1}
)

type pdfPage struct{ ops []string }

type pdfDoc struct {
	pages []*pdfPage
	y     float64
}

func newPDF() *pdfDoc {
	d := &pdfDoc{}
	d.newPage(true)
	return d
}

func (d *pdfDoc) page() *pdfPage { return d.pages[len(d.pages)-1] }

func (d *pdfDoc) add(op string) { p := d.page(); p.ops = append(p.ops, op) }

func (d *pdfDoc) newPage(first bool) {
	d.pages = append(d.pages, &pdfPage{})
	d.y = pageH - margin
	if first {
		d.headerBand()
	} else {
		d.contHeader()
	}
}

func (d *pdfDoc) headerBand() {
	d.rect(0, pageH-78, pageW, 78, colHead)
	d.text(margin, pageH-37, 20, true, colWhite, "KIRA - Log Kalibrasi Probe Tanah")
	d.text(margin, pageH-57, 9.5, false, rgb{0.72, 0.85, 0.82}, "Catatan kelembapan tanah otomatis setiap 30 menit")
	d.text(pageW-margin-150, pageH-37, 9, true, colHeadTxt, "LAPORAN SESI")
	d.text(pageW-margin-150, pageH-54, 8.5, false, rgb{0.72, 0.85, 0.82}, "Sensor kapasitif tanah")
	d.y = pageH - 102
}

func (d *pdfDoc) contHeader() {
	d.text(margin, pageH-40, 10, true, colHead, "KIRA - Log Kalibrasi Probe Tanah")
	d.text(pageW-margin-180, pageH-40, 8.5, false, colMuted, "lanjutan rincian sampel")
	d.hline(margin, pageH-48, pageW-margin, colLine)
	d.y = pageH - 66
}

func (d *pdfDoc) text(x, y, size float64, bold bool, color rgb, s string) {
	font := "F1"
	if bold {
		font = "F2"
	}
	d.add(fmt.Sprintf(
		"BT /%s %.2f Tf %.4f %.4f %.4f rg 1 0 0 1 %.2f %.2f Tm (%s) Tj ET",
		font, size, color.r, color.g, color.b, x, y, escapePDF(ascii(s)),
	))
}

func (d *pdfDoc) rect(x, y, w, h float64, c rgb) {
	d.add(fmt.Sprintf("%.4f %.4f %.4f rg %.2f %.2f %.2f %.2f re f", c.r, c.g, c.b, x, y, w, h))
}

func (d *pdfDoc) hline(x1, y, x2 float64, c rgb) {
	d.add(fmt.Sprintf("%.4f %.4f %.4f RG 0.7 w %.2f %.2f m %.2f %.2f l S", c.r, c.g, c.b, x1, y, x2, y))
}

func (d *pdfDoc) vline(x, y1, y2 float64, c rgb) {
	d.add(fmt.Sprintf("%.4f %.4f %.4f RG 0.7 w %.2f %.2f m %.2f %.2f l S", c.r, c.g, c.b, x, y1, x, y2))
}

// BuildPDF menyusun laporan PDF untuk satu sesi.
func BuildPDF(s Session) ([]byte, error) {
	d := newPDF()
	loc := Jakarta
	start := s.StartedAt.In(loc)
	end := s.EndedAt.In(loc)

	// ---- identitas sesi -------------------------------------------------
	d.text(margin, d.y, 13, true, colInk, "Sesi "+s.ID)
	d.y -= 20
	d.text(margin, d.y, 9, false, colMuted, "Dibuat otomatis oleh server KIRA (zona waktu WIB)")
	d.y -= 16

	info := [][2]string{
		{"Tanggal", tanggalID(start)},
		{"Jam mulai", start.Format("15:04:05") + " WIB"},
		{"Jam selesai", end.Format("15:04:05") + " WIB"},
		{"Status", statusLabel(s)},
		{"Device", fallback(s.DeviceID, "-")},
		{"Mode robot", fallback(s.Mode, "-")},
		{"Sudut probe", fmt.Sprintf("%d derajat", s.ProbeAngle)},
		{"Jarak ultrasonik", fmt.Sprintf("%d cm", s.DistanceCm)},
	}

	panelH := 22.0
	rowH := 16.0
	boxH := rowH*float64((len(info)+1)/2) + panelH
	boxTop := d.y
	d.rect(margin, boxTop-boxH, pageW-margin*2, boxH, colPanel)
	d.y = boxTop - 14
	for i := 0; i < len(info); i += 2 {
		for col := 0; col < 2 && i+col < len(info); col++ {
			item := info[i+col]
			x := margin + 12 + float64(col)*250
			d.text(x, d.y, 7.5, true, colMuted, strings.ToUpper(item[0]))
			d.text(x+92, d.y, 9, false, colInk, item[1])
		}
		d.y -= rowH
	}
	d.y = boxTop - boxH - 18

	// ---- ringkasan -------------------------------------------------------
	d.text(margin, d.y, 10.5, true, colInk, "Ringkasan pengukuran")
	d.y -= 10

	cards := []struct {
		label string
		value string
		note  string
	}{
		{"RATA-RATA TANAH", pctText(s), kondisi(s.AvgPct)},
		{"RAW RATA-RATA", fmt.Sprintf("%d", s.AvgRaw), "nilai ADC 12-bit"},
		{"RAW MIN", fmt.Sprintf("%d", s.MinRaw), "paling basah"},
		{"RAW MAX", fmt.Sprintf("%d", s.MaxRaw), "paling kering"},
		{"JUMLAH SAMPEL", fmt.Sprintf("%d", len(s.Samples)), "telemetry sesi ini"},
		{"PERUBAHAN", deltaText(s.DeltaPct), "vs sesi sebelumnya"},
	}
	gap := 8.0
	cardW := (pageW - margin*2 - gap*float64(len(cards)-1)) / float64(len(cards))
	cardH := 52.0
	cardTop := d.y
	for i, c := range cards {
		x := margin + float64(i)*(cardW+gap)
		d.rect(x, cardTop-cardH, cardW, cardH, colPanel)
		d.rect(x, cardTop-cardH, 3, cardH, accentFor(i))
		d.text(x+9, cardTop-14, 6.4, true, colMuted, c.label)
		d.text(x+9, cardTop-33, 15, true, colInk, c.value)
		d.text(x+9, cardTop-45, 6.6, false, colMuted, c.note)
	}
	d.y = cardTop - cardH - 20

	if s.Reason != "" {
		d.text(margin, d.y, 8.5, false, colMuted, "Catatan: "+s.Reason)
		d.y -= 16
	}

	// ---- tabel sampel ----------------------------------------------------
	d.text(margin, d.y, 10.5, true, colInk, "Rincian telemetry")
	d.y -= 14
	drawTableHeader(d)

	if len(s.Samples) == 0 {
		d.text(margin+8, d.y-14, 9, false, colMuted, "Tidak ada sampel telemetry pada sesi ini.")
		d.y -= 26
	}

	for i, sm := range s.Samples {
		if d.y < 78 {
			d.newPage(false)
			drawTableHeader(d)
		}
		rowTop := d.y
		if i%2 == 1 {
			d.rect(margin, rowTop-17, pageW-margin*2, 17, rgb{0.975, 0.985, 0.98})
		}
		at := sm.At.In(loc)
		d.text(margin+8, rowTop-12, 8.5, false, colInk, fmt.Sprintf("%d", i+1))
		d.text(margin+38, rowTop-12, 8.5, false, colInk, at.Format("02-01-2006 15:04:05"))
		d.text(margin+178, rowTop-12, 8.5, false, colInk, fmt.Sprintf("%d", sm.SoilRaw))
		d.text(margin+258, rowTop-12, 8.5, true, colInk, fmt.Sprintf("%d%%", sm.SoilPct))
		d.text(margin+330, rowTop-12, 8.5, false, colInk, kondisi(sm.SoilPct))
		d.text(margin+430, rowTop-12, 8, false, colMuted, bar(sm.SoilPct))
		d.hline(margin, rowTop-17, pageW-margin, colLine)
		d.y -= 17
	}

	// ---- catatan kaki ----------------------------------------------------
	d.y -= 14
	d.hline(margin, d.y, pageW-margin, colLine)
	d.y -= 13
	d.text(margin, d.y, 7.5, false, colMuted,
		"Ambang kering laporan: < "+strconv.Itoa(DryPct)+"%. Nilai persen tinggi = tanah lebih basah.")
	d.text(margin, d.y-11, 7.5, false, colMuted,
		"Data berasal dari telemetry sensor tanah ESP32 Dev yang tersimpan di server KIRA.")

	// Footer semua halaman.
	total := len(d.pages)
	generated := time.Now().In(loc).Format("02-01-2006 15:04 WIB")
	for i, p := range d.pages {
		p.ops = append(p.ops,
			fmt.Sprintf("%.4f %.4f %.4f RG 0.6 w %.2f 40 m %.2f 40 l S", colLine.r, colLine.g, colLine.b, margin, pageW-margin),
		)
		p.ops = append(p.ops, textOp(margin, 28, 7.5, false, colMuted,
			"KIRA - Sistem Monitoring Tanaman  |  dibuat "+generated))
		p.ops = append(p.ops, textOp(pageW-margin-90, 28, 7.5, false, colMuted,
			fmt.Sprintf("Halaman %d dari %d", i+1, total)))
	}

	return assemblePDF(d.pages)
}

func drawTableHeader(d *pdfDoc) {
	top := d.y
	d.rect(margin, top-20, pageW-margin*2, 20, rgb{0.88, 0.94, 0.92})
	d.text(margin+8, top-14, 8, true, colHead, "NO")
	d.text(margin+38, top-14, 8, true, colHead, "WAKTU (WIB)")
	d.text(margin+178, top-14, 8, true, colHead, "SOIL RAW")
	d.text(margin+258, top-14, 8, true, colHead, "SOIL %")
	d.text(margin+330, top-14, 8, true, colHead, "KONDISI")
	d.text(margin+430, top-14, 8, true, colHead, "KELEMBAPAN")
	d.hline(margin, top-20, pageW-margin, colLine)
	d.y = top - 20
}

func textOp(x, y, size float64, bold bool, color rgb, s string) string {
	font := "F1"
	if bold {
		font = "F2"
	}
	return fmt.Sprintf("BT /%s %.2f Tf %.4f %.4f %.4f rg 1 0 0 1 %.2f %.2f Tm (%s) Tj ET",
		font, size, color.r, color.g, color.b, x, y, escapePDF(ascii(s)))
}

func assemblePDF(pages []*pdfPage) ([]byte, error) {
	const (
		objCatalog = 1
		objPages   = 2
		objFont    = 3
		objFontB   = 4
		firstPage  = 5
	)
	total := firstPage + len(pages)*2
	objects := make(map[int]string, total)

	var kids []string
	for i, p := range pages {
		pageID := firstPage + i*2
		contentID := pageID + 1
		kids = append(kids, fmt.Sprintf("%d 0 R", pageID))

		content := strings.Join(p.ops, "\n")
		objects[pageID] = fmt.Sprintf(
			"<< /Type /Page /Parent %d 0 R /MediaBox [0 0 %.2f %.2f] "+
				"/Resources << /Font << /F1 %d 0 R /F2 %d 0 R >> >> /Contents %d 0 R >>",
			objPages, pageW, pageH, objFont, objFontB, contentID,
		)
		objects[contentID] = fmt.Sprintf("<< /Length %d >>\nstream\n%s\nendstream", len(content), content)
	}

	objects[objCatalog] = fmt.Sprintf("<< /Type /Catalog /Pages %d 0 R >>", objPages)
	objects[objPages] = fmt.Sprintf("<< /Type /Pages /Kids [%s] /Count %d >>", strings.Join(kids, " "), len(pages))
	objects[objFont] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"
	objects[objFontB] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"

	var buf bytes.Buffer
	buf.WriteString("%PDF-1.4\n")
	offsets := make([]int, total)
	for id := 1; id < total; id++ {
		body, ok := objects[id]
		if !ok {
			continue
		}
		offsets[id] = buf.Len()
		fmt.Fprintf(&buf, "%d 0 obj\n%s\nendobj\n", id, body)
	}

	xref := buf.Len()
	fmt.Fprintf(&buf, "xref\n0 %d\n", total)
	buf.WriteString("0000000000 65535 f \n")
	for id := 1; id < total; id++ {
		if _, ok := objects[id]; !ok {
			buf.WriteString("0000000000 65535 f \n")
			continue
		}
		fmt.Fprintf(&buf, "%010d 00000 n \n", offsets[id])
	}
	fmt.Fprintf(&buf, "trailer\n<< /Size %d /Root %d 0 R >>\nstartxref\n%d\n%%%%EOF\n",
		total, objCatalog, xref)
	return buf.Bytes(), nil
}

func escapePDF(s string) string {
	r := strings.NewReplacer(`\`, `\\`, `(`, `\(`, `)`, `\)`)
	return r.Replace(s)
}

func ascii(s string) string {
	out := make([]rune, 0, len(s))
	for _, r := range s {
		if r >= 32 && r <= 126 {
			out = append(out, r)
		} else if r == '\n' || r == '\t' {
			out = append(out, ' ')
		} else {
			out = append(out, '?')
		}
	}
	return string(out)
}

func statusLabel(s Session) string {
	switch s.Status {
	case StatusOK:
		return "Berhasil - data telemetry tercatat"
	case StatusOffline:
		return "Gagal - ESP32 Dev offline"
	case StatusEmpty:
		return "Kosong - tidak ada telemetry segar"
	default:
		return fallback(s.Status, "-")
	}
}

func pctText(s Session) string {
	if s.Status != StatusOK {
		return "-"
	}
	return fmt.Sprintf("%d%%", s.AvgPct)
}

func deltaText(d *int) string {
	if d == nil {
		return "-"
	}
	if *d > 0 {
		return fmt.Sprintf("+%d%%", *d)
	}
	return fmt.Sprintf("%d%%", *d)
}

func kondisi(pct int) string {
	switch {
	case pct >= 60:
		return "Basah"
	case pct >= 30:
		return "Lembap"
	case pct >= DryPct:
		return "Mulai kering"
	default:
		return "Kering"
	}
}

func accentFor(i int) rgb {
	switch i {
	case 0:
		return colAqua
	case 4:
		return colHead
	case 5:
		return colWarn
	default:
		return rgb{0.36, 0.55, 0.40}
	}
}

func bar(pct int) string {
	n := pct / 10
	if n < 0 {
		n = 0
	}
	if n > 10 {
		n = 10
	}
	return strings.Repeat("|", n) + strings.Repeat(".", 10-n)
}

func fallback(v, def string) string {
	if strings.TrimSpace(v) == "" {
		return def
	}
	return v
}

var hariID = [...]string{"Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"}
var bulanID = [...]string{"Januari", "Februari", "Maret", "April", "Mei", "Juni",
	"Juli", "Agustus", "September", "Oktober", "November", "Desember"}

func tanggalID(t time.Time) string {
	return fmt.Sprintf("%s, %d %s %d", hariID[t.Weekday()], t.Day(), bulanID[t.Month()-1], t.Year())
}
