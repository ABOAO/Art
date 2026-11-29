# Fish — 信義區魚群車流

## 建築立面貼圖(2026-06-12)

- 街景建築的牆面改貼 **實拍照片立面貼圖**(來源 ambientCG.com,CC0 授權,檔案收在 `textures/`,離線可用;出處清單見 `textures/README.md`)。
- 依 OSM 樓高自動分配:≥90m 配夜間玻璃帷幕塔、35–90m 配辦公樓、<35m 配住商混合/公寓;每棟再以足跡 id 錯開貼圖起點,亮窗分布不重複。
- UV 以公尺換算(窗寬 ~3m、樓高 ~3.2m),窗格尺度與信義區實際樓層一致;`Emission` 貼圖讓亮窗真的發光。
- 台北 101 帷幕牆改用實拍藍綠玻璃(Facade005),零星亮窗仍由程序化 emissive 控制;101 購物中心裙樓貼暖光百貨立面(Facade017)。
- 註:這不是 Google photorealistic mesh——免費資源做不到逐棟照片級「100% 還原」(該方案需 API key,見下節)。此版是在免費、可離線的前提下,用真實照片立面把擬真度推到最高。

## 免費 3D 地圖資源建議

依 2026-06-04 搜尋與官方文件確認，如果希望 Fish 改用「網路上可用的免費 3D 地圖資源」，建議不要再以 Google Photorealistic 3D Tiles 當第一選項，因為它需要 Google Cloud / API key / 計費設定。免費方案應改走 OpenStreetMap 生態系。

### 建議採用順序

1. **MapLibre GL JS + OpenFreeMap 3D Buildings（首選，最快可接）**
   - OpenFreeMap 可免費使用 public instance，也可自架；官方說明目前無註冊、無 API key、無 cookies，public instance 沒有 map views / requests 限制。
   - MapLibre 官方範例已示範用 `https://tiles.openfreemap.org/styles/bright` 與 `https://tiles.openfreemap.org/planet`，在 `building` layer 上用 `fill-extrusion` 顯示 3D 建築高度。
   - 適合這個專案的原因：前端整合最輕，能拿到 OSM 道路與建築 layer；魚群的 road graph 可由真實道路資料產生，再疊在 MapLibre 或 Three.js custom layer 上。
   - 限制：這是 OSM 向量建築擠出，不是 Google Maps 那種照片貼圖 / photorealistic mesh。
   - 參考：
     - https://openfreemap.org/
     - https://maplibre.org/maplibre-gl-js/docs/examples/display-buildings-in-3d/

2. **VersaTiles + MapLibre（免費 / 可自架，適合想完全掌控 tile 服務）**
   - VersaTiles 是 FLOSS map stack，基於 OpenStreetMap，可自架、無 API key、無 usage fee，並提供 ready-made tile data、public tile server、3D terrain / elevation demo。
   - 適合正式部署：比直接打 public service 更可控，可把信義區 tiles 固定在自己的 hosting，避免外部服務變動。
   - 限制：需要花時間設定 tile data / style；建築 3D 呈現仍是向量 extrusion 或 terrain，不是 photorealistic mesh。
   - 參考：
     - https://versatiles.org/

3. **Protomaps PMTiles + MapLibre（免費下載，最適合離線 / 靜態部署）**
   - Protomaps 是 open-source map system，basemap 來自 OpenStreetMap 與其他 open data，完整 basemap tileset 可免費下載。
   - 可把台北 / 信義區切成單一 `.pmtiles` 放 CDN、GitHub Pages 或一般靜態主機，不需要 tile server。
   - 適合藝術作品長期保存：外部 API 依賴最低，也容易把道路資料版本固定。
   - 限制：需要自行下載 / 裁切 / hosting PMTiles；3D 建築仍需用 MapLibre extrusion 或自行轉成 Three.js mesh。
   - 參考：
     - https://protomaps.com/about
     - https://docs.protomaps.com/

