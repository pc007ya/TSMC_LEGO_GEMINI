import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { LDrawLoader } from 'three/addons/loaders/LDrawLoader.js';
import { PARTS, COLORS } from './legoCatalog.js';
import { computeBOM, computeBagSummaries, renderPartSVG } from './bomGenerator.js';

/**
 * Lightweight Web Audio API sound synthesizer for tactile LEGO feedback
 * (brick snap click, polybag tear, box open, completion chime).
 */
class LegoSoundFX {
  constructor() {
    this.ctx = null;
  }

  _ensure() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  playSnap() {
    try {
      this._ensure();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(720, now);
      osc.frequency.exponentialRampToValueAtTime(190, now + 0.045);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.06);
    } catch (_) {}
  }

  playBagTear() {
    try {
      this._ensure();
      if (!this.ctx) return;
      const bufferSize = this.ctx.sampleRate * 0.16;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.45));
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 2600;
      const gain = this.ctx.createGain();
      gain.gain.value = 0.22;
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      noise.start();
    } catch (_) {}
  }

  playChime() {
    try {
      this._ensure();
      if (!this.ctx) return;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        const now = this.ctx.currentTime + idx * 0.085;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.3);
      });
    } catch (_) {}
  }
}

export class UIController {
  constructor(engine, sets) {
    this.engine = engine;
    this.sets = sets;
    this.sfx = new LegoSoundFX();

    this.currentSetIndex = 0;
    this.currentSet = this.sets[0];
    this.decalCycleIndex = 0;
    this.mode = 'showcase'; // 'showcase' | 'box' | 'bags' | 'build'

    // Per-set build progress state
    this.progressMap = new Map();
    for (const s of this.sets) {
      this.progressMap.set(s.id, {
        unboxed: false,
        openedBags: new Set(),
        builtStep: 0,      // highest step placed in 3D
        activeBagId: 1
      });
    }

    this.autoBuildTimer = null;
    this.bomBagFilter = 'all';

    this._cacheElements();
    this._bindEvents();
    this._renderSetSwitcher();
    this.selectSet(0);
    if (window.location.hash === '#proposal') {
      this.setMode('proposal');
    }
  }

  _cacheElements() {
    const $ = id => document.getElementById(id);
    this.el = {
      setSwitcher: $('setSwitcher'),
      btnScrollSetsLeft: $('btnScrollSetsLeft'),
      btnScrollSetsRight: $('btnScrollSetsRight'),
      btnProposalTab: $('btnProposalTab'),
      proposalStage: $('proposalStage'),
      proposalFrame: $('proposalFrame'),
      btnToggleRef: $('btnToggleRef'),
      btnOpenBOM: $('btnOpenBOM'),
      btnImportLDraw: $('btnImportLDraw'),
      ldrawFileInput: $('ldrawFileInput'),
      btnStartAssembly: $('btnStartAssembly'),
      btnStartAssemblyBottom: $('btnStartAssemblyBottom'),

      showcaseInfoCard: $('showcaseInfoCard'),
      infoSetNumber: $('infoSetNumber'),
      infoPieceCount: $('infoPieceCount'),
      infoTitle: $('infoTitle'),
      infoEnglish: $('infoEnglish'),
      infoLocation: $('infoLocation'),
      infoDesc: $('infoDesc'),
      statPieces: $('statPieces'),
      statUnique: $('statUnique'),
      statBags: $('statBags'),
      statSteps: $('statSteps'),

      studioToolbar: $('studioToolbar'),
      btnAutoRotate: $('btnAutoRotate'),
      btnPedalSpin: $('btnPedalSpin'),
      btnHybridCad: $('btnHybridCad'),
      explodeSlider: $('explodeSlider'),
      btnStickerFocus: $('btnStickerFocus'),
      btnResetCam: $('btnResetCam'),

      refCard: $('refCard'),
      refCardImg: $('refCardImg'),
      refCardCaption: $('refCardCaption'),
      btnCloseRef: $('btnCloseRef'),

      boxOverlay: $('boxOverlay'),
      legoBox3d: $('legoBox3d'),
      btnCancelBox: $('btnCancelBox'),
      btnUnboxNow: $('btnUnboxNow'),
      boxSetNo: $('boxSetNo'),
      boxPcs: $('boxPcs'),
      boxArtworkImg: $('boxArtworkImg'),
      boxTitle: $('boxTitle'),
      boxSubtitle: $('boxSubtitle'),

      bagsOverlay: $('bagsOverlay'),
      bagsGrid: $('bagsGrid'),
      wbTitle: $('wbTitle'),
      wbSub: $('wbSub'),
      bookletTitle: $('bookletTitle'),
      btnResetBagOrder: $('btnResetBagOrder'),
      btnExitAssemblyFromBags: $('btnExitAssemblyFromBags'),
      btnOpenBOMFromBags: $('btnOpenBOMFromBags'),

      manualPanel: $('manualPanel'),
      manualBagBadge: $('manualBagBadge'),
      manualStepNum: $('manualStepNum'),
      manualStepTotal: $('manualStepTotal'),
      manualProgressFill: $('manualProgressFill'),
      manualStepTitle: $('manualStepTitle'),
      manualStepTip: $('manualStepTip'),
      calloutCount: $('calloutCount'),
      calloutPartsGrid: $('calloutPartsGrid'),
      step2dDiagram: $('step2dDiagram'),
      step2dViewTabs: $('step2dViewTabs'),
      bagTrayText: $('bagTrayText'),
      btnSwitchBag: $('btnSwitchBag'),
      btnExitBuild: $('btnExitBuild'),

      milestoneBanner: $('milestoneBanner'),
      milestoneEmoji: $('milestoneEmoji'),
      milestoneTitle: $('milestoneTitle'),
      milestoneSub: $('milestoneSub'),
      btnNextBagAction: $('btnNextBagAction'),

      btnPrevStep: $('btnPrevStep'),
      btnAutoBuild: $('btnAutoBuild'),
      btnNextStep: $('btnNextStep'),

      bomModal: $('bomModal'),
      bomModalTitle: $('bomModalTitle'),
      bomModalSub: $('bomModalSub'),
      bomFilters: $('bomFilters'),
      bomTableBody: $('bomTableBody'),
      btnCloseBOM: $('btnCloseBOM'),
      btnExportLDR: $('btnExportLDR'),
      btnExportCSV: $('btnExportCSV'),

      partInspectorPopup: $('partInspectorPopup'),
      partInspectorCanvas: $('partInspectorCanvas'),
      piCadBadge: $('piCadBadge'),
      piPartId: $('piPartId'),
      piTitle: $('piTitle'),
      piEnName: $('piEnName'),
      piColorVal: $('piColorVal'),
      piDimVal: $('piDimVal'),
      piQtyVal: $('piQtyVal'),
      btnClosePartInspector: $('btnClosePartInspector'),
      btnLocatePartIn3D: $('btnLocatePartIn3D'),

      toast: $('toast')
    };
  }

