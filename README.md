# Art

一組用 [Three.js](https://threejs.org/) 打造的網頁互動藝術作品集。每個子資料夾都是一件可以直接在瀏覽器裡探索的獨立作品。

| 作品 | 說明 | 入口 |
| --- | --- | --- |
| 🖼️ **Paintings** | 走進名畫的 360° 環景,並藏了一個彩蛋 | `Paintings/panorama.html` |
| 🐟 **Fish** | 信義區真實地圖上的魚群車流 | `Fish/index.html` |
| 🌌 **Universe** | 可環繞地球、漫遊太陽系的太空場景 | `Universe/index.html` |

---

## 🖼️ Paintings — 走進名畫

把 AI 生成的 360° 全景貼到球體內側,相機放在球心,於是你彷彿**站在名畫的場景正中央**,可以自由轉頭環視四周。

- **環視** — 滑鼠/觸控拖曳轉動視角;滾輪縮放視野(FOV)。
- **陀螺儀** — 手機上點右上角按鈕授權後,可直接轉動身體環視(支援 iOS 權限請求)。
- **切換畫家** — 左下角按鈕可在三位畫家的場景間切換:Claude Monet、Leonardo da Vinci、Vincent van Gogh。
- **🥚 彩蛋** — 在 Vincent van Gogh 的場景中「**點一下**」畫面(不是拖曳),就會走進《The Starry Night》。星夜是隱藏場景,只能這樣進入。

檔案:

- `panorama.html` — 單檔完成的環景檢視器(HTML + CSS + JS)
- `assets/` — 各場景的 360 全景圖
- `lib/three.min.js` — 本機版 Three.js

> 提示:全景圖建議輸出成 **2:1** 等距柱狀投影(例如 2048×1024)最不變形;目前的素材接近 16:9,垂直方向會略有拉伸,環視仍正常。

---

## 🐟 Fish — 信義區魚群

在台北信義區的真實道路資料上,讓「大魚追小魚」的群體行為沿著街道流動,像把車流變成一片魚群。

檔案:`index.html`、`sketch.js`、`flow.js`、`city.js`、`realMapData.js`、`vendor/`。
詳細的 3D 地圖資源選型筆記見 [`Fish/README.md`](Fish/README.md)。

---

## 🌌 Universe — 太空漫遊

沉浸式的太陽系場景:

- 可見的太陽與展開的太陽系佈局
- 360° 可拖曳的環地球相機、滾輪/觸控板縮放
- 右下角的隨機視角按鈕(月球、金星、火星,以及《Project Hail Mary》中的 Adrian、Erid 等遠景)
- 緩慢自轉的地球、飄移的星點與深空星雲

檔案:`index.html`、`sketch.js`、`assets/`、`vendor/`。

---

## 本機執行

部分瀏覽器會擋住 `file://` 直接開啟時的貼圖/模組載入,因此建議透過本機伺服器:

```bash
cd /Users/lawliet/Documents/GitHub/Art
python3 -m http.server 8000
```

接著開啟:

- Paintings — http://127.0.0.1:8000/Paintings/panorama.html
- Fish — http://127.0.0.1:8000/Fish/
- Universe — http://127.0.0.1:8000/Universe/
