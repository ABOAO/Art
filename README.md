# ART · 互動藝術作品集

首頁列出 12 件可直接開啟的作品，包括七件互動藝術、SeanPixel 照片碎片、旅行人格測驗與三款體感遊戲。七件互動藝術共用「ART」返回首頁、「作品」切換與「暫停／繼續」。[瀏覽全部作品](https://aboao.github.io/Art/#collection)

## 在 GitHub 上發佈與更新

1. 用有管理權限的帳號開啟儲存庫的 **Settings → Pages → Build and deployment**，將 **Source** 選為 **GitHub Actions**。公開儲存庫可使用 GitHub Free，私人儲存庫需要 GitHub Pro、Team 或 Enterprise 等支援方案。[ART 的 Pages 設定](https://github.com/ABOAO/Art/settings/pages) · [GitHub 官方說明](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
2. 第一次發佈時，把作品原始碼、素材、`tools/`、`tests/` 與 `.github/workflows/pages.yml` 一起提交並推送至 `main`。GitHub 會從原始碼編譯 Work01 靜態測驗、執行測試、建置並檢查 `dist/`，最後只上傳 `dist/` 的網站內容。[部署流程](.github/workflows/pages.yml)
3. 到 **Actions → Deploy ART to GitHub Pages** 查看進度。等 `deploy` 顯示綠色勾號後，從該次部署開啟網站。此儲存庫的預設首頁為 [ART 作品集](https://aboao.github.io/Art/)。若先推送才啟用 Pages，可回到此流程按 **Run workflow**，選 `main` 重新部署。

日後可直接在 GitHub 開啟作品檔案，例如 `SeanPixel/index.html`，按鉛筆編輯，再按 **Commit changes**。變更進入 `main` 就會自動發佈。透過 pull request 修改時，可先查看建置與測試結果再合併。[在 GitHub 編輯檔案](https://docs.github.com/en/repositories/working-with-files/managing-files/editing-files)

若想在瀏覽器裡邊改邊看，可從 **Code → Codespaces** 開啟開發環境，在根目錄執行 `npm start`，然後從 **Ports** 開啟 `8765` 的預覽網址。[Codespaces 連接埠說明](https://docs.github.com/en/codespaces/developing-in-a-codespace/forwarding-ports-in-your-codespace)

| 作品或功能 | 發佈後的運作方式 |
| --- | --- |
| 七件主作品、Gym 三款遊戲 | 訪客從 Pages 直接操作。Gym 體感模式需在 HTTPS 頁面允許相機。 |
| SeanPixel 照片與領取證書 | 頁面由 Pages 提供。領取與找回會連到 `SeanPixel/sheets-config.js` 指定的 Google Apps Script，共用名冊存放在 Google 試算表。 |
| Work01 旅行人格測驗 | Pages 提供十題測驗與結果。若要啟用 LINE、好友推薦、抽獎和管理後台，可在 Vercel 匯入同一個儲存庫，將 **Root Directory** 設為 `Work01`，並依活動說明設定 Supabase 與 LINE。[Work01 上線設定](Work01/README.md#上線設定) |

## 開啟作品

在專案根目錄執行，不需安裝 npm 套件：

```sh
npm start
```

開啟 **http://127.0.0.1:8765/**。請透過 HTTP 開啟，避免 `file://` 阻擋模組與貼圖。

[SeanPixel 照片碎片](SeanPixel/index.html) 將整張肖像切成 411 片。照片分成 30 橫列，每列 13 或 14 片，每片保留原照上寬 42 至 46 像素、高 42 或 43 像素的範圍。每個信箱可隨機領取一片，下載原尺寸 PNG 與具名證書，再用碎片編號一路放大到它在原照上的位置。證書可以拖曳旋轉，翻到背面可看原照碎片與編號。名冊設定請參閱下方的「SeanPixel 領取名冊」。

首頁也可進入獨立的 [Work01 旅行人格測驗](Work01/index.html)。靜態版可完成十題與查看旅行結果，題目和計分取自同一套 Next.js 原始碼。LINE、推薦與抽獎活動的啟動方式見 [Work01 說明](Work01/README.md)。

[體感遊戲室 Pulse Arcade](Gym/index.html) 提供三款遊戲。進入遊戲室後才會依玩家操作啟動相機。

[體感跑酷 Motion Runner](Gym/runner.html) 的角色會自動奔跑，碰牆後轉身。體感控制台提供深蹲、伏地挺身、開合跳、原地抬膝、雙手上舉與弓箭步。選好動作並允許相機後，依畫面提示調整站位，每完成一次動作，角色就會跳一次。四關依序是晴空草原、蘑菇森林、水晶礦洞與星夜城堡，共有 18 枚金幣。每關收齊金幣後碰到終點旗即可過關，本機瀏覽器會在關與關之間保存進度。相機模式可在本機 localhost、127.0.0.1 或 HTTPS 網站使用。

[平板撐釣魚 Plank Fishing](Gym/fishing.html) 會在玩家側身穩定撐住後自動拋餌。維持平板撐直到上鉤提示，再起身收魚。提早起身會讓魚逃走。

[飛越水管 Flappy Bird](Gym/flappy.html) 可選深蹲或伏地挺身。完成一次動作，小鳥就拍翅上升一次。穿過一對水管得一分，碰到水管、地面或畫面頂端就結束本局。也可以按空白鍵或點遊戲畫面拍翅。

執行 `npm run build` 會將七件作品、遊戲、測驗和共用素材整理到根目錄的 `dist/`。執行 `npm run preview`，即可在 **http://127.0.0.1:4173/** 查看這份可發佈的靜態網站。

## SeanPixel 領取名冊

網站已連上 Google 試算表的 `Adoptions` 工作表。每列記錄信箱的 SHA-256 雜湊、證書姓名、碎片編號及領取時間。系統會先去除信箱前後空白並統一大小寫，所以同一信箱換瀏覽器或再次送出時，仍會對應到原來那一片。輸入原姓名和信箱即可找回證書。

日常使用可直接開啟網站。需要重新建立部署或更換名冊時，依下列步驟設定。

1. 用擁有者帳號開啟名冊，從「擴充功能 → Apps Script」進入繫結此試算表的專案。[SeanPixel Google 試算表](https://docs.google.com/spreadsheets/d/1sVeEMZhy05CQfCBnUmywgjC4jnGb3QEGE4ufaNVctnQ/edit)
2. 將專案內的程式碼貼入 Apps Script 編輯器中的 `Code.gs` 並儲存。在函式選單選取 `setupSeanPixel`，執行一次並完成 Google 授權。它會設定名冊的試算表 ID 並檢查 `Adoptions` 欄位。[Apps Script 程式碼](tools/seanpixel_sheets/Code.gs)
3. 選「部署 → 新增部署作業」，類型選「網頁應用程式」，「執行身分」選「我」，「誰可以存取」選「所有人（Anyone）」。部署後複製以 `/exec` 結尾的網頁應用程式網址。試算表本身的共用權限可維持私人。
4. 把下方雙引號中的範例網址換成剛複製的網址，儲存至設定檔。[SeanPixel 連線設定](SeanPixel/sheets-config.js)

```js
window.SEANPIXEL_SHEETS_URL = "https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec";
```

執行 `npm start` 會從原始檔啟動 Python 代理，預設使用上述設定檔。也可以在啟動前設定同名環境變數 `SEANPIXEL_SHEETS_URL`，代理會優先使用它。更新設定後請重新啟動代理。要預覽發佈版，先執行 `npm run build` 再執行 `npm run preview`，即可在瀏覽器開啟作品。[SeanPixel 本機預覽](http://127.0.0.1:4173/SeanPixel/)

純靜態主機可直接部署 `dist/`。發佈檔會帶入建置時設定檔中的 Apps Script 網址。網站暫時無法連上名冊時，可繼續看照片及此瀏覽器已快取的證書，恢復連線後按「重新連線」即可領取或找回。

## 互動藝術

| 作品 | 入口 | 操作 |
| --- | --- | --- |
| **走進名畫 Paintings** | [Paintings/](Paintings/index.html) | 拖曳環視、滾輪或雙指縮放、切換畫家。手機可授權陀螺儀；梵谷場景點一下可進入星夜。 |
| **魚群 Fish** | [Fish/](Fish/index.html) | 環繞／跟隨／自由飛行。自由飛行用 WASD、Q/E 或手機方向鍵；拖曳改變視角。可修改 101 文字。 |
| **宇宙 Universe** | [Universe/](Universe/index.html) | 拖曳環繞、縮放、搜尋並切換星球；可從當前星球回望地球。手機資料卡可收合。 |
| **枯山水 Karesansui** | [Karesansui/](Karesansui/index.html) | 在沙面拖曳耙沙、右鍵旋轉、滾輪縮放；觀景工具可直接拖曳旋轉。選庭園、四季、天氣與時段，手機先展開「庭園設定」。 |
| **世界航行 Onepiece** | [Onepiece/](Onepiece/index.html) | 點選地球上的海洋出航、切換船隻；開船模式用 W/S 加減速、A/D 轉向，手機使用船舵按鈕。 |
| **墨流 SplashInk** | [SplashInk/](SplashInk/index.html) | 選色後拖曳滴墨、攪水；支援觸控及筆壓。可開關自動演出或換水。 |
| **Sad Wheels** | [SadWheels/](SadWheels/index.html) | 選股票、載具與賽道。↑ 推進、↓ 煞車／倒退、←/→ 重心、空白跳躍、Z 彈射；手機有對應按鈕。 |

## 畫面與互動

- **名畫**：視點保持全景球心，縮放調整視野，避免用沒有深度的圖片製造錯誤視差；快速切換只套用最新場景。
- **魚群**：調整夜景曝光、環境照明與建築發光；保留鏡頭平移，限制自由飛行邊界，補上觸控飛行。
- **宇宙**：以地球開始探索、修正大氣光暈與星雲透明度、統一重複星球。以自轉週期取代沒有依據的異星當地時鐘。
- **枯山水**：加入石材、木材、牆面紋理，改善岩石法線與沙粒比例；雨水使材質漸濕，冬季降雪。耙沙避開石島，分別保存各庭園沙紋。
- **航海**：改善海水反射角度、轉向與慣性；禁止靜止原地轉船，防止重複出航過場造成錯亂。
- **水墨**：衰減與演出跟隨時間，筆觸依移動距離與筆壓取樣；換水清除尚未執行的滴墨，調整視窗時保留墨跡。
- **Sad Wheels**：固定 60 Hz 物理、質量加權約束、坡面接觸、接地推進與輪胎轉速；放開推進後停止踏板，跳躍以按下觸發，失焦清除輸入。

開啟作品選單、暫停或切到背景分頁時，共用動畫排程會取消繪圖請求。恢復後的第一幀從零時間差開始，手動暫停狀態會保留。手機限制渲染解析度並縮減部分網格，WebGL 中斷時可等候恢復、重載或返回首頁。

## 素材與模擬範圍

名畫以五幅新繪環景呈現。魚群沿道路與建築資料游動，庭園材質保留可耙沙的表面，墨流的開場畫直接注入流體。宇宙採用縮放後的距離與大小，天體的觀測地圖、材質遮罩及藝術想像各有來源紀錄。[美術與生成說明](ARTWORK.md) · [天體貼圖來源](Universe/assets/ATTRIBUTION.md)

Sad Wheels 預設使用可重現的**模擬賽道**。選「嘗試歷史行情」才會讀取外部歷史資料；網路或 CORS 失敗會改用模擬，並在畫面標示來源，不能視為即時行情。

庭園設定、沙紋與騎乘紀錄保存在瀏覽器的 localStorage。清除網站資料會移除紀錄；封鎖儲存時仍可操作，但不會跨次保留。

## 檢查

需要 Node.js 20.11 以上：

```sh
npm run check
npm test
```

`check` 從首頁追蹤作品入口、預覽圖與本地腳本的匯入路徑，並檢查腳本語法。建置後可執行 `npm run check -- dist` 檢查發佈產物。回歸測試涵蓋物理約束、坡面接觸、流體數值、股票搜尋、可重現資料，以及暫停時取消排程與恢復時鐘。

`shared/` 存放共同導覽、動畫排程、首頁樣式與預覽圖。魚群、宇宙、枯山水與世界航行共用 `shared/vendor/` 的 Three.js 與 OrbitControls。各作品的渲染與互動邏輯位於自己的目錄。
