---
name: brick-studio-model-dev
description: End-to-end engineering SOP and lessons learned for developing new 3D interactive brick models in TSMC_LEGO_GEMINI — covering primary-source blueprint measurement, official LDraw CAD integration, physical stud-clutch integrity, Three.js PBR calibration, 2D/3D instruction manual generation, and headless Chrome visual & DOM QA. Use whenever adding or rebuilding a model in the 3D brick studio.
---

# 3D 積木模型開發標準作業手冊（Learning Skill & SOP）

本文件彙整自 TSMC_LEGO_GEMINI 專案開發 11 款建築與載具模型（含 #21035–#21044 建築系列與 #11380 公路車）過程中累積的實戰經驗與踩坑教訓，作為未來新增任何新模型時的標準作業參考（SOP）。

---

## 1. 開發前必做：一手藍圖量測與座標基準（嚴禁憑空猜測）

1. **取得一手參考資料**：
   - 建築模型：先蒐集真實平面圖、正/側立面圖、鳥瞰圖與既有 MOC BOM（如 Rebrickable 零件表），確認核心筒、退台、圓弧立面、天橋高度與玻璃分層比例。
   - 官方盒組／載具模型：優先下載官方 PDF 說明書（使用 `pdftoppm -jpeg -r 110` 轉出關鍵分包總覽頁、結構轉折頁與最後 BOM 頁），以實際像素量測各關節點與輪距。
2. **建立統一積木比例尺**：
   - `1 stud = 1.0 unit = 8.0 mm`
   - `1 plate = 0.4 unit = 3.2 mm`（`y_plate = y_stud * 2.5`）
   - `1 brick = 3 plates = 1.2 unit = 9.6 mm`
   - LDraw 輸出基準：`1 stud = 20 LDU`，`1 plate = 8 LDU`，且 LDraw 採用 **Y-down** 座標系。
3. **非正交／非方塊幾何禁止硬拼階梯方塊**：
   - 遇見圓弧立面（如臺中綠美圖、南京廠圓環）、斜撐結構、或載具車架/輪圈（如 #11380），必須使用 `placeAngled()` 或 `place3D()` / `placeBeam3D()` / `tileSpan3D()`（ZYX 歐拉角），並在 `js/legoEngine.js` 實作對應切面或弧形 3D 幾何，不可用粗糙正交方塊硬湊。

---

## 2. 物理卡合（Stud-Clutch）與真實零件凹凸結構

1. **禁止在無凸點光磚上方疊放下一階段積木**：
   - `scripts/build_models.mjs` 的 `LegoBuilder.finalize()` 內建 Stud-Clutch 檢查，會將下方有積木承載的 `tile_*` 自動轉為帶凸點的 `plate_*`。開發新模型後務必確認底座與各樓層交界皆有凸點可扣合。
   - 若屬 3D 自由角度科技件（含 `rx/ry/rz` 或 `centerOrigin: true`），需跳過正交網格覆寫 Pass。
2. **禁止無凹凸結構的扁平實心塊**：
   - 單獨檢閱標準件時，不能只畫實心方塊或實心弧片（例如 `#79393` 彎月光磚底面必須有拆卸溝槽、外弧缺口與中空防凸點卡榫管）。
   - **標準件一律優先載入官方 LDraw CAD（`.dat`）**：透過 Three.js `LDrawLoader` 從公開 LDraw 零件庫 CDN（`https://cdn.jsdelivr.net/gh/gkjohnson/ldraw-parts-library@master/complete/ldraw/`）載入真實官方 CAD 幾何，並於 `_resolveLDrawPartId()` 維護專案別名對照表；僅針對尚未收錄於 LDraw 的最新模具使用本機 `_addInspectorClutchDetails()` 補齊底面凹槽與防凸點管。
   - 注意：`three@0.169.0` 不包含 `examples/jsm/materials/LDrawConditionalLineMaterial.js`（會 404），且新版 `LDConfig.ldr` 可能含舊版不認得的 token；實務上不需 `preloadMaterials`，直接用專案 `COLORS[colorKey]` 的 PBR 材質覆寫 `mesh.material` 即可穩定渲染。

---

## 3. Three.js PBR 材質與燈光調校規範

1. **無 Environment Map 時的金屬度陷阱**：
   - Three.js 在沒有環境貼圖（EnvMap）時，`metalness > 0.5` 的表面會因反射黑色背景而變得跟橡膠一樣黑（曾導致 #11380 鈦金屬輪圈與金屬銀碟煞盤發黑）。
   - 規範：金屬件（`FLAT_SILVER`、`TITANIUM_METALLIC`）保持 `metalness: 0.22–0.28`、`roughness: 0.28–0.34`，並適度提高 Albedo 明度，與霧黑橡膠（`RUBBER_BLACK`, `roughness: 0.62`）拉開清晰層次。
