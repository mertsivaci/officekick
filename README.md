# ⚽ OfficeKick — Multiplayer HaxBall

2 kişilik online futbol oyunu. WebSocket ile gerçek zamanlı.

## Render.com'a Deploy (ÜCRETSİZ)

### 1. GitHub'a yükle
1. https://github.com adresine git, yeni bir **public repo** oluştur (ör: `officekick`)
2. Bu klasördeki tüm dosyaları o repoya yükle (upload files)

### 2. Render'a bağla
1. https://render.com adresine git → **New** → **Web Service**
2. GitHub hesabını bağla, `officekick` reposunu seç
3. Şu ayarları gir:
   - **Name:** officekick
   - **Runtime:** Node
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
4. **Free** planı seç → **Create Web Service**

### 3. Oyna!
Deploy bittikten sonra Render sana bir URL verir:
```
https://officekick.onrender.com
```
Bu linki arkadaşınla paylaş. İkiniz de açın, otomatik eşleşirsiniz!

---

## Kontroller

| Oyuncu | Hareket | Tekme |
|--------|---------|-------|
| 🔵 1. Oyuncu | WASD | SPACE |
| 🔴 2. Oyuncu | Ok tuşları | SPACE |

## Notlar
- Render free planda sunucu 15 dakika kullanılmazsa uyku moduna geçer, ilk bağlantıda 30-60 sn bekleyebilir.
- İki oyuncu bağlanana kadar "rakip bekleniyor" yazar.
- İlk 5 golü atan kazanır.
