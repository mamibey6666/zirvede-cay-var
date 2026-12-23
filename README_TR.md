# ☕ Zirvede Çay Var! — TikTok LIVE Etkileşimli 3D PC Oyunu

**Şantiye Ustası**'nı 100 metrelik absürt inşaat kulesinin zirvesindeki **Dev İnce Belli Çay Bardağı & Çeyrek Altın**'a ulaştırmaya çalışırken, TikTok LIVE izleyicilerin yorum, beğeni, takip, paylaşım ve hediyelerle seni **kurtarır** ya da **aşağı uçurur**!

## ✨ Özellikler
- **3D Low-Poly + Rapier3D Fizik Motoru:** 4 katmanlı 100m kule (*Mahalle Şantiyesi* → *Vinç & Simit Köprüleri* → *Çatılar & Martı Yuvaları* → *Bulutlar & Çay Zirvesi*), hareketli platformlar, checkpointler ve zafer konfetisi.
- **Hibrit Oynanış:** Parkur tırmanışı + köprü/blok inşa etme (`E` veya `Sağ Tık`).
- **14 Yardım & Sabotaj Efekti:**
  - *Sabotaj:* Martı Saldırısı, Kaygan Yağ/Muz, Şiddetli Lodos, Dev Simit Yuvarla, TNT Patlaması, Beton Yağmuru, Göktaşı/Meteor, Yerçekimi Kaosu.
  - *Yardım:* +5 Blok Paketi, Süper Zıplama, Çelik Kalkan, Altın Köprü, Jetpack Uçuşu, Şantiye Asansörü.
- **Çift Pencereli TikTok LIVE Studio Uyumu:**
  1. **9:16 Oyun Penceresi** (`?mode=game`) — Doğrudan Pencere Yakalama veya Browser Source.
  2. **Yayıncı Kontrol & Simülatör Paneli** (`?mode=panel`) — TikTok bağlantısı, 3 hazır TR profili, özelleştirilebilir tetikleyici editörü, otomatik sahte yayın botu, liderlik tablosu, Türkçe TTS spiker ve müzik.
- **Gerçek TikTok Bağlantısı + TikFinity Webhook:** `tiktok-live-connector` v2 yerleşik + `POST http://localhost:3939/webhook/tikfinity`.

## 🎮 Kontroller
- `WASD` / `Ok Yukarı-Aşağı`: Hareket
- `Space`: Zıpla (Jetpack aktifken basılı tut → uç!)
- `Shift`: Atılma (Dash)
- `E` / `F` / `B` / `Sağ Tık`: Önüne blok/köprü koy
- `Sol Tık Sürükle` / `Ok Sol-Sağ`: Kamera döndür
- `R`: Son checkpoint'e dön

## 🚀 Kurulum & Çalıştırma

```bash
npm install
```

### 1) Tarayıcıda Hızlı Stüdyo Önizlemesi (Sol 9:16 Oyun + Sağ Kontrol Paneli)
```bash
npm run dev
```
Ardından `http://localhost:5173` adresini aç.

### 2) Masaüstü Çift Pencere (Electron)
> Not: Electron binary indirmesi ortamınızda `install-scripts` ile kısıtlıysa `npm install-scripts approve electron esbuild` veya doğrudan `npx electron` kurulumunu onaylayın.
```bash
npm run start
```

### 3) TikTok LIVE Studio Kurulumu
- **Pencere Yakalama (Önerilen):** `npm run start` ile açılan **"Zirvede Çay Var! — Oyun (9:16)"** penceresini TikTok LIVE Studio'da *Kaynak Ekle → Pencere Yakalama* ile seç.
- **Browser Source:**
  ```bash
  npm run build && npm run start:server
  ```
  TikTok LIVE Studio'da *Web / Tarayıcı Kaynağı* olarak `http://localhost:3939/?mode=game` ekle (Çözünürlük: `1080×1920`).

### 4) Windows `.exe` Çıktısı Alma
```bash
npm run dist:win
```
Çıktı `release/` klasöründe oluşur.
