# 自動檢查（審核第一層）

改過資料庫或程式後，在電腦上跑這兩項。手機上的工具不會用到這個資料夾。

1. **網頁和資料庫一致**：每一頁都畫一次，檢查每一段經文都有字、畫面文字和資料庫相同、沒有露出 `<br>` 之類的標記，每顆按鈕點過不出錯。
   `node tests/render_check.js .`（需要 Node，並 `npm i jsdom sql.js fake-indexeddb`）
2. **經文對 CBETA**：把 CBETA 的 XML（github.com/cbeta-org/xml-p5）轉成純文字，逐字、逐標點比對每一段。
   `python3 tests/cbeta_text.py T51n2087.xml cb_T51n2087.json`（每本書各跑一次）
   `python3 tests/cbeta_compare.py data/pilgrim.db`

已知、刻意保留的不同：夾注括號用全形（），CBETA 用半形 ()；《中阿含》未曾有法經節錄結尾補了「」」。

3. **法義引句對 CBETA**：每站法義主題的引句、要點裡「」中的經句，逐字對 CBETA（標點不計）。
   在放 cb_*.json 的資料夾執行 `python3 cbeta_quotes.py data/pilgrim.db`（需要 T02n0099、T04n0210、T08n0235、T08n0251、T09n0262、T12n0389、T14n0475、T22n1428、T30n1564、T32n1685 等檔）
4. **舊資料庫也能開**：手機上改過、還沒有新表的資料庫，每一頁都不能壞。
   `git show HEAD~1:data/pilgrim.db > old.db`，再 `OLD_DB=old.db node tests/render_check.js .`
