# 菩提邦印度朝聖・八處行履（buddha-holy-sites）

網址：https://tallyc.github.io/buddha-holy-sites/

印度八大聖地的備課與現場工具。8 站、53 個點，每點分成「佛・法・僧・現場」來讀，經文以 CBETA 為準。
用 iPhone Safari 打開網址後「加入主畫面」，第一次開過之後沒網路也能用。

## 檔案放哪裡

| 檔案 | 是什麼 |
|---|---|
| `index.html`、`app.js`、`style.css` | 工具本身 |
| `data/pilgrim.db` | **資料庫**（SQLite），所有文字內容都在這裡 |
| `img/` | 照片與平面圖，依站分資料夾 |
| `lib/` | 讀資料庫用的 sql.js（MIT 授權） |
| `tools/mapgen/` | 地圖 atlas.js 的產生程式與 OpenStreetMap 衍生資料（ODbL） |
| `sw.js`、`manifest.webmanifest`、`icon*.png`、`icon.svg`、`favicon.png` | 離線與主畫面圖示（佛足：腳底三點加五趾，合為八處） |

## 資料庫裡有哪些表

| 表 | 一列是什麼 | 代號例 |
|---|---|---|
| stations 站表 | 一個聖地 | `lumbini` |
| points 點表 | 一站裡的一個點 | `sarnath` + `1` |
| sections 段落內容表 | 一點的一段內容，分在 佛／法／僧／現場／出處 | |
| sources 書目表 | 一本書（經、遊記、導覽書） | `T2087` |
| passages 段落表 | 書裡的一段 | `P001` |
| passage_lines 段落文字表 | 那一段的原文，一句一列 | |
| passage_sources 段落書目表 | 那一段出自哪幾本書 | |
| passage_links 對應表 | 哪一段對到哪一點 | `P001, sarnath, 1` |
| photos 照片表 | 一張照片與它的授權 | |
| trip_days 行程表、trip_spots 行程景點表 | 一天一列；每天的景點對到點表。日期由手機上的出發日推算，不寫在資料庫 | |
| videos 影片表 | 線上朝聖影片與它講的站 | |
| help 欄位說明表 | 每個欄位的中文解釋 | |

例：要加一段義淨的遊記到鹿野苑第 1 點：書目表加一本 → 段落表加一段 → 段落文字表放原文 → 對應表加一列 `段落代號, sarnath, 1`。

## 在 iPhone 上改

1. 工具下方點「改」，選一張表，點一列就能改；「新增一列」加新的。
2. 按「存起來」。先存在這支手機，工具馬上看得到。
3. 改完按「下載資料庫檔」，會存到「檔案」App 的下載項目（pilgrim.db）。
4. 到 GitHub 的 buddha-holy-sites repo，進 `data` 資料夾 → Add file → Upload files，選 pilgrim.db，按 Commit changes 取代舊檔。
5. 一兩分鐘後，其他裝置連網打開就是新版。

## 在電腦上改

1. 安裝免費的 DB Browser for SQLite（sqlitebrowser.org）。
2. 從 GitHub 下載 `data/pilgrim.db`，用 DB Browser 打開。
3. 「瀏覽資料」分頁直接改格子；「執行 SQL」分頁可以下查詢。
4. 改完按「寫入變更」（Ctrl+S），不然沒有存進檔案。
5. 照上面第 4 步上傳到 GitHub 取代舊檔。

## 要小心的地方

- 代號不能重複或打錯；對應表的站代號、點號要真的存在，不然存不進去。
- 手機和電腦不要同時各改一份，最後上傳的會蓋掉另一份。
- 這個網站是公開的。現代導覽書有版權，只放書名、頁碼和自己的摘要（段落表 kind 填「摘要」）。

## 授權

- 經文出自 CBETA 中華電子佛典協會，CC BY-NC-SA 4.0。
- 照片的作者與授權見照片表。
- sql.js：MIT，見 `lib/sql.js-LICENSE`。
- 地圖寺區與周邊：© OpenStreetMap contributors，ODbL 1.0，<https://www.openstreetmap.org/copyright>；產生程式與衍生資料見 `tools/mapgen`。
- 地圖的河流、國界、城市：Natural Earth（公有領域）。
- 菩提伽耶舊圖：Cunningham 1892《Mahabodhi》Plate XVIII（公有領域）。
