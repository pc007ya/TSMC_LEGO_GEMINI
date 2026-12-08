import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { LDrawLoader } from 'three/addons/loaders/LDrawLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PARTS, COLORS, STUD, PLATE } from './legoCatalog.js';

const GAP = 0.028;
const STUD_R = 0.30;
const STUD_H = 0.20;

export class LegoEngine {
  constructor(container) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#EEF1F5');

    const w = container.clientWidth || 800;
    const h = container.clientHeight || 600;

    this.camera = new THREE.PerspectiveCamera(36, w / h, 0.1, 250);
    this.camera.position.set(22, 18, 24);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.03;
    this.controls.minDistance = 6;
    this.controls.maxDistance = 215;
    this.controls.autoRotate = false;
    this.controls.autoRotateSpeed = 0.75;

    this._setupLighting();
    this._setupStudioFloor();

    this.modelGroup = new THREE.Group();
    this.scene.add(this.modelGroup);

    this.highlightGroup = new THREE.Group();
    this.scene.add(this.highlightGroup);

    // Caches (shared geometries + InstancedMesh fast-path keep 6,500+ brick UCS sets at 60fps)
    this.materialCache = new Map();
    this.printTextureCache = new Map();
    this.boxGeoCache = new Map();
    this.edgeGeoCache = new Map();
    this.unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
    this.studGeom = new THREE.CylinderGeometry(STUD_R, STUD_R, STUD_H, 10);
    this.edgeMat = new THREE.LineBasicMaterial({ color: '#1E242B', transparent: true, opacity: 0.11 });
    this.glassEdgeMat = new THREE.LineBasicMaterial({ color: '#7DD3FC', transparent: true, opacity: 0.22 });

    this.currentSet = null;
    this.brickEntries = [];
    this.instancedMeshes = [];
    this._dummy = new THREE.Object3D();
    this.explodeFactor = 0;
    this.cameraTween = null;
    this.clock = new THREE.Clock();

    this._resizeObserver = new ResizeObserver(() => this._onResize());
    this._resizeObserver.observe(container);

