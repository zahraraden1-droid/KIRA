/* =====================================================================
   ESP32 — Gateway Radio NRF24L01 untuk KIRA (WiFi / WebSocket)

   Fungsi:
     Menjembatani backend KIRA (Go) dengan robot ESP32 Dev yang
     dikendalikan lewat radio NRF24L01.

       Server  <--WiFi/WebSocket-->  ESP32 Gateway  <--NRF24-->  Robot

     Gateway terhubung ke hub backend seperti device biasa (token sama
     dengan ESP32-CAM / Dev lama). Pesan robot diteruskan apa adanya ke
     server, dan perintah dashboard diteruskan apa adanya ke robot.
     Jadi backend tidak perlu tahu bahwa jalurnya radio.

   Catatan penting:
     - NRF24L01 BUKAN LoRa. Jangkauannya puluhan meter (Line of Sight),
       bukan kilometer. Modul ini dipilih sesuai permintaan; bila butuh
       jangkauan jauh, ganti ke modul LoRa (E32/SX127x).
     - Gateway ini hanya memperpanjang jalur robot -> gateway. Gateway
       sendiri harus berada dalam jangkauan WiFi server.
     - Kedua modul NRF24 memakai alamat & channel yang sama dengan
       firmware robot (lihat ESP32DevController.ino).
     - Beri kapasitor 10-100 uF langsung di VCC/GND modul NRF24.

   Wiring NRF24L01 -> ESP32 (VSPI bawaan):
     GND  -> GND
     VCC  -> 3.3 V (JANGAN 5 V)
     CE   -> GPIO 4
     CSN  -> GPIO 5
     SCK  -> GPIO 18
     MOSI -> GPIO 23
     MISO -> GPIO 19
     IRQ  -> tidak dipakai

   Upload: Board "ESP32 Dev Module".
   Salin secrets.example.h menjadi secrets.h lalu isi WiFi + token.
   ===================================================================== */

#include <Arduino.h>
#include <WiFi.h>
#include <WebSocketsClient.h>
#include <SPI.h>
#include <RF24.h>

#if __has_include("secrets.h")
#include "secrets.h"
#else
#define WIFI_SSID    "GANTI_SSID"
#define WIFI_PASS    "GANTI_PASSWORD"
#define BACKEND_HOST "192.168.1.10"
#define BACKEND_PORT 8080
#define DEVICE_TOKEN "ISI_SAMA_DENGAN_DEVICE_TOKEN_BACKEND"
#endif

/* ============================ KONFIGURASI ============================ */

#define FW_VERSION "2.0.0"

#define SERIAL_BAUD 115200

#define PIN_RADIO_CE   4
#define PIN_RADIO_CSN  5
#define PIN_RADIO_SCK  18
#define PIN_RADIO_MISO 19
#define PIN_RADIO_MOSI 23

#define RADIO_CHANNEL 100         // 2.500 GHz (di atas kanal WiFi 11)
#define RADIO_PA_LEVEL RF24_PA_HIGH
#define RADIO_DATA_RATE RF24_1MBPS

static const uint8_t ADDR_ROBOT[5] = {'K', 'I', 'R', 'A', '2'}; // gateway -> robot
static const uint8_t ADDR_GATEWAY[5] = {'K', 'I', 'R', 'A', '1'}; // robot -> gateway

// Pesan besar (mapping) dari server ditampung utuh lalu dipecah ke radio.
#define RADIO_MAX_MSG 34000
// Robot hanya mengirim telemetry/hello (kecil); 4 KB sudah sangat cukup.
#define RADIO_RX_MAX  4096
#define SMALL_MSG_MAX 512
#define SMALL_QUEUE   8

#define FRAG_HEADER 4
#define FRAG_START  0x01
#define FRAG_END    0x02

// Robot mengirim telemetry tiap 2 dtk dan hello tiap 5 dtk. Kalau 12 dtk
// tidak ada suara sama sekali, link radio dianggap putus.
#define RADIO_SILENCE_MS 12000