2. **大型模型效能門檻**：
   - 單組零件數 `> 4,500` 時，`LegoEngine.loadSet()` 自動切換 `InstancedMesh` 批次渲染路徑；`<= 4,500` 時使用獨立 Mesh 支援完整 3D 旋轉與單件動畫。

---

## 4. 分包（Numbered Polybags）、步驟與資料驗證清單

1. **`beginStep(bagId, title, tip)` 第一參數永遠是「袋號」而非步驟號**：
   - 曾因誤傳步驟編號 `1..24` 作為 `bagId`，導致第 1–8 包只統計到部分零件。每次建置後必須執行以下驗證：
     - `sum(bagBricks) === set.bricks.length`
     - `badParts === 0 && badColors === 0`（全部料號與色號皆存在於 `js/legoCatalog.js`）
     - `for f in js/*.js; do node --check "$f"; done` 全數通過
2. **去官方商標原則**：
   - 介面頂部與開箱盒裝不使用任何官方品牌商標 LOGO，統一採用中性的 `BRIX` 工作室深藍灰徽章。
3. **檔案同步清單**（新增第 N 組模型時必更新）：
   - `js/legoCatalog.js`（新增專屬顏色與零件定義）
   - `js/bomGenerator.js`（新增對應 2D SVG 零件圖示）
   - `js/legoEngine.js`（新增專屬 3D 幾何與預覽支援）
   - `js/uiController.js`（於 `ldrMap`、`files` CSV 下載表加入新模型 ID）
   - `scripts/build_models.mjs`（實作 `buildSetXxx()`、加入 `ALL_SETS` 與 `filePrefix`）
   - `assets/ref/setXX.jpg`（合成參考對照圖）
   - `README.md`（更新總組數、總零件數與獨立料號數，數字須直接以程式讀取 CSV 核對）

---

## 5. 說明書介面與 2D/3D 聯動規範

1. **本步驟零件清單防溢出鐵則**：
   - `.lego-callout-box` 必須設定 `overflow: hidden; min-width: 0;`。
   - `.callout-parts-grid` 必須使用 `grid-template-columns: repeat(2, minmax(0, 1fr))` 與 `max-height` 內捲動，嚴禁使用 `repeat(2, 1fr)`（否則長料號文字會撐破藍框）。
   - `.callout-part-item` 設為可點擊 `<button>`，帶 `data-part="${item.partKey}"`、`data-color="${item.colorKey}"`（注意 `computeBOM()` 欄位名為 `partKey` / `colorKey`，非 `part` / `color`）。
2. **2D 步驟組裝圖示（官方說明書風格）**：
   - 每一步驟同步顯示 2D 藍圖（`_renderStep2DDiagram`）：前序積木半透明灰顯、本步驟新增積木原色搭配亮萊姆綠（`#84CC16`）外框與紅色組裝箭頭、左上角大字步驟編號，並提供「俯視 / 側視」即時切換（載具預設側視、建築預設俯視）。
3. **獨立 3D 零件檢閱小浮窗**：
   - 點擊步驟清單或 BOM 表任一零件即彈出右下角獨立 3D 浮窗，支援 360° 拖曳檢視、官方 LDraw CAD 標章顯示，以及一鍵在主 3D 場景高亮標示所有同款零件位置。

---

## 6. 發布前必跑：無頭 Chrome 視覺與 DOM 自主檢查

每次修改模型或 UI 後，**推送 GitHub 前必須先於本機以無頭 Chrome（SwiftShader WebGL）實測**：
1. 擷取新模型的 **3/4 主視角、正側視角與背面/細節視角**，逐項比對原始藍圖或官方說明書。
2. 進入組裝說明書模式，程式化驗證 `.callout-part-item` 無水平溢出（`grid.scrollWidth <= grid.clientWidth` 且 `maxRight < boxRect.right`）。
3. 驗證 2D 步驟圖示正常繪製，且點擊標準件（如 `#79393`）可成功彈出獨立浮窗並顯示 `✓ 官方 LDraw CAD`。
4. 確認手機版寬度（`<= 768px`）頂部橫欄可流暢左右滑動不擠壓。
5. 先向使用者展示 `git diff --stat` 與發布指令，獲准後再執行 `git push` 與 Google Drive 備份同步。