    this._animate();
  }

  _setupLighting() {
    const hemi = new THREE.HemisphereLight('#FFFFFF', '#CFD6E0', 0.90);
    hemi.position.set(0, 85, 0);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight('#FFFDF8', 1.38);
    key.position.set(48, 76, 50);
    key.castShadow = true;
    key.shadow.mapSize.width = 2048;
    key.shadow.mapSize.height = 2048;
    key.shadow.camera.near = 5;
    key.shadow.camera.far = 215;
    const d = 62;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = d;
    key.shadow.camera.bottom = -d;
    key.shadow.bias = -0.0004;
    this.scene.add(key);

    const fill = new THREE.DirectionalLight('#DCEBFF', 0.48);
    fill.position.set(-44, 30, -28);
    this.scene.add(fill);

    const rim = new THREE.DirectionalLight('#FFFFFF', 0.35);
    rim.position.set(0, 22, -52);
    this.scene.add(rim);
  }

  _setupStudioFloor() {
    const floorGeo = new THREE.PlaneGeometry(320, 320);
    const floorMat = new THREE.ShadowMaterial({ opacity: 0.16 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.01;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const ringGeo = new THREE.RingGeometry(38.0, 38.25, 96);
    const ringMat = new THREE.MeshBasicMaterial({ color: '#CBD3DF', side: THREE.DoubleSide, transparent: true, opacity: 0.42 });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.005;
    this.scene.add(ring);
  }

  _getMaterial(colorKey, printKey = null) {
    const cacheKey = `${colorKey}__${printKey || ''}`;
    if (this.materialCache.has(cacheKey)) return this.materialCache.get(cacheKey);

    const c = COLORS[colorKey] || COLORS.WHITE;
    const params = {
      color: new THREE.Color(c.hex),
      roughness: c.roughness ?? 0.26,
      metalness: c.metalness ?? 0.03
    };
    if (c.transparent) {
      params.transparent = true;
      params.opacity = c.opacity ?? 0.72;
      params.depthWrite = false;
    }

    const baseMat = new THREE.MeshStandardMaterial(params);

    if (!printKey) {
      this.materialCache.set(cacheKey, baseMat);
      return baseMat;
    }

    const tex = this._getPrintTexture(printKey, c.hex);
    const printMat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.20,
      metalness: 0.02
    });
    const result = { baseMat, printMat };
    this.materialCache.set(cacheKey, result);
    return result;
  }

  /**
   * High-DPI Canvas textures matching the authentic TSMC semiconductor wafer logo
   * and commemorative LEGO printed tiles from the reference photos.
   */
  _getPrintTexture(printKey, bgHex) {
    if (this.printTextureCache.has(printKey)) return this.printTextureCache.get(printKey);

    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    if (printKey === 'TSMC_WAFER') {
      // Authentic TSMC official red semiconductor wafer emblem on white tile
      canvas.width = 512;
      canvas.height = 512;
      ctx.fillStyle = '#F6F7F9';
      ctx.fillRect(0, 0, 512, 512);

      // Subtle sticker border
      ctx.strokeStyle = 'rgba(0,0,0,0.08)';
      ctx.lineWidth = 6;
      ctx.strokeRect(12, 12, 488, 488);

      // Clip to wafer ellipse with flat bottom notch
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(256, 256, 206, 152, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#D11919';
      ctx.fill();
      ctx.clip();

      // Crisp white die/wafer circuit grid lines inside red wafer
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 4;
      for (let x = 76; x <= 436; x += 36) {
        ctx.beginPath(); ctx.moveTo(x, 90); ctx.lineTo(x, 420); ctx.stroke();
      }
      for (let y = 120; y <= 392; y += 34) {
        ctx.beginPath(); ctx.moveTo(40, y); ctx.lineTo(472, y); ctx.stroke();
      }

      // Solid red horizontal band for crisp 'tsmc' lettering
      ctx.fillStyle = '#D11919';
      ctx.fillRect(68, 204, 376, 104);

      // White lowercase 'tsmc' wordmark
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 116px "Inter", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('tsmc', 256, 258);
      ctx.restore();

      // Clean outer red wafer ring stroke
      ctx.strokeStyle = '#B51212';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.ellipse(256, 256, 206, 152, 0, 0, Math.PI * 2);
      ctx.stroke();

    } else if (printKey === 'TSMC_RED') {
      ctx.fillStyle = bgHex || '#F6F7F9';
      ctx.fillRect(0, 0, 512, 256);
      ctx.fillStyle = '#D11919';
      ctx.font = '800 132px "Inter", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('tsmc', 256, 134);

    } else if (printKey === 'JASM') {
      ctx.fillStyle = '#F6F7F9';
      ctx.fillRect(0, 0, 512, 256);
      ctx.fillStyle = '#1E2124';
      ctx.font = '800 118px "Inter", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Jasm', 256, 122);
      ctx.fillStyle = '#D11919';
      ctx.fillRect(108, 188, 296, 12);

    } else if (printKey === 'MORRIS_WALL') {
      // Exact match to img4.jpg front monument plaque
      ctx.fillStyle = '#9EA5AC';
      ctx.fillRect(0, 0, 512, 256);
      ctx.fillStyle = '#2A2F35';
      ctx.font = '800 76px "Noto Sans TC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('張忠謀大樓', 256, 98);
      ctx.font = '700 32px "Inter", sans-serif';
      ctx.fillStyle = '#3C434B';
      ctx.fillText('Morris Chang Building', 256, 174);
      ctx.fillStyle = '#C91A09';
      ctx.fillRect(0, 218, 512, 38);

    } else if (printKey === 'MORRIS_PLAQUE') {
      ctx.fillStyle = '#A8AEB4';
      ctx.fillRect(0, 0, 512, 256);
      ctx.fillStyle = '#1E2124';
      ctx.font = '800 68px "Noto Sans TC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('張忠謀大樓', 256, 104);
      ctx.font = '700 28px "Inter", sans-serif';
      ctx.fillText('Morris Chang Building', 256, 174);
    } else if (printKey === 'NTT_PLAQUE') {
      ctx.fillStyle = '#1E2124';
      ctx.fillRect(0, 0, 512, 256);
      ctx.fillStyle = '#F6F7F9';
      ctx.font = '800 62px "Noto Sans TC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('臺中國家歌劇院', 256, 102);
      ctx.font = '600 26px "Inter", sans-serif';
      ctx.fillStyle = '#CBD5E1';
      ctx.fillText('National Taichung Theater', 256, 174);
      ctx.fillStyle = '#C91A09';
      ctx.fillRect(56, 218, 400, 12);
    } else if (printKey === 'TICEC_PLAQUE') {
      ctx.fillStyle = '#1E2124';
      ctx.fillRect(0, 0, 512, 256);
      ctx.fillStyle = '#F6F7F9';
      ctx.font = '800 54px "Noto Sans TC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('臺中國際會展中心', 256, 98);
      ctx.font = '600 22px "Inter", sans-serif';
      ctx.fillStyle = '#93C5FD';
      ctx.fillText('TICEC • PHASES 1 & 2', 256, 170);
      ctx.fillStyle = '#3AC5ED';
      ctx.fillRect(56, 216, 400, 12);
    } else if (printKey === 'TGM_PLAQUE') {
      ctx.fillStyle = '#1E2124';
      ctx.fillRect(0, 0, 512, 256);
      ctx.fillStyle = '#F6F7F9';
      ctx.font = '800 66px "Noto Sans TC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('臺中綠美圖', 256, 98);
      ctx.font = '600 22px "Inter", sans-serif';
      ctx.fillStyle = '#86EFAC';
      ctx.fillText('TAICHUNG GREEN MUSEUMBRARY', 256, 170);
      ctx.fillStyle = '#1D8F44';
      ctx.fillRect(56, 216, 400, 12);
    } else if (printKey === 'TCH_PLAQUE') {
      ctx.fillStyle = '#1E2124';
      ctx.fillRect(0, 0, 512, 256);
      ctx.fillStyle = '#F6F7F9';
      ctx.font = '800 66px "Noto Sans TC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('臺中市政府', 256, 98);
      ctx.font = '600 22px "Inter", sans-serif';
      ctx.fillStyle = '#CBD5E1';
      ctx.fillText('TAICHUNG CITY HALL', 256, 170);
      ctx.fillStyle = '#C91A09';
      ctx.fillRect(56, 216, 400, 12);
    } else if (printKey === 'DJI_PLAQUE') {
      ctx.fillStyle = '#14181F';
      ctx.fillRect(0, 0, 512, 256);
      ctx.fillStyle = '#F6F7F9';
      ctx.font = '800 60px "Noto Sans TC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('大疆天空之城', 256, 98);
      ctx.font = '600 22px "Inter", sans-serif';
      ctx.fillStyle = '#93C5FD';
      ctx.fillText('DJI SKY CITY • 1:800 SCALE', 256, 170);
      ctx.fillStyle = '#3AC5ED';
      ctx.fillRect(56, 216, 400, 12);
    } else if (printKey === 'DUCATI_222') {
      // Official #42238 Paddock Stand & Front Number Plate graphic: White 222 on left + Ducati Red banner on right
      ctx.fillStyle = '#181A1E';
      ctx.fillRect(0, 0, 512, 256);
      ctx.fillStyle = '#F6F7F9';
      ctx.beginPath();
      ctx.moveTo(16, 20);
      ctx.lineTo(240, 20);
      ctx.lineTo(205, 236);
      ctx.lineTo(16, 236);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#C91A09';
      ctx.beginPath();
      ctx.moveTo(252, 20);
      ctx.lineTo(496, 20);
      ctx.lineTo(496, 236);
      ctx.lineTo(217, 236);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#181A1E';
      ctx.font = 'italic 900 102px "Inter", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('222', 118, 134);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'italic 800 54px "Inter", sans-serif';
      ctx.fillText('DUCATI', 368, 108);
      ctx.font = '700 24px "Inter", sans-serif';
      ctx.fillStyle = '#F8FAFC';
      ctx.fillText('DESMO450 MX', 364, 168);
    } else if (printKey === 'DUCATI_CORSE_222') {
      // Side tail number plate graphic (p131 & p135): White slanted 222 on rear-left, DUCATI CORSE on red forward-right
      ctx.fillStyle = '#C91A09';
      ctx.fillRect(0, 0, 512, 256);
      ctx.fillStyle = '#F6F7F9';
      ctx.beginPath();
      ctx.moveTo(12, 16);
      ctx.lineTo(230, 16);
      ctx.lineTo(180, 240);
      ctx.lineTo(12, 240);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#181A1E';
      ctx.font = 'italic 900 108px "Inter", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('222', 110, 134);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'italic 800 44px "Inter", sans-serif';
      ctx.fillText('DUCATI CORSE', 362, 128);
    } else if (printKey === 'DUCATI_FRONT_222') {
      // Official #42238 Vertical Front Number Plate (p107 & p124): Black top + DUCATI CORSE + large white tilted 222 badge
      ctx.fillStyle = '#181A1E';
      ctx.fillRect(0, 0, 512, 256);
      ctx.fillStyle = '#F6F7F9';
      ctx.beginPath();
      ctx.moveTo(46, 92);
      ctx.lineTo(466, 92);
      ctx.lineTo(444, 242);
      ctx.lineTo(68, 242);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#F97316';
      ctx.font = 'italic 800 32px "Inter", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('DUCATI CORSE', 256, 52);
      ctx.fillStyle = '#181A1E';
      ctx.font = 'italic 900 132px "Inter", sans-serif';
      ctx.fillText('222', 256, 172);
    } else if (printKey === 'DUCATI_450_SHROUD') {
      // Official #42238 Radiator Shroud graphic (p124 & p131): Black upper 450 DESMO MX + Red/Orange racing fade lower scoop
      const grad = ctx.createLinearGradient(0, 0, 512, 256);
      grad.addColorStop(0, '#181A1E');
      grad.addColorStop(0.42, '#1D2024');
      grad.addColorStop(0.58, '#FE6B18');
      grad.addColorStop(1, '#C91A09');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 256);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'italic 900 68px "Inter", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('450', 34, 68);
      ctx.font = '700 28px "Inter", sans-serif';
      ctx.fillStyle = '#E2E8F0';
      ctx.fillText('DESMO MX', 36, 118);
      // Diagonal racing speed stripes
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 10;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(240 + i * 36, 256);
        ctx.lineTo(360 + i * 36, 0);
        ctx.stroke();
      }
    } else if (printKey === 'VAN_COMPASS_BLACK') {
      // Official #60512 Rear Side Panel Graphic: Black & Tan diagonal split with bold Orange 4-point mountain compass star
      ctx.fillStyle = '#1D2024';
      ctx.fillRect(0, 0, 512, 256);
      ctx.fillStyle = '#DAC596';
      ctx.beginPath();
      ctx.moveTo(310, 0);
      ctx.lineTo(512, 0);
      ctx.lineTo(512, 256);
      ctx.lineTo(445, 256);
      ctx.closePath();
      ctx.fill();
      // Subtle outer dark tan shadow star
      const cx = 278, cy = 128;
      ctx.fillStyle = '#7C6D52';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 102); ctx.lineTo(cx + 34, cy - 22); ctx.lineTo(cx + 124, cy);
      ctx.lineTo(cx + 34, cy + 22); ctx.lineTo(cx, cy + 102); ctx.lineTo(cx - 34, cy + 22);
      ctx.lineTo(cx - 124, cy); ctx.lineTo(cx - 34, cy - 22); ctx.closePath();
      ctx.fill();
      // Bold orange compass star
      ctx.fillStyle = '#F25C19';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 94); ctx.lineTo(cx + 28, cy - 20); ctx.lineTo(cx + 114, cy);
      ctx.lineTo(cx + 28, cy + 20); ctx.lineTo(cx, cy + 94); ctx.lineTo(cx - 28, cy + 20);
      ctx.lineTo(cx - 114, cy); ctx.lineTo(cx - 28, cy - 20); ctx.closePath();
      ctx.fill();
      // Dark inner needle & white compass ring
      ctx.fillStyle = '#1D2024';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 82); ctx.lineTo(cx + 14, cy); ctx.lineTo(cx, cy + 82); ctx.lineTo(cx - 14, cy);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#F6F7F9';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(cx, cy, 24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#F25C19';
      ctx.beginPath();
      ctx.arc(cx, cy, 10, 0, Math.PI * 2);
      ctx.fill();
    } else if (printKey === 'VAN_MAP_TAN') {
      // Official #60512 Sliding Side Door Graphic: Tan background with dashed orange mountain bike trail & mountain peaks
      ctx.fillStyle = '#DAC596';
      ctx.fillRect(0, 0, 512, 256);
      ctx.strokeStyle = '#9A8B6C';
      ctx.lineWidth = 6;
      ctx.strokeRect(10, 10, 492, 236);
      // Mountain peak icons
      ctx.fillStyle = '#8F7E5D';
      const peaks = [[92, 92, 34], [220, 66, 28], [398, 96, 36], [150, 198, 32], [326, 186, 30]];
      for (const [px, py, s] of peaks) {
        ctx.beginPath();
        ctx.moveTo(px - s, py + s * 0.7);
        ctx.lineTo(px, py - s * 0.7);
        ctx.lineTo(px + s, py + s * 0.7);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#DAC596';
        ctx.beginPath();
        ctx.moveTo(px - s * 0.35, py - s * 0.2);
        ctx.lineTo(px, py - s * 0.7);
        ctx.lineTo(px + s * 0.35, py - s * 0.2);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#8F7E5D';
      }
      // Winding dashed orange bike trail
      ctx.strokeStyle = '#D9531E';
      ctx.lineWidth = 10;
      ctx.setLineDash([18, 14]);
      ctx.beginPath();
      ctx.moveTo(56, 212);
      ctx.bezierCurveTo(140, 140, 195, 224, 266, 134);
      ctx.bezierCurveTo(328, 56, 386, 162, 456, 52);
      ctx.stroke();
      ctx.setLineDash([]);
      // Start & destination trail markers
      ctx.fillStyle = '#D9531E';
      ctx.beginPath(); ctx.arc(56, 212, 12, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(456, 52, 14, 0, Math.PI * 2); ctx.fill();
    } else if (printKey === 'VAN_ROOF_COMPASS') {
      // Official #60512 Curved Cab Roof Graphic: Tan wedge with large forward-pointing orange/black adventure compass emblem
      ctx.fillStyle = '#DAC596';
      ctx.fillRect(0, 0, 512, 256);
      const cx = 256, cy = 128;
      // Outer dark tan secondary star points
      ctx.fillStyle = '#9A8B6C';
      ctx.beginPath();
      ctx.moveTo(cx + 150, cy); ctx.lineTo(cx + 42, cy + 36); ctx.lineTo(cx, cy + 106);
      ctx.lineTo(cx - 42, cy + 36); ctx.lineTo(cx - 150, cy); ctx.lineTo(cx - 42, cy - 36);
      ctx.lineTo(cx, cy - 106); ctx.lineTo(cx + 42, cy - 36); ctx.closePath();
      ctx.fill();
      // Main orange compass star pointing forward (+X)
      ctx.fillStyle = '#F25C19';
      ctx.beginPath();
      ctx.moveTo(cx + 186, cy); ctx.lineTo(cx + 28, cy + 44); ctx.lineTo(cx - 18, cy + 96);
      ctx.lineTo(cx - 52, cy + 28); ctx.lineTo(cx - 134, cy); ctx.lineTo(cx - 52, cy - 28);
      ctx.lineTo(cx - 18, cy - 96); ctx.lineTo(cx + 28, cy - 44); ctx.closePath();
      ctx.fill();
      // Bold black arrow needle
      ctx.fillStyle = '#1D2024';
      ctx.beginPath();
      ctx.moveTo(cx + 170, cy); ctx.lineTo(cx - 12, cy + 24); ctx.lineTo(cx - 50, cy); ctx.lineTo(cx - 12, cy - 24);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#DAC596';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.arc(cx - 4, cy, 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#F25C19';
      ctx.beginPath();
      ctx.arc(cx - 4, cy, 11, 0, Math.PI * 2);
      ctx.fill();
    } else if (printKey === 'MINIFIG_TORSO_RIDER') {
      // Official #60512 Rider MTB Zip Jacket (6610089): Bright Blue with Dark Blue shoulders, Lime diagonal trail stripes & zipper
      ctx.fillStyle = '#0055BF';
      ctx.fillRect(0, 0, 512, 256);
      // Dark blue upper chest / collar yoke
      ctx.fillStyle = '#1B3A63';
      ctx.fillRect(0, 0, 512, 74);
      // Lime diagonal MTB jersey speed stripes
      ctx.fillStyle = '#9FC33A';
      ctx.beginPath();
      ctx.moveTo(0, 172); ctx.lineTo(512, 82); ctx.lineTo(512, 128); ctx.lineTo(0, 218);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#1B3A63';
      ctx.beginPath();
      ctx.moveTo(0, 214); ctx.lineTo(512, 124); ctx.lineTo(512, 152); ctx.lineTo(0, 242);
      ctx.closePath(); ctx.fill();
      // Center silver jacket zipper
      ctx.fillStyle = '#CBD5E1';
      ctx.fillRect(249, 20, 14, 236);
      ctx.fillStyle = '#1D2024';
      ctx.fillRect(246, 20, 4, 236);
      ctx.fillRect(262, 20, 4, 236);
    } else if (printKey === 'MINIFIG_TORSO_MECHANIC') {
      // Official #60512 Mechanic Jacket (6310580): Teal open jacket over Dark Purple MTB jersey with magenta/white graphic
      ctx.fillStyle = '#008F9B';
      ctx.fillRect(0, 0, 512, 256);
      // Dark purple inner jersey
      ctx.fillStyle = '#3F3691';
      ctx.fillRect(142, 0, 228, 256);
      // White & magenta chest graphic stripe
      ctx.fillStyle = '#F6F7F9';
      ctx.fillRect(160, 88, 192, 48);
      ctx.fillStyle = '#C4458B';
      ctx.beginPath();
      ctx.moveTo(176, 128); ctx.lineTo(256, 94); ctx.lineTo(336, 128); ctx.closePath();
      ctx.fill();
      // Jacket lapels & zipper trim
      ctx.fillStyle = '#1D2024';
      ctx.fillRect(136, 0, 10, 256);
      ctx.fillRect(366, 0, 10, 256);
      // Pocket lines on teal jacket
      ctx.strokeStyle = '#006B75';
      ctx.lineWidth = 8;
      ctx.strokeRect(24, 154, 88, 72);
      ctx.strokeRect(400, 154, 88, 72);
    } else if (printKey === 'MINIFIG_FACE_SMILE') {
      // Authentic LEGO Minifigure Smiling Face (6288000 / 6215170)
      ctx.fillStyle = '#F2CD37';
      ctx.fillRect(0, 0, 512, 256);
      // Eyebrows
      ctx.strokeStyle = '#352218';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(174, 72); ctx.quadraticCurveTo(202, 58, 228, 70); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(284, 70); ctx.quadraticCurveTo(310, 58, 338, 72); ctx.stroke();
      // Classic LEGO black oval eyes with crisp white catchlights
      ctx.fillStyle = '#1D2024';
      ctx.beginPath(); ctx.ellipse(202, 114, 16, 20, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(310, 114, 16, 20, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath(); ctx.arc(197, 106, 6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(305, 106, 6, 0, Math.PI * 2); ctx.fill();
      // Confident LEGO smile with white teeth grin
      ctx.strokeStyle = '#1D2024';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(192, 166);
      ctx.quadraticCurveTo(256, 212, 320, 166);
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(202, 170);
      ctx.quadraticCurveTo(256, 198, 310, 170);
      ctx.quadraticCurveTo(256, 182, 202, 170);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    this.printTextureCache.set(printKey, tex);
    return tex;
  }

  _getBoxGeo(bw, bh, bd) {
    const key = `${bw.toFixed(3)}_${bh.toFixed(3)}_${bd.toFixed(3)}`;
    if (!this.boxGeoCache.has(key)) {
      this.boxGeoCache.set(key, new THREE.BoxGeometry(bw, bh, bd));
    }
    return this.boxGeoCache.get(key);
  }

  _addSubtleEdges(mesh, geo, isTransparent, cacheKey = null) {
    let edges;
    if (cacheKey) {
      if (!this.edgeGeoCache.has(cacheKey)) {
        this.edgeGeoCache.set(cacheKey, new THREE.EdgesGeometry(geo, 32));
      }
      edges = this.edgeGeoCache.get(cacheKey);
    } else {
      edges = new THREE.EdgesGeometry(geo, 32);
    }
    const line = new THREE.LineSegments(edges, isTransparent ? this.glassEdgeMat : this.edgeMat);
    mesh.add(line);
  }

  _buildBrickMesh(b) {
    const part = PARTS[b.part];
    if (!part) return null;

    const group = new THREE.Group();
    const cDef = COLORS[b.color] || COLORS.WHITE;
    const matObj = this._getMaterial(b.color, part.print);
    const mat = part.print ? matObj.baseMat : matObj;
    const printMat = part.print ? matObj.printMat : null;

    const w = part.w * STUD;
    const d = part.d * STUD;
    const h = part.h * PLATE;

    if (part.shape === 'wall_tile' || part.shape === 'wall_round_tile') {
      // True vertical SNOT wall-mounted printed tile (facing +Z in local space)
      const thick = 0.24;
      if (part.shape === 'wall_round_tile') {
        const r = Math.min(w, h) * 0.46;
        const discGeo = new THREE.CylinderGeometry(r, r, thick, 28);
        discGeo.rotateX(Math.PI / 2);
        const disc = new THREE.Mesh(discGeo, mat);
        disc.position.set(0, h / 2, -d / 2 + thick / 2 + 0.02);
        disc.castShadow = true;
        group.add(disc);

        if (printMat) {
          const face = new THREE.Mesh(new THREE.CircleGeometry(r * 0.96, 28), printMat);
          face.position.set(0, h / 2, -d / 2 + thick + 0.026);
          group.add(face);
        }
      } else {
        const pw = w - GAP * 2;
        const ph = h - GAP * 2;
        const plateGeo = new THREE.BoxGeometry(pw, ph, thick);
        const mats = printMat ? [mat, mat, mat, mat, printMat, mat] : mat;
        const mesh = new THREE.Mesh(plateGeo, mats);
        mesh.position.set(0, h / 2, -d / 2 + thick / 2 + 0.02);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
      }

    } else if (part.shape === 'cooling_fan') {
      const r = (w / 2) - GAP;
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 24), mat);
      ring.position.y = h / 2;
      ring.castShadow = true;
      group.add(ring);
      const darkCore = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.68, r * 0.68, h + 0.03, 18),
        this._getMaterial('BLACK')
      );
      darkCore.position.y = h / 2 + 0.01;
      group.add(darkCore);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.22, r * 0.22, h + 0.05, 12), mat);
      hub.position.y = h / 2 + 0.02;
      group.add(hub);

    } else if (part.shape === 'v_pillar') {
      // Twin angled V-struts (like Set #01 elevated hall support)
      const strutGeo = new THREE.BoxGeometry(0.22, h * 1.08, 0.22);
      const left = new THREE.Mesh(strutGeo, mat);
      left.position.set(0, h / 2, -0.35);
      left.rotation.x = 0.26;
      left.castShadow = true;
      group.add(left);
      const right = new THREE.Mesh(strutGeo, mat);
      right.position.set(0, h / 2, 0.35);
      right.rotation.x = -0.26;
      right.castShadow = true;
      group.add(right);

    } else if (part.shape === 'round' || part.shape === 'round_plate' || part.shape === 'round_tile') {
      const r = (Math.min(w, d) / 2) - GAP;
      const bodyGeo = new THREE.CylinderGeometry(r, r, h, 24);
      const mats = printMat ? [mat, printMat, mat] : mat;
      const body = new THREE.Mesh(bodyGeo, mats);
      body.position.y = h / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);

      if (part.studs) {
        if (part.w === 1) {
          const stud = new THREE.Mesh(this.studGeom, mat);
          stud.position.y = h + STUD_H / 2;
          stud.castShadow = true;
          group.add(stud);
        } else {
          const halfW = (part.w - 1) / 2;
          const halfD = (part.d - 1) / 2;
          for (let ix = 0; ix < part.w; ix++) {
            for (let iz = 0; iz < part.d; iz++) {
              const sx = (ix - halfW) * STUD;
              const sz = (iz - halfD) * STUD;
              if (Math.hypot(sx, sz) <= r - 0.15) {
                const stud = new THREE.Mesh(this.studGeom, mat);
                stud.position.set(sx, h + STUD_H / 2, sz);
                stud.castShadow = true;
                group.add(stud);
              }
            }
          }
        }
      }
    } else if (part.shape === 'dish') {
      const r = (w / 2) - GAP;
      const geo = new THREE.SphereGeometry(r, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.42);
      const dish = new THREE.Mesh(geo, mat);
      dish.scale.set(1, 0.52, 1);
      dish.position.y = -0.14;
      dish.castShadow = true;
      dish.receiveShadow = true;
      group.add(dish);
      const baseRing = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.94, r * 0.96, 0.24, 28), mat);
      baseRing.position.y = 0.12;
      group.add(baseRing);
    } else if (part.shape === 'cone') {
      const rBot = (w / 2) - GAP;
      const geo = new THREE.CylinderGeometry(STUD_R, rBot, h, 20);
      const cone = new THREE.Mesh(geo, mat);
      cone.position.y = h / 2;
      cone.castShadow = true;
      cone.receiveShadow = true;
      group.add(cone);
      const stud = new THREE.Mesh(this.studGeom, mat);
      stud.position.y = h + STUD_H / 2;
      group.add(stud);
    } else if (part.shape === 'bar') {
      const geo = new THREE.CylinderGeometry(0.14, 0.14, d - GAP * 2, 12);
      geo.rotateX(Math.PI / 2);
      const bar = new THREE.Mesh(geo, mat);
      bar.position.y = h / 2;
      bar.castShadow = true;
      group.add(bar);
    } else if (part.shape === 'plant') {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.13, h * 0.85, 8), mat);
      stem.position.y = h * 0.42;
      stem.castShadow = true;
      group.add(stem);
      for (let i = 0; i < 3; i++) {
        const ang = (i * Math.PI * 2) / 3;
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.24), mat);
        leaf.position.set(Math.cos(ang) * 0.24, h * 0.84, Math.sin(ang) * 0.24);
        leaf.rotation.y = -ang;
        leaf.rotation.z = 0.35;
        leaf.castShadow = true;
        group.add(leaf);
      }
    } else if (part.shape === 'flower') {
      const center = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, h, 10), mat);
      center.position.y = h / 2;
      group.add(center);
      for (let i = 0; i < 5; i++) {
        const ang = (i * Math.PI * 2) / 5;
        const petal = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, h, 8), mat);
        petal.position.set(Math.cos(ang) * 0.28, h / 2, Math.sin(ang) * 0.28);
        petal.castShadow = true;
        group.add(petal);
      }
    } else if (part.shape === 'slope' || part.shape === 'curved_slope') {
      const shape = new THREE.Shape();
      const bw = w - GAP * 2;
      const bd = d - GAP * 2;
      shape.moveTo(-bd / 2, 0);
      shape.lineTo(bd / 2, 0);
      shape.lineTo(bd / 2, h);
      if (part.shape === 'curved_slope') {
        shape.quadraticCurveTo(0, h, -bd / 2, h * 0.22);
      } else {
        shape.lineTo(bd * 0.15, h);
        shape.lineTo(-bd / 2, h * 0.18);
      }
      shape.closePath();

      const extrudeGeo = new THREE.ExtrudeGeometry(shape, { depth: bw, bevelEnabled: false });
      extrudeGeo.translate(0, 0, -bw / 2);
      extrudeGeo.rotateY(Math.PI / 2);
      const mesh = new THREE.Mesh(extrudeGeo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this._addSubtleEdges(mesh, extrudeGeo, !!cDef.transparent);
      group.add(mesh);

      if (printMat) {
        const decal = new THREE.Mesh(new THREE.PlaneGeometry(bw * 0.90, h * 0.82), printMat);
        decal.position.set(0, h * 0.56, bd * 0.14);
        decal.rotation.x = -Math.PI / 4;
        group.add(decal);
      }
    } else if (part.shape === 'fluted_pillar') {
      // Authentic vertical SNOT 2412b grille cladding: recessed dark shaft + 3 continuous vertical steel flutes (2 dark slots per stud)
      const innerGeo = this._getBoxGeo(w - 0.16, h, d - 0.16);
      const inner = new THREE.Mesh(innerGeo, this._getMaterial('BLACK'));
      inner.position.y = h / 2;
      inner.castShadow = true;
      inner.receiveShadow = true;
      group.add(inner);

      const ribThick = 0.10;
      const ribWidth = 0.19;
      const faceZ = (d / 2) - GAP - ribThick / 2;
      const faceX = (w / 2) - GAP - ribThick / 2;
      const ribZGeo = this._getBoxGeo(ribWidth, h, ribThick);
      const ribXGeo = this._getBoxGeo(ribThick, h, ribWidth);
      for (const off of [-0.37, 0, 0.37]) {
        for (const sgn of [-1, 1]) {
          const rz = new THREE.Mesh(ribZGeo, mat);
          rz.position.set(off, h / 2, sgn * faceZ);
          rz.castShadow = true;
          rz.receiveShadow = true;
          group.add(rz);

          const rx = new THREE.Mesh(ribXGeo, mat);
          rx.position.set(sgn * faceX, h / 2, off);
          rx.castShadow = true;
          rx.receiveShadow = true;
          group.add(rx);
        }
      }

      if (part.studs) {
        const stud = new THREE.Mesh(this.studGeom, mat);
        stud.position.y = h + STUD_H / 2;
        stud.castShadow = true;
        group.add(stud);
      }
    } else if (part.shape === 'bike_tyre') {
      // LEGO 7970 Tyre 241 x 12mm: outer radius ~15.08 studs, seats around 224mm aero rim (r=13.98)
      const tyreGeo = new THREE.TorusGeometry(14.42, 0.66, 22, 96);
      const tyre = new THREE.Mesh(tyreGeo, mat);
      tyre.scale.set(1, 1, 1.16);
      tyre.castShadow = true;
      tyre.receiveShadow = true;
      group.add(tyre);

      const beadGeo = new THREE.RingGeometry(13.84, 14.12, 72);
      const beadMat = this._getMaterial('BLACK');
      for (const sgn of [-1, 1]) {
        const bead = new THREE.Mesh(beadGeo, beadMat);
        bead.position.z = sgn * 0.66;
        if (sgn < 0) bead.rotation.y = Math.PI;
        group.add(bead);
      }
    } else if (part.shape === 'bike_rim_seg') {
      // LEGO 7978 224 x 12mm Deep-Section Aero Rim Segment (1/12th of 360° wheel, centered at rMid = 12.55 along +X)
      const rMid = 12.55;
      const rIn = 11.15;
      const rOut = 13.98;
      const halfAng = (29.62 * Math.PI / 180) / 2;
      const segs = 12;
      const rimShape = new THREE.Shape();
      for (let i = 0; i <= segs; i++) {
        const a = -halfAng + (2 * halfAng * i) / segs;
        const px = -rMid + rOut * Math.cos(a);
        const py = rOut * Math.sin(a);
        if (i === 0) rimShape.moveTo(px, py);
        else rimShape.lineTo(px, py);
      }
      for (let i = segs; i >= 0; i--) {
        const a = -halfAng + (2 * halfAng * i) / segs;
        rimShape.lineTo(-rMid + rIn * Math.cos(a), rIn * Math.sin(a));
      }
      rimShape.closePath();

      const rimDepth = 1.06;
      const rimGeo = new THREE.ExtrudeGeometry(rimShape, {
        depth: rimDepth,
        bevelEnabled: true,
        bevelThickness: 0.08,
        bevelSize: 0.06,
        bevelSegments: 2
      });
      rimGeo.translate(0, 0, -rimDepth / 2);
      const rimMesh = new THREE.Mesh(rimGeo, mat);
      rimMesh.castShadow = true;
      rimMesh.receiveShadow = true;
      this._addSubtleEdges(rimMesh, rimGeo, false);
      group.add(rimMesh);

      // Inner spoke nipple eyelet lug at r = 10.96 (signature #11380 detail)
      const lugX = -rMid + 10.96;
      const lugGeo = new THREE.CylinderGeometry(0.44, 0.44, 0.72, 16);
      lugGeo.rotateX(Math.PI / 2);
      const lug = new THREE.Mesh(lugGeo, mat);
      lug.position.set(lugX, 0, 0);
      lug.castShadow = true;
      group.add(lug);

      const collarGeo = new THREE.CylinderGeometry(0.30, 0.30, 0.80, 14);
      collarGeo.rotateX(Math.PI / 2);
      const collar = new THREE.Mesh(collarGeo, this._getMaterial('LIGHT_BLUISH_GRAY'));
      collar.position.set(lugX, 0, 0);
      group.add(collar);

      const holeGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.86, 12);
      holeGeo.rotateX(Math.PI / 2);
      const hole = new THREE.Mesh(holeGeo, this._getMaterial('BLACK'));
      hole.position.set(lugX, 0, 0);
      group.add(hole);
    } else if (part.shape === 'bike_spoke') {
      // LEGO 7967 Tensioned Wheel Spoke Link along local +X
      const span = (b.len || part.w) * STUD;
      const rodGeo = new THREE.CylinderGeometry(0.105, 0.105, Math.max(0.4, span - 0.55), 10);
      rodGeo.rotateZ(Math.PI / 2);
      const rod = new THREE.Mesh(rodGeo, mat);
      rod.castShadow = true;
      group.add(rod);

      const eyeGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.26, 14);
      eyeGeo.rotateX(Math.PI / 2);
      for (const sgn of [-1, 1]) {
        const eye = new THREE.Mesh(eyeGeo, mat);
        eye.position.x = sgn * (span / 2);
        group.add(eye);
      }
    } else if (part.shape === 'disc_rotor') {
      // Ventilated Flat Silver Road Disc Brake Rotor in X-Y plane
      const rOut = 2.72;
      const rIn = 1.88;
      const rotorShape = new THREE.Shape();
      rotorShape.absarc(0, 0, rOut, 0, Math.PI * 2, false);
      const rotorHole = new THREE.Path();
      rotorHole.absarc(0, 0, rIn, 0, Math.PI * 2, true);
      rotorShape.holes.push(rotorHole);

      const rotorGeo = new THREE.ExtrudeGeometry(rotorShape, { depth: 0.14, bevelEnabled: false, curveSegments: 36 });
      rotorGeo.translate(0, 0, -0.07);
      const rotor = new THREE.Mesh(rotorGeo, mat);
      rotor.castShadow = true;
      group.add(rotor);

      // 6 angled spider struts + center mounting ring
      const hubGeo = new THREE.CylinderGeometry(1.05, 1.05, 0.18, 24);
      hubGeo.rotateX(Math.PI / 2);
      group.add(new THREE.Mesh(hubGeo, this._getMaterial('DARK_BLUISH_GRAY')));

      const armGeo = new THREE.BoxGeometry(1.15, 0.20, 0.12);
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const arm = new THREE.Mesh(armGeo, mat);
        arm.position.set(Math.cos(a) * 1.42, Math.sin(a) * 1.42, 0);
        arm.rotation.z = a + 0.32;
        group.add(arm);
      }
      const ventGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.18, 8);
      ventGeo.rotateX(Math.PI / 2);
      const ventMat = this._getMaterial('BLACK');
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        const v = new THREE.Mesh(ventGeo, ventMat);
        v.position.set(Math.cos(a) * 2.30, Math.sin(a) * 2.30, 0);
        group.add(v);
      }
    } else if (part.shape === 'gear_64t') {
      // LEGO 7861 64-Tooth Spur Chainring (outer radius 4.05 studs, 4-arm spider)
      const rOut = 3.88;
      const rIn = 3.22;
      const ringShape = new THREE.Shape();
      ringShape.absarc(0, 0, rOut, 0, Math.PI * 2, false);
      const hole = new THREE.Path();
      hole.absarc(0, 0, rIn, 0, Math.PI * 2, true);
      ringShape.holes.push(hole);

      const ringGeo = new THREE.ExtrudeGeometry(ringShape, { depth: 0.30, bevelEnabled: false, curveSegments: 48 });
      ringGeo.translate(0, 0, -0.15);
      const ring = new THREE.Mesh(ringGeo, mat);
      ring.castShadow = true;
      group.add(ring);

      // Perimeter gear teeth
      const toothGeo = new THREE.BoxGeometry(0.24, 0.20, 0.28);
      for (let i = 0; i < 32; i++) {
        const a = (i * Math.PI * 2) / 32;
        const t = new THREE.Mesh(toothGeo, mat);
        t.position.set(Math.cos(a) * 3.96, Math.sin(a) * 3.96, 0);
        t.rotation.z = a;
        group.add(t);
      }

      // 4 orthogonal Technic cross-spider arms + hub boss
      const spiderH = new THREE.Mesh(new THREE.BoxGeometry(6.55, 0.64, 0.26), mat);
      const spiderV = new THREE.Mesh(new THREE.BoxGeometry(0.64, 6.55, 0.26), mat);
      spiderH.castShadow = true;
      spiderV.castShadow = true;
      group.add(spiderH, spiderV);

      const bossGeo = new THREE.CylinderGeometry(0.95, 0.95, 0.34, 24);
      bossGeo.rotateX(Math.PI / 2);
      group.add(new THREE.Mesh(bossGeo, mat));
    } else if (part.shape === 'gear_20t') {
      // LEGO 7161 20-Tooth Freewheel Ratchet Rear Cassette
      const cogs = [
        [1.56, 0.16, -0.16, mat],
        [1.24, 0.16,  0.02, this._getMaterial('LIGHT_BLUISH_GRAY')],
        [0.94, 0.16,  0.18, mat]
      ];
      for (const [r, th, zOff, cMat] of cogs) {
        const cg = new THREE.CylinderGeometry(r, r, th, 24);
        cg.rotateX(Math.PI / 2);
        const cm = new THREE.Mesh(cg, cMat);
        cm.position.z = zOff;
        cm.castShadow = true;
        group.add(cm);
      }
      const toothGeo = new THREE.BoxGeometry(0.22, 0.16, 0.16);
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI * 2) / 16;
        const t = new THREE.Mesh(toothGeo, mat);
        t.position.set(Math.cos(a) * 1.62, Math.sin(a) * 1.62, -0.16);
        t.rotation.z = a;
        group.add(t);
      }
      const pawlGeo = new THREE.CylinderGeometry(0.56, 0.56, 0.54, 16);
      pawlGeo.rotateX(Math.PI / 2);
      group.add(new THREE.Mesh(pawlGeo, this._getMaterial('BRIGHT_GREEN')));
    } else if (part.shape === 'chain_link') {
      // LEGO 14696 Beveled Chain Link along local +X
      const plateGeo = this._getBoxGeo(0.92, 0.34, 0.08);
      for (const sgn of [-1, 1]) {
        const pl = new THREE.Mesh(plateGeo, mat);
        pl.position.z = sgn * 0.15;
        pl.castShadow = true;
        group.add(pl);
      }
      const rollerGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.36, 10);
      rollerGeo.rotateX(Math.PI / 2);
      for (const rxOff of [-0.28, 0.28]) {
        const rl = new THREE.Mesh(rollerGeo, mat);
        rl.position.x = rxOff;
        group.add(rl);
      }
    } else if (part.shape === 'aero_beam') {
      // Rounded-end Technic Liftarm (32278..32523) or sculpted aerodynamic frame tube (79756/77850/2431a) centered at (0,0,0)
      const bw = (b.len || part.w) * STUD - GAP * 2;
      const bh = h - 0.012;
      const bd = d - GAP * 2;
      const isTechnicBeam = part.partId.startsWith('32');

      if (isTechnicBeam) {
        const r = Math.min(bh / 2, bw / 2);
        const halfSpan = Math.max(0, bw / 2 - r);
        const stShape = new THREE.Shape();
        stShape.absarc(halfSpan, 0, r, -Math.PI / 2, Math.PI / 2, false);
        stShape.absarc(-halfSpan, 0, r, Math.PI / 2, Math.PI * 1.5, false);
        stShape.closePath();

        const beamGeo = new THREE.ExtrudeGeometry(stShape, { depth: bd, bevelEnabled: false, curveSegments: 14 });
        beamGeo.translate(0, 0, -bd / 2);
        const beam = new THREE.Mesh(beamGeo, mat);
        beam.castShadow = true;
        beam.receiveShadow = true;
        this._addSubtleEdges(beam, beamGeo, false);
        group.add(beam);

        // Authentic Technic pin-hole recesses every 1 stud
        const nHoles = Math.max(1, Math.round(b.len || part.w));
        const holeGeo = new THREE.CylinderGeometry(0.24, 0.24, bd + 0.02, 10);
        holeGeo.rotateX(Math.PI / 2);
        const darkMat = this._getMaterial('BLACK');
        for (let i = 0; i < nHoles; i++) {
          const hx = (i - (nHoles - 1) / 2) * STUD;
          if (Math.abs(hx) <= halfSpan + 0.05) {
            const hm = new THREE.Mesh(holeGeo, darkMat);
            hm.position.x = hx;
            group.add(hm);
          }
        }
      } else if (part.partId === '79756') {
        // Authentic LEGO 79756 brick-built chamfered aero frame block (crisp faceted cross-section, NOT a round cylinder!)
        const rx = bh / 2;
        const rz = bd / 2;
        const c = 0.22; // chamfer bevel
        const prof = new THREE.Shape();
        prof.moveTo(-rz + c, -rx);
        prof.lineTo(rz - c, -rx);
        prof.lineTo(rz, -rx + c);
        prof.lineTo(rz, rx - c);
        prof.lineTo(rz - c, rx);
        prof.lineTo(-rz + c, rx);
        prof.lineTo(-rz, rx - c);
        prof.lineTo(-rz, -rx + c);
        prof.closePath();

        const aeroGeo = new THREE.ExtrudeGeometry(prof, { depth: bw, bevelEnabled: false });
        aeroGeo.translate(0, 0, -bw / 2);
        aeroGeo.rotateY(Math.PI / 2);
        const aeroMesh = new THREE.Mesh(aeroGeo, mat);
        aeroMesh.castShadow = true;
        aeroMesh.receiveShadow = true;
        this._addSubtleEdges(aeroMesh, aeroGeo, false);
        group.add(aeroMesh);
      } else {
        const boxGeo = this._getBoxGeo(bw, bh, bd);
        const box = new THREE.Mesh(boxGeo, mat);
        box.castShadow = true;
        box.receiveShadow = true;
        this._addSubtleEdges(box, boxGeo, !!cDef.transparent);
        group.add(box);
      }
    } else if (part.shape === 'stand_leg_clad') {
      // Smooth tile-clad Dark Bluish Gray stand leg beam (exact match to 6650287.pdf p96/p132/p226: sleek tiled faces, no holes on legs)
      const bw = (b.len || part.w) * STUD - GAP * 2;
      const bh = h - 0.012;
      const bd = d - GAP * 2;
      const bodyGeo = this._getBoxGeo(bw, bh, bd);
      const body = new THREE.Mesh(bodyGeo, mat);
      body.castShadow = true;
      body.receiveShadow = true;
      this._addSubtleEdges(body, bodyGeo, false);
      group.add(body);

      // Subtle beveled top tile cladding strip
      const capGeo = this._getBoxGeo(bw - 0.06, 0.14, bd * 0.92);
      const cap = new THREE.Mesh(capGeo, mat);
      cap.position.y = bh / 2 + 0.05;
      this._addSubtleEdges(cap, capGeo, false);
      group.add(cap);
    } else if (part.shape === 'aero_lug_3stud') {
      // LEGO 77850 1x3 Rounded Plate with 3 Open Studs (signature #11380 Seat Cluster & Dropout lug from p132 step 229!)
      const bw = (b.len || part.w) * STUD - GAP * 2;
      const bh = 0.88;
      const bd = 0.34;
      const r = bh / 2;
      const halfSpan = Math.max(0.1, bw / 2 - r);
      const lugShape = new THREE.Shape();
      lugShape.absarc(halfSpan, 0, r, -Math.PI / 2, Math.PI / 2, false);
      lugShape.absarc(-halfSpan, 0, r, Math.PI / 2, Math.PI * 1.5, false);
      lugShape.closePath();

      const lugGeo = new THREE.ExtrudeGeometry(lugShape, { depth: bd, bevelEnabled: false, curveSegments: 14 });
      lugGeo.translate(0, 0, -bd / 2);
      const lug = new THREE.Mesh(lugGeo, mat);
      lug.castShadow = true;
      this._addSubtleEdges(lug, lugGeo, false);
      group.add(lug);

      // 3 raised hollow open studs facing +Z and -Z
      const studRingGeo = new THREE.CylinderGeometry(0.28, 0.28, bd + 0.28, 14);
      studRingGeo.rotateX(Math.PI / 2);
      const holeGeo = new THREE.CylinderGeometry(0.14, 0.14, bd + 0.32, 10);
      holeGeo.rotateX(Math.PI / 2);
      const darkMat = this._getMaterial('BLACK');
      for (let i = -1; i <= 1; i++) {
        const sx = i * Math.min(0.95, halfSpan);
        const sMesh = new THREE.Mesh(studRingGeo, mat);
        sMesh.position.x = sx;
        group.add(sMesh);
        const hMesh = new THREE.Mesh(holeGeo, darkMat);
        hMesh.position.x = sx;
        group.add(hMesh);
      }
    } else if (part.shape === 'sti_lever') {
      // Sculpted Light Bluish Gray Dual-Control STI Brake/Shift Ergonomic Curved Blade + inner shift paddle
      const bladeShape = new THREE.Shape();
      bladeShape.moveTo(-0.48,  2.05);
      bladeShape.lineTo( 0.56,  1.92);
      bladeShape.quadraticCurveTo( 0.88, 0.20, 0.52, -2.10);
      bladeShape.lineTo(-0.18, -2.22);
      bladeShape.quadraticCurveTo( 0.08, -0.25, -0.48, 2.05);
      bladeShape.closePath();
      const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, { depth: 0.48, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 2 });
      bladeGeo.translate(0, 0, -0.24);
      const blade = new THREE.Mesh(bladeGeo, mat);
      blade.castShadow = true;
      this._addSubtleEdges(blade, bladeGeo, false);
      group.add(blade);
      // Secondary dark shift paddle tucked behind brake blade
      const shiftGeo = this._getBoxGeo(0.28, 1.55, 0.22);
      const shiftPaddle = new THREE.Mesh(shiftGeo, this._getMaterial('DARK_BLUISH_GRAY'));
      shiftPaddle.position.set(-0.22, -0.25, 0);
      shiftPaddle.rotation.z = -0.14;
      group.add(shiftPaddle);
    } else if (part.shape === 'saddle_shell') {
      // 100% Faithful Brick-Built LEGO Icons #11380 Saddle (Official Manual 6650287.pdf Pages 99-103, Steps 163-173!)
      // Local +X = saddle nose (forward), -X = saddle tail (rear), Y = 0 is bottom of under-plate, saddle sits at SP_TOP
      const dbgMat = this._getMaterial('DARK_BLUISH_GRAY');
      const lbgMat = this._getMaterial('LIGHT_BLUISH_GRAY');
      const redMat = this._getMaterial('RED');
      const blueMat = this._getMaterial('BLUE');

      // --- Step 163-168 (p.99-100): Under-structure (1x5 LBG rounded spine + 3x3 DBG rear plate + 2x2 round wings) ---
      const spineUnder = new THREE.Mesh(this._getBoxGeo(4.8, PLATE * 0.95, 0.96), lbgMat);
      spineUnder.position.set(1.2, -0.18, 0);
      spineUnder.castShadow = true;
      this._addSubtleEdges(spineUnder, spineUnder.geometry, false);
      group.add(spineUnder);

      const rearBase3x3 = new THREE.Mesh(this._getBoxGeo(2.96, PLATE * 0.95, 2.96), dbgMat);
      rearBase3x3.position.set(-2.5, -0.18, 0);
      rearBase3x3.castShadow = true;
      this._addSubtleEdges(rearBase3x3, rearBase3x3.geometry, false);
      group.add(rearBase3x3);

      // Left & right DBG 2x2 round plates + blue 1x2 lock plates under rear wings (Steps 166-167)
      for (const sgn of [-1, 1]) {
        const wingDisk = new THREE.Mesh(new THREE.CylinderGeometry(0.96, 0.96, PLATE * 0.95, 18), dbgMat);
        wingDisk.position.set(-2.6, -0.52, sgn * 1.15);
        wingDisk.castShadow = true;
        group.add(wingDisk);
        const blueLock = new THREE.Mesh(this._getBoxGeo(0.92, PLATE * 0.85, 1.4), blueMat);
        blueLock.position.set(-1.3, -0.52, sgn * 0.95);
        group.add(blueLock);
      }

      // --- Step 169 (p.100): Left & Right Black Curved Wedge Wing Slopes (80177 / 80178) ---
      for (const sgn of [-1, 1]) {
        const wShape = new THREE.Shape();
        wShape.moveTo(-2.1, 0.52 * sgn);
        wShape.lineTo( 1.8, 0.52 * sgn);
        wShape.lineTo(-1.0, 1.98 * sgn);
        wShape.lineTo(-2.1, 2.02 * sgn);
        wShape.closePath();
        const wGeo = new THREE.ExtrudeGeometry(wShape, { depth: PLATE * 1.35, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 1 });
        wGeo.rotateX(-Math.PI / 2);
        const wing = new THREE.Mesh(wGeo, mat);
        wing.position.set(0, 0.02, 0);
        wing.castShadow = true;
        wing.receiveShadow = true;
        this._addSubtleEdges(wing, wGeo, false);
        group.add(wing);
      }

      // --- Step 170 (p.100): Twin Black 2x2 Quarter-Circle Macaroni Rear Tiles (27925) + 1x1 Quarter Tiles ---
      for (const sgn of [-1, 1]) {
        const qShape = new THREE.Shape();
        qShape.moveTo(0, 0);
        for (let i = 0; i <= 12; i++) {
          const a = (sgn > 0 ? Math.PI * 0.5 : Math.PI) + (i / 12) * (Math.PI * 0.5);
          qShape.lineTo(Math.cos(a) * 1.96, Math.sin(a) * 1.96);
        }
        qShape.closePath();
        const qGeo = new THREE.ExtrudeGeometry(qShape, { depth: PLATE * 1.35, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 1 });
        qGeo.rotateX(-Math.PI / 2);
        const qMesh = new THREE.Mesh(qGeo, mat);
        qMesh.position.set(-2.18, 0.02, sgn * 0.52);
        qMesh.castShadow = true;
        qMesh.receiveShadow = true;
        this._addSubtleEdges(qMesh, qGeo, false);
        group.add(qMesh);
      }

      // --- Step 171 (p.101): Center Black 1x6 Plate + 1x6 Smooth Tile + 1x1 Tile + 1x2 Curved Nose Slope ---
      const nosePlate = new THREE.Mesh(this._getBoxGeo(5.96, PLATE * 0.95, 0.96), mat);
      nosePlate.position.set(1.15, 0.22, 0);
      nosePlate.castShadow = true;
      this._addSubtleEdges(nosePlate, nosePlate.geometry, false);
      group.add(nosePlate);

      const centerTile1x6 = new THREE.Mesh(this._getBoxGeo(5.96, PLATE * 0.95, 0.96), mat);
      centerTile1x6.position.set(-1.15, 0.60, 0);
      centerTile1x6.castShadow = true;
      centerTile1x6.receiveShadow = true;
      this._addSubtleEdges(centerTile1x6, centerTile1x6.geometry, false);
      group.add(centerTile1x6);

      const midTile1x1 = new THREE.Mesh(this._getBoxGeo(0.96, PLATE * 0.95, 0.96), mat);
      midTile1x1.position.set(2.35, 0.60, 0);
      midTile1x1.castShadow = true;
      this._addSubtleEdges(midTile1x1, midTile1x1.geometry, false);
      group.add(midTile1x1);

      // Front 1x2 Black Curved Nose Slope (11477) tapering down cleanly at the nose tip
      const nShape = new THREE.Shape();
      nShape.moveTo(0, 0);
      nShape.lineTo(1.96, 0);
      nShape.lineTo(1.96, 0.14);
      nShape.quadraticCurveTo(0.95, 0.44, 0, 0.44);
      nShape.closePath();
      const nGeo = new THREE.ExtrudeGeometry(nShape, { depth: 0.96, bevelEnabled: false, curveSegments: 10 });
      nGeo.translate(0, 0, -0.48);
      const noseSlope = new THREE.Mesh(nGeo, mat);
      noseSlope.position.set(2.85, 0.36, 0);
      noseSlope.castShadow = true;
      this._addSubtleEdges(noseSlope, nGeo, false);
      group.add(noseSlope);

      // --- Step 172 (p.102): Black Technic Clamp + Red 2L Axle + TWO BLACK LEGO HOCKEY STICKS as Saddle Rails! ---
      // Central Technic seatpost clamp connectors underneath rear-center (local x=-1.55, y=-0.82) — coaxial with SP_TOP!
      const clampBlock = new THREE.Mesh(this._getBoxGeo(1.45, 0.86, 1.48), mat);
      clampBlock.position.set(-1.55, -0.82, 0);
      clampBlock.castShadow = true;
      this._addSubtleEdges(clampBlock, clampBlock.geometry, false);
      group.add(clampBlock);

      // Twin side Technic pin barrels on clampBlock receiving the hockey stick shafts (Step 172-2)
      for (const rz of [-0.56, 0.56]) {
        const barrelGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.92, 14);
        barrelGeo.rotateZ(Math.PI / 2);
        const barrel = new THREE.Mesh(barrelGeo, mat);
        barrel.position.set(-1.45, -0.82, rz);
        group.add(barrel);
      }

      // Red 2L Technic axle descending along 73° seatpost axis directly into SP_TOP (Step 172-3 & 173!)
      const redAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.95, 8), redMat);
      redAxle.position.set(-1.48, -1.42, 0);
      redAxle.rotation.z = 0.28;
      group.add(redAxle);

      // 2x Black LEGO Minifigure Hockey Sticks (93554): rear shaft plugged directly INTO clampBlock (-1.45, -0.82),
      // front angled blade bending UP directly INTO the underside of the LBG 1x5 nose spine (+2.85, -0.18)!
      for (const rz of [-0.56, 0.56]) {
        const shaftGeo = new THREE.CylinderGeometry(0.11, 0.11, 3.65, 10);
        shaftGeo.rotateZ(Math.PI / 2);
        const shaft = new THREE.Mesh(shaftGeo, mat);
        shaft.position.set(0.35, -0.82, rz);
        shaft.castShadow = true;
        group.add(shaft);

        const blade = new THREE.Mesh(this._getBoxGeo(0.98, 0.16, 0.22), mat);
        blade.position.set(2.50, -0.50, rz);
        blade.rotation.z = 0.72;
        blade.castShadow = true;
        group.add(blade);
      }
    } else if (part.shape === 'technic_pin') {
      const span = (b.len || part.w) * STUD - 0.06;
      const pinGeo = new THREE.CylinderGeometry(0.23, 0.23, Math.max(0.3, span), 12);
      pinGeo.rotateZ(Math.PI / 2);
      const pin = new THREE.Mesh(pinGeo, mat);
      pin.castShadow = true;
      group.add(pin);

      const colGeo = new THREE.CylinderGeometry(0.30, 0.30, 0.16, 12);
      colGeo.rotateZ(Math.PI / 2);
      group.add(new THREE.Mesh(colGeo, mat));
    } else if (part.shape === 'half_bushing') {
      // LEGO 32123 Technic Bush 1/2 Smooth: compact cylindrical disk with dark cross-axle recess
      const diskGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.44, 16);
      diskGeo.rotateZ(Math.PI / 2);
      const disk = new THREE.Mesh(diskGeo, mat);
      disk.castShadow = true;
      group.add(disk);
      const holeMat = this._getMaterial('BLACK');
      const slotA = new THREE.Mesh(this._getBoxGeo(0.46, 0.34, 0.12), holeMat);
      const slotB = new THREE.Mesh(this._getBoxGeo(0.46, 0.12, 0.34), holeMat);
      group.add(slotA, slotB);
    } else if (part.shape === 'brick_axle_hole') {
      // LEGO 73230 Brick 1x1 with Axle Hole on side (+X/-X)
      const body = new THREE.Mesh(this._getBoxGeo(w - GAP * 2, h - GAP, d - GAP * 2), mat);
      body.position.y = h / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);
      const holeMat = this._getMaterial('DARK_BLUISH_GRAY');
      const axA = new THREE.Mesh(this._getBoxGeo(w - GAP * 1.4, 0.46, 0.16), holeMat);
      const axB = new THREE.Mesh(this._getBoxGeo(w - GAP * 1.4, 0.16, 0.46), holeMat);
      axA.position.y = h * 0.52;
      axB.position.y = h * 0.52;
      group.add(axA, axB);
    } else if (part.shape === 'jumper_1x2') {
      // LEGO 15573 Plate 1x2 with 1 Centered Stud
      const body = new THREE.Mesh(this._getBoxGeo(w - GAP * 2, h - GAP, d - GAP * 2), mat);
      body.position.y = h / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);
      const stud = new THREE.Mesh(this.studGeom, mat);
      stud.position.set(0, h + STUD_H / 2, 0);
      stud.castShadow = true;
      group.add(stud);
    } else if (part.shape === 'ball_socket') {
      // LEGO 14418 Plate 1x2 with End Mixel Ball Joint Socket Cup
      const body = new THREE.Mesh(this._getBoxGeo(w - GAP * 2, h - GAP, d - GAP * 2), mat);
      body.position.y = h / 2;
      body.castShadow = true;
      group.add(body);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.32, 0.42, 12), mat);
      cup.position.set(0, h + 0.12, 0);
      cup.castShadow = true;
      group.add(cup);
    } else if (part.shape === 'ball_pin') {
      // LEGO 14417 Plate 1x2 with Middle Mixel Towball
      const body = new THREE.Mesh(this._getBoxGeo(w - GAP * 2, h - GAP, d - GAP * 2), mat);
      body.position.y = h / 2;
      body.castShadow = true;
      group.add(body);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), mat);
      ball.position.set(0, -0.22, 0);
      ball.castShadow = true;
      group.add(ball);
    } else if (part.shape === 'plate_clip') {
      // LEGO 63868 Plate 1x2 with Horizontal End C-Clip
      const body = new THREE.Mesh(this._getBoxGeo(w - GAP * 2, h - GAP, d - GAP * 2), mat);
      body.position.y = h / 2;
      body.castShadow = true;
      group.add(body);
      const clipTop = new THREE.Mesh(this._getBoxGeo(0.54, 0.14, 0.36), mat);
      const clipBot = new THREE.Mesh(this._getBoxGeo(0.54, 0.14, 0.36), mat);
      clipTop.position.set(0, h * 0.85, d / 2 + 0.16);
      clipBot.position.set(0, h * 0.15, d / 2 + 0.16);
      group.add(clipTop, clipBot);
    } else if (part.shape === 'plate_handle' || part.shape === 'plate_endbar') {
      // LEGO 48336 / 60478 Plate 1x2 with Bar Handle
      const body = new THREE.Mesh(this._getBoxGeo(w - GAP * 2, h - GAP, d - GAP * 2), mat);
      body.position.y = h / 2;
      body.castShadow = true;
      group.add(body);
      const barGeo = new THREE.CylinderGeometry(0.14, 0.14, d * 0.9, 10);
      barGeo.rotateX(Math.PI / 2);
      const bar = new THREE.Mesh(barGeo, mat);
      bar.position.set(w / 2 + 0.16, h / 2, 0);
      bar.castShadow = true;
      group.add(bar);
    } else if (part.shape === 'round_handle') {
      // LEGO 26047 Plate Round 1x1 with 3.2mm Bar Handle (Frieren's hands!)
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, h - GAP, 14), mat);
      disc.position.y = h / 2;
      disc.castShadow = true;
      group.add(disc);
      const barGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.86, 10);
      barGeo.rotateZ(Math.PI / 2);
      const bar = new THREE.Mesh(barGeo, mat);
      bar.position.set(0, h / 2, 0.52);
      bar.castShadow = true;
      group.add(bar);
    } else if (part.shape === 'snot_bracket' || part.shape === 'snot_bracket_1x1') {
      // LEGO 44728 / 36841 SNOT Bracket: solid backing core + top plate + flush SNOT wall flange
      const core = new THREE.Mesh(this._getBoxGeo(w - GAP * 2, h - GAP, d - GAP * 2), mat);
      core.position.y = h / 2;
      core.castShadow = true;
      core.receiveShadow = true;
      group.add(core);
      const flange = new THREE.Mesh(this._getBoxGeo(w - GAP * 1.6, h - GAP, PLATE * 0.9), mat);
      flange.position.set(0, h / 2, d / 2 - PLATE * 0.35);
      flange.castShadow = true;
      group.add(flange);
    } else if (part.shape === 'tile_clips') {
      // LEGO 30350 Tile 2x3 with Horizontal Clips on top edge
      const body = new THREE.Mesh(this._getBoxGeo(w - GAP * 2, h - GAP, d - GAP * 2), mat);
      body.position.y = h / 2;
      body.castShadow = true;
      group.add(body);
      for (const cx of [-0.45, 0.45]) {
        const lug = new THREE.Mesh(this._getBoxGeo(0.28, h * 0.9, 0.32), mat);
        lug.position.set(cx, h / 2, -d / 2 - 0.14);
        group.add(lug);
      }
    } else if (part.shape === 'van_tyre') {
      // LEGO 58090 / 4619323 Tyre 30.4 x 14 VR Off-Road Knobby (centerOrigin, axle along Z)
      const rOut = 1.88;
      const rIn = 1.06;
      const tyreW = 1.56;
      const sh = new THREE.Shape();
      sh.absarc(0, 0, rOut - 0.12, 0, Math.PI * 2, false);
      const hole = new THREE.Path();
      hole.absarc(0, 0, rIn, 0, Math.PI * 2, true);
      sh.holes.push(hole);
      const ringGeo = new THREE.ExtrudeGeometry(sh, { depth: tyreW, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 2, curveSegments: 28 });
      ringGeo.translate(0, 0, -tyreW / 2);
      const ring = new THREE.Mesh(ringGeo, mat);
      ring.castShadow = true;
      ring.receiveShadow = true;
      group.add(ring);
      // 16 chunky off-road knobby tread lugs around circumference
      const lugGeo = this._getBoxGeo(0.34, 0.24, tyreW * 0.92);
      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2;
        const lug = new THREE.Mesh(lugGeo, mat);
        lug.position.set(Math.cos(ang) * (rOut - 0.06), Math.sin(ang) * (rOut - 0.06), 0);
        lug.rotation.z = ang + Math.PI / 2;
        lug.castShadow = true;
        group.add(lug);
      }
    } else if (part.shape === 'van_rim') {
      // LEGO 55981 / 6109684 Wheel 18 x 14 Off-Road 6-Spoke Rim (centerOrigin, axle along Z)
      const rRim = 1.08;
      const rimW = 1.38;
      const cylGeo = new THREE.CylinderGeometry(rRim, rRim, rimW, 24);
      cylGeo.rotateX(Math.PI / 2);
      const cyl = new THREE.Mesh(cylGeo, mat);
      cyl.castShadow = true;
      group.add(cyl);
      const darkMat = this._getMaterial('DARK_BLUISH_GRAY');
      const dishGeo = new THREE.CylinderGeometry(rRim * 0.78, rRim * 0.78, rimW + 0.06, 20);
      dishGeo.rotateX(Math.PI / 2);
      group.add(new THREE.Mesh(dishGeo, darkMat));
      const spokeGeo = this._getBoxGeo(rRim * 1.56, 0.22, rimW + 0.14);
      for (let i = 0; i < 3; i++) {
        const sp = new THREE.Mesh(spokeGeo, mat);
        sp.rotation.z = (i * Math.PI) / 3;
        group.add(sp);
      }
      const hubGeo = new THREE.CylinderGeometry(0.32, 0.32, rimW + 0.20, 14);
      hubGeo.rotateX(Math.PI / 2);
      group.add(new THREE.Mesh(hubGeo, mat));
    } else if (part.shape === 'axle_plate') {
      // LEGO 4600 / 4211395 Plate 2x4 with Lateral Wheel Pin Holders
      const top = new THREE.Mesh(this._getBoxGeo(w - GAP * 2, PLATE - GAP, d - GAP * 2), mat);
      top.position.y = h - PLATE / 2;
      top.castShadow = true;
      top.receiveShadow = true;
      group.add(top);
      const under = new THREE.Mesh(this._getBoxGeo(w * 0.65, h - PLATE, d - GAP * 2), mat);
      under.position.y = (h - PLATE) / 2;
      group.add(under);
      const pinGeo = new THREE.CylinderGeometry(0.18, 0.18, d + 1.15, 12);
      pinGeo.rotateX(Math.PI / 2);
      const pin = new THREE.Mesh(pinGeo, mat);
      pin.position.y = 0.24;
      group.add(pin);
    } else if (part.shape === 'van_mudguard') {
      // LEGO 50745 / 6170505 Arched Vehicle Mudguard 4 x 1 x 1.67
      const topPlate = new THREE.Mesh(this._getBoxGeo(w - GAP * 2, PLATE, d - GAP * 2), mat);
      topPlate.position.y = h - PLATE / 2;
      topPlate.castShadow = true;
      topPlate.receiveShadow = true;
      group.add(topPlate);
      // Curved wheel arch side cheeks
      const archShape = new THREE.Shape();
      archShape.moveTo(-w / 2 + GAP, 0);
      archShape.lineTo(-w / 2 + GAP, h - PLATE);
      archShape.lineTo(w / 2 - GAP, h - PLATE);
      archShape.lineTo(w / 2 - GAP, 0);
      archShape.lineTo(w / 2 - 0.52, 0);
      archShape.absarc(0, -0.05, 1.48, 0, Math.PI, false);
      archShape.lineTo(-w / 2 + GAP, 0);
      const archGeo = new THREE.ExtrudeGeometry(archShape, { depth: d - GAP * 2, bevelEnabled: false, curveSegments: 20 });
      archGeo.translate(0, 0, -(d - GAP * 2) / 2);
      const archMesh = new THREE.Mesh(archGeo, mat);
      archMesh.castShadow = true;
      archMesh.receiveShadow = true;
      group.add(archMesh);
    } else if (part.shape === 'van_windshield') {
      // LEGO 65633 / 6510175 Curved 3 x 6 x 2 Vehicle Windscreen (swept toward +X front)
      const wsShape = new THREE.Shape();
      wsShape.moveTo(-w / 2 + GAP, 0);
      wsShape.lineTo(w / 2 - GAP, 0);
      wsShape.lineTo(w / 2 - GAP, 0.25);
      wsShape.lineTo(-0.35, h);
      wsShape.lineTo(-w / 2 + GAP, h);
      wsShape.lineTo(-w / 2 + GAP, h - PLATE);
      wsShape.lineTo(-0.48, h - PLATE);
      wsShape.lineTo(w / 2 - 0.34, 0.22);
      wsShape.lineTo(-w / 2 + GAP, 0.22);
      wsShape.closePath();
      const wsGeo = new THREE.ExtrudeGeometry(wsShape, { depth: d - GAP * 2, bevelEnabled: false });
      wsGeo.translate(0, 0, -(d - GAP * 2) / 2);
      const wsMesh = new THREE.Mesh(wsGeo, mat);
      wsMesh.castShadow = false;
      group.add(wsMesh);
      // Translucent side quarter windows closing the A-pillars
      const sideShape = new THREE.Shape();
      sideShape.moveTo(-w / 2 + GAP, 0);
      sideShape.lineTo(w / 2 - GAP, 0);
      sideShape.lineTo(-0.35, h);
      sideShape.lineTo(-w / 2 + GAP, h);
      sideShape.closePath();
      const sideGeo = new THREE.ExtrudeGeometry(sideShape, { depth: 0.16, bevelEnabled: false });
      for (const sz of [-(d / 2 - 0.10), d / 2 - 0.26]) {
        const sm = new THREE.Mesh(sideGeo, mat);
        sm.position.z = sz;
        group.add(sm);
      }
    } else if (part.shape === 'van_cab_roof') {
      // LEGO 6608950 Curved 4 x 6 x 2 Aerodynamic Cab Roof (sloping down toward +X front)
      const rShape = new THREE.Shape();
      rShape.moveTo(-w / 2 + GAP, 0);
      rShape.lineTo(w / 2 - GAP, 0);
      rShape.lineTo(w / 2 - GAP, 0.38);
      rShape.quadraticCurveTo(0.45, h * 0.96, -w / 2 + GAP, h);
      rShape.closePath();
      const rGeo = new THREE.ExtrudeGeometry(rShape, { depth: d - GAP * 2, bevelEnabled: false, curveSegments: 18 });
      rGeo.translate(0, 0, -(d - GAP * 2) / 2);
      const rMesh = new THREE.Mesh(rGeo, mat);
      rMesh.castShadow = true;
      rMesh.receiveShadow = true;
      this._addSubtleEdges(rMesh, rGeo, false);
      group.add(rMesh);
      if (printMat) {
        // Curved decal strip hugging the forward-sloping roof arc so the orange compass emblem pops cleanly
        const decal = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.86, d * 0.78), printMat);
        decal.rotation.x = -Math.PI / 2;
        const holder = new THREE.Group();
        holder.position.set(0.14, h * 0.76, 0);
        holder.rotation.z = -Math.atan2(h * 0.62, w * 0.92);
        decal.position.set(0, 0.16, 0);
        holder.add(decal);
        group.add(holder);
      }
    } else if (part.shape === 'van_bullbar') {
      // LEGO 6608948 Off-Road Front Bull Bar Bumper (mounted at +X nose, spanning Z)
      const railTop = new THREE.Mesh(this._getBoxGeo(0.26, 0.24, d - 0.2), mat);
      railTop.position.set(0.18, h * 0.78, 0);
      railTop.castShadow = true;
      group.add(railTop);
      const railBot = new THREE.Mesh(this._getBoxGeo(0.26, 0.24, d - 0.2), mat);
      railBot.position.set(0.18, h * 0.24, 0);
      railBot.castShadow = true;
      group.add(railBot);
      for (const pz of [-1.55, -0.58, 0.58, 1.55]) {
        const post = new THREE.Mesh(this._getBoxGeo(0.28, h * 0.78, 0.24), mat);
        post.position.set(0.18, h * 0.50, pz);
        post.castShadow = true;
        group.add(post);
      }
      const mount = new THREE.Mesh(this._getBoxGeo(0.55, h * 0.42, d * 0.65), this._getMaterial('DARK_BLUISH_GRAY'));
      mount.position.set(-0.18, h * 0.42, 0);
      group.add(mount);
    } else if (part.shape === 'van_panel') {
      // LEGO 60581 / 6146877 / 4558209 Panel 1 x 4 x 3 with smooth exterior graphic faces
      const body = new THREE.Mesh(this._getBoxGeo(w - GAP * 2, h - GAP, d - GAP * 2), mat);
      body.position.y = h / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      this._addSubtleEdges(body, body.geometry, false);
      group.add(body);
      if (printMat) {
        const decalGeo = new THREE.PlaneGeometry(w * 0.92, h * 0.86);
        const frontDecal = new THREE.Mesh(decalGeo, printMat);
        frontDecal.position.set(0, h / 2, d / 2 - GAP + 0.015);
        group.add(frontDecal);
        const backDecal = new THREE.Mesh(decalGeo, printMat);
        backDecal.position.set(0, h / 2, -(d / 2 - GAP + 0.015));
        backDecal.rotation.y = Math.PI;
        group.add(backDecal);
      }
    } else if (part.shape === 'van_door') {
      // LEGO 6468536 / 6602322 Door 1 x 3 x 3 Van Rear Double Door with vertical handle
      const leaf = new THREE.Mesh(this._getBoxGeo(0.32, h - GAP, d - GAP * 2), mat);
      leaf.position.set(-0.22, h / 2, 0);
      leaf.castShadow = true;
      leaf.receiveShadow = true;
      this._addSubtleEdges(leaf, leaf.geometry, false);
      group.add(leaf);
      // Molded vertical handle recessed on -X rear face
      const handle = new THREE.Mesh(this._getBoxGeo(0.14, 0.72, 0.16), this._getMaterial('DARK_BLUISH_GRAY'));
      handle.position.set(-0.42, h * 0.45, 0);
      group.add(handle);
    } else if (part.shape === 'steering_wheel') {
      // LEGO 3829c01 / 4226995 Steering Stand 1x2 with Black Wheel
      const base = new THREE.Mesh(this._getBoxGeo(w - GAP * 2, PLATE, d - GAP * 2), mat);
      base.position.y = PLATE / 2;
      group.add(base);
      const col = new THREE.Mesh(this._getBoxGeo(0.28, 0.72, 0.34), mat);
      col.position.set(0.12, 0.56, 0);
      col.rotation.z = 0.35;
      group.add(col);
      const wheelMat = this._getMaterial('BLACK');
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.08, 10, 20), wheelMat);
      rim.position.set(-0.08, 0.96, 0);
      rim.rotation.y = Math.PI / 2;
      rim.rotation.x = 0.35;
      group.add(rim);
    } else if (part.shape === 'mtb_frame') {
      // LEGO 6603898 / 6608945 Mountain Bike Frame with Suspension Fork & Black Handlebars (centerOrigin)
      const darkMat = this._getMaterial('BLACK');
      const addTube = (p1, p2, r, m = mat) => {
        const v1 = new THREE.Vector3(...p1);
        const v2 = new THREE.Vector3(...p2);
        const dir = v2.clone().sub(v1);
        const len = dir.length();
        const g = new THREE.CylinderGeometry(r, r, len, 10);
        const mesh = new THREE.Mesh(g, m);
        mesh.position.copy(v1).add(v2).multiplyScalar(0.5);
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
        mesh.castShadow = true;
        group.add(mesh);
      };
      // Diamond main frame + rear suspension triangle (front fork at +X, rear axle at -X)
      addTube([-1.55, -0.35, 0], [-0.15, -0.45, 0], 0.14); // chainstay
      addTube([-1.55, -0.35, 0], [-0.55, 0.55, 0], 0.14);  // seatstay
      addTube([-0.15, -0.45, 0], [-0.55, 0.72, 0], 0.16);  // seat tube
      addTube([-0.15, -0.45, 0], [0.98, 0.72, 0], 0.17);   // downtube
      addTube([-0.55, 0.55, 0], [0.98, 0.78, 0], 0.15);    // top tube
      // Twin front suspension fork legs
      for (const fz of [-0.26, 0.26]) {
        addTube([0.92, 0.92, fz], [1.55, -0.35, fz], 0.13);
      }
      // Crown & stem
      addTube([0.92, 0.88, -0.28], [0.92, 0.88, 0.28], 0.14);
      addTube([0.92, 0.88, 0], [0.82, 1.28, 0], 0.14, darkMat);
      // Black wide MTB handlebars
      addTube([0.82, 1.28, -1.02], [0.82, 1.28, 1.02], 0.11, darkMat);
      // Black MTB saddle
      const saddle = new THREE.Mesh(this._getBoxGeo(0.76, 0.20, 0.38), darkMat);
      saddle.position.set(-0.62, 0.82, 0);
      group.add(saddle);
      // Bottom bracket pedal bar
      addTube([-0.15, -0.45, -0.46], [-0.15, -0.45, 0.46], 0.11);
    } else if (part.shape === 'mtb_wheel') {
      // LEGO 6064174 + 6413492 Knobby Mountain Bike Tire & Silver Rim (centerOrigin, axle along Z)
      const rOut = 1.15;
      const rRim = 0.72;
      const tyreW = 0.58;
      const rubberMat = this._getMaterial('RUBBER_BLACK');
      const rimMat = this._getMaterial('LIGHT_BLUISH_GRAY');
      const sh = new THREE.Shape();
      sh.absarc(0, 0, rOut - 0.08, 0, Math.PI * 2, false);
      const hole = new THREE.Path();
      hole.absarc(0, 0, rRim, 0, Math.PI * 2, true);
      sh.holes.push(hole);
      const tGeo = new THREE.ExtrudeGeometry(sh, { depth: tyreW, bevelEnabled: false, curveSegments: 22 });
      tGeo.translate(0, 0, -tyreW / 2);
      const tMesh = new THREE.Mesh(tGeo, rubberMat);
      tMesh.castShadow = true;
      group.add(tMesh);
      const knobGeo = this._getBoxGeo(0.22, 0.14, tyreW * 0.92);
      for (let i = 0; i < 14; i++) {
        const ang = (i / 14) * Math.PI * 2;
        const kn = new THREE.Mesh(knobGeo, rubberMat);
        kn.position.set(Math.cos(ang) * (rOut - 0.04), Math.sin(ang) * (rOut - 0.04), 0);
        kn.rotation.z = ang + Math.PI / 2;
        group.add(kn);
      }
      const hubGeo = new THREE.CylinderGeometry(rRim * 0.96, rRim * 0.96, tyreW * 0.72, 18);
      hubGeo.rotateX(Math.PI / 2);
      group.add(new THREE.Mesh(hubGeo, rimMat));
    } else if (part.shape === 'tool_crate') {
      // LEGO 30150 / 6108560 Container Crate 3 x 4 x 1.67
      const wall = 0.24;
      const base = new THREE.Mesh(this._getBoxGeo(w - GAP * 2, PLATE, d - GAP * 2), mat);
      base.position.y = PLATE / 2;
      base.castShadow = true;
      base.receiveShadow = true;
      group.add(base);
      for (const sx of [-(w / 2 - wall / 2 - GAP), w / 2 - wall / 2 - GAP]) {
        const sw = new THREE.Mesh(this._getBoxGeo(wall, h - GAP, d - GAP * 2), mat);
        sw.position.set(sx, h / 2, 0);
        sw.castShadow = true;
        group.add(sw);
      }
      for (const sz of [-(d / 2 - wall / 2 - GAP), d / 2 - wall / 2 - GAP]) {
        const ew = new THREE.Mesh(this._getBoxGeo(w - GAP * 2, h - GAP, wall), mat);
        ew.position.set(0, h / 2, sz);
        ew.castShadow = true;
        group.add(ew);
      }
    } else if (part.shape === 'minifig_legs') {
      // Authentic LEGO Minifigure Hips + Dual Legs + Feet (local origin bottom-center, facing +X, height = 1.84 studs)
      const legH = 1.84;
      // Waist belt plate & rounded hip hinge barrel
      const belt = new THREE.Mesh(this._getBoxGeo(0.92, 0.28, 1.86), mat);
      belt.position.set(0, legH - 0.14, 0);
      belt.castShadow = true;
      belt.receiveShadow = true;
      group.add(belt);
      const hipCyl = new THREE.CylinderGeometry(0.42, 0.42, 1.84, 16);
      hipCyl.rotateX(Math.PI / 2);
      const hipMesh = new THREE.Mesh(hipCyl, mat);
      hipMesh.position.set(0, legH - 0.42, 0);
      hipMesh.castShadow = true;
      group.add(hipMesh);
      // Center hip divider tab
      const tab = new THREE.Mesh(this._getBoxGeo(0.76, 0.42, 0.14), mat);
      tab.position.set(0, legH - 0.56, 0);
      group.add(tab);
      // Dual sculpted legs + forward-jutting LEGO feet
      for (const lz of [-0.47, 0.47]) {
        const leg = new THREE.Mesh(this._getBoxGeo(0.84, legH - 0.46, 0.80), mat);
        leg.position.set(0, (legH - 0.46) / 2, lz);
        leg.castShadow = true;
        leg.receiveShadow = true;
        this._addSubtleEdges(leg, leg.geometry, false);
        group.add(leg);
        const foot = new THREE.Mesh(this._getBoxGeo(1.04, 0.34, 0.80), mat);
        foot.position.set(0.10, 0.17, lz);
        foot.castShadow = true;
        foot.receiveShadow = true;
        group.add(foot);
      }
    } else if (part.shape === 'minifig_torso') {
      // Authentic LEGO Minifigure Tapered Trapezoidal Torso + Neck + Curved Arms + C-Claw Hands (facing +X, height = 1.52 studs)
      const torsoH = 1.52;
      const torsoD = 0.92;
      // Extrude classic LEGO trapezoid silhouette in Z-Y plane along X
      const tShape = new THREE.Shape();
      tShape.moveTo(-0.93, 0);
      tShape.lineTo(0.93, 0);
      tShape.lineTo(0.77, torsoH - 0.10);
      tShape.quadraticCurveTo(0.75, torsoH, 0.62, torsoH);
      tShape.lineTo(-0.62, torsoH);
      tShape.quadraticCurveTo(-0.75, torsoH, -0.77, torsoH - 0.10);
      tShape.closePath();
      const tGeo = new THREE.ExtrudeGeometry(tShape, { depth: torsoD, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 2 });
      tGeo.translate(0, 0, -torsoD / 2);
      tGeo.rotateY(Math.PI / 2);
      const torsoMesh = new THREE.Mesh(tGeo, mat);
      torsoMesh.castShadow = true;
      torsoMesh.receiveShadow = true;
      group.add(torsoMesh);
      // Printed jacket front chest graphic on +X face
      if (printMat) {
        const chest = new THREE.Mesh(new THREE.PlaneGeometry(1.48, torsoH * 0.88), printMat);
        chest.position.set(torsoD / 2 + 0.055, torsoH * 0.49, 0);
        chest.rotation.y = Math.PI / 2;
        group.add(chest);
      }
      // Neck post on top of torso
      const neckMat = this._getMaterial('YELLOW');
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.28, 16), neckMat);
      neck.position.set(0, torsoH + 0.12, 0);
      group.add(neck);
      // Curved LEGO arms & C-shaped claw hands (Lime gloves for Rider, Yellow hands for Mechanic)
      const handMat = (part.print === 'MINIFIG_TORSO_RIDER') ? this._getMaterial('LIME') : this._getMaterial('YELLOW');
      for (const sgn of [-1, 1]) {
        const shoulderZ = sgn * 0.84;
        const shSphere = new THREE.Mesh(new THREE.SphereGeometry(0.25, 14, 12), mat);
        shSphere.position.set(0.02, torsoH - 0.24, shoulderZ);
        shSphere.castShadow = true;
        group.add(shSphere);
        // Upper arm sloping slightly outward & down
        const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.23, 0.72, 14), mat);
        upperArm.position.set(0.08, torsoH - 0.56, sgn * 0.96);
        upperArm.rotation.x = sgn * 0.26;
        upperArm.rotation.z = 0.16;
        upperArm.castShadow = true;
        group.add(upperArm);
        // Elbow joint & forward-angled forearm
        const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), mat);
        elbow.position.set(0.14, torsoH - 0.88, sgn * 1.05);
        group.add(elbow);
        const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.56, 14), mat);
        forearm.position.set(0.32, torsoH - 1.04, sgn * 1.05);
        forearm.rotation.z = 1.02;
        forearm.castShadow = true;
        group.add(forearm);
        // Wrist pin + authentic C-shaped LEGO claw hand (260° open torus!)
        const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.20, 10), handMat);
        wrist.position.set(0.56, torsoH - 1.14, sgn * 1.05);
        wrist.rotation.z = Math.PI / 2;
        group.add(wrist);
        const claw = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.085, 10, 18, Math.PI * 1.48), handMat);
        claw.position.set(0.74, torsoH - 1.14, sgn * 1.05);
        claw.rotation.z = -Math.PI * 0.74;
        claw.castShadow = true;
        group.add(claw);
      }
    } else if (part.shape === 'minifig_head') {
      // Authentic LEGO 3626c Lathe-Sculpted Head with Beveled Crown/Chin, Top Stud & Smiling Print (facing +X)
      const pts = [
        new THREE.Vector2(0.00, 0.00),
        new THREE.Vector2(0.36, 0.00),
        new THREE.Vector2(0.46, 0.08),
        new THREE.Vector2(0.58, 0.22),
        new THREE.Vector2(0.60, 0.34),
        new THREE.Vector2(0.60, 0.88),
        new THREE.Vector2(0.54, 1.02),
        new THREE.Vector2(0.40, 1.10),
        new THREE.Vector2(0.29, 1.10),
        new THREE.Vector2(0.29, 1.28),
        new THREE.Vector2(0.00, 1.28)
      ];
      const headGeo = new THREE.LatheGeometry(pts, 28);
      const headMesh = new THREE.Mesh(headGeo, mat);
      headMesh.castShadow = true;
      headMesh.receiveShadow = true;
      group.add(headMesh);
      // Curved front face graphic patch centered on +X (theta from -55° to +55° around +X)
      if (printMat) {
        const faceGeo = new THREE.CylinderGeometry(0.612, 0.612, 0.62, 20, 1, true, Math.PI * 0.14, Math.PI * 0.72);
        const faceMesh = new THREE.Mesh(faceGeo, printMat);
        faceMesh.position.y = 0.58;
        group.add(faceMesh);
      }
    } else if (part.shape === 'minifig_helmet') {
      // Authentic LEGO 6207255 Full-Face MTB Downhill Helmet WRAPPING AROUND THE HEAD (local y=0 matches head y=0, facing +X!)
      // Outer shell covering back (-X), sides (±Z) & top dome while leaving front face (+X, phi=PI) open
      const backDome = new THREE.Mesh(new THREE.SphereGeometry(0.74, 24, 18, -Math.PI * 0.66, Math.PI * 1.32, 0, Math.PI * 0.82), mat);
      backDome.position.set(-0.02, 0.62, 0);
      backDome.castShadow = true;
      group.add(backDome);
      // Top brow dome closing over forehead above eyes
      const topBrow = new THREE.Mesh(new THREE.SphereGeometry(0.73, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.42), mat);
      topBrow.position.set(0.00, 0.66, 0);
      topBrow.castShadow = true;
      group.add(topBrow);
      // Sculpted MTB Chin Guard Bar wrapping under the yellow chin
      const chinArc = new THREE.Mesh(new THREE.CylinderGeometry(0.73, 0.68, 0.24, 20, 1, false, Math.PI * 0.16, Math.PI * 0.68), mat);
      chinArc.position.set(0.04, 0.20, 0);
      chinArc.castShadow = true;
      group.add(chinArc);
      // Forward-extending MTB Sun Visor Peak
      const visor = new THREE.Mesh(this._getBoxGeo(0.56, 0.10, 0.96), mat);
      visor.position.set(0.64, 1.06, 0);
      visor.rotation.z = -0.16;
      visor.castShadow = true;
      group.add(visor);
    } else if (part.shape === 'minifig_hair_bun') {
      // Authentic LEGO 6491486 Female Mechanic Hairpiece with Swept Bangs & Top Bun (local y=0 matches head y=0, facing +X!)
      const capBack = new THREE.Mesh(new THREE.SphereGeometry(0.70, 22, 16, -Math.PI * 0.68, Math.PI * 1.36, 0, Math.PI * 0.78), mat);
      capBack.position.set(-0.03, 0.66, 0);
      capBack.castShadow = true;
      group.add(capBack);
      const topCrown = new THREE.Mesh(new THREE.SphereGeometry(0.69, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.44), mat);
      topCrown.position.set(0.0, 0.70, 0);
      topCrown.castShadow = true;
      group.add(topCrown);
      // Swept forehead bangs framing the brow
      const bangL = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 10), mat);
      bangL.scale.set(0.85, 0.55, 1.35);
      bangL.position.set(0.46, 0.98, 0.24);
      group.add(bangL);
      const bangR = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 10), mat);
      bangR.scale.set(0.85, 0.50, 1.15);
      bangR.position.set(0.44, 0.96, -0.26);
      group.add(bangR);
      // Iconic top ponytail bun
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.36, 18, 14), mat);
      bun.position.set(-0.08, 1.44, 0);
      bun.castShadow = true;
      group.add(bun);
    } else if (part.shape === 'macaroni_arc') {
      // LEGO 79393 3x3 90° Curved Macaroni Tile: smooth top (+Z) + hollow recessed underside (-Z) with 3 anti-stud clutch tubes
      const rIn = 1.65;
      const rOut = 2.65;
      const rMid = 2.15;
      const segs = 16;
      const makeArcShape = (ra, rb) => {
        const sh = new THREE.Shape();
        for (let i = 0; i <= segs; i++) {
          const a = -Math.PI / 4 + (Math.PI / 2 * i) / segs;
          const px = -rMid + rb * Math.cos(a);
          const py = rb * Math.sin(a);
          if (i === 0) sh.moveTo(px, py);
          else sh.lineTo(px, py);
        }
        for (let i = segs; i >= 0; i--) {
          const a = -Math.PI / 4 + (Math.PI / 2 * i) / segs;
          sh.lineTo(-rMid + ra * Math.cos(a), ra * Math.sin(a));
        }
        sh.closePath();
        return sh;
      };

      // Top smooth cap (upper 45% of thickness)
      const capH = h * 0.48;
      const wallH = h * 0.52;
      const capGeo = new THREE.ExtrudeGeometry(makeArcShape(rIn, rOut), { depth: capH, bevelEnabled: false });
      capGeo.translate(0, 0, h / 2 - capH);
      const capMesh = new THREE.Mesh(capGeo, mat);
      capMesh.castShadow = true;
      this._addSubtleEdges(capMesh, capGeo, false);
      group.add(capMesh);

      // Hollow underside outer & inner skirt walls (-Z)
      const wallThick = 0.15;
      for (const [ra, rb] of [[rOut - wallThick, rOut], [rIn, rIn + wallThick]]) {
        const wGeo = new THREE.ExtrudeGeometry(makeArcShape(ra, rb), { depth: wallH, bevelEnabled: false });
        wGeo.translate(0, 0, -h / 2);
        const wMesh = new THREE.Mesh(wGeo, mat);
        this._addSubtleEdges(wMesh, wGeo, false);
        group.add(wMesh);
      }

      // Recessed dark underside floor so the hollow clutch pocket reads crisply
      const cavGeo = new THREE.ExtrudeGeometry(makeArcShape(rIn + wallThick, rOut - wallThick), { depth: 0.03, bevelEnabled: false });
      cavGeo.translate(0, 0, h / 2 - capH - 0.03);
      const cavMat = new THREE.MeshStandardMaterial({ color: mat.color.clone().multiplyScalar(0.55), roughness: 0.55 });
      group.add(new THREE.Mesh(cavGeo, cavMat));

      // 3 authentic LEGO hollow circular anti-stud clutch tubes along the 3x3 curved underside (-30°, 0°, +30°)
      const tubeOuter = new THREE.Shape();
      tubeOuter.absarc(0, 0, 0.33, 0, Math.PI * 2, false);
      const tubeHole = new THREE.Path();
      tubeHole.absarc(0, 0, 0.23, 0, Math.PI * 2, true);
      tubeOuter.holes.push(tubeHole);
      const tubeGeo = new THREE.ExtrudeGeometry(tubeOuter, { depth: wallH * 0.94, bevelEnabled: false, curveSegments: 16 });
      tubeGeo.translate(0, 0, -h / 2 + 0.01);
      for (const deg of [-28, 0, 28]) {
        const a = (deg * Math.PI) / 180;
        const tube = new THREE.Mesh(tubeGeo, mat);
        tube.position.set(-rMid + rMid * Math.cos(a), rMid * Math.sin(a), 0);
        group.add(tube);
      }
    } else if (part.shape === 'drop_hook') {
      // Forward-facing C-curved road drop handlebar bend in X-Y plane (-95° to +95° around +X)
      const R = 2.75;
      const tubeR = 0.44;
      const hookGeo = new THREE.TorusGeometry(R, tubeR, 16, 28, Math.PI * 1.06);
      hookGeo.rotateZ(-Math.PI * 0.53);
      const hook = new THREE.Mesh(hookGeo, mat);
      hook.castShadow = true;
      hook.receiveShadow = true;
      group.add(hook);

      const capGeo = new THREE.SphereGeometry(tubeR * 0.98, 12, 10);
      for (const a of [-Math.PI * 0.53, Math.PI * 0.53]) {
        const cap = new THREE.Mesh(capGeo, mat);
        cap.position.set(R * Math.cos(a), R * Math.sin(a), 0);
        group.add(cap);
      }
    } else if (part.shape === 'water_bottle') {
      // LEGO 6473422 3x3 Cycling Bidon Water Bottle oriented along local +X — smoked translucent shell with visible Trans-Light Blue water core inside!
      const bodyGeo = new THREE.CylinderGeometry(1.32, 1.32, 3.15, 24);
      bodyGeo.rotateZ(Math.PI / 2);
      const bodyMesh = new THREE.Mesh(bodyGeo, mat);
      bodyMesh.position.x = -0.35;
      bodyMesh.castShadow = true;
      bodyMesh.receiveShadow = true;
      group.add(bodyMesh);

      // Visible inner Trans-Light Blue water fill (72% full cycling bidon Easter egg from official #11380!)
      const waterMat = this._getMaterial('TRANS_LIGHT_BLUE');
      const waterGeo = new THREE.CylinderGeometry(1.06, 1.06, 2.25, 22);
      waterGeo.rotateZ(Math.PI / 2);
      const waterMesh = new THREE.Mesh(waterGeo, waterMat);
      waterMesh.position.x = -0.75;
      group.add(waterMesh);

      const neckGeo = new THREE.CylinderGeometry(1.08, 1.24, 0.65, 24);
      neckGeo.rotateZ(-Math.PI / 2);
      const neck = new THREE.Mesh(neckGeo, mat);
      neck.position.x = 1.48;
      group.add(neck);

      const shoulderGeo = new THREE.CylinderGeometry(1.30, 1.10, 0.50, 24);
      shoulderGeo.rotateZ(-Math.PI / 2);
      const shoulder = new THREE.Mesh(shoulderGeo, mat);
      shoulder.position.x = 1.95;
      group.add(shoulder);
    } else if (part.shape === 'jockey_pulley') {
      // Rear Derailleur Toothed Jockey Pulley Wheel (axis along Z, r=0.82)
      const discGeo = new THREE.CylinderGeometry(0.72, 0.72, 0.34, 18);
      discGeo.rotateX(Math.PI / 2);
      const disc = new THREE.Mesh(discGeo, mat);
      disc.castShadow = true;
      group.add(disc);
      const toothGeo = this._getBoxGeo(0.20, 0.24, 0.28);
      for (let i = 0; i < 10; i++) {
        const ang = (i / 10) * Math.PI * 2;
        const tooth = new THREE.Mesh(toothGeo, mat);
        tooth.position.set(Math.cos(ang) * 0.78, Math.sin(ang) * 0.78, 0);
        tooth.rotation.z = ang + Math.PI / 2;
        group.add(tooth);
      }
      const boltGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.54, 12);
      boltGeo.rotateX(Math.PI / 2);
      group.add(new THREE.Mesh(boltGeo, this._getMaterial('FLAT_SILVER')));
    } else if (part.shape === 'spd_pedal') {
      // Sleek Tapered Wedge Clipless SPD-SL Road Pedal with metallic silver cleat retention plate
      const pShape = new THREE.Shape();
      pShape.moveTo(-1.15, -0.82);
      pShape.lineTo( 1.25, -0.44);
      pShape.lineTo( 1.25,  0.44);
      pShape.lineTo(-1.15,  0.82);
      pShape.closePath();
      const pGeo = new THREE.ExtrudeGeometry(pShape, { depth: 0.36, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 1 });
      pGeo.rotateX(-Math.PI / 2);
      pGeo.translate(0, -0.18, 0);
      const pMesh = new THREE.Mesh(pGeo, mat);
      pMesh.castShadow = true;
      group.add(pMesh);
      // Metallic silver SPD-SL cleat latch & wear plate on top
      const cleat = new THREE.Mesh(this._getBoxGeo(1.10, 0.14, 0.88), this._getMaterial('FLAT_SILVER'));
      cleat.position.set(-0.22, 0.22, 0);
      group.add(cleat);
    } else if (part.shape === 'brake_cable') {
      // Smooth curved Black Hydraulic Brake/Shift Cable routing from STI hood underside inward into aero stem/head tube
      const zDir = (b.z < 0) ? 1 : -1;
      const cableCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3( 3.0,  1.1,  0.0),
        new THREE.Vector3( 1.6, -0.5,  zDir * 1.6),
        new THREE.Vector3(-0.6, -1.2,  zDir * 4.2),
        new THREE.Vector3(-3.8, -1.0,  zDir * 6.2),
        new THREE.Vector3(-6.2, -1.7,  zDir * 7.1)
      ]);
      const cableGeo = new THREE.TubeGeometry(cableCurve, 22, 0.12, 8, false);
      const cableMesh = new THREE.Mesh(cableGeo, mat);
      cableMesh.castShadow = true;
      group.add(cableMesh);
    } else if (part.shape === 'bottle_cap') {
      // LEGO 3584 Domed Bottle Cap & Pull Nozzle along local +X
      const domeGeo = new THREE.SphereGeometry(1.28, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.52);
      domeGeo.rotateZ(-Math.PI / 2);
      const dome = new THREE.Mesh(domeGeo, mat);
      dome.position.x = -0.35;
      dome.castShadow = true;
      group.add(dome);

      const collarGeo = new THREE.CylinderGeometry(1.30, 1.30, 0.36, 22);
      collarGeo.rotateZ(Math.PI / 2);
      const collar = new THREE.Mesh(collarGeo, mat);
      collar.position.x = -0.45;
      group.add(collar);

      const nipGeo = new THREE.CylinderGeometry(0.32, 0.38, 0.62, 14);
      nipGeo.rotateZ(Math.PI / 2);
      const nip = new THREE.Mesh(nipGeo, mat);
      nip.position.x = 0.98;
      group.add(nip);
    } else if (part.shape === 'stand_roller') {
      // Grooved Rubber Roller Wheel 92409 (Studio 2.0 CAD: 17.5mm dia x 6.4mm thick -> r=1.09, h=0.80 studs)
      const tyreGeo = new THREE.CylinderGeometry(1.09, 1.09, 0.80, 24);
      tyreGeo.rotateX(Math.PI / 2);
      const tyre = new THREE.Mesh(tyreGeo, mat);
      tyre.castShadow = true;
      tyre.receiveShadow = true;
      group.add(tyre);

      const hubGeo = new THREE.CylinderGeometry(0.62, 0.62, 0.84, 18);
      hubGeo.rotateX(Math.PI / 2);
      group.add(new THREE.Mesh(hubGeo, this._getMaterial('LIGHT_BLUISH_GRAY')));

      const pinGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.92, 12);
      pinGeo.rotateX(Math.PI / 2);
      group.add(new THREE.Mesh(pinGeo, this._getMaterial('BLACK')));
    } else if (part.shape === 'mx_tyre') {
      // LEGO 6584943 Off-Road Knobby MX Tyre (outer r=6.6 studs, inner r=4.85 studs, width ~2.0 studs)
      const carcassGeo = new THREE.TorusGeometry(5.62, 0.78, 18, 64);
      const carcass = new THREE.Mesh(carcassGeo, mat);
      carcass.scale.set(1, 1, 1.24);
      carcass.castShadow = true;
      carcass.receiveShadow = true;
      group.add(carcass);

      // Aggressive off-road knobby tread lugs (28 rows: alternating center block & twin shoulder blocks)
      const knobCenterGeo = this._getBoxGeo(0.46, 0.44, 0.72);
      const knobSideGeo = this._getBoxGeo(0.44, 0.42, 0.46);
      const rows = 28;
      for (let i = 0; i < rows; i++) {
        const a = (i / rows) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        if (i % 2 === 0) {
          const kc = new THREE.Mesh(knobCenterGeo, mat);
          kc.position.set(ca * 6.46, sa * 6.46, 0);
          kc.rotation.z = a;
          kc.castShadow = true;
          group.add(kc);
          for (const sz of [-0.66, 0.66]) {
            const ks = new THREE.Mesh(knobSideGeo, mat);
            ks.position.set(ca * 6.32, sa * 6.32, sz);
            ks.rotation.z = a;
            ks.rotation.x = sz > 0 ? 0.22 : -0.22;
            group.add(ks);
          }
        } else {
          for (const sz of [-0.38, 0.38]) {
            const ks = new THREE.Mesh(knobSideGeo, mat);
            ks.position.set(ca * 6.42, sa * 6.42, sz);
            ks.rotation.z = a;
            group.add(ks);
          }
        }
      }
    } else if (part.shape === 'mx_rim') {
      // LEGO 6314354 / 88517 10-Spoke Black MX Rim (Studio 2.0 CAD: 75.2mm dia x 17.0mm wide -> r=4.70 studs)
      const hoopGeo = new THREE.TorusGeometry(4.70, 0.34, 14, 48);
      const hoop = new THREE.Mesh(hoopGeo, mat);
      hoop.scale.set(1, 1, 2.2);
      hoop.castShadow = true;
      group.add(hoop);

      const hubGeo = new THREE.CylinderGeometry(1.08, 1.08, 1.48, 20);
      hubGeo.rotateX(Math.PI / 2);
      const hub = new THREE.Mesh(hubGeo, mat);
      hub.castShadow = true;
      group.add(hub);

      const axleCoreGeo = new THREE.CylinderGeometry(0.42, 0.42, 1.72, 12);
      axleCoreGeo.rotateX(Math.PI / 2);
      group.add(new THREE.Mesh(axleCoreGeo, this._getMaterial('LIGHT_BLUISH_GRAY')));

      const spokeGeo = this._getBoxGeo(3.65, 0.24, 0.36);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const spoke = new THREE.Mesh(spokeGeo, mat);
        spoke.position.set(Math.cos(a) * 2.75, Math.sin(a) * 2.75, (i % 2 === 0 ? 0.22 : -0.22));
        spoke.rotation.z = a + (i % 2 === 0 ? 0.08 : -0.08);
        spoke.castShadow = true;
        group.add(spoke);
      }
    } else if (part.shape === 'mx_fork') {
      // LEGO 6608410 Inverted Telescopic Front Fork Leg along local X (-span/2 = top crown -> +span/2 = front axle)
      const span = (b.len || part.w) * STUD;
      const upperLen = span * 0.60;
      const lowerLen = span * 0.44;
      const upperGeo = new THREE.CylinderGeometry(0.54, 0.50, upperLen, 18);
      upperGeo.rotateZ(Math.PI / 2);
      const upper = new THREE.Mesh(upperGeo, mat);
      upper.position.x = -span / 2 + upperLen / 2;
      upper.castShadow = true;
      upper.receiveShadow = true;
      group.add(upper);

      // Machined top cap & dust seal collar
      const capGeo = new THREE.CylinderGeometry(0.58, 0.58, 0.35, 18);
      capGeo.rotateZ(Math.PI / 2);
      const seal = new THREE.Mesh(capGeo, this._getMaterial('BLACK'));
      seal.position.x = -span / 2 + upperLen - 0.12;
      group.add(seal);

      // Lower Flat Silver telescoping stanchion slider
      const lowerGeo = new THREE.CylinderGeometry(0.34, 0.34, lowerLen, 16);
      lowerGeo.rotateZ(Math.PI / 2);
      const lower = new THREE.Mesh(lowerGeo, this._getMaterial('FLAT_SILVER'));
      lower.position.x = span / 2 - lowerLen / 2;
      lower.castShadow = true;
      group.add(lower);

      // Black axle clamp lug at bottom tip
      const lugGeo = this._getBoxGeo(0.95, 1.05, 0.95);
      const lug = new THREE.Mesh(lugGeo, this._getMaterial('BLACK'));
      lug.position.x = span / 2 - 0.35;
      lug.castShadow = true;
      group.add(lug);
    } else if (part.shape === 'mx_shock') {
      // LEGO 6624701 Bright Yellow Hard-Spring Rear Monoshock along local X
      const span = (b.len || part.w) * STUD;
      const rodMat = this._getMaterial('DARK_BLUISH_GRAY');
      const rodGeo = new THREE.CylinderGeometry(0.28, 0.28, span - 0.4, 14);
      rodGeo.rotateZ(Math.PI / 2);
      const rod = new THREE.Mesh(rodGeo, rodMat);
      rod.castShadow = true;
      group.add(rod);

      // Top & bottom eyelet blocks
      const eyeGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.72, 16);
      eyeGeo.rotateX(Math.PI / 2);
      for (const ex of [-span / 2 + 0.45, span / 2 - 0.45]) {
        const eye = new THREE.Mesh(eyeGeo, rodMat);
        eye.position.x = ex;
        group.add(eye);
      }

      // 6 Bright Yellow helical coil rings
      const coilGeo = new THREE.TorusGeometry(0.68, 0.18, 10, 22);
      coilGeo.rotateY(Math.PI / 2);
      const coils = 6;
      const coilSpan = span * 0.62;
      for (let i = 0; i < coils; i++) {
        const cx = -coilSpan / 2 + (coilSpan * i) / (coils - 1);
        const coil = new THREE.Mesh(coilGeo, mat);
        coil.position.x = cx;
        coil.rotation.z = 0.14;
        coil.castShadow = true;
        group.add(coil);
      }
    } else if (part.shape === 'mx_engine') {
      // LEGO 6285243 Ribbed Single-Cylinder Engine Block with cooling fins & visible yellow piston
      const coreGeo = this._getBoxGeo(2.3, 2.5, 2.1);
      const core = new THREE.Mesh(coreGeo, mat);
      core.castShadow = true;
      core.receiveShadow = true;
      this._addSubtleEdges(core, coreGeo, false);
      group.add(core);

      const finGeo = this._getBoxGeo(2.75, 0.18, 2.55);
      for (let i = 0; i < 5; i++) {
        const fin = new THREE.Mesh(finGeo, mat);
        fin.position.y = -0.85 + i * 0.42;
        fin.castShadow = true;
        group.add(fin);
      }

      // Visible reciprocating Bright Yellow piston inside cylinder window
      const pisGeo = new THREE.CylinderGeometry(0.62, 0.62, 1.15, 16);
      const pis = new THREE.Mesh(pisGeo, this._getMaterial('YELLOW'));
      pis.position.set(0, -0.35, 0.72);
      group.add(pis);

      // Dark Tan Desmodromic valve cover cap on top (p035 & p055!)
      const capGeo = this._getBoxGeo(2.15, 0.75, 1.95);
      const cap = new THREE.Mesh(capGeo, this._getMaterial('DARK_TAN'));
      cap.position.y = 1.62;
      cap.castShadow = true;
      this._addSubtleEdges(cap, capGeo, false);
      group.add(cap);
    } else if (part.shape === 'mx_exhaust_seg') {
      // LEGO 6600684 Sleek Corrugated Ribbed Metallic Exhaust Hose Segment along local X (p055 & p131!)
      const span = (b.len || 1.15) * STUD;
      const pipeGeo = new THREE.CylinderGeometry(0.26, 0.26, span + 0.06, 14);
      pipeGeo.rotateZ(Math.PI / 2);
      const pipe = new THREE.Mesh(pipeGeo, mat);
      pipe.castShadow = true;
      group.add(pipe);

      const ribGeo = new THREE.TorusGeometry(0.28, 0.055, 8, 16);
      ribGeo.rotateY(Math.PI / 2);
      const ribCount = Math.max(3, Math.round(span * 4.2));
      for (let i = 0; i < ribCount; i++) {
        const rib = new THREE.Mesh(ribGeo, mat);
        rib.position.x = -span / 2 + ((i + 0.5) * span) / ribCount;
        group.add(rib);
      }
    } else if (part.shape === 'mx_muffler') {
      // LEGO 6524692 Sleek High-Mount Chamfered Akrapovic-Style MX Exhaust Canister along local X (p131!)
      const span = (b.len || part.w) * STUD;
      const sh = new THREE.Shape();
      sh.moveTo(-span / 2, -0.58);
      sh.lineTo(span / 2 - 0.55, -0.74);
      sh.lineTo(span / 2, -0.34);
      sh.lineTo(span / 2, 0.56);
      sh.lineTo(span / 2 - 0.55, 0.78);
      sh.lineTo(-span / 2, 0.58);
      sh.closePath();
      const bodyGeo = new THREE.ExtrudeGeometry(sh, { depth: 1.12, bevelEnabled: true, bevelThickness: 0.10, bevelSize: 0.10, bevelSegments: 2 });
      bodyGeo.translate(0, 0, -0.56);
      const body = new THREE.Mesh(bodyGeo, mat);
      body.castShadow = true;
      body.receiveShadow = true;
      this._addSubtleEdges(body, bodyGeo, false);
      group.add(body);

      const tipGeo = new THREE.CylinderGeometry(0.28, 0.34, 0.48, 14);
      tipGeo.rotateZ(Math.PI / 2);
      const tip = new THREE.Mesh(tipGeo, this._getMaterial('DARK_BLUISH_GRAY'));
      tip.position.x = -span / 2 - 0.20;
      group.add(tip);
    } else if (part.shape === 'mx_fender') {
      // LEGO 6549413 Sleek Curved & Tapered MX High Fender Blade along local X
      const span = (b.len || part.w) * STUD;
      const sh = new THREE.Shape();
      sh.moveTo(-span / 2, -0.35);
      sh.quadraticCurveTo(-span * 0.1, 0.65, span / 2, 0.05);
      sh.quadraticCurveTo(span * 0.1, 0.15, -span / 2, -0.82);
      sh.closePath();
      const fw = (part.d || 2) * STUD * 0.88;
      const geo = new THREE.ExtrudeGeometry(sh, { depth: fw, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 2 });
      geo.translate(0, 0, -fw / 2);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this._addSubtleEdges(mesh, geo, false);
      group.add(mesh);
    } else if (part.shape === 'mx_front_plate') {
      // Official #42238 Vertical Front Racing Number Plate (p107 & p124): 3.0w x 3.8h x 0.45d facing +Z
      const pw = 3.0, ph = 3.9, pd = 0.44;
      const plateGeo = this._getBoxGeo(pw, ph, pd);
      const mats = printMat ? [mat, mat, mat, mat, printMat, mat] : mat;
      const plate = new THREE.Mesh(plateGeo, mats);
      plate.castShadow = true;
      plate.receiveShadow = true;
      this._addSubtleEdges(plate, plateGeo, false);
      group.add(plate);
    } else if (part.shape === 'mx_shroud') {
      // Official #42238 L-Shaped Sculpted Radiator Shroud 450 DESMO MX (p124 & p131!)
      const sh = new THREE.Shape();
      sh.moveTo(-2.8,  1.25);
      sh.lineTo( 2.6,  0.95);
      sh.lineTo( 2.9, -2.55);
      sh.lineTo( 0.85, -2.35);
      sh.lineTo( 0.35, -0.25);
      sh.lineTo(-2.6, -0.10);
      sh.closePath();
      const depth = 0.46;
      const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 1 });
      geo.translate(0, 0, -depth / 2);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this._addSubtleEdges(mesh, geo, false);
      group.add(mesh);

      if (printMat) {
        // Upper 450 DESMO MX badge + lower angled red/orange scoop decal on both faces
        const decalGeo = new THREE.PlaneGeometry(4.6, 2.3);
        const fDecal = new THREE.Mesh(decalGeo, printMat);
        fDecal.position.set(0.2, -0.2, depth / 2 + 0.08);
        group.add(fDecal);
        const bDecal = new THREE.Mesh(decalGeo, printMat);
        bDecal.position.set(0.2, -0.2, -(depth / 2 + 0.08));
        bDecal.rotation.y = Math.PI;
        group.add(bDecal);
      }
    } else if (part.shape === 'mx_seat') {
      // Official #42238 Sculpted Curved Black Motocross Seat Panel 11947 (Studio 2.0 CAD: 38.4 x 15.9 x 7.2 mm -> 4.8L x 1.2w paired)
      const span = (b.len || part.w) * STUD;
      const sh = new THREE.Shape();
      sh.moveTo(-span / 2, -0.18);
      sh.quadraticCurveTo(0, -0.32, span / 2, 0.14);
      sh.lineTo(span / 2 - 0.25, 0.68);
      sh.quadraticCurveTo(0, 0.42, -span / 2 + 0.2, 0.44);
      sh.closePath();
      const sw = 1.22;
      const geo = new THREE.ExtrudeGeometry(sh, { depth: sw, bevelEnabled: true, bevelThickness: 0.10, bevelSize: 0.08, bevelSegments: 2 });
      geo.translate(0, 0, -sw / 2);
      const seat = new THREE.Mesh(geo, mat);
      seat.castShadow = true;
      seat.receiveShadow = true;
      this._addSubtleEdges(seat, geo, false);
      group.add(seat);
    } else if (part.shape === 'mx_gear_16t') {
      // Pure metallic 16-Tooth Technic Timing/Sprocket Gear (4640536, zero green hub!)
      const rCore = 1.05;
      const discGeo = new THREE.CylinderGeometry(rCore, rCore, 0.52, 24);
      discGeo.rotateX(Math.PI / 2);
      const disc = new THREE.Mesh(discGeo, mat);
      disc.castShadow = true;
      group.add(disc);
      const toothGeo = this._getBoxGeo(0.28, 0.22, 0.48);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const t = new THREE.Mesh(toothGeo, mat);
        t.position.set(Math.cos(a) * (rCore + 0.10), Math.sin(a) * (rCore + 0.10), 0);
        t.rotation.z = a;
        group.add(t);
      }
      const hubGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.62, 12);
      hubGeo.rotateX(Math.PI / 2);
      group.add(new THREE.Mesh(hubGeo, this._getMaterial('DARK_BLUISH_GRAY')));
    } else if (part.shape === 'mx_panel' || part.shape === 'mx_side_plate') {
      // Tapered Technic Fairing Panel (#2395 / #6115313) with optional 222 DUCATI CORSE graphic
      const span = (b.len || part.w) * STUD;
      const ph = part.h * PLATE;
      const sh = new THREE.Shape();
      sh.moveTo(-span / 2, -ph * 0.34);
      sh.lineTo(span / 2, -ph * 0.52);
      sh.lineTo(span / 2, ph * 0.46);
      sh.quadraticCurveTo(0, ph * 0.56, -span / 2, ph * 0.22);
      sh.closePath();
      const depth = 0.46;
      const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 1 });
      geo.translate(0, 0, -depth / 2);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this._addSubtleEdges(mesh, geo, false);
      group.add(mesh);

      if (printMat) {
        const decalGeo = new THREE.PlaneGeometry(span * 0.84, ph * 0.72);
        const frontDecal = new THREE.Mesh(decalGeo, printMat);
        frontDecal.position.z = depth / 2 + 0.08;
        group.add(frontDecal);
        const backDecal = new THREE.Mesh(decalGeo, printMat);
        backDecal.position.z = -(depth / 2 + 0.08);
        backDecal.rotation.y = Math.PI;
        group.add(backDecal);
      }
    } else {
      // Standard rectangular brick, plate, tile, grille, or fluted vent_brick
      const bw = w - GAP * 2;
      const bh = h - 0.008;
      const bd = d - GAP * 2;
      const geoKey = `${bw.toFixed(3)}_${bh.toFixed(3)}_${bd.toFixed(3)}`;
      const bodyGeo = this._getBoxGeo(bw, bh, bd);
      const mats = printMat ? [mat, mat, printMat, mat, printMat, mat] : mat;
      const body = new THREE.Mesh(bodyGeo, mats);
      body.position.y = h / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      this._addSubtleEdges(body, bodyGeo, !!cDef.transparent, geoKey);
      group.add(body);

      if (part.shape === 'grille') {
        for (let i = -1; i <= 1; i++) {
          const rib = new THREE.Mesh(new THREE.BoxGeometry(w - GAP * 2 - 0.08, 0.09, 0.18), mat);
          rib.position.set(0, h + 0.04, i * 0.54);
          group.add(rib);
        }
      }

      if (part.shape === 'vent_brick') {
        // Horizontal architectural louver fins along both faces
        for (let fy = 0.22; fy <= h - 0.18; fy += 0.26) {
          const fin = new THREE.Mesh(new THREE.BoxGeometry(w - GAP * 2 + 0.04, 0.09, d - GAP * 2 + 0.04), mat);
          fin.position.y = fy;
          group.add(fin);
        }
      }

      if (part.studs) {
        const halfW = (part.w - 1) / 2;
        const halfD = (part.d - 1) / 2;
        for (let ix = 0; ix < part.w; ix++) {
          for (let iz = 0; iz < part.d; iz++) {
            const stud = new THREE.Mesh(this.studGeom, mat);
            stud.position.set((ix - halfW) * STUD, h + STUD_H / 2, (iz - halfD) * STUD);
            stud.castShadow = true;
            group.add(stud);
          }
        }
      }
    }

    if (b.rx !== undefined || b.ry !== undefined || b.rz !== undefined) {
      group.rotation.order = 'ZYX';
      group.rotation.set(
        ((b.rx || 0) * Math.PI) / 180,
        ((b.ry || 0) * Math.PI) / 180,
        ((b.rz || 0) * Math.PI) / 180
      );
    } else {
      group.rotation.y = (b.rotDeg !== undefined)
        ? (b.rotDeg * Math.PI / 180)
        : (b.rot || 0) * (Math.PI / 2);
    }
    const basePos = new THREE.Vector3(b.x * STUD, b.y * PLATE, b.z * STUD);
    group.position.copy(basePos);

    return { mesh: group, basePos };
  }

  _writeEntryTransform(entry, yPos, visible) {
    if (entry.kind === 'mesh') {
      entry.mesh.visible = visible;
      if (visible) {
        const po = entry.pivotOffset;
        entry.mesh.position.set(
          entry.basePos.x - (po ? po.x : 0),
          yPos - (po ? po.y : 0),
          entry.basePos.z - (po ? po.z : 0)
        );
      }
      return;
    }
    const d = this._dummy;
    if (!visible) {
      d.position.set(0, -9999, 0);
      d.scale.set(0, 0, 0);
      d.rotation.set(0, 0, 0);
      d.updateMatrix();
      entry.bodyMesh.setMatrixAt(entry.bodyIdx, d.matrix);
      entry.bodyMesh.instanceMatrix.needsUpdate = true;
      if (entry.studMesh && entry.studIndices.length) {
        for (const si of entry.studIndices) entry.studMesh.setMatrixAt(si, d.matrix);
        entry.studMesh.instanceMatrix.needsUpdate = true;
      }
      return;
    }
    d.position.set(entry.basePos.x, yPos + entry.bh / 2, entry.basePos.z);
    d.rotation.set(0, entry.rotY, 0);
    d.scale.set(entry.bw, entry.bh, entry.bd);
    d.updateMatrix();
    entry.bodyMesh.setMatrixAt(entry.bodyIdx, d.matrix);
    entry.bodyMesh.instanceMatrix.needsUpdate = true;

    if (entry.studMesh && entry.studOffsets.length) {
      d.rotation.set(0, 0, 0);
      d.scale.set(1, 1, 1);
      for (let i = 0; i < entry.studOffsets.length; i++) {
        const off = entry.studOffsets[i];
        d.position.set(entry.basePos.x + off[0], yPos + entry.bh + STUD_H / 2, entry.basePos.z + off[1]);
        d.updateMatrix();
        entry.studMesh.setMatrixAt(entry.studIndices[i], d.matrix);
      }
      entry.studMesh.instanceMatrix.needsUpdate = true;
    }
  }

  loadSet(setData, mode = 'showcase') {
    this.clearLDrawModel(true);
    while (this.modelGroup.children.length > 0) {
      this.modelGroup.remove(this.modelGroup.children[0]);
    }
    for (const im of this.instancedMeshes) im.dispose?.();
    this.instancedMeshes = [];
    this.brickEntries = [];
    this.currentSet = setData;
    this.explodeFactor = 0;

    const useInstancing = setData.bricks.length > 4500;

    if (!useInstancing) {
      for (const b of setData.bricks) {
        const built = this._buildBrickMesh(b);
        if (!built) continue;
        this.modelGroup.add(built.mesh);
        this.brickEntries.push({
          kind: 'mesh',
          mesh: built.mesh,
          data: b,
          basePos: built.basePos.clone(),
          animStart: 0,
          animDuration: 0.45,
          isAnimating: false,
          dropOffset: 0
        });
      }
    } else {
      // High-performance InstancedMesh path for 6,000+ piece UCS models (30 draw calls, 60 FPS!)
      const boxShapes = new Set(['brick', 'plate', 'tile']);
      const bodyCounts = new Map();
      const studCounts = new Map();

      for (const b of setData.bricks) {
        const p = PARTS[b.part];
        if (!p) continue;
        if (boxShapes.has(p.shape) && !p.print) {
          bodyCounts.set(b.color, (bodyCounts.get(b.color) || 0) + 1);
          if (p.studs) {
            studCounts.set(b.color, (studCounts.get(b.color) || 0) + p.w * p.d);
          }
        }
      }

      const bodyIMs = new Map();
      const studIMs = new Map();
      const bodyCursor = new Map();
      const studCursor = new Map();

      for (const [colorKey, count] of bodyCounts.entries()) {
        const mat = this._getMaterial(colorKey);
        const im = new THREE.InstancedMesh(this.unitBoxGeo, mat, count);
        im.castShadow = !COLORS[colorKey]?.transparent;
        im.receiveShadow = true;
        im.frustumCulled = false;
        this.modelGroup.add(im);
        this.instancedMeshes.push(im);
        bodyIMs.set(colorKey, im);
        bodyCursor.set(colorKey, 0);
      }

      for (const [colorKey, count] of studCounts.entries()) {
        const mat = this._getMaterial(colorKey);
        const im = new THREE.InstancedMesh(this.studGeom, mat, count);
        im.castShadow = false;
        im.receiveShadow = true;
        im.frustumCulled = false;
        this.modelGroup.add(im);
        this.instancedMeshes.push(im);
        studIMs.set(colorKey, im);
        studCursor.set(colorKey, 0);
      }

      for (const b of setData.bricks) {
        const p = PARTS[b.part];
        if (!p) continue;
        const basePos = new THREE.Vector3(b.x * STUD, b.y * PLATE, b.z * STUD);

        if (boxShapes.has(p.shape) && !p.print) {
          const bodyMesh = bodyIMs.get(b.color);
          const bodyIdx = bodyCursor.get(b.color);
          bodyCursor.set(b.color, bodyIdx + 1);

          const rotY = (b.rotDeg !== undefined) ? (b.rotDeg * Math.PI / 180) : (b.rot || 0) * (Math.PI / 2);
          const bw = p.w * STUD - GAP * 2;
          const bh = p.h * PLATE - 0.008;
          const bd = p.d * STUD - GAP * 2;

          const studMesh = studIMs.get(b.color) || null;
          const studIndices = [];
          const studOffsets = [];
          if (studMesh && p.studs) {
            const halfW = (p.w - 1) / 2;
            const halfD = (p.d - 1) / 2;
            const cos = Math.cos(rotY), sin = Math.sin(rotY);
            for (let ix = 0; ix < p.w; ix++) {
              for (let iz = 0; iz < p.d; iz++) {
                const lx = (ix - halfW) * STUD;
                const lz = (iz - halfD) * STUD;
                const wx = lx * cos + lz * sin;
                const wz = -lx * sin + lz * cos;
                const si = studCursor.get(b.color);
                studCursor.set(b.color, si + 1);
                studIndices.push(si);
                studOffsets.push([wx, wz]);
              }
            }
          }

          const entry = {
            kind: 'instanced',
            bodyMesh, bodyIdx, studMesh, studIndices, studOffsets,
            bw, bh, bd, rotY,
            data: b,
            basePos,
            animStart: 0,
            animDuration: 0.42,
            isAnimating: false,
            dropOffset: 0
          };
          this._writeEntryTransform(entry, basePos.y, true);
          this.brickEntries.push(entry);
        } else {
          const built = this._buildBrickMesh(b);
          if (!built) continue;
          this.modelGroup.add(built.mesh);
          this.brickEntries.push({
            kind: 'mesh',
            mesh: built.mesh,
            data: b,
            basePos: built.basePos.clone(),
            animStart: 0,
            animDuration: 0.42,
            isAnimating: false,
            dropOffset: 0
          });
        }
      }
    }

    this._setupDrivetrain(setData);
    this.resetCamera(setData);
    if (mode === 'assembly') this.setAssemblyStep(0, false);
  }

  setAssemblyStep(stepNum, animateNew = true) {
    const now = this.clock.getElapsedTime();
    let staggerIndex = 0;

    for (const entry of this.brickEntries) {
      const s = entry.data.step;
      if (s <= stepNum) {
        if (animateNew && s === stepNum) {
          entry.isAnimating = true;
          entry.animStart = now + Math.min(staggerIndex * 0.008, 0.48);
          entry.animDuration = 0.38;
          entry.dropOffset = 6.0 + (staggerIndex % 4) * 0.35;
          this._writeEntryTransform(entry, entry.basePos.y + entry.dropOffset, true);
          staggerIndex++;
        } else {
          entry.isAnimating = false;
          this._writeEntryTransform(entry, entry.basePos.y, true);
        }
      } else {
        entry.isAnimating = false;
        this._writeEntryTransform(entry, entry.basePos.y, false);
      }
    }
  }

  showAllBricks() {
    this.clearHighlight();
    for (const entry of this.brickEntries) {
      entry.isAnimating = false;
      const lift = entry.data.y * PLATE * this.explodeFactor * 1.15;
      this._writeEntryTransform(entry, entry.basePos.y + lift, true);
    }
  }

  clearHighlight() {
    while (this.highlightGroup.children.length > 0) {
      this.highlightGroup.remove(this.highlightGroup.children[0]);
    }
  }

  highlightStep(stepNum) {
    this.clearHighlight();
    const box = new THREE.Box3();
    let found = false;
    for (const entry of this.brickEntries) {
      if (entry.data.step === stepNum) {
        const p = PARTS[entry.data.part];
        if (entry.kind === 'mesh' && (p.centerOrigin || entry.data.rx !== undefined || entry.data.ry !== undefined || entry.data.rz !== undefined)) {
          const prevY = entry.mesh.position.y;
          entry.mesh.position.y = entry.basePos.y;
          entry.mesh.updateMatrixWorld(true);
          box.expandByObject(entry.mesh);
          entry.mesh.position.y = prevY;
          entry.mesh.updateMatrixWorld(true);
        } else {
          const isRot = ((entry.data.rot || 0) % 2) === 1;
          const w = (isRot ? p.d : p.w) * STUD;
          const d = (isRot ? p.w : p.d) * STUD;
          const h = p.h * PLATE;
          const bmin = new THREE.Vector3(entry.basePos.x - w / 2, entry.basePos.y, entry.basePos.z - d / 2);
          const bmax = new THREE.Vector3(entry.basePos.x + w / 2, entry.basePos.y + h, entry.basePos.z + d / 2);
          box.expandByPoint(bmin);
          box.expandByPoint(bmax);
        }
        found = true;
      }
    }
    if (!found) return;
    box.expandByScalar(0.18);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const wireGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(size.x, size.y, size.z));
    const wireMat = new THREE.LineBasicMaterial({ color: '#F97316', transparent: true, opacity: 0.92 });
    const wire = new THREE.LineSegments(wireGeo, wireMat);
    wire.position.copy(center);
    this.highlightGroup.add(wire);
  }

  /**
   * Adds authentic LEGO underside hollow cavity + anti-stud coupling tubes (and 77850 open top studs)
   * when inspecting an individual piece in the 360° Part Inspector popup.
   */
  _addInspectorClutchDetails(mesh, part, colorKey) {
    const matObj = this._getMaterial(colorKey, part.print);
    const mat = part.print ? matObj.baseMat : matObj;
    const cavMat = new THREE.MeshStandardMaterial({
      color: mat.color.clone().multiplyScalar(0.52),
      roughness: 0.58,
      metalness: 0.04
    });

    const w = part.w * STUD;
    const d = part.d * STUD;
    const h = part.h * PLATE;
    const wall = 0.14;
    const recessH = Math.min(h * 0.55, 0.24);
    const isBottomCentered = !!part.centerOrigin;
    const yBot = isBottomCentered ? -h / 2 : 0;

    const standardRectShapes = new Set(['brick', 'plate', 'tile', 'grille', 'vent_brick', 'slope', 'curved_slope', 'fluted_pillar']);
    const aeroFlatShapes = new Set(['aero_beam', 'stand_leg_clad']);

    // LEGO 77850 Plate Special 1x3 Rounded Open Studs: show 3 hollow open studs on top (+Y)
    if (part.partId === '77850') {
      const openOuter = new THREE.Shape();
      openOuter.absarc(0, 0, 0.30, 0, Math.PI * 2, false);
      const openHole = new THREE.Path();
      openHole.absarc(0, 0, 0.18, 0, Math.PI * 2, true);
      openOuter.holes.push(openHole);
      const osGeo = new THREE.ExtrudeGeometry(openOuter, { depth: STUD_H, bevelEnabled: false, curveSegments: 16 });
      osGeo.rotateX(-Math.PI / 2);
      const nStuds = Math.max(1, part.w);
      for (let i = 0; i < nStuds; i++) {
        const sx = (i - (nStuds - 1) / 2) * STUD;
        const sm = new THREE.Mesh(osGeo, mat);
        sm.position.set(sx, h / 2, 0);
        mesh.add(sm);
      }
    }

    if (part.shape === 'round' || part.shape === 'round_plate' || part.shape === 'round_tile' || part.shape === 'cooling_fan') {
      const r = (Math.min(w, d) / 2) - GAP;
      const cavGeo = new THREE.CylinderGeometry(Math.max(0.18, r - wall), Math.max(0.18, r - wall), 0.03, 24);
      const cav = new THREE.Mesh(cavGeo, cavMat);
      cav.position.y = yBot + 0.012;
      mesh.add(cav);

      const tubeShape = new THREE.Shape();
      tubeShape.absarc(0, 0, Math.min(0.34, r * 0.68), 0, Math.PI * 2, false);
      const hole = new THREE.Path();
      hole.absarc(0, 0, Math.min(0.24, r * 0.46), 0, Math.PI * 2, true);
      tubeShape.holes.push(hole);
      const tGeo = new THREE.ExtrudeGeometry(tubeShape, { depth: recessH, bevelEnabled: false, curveSegments: 16 });
      tGeo.rotateX(Math.PI / 2);
      const tube = new THREE.Mesh(tGeo, mat);
      tube.position.y = yBot + recessH - 0.01;
      mesh.add(tube);
      return;
    }

    if (!standardRectShapes.has(part.shape) && !(aeroFlatShapes.has(part.shape) && !part.partId.startsWith('32'))) {
      return;
    }

    const bw = w - GAP * 2;
    const bd = d - GAP * 2;
    if (bw <= wall * 2.2 || bd <= wall * 2.2) return;

    // Dark recessed underside cavity plane
    const cav = new THREE.Mesh(new THREE.BoxGeometry(bw - wall * 2, 0.025, bd - wall * 2), cavMat);
    cav.position.y = yBot + 0.010;
    mesh.add(cav);

    // Classic LEGO underside anti-stud coupling tubes
    const makeTubeGeo = (rOut, rIn) => {
      const sh = new THREE.Shape();
      sh.absarc(0, 0, rOut, 0, Math.PI * 2, false);
      const hl = new THREE.Path();
      hl.absarc(0, 0, rIn, 0, Math.PI * 2, true);
      sh.holes.push(hl);
      const g = new THREE.ExtrudeGeometry(sh, { depth: recessH, bevelEnabled: false, curveSegments: 16 });
      g.rotateX(Math.PI / 2);
      return g;
    };

    if (part.w >= 2 && part.d >= 2) {
      const tGeo = makeTubeGeo(0.37, 0.26);
      const halfW = (part.w - 2) / 2;
      const halfD = (part.d - 2) / 2;
      for (let ix = 0; ix < part.w - 1; ix++) {
        for (let iz = 0; iz < part.d - 1; iz++) {
          const tube = new THREE.Mesh(tGeo, mat);
          tube.position.set((ix - halfW) * STUD, yBot + recessH - 0.01, (iz - halfD) * STUD);
          mesh.add(tube);
        }
      }
    } else if (part.w > 1 || part.d > 1) {
      const tGeo = makeTubeGeo(0.22, 0.13);
      const len = Math.max(part.w, part.d);
      const alongX = part.w >= part.d;
      const halfL = (len - 2) / 2;
      for (let i = 0; i < len - 1; i++) {
        const off = (i - halfL) * STUD;
        const tube = new THREE.Mesh(tGeo, mat);
        tube.position.set(alongX ? off : 0, yBot + recessH - 0.01, alongX ? 0 : off);
        mesh.add(tube);
      }
    } else {
      const tGeo = makeTubeGeo(0.32, 0.23);
      const tube = new THREE.Mesh(tGeo, mat);
      tube.position.set(0, yBot + recessH - 0.01, 0);
      mesh.add(tube);
    }
  }

  /**
   * Builds a centered standalone 3D mesh of a single (partKey, colorKey) for the floating Part Inspector popup.
   */
  buildSinglePartPreview(partKey, colorKey) {
    const part = PARTS[partKey];
    const built = this._buildBrickMesh({ part: partKey, color: colorKey, x: 0, y: 0, z: 0, rot: 0 });
    if (!built || !part) return null;
    const wrapper = new THREE.Group();
    const mesh = built.mesh;
    mesh.position.set(0, 0, 0);
    mesh.rotation.set(0, 0, 0);
    this._addInspectorClutchDetails(mesh, part, colorKey);
    mesh.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(mesh);
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);
    mesh.position.sub(center);
    wrapper.add(mesh);
    const maxDim = Math.max(size.x, size.y, size.z, 0.5);
    return { group: wrapper, maxDim };
  }

  /**
   * Highlights all placed instances of a specific (partKey, colorKey) in the main 3D scene.
   */
  highlightPart(partKey, colorKey) {
    this.clearHighlight();
    const wireMat = new THREE.LineBasicMaterial({ color: '#2563EB', transparent: true, opacity: 0.92 });
    let count = 0;
    const totalBox = new THREE.Box3();
    for (const entry of this.brickEntries) {
      if (entry.data.part !== partKey || entry.data.color !== colorKey) continue;
      const box = new THREE.Box3();
      const p = PARTS[entry.data.part];
      if (entry.kind === 'mesh' && (p.centerOrigin || entry.data.rx !== undefined || entry.data.ry !== undefined || entry.data.rz !== undefined)) {
        const prevY = entry.mesh.position.y;
        entry.mesh.position.y = entry.basePos.y;
        entry.mesh.updateMatrixWorld(true);
        box.expandByObject(entry.mesh);
        entry.mesh.position.y = prevY;
        entry.mesh.updateMatrixWorld(true);
      } else {
        const isRot = ((entry.data.rot || 0) % 2) === 1;
        const w = (isRot ? p.d : p.w) * STUD;
        const d = (isRot ? p.w : p.d) * STUD;
        const h = p.h * PLATE;
        box.expandByPoint(new THREE.Vector3(entry.basePos.x - w / 2, entry.basePos.y, entry.basePos.z - d / 2));
        box.expandByPoint(new THREE.Vector3(entry.basePos.x + w / 2, entry.basePos.y + h, entry.basePos.z + d / 2));
      }
      totalBox.union(box);
      if (count < 40) {
        box.expandByScalar(0.08);
        const s = new THREE.Vector3();
        const c = new THREE.Vector3();
        box.getSize(s);
        box.getCenter(c);
        const wire = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(s.x, s.y, s.z)), wireMat);
        wire.position.copy(c);
        this.highlightGroup.add(wire);
      }
      count++;
    }
    return count;
  }

  focusCamera(camPos, targetPos, duration = 0.75) {
    this.controls.autoRotate = false;
    this.cameraTween = {
      start: this.clock.getElapsedTime(),
      duration,
      fromPos: this.camera.position.clone(),
      toPos: new THREE.Vector3(camPos[0], camPos[1], camPos[2]),
      fromTarget: this.controls.target.clone(),
      toTarget: new THREE.Vector3(targetPos[0], targetPos[1], targetPos[2])
    };
  }

  setExplodeFactor(factor) {
    this.explodeFactor = factor;
    for (const entry of this.brickEntries) {
      if (entry.isAnimating) continue;
      const lift = entry.data.y * PLATE * factor * 1.15;
      this._writeEntryTransform(entry, entry.basePos.y + lift, true);
    }
  }

  setAutoRotate(enabled) {
    this.controls.autoRotate = enabled;
  }

  resetCamera(setData = this.currentSet) {
    this.cameraTween = null;
    const camPos = setData?.cameraPos || [36, 26, 38];
    const target = setData?.cameraTarget || [0, 4.0, 0];
    this.camera.position.set(camPos[0], camPos[1], camPos[2]);
    this.controls.target.set(target[0], target[1], target[2]);
    this.controls.update();
  }

  _onResize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  _animate() {
    requestAnimationFrame(() => this._animate());
    const now = this.clock.getElapsedTime();

    if (this.cameraTween) {
      const t = Math.min((now - this.cameraTween.start) / this.cameraTween.duration, 1);
      const ease = 1 - Math.pow(1 - t, 3);
      this.camera.position.lerpVectors(this.cameraTween.fromPos, this.cameraTween.toPos, ease);
      this.controls.target.lerpVectors(this.cameraTween.fromTarget, this.cameraTween.toTarget, ease);
      if (t >= 1) this.cameraTween = null;
    }

    for (const entry of this.brickEntries) {
      if (!entry.isAnimating) continue;
      const elapsed = now - entry.animStart;
      if (elapsed < 0) continue;
      const t = Math.min(elapsed / entry.animDuration, 1);
      const ease = 1 - Math.pow(1 - t, 3);
      const y = entry.basePos.y + entry.dropOffset * (1 - ease);
      this._writeEntryTransform(entry, y, true);
      if (t >= 1) {
        entry.isAnimating = false;
        this._writeEntryTransform(entry, entry.basePos.y, true);
      }
    }

    const dt = Math.min(now - (this._lastFrameTime || now), 0.05);
    this._lastFrameTime = now;
    if (this.drivetrainSpin && this._drivetrain && this.explodeFactor === 0) {
      const dr = this._drivetrain;
      const dAng = -dt * 2.2; // Clockwise pedaling (right-hand drive side view)
      dr.crankAngle += dAng;
      if (dr.crankPivot) dr.crankPivot.rotation.z = dr.crankAngle;
      if (dr.rearWheelPivot) dr.rearWheelPivot.rotation.z = dr.crankAngle * dr.gearRatio;
      const ca = Math.cos(dr.crankAngle), sa = Math.sin(dr.crankAngle);
      for (const p of dr.pedals) {
        p.mesh.position.set(
          dr.bb[0] + p.dx * ca - p.dy * sa,
          dr.bb[1] + p.dx * sa + p.dy * ca,
          p.z
        );
      }
      for (const pul of dr.pulleys) {
        pul.rotation.z -= dAng * 4.5;
      }
      if (dr.chainLinks.length > 1) {
        const n = dr.chainLinks.length;
        // 64T chainring advances ~64 links per crank revolution (clockwise = -crankAngle)
        dr.chainPhase = ((dr.chainPhase + (-dAng / (Math.PI * 2)) * 64) % n + n) % n;
        for (let i = 0; i < n; i++) {
          const idxF = (i + dr.chainPhase) % n;
          const i0 = Math.floor(idxF);
          const i1 = (i0 + 1) % n;
          const frac = idxF - i0;
          const p0 = dr.chainPoses[i0], p1 = dr.chainPoses[i1];
          dr.chainLinks[i].position.lerpVectors(p0.pos, p1.pos, frac);
          dr.chainLinks[i].quaternion.slerpQuaternions(p0.quat, p1.quat, frac);
        }
      }
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  _setupDrivetrain(setData) {
    this._drivetrain = null;
    this.drivetrainSpin = false;
    if (!setData || !setData.drivetrain) return;
    const { bb, rw, gearRatio = 3.2 } = setData.drivetrain;

    const crankPivot = new THREE.Group();
    crankPivot.position.set(bb[0] * STUD, bb[1] * STUD, bb[2] * STUD);
    this.modelGroup.add(crankPivot);

    const rearWheelPivot = new THREE.Group();
    rearWheelPivot.position.set(rw[0] * STUD, rw[1] * STUD, rw[2] * STUD);
    this.modelGroup.add(rearWheelPivot);

    const pedals = [];
    const pulleys = [];
    const chainLinks = [];
    const chainPoses = [];

    for (const entry of this.brickEntries) {
      if (entry.kind !== 'mesh' || !entry.data.anim) continue;
      const tag = entry.data.anim;
      const m = entry.mesh;
      if (tag === 'crank') {
        m.position.sub(crankPivot.position);
        crankPivot.add(m);
        entry.pivotOffset = crankPivot.position.clone();
      } else if (tag === 'rear_wheel') {
        m.position.sub(rearWheelPivot.position);
        rearWheelPivot.add(m);
        entry.pivotOffset = rearWheelPivot.position.clone();
      } else if (tag === 'pedal') {
        pedals.push({
          mesh: m,
          dx: m.position.x - crankPivot.position.x,
          dy: m.position.y - crankPivot.position.y,
          z: m.position.z
        });
      } else if (tag === 'pulley') {
        pulleys.push(m);
      } else if (tag === 'chain') {
        chainLinks.push(m);
        chainPoses.push({ pos: m.position.clone(), quat: m.quaternion.clone() });
      }
    }

    this._drivetrain = {
      bb: [crankPivot.position.x, crankPivot.position.y, crankPivot.position.z],
      gearRatio,
      crankPivot,
      rearWheelPivot,
      pedals,
      pulleys,
      chainLinks,
      chainPoses,
      crankAngle: 0,
      chainPhase: 0
    };
  }

  setDrivetrainSpin(enabled) {
    this.drivetrainSpin = !!enabled && !!this._drivetrain;
  }

  /**
   * Route 2: True Main-Scene Official LDraw (.ldr / .mpd) CAD Loader.
   * Parses any Studio 2.0 / LDraw .ldr or .mpd file, fetches authentic official
   * LDraw .dat part geometries from the LDraw Parts Library CDN, calibrates PBR
   * materials, and mounts the 1:1 brick-by-brick CAD assembly onto the studio turntable.
   */
  async loadLDrawModelText(ldrText, label = 'Official LDraw CAD') {
    const baseUrl = 'https://cdn.jsdelivr.net/gh/gkjohnson/ldraw-parts-library@master/complete/ldraw/';
    if (!this._sceneLDrawLoader) {
      const loader = new LDrawLoader();
      loader.setPartsLibraryPath(baseUrl);
      this._sceneLDrawLoader = loader;
    }
    if (!this.ldrawGroup) {
      this.ldrawGroup = new THREE.Group();
      this.scene.add(this.ldrawGroup);
    }
    this.clearLDrawModel(false);

    const parsedGroup = await new Promise((resolve, reject) => {
      this._sceneLDrawLoader.parse(ldrText, resolve, reject);
    });

    // Convert LDraw coordinates (20 LDU = 1 stud, Y-down) to Studio coordinates (Y-up)
    parsedGroup.scale.set(0.05, -0.05, 0.05);
    parsedGroup.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        for (const m of mats) {
          if (m && typeof m.metalness === 'number' && m.metalness > 0.28) {
            m.metalness = 0.24;
            m.roughness = Math.max(m.roughness || 0.3, 0.28);
          }
        }
      }
    });

    parsedGroup.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(parsedGroup);
    if (!box.isEmpty()) {
      const center = box.getCenter(new THREE.Vector3());
      parsedGroup.position.set(-center.x, -box.min.y, -center.z);
    }

    this.ldrawGroup.add(parsedGroup);
    this.ldrawGroup.visible = true;
    this.modelGroup.visible = false;
    this.highlightGroup.visible = false;
    this._isLDrawActive = true;

    // Frame camera cleanly onto the loaded LDraw CAD model
    parsedGroup.updateMatrixWorld(true);
    const framed = new THREE.Box3().setFromObject(this.ldrawGroup);
    if (!framed.isEmpty()) {
      const c = framed.getCenter(new THREE.Vector3());
      const sz = framed.getSize(new THREE.Vector3());
      const r = Math.max(sz.length() * 0.5, 8);
      this.controls.target.copy(c);
      this.camera.position.set(c.x + r * 1.1, c.y + r * 0.55, c.z + r * 1.85);
      this.controls.update();
    }
    return { label, meshCount: this.ldrawGroup.children.length };
  }

  /**
   * Route 2 Hybrid CAD Loader: loads the real 981-part Mecabricks CAD GLB and
   * surgically complements the 52 missing 2026 new molds (2x #7970 241x12mm tyres,
   * 24x #7978 Titanium Metallic aero rim segments, 24x #7967 tension spokes,
   * 1x #7861 64T chainring, 1x #7161 20T freewheel) at exact measured axle centers.
   */
  async loadHybridCadModel(cadConfig) {
    if (!this._gltfLoader) {
      this._gltfLoader = new GLTFLoader();
    }
    if (!this.ldrawGroup) {
      this.ldrawGroup = new THREE.Group();
      this.scene.add(this.ldrawGroup);
    }
    this.clearLDrawModel(false);

    const gltf = await this._gltfLoader.loadAsync(cadConfig.glbUrl);
    const root = new THREE.Group();
    const cadScene = gltf.scene;
    cadScene.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = false;
        child.receiveShadow = true;
        if (child.material) {
          child.material.flatShading = true;
          child.material.needsUpdate = true;
        }
      }
    });
    root.add(cadScene);

    // Helper to place our procedural missing 2026 new molds in stud coordinates
    const addPart = (part, color, x, yStud, z, rx = 0, ry = 0, rz = 0, len = undefined) => {
      const b = { part, color, x, y: yStud / PLATE, z, rot: 0, rx, ry, rz };
      if (len !== undefined) b.len = len;
      const built = this._buildBrickMesh(b);
      if (built) root.add(built.mesh);
    };
    const addBeam = (part, color, p1, p2) => {
      const dx = p2[0] - p1[0], dy = p2[1] - p1[1], dz = p2[2] - p1[2];
      const dist = Math.hypot(dx, dy, dz);
      if (dist < 1e-6) return;
      const ry = (-Math.asin(Math.max(-1, Math.min(1, dz / dist))) * 180) / Math.PI;
      const rz = (Math.atan2(dy, dx) * 180) / Math.PI;
      addPart(part, color, (p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2, (p1[2] + p2[2]) / 2, 0, ry, rz, dist);
    };
    const addWheel = (hub, phaseDeg) => {
      const [hx, hy, hz] = hub;
      for (let i = 0; i < 12; i++) {
        const deg = i * 30 + phaseDeg;
        const rad = (deg * Math.PI) / 180;
        addPart('bike_rim_seg', 'TITANIUM_METALLIC', hx + Math.cos(rad) * 12.55, hy + Math.sin(rad) * 12.55, hz, 0, 0, deg);
        const side = (i % 2 === 0) ? 1 : -1;
        const angHub = rad + side * 0.28;
        addBeam(
          'bike_spoke_11',
          'TITANIUM_METALLIC',
          [hx + Math.cos(angHub) * 1.38, hy + Math.sin(angHub) * 1.38, hz + side * 0.48],
          [hx + Math.cos(rad) * 10.96, hy + Math.sin(rad) * 10.96, hz]
        );
      }
      addPart('bike_tyre_241', 'RUBBER_BLACK', hx, hy, hz, 0, 0, 0);
    };

    if (cadConfig.rearHub) {
      addWheel(cadConfig.rearHub, cadConfig.rearSpokePhaseDeg ?? 15.50);
      addPart('gear_20t_ratchet', 'DARK_BLUISH_GRAY', cadConfig.rearHub[0], cadConfig.rearHub[1], cadConfig.chainZ ?? 3.0, 0, 0, 0);
    }
    if (cadConfig.frontHub) {
      addWheel(cadConfig.frontHub, cadConfig.frontSpokePhaseDeg ?? 3.85);
    }
    if (cadConfig.bb) {
      addPart('gear_64t', 'LIGHT_BLUISH_GRAY', cadConfig.bb[0], cadConfig.bb[1], cadConfig.chainZ ?? 3.0, 0, 0, 18);
    }

    // Center horizontally & rest on studio floor Y = 0
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    if (!box.isEmpty()) {
      const c = box.getCenter(new THREE.Vector3());
      root.position.set(-c.x, -box.min.y, -c.z);
    }

    this.ldrawGroup.add(root);
    this.ldrawGroup.visible = true;
    this.modelGroup.visible = false;
    this.highlightGroup.visible = false;
    this._isLDrawActive = true;
    this._isHybridCadActive = true;

    root.updateMatrixWorld(true);
    const framed = new THREE.Box3().setFromObject(this.ldrawGroup);
    if (!framed.isEmpty()) {
      const c = framed.getCenter(new THREE.Vector3());
      const sz = framed.getSize(new THREE.Vector3());
      const r = Math.max(sz.length() * 0.5, 16);
      this.controls.target.copy(c);
      this.camera.position.set(c.x + r * 0.55, c.y + r * 0.32, c.z + r * 1.85);
      this.controls.update();
    }
    return { ok: true };
  }

  clearLDrawModel(restoreStudio = true) {
    if (this.ldrawGroup) {
      while (this.ldrawGroup.children.length > 0) {
        this.ldrawGroup.remove(this.ldrawGroup.children[0]);
      }
      this.ldrawGroup.visible = false;
    }
    this._isLDrawActive = false;
    this._isHybridCadActive = false;
    if (restoreStudio) {
      this.modelGroup.visible = true;
      this.highlightGroup.visible = true;
    }
  }
}