static const char *HELLO_REQ     = "{\"type\":\"hello_req\"}";
static const char *ROBOT_OFFLINE = "{\"type\":\"radio_link\",\"robotOnline\":false}";

/* ============================== GLOBAL =============================== */

RF24 radio(PIN_RADIO_CE, PIN_RADIO_CSN);
WebSocketsClient backend;

bool wsUp = false;
bool radioReady = false;
uint32_t lastRadioRetry = 0;

struct SmallMsg {
  uint16_t len;
  uint8_t data[SMALL_MSG_MAX];
};

SmallMsg smallQ[SMALL_QUEUE];
uint8_t smallHead = 0;
uint8_t smallTail = 0;
uint8_t smallCount = 0;

// Hanya satu pesan besar (mapping) yang ditampung.
uint8_t bigBuf[RADIO_MAX_MSG];
uint16_t bigLen = 0;
bool bigReady = false;

// Pengiriman radio: satu fragmen per loop supaya WebSocket tetap terlayani.
bool txActive = false;
const uint8_t *txData = nullptr;
uint16_t txTotal = 0;
uint16_t txSent = 0;
uint16_t txSeq = 0;
uint8_t txMsgId = 0;
uint8_t txAttempts = 0;
uint32_t txRetryAt = 0;
bool txBig = false;

// Penerimaan pesan dari robot.
uint8_t radioRxBuf[RADIO_RX_MAX];
uint16_t radioRxTotal = 0;
uint16_t radioRxLen = 0;
uint16_t radioRxExpect = 0;
uint8_t radioRxMsgId = 0;
bool radioRxActive = false;
uint32_t radioRxLast = 0;

// Perakitan potongan mapping dari server: "RCH:<seq>:<last>:<base64>".
bool chunkActive = false;
uint16_t chunkExpect = 0;

// Deteksi link robot hilang.
uint32_t lastRobotMsg = 0;
bool robotSeen = false;
bool robotOfflineSent = false;

/* =========================== PROTOTYPES ============================= */

bool initRadio();
void radioPoll();
void handleRadioFragment(const uint8_t *pkt, uint8_t n);
void txStep();
void startTx(const uint8_t *data, uint16_t len, bool isBig);
void finishTx(bool ok);
void enqueueSmall(const uint8_t *data, uint16_t len);
void queueOutgoing(const uint8_t *data, uint16_t len);
void handleRelayChunk(const uint8_t *payload, size_t length);
void onWsEvent(WStype_t type, uint8_t *payload, size_t length);

/* ============================== SETUP =============================== */

void setup() {
  Serial.begin(SERIAL_BAUD);
  delay(200);
  Serial.printf("\n== KIRA Radio Gateway %s ==\n", FW_VERSION);

  pinMode(PIN_RADIO_CE, OUTPUT);
  pinMode(PIN_RADIO_CSN, OUTPUT);
  digitalWrite(PIN_RADIO_CE, LOW);
  digitalWrite(PIN_RADIO_CSN, HIGH);

  radioReady = initRadio();
  if (!radioReady) {
    Serial.println("[RADIO] NRF24 tidak terdeteksi, periksa wiring 3.3V/SPI");
  } else {
    Serial.println("[RADIO] NRF24 siap");
  }

  WiFi.mode(WIFI_STA);
  WiFi.setHostname("esp32-radio-gw");
  WiFi.setAutoReconnect(true);
  WiFi.setSleep(false);
  WiFi.begin(WIFI_SSID, WIFI_PASS);

  Serial.print("[WIFI] connect");
  uint32_t t0 = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - t0 < 15000) {
    Serial.print('.');
    delay(400);
  }
  Serial.println();
  if (WiFi.status() == WL_CONNECTED) {
    Serial.print("[WIFI] IP: ");
    Serial.println(WiFi.localIP());
  } else {
    Serial.println("[WIFI] belum tersambung, reconnect otomatis aktif");
  }

  backend.onEvent(onWsEvent);
  backend.setReconnectInterval(5000);
  String path = String("/ws/device?token=") + DEVICE_TOKEN;
  backend.begin(BACKEND_HOST, BACKEND_PORT, path.c_str());
}