  _bindEvents() {
    if (this.el.btnClosePartInspector) {
      this.el.btnClosePartInspector.addEventListener('click', () => this.closePartInspector());
    }
    if (this.el.btnLocatePartIn3D) {
      this.el.btnLocatePartIn3D.addEventListener('click', () => {
        if (!this._inspectedPart) return;
        const { partKey, colorKey } = this._inspectedPart;
        const count = this.engine.highlightPart(partKey, colorKey);
        this.showToast(count > 0
          ? `🔍 已在 3D 模型中以藍框標示 ${count} 處此零件位置`
          : '此零件目前尚未出現在 3D 畫面中');
      });
    }
    if (this.el.calloutPartsGrid) {
      this.el.calloutPartsGrid.addEventListener('click', (e) => {
        const card = e.target.closest('.callout-part-item');
        if (!card) return;
        this.openPartInspector(card.dataset.part, card.dataset.color, Number(card.dataset.stepQty || 0));
      });
    }
    if (this.el.bomTableBody) {
      this.el.bomTableBody.addEventListener('click', (e) => {
        const row = e.target.closest('tr[data-part]');
        if (!row) return;
        this.openPartInspector(row.dataset.part, row.dataset.color, null);
      });
    }
    if (this.el.step2dViewTabs) {
      this.el.step2dViewTabs.addEventListener('click', (e) => {
        const btn = e.target.closest('.step-2d-tab');
        if (!btn) return;
        this._step2dViewOverride = btn.dataset.view;
        this._renderManualPanel();
      });
    }

    if (this.el.btnProposalTab) {
      this.el.btnProposalTab.addEventListener('click', () => {
        this.setMode('proposal');
      });
    }
    window.addEventListener('hashchange', () => {
      if (window.location.hash === '#proposal' && this.mode !== 'proposal') {
        this.setMode('proposal');
      } else if (window.location.hash !== '#proposal' && this.mode === 'proposal') {
        this.setMode('showcase');
      }
    });

    this.el.btnToggleRef.addEventListener('click', () => {
      this.el.refCard.classList.toggle('hidden');
    });
    this.el.btnCloseRef.addEventListener('click', () => {
      this.el.refCard.classList.add('hidden');
    });

    this.el.btnOpenBOM.addEventListener('click', () => this.openBOMModal('all'));
    this.el.btnOpenBOMFromBags.addEventListener('click', () => this.openBOMModal('all'));
    this.el.btnCloseBOM.addEventListener('click', () => this.el.bomModal.classList.add('hidden'));

    if (this.el.btnImportLDraw && this.el.ldrawFileInput) {
      this.el.btnImportLDraw.addEventListener('click', () => {
        if (this.engine._isLDrawActive) {
          this.engine.clearLDrawModel(true);
          this.engine.resetCamera(this.currentSet);
          this.el.btnImportLDraw.innerHTML = '<span class="btn-icon">📐</span><span class="btn-label">載入 LDraw</span>';
          return;
        }
        this.el.ldrawFileInput.value = '';
        this.el.ldrawFileInput.click();
      });
      this.el.ldrawFileInput.addEventListener('change', async (ev) => {
        const file = ev.target.files?.[0];
        if (!file) return;
        this.el.btnImportLDraw.innerHTML = '<span class="btn-icon">⏳</span><span class="btn-label">載入 CAD...</span>';
        try {
          const text = await file.text();
          await this.engine.loadLDrawModelText(text, file.name);
          this.el.btnImportLDraw.innerHTML = '<span class="btn-icon">↩️</span><span class="btn-label">返回展示</span>';
        } catch (err) {
          console.error('LDraw load failed:', err);
          alert(`無法載入 LDraw 檔案 (${file.name})：${err.message || err}`);
          this.el.btnImportLDraw.innerHTML = '<span class="btn-icon">📐</span><span class="btn-label">載入 LDraw</span>';
        }
      });
    }
    this.el.bomModal.addEventListener('click', e => {
      if (e.target === this.el.bomModal) this.el.bomModal.classList.add('hidden');
    });

    this.el.bomFilters.addEventListener('click', e => {
      const btn = e.target.closest('.filter-pill');
      if (!btn) return;
      this.bomBagFilter = btn.dataset.bag;
      this.el.bomFilters.querySelectorAll('.filter-pill').forEach(p => p.classList.toggle('active', p === btn));
      this._renderBOMTable();
    });

    this.el.btnExportLDR.addEventListener('click', () => {
      const ldrMap = {
        set01_hq: 'docs/SET01_21035_NANJING.ldr',
        set02_jasm: 'docs/SET02_21036_JASM.ldr',
        set03_arizona: 'docs/SET03_21037_ARIZONA.ldr',
        set04_morris: 'docs/SET04_21038_MORRIS.ldr',
        set05_rd: 'docs/SET05_21039_RD.ldr',
        set06_ntt: 'docs/SET06_21040_TAICHUNG_OPERA.ldr',
        set07_ticec: 'docs/SET07_21041_TAICHUNG_EXPO.ldr',
        set08_green_museumbrary: 'docs/SET08_21042_TAICHUNG_GREEN_MUSEUMBRARY.ldr',
        set09_taichung_cityhall: 'docs/SET09_21043_TAICHUNG_CITY_HALL.ldr',
        set10_dji_sky_city: 'docs/SET10_21044_DJI_SKY_CITY.ldr',
        set11_road_bike: 'docs/SET11_11380_ROAD_BIKE.ldr',
        set12_ducati_mx: 'docs/SET12_42238_DUCATI_MX.ldr',
        set13_frieren_21592: 'docs/SET13_21592_FRIEREN.ldr',
        set14_mtb_van_60512: 'docs/SET14_60512_MTB_VAN.ldr'
      };
      const href = ldrMap[this.currentSet.id];
      if (!href) return;
      const a = document.createElement('a');
      a.href = href;
      a.download = `TSMC_LEGO_${this.currentSet.setNumber}.ldr`;
      a.click();
      this.showToast(`已下載模型預覽 LDraw；含專案代碼及未修正色碼，不是採購清單。`);
    });

    this.el.btnExportCSV.addEventListener('click', () => {
      const files = {
        set01_hq: 'SET01_21035_NANJING_BOM.csv',
        set02_jasm: 'SET02_21036_JASM_BOM.csv',
        set03_arizona: 'SET03_21037_ARIZONA_BOM.csv',
        set04_morris: 'SET04_21038_MORRIS_BOM.csv',
        set05_rd: 'SET05_21039_RD_BOM.csv',
        set06_ntt: 'SET06_21040_TAICHUNG_OPERA_BOM.csv',
        set07_ticec: 'SET07_21041_TAICHUNG_EXPO_BOM.csv',
        set08_green_museumbrary: 'SET08_21042_TAICHUNG_GREEN_MUSEUMBRARY_BOM.csv',
        set09_taichung_cityhall: 'SET09_21043_TAICHUNG_CITY_HALL_BOM.csv',
        set10_dji_sky_city: 'SET10_21044_DJI_SKY_CITY_BOM.csv',
        set11_road_bike: 'SET11_11380_ROAD_BIKE_BOM.csv',
        set12_ducati_mx: 'SET12_42238_DUCATI_MX_BOM.csv',
        set13_frieren_21592: 'SET13_21592_FRIEREN_BOM.csv',
        set14_mtb_van_60512: 'SET14_60512_MTB_VAN_BOM.csv'
      };
      const filename = files[this.currentSet.id];
      if (!filename) return;
      const a = document.createElement('a');
      a.href = `docs/${filename}`;
      a.download = `TSMC_LEGO_${this.currentSet.setNumber}_BOM_AUDITED.csv`;
      a.click();
      this.showToast('已下載整組模型料號核對表；請勿將未核實項目當作採購料號。');
    });

    // Showcase 3D Controls
    this.el.btnAutoRotate.addEventListener('click', () => {
      const next = this.el.btnAutoRotate.getAttribute('aria-pressed') !== 'true';
      this.el.btnAutoRotate.setAttribute('aria-pressed', String(next));
      this.engine.setAutoRotate(next);
    });

    if (this.el.btnPedalSpin) {
      this.el.btnPedalSpin.addEventListener('click', () => {
        const next = this.el.btnPedalSpin.getAttribute('aria-pressed') !== 'true';
        this.el.btnPedalSpin.setAttribute('aria-pressed', String(next));
        this.engine.setDrivetrainSpin(next);
        if (next) this.showToast('⚙️ 踩踏驅動已啟動：曲柄帶動 64T 大盤 → 72 目鏈條 → 20T 飛輪與後輪 (3.2×)');
      });
    }

    if (this.el.btnHybridCad) {
      this.el.btnHybridCad.addEventListener('click', async () => {
        const cfg = this.currentSet?.hybridCad;
        if (!cfg) return;
        if (this.engine._isHybridCadActive) {
          this.engine.clearLDrawModel(true);
          this.engine.resetCamera(this.currentSet);
          this.el.btnHybridCad.setAttribute('aria-pressed', 'false');
          this.el.btnHybridCad.innerHTML = '<span>🧱</span> Mecabricks CAD';
          this.showToast('✨ 已切換回 Studio 互動展示模式');
          return;
        }
        this.el.btnHybridCad.innerHTML = '<span>⏳</span> 載入 CAD...';
        try {
          await this.engine.loadHybridCadModel(cfg);
          this.el.btnHybridCad.setAttribute('aria-pressed', 'true');
          this.el.btnHybridCad.innerHTML = '<span>🧱</span> Mecabricks CAD (已補輪組)';
          this.showToast('🧱 已載入 Mecabricks 981 件實磚 CAD ＋ 補齊 52 件 2026 新模輪框/輻條/外胎/64T大盤！');
        } catch (err) {
          console.error('Hybrid CAD load failed:', err);
          this.el.btnHybridCad.setAttribute('aria-pressed', 'false');
          this.el.btnHybridCad.innerHTML = '<span>🧱</span> Mecabricks CAD';
          this.showToast(`❌ 載入 Mecabricks CAD 失敗：${err.message || err}`);
        }
      });
    }

    this.el.explodeSlider.addEventListener('input', e => {
      const factor = Number(e.target.value) / 100;
      this.engine.setExplodeFactor(factor);
    });

    this.el.btnStickerFocus.addEventListener('click', () => {
      const decals = this.currentSet.decals || [];
      if (!decals.length) {
        this.showToast('此盒組無專屬貼紙');
        return;
      }
      const decal = decals[this.decalCycleIndex % decals.length];
      this.decalCycleIndex = (this.decalCycleIndex + 1) % decals.length;
      this.el.btnAutoRotate.setAttribute('aria-pressed', 'false');
      this.engine.focusCamera(decal.cameraPos, decal.target, 0.75);
      this.showToast(`🏷️ 貼紙特寫 (${this.decalCycleIndex === 0 ? decals.length : this.decalCycleIndex}/${decals.length})：${decal.label} (#${decal.partId})`);
    });

    this.el.btnResetCam.addEventListener('click', () => {
      this.engine.resetCamera(this.currentSet);
    });

    // Enter Assembly Flow
    const enterAssembly = () => {
      this._stopAutoBuild();
      const prog = this.progressMap.get(this.currentSet.id);
      if (!prog.unboxed) {
        this.setMode('box');
      } else {
        this.setMode('bags');
      }
    };
    this.el.btnStartAssembly.addEventListener('click', enterAssembly);
    this.el.btnStartAssemblyBottom.addEventListener('click', enterAssembly);

    // Stage 1: Box Unboxing
    this.el.btnCancelBox.addEventListener('click', () => this.setMode('showcase'));
    this.el.btnUnboxNow.addEventListener('click', () => {
      this.sfx.playBagTear();
      this.el.legoBox3d.classList.add('opening');
      const prog = this.progressMap.get(this.currentSet.id);
      prog.unboxed = true;
      setTimeout(() => {
        this.el.legoBox3d.classList.remove('opening');
        this.setMode('bags');
        this.showToast('開箱成功！請選擇第 1 包零件袋撕開並開始組裝');
      }, 480);
    });

    // Stage 2: Bags Workbench
    this.el.btnExitAssemblyFromBags.addEventListener('click', () => this.setMode('showcase'));
    if (this.el.btnResetBagOrder) {
      this.el.btnResetBagOrder.addEventListener('click', () => {
        if (!this.currentSet) return;
        const prog = this.progressMap.get(this.currentSet.id);
        if (prog) {
          prog.bagOrder = null;
          this._renderBagsWorkbench();
          this.showToast('🔄 已恢復官方預設零件袋安裝順序');
        }
      });
    }

    // Stage 3: Live 3D Build Manual Controls
    this.el.btnExitBuild.addEventListener('click', () => {
      this._stopAutoBuild();
      this.setMode('bags');
    });
    this.el.btnSwitchBag.addEventListener('click', () => {
      this._stopAutoBuild();
      this.setMode('bags');
    });

    this.el.btnNextStep.addEventListener('click', () => this._placeNextStep());
    this.el.btnPrevStep.addEventListener('click', () => this._undoStep());
    this.el.btnAutoBuild.addEventListener('click', () => this._toggleAutoBuild());

    this.el.btnNextBagAction.addEventListener('click', () => {
      const prog = this.progressMap.get(this.currentSet.id);
      const totalSteps = this.currentSet.steps.length;
      if (prog.builtStep >= totalSteps) {
        this.setMode('showcase');
        this.showToast(`🎉 恭喜完成「${this.currentSet.name}」！自由旋轉欣賞你的作品`);
      } else {
        this.setMode('bags');
      }
    });
  }

