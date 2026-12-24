# 地圖產生程式（tools/mapgen）

工具裡的 `atlas.js`（一路放大的地圖）是用這裡的程式從公開資料做出來的。

## 資料來源與授權
- **OpenStreetMap**：菩提伽耶寺區周邊、伽耶一帶，以及藍毘尼、鹿野苑、王舍城、舍衛城、僧伽施、毘舍離、拘尸那羅的寺區與周邊（建築、道路、水池、河流、林地、各點位置）。
  © OpenStreetMap contributors，依 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 授權，見 <https://www.openstreetmap.org/copyright>。資料在 2026 年 12 月下載。
  - `osm_layers.json`、`sites7.json`：從 OpenStreetMap 篩選、簡化、換成公尺座標後的衍生資料，依 ODbL 1.0 提供。
  - `atlas.js` 裡取自 OpenStreetMap 的圖形同樣依 ODbL 1.0。
- **Natural Earth**（`ne.json`：河流、國界、城市）：公有領域。
- **菩提伽耶舊圖**：Alexander Cunningham，1892 年《Mahabodhi》附圖 Plate XVIII，公有領域。

## 程式
| 檔案 | 做什麼 |
|---|---|
| `dl7.py` | 從 OpenStreetMap API 分小塊下載七站附近的原始資料（.osm） |
| `extract_bodhgaya.py` | 從菩提伽耶、伽耶一帶的原始資料抽出 `osm_layers.json` |
| `osm_data.py` | 菩提伽耶各點與輪廓的 OpenStreetMap 座標（註明物件編號） |
| `sites_cfg.py` | 其他七站各點的座標、依據文字、是否約略 |
| `gen7.py` | 畫七站寺區與周邊，輸出 `sites7.json` |
| `gen.py` | 畫恆河平原、伽耶一帶與菩提伽耶寺區 |
| `gen_app.py` | 把上面合成工具用的 `atlas.js` |
| `names7.py`、`near7.py` | 查原始資料裡的地名、某點附近有什麼 |
| `snap7.py` | 產生七站的檢查用截圖 |

程式裡的路徑是當初整理時的資料夾，重跑時請改成自己的位置。以後重新下載時，建議改用 Overpass 或 Geofabrik 抽取檔，比較符合 OpenStreetMap API 的使用規範。