/* =============================== LOOP =============================== */

void loop() {
  backend.loop();

  if (!radioReady) {
    if (millis() - lastRadioRetry > 3000) {
      lastRadioRetry = millis();
      radioReady = initRadio();
      if (radioReady) Serial.println("[RADIO] NRF24 terdeteksi");
    }
    delay(2);
    return;
  }

  if (!txActive) radioPoll();
  txStep();

  // Beri tahu server kalau robot tidak lagi terdengar. Koneksi WebSocket
  // tetap dibuka; robot akan terikat lagi saat mengirim hello berikutnya.
  if (wsUp && robotSeen && !robotOfflineSent && !txActive && !bigReady &&
      !chunkActive && millis() - lastRobotMsg > RADIO_SILENCE_MS) {
    backend.sendTXT((const uint8_t *)ROBOT_OFFLINE, strlen(ROBOT_OFFLINE));
    robotOfflineSent = true;
    Serial.println("[RADIO] robot tidak terdengar, lapor offline");
  }

  delay(0);
}

/* ============================== RADIO =============================== */

bool initRadio() {
  SPI.begin(PIN_RADIO_SCK, PIN_RADIO_MISO, PIN_RADIO_MOSI, PIN_RADIO_CSN);

  if (!radio.begin()) return false;

  radio.setChannel(RADIO_CHANNEL);
  radio.setDataRate(RADIO_DATA_RATE);
  radio.setPALevel(RADIO_PA_LEVEL);
  radio.setAutoAck(true);
  radio.setRetries(5, 15);
  radio.enableDynamicPayloads();
  radio.openWritingPipe(ADDR_ROBOT);
  radio.openReadingPipe(1, ADDR_GATEWAY);
  radio.startListening();
  return true;
}

void radioPoll() {
  uint8_t pkt[32];
  while (radio.available()) {
    uint8_t n = radio.getDynamicPayloadSize();
    if (n < FRAG_HEADER || n > 32) {
      radio.flush_rx();
      break;
    }
    radio.read(pkt, n);
    handleRadioFragment(pkt, n);
  }

  if (radioRxActive && millis() - radioRxLast > 3000) {
    radioRxActive = false; // pesan robot tidak selesai, buang
  }
}

void handleRadioFragment(const uint8_t *pkt, uint8_t n) {
  uint8_t id = pkt[0];
  uint16_t seq = (uint16_t)pkt[1] | ((uint16_t)pkt[2] << 8);
  uint8_t flags = pkt[3];
  uint8_t off = FRAG_HEADER;

  if (flags & FRAG_START) {
    if (n < FRAG_HEADER + 2) return;
    uint16_t total = (uint16_t)pkt[4] | ((uint16_t)pkt[5] << 8);
    if (total == 0 || total > RADIO_RX_MAX) return;
    radioRxActive = true;
    radioRxMsgId = id;
    radioRxExpect = 1;
    radioRxTotal = total;
    radioRxLen = 0;
    off = FRAG_HEADER + 2;
  }

  if (!radioRxActive || id != radioRxMsgId || seq != radioRxExpect) return;

  uint16_t chunk = (uint16_t)(n - off);
  if ((uint32_t)radioRxLen + chunk > radioRxTotal) {
    radioRxActive = false;
    return;
  }
  memcpy(radioRxBuf + radioRxLen, pkt + off, chunk);
  radioRxLen += chunk;
  radioRxExpect++;
  radioRxLast = millis();

  if (flags & FRAG_END) {
    radioRxActive = false;
    if (radioRxLen == radioRxTotal) {
      lastRobotMsg = millis();
      robotSeen = true;
      robotOfflineSent = false;
      if (wsUp) {
        backend.sendTXT(radioRxBuf, radioRxLen);
      }
    }
  }
}

/* ============================ KIRIM RADIO =========================== */