4. **OSM2World（免費開源，適合產生真正 3D mesh 後匯入 Three.js）**
   - OSM2World 可從 OpenStreetMap 資料產生 3D 場景 / 模型，官方說明支援大量 OSM keys / tags、LOD，且 code / assets 開源，可自由使用。
   - 適合如果要保留目前 Three.js 魚群架構：先將信義區 OSM 匯出成 3D 模型，再在 Three.js 載入，魚群仍沿同一份道路 graph 移動。
   - 限制：不是線上即時 tile renderer；需要資料前處理與模型匯出流程。
   - 參考：
     - https://osm2world.org/

5. **Streets GL / OSM Buildings（參考用）**
   - Streets GL 是 OSM Wiki 列出的免費 MIT 授權 3D OSM viewer，可渲染複雜建築、道路、樹等；適合研究「如何直接從 OSM 做 WebGL 3D city」。
   - OSM Buildings 是基於 OpenStreetMap 的 3D building geometry viewer，可作為概念參考，但專案較舊，建議優先考慮 MapLibre + OpenFreeMap 或 OSM2World。
   - 參考：
     - https://wiki.openstreetmap.org/wiki/3D
     - https://github.com/OSMBuildings/OSMBuildings

### 對 Fish 的建議落地方案

- **短期**：先用 `MapLibre GL JS + OpenFreeMap` 在信義區中心點顯示免費 3D 建築，將目前 Three.js 魚群改成 MapLibre custom layer 或透明 overlay。
- **中期**：從 OpenStreetMap / OpenFreeMap vector tile 抽出 road layer，建立真實道路 graph，替換目前 `city.edges`。
- **長期**：若想保持完整 Three.js 控制權，用 `OSM2World` 或 OSM building footprints 產出信義區 3D mesh，離線放進 repo / CDN，再把魚群和大魚放在同一 Three.js scene。

## 台北 101 外牆燈字

- 右下角「101 燈字」輸入框可即時更換打在 101 帷幕牆上的訊息(預設 `ABAO No.1`),按 Enter 套用;也可在主控台呼叫 `__fish.setTowerText("…")`。
- 文字會直排、量化成一格格亮窗,貼著 8 節塔身的外張斜面,模擬跨年/活動點燈。
- 中英文皆可,最長 16 字;清空輸入框即熄燈。

## 已修正的圖資對位

- `realMapData.js` 內的 101 錨點曾被 OSM 同名足跡(捷運「台北101/世貿」站體)帶偏約 140m;已改回真實塔樓座標(約地圖中心,街廓:市府路—松智路—信義路五段—松壽路),旋轉角也對齊近乎正南北的街網。
- `tools/fetch-osm-xinyi.mjs` 重新抓圖時會改以「明確標註高度最高」的同名足跡判定塔樓,其他同名建物(購物中心、車站)保留在一般建築清單。
- 101 購物中心裙樓目前以近似量體補繪(OSM 足跡先前被排除),重新抓圖後會回到真實足跡。

## 目前這版的魚群限制

- 小魚會在台北 101 周圍的空曠處生成，依鄰近魚群、建築輪廓與地圖邊界調整方向。
- 大魚追擊時也會避開建築，靠近象山時魚群依地形升高。道路、場景比例與避障使用作品內附的圖資快照。

## 本機執行

在作品集根目錄啟動靜態伺服器，再開啟 [信義區魚群](http://127.0.0.1:8765/Fish/)。

```bash
npm start
```

若已在 `Fish/` 目錄，執行 `npm run dev` 也會啟動同一個伺服器。這兩種方式都可載入共用導覽與 Three.js，且無須安裝 npm 套件。

## 建置與預覽

在本目錄執行 `npm run build`，即可在 `Fish/dist/` 取得完整的靜態作品集。接著執行 `npm run preview`，開啟 [魚群](http://127.0.0.1:4173/Fish/) 或 [作品集首頁](http://127.0.0.1:4173/)。從作品集根目錄執行同一組指令時，產物會寫入根目錄的 `dist/`。

部署時上傳整個產物目錄，其中包含共用導覽、材質，以及可從首頁開啟的其他作品。公開素材目錄與可發佈檔案類型定義在 `tools/build.mjs`。