  _renderSetSwitcher() {
    const nav = this.el.setSwitcher;
    nav.innerHTML = '';
    this.sets.forEach((set, idx) => {
      const btn = document.createElement('button');
      btn.className = 'set-tab';
      btn.dataset.index = String(idx);
      btn.innerHTML = `<span class="set-tab-no">#${set.setNumber}</span><span>${set.shortName}</span>`;
      btn.addEventListener('click', (e) => {
        if (this._suppressSwitcherClick) {
          e.preventDefault();
          return;
        }
        this.selectSet(idx);
      });
      nav.appendChild(btn);
    });
    this._bindSwitcherScroll();
  }

  _bindSwitcherScroll() {
    if (this._switcherScrollBound) return;
    this._switcherScrollBound = true;
    const nav = this.el.setSwitcher;
    const btnL = this.el.btnScrollSetsLeft;
    const btnR = this.el.btnScrollSetsRight;

    const updateArrows = () => {
      const maxScroll = Math.max(0, nav.scrollWidth - nav.clientWidth);
      if (btnL) btnL.disabled = nav.scrollLeft <= 2;
      if (btnR) btnR.disabled = nav.scrollLeft >= maxScroll - 2;
    };

    if (btnL) btnL.addEventListener('click', () => nav.scrollBy({ left: -260, behavior: 'smooth' }));
    if (btnR) btnR.addEventListener('click', () => nav.scrollBy({ left: 260, behavior: 'smooth' }));

    // Mouse wheel vertical -> smooth horizontal scroll
    nav.addEventListener('wheel', (e) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault();
        nav.scrollLeft += e.deltaY;
      }
    }, { passive: false });

    // Click-and-drag horizontal swipe on desktop (touch swipe works natively)
    let isDown = false, startX = 0, startScroll = 0, moved = false;
    nav.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      isDown = true;
      moved = false;
      startX = e.pageX;
      startScroll = nav.scrollLeft;
      nav.classList.add('is-dragging');
    });
    window.addEventListener('mousemove', (e) => {
      if (!isDown) return;
      const dx = e.pageX - startX;
      if (Math.abs(dx) > 6) moved = true;
      if (moved) nav.scrollLeft = startScroll - dx;
    });
    window.addEventListener('mouseup', () => {
      if (!isDown) return;
      isDown = false;
      nav.classList.remove('is-dragging');
      if (moved) {
        this._suppressSwitcherClick = true;
        setTimeout(() => { this._suppressSwitcherClick = false; }, 60);
      }
    });

    nav.addEventListener('scroll', updateArrows, { passive: true });
    window.addEventListener('resize', updateArrows);
    requestAnimationFrame(updateArrows);
  }

  selectSet(idx) {
    this._stopAutoBuild();
    this.currentSetIndex = idx;
    this.currentSet = this.sets[idx];
    this.decalCycleIndex = 0;
    this._step2dViewOverride = null;

    // Update active tab styling & smoothly scroll active tab into view
    this.el.setSwitcher.querySelectorAll('.set-tab').forEach((tab, i) => {
      const isActive = i === idx;
      tab.classList.toggle('active', isActive);
      if (isActive) {
        tab.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
    });

    // Reset explode slider
    this.el.explodeSlider.value = '0';
    if (this.el.btnPedalSpin) {
      const hasDrive = !!this.currentSet.drivetrain;
      this.el.btnPedalSpin.classList.toggle('hidden', !hasDrive);
      this.el.btnPedalSpin.setAttribute('aria-pressed', 'false');
    }
    if (this.el.btnHybridCad) {
      const hasCad = !!this.currentSet.hybridCad;
      this.el.btnHybridCad.classList.toggle('hidden', !hasCad);
      this.el.btnHybridCad.setAttribute('aria-pressed', 'false');
      this.el.btnHybridCad.innerHTML = '<span>🧱</span> Mecabricks CAD';
    }

    // Update Showcase Info Card
    const bom = computeBOM(this.currentSet.officialBom || this.currentSet.bricks);
    this.el.infoSetNumber.textContent = `#${this.currentSet.setNumber}`;
    this.el.infoPieceCount.textContent = `${bom.totalCount} PCS`;
    this.el.infoTitle.textContent = this.currentSet.name;
    this.el.infoEnglish.textContent = this.currentSet.englishName;
    this.el.infoLocation.textContent = `📍 ${this.currentSet.location}`;
    this.el.infoDesc.textContent = this.currentSet.description;
    this.el.statPieces.textContent = String(bom.totalCount);
    this.el.statUnique.textContent = String(bom.uniqueCount);
    this.el.statBags.textContent = String(this.currentSet.bags.length);
    this.el.statSteps.textContent = String(this.currentSet.steps.length);

    // Update Reference Photo Card
    this.el.refCardImg.src = this.currentSet.refImage;
    this.el.refCardCaption.textContent = `#${this.currentSet.setNumber} ${this.currentSet.name} — 設計參考原圖`;

    // Update Collector Box Art
    this.el.boxSetNo.textContent = this.currentSet.setNumber;
    this.el.boxPcs.textContent = `${bom.totalCount} pcs/pzs`;
    this.el.boxArtworkImg.src = this.currentSet.boxImage || this.currentSet.refImage;
    this.el.boxTitle.textContent = this.currentSet.name;
    this.el.boxSubtitle.textContent = this.currentSet.englishName;

    // Load 3D Model
    this.engine.loadSet(this.currentSet, 'showcase');
    this.setMode('showcase');
  }

  setMode(mode) {
    this.mode = mode;
    this._stopAutoBuild();

    this.el.showcaseInfoCard.classList.toggle('hidden', mode !== 'showcase');
    this.el.studioToolbar.classList.toggle('hidden', mode !== 'showcase');
    this.el.boxOverlay.classList.toggle('hidden', mode !== 'box');
    this.el.bagsOverlay.classList.toggle('hidden', mode !== 'bags');
    this.el.manualPanel.classList.toggle('hidden', mode !== 'build');
    if (this.el.proposalStage) {
      this.el.proposalStage.classList.toggle('hidden', mode !== 'proposal');
    }
    if (this.el.btnProposalTab) {
      this.el.btnProposalTab.classList.toggle('active', mode === 'proposal');
    }
    this.el.setSwitcher.querySelectorAll('.set-tab').forEach((tab, i) => {
      tab.classList.toggle('active', mode !== 'proposal' && i === this.currentSetIndex);
    });

    if (mode === 'proposal') {
      this.el.refCard.classList.add('hidden');
      if (this.el.proposalFrame && !this.el.proposalFrame.getAttribute('src')) {
        this.el.proposalFrame.setAttribute('src', 'proposal-analysis.html');
      }
      if (window.location.hash !== '#proposal') {
        history.replaceState(null, '', '#proposal');
      }
    } else if (window.location.hash === '#proposal') {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }

    if (mode === 'showcase') {
      this.engine.showAllBricks();
      this.el.btnStartAssembly.innerHTML = '<span class="btn-icon">📦</span><span class="btn-label">開箱組裝</span>';
    } else if (mode === 'bags') {
      this._renderBagsWorkbench();
    } else if (mode === 'build') {
      const prog = this.progressMap.get(this.currentSet.id);
      this.engine.setAutoRotate(false);
      this.el.btnAutoRotate.setAttribute('aria-pressed', 'false');
      this.engine.setExplodeFactor(0);
      this.engine.setAssemblyStep(prog.builtStep, false);
      this._renderManualPanel();
    }
  }

  _pickBagSprite(bag, orderIdx) {
    const items = bag.bom?.items || [];
    let redDark = 0, greenEarth = 0, whiteBlue = 0;
    for (const it of items) {
      const hex = (it.hex || '').toLowerCase();
      const q = it.qty || 1;
      if (hex.includes('c91a') || hex.includes('b400') || hex.includes('d92') || hex.includes('1b2a') || hex.includes('111')) redDark += q;
      else if (hex.includes('2378') || hex.includes('4b9f') || hex.includes('e4cd') || hex.includes('958a') || hex.includes('5839') || hex.includes('2e7d')) greenEarth += q;
      else whiteBlue += q;
    }
    const sprites = ['assets/unbox/bag_poly_1.jpg', 'assets/unbox/bag_poly_2.jpg', 'assets/unbox/bag_poly_3.jpg'];
    if (redDark > whiteBlue && redDark > greenEarth) return sprites[0];
    if (greenEarth > whiteBlue * 0.45 && greenEarth > redDark) return sprites[2];
    return sprites[orderIdx % 3];
  }

  _renderBagsWorkbench() {
    const prog = this.progressMap.get(this.currentSet.id);
    const summaries = computeBagSummaries(this.currentSet);
    const defaultIds = summaries.map(b => b.id);
    if (!Array.isArray(prog.bagOrder) || prog.bagOrder.length !== defaultIds.length) {
      prog.bagOrder = [...defaultIds];
    }
    const isCustomOrder = prog.bagOrder.some((id, idx) => id !== defaultIds[idx]);
    if (this.el.btnResetBagOrder) {
      this.el.btnResetBagOrder.classList.toggle('hidden', !isCustomOrder);
    }

    const summaryById = new Map(summaries.map(b => [b.id, b]));
    const orderedBags = prog.bagOrder.map(id => summaryById.get(id)).filter(Boolean);

    this.el.wbTitle.textContent = `#${this.currentSet.setNumber} ${this.currentSet.name} — 零件袋工作台`;
    this.el.bookletTitle.textContent = `官方樂高風格組裝說明書 (共 ${this.currentSet.steps.length} 步驟)`;

    // Find next uncompleted bag following user's current installation sequence
    let nextBagId = orderedBags[0]?.id ?? 1;
    for (const bag of orderedBags) {
      const maxStepInBag = Math.max(...bag.steps);
      if (prog.builtStep < maxStepInBag) {
        nextBagId = bag.id;
        break;
      }
      nextBagId = -1;
    }

    let dragFromIdx = null;
    const moveBag = (fromIdx, toIdx) => {
      if (fromIdx === toIdx || toIdx < 0 || toIdx >= prog.bagOrder.length) return;
      const [moved] = prog.bagOrder.splice(fromIdx, 1);
      prog.bagOrder.splice(toIdx, 0, moved);
      this._renderBagsWorkbench();
    };

    this.el.bagsGrid.innerHTML = '';
    orderedBags.forEach((bag, orderIdx) => {
      const displaySeq = orderIdx + 1;
      const minStep = Math.min(...bag.steps);
      const maxStep = Math.max(...bag.steps);
      const isCompleted = prog.builtStep >= maxStep;
      const isNext = bag.id === nextBagId;
      const spriteUrl = this._pickBagSprite(bag, orderIdx);

      const card = document.createElement('div');
      card.className = `polybag-card ${isCompleted ? 'completed' : ''} ${isNext ? 'active-next' : ''}`;
      card.setAttribute('role', 'button');
      card.setAttribute('tabindex', '0');
      card.setAttribute('draggable', 'true');
      card.dataset.orderIdx = String(orderIdx);

      // Show top 7 unique color swatches inside the transparent polybag
      const uniqueHexes = [...new Set(bag.bom.items.map(i => i.hex))].slice(0, 7);
      const swatchesHtml = uniqueHexes.map(hex => `<span class="bag-swatch-dot" style="background:${hex}"></span>`).join('');

      let actionText = '✂️ 撕開此包零件';
      if (isCompleted) actionText = '✅ 已完成（可重看）';
      else if (prog.openedBags.has(bag.id)) actionText = '🧱 繼續組裝此包';

      const orderTagText = displaySeq !== bag.id
        ? `順位 ${displaySeq} · 原第 ${bag.id} 包`
        : `安裝順位 ${displaySeq}`;

      card.innerHTML = `
        <div class="bag-order-bar">
          <span class="bag-order-tag ${displaySeq !== bag.id ? 'custom' : ''}">⠿ ${orderTagText}</span>
          <div class="bag-order-arrows">
            <button type="button" class="bag-move-btn" data-dir="-1" title="往前調整安裝順序" ${orderIdx === 0 ? 'disabled' : ''}>◀</button>
            <button type="button" class="bag-move-btn" data-dir="1" title="往後調整安裝順序" ${orderIdx === orderedBags.length - 1 ? 'disabled' : ''}>▶</button>
          </div>
        </div>
        <div class="bag-visual-wrap">
          <img class="bag-visual-img" src="${spriteUrl}" alt="第 ${displaySeq} 包樂高積木零件袋" loading="lazy" />
          <div class="bag-label-overlay">
            <div class="bag-big-number">${displaySeq}</div>
            <div class="bag-label-studs" aria-hidden="true"><span></span><span></span><span></span><span></span></div>
          </div>
        </div>
        <div class="bag-title">${bag.title.replace(/^第 \d 包：/, '')}</div>
        <div class="bag-meta">${bag.pieceCount} 件零件・步驟 ${minStep}–${maxStep}</div>
        <div class="bag-swatches">${swatchesHtml}</div>
        <div class="bag-action-pill">${actionText}</div>
      `;

      // Order adjustment arrow buttons
      card.querySelectorAll('.bag-move-btn').forEach(btn => {
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          const dir = Number(btn.dataset.dir);
          moveBag(orderIdx, orderIdx + dir);
        });
      });

      // Drag-and-drop reordering
      card.addEventListener('dragstart', (ev) => {
        dragFromIdx = orderIdx;
        card.classList.add('dragging');
        if (ev.dataTransfer) {
          ev.dataTransfer.effectAllowed = 'move';
          ev.dataTransfer.setData('text/plain', String(orderIdx));
        }
      });
      card.addEventListener('dragend', () => {
        card.classList.remove('dragging');
        this.el.bagsGrid.querySelectorAll('.drag-over').forEach(el => el.classList.remove('drag-over'));
      });
      card.addEventListener('dragover', (ev) => {
        ev.preventDefault();
        if (dragFromIdx !== null && dragFromIdx !== orderIdx) {
          card.classList.add('drag-over');
        }
      });
      card.addEventListener('dragleave', () => card.classList.remove('drag-over'));
      card.addEventListener('drop', (ev) => {
        ev.preventDefault();
        card.classList.remove('drag-over');
        const from = dragFromIdx !== null ? dragFromIdx : Number(ev.dataTransfer?.getData('text/plain'));
        if (!Number.isNaN(from) && from !== orderIdx) {
          moveBag(from, orderIdx);
        }
      });

      const openThisBag = () => {
        this.sfx.playBagTear();
        prog.openedBags.add(bag.id);
        prog.activeBagId = bag.id;
        if (prog.builtStep < minStep - 1) {
          prog.builtStep = minStep - 1;
        } else if (isCompleted) {
          prog.builtStep = minStep - 1;
        }
        this.setMode('build');
        this.showToast(`已撕開順位 ${displaySeq}（原第 ${bag.id} 包，${bag.pieceCount} 件零件已倒出至托盤）`);
      };

      card.addEventListener('click', openThisBag);
      card.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          openThisBag();
        }
      });

      this.el.bagsGrid.appendChild(card);
    });
  }

  _renderManualPanel() {
    const prog = this.progressMap.get(this.currentSet.id);
    const totalSteps = this.currentSet.steps.length;
    const summaries = computeBagSummaries(this.currentSet);
    const currentBag = summaries.find(b => b.id === prog.activeBagId) || summaries[0];
    const maxStepInBag = Math.max(...currentBag.steps);

    // Determine which step is currently being instructed (next step to place)
    const displayStepNum = Math.min(prog.builtStep + 1, totalSteps);
    const stepMeta = this.currentSet.steps.find(s => s.step === displayStepNum) || this.currentSet.steps[totalSteps - 1];

    const bagCompleted = prog.builtStep >= maxStepInBag;
    const setCompleted = prog.builtStep >= totalSteps;

    this.el.manualBagBadge.textContent = `BAG ${currentBag.id}`;
    this.el.manualStepNum.textContent = String(setCompleted ? totalSteps : displayStepNum);
    this.el.manualStepTotal.textContent = `/ ${totalSteps}`;
    this.el.manualProgressFill.style.width = `${Math.round((prog.builtStep / totalSteps) * 100)}%`;

    this.el.manualStepTitle.textContent = setCompleted
      ? `🎉 全部 ${totalSteps} 步驟已完成！`
      : `步驟 ${stepMeta.step}：${stepMeta.title}`;
    this.el.manualStepTip.textContent = setCompleted
      ? `你已親手完成「${this.currentSet.name}」的整組樂高建築模型！`
      : stepMeta.tip;

    // Render Official LEGO Blue-Bordered Parts Callout Box for the active step
    const stepBom = computeBOM(this.currentSet.bricks, { step: stepMeta.step });
    this.el.calloutCount.textContent = `${stepBom.totalCount} 件`;
    this.el.calloutPartsGrid.innerHTML = stepBom.items.map(item => `
      <button type="button" class="callout-part-item" data-part="${item.partKey}" data-color="${item.colorKey}" data-step-qty="${item.qty}" title="點擊檢閱 3D 零件：${item.partZh} (${item.partName}) - ${item.colorZh}">
        ${renderPartSVG(item)}
        <div class="callout-part-info">
          <span class="callout-qty">${item.qty}×</span>
          <span class="callout-name">${item.partZh}</span>
          <span class="callout-id">#${item.partId}・${item.colorZh}</span>
        </div>
      </button>
    `).join('');

    // Render Official-Booklet-Style 2D Step Assembly Blueprint
    this._renderStep2DDiagram(setCompleted ? totalSteps : displayStepNum);

    // Remaining pieces in current bag
    const remainingInBag = this.currentSet.bricks.filter(
      b => b.bag === currentBag.id && b.step > prog.builtStep
    ).length;
    this.el.bagTrayText.textContent = `第 ${currentBag.id} 包托盤剩餘零件：${remainingInBag} 件`;

    // Milestone Banner (Bag completed or entire Set completed)
    if (setCompleted) {
      this.el.milestoneBanner.classList.remove('hidden');
      this.el.milestoneEmoji.textContent = '🏆';
      this.el.milestoneTitle.textContent = `恭喜完成 ${this.currentSet.name}！`;
      this.el.milestoneSub.textContent = `${this.currentSet.bags.length} 包零件共 ${this.currentSet.bricks.length} 塊積木已全部精準組裝。`;
      this.el.btnNextBagAction.textContent = '✨ 進入 3D 典藏展示';
    } else if (bagCompleted) {
      this.el.milestoneBanner.classList.remove('hidden');
      this.el.milestoneEmoji.textContent = '🎉';
      this.el.milestoneTitle.textContent = `第 ${currentBag.id} 包零件組裝完成！`;
      this.el.milestoneSub.textContent = `接下來請拆開第 ${currentBag.id + 1} 包零件袋繼續建構。`;
      this.el.btnNextBagAction.textContent = `🛍️ 拆開第 ${currentBag.id + 1} 包零件`;
    } else {
      this.el.milestoneBanner.classList.add('hidden');
    }

    // Orange LEGO target placement highlight box for current step
    if (!bagCompleted && !setCompleted) {
      this.engine.highlightStep(displayStepNum);
    } else {
      this.engine.clearHighlight();
    }

    // Button states
    this.el.btnPrevStep.disabled = prog.builtStep <= 0;
    this.el.btnNextStep.disabled = bagCompleted || setCompleted;
    this.el.btnNextStep.textContent = setCompleted
      ? '✅ 已完工'
      : (bagCompleted
        ? '🛍️ 請拆開下一包'
        : (stepMeta.hasSticker ? `🏷️ 貼上貼紙並放置步驟 ${displayStepNum}` : `🧱 放置步驟 ${displayStepNum} 積木`));
  }

  /**
   * Renders an official-instruction-booklet-style 2D blueprint for the active step:
   * - Previously placed bricks in ghosted context
   * - Current-step bricks in full LEGO color + bright lime-green (#84CC16) placement highlight outline
   * - Directional snap-in assembly arrow(s) & large booklet step numeral
   */
  _renderStep2DDiagram(stepNum) {
    const host = this.el.step2dDiagram;
    if (!host || !this.currentSet) return;

    const isVehicle = this.currentSet.id === 'set11_road_bike' || this.currentSet.id === 'set12_ducati_mx' || this.currentSet.id === 'set13_frieren_21592' || this.currentSet.id === 'set14_mtb_van_60512';
    const view = this._step2dViewOverride || (isVehicle ? 'side' : 'top');
    if (this.el.step2dViewTabs) {
      this.el.step2dViewTabs.querySelectorAll('.step-2d-tab').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.view === view);
      });
    }

    const allUpToStep = this.currentSet.bricks.filter(b => b.step <= stepNum);
    const prior = allUpToStep.filter(b => b.step < stepNum);
    const curr = allUpToStep.filter(b => b.step === stepNum);
    if (!allUpToStep.length) {
      host.innerHTML = '';
      return;
    }

    // Compute 2D bounding box in stud units: top=(x, z), side=(x, -yStud)
    const getPt = (b) => {
      const p = PARTS[b.part];
      const yStud = b.y * 0.4 + (p?.centerOrigin ? 0 : ((p?.h || 1) * 0.2));
      return view === 'side' ? [b.x, -yStud] : [b.x, b.z];
    };
    const getExtent = (b) => {
      const p = PARTS[b.part];
      if (!p) return [1, 1];
      if (p.shape === 'bike_tyre') return view === 'side' ? [30.2, 30.2] : [30.2, 1.6];
      if (p.shape === 'mx_tyre') return view === 'side' ? [13.4, 13.4] : [13.4, 2.2];
      if (p.shape === 'mx_rim') return view === 'side' ? [9.8, 9.8] : [9.8, 1.6];
      if (p.shape === 'gear_64t') return view === 'side' ? [8.1, 8.1] : [8.1, 0.6];
      if (p.shape === 'disc_rotor') return view === 'side' ? [5.4, 5.4] : [5.4, 0.5];
      if (p.shape === 'gear_20t') return view === 'side' ? [3.2, 3.2] : [3.2, 0.6];
      if (p.shape === 'bike_rim_seg') return view === 'side' ? [3.2, 6.2] : [6.2, 1.2];
      const isRot = ((b.rot || 0) % 2) === 1;
      const bw = b.len || (isRot ? p.d : p.w);
      const bd = isRot ? p.w : p.d;
      const bh = p.h * 0.4;
      return view === 'side' ? [bw, Math.max(0.55, bh)] : [bw, Math.max(0.55, bd)];
    };

    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
    for (const b of allUpToStep) {
      const [u, v] = getPt(b);
      const [eu, ev] = getExtent(b);
      if (u - eu / 2 < minU) minU = u - eu / 2;
      if (u + eu / 2 > maxU) maxU = u + eu / 2;
      if (v - ev / 2 < minV) minV = v - ev / 2;
      if (v + ev / 2 > maxV) maxV = v + ev / 2;
    }
    const pad = Math.max(3.0, Math.max(maxU - minU, maxV - minV) * 0.14);
    const vbX = minU - pad;
    const vbY = minV - pad;
    const vbW = Math.max(8, (maxU - minU) + pad * 2);
    const vbH = Math.max(8, (maxV - minV) + pad * 2);
    const swBase = Math.max(0.08, Math.min(0.45, Math.max(vbW, vbH) * 0.0055));

    const drawBrick = (b, isNew) => {
      const p = PARTS[b.part];
      const c = COLORS[b.color] || COLORS.WHITE;
      if (!p) return '';
      const [u, v] = getPt(b);
      const [eu, ev] = getExtent(b);
      const fill = c.hex;
      const op = isNew ? (c.transparent ? 0.78 : 0.96) : 0.34;
      const stroke = isNew ? '#84CC16' : '#475569';
      const sw = isNew ? (swBase * 1.9).toFixed(2) : (swBase * 0.8).toFixed(2);

      if (view === 'side' && p.shape === 'bike_tyre') {
        return `<circle cx="${u.toFixed(2)}" cy="${v.toFixed(2)}" r="14.4" fill="none" stroke="${fill}" stroke-width="1.45" opacity="${op}"/>` +
               (isNew ? `<circle cx="${u.toFixed(2)}" cy="${v.toFixed(2)}" r="15.1" fill="none" stroke="#84CC16" stroke-width="${sw}" stroke-dasharray="1.8 1.2"/>` : '');
      }
      if (view === 'side' && p.shape === 'mx_tyre') {
        return `<circle cx="${u.toFixed(2)}" cy="${v.toFixed(2)}" r="5.65" fill="none" stroke="${fill}" stroke-width="1.75" opacity="${op}"/>` +
               `<circle cx="${u.toFixed(2)}" cy="${v.toFixed(2)}" r="6.55" fill="none" stroke="${isNew ? '#84CC16' : fill}" stroke-width="${isNew ? sw : '0.45'}" stroke-dasharray="0.9 0.55" opacity="${op}"/>`;
      }
      if (view === 'side' && p.shape === 'mx_rim') {
        return `<circle cx="${u.toFixed(2)}" cy="${v.toFixed(2)}" r="4.62" fill="none" stroke="${fill}" stroke-width="0.72" opacity="${op}"/>` +
               `<circle cx="${u.toFixed(2)}" cy="${v.toFixed(2)}" r="1.15" fill="${fill}" fill-opacity="${op}" stroke="${stroke}" stroke-width="${sw}"/>`;
      }
      if (view === 'side' && (p.shape === 'gear_64t' || p.shape === 'disc_rotor' || p.shape === 'gear_20t' || p.shape === 'mx_gear_16t' || p.shape === 'stand_roller')) {
        const r = eu / 2;
        return `<circle cx="${u.toFixed(2)}" cy="${v.toFixed(2)}" r="${r.toFixed(2)}" fill="${fill}" fill-opacity="${op}" stroke="${stroke}" stroke-width="${sw}"/>`;
      }
      if (view === 'top' && (p.shape === 'round' || p.shape === 'round_plate' || p.shape === 'round_tile' || p.shape === 'dish' || p.shape === 'cooling_fan')) {
        const r = Math.min(eu, ev) / 2;
        return `<circle cx="${u.toFixed(2)}" cy="${v.toFixed(2)}" r="${r.toFixed(2)}" fill="${fill}" fill-opacity="${op}" stroke="${stroke}" stroke-width="${sw}"/>`;
      }

      let deg = 0;
      if (view === 'side' && b.rz !== undefined) deg = -b.rz;
      else if (view === 'top' && b.rotDeg !== undefined) deg = -b.rotDeg;
      else if (view === 'top' && b.ry !== undefined) deg = -b.ry;

      const x0 = (u - eu / 2).toFixed(2);
      const y0 = (v - ev / 2).toFixed(2);
      const tf = Math.abs(deg) > 0.5 ? ` transform="rotate(${deg.toFixed(1)} ${u.toFixed(2)} ${v.toFixed(2)})"` : '';
      return `<rect x="${x0}" y="${y0}" width="${eu.toFixed(2)}" height="${ev.toFixed(2)}" rx="${(swBase * 0.7).toFixed(2)}" fill="${fill}" fill-opacity="${op}" stroke="${stroke}" stroke-width="${sw}"${tf}/>`;
    };

    // Keep SVG crisp & fast even on 13,000-brick UCS sets by sampling ghost background bricks if > 700
    const priorStride = prior.length > 700 ? Math.ceil(prior.length / 700) : 1;
    const priorParts = [];
    for (let i = 0; i < prior.length; i += priorStride) {
      priorParts.push(drawBrick(prior[i], false));
    }
    const currStride = curr.length > 500 ? Math.ceil(curr.length / 500) : 1;
    const currParts = [];
    let cSumU = 0, cSumV = 0, cCount = 0;
    for (let i = 0; i < curr.length; i += currStride) {
      currParts.push(drawBrick(curr[i], true));
      const [u, v] = getPt(curr[i]);
      cSumU += u; cSumV += v; cCount++;
    }

    // Official-manual style directional assembly arrow pointing into the new bricks
    let arrowSvg = '';
    if (cCount > 0) {
      const cu = cSumU / cCount;
      const cv = cSumV / cCount;
      const arrLen = Math.max(2.6, Math.min(vbW, vbH) * 0.16);
      const head = arrLen * 0.36;
      const tipY = cv - Math.max(0.8, vbH * 0.04);
      const tailY = Math.max(vbY + arrLen * 0.3, tipY - arrLen);
      arrowSvg = `
        <g>
          <line x1="${cu.toFixed(2)}" y1="${tailY.toFixed(2)}" x2="${cu.toFixed(2)}" y2="${(tipY - head * 0.55).toFixed(2)}" stroke="#DC2626" stroke-width="${(swBase * 2.8).toFixed(2)}" stroke-linecap="round"/>
          <polygon points="${cu.toFixed(2)},${tipY.toFixed(2)} ${(cu - head * 0.65).toFixed(2)},${(tipY - head).toFixed(2)} ${(cu + head * 0.65).toFixed(2)},${(tipY - head).toFixed(2)}" fill="#DC2626" stroke="#FFFFFF" stroke-width="${(swBase * 0.7).toFixed(2)}"/>
        </g>`;
    }

    const fontSize = (Math.min(vbW, vbH) * 0.16).toFixed(2);
    const badgeX = (vbX + vbW * 0.035).toFixed(2);
    const badgeY = (vbY + Math.min(vbW, vbH) * 0.17).toFixed(2);

    host.innerHTML = `
      <svg viewBox="${vbX.toFixed(2)} ${vbY.toFixed(2)} ${vbW.toFixed(2)} ${vbH.toFixed(2)}" preserveAspectRatio="xMidYMid meet">
        ${priorParts.join('')}
        ${currParts.join('')}
        ${arrowSvg}
        <text x="${badgeX}" y="${badgeY}" font-family="JetBrains Mono, monospace" font-weight="800" font-size="${fontSize}" fill="#FFFFFF" stroke="#1E293B" stroke-width="${(swBase * 1.4).toFixed(2)}" paint-order="stroke">${stepNum}</text>
      </svg>`;
  }

  _placeNextStep() {
    const prog = this.progressMap.get(this.currentSet.id);
    const totalSteps = this.currentSet.steps.length;
    const summaries = computeBagSummaries(this.currentSet);
    const currentBag = summaries.find(b => b.id === prog.activeBagId) || summaries[0];
    const maxStepInBag = Math.max(...currentBag.steps);

    if (prog.builtStep >= maxStepInBag || prog.builtStep >= totalSteps) {
      this._stopAutoBuild();
      return;
    }

    prog.builtStep += 1;
    this.engine.setAssemblyStep(prog.builtStep, true);
    this.sfx.playSnap();

    if (prog.builtStep === maxStepInBag || prog.builtStep === totalSteps) {
      this._stopAutoBuild();
      setTimeout(() => this.sfx.playChime(), 360);
    }

    this._renderManualPanel();
  }

  _undoStep() {
    this._stopAutoBuild();
    const prog = this.progressMap.get(this.currentSet.id);
    if (prog.builtStep <= 0) return;
    prog.builtStep -= 1;
    this.engine.setAssemblyStep(prog.builtStep, false);
    this._renderManualPanel();
  }

  _toggleAutoBuild() {
    if (this.autoBuildTimer) {
      this._stopAutoBuild();
      return;
    }
    this.el.btnAutoBuild.textContent = '⏸ 暫停';
    this._placeNextStep();
    this.autoBuildTimer = setInterval(() => {
      const prog = this.progressMap.get(this.currentSet.id);
      const summaries = computeBagSummaries(this.currentSet);
      const currentBag = summaries.find(b => b.id === prog.activeBagId) || summaries[0];
      const maxStepInBag = Math.max(...currentBag.steps);
      if (prog.builtStep >= maxStepInBag) {
        this._stopAutoBuild();
      } else {
        this._placeNextStep();
      }
    }, 1150);
  }

  _stopAutoBuild() {
    if (this.autoBuildTimer) {
      clearInterval(this.autoBuildTimer);
      this.autoBuildTimer = null;
    }
    if (this.el?.btnAutoBuild) {
      this.el.btnAutoBuild.textContent = '▶ 自動';
    }
  }

  openBOMModal(bagFilter = 'all') {
    this.bomBagFilter = String(bagFilter);
    this.el.bomModalTitle.textContent = `#${this.currentSet.setNumber} ${this.currentSet.name} — 零件 BOM 表`;
    const bomSrc = this.currentSet.officialBom || this.currentSet.bricks;
    const totalBom = computeBOM(bomSrc);
    const bomNote = this.currentSet.officialBom
      ? '官方 1:1 實物零件表・177 種官方 Design ID'
      : '自訂與未核實料號不可直接下單';
    this.el.bomModalSub.textContent = `共 ${totalBom.totalCount} 件積木・分 ${this.currentSet.bags.length} 包封裝（${bomNote}）`;

    // Dynamically render filter pills for 4-bag, 6-bag, or 8-bag sets
    this.el.bomFilters.innerHTML = [
      `<button class="filter-pill ${this.bomBagFilter === 'all' ? 'active' : ''}" data-bag="all">全部零件 (${totalBom.totalCount})</button>`,
      ...this.currentSet.bags.map(bag => {
        const bagQty = computeBOM(bomSrc, { bag: bag.id }).totalCount;
        return `<button class="filter-pill ${this.bomBagFilter === String(bag.id) ? 'active' : ''}" data-bag="${bag.id}">第 ${bag.id} 包 (${bagQty})</button>`;
      })
    ].join('');

    this._renderBOMTable();
    this.el.bomModal.classList.remove('hidden');
  }

  _renderBOMTable() {
    const filter = this.bomBagFilter === 'all' ? {} : { bag: Number(this.bomBagFilter) };
    const bom = computeBOM(this.currentSet.officialBom || this.currentSet.bricks, filter);

    this.el.bomTableBody.innerHTML = bom.items.map(item => `
      <tr data-part="${item.partKey}" data-color="${item.colorKey}" title="點擊檢閱獨立 3D 零件">
        <td>${renderPartSVG(item)}</td>
        <td><code>${item.partId}</code></td>
        <td>
          <strong>${item.partZh}</strong><br/>
          <span style="font-size:11.5px;color:#7C8594">${item.partName}</span>
        </td>
        <td>
          <span class="color-cell">
            <span class="color-dot" style="background:${item.hex};${item.transparent ? 'opacity:0.75;' : ''}"></span>
            <span>${item.colorZh} <span style="color:#7C8594;font-size:11.5px">(#${item.colorId})</span></span>
          </span>
        </td>
        <td class="num">${item.qty}×</td>
      </tr>
    `).join('');
  }

  _ensurePartInspector3D() {
    if (this._pi) return;
    const container = this.el.partInspectorCanvas;
    const w = container.clientWidth || 314;
    const h = container.clientHeight || 196;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 200);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w, h);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.insertBefore(renderer.domElement, container.firstChild);

    const hemi = new THREE.HemisphereLight('#FFFFFF', '#CBD5E1', 1.15);
    scene.add(hemi);
    const key = new THREE.DirectionalLight('#FFFDF8', 1.35);
    key.position.set(12, 18, 16);
    scene.add(key);
    const fill = new THREE.DirectionalLight('#DCEBFF', 0.55);
    fill.position.set(-14, 10, -10);
    scene.add(fill);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 2.4;

    const partRoot = new THREE.Group();
    scene.add(partRoot);

    this._pi = { scene, camera, renderer, controls, partRoot, rafId: null, active: false };
    const tick = () => {
      this._pi.rafId = requestAnimationFrame(tick);
      if (!this._pi.active) return;
      controls.update();
      renderer.render(scene, camera);
    };
    tick();
  }

  _resolveLDrawPartId(rawId) {
    if (!rawId) return null;
    const aliasMap = {
      '2412bp': '2412b',
      '2431a': '2431',
      '3069ba': '3069b',
      '6636d': '6636',
      '77850r': '77850',
      '3004v': '3004',
      '98138f': '98138',
      '79756s': '79756',
      '3069bpr01': '3069b',
      '3069bpr02': '3069b',
      '3068bpr01': '3068b',
      '87079pr01': '87079',
      '4617848': '92409',
      '6285654': '65416',
      '6535446': '7052',
      '6473422': '73111',
      '6314354': '88517',
      '6115313': '64393',
      '6319983': '11947',
      '6285243': '4175',
      '4640536': '94925',
      '6318582': '69729',
      '6400129': '80274',
      '14769pr01': '14769',
      '2431pr01': '2431',
      '3039pr01': '3039',
      '3039pr02': '3039',
      '3039pr03': '3039',
      '3039pr04': '3039',
      '3039pr05': '3039',
      '3039pr06': '3039'
    };
    return aliasMap[rawId] || rawId;
  }

  async _loadOfficialLDrawPart(ldrawId, colorKey) {
    const baseUrl = 'https://cdn.jsdelivr.net/gh/gkjohnson/ldraw-parts-library@master/complete/ldraw/';
    if (!this._ldrawCache) this._ldrawCache = new Map();
    if (!this._ldrawLoader) {
      const loader = new LDrawLoader();
      loader.setPartsLibraryPath(baseUrl);
      loader.smoothNormals = true;
      this._ldrawLoader = loader;
    }

    let template = this._ldrawCache.get(ldrawId);
    if (!template) {
      template = await this._ldrawLoader.loadAsync(`${baseUrl}parts/${ldrawId}.dat`);
      this._ldrawCache.set(ldrawId, template);
    }

    const clone = template.clone(true);
    const c = COLORS[colorKey] || COLORS.WHITE;
    const brickMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(c.hex),
      roughness: c.roughness ?? 0.26,
      metalness: c.metalness ?? 0.04,
      transparent: !!c.transparent,
      opacity: c.transparent ? (c.opacity ?? 0.72) : 1.0,
      side: THREE.DoubleSide
    });
    const edgeLineMat = new THREE.LineBasicMaterial({ color: '#1E242B', transparent: true, opacity: 0.26 });

    clone.traverse((child) => {
      if (child.isMesh) {
        child.material = brickMat;
        child.castShadow = true;
        child.receiveShadow = true;
      } else if (child.isLineSegments) {
        child.material = edgeLineMat;
      }
    });

    // Convert LDraw Y-down / 20 LDU = 1 stud to Three.js Y-up stud scale
    const root = new THREE.Group();
    clone.rotation.x = Math.PI;
    clone.scale.setScalar(1 / 20);
    root.add(clone);
    root.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(root);
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);
    clone.position.sub(center);
    const maxDim = Math.max(size.x, size.y, size.z, 0.5);
    return { group: root, maxDim };
  }

  _setInspectorModel(group, maxDim) {
    const { partRoot, camera, controls, renderer, scene } = this._pi;
    while (partRoot.children.length > 0) partRoot.remove(partRoot.children[0]);
    partRoot.add(group);
    const dist = Math.max(2.6, maxDim * 1.85);
    camera.position.set(dist * 0.82, dist * 0.58, dist * 0.94);
    controls.target.set(0, 0, 0);
    controls.minDistance = Math.max(1.2, maxDim * 0.72);
    controls.maxDistance = Math.max(8, maxDim * 4.5);
    controls.update();
    renderer.render(scene, camera);
  }

  openPartInspector(partKey, colorKey, stepQty = null) {
    const p = PARTS[partKey];
    const c = COLORS[colorKey];
    if (!p || !c || !this.el.partInspectorPopup) return;

    this._inspectedPart = { partKey, colorKey };
    const reqToken = (this._piReqToken = (this._piReqToken || 0) + 1);
    this.el.piPartId.textContent = `#${p.partId}`;
    this.el.piTitle.textContent = p.zh;
    this.el.piEnName.textContent = p.name;
    this.el.piColorVal.innerHTML = `<span class="color-dot" style="background:${c.hex};flex-shrink:0;"></span><span>${c.zh}</span>`;
    this.el.piDimVal.textContent = `${p.w}×${p.d}×${p.h}`;

    const totalInSet = this.currentSet
      ? this.currentSet.bricks.filter(b => b.part === partKey && b.color === colorKey).length
      : 0;
    this.el.piQtyVal.textContent = stepQty ? `${stepQty} / ${totalInSet}` : `全套 ${totalInSet}×`;

    if (this.el.piCadBadge) {
      this.el.piCadBadge.textContent = '載入官方 CAD...';
      this.el.piCadBadge.classList.remove('official');
    }

    this.el.partInspectorPopup.classList.remove('hidden');
    this._ensurePartInspector3D();

    const w = this.el.partInspectorCanvas.clientWidth || 314;
    const h = this.el.partInspectorCanvas.clientHeight || 196;
    this._pi.camera.aspect = w / h;
    this._pi.camera.updateProjectionMatrix();
    this._pi.renderer.setSize(w, h);
    this._pi.active = true;

    // Instant local preview first (includes underside clutch tubes!)
    const preview = this.engine.buildSinglePartPreview(partKey, colorKey);
    if (preview) {
      this._setInspectorModel(preview.group, preview.maxDim);
    }

    // Async upgrade to real Official LDraw CAD .dat mesh (exact studs, anti-stud tubes, grooves, cutouts!)
    const ldrawId = this._resolveLDrawPartId(p.partId);
    if (ldrawId) {
      this._loadOfficialLDrawPart(ldrawId, colorKey).then((cad) => {
        if (this._piReqToken !== reqToken) return;
        this._setInspectorModel(cad.group, cad.maxDim);
        if (this.el.piCadBadge) {
          this.el.piCadBadge.textContent = `✓ 官方 LDraw CAD (#${ldrawId}.dat)`;
          this.el.piCadBadge.classList.add('official');
        }
      }).catch(() => {
        if (this._piReqToken !== reqToken) return;
        if (this.el.piCadBadge) {
          this.el.piCadBadge.textContent = '3D 模具模型';
          this.el.piCadBadge.classList.remove('official');
        }
      });
    }
  }

  closePartInspector() {
    if (this.el.partInspectorPopup) {
      this.el.partInspectorPopup.classList.add('hidden');
    }
    if (this._pi) this._pi.active = false;
  }

  showToast(message) {
    this.el.toast.textContent = message;
    this.el.toast.classList.remove('hidden');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this.el.toast.classList.add('hidden');
    }, 3200);
  }
}