void txStep() {
  if (!txActive) {
    if (radioRxActive) return; // jangan potong pesan robot yang sedang masuk

    if (bigReady) {
      startTx(bigBuf, bigLen, true);
      return;
    }
    if (smallCount > 0) {
      startTx(smallQ[smallHead].data, smallQ[smallHead].len, false);
    }
    return;
  }

  if ((int32_t)(millis() - txRetryAt) < 0) return;

  uint8_t pkt[32];
  uint8_t pos = FRAG_HEADER;
  pkt[0] = txMsgId;
  pkt[1] = (uint8_t)(txSeq & 0xff);
  pkt[2] = (uint8_t)(txSeq >> 8);
  pkt[3] = 0;

  if (txSeq == 0) {
    pkt[3] |= FRAG_START;
    pkt[4] = (uint8_t)(txTotal & 0xff);
    pkt[5] = (uint8_t)(txTotal >> 8);
    pos = FRAG_HEADER + 2;
  }

  uint16_t room = 32 - pos;
  uint16_t left = txTotal - txSent;
  uint16_t chunk = left < room ? left : room;
  if (chunk > 0) memcpy(pkt + pos, txData + txSent, chunk);
  txSent += chunk;
  if (txSent >= txTotal) pkt[3] |= FRAG_END;

  bool ok = radio.write(pkt, pos + chunk);
  if (!ok) {
    txAttempts++;
    uint8_t maxAttempts = txBig ? 3 : 6;
    if (txAttempts >= maxAttempts) {
      Serial.printf("[RADIO] TX gagal (%u byte), pesan dibuang\n", txTotal);
      finishTx(false);
    } else {
      txSeq = 0;
      txSent = 0;
      txRetryAt = millis() + (txBig ? 80 : 40);
    }
    return;
  }

  txSeq++;
  if (txSent >= txTotal) finishTx(true);
}

void startTx(const uint8_t *data, uint16_t len, bool isBig) {
  txData = data;
  txTotal = len;
  txSent = 0;
  txSeq = 0;
  txAttempts = 0;
  txBig = isBig;
  txMsgId++;
  txRetryAt = 0;
  txActive = true;
  radio.stopListening();
}

void finishTx(bool ok) {
  if (txBig) {
    bigReady = false;
  } else if (smallCount > 0) {
    // Baik berhasil maupun gagal, pesan terdepan keluar dari antrean.
    smallHead = (uint8_t)((smallHead + 1) % SMALL_QUEUE);
    smallCount--;
  }
  txActive = false;
  radio.startListening();
  if (!ok) delay(1);
}

void enqueueSmall(const uint8_t *data, uint16_t len) {
  if (len == 0 || len > SMALL_MSG_MAX) return;
  if (smallCount >= SMALL_QUEUE) {
    Serial.println("[RADIO] antrean perintah penuh, pesan dibuang");
    return;
  }
  SmallMsg &m = smallQ[smallTail];
  m.len = len;
  memcpy(m.data, data, len);
  smallTail = (uint8_t)((smallTail + 1) % SMALL_QUEUE);
  smallCount++;
}

// Pesan dari server: perintah kecil masuk antrean, mapping masuk buffer besar.
void queueOutgoing(const uint8_t *data, uint16_t len) {
  if (len == 0 || len > RADIO_MAX_MSG) {
    Serial.printf("[WS] pesan %u byte diabaikan (batas %u)\n", len, RADIO_MAX_MSG);
    return;
  }
  if (len <= SMALL_MSG_MAX) {
    enqueueSmall(data, len);
    return;
  }
  // Salinan utuh, jadi aman mengisi buffer besar selama TX kecil berjalan.
  if (bigReady || txBig) {
    Serial.println("[WS] pesan besar sebelumnya belum selesai, pesan dibuang");
    return;
  }
  memcpy(bigBuf, data, len);
  bigLen = len;
  bigReady = true;
}

/* ================== POTONGAN MAPPING DARI SERVER ==================== */

