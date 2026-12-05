# ONE PIECE・世界航行

3D 互動作品:在地球儀上點選任何一片海洋,草帽一伙的船就會航行在那片海域上。

## 操作

- **地球儀模式**：拖曳旋轉、滾輪縮放，點選任一片海洋出航。也可用鍵盤選取「從太平洋出航」，前往赤道附近的偉大航路。
- **航行模式**:拖曳環繞船身、滾輪縮放;下方按鈕切換 **千陽號** / **黃金梅利號**;左下角回到世界地圖。
- **開船模式**:按下「🧭 開船模式」後,以 `W/↑` 加速、`S/↓` 減速倒退、`A/←`・`D/→` 轉向,鏡頭自動追尾,船尾會拖出浪花航跡;再按一次交還鏡頭。

## 自訂 3D 模型(可選)

想要更高還原度,可把模型檔放進 `models/` 資料夾,程式會依序嘗試以下路徑並自動載入取代內建造型:

- 千陽號:`models/sunny.glb`、`models/sunny/scene.glb` 或 `models/sunny/scene.gltf`
- 黃金梅利號:`models/merry.glb`、`models/merry/scene.glb` 或 `models/merry/scene.gltf`

(Sketchfab 下載的 glTF zip 直接解壓成 `models/sunny/`、`models/merry/` 即可。)

模型請以 **+Z 為船首方向**(方向不對可調 `sketch.js` 裡的 `MODEL_YAW`),大小會自動縮放對齊水面。

建議模型來源(皆為 CC 授權,需署名):

- [Thousand Sunny Ship](https://sketchfab.com/3d-models/thousand-sunny-ship-59b59a3fb0c04113af5520bce3534a20) — CC BY-SA 4.0
- [GOIN MERRY](https://sketchfab.com/3d-models/goin-merry-c6d252d9b62b4a79b4521e19b469cc37) — CC BY 4.0

梅利號使用 Anex 模型的原始 UV 配置，新繪的柚木與亞麻材質烘焙在 4096 × 4096 JPEG 內，沿用原船的徽章和板縫。模型作者與授權另記在 GLB 內。[Anex 的原始模型](https://sketchfab.com/3d-models/one-piece-going-merry-0e1f16189e8b4b4d9d9c3c60893d692b)。船隻模型在首次選用時載入，等候期間可用內建造型繼續航行。

註:千陽號原始模型為無材質白模,`models/sunny.glb` 是以 `tools/paint_sunny.py`
按零件烘焙頂點色、前帆徽章和後帆條紋的修改版(依 CC BY-SA 4.0 同授權釋出);原始檔備份於
`models/sunny_white_original.glb`,想調整配色可改腳本內的調色盤後重跑。

## 特色

- 火燒雲的 360° 海景使用新生成的海洋雲層。天空與水面反光共用同一全景，端點銜接，兩極平滑收束。

- 世界地圖由 Natural Earth 110m 陸地 GeoJSON 即時繪製(等距圓柱投影 canvas 貼圖),同一份遮罩用於「海 / 陸」點擊判斷。
- 點選位置決定場景背景:依緯度分為熱帶、溫帶、寒帶、極地海域——天空、海色、太陽高度、霧氣與浪高都不同,極地還有冰山。
- 顯示真實海域名稱(五大洋與地中海、加勒比海等),並對應航海王的五大海(東海、西海、南海、北海、偉大的航路;赤道附近即 GRAND LINE,地球儀上也畫有金色航帶)。
- 海面為自訂 shader(多重正弦波 + 菲涅耳 + 太陽高光 + 浪尖泡沫),波形公式與 JS 端同步,讓船身隨浪起伏、搖擺。
- 千陽號(獅子艏像、草皮甲板、雙帆)與黃金梅利號(羊頭艏像、捲角、紅白船身)皆以 three.js 基本幾何體手工建模,帆與海賊旗上的草帽骷髏為 canvas 繪製貼圖。

## 執行

需要本機伺服器(ES modules 與 fetch 不支援 file://):

```bash
# 在作品集的根目錄執行
npm start
# 開啟 http://127.0.0.1:8765/Onepiece/
```

## 資料來源

- `data/land-110m.json`:Natural Earth 1:110m Land(公有領域)。
- `../shared/vendor/` 提供 Three.js r152 與 OrbitControls，`vendor/` 提供船隻模型的 glTF 載入器。
