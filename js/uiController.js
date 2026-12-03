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
        set11_road_bike: 'docs/SET11_11380_ROAD_BIKE.ldr'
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
        set11_road_bike: 'SET11_11380_ROAD_BIKE_BOM.csv'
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

    // Update Showcase Info Card
    const bom = computeBOM(this.currentSet.bricks);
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
    this.el.boxArtworkImg.src = this.currentSet.refImage;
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

  _renderBagsWorkbench() {
    const prog = this.progressMap.get(this.currentSet.id);
    const summaries = computeBagSummaries(this.currentSet);

    this.el.wbTitle.textContent = `#${this.currentSet.setNumber} ${this.currentSet.name} — 零件袋工作台`;
    this.el.bookletTitle.textContent = `官方樂高風格組裝說明書 (共 ${this.currentSet.steps.length} 步驟)`;

    // Find next uncompleted bag
    let nextBagId = 1;
    for (const bag of summaries) {
      const maxStepInBag = Math.max(...bag.steps);
      if (prog.builtStep < maxStepInBag) {
        nextBagId = bag.id;
        break;
      }
      nextBagId = bag.id + 1;
    }

    this.el.bagsGrid.innerHTML = '';
    for (const bag of summaries) {
      const minStep = Math.min(...bag.steps);
      const maxStep = Math.max(...bag.steps);
      const isCompleted = prog.builtStep >= maxStep;
      const isNext = bag.id === nextBagId;

      const card = document.createElement('button');
      card.className = `polybag-card ${isCompleted ? 'completed' : ''} ${isNext ? 'active-next' : ''}`;

      // Show top 6 unique color swatches inside the transparent polybag
      const uniqueHexes = [...new Set(bag.bom.items.map(i => i.hex))].slice(0, 7);
      const swatchesHtml = uniqueHexes.map(hex => `<span class="bag-swatch-dot" style="background:${hex}"></span>`).join('');

      let actionText = '✂️ 撕開此包零件';
      if (isCompleted) actionText = '✅ 已完成（可重看）';
      else if (prog.openedBags.has(bag.id)) actionText = '🧱 繼續組裝此包';

      card.innerHTML = `
        <div class="bag-big-number">${bag.id}</div>
        <div class="bag-title">${bag.title.replace(/^第 \d 包：/, '')}</div>
        <div class="bag-meta">${bag.pieceCount} 件零件・步驟 ${minStep}–${maxStep}</div>
        <div class="bag-swatches">${swatchesHtml}</div>
        <div class="bag-action-pill">${actionText}</div>
      `;

      card.addEventListener('click', () => {
        this.sfx.playBagTear();
        prog.openedBags.add(bag.id);
        prog.activeBagId = bag.id;
        // If user jumped ahead to a later bag, ensure prior bags' bricks are visible so bricks don't float
        if (prog.builtStep < minStep - 1) {
          prog.builtStep = minStep - 1;
        } else if (isCompleted) {
          // Allow replaying this bag from its first step
          prog.builtStep = minStep - 1;
        }
        this.setMode('build');
        this.showToast(`已撕開第 ${bag.id} 包零件袋（${bag.pieceCount} 件零件已倒出至托盤）`);
      });

      this.el.bagsGrid.appendChild(card);
    }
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
    const totalBom = computeBOM(this.currentSet.bricks);
    this.el.bomModalSub.textContent = `共 ${totalBom.totalCount} 件積木・分 ${this.currentSet.bags.length} 包封裝（自訂與未核實料號不可直接下單）`;

    // Dynamically render filter pills for 4-bag or 6-bag sets
    this.el.bomFilters.innerHTML = [
      `<button class="filter-pill ${this.bomBagFilter === 'all' ? 'active' : ''}" data-bag="all">全部零件</button>`,
      ...this.currentSet.bags.map(bag =>
        `<button class="filter-pill ${this.bomBagFilter === String(bag.id) ? 'active' : ''}" data-bag="${bag.id}">第 ${bag.id} 包</button>`
      )
    ].join('');

    this._renderBOMTable();
    this.el.bomModal.classList.remove('hidden');
  }

  _renderBOMTable() {
    const filter = this.bomBagFilter === 'all' ? {} : { bag: Number(this.bomBagFilter) };
    const bom = computeBOM(this.currentSet.bricks, filter);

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