int b64value(char c) {
  if (c >= 'A' && c <= 'Z') return c - 'A';
  if (c >= 'a' && c <= 'z') return c - 'a' + 26;
  if (c >= '0' && c <= '9') return c - '0' + 52;
  if (c == '+') return 62;
  if (c == '/') return 63;
  return -1;
}

size_t b64decode(const char *in, size_t inLen, uint8_t *out, size_t outMax) {
  size_t o = 0;
  uint32_t buf = 0;
  int bits = 0;
  for (size_t i = 0; i < inLen; i++) {
    int v = b64value(in[i]);
    if (v < 0) continue;  // '=', newline, atau karakter lain
    buf = (buf << 6) | (uint32_t)v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      if (o < outMax) out[o++] = (uint8_t)((buf >> bits) & 0xff);
    }
  }
  return o;
}

// Server mengirim mapping 32 KB sebagai beberapa potongan agar tidak
// melewati batas baca WebSocket 15 KB. Potongan disusun di bigBuf lalu
// dikirim ke robot sebagai satu pesan radio.
void handleRelayChunk(const uint8_t *payload, size_t length) {
  const char *s = (const char *)payload;
  const char *end = s + length;
  const char *p1 = (const char *)memchr(s + 4, ':', length - 4);
  if (p1 == nullptr) return;
  const char *p2 = (const char *)memchr(p1 + 1, ':', (size_t)(end - p1 - 1));
  if (p2 == nullptr || p2 <= p1 + 1) return;

  uint32_t seq = 0;
  for (const char *q = s + 4; q < p1; q++) {
    if (*q < '0' || *q > '9') return;
    seq = seq * 10 + (uint32_t)(*q - '0');
  }
  bool last = (*(p2 - 1) == '1');

  if (seq == 0) {
    if (bigReady || txBig) {
      Serial.println("[WS] mapping baru saat transfer lama berjalan, dibuang");
      chunkActive = false;
      return;
    }
    bigLen = 0;
    chunkActive = true;
    chunkExpect = 1;
  }

  if (!chunkActive || seq != chunkExpect) {
    chunkActive = false;
    bigLen = 0;
    Serial.println("[WS] urutan potongan mapping salah, dibuang");
    return;
  }
  chunkExpect = (uint16_t)(seq + 1);

  const char *data = p2 + 1;
  size_t dataLen = (size_t)(end - data);
  if (bigLen >= RADIO_MAX_MSG) {
    chunkActive = false;
    bigLen = 0;
    return;
  }
  size_t got = b64decode(data, dataLen, bigBuf + bigLen, RADIO_MAX_MSG - bigLen);
  bigLen += (uint16_t)got;

  if (last) {
    chunkActive = false;
    if (bigLen > 0) {
      bigReady = true;
      Serial.printf("[WS] mapping utuh %u byte, kirim ke robot\n", bigLen);
    }
  }
}

/* =========================== WEBSOCKET ============================== */

void onWsEvent(WStype_t type, uint8_t *payload, size_t length) {
  switch (type) {
    case WStype_CONNECTED:
      wsUp = true;
      robotSeen = false;
      robotOfflineSent = false;
      Serial.println("[WS] server terhubung");
      // Minta robot langsung memperkenalkan diri.
      enqueueSmall((const uint8_t *)HELLO_REQ, strlen(HELLO_REQ));
      break;

    case WStype_DISCONNECTED:
      wsUp = false;
      chunkActive = false;
      Serial.println("[WS] server terputus, mencoba lagi...");
      break;

    case WStype_TEXT:
      if (payload != nullptr && length >= 4 && memcmp(payload, "RCH:", 4) == 0) {
        handleRelayChunk(payload, length);
      } else if (payload != nullptr && length > 0) {
        queueOutgoing(payload, (uint16_t)length);
      }
      break;

    case WStype_BIN:
      if (payload != nullptr && length > 0) {
        queueOutgoing(payload, (uint16_t)length);
      }
      break;

    default:
      break;
  }
}
