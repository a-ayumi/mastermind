"""
Generate per-dealer stage assets for MASTERMIND:
1. Convert AI-generated backgrounds (bg_aurelius_toon, bg_kain_cardshop) to crisp 480x360 96-color indexed PNGs.
2. Render overlay_vhs_tv.png (480x360 RGBA) with top VHS VCR deck and exact transparent CRT screen cutout
   at (x=38, y=33, w=404, h=179, r=14) via Playwright Chromium HTML5 Canvas (2x supersampled + Bayer dither).
3. Render 9 original 1930s rubber-hose Toon Monster sprites (144x144 transparent PNGs, 64 colors):
   - npc_toon_dragon_{calm,smug,shock}.png   ("プクドラ")
   - npc_toon_jester_{calm,smug,shock}.png   ("ピエロン")
   - npc_toon_cyclops_{calm,smug,shock}.png  ("メダマナイト")
"""

import base64
from collections import deque
import io
import os
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT_DIR = os.path.join(ROOT, "public", "assets", "stage")
os.makedirs(OUT_DIR, exist_ok=True)

ART_DIR = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/17fc2634-e4e3-4d33-ae7a-1c39ecee291f"
TOON_BG_SRC = os.path.join(ART_DIR, "bg_aurelius_toon_1798078827149.jpg")
SHOP_BG_SRC = os.path.join(ART_DIR, "bg_kain_cardshop_1798078714541.jpg")
TOON_JESTER_SRC = os.path.join(ART_DIR, "toon_jester_art_1798081569173.jpg")
TOON_CYCLOPS_SRC = os.path.join(ART_DIR, "toon_cyclops_art_1798081570694.jpg")


def convert_bg(src_path: str, dst_path: str, crop_box=None, colors: int = 96) -> None:
    im = Image.open(src_path).convert("RGB")
    if crop_box is not None:
        im = im.crop(crop_box)
    im = im.resize((480, 360), Image.Resampling.LANCZOS)
    q = im.quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG)
    q.save(dst_path, optimize=True)
    print(f"Saved {os.path.relpath(dst_path, ROOT)} {q.size} mode={q.mode} ({os.path.getsize(dst_path)} B)")


HTML_GENERATOR = r"""<!doctype html>
<html>
<head><meta charset="utf-8"><style>body{margin:0;background:transparent;}</style></head>
<body>
<canvas id="c"></canvas>
<script>
const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function quantizeBayerDither(imgData, w, h, step = 12) {
  const d = imgData.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (d[i + 3] < 128) continue;
      const bias = ((BAYER4[y & 3][x & 3] / 16) - 0.5) * step;
      d[i] = Math.max(0, Math.min(255, Math.round((d[i] + bias) / 8) * 8));
      d[i + 1] = Math.max(0, Math.min(255, Math.round((d[i + 1] + bias) / 8) * 8));
      d[i + 2] = Math.max(0, Math.min(255, Math.round((d[i + 2] + bias) / 8) * 8));
    }
  }
}

window.renderOverlayVhsTv = () => {
  // 2x supersample (960x720) -> downsample crisp 480x360 RGBA
  const sw = 960, sh = 720;
  const hi = document.createElement('canvas');
  hi.width = sw; hi.height = sh;
  const ctx = hi.getContext('2d');
  ctx.scale(2, 2);

  // 1. Subtle dim late-90s room margins behind the TV set (x=0..480, y=0..250)
  const wallGrad = ctx.createLinearGradient(0, 0, 0, 250);
  wallGrad.addColorStop(0, '#12101a');
  wallGrad.addColorStop(0.55, '#1d1828');
  wallGrad.addColorStop(1, '#14101b');
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, 0, 480, 260);

  // Vintage vertical wallpaper stripes in outer room margins
  ctx.fillStyle = 'rgba(255, 224, 178, 0.04)';
  for (let x = 0; x < 480; x += 8) {
    ctx.fillRect(x, 0, 3, 250);
  }

  // CRT blue-violet ambient glow spill onto surrounding dark wall
  const glow = ctx.createRadialGradient(240, 122, 160, 240, 122, 260);
  glow.addColorStop(0, 'rgba(130, 185, 255, 0.22)');
  glow.addColorStop(0.65, 'rgba(90, 110, 200, 0.08)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 480, 260);

  // Wooden room shelf ledge below TV sides (extends past table_448 curved outer rim at y=235)
  ctx.fillStyle = '#2d1e18';
  ctx.fillRect(0, 218, 480, 30);
  ctx.fillStyle = '#473026';
  ctx.fillRect(0, 218, 480, 3);
  ctx.fillStyle = '#170f0c';
  ctx.fillRect(0, 221, 480, 2);

  // 2. Chunky 1990s CRT Television chassis (x=22..458, y=24..224)
  // Drop shadow on wall
  ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
  roundRectPath(ctx, 20, 26, 444, 202, 10);
  ctx.fill();

  // Outer plastic body gradient
  const tvGrad = ctx.createLinearGradient(0, 24, 0, 224);
  tvGrad.addColorStop(0, '#444652');
  tvGrad.addColorStop(0.06, '#343540');
  tvGrad.addColorStop(0.5, '#282933');
  tvGrad.addColorStop(0.92, '#1f2029');
  tvGrad.addColorStop(1, '#14141c');
  roundRectPath(ctx, 22, 24, 436, 200, 9);
  ctx.fillStyle = tvGrad;
  ctx.fill();

  // Bevel outlines & molded seam lines
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#0c0c12';
  roundRectPath(ctx, 22, 24, 436, 200, 9);
  ctx.stroke();

  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(205, 215, 240, 0.22)';
  ctx.beginPath();
  ctx.moveTo(29, 25.5);
  ctx.lineTo(450, 25.5);
  ctx.stroke();

  // Outer recessed screen molding lip around (38, 33, 404, 179, r=14)
  const bezelGrad = ctx.createLinearGradient(0, 29, 0, 216);
  bezelGrad.addColorStop(0, '#13141a');
  bezelGrad.addColorStop(0.5, '#1d1e27');
  bezelGrad.addColorStop(1, '#363846');
  roundRectPath(ctx, 33, 29, 414, 187, 16);
  ctx.fillStyle = bezelGrad;
  ctx.fill();
  ctx.strokeStyle = '#09090e';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Side speaker louver slits on left bezel (x=25..31) & right bezel (x=449..455)
  for (let y = 52; y < 176; y += 5) {
    ctx.fillStyle = '#0e0f15';
    ctx.fillRect(25, y, 6, 2);
    ctx.fillRect(449, y, 6, 2);
    ctx.fillStyle = 'rgba(180, 190, 215, 0.14)';
    ctx.fillRect(25, y + 2, 6, 1);
    ctx.fillRect(449, y + 2, 6, 1);
  }

  // Subtle lower bezel brand plate (original: "VISION-94") & tiny control buttons
  ctx.fillStyle = '#181922';
  ctx.fillRect(210, 217, 60, 5);
  ctx.fillStyle = '#9aa2b8';
  ctx.font = 'bold 4.5px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('VISION-94', 240, 219.5);

  // Micro control buttons lower-right of bezel
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = '#111218';
    ctx.fillRect(390 + i * 9, 217, 6, 4);
    ctx.fillStyle = '#4c4f60';
    ctx.fillRect(391 + i * 9, 217.5, 4, 2);
  }
  // Tiny power button housing near x=436, y=217
  ctx.fillStyle = '#111218';
  ctx.fillRect(435, 216.5, 12, 5);
  ctx.fillStyle = '#3d404e';
  ctx.fillRect(436, 217, 5, 3.5);

  // Small rubber/metallic VCR deck feet resting on top of the TV (cleanly avoids 設定 at x=420..474)
  ctx.fillStyle = '#101016';
  ctx.fillRect(78, 25, 22, 3);
  ctx.fillRect(372, 25, 22, 3);

  // 3. Top VHS Hi-Fi VCR Video Deck Unit (x=64..408, y=2..28)
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(62, 5, 348, 24);

  const vcrGrad = ctx.createLinearGradient(0, 2, 0, 27);
  vcrGrad.addColorStop(0, '#4c4d59');
  vcrGrad.addColorStop(0.14, '#363742');
  vcrGrad.addColorStop(0.55, '#272831');
  vcrGrad.addColorStop(1, '#181920');
  roundRectPath(ctx, 64, 2, 344, 25, 3);
  ctx.fillStyle = vcrGrad;
  ctx.fill();
  ctx.strokeStyle = '#09090e';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Top brushed specular lip
  ctx.fillStyle = 'rgba(220, 228, 250, 0.25)';
  ctx.fillRect(68, 3, 336, 1.5);

  // Left VHS badge plate
  ctx.fillStyle = '#191a22';
  ctx.fillRect(74, 7, 46, 13);
  ctx.strokeStyle = '#505466';
  ctx.lineWidth = 0.7;
  ctx.strokeRect(74, 7, 46, 13);
  ctx.fillStyle = '#d4d9e8';
  ctx.font = 'bold 6.5px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('VHS Hi-Fi', 97, 14);

  // Center-left recessed VHS cassette loading slot (x=128..284, y=6..21)
  ctx.fillStyle = '#0f1016';
  ctx.fillRect(128, 6, 156, 15);
  ctx.fillStyle = '#1e202a';
  ctx.fillRect(130, 8, 152, 11);
  // Dark slit shadow + subtle inserted cassette edge
  ctx.fillStyle = '#08080c';
  ctx.fillRect(132, 11, 148, 5);
  ctx.fillStyle = '#2d2f3c';
  ctx.fillRect(136, 12, 140, 2);
  ctx.fillStyle = '#b4b8c8';
  ctx.font = 'bold 4.5px monospace';
  ctx.fillText('STEREO CASSETTE', 206, 9.6);

  // Dark 7-segment display window (x=294..342, y=8..22) — live green LEDs drawn by dealerStagesPx.ts!
  ctx.fillStyle = '#070b09';
  roundRectPath(ctx, 294, 7, 48, 14, 1.5);
  ctx.fill();
  ctx.strokeStyle = '#484c5c';
  ctx.lineWidth = 0.8;
  ctx.stroke();

  // Micro VCR transport buttons (eject, rew, play, stop, ff)
  const btnSymbols = ['⏏', '«', '▶', '■', '»'];
  for (let i = 0; i < 5; i++) {
    const bx = 350 + i * 10.5;
    ctx.fillStyle = '#111218';
    ctx.fillRect(bx, 11, 9, 9);
    ctx.fillStyle = i === 2 ? '#3f5948' : '#3d404f';
    ctx.fillRect(bx + 0.8, 11.8, 7.4, 7.4);
    ctx.fillStyle = i === 2 ? '#a8ffbf' : '#c8cddb';
    ctx.font = 'bold 5px sans-serif';
    ctx.fillText(btnSymbols[i], bx + 4.5, 16);
  }
  // Tiny status LED bay next to VHS badge (blink drawn dynamically)
  ctx.fillStyle = '#0b0c10';
  ctx.fillRect(122, 16, 4, 4);

  // 4. Inner CRT glass aperture bevel + EXACT TRANSPARENT CUTOUT at (38, 33, 404, 179, r=14)
  // Cut bottom region (below TV shelf, y=246..360) fully transparent so marble table_448 sits cleanly!
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = '#000';
  roundRectPath(ctx, 38, 33, 404, 179, 14);
  ctx.fill();
  ctx.fillRect(0, 246, 480, 120);
  ctx.globalCompositeOperation = 'source-over';

  // Crisp inner dark glass gasket around aperture
  ctx.strokeStyle = '#08090d';
  ctx.lineWidth = 2;
  roundRectPath(ctx, 38, 33, 404, 179, 14);
  ctx.stroke();

  // Downsample 2x -> 480x360 RGBA
  const out = document.createElement('canvas');
  out.width = 480; out.height = 360;
  const octx = out.getContext('2d');
  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = 'high';
  octx.drawImage(hi, 0, 0, 480, 360);

  const id = octx.getImageData(0, 0, 480, 360);
  // Subtle Bayer dither on opaque areas + enforce razor-sharp transparent cutout
  quantizeBayerDither(id, 480, 360, 10);
  const d = id.data;
  for (let y = 0; y < 360; y++) {
    for (let x = 0; x < 480; x++) {
      const i = (y * 480 + x) * 4;
      if (y >= 246) {
        d[i + 3] = 0;
        continue;
      }
      d[i + 3] = d[i + 3] >= 120 ? 255 : 0;
    }
  }
  // Ensure exact transparent rounded rect cutout inside (38, 33, 404, 179, r=14)
  octx.putImageData(id, 0, 0);
  octx.globalCompositeOperation = 'destination-out';
  roundRectPath(octx, 38, 33, 404, 179, 14);
  octx.fillStyle = '#000';
  octx.fill();
  octx.globalCompositeOperation = 'source-over';

  return out.toDataURL('image/png');
};

// ===== 1930s Rubber-Hose Cartoon Eye Helper =====
function drawPieEye(ctx, cx, cy, rx, ry, mood, lookX = 0, lookY = 0) {
  ctx.save();
  ctx.translate(cx, cy);
  if (mood === 'shock') {
    ctx.scale(1.28, 1.36);
  }
  // White sclera
  ctx.fillStyle = '#fffdf5';
  ctx.strokeStyle = '#120a14';
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (mood === 'smug') {
    // Heavy half-closed cheeky eyelid
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, 0, rx - 1.5, ry - 1.5, 0, 0, Math.PI * 2);
    ctx.clip();
    // Pupil peeking under lid
    ctx.fillStyle = '#120a14';
    ctx.beginPath();
    ctx.ellipse(lookX * 0.6 + 1, ry * 0.16 + lookY, rx * 0.44, ry * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();
    // Tiny specular dot
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(lookX * 0.6 - 1.5, ry * 0.05, rx * 0.15, ry * 0.15, 0, 0, Math.PI * 2);
    ctx.fill();
    // Colored top lid
    ctx.fillStyle = '#d4c3e8';
    ctx.fillRect(-rx - 2, -ry - 2, rx * 2 + 4, ry * 0.96);
    ctx.strokeStyle = '#120a14';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-rx - 1, -ry * 0.04);
    ctx.quadraticCurveTo(0, ry * 0.16, rx + 1, -ry * 0.08);
    ctx.stroke();
    ctx.restore();
  } else if (mood === 'shock') {
    // Tiny shivering pinpoint pupil + panic sparkle
    ctx.fillStyle = '#120a14';
    ctx.beginPath();
    ctx.arc(lookX * 0.4, lookY * 0.4, Math.max(2.6, rx * 0.22), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff4d6d';
    ctx.beginPath();
    ctx.arc(-rx * 0.35, -ry * 0.3, 2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Classic 1930s pie-cut pupil!
    const px = lookX;
    const py = lookY + 1;
    ctx.fillStyle = '#120a14';
    ctx.beginPath();
    ctx.ellipse(px, py, rx * 0.48, ry * 0.56, 0, 0.25, Math.PI * 2 - 0.55);
    ctx.lineTo(px, py);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(px - rx * 0.18, py - ry * 0.2, rx * 0.14, ry * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawWhiteGlove(ctx, x, y, rot = 0, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(scale, scale);
  ctx.strokeStyle = '#120a14';
  ctx.fillStyle = '#fffdf5';
  ctx.lineWidth = 4.2;
  ctx.lineJoin = 'round';
  // Cuff
  ctx.beginPath();
  ctx.roundRect(-14, 6, 28, 13, 5);
  ctx.fill(); ctx.stroke();
  // Palm + fingers
  ctx.beginPath();
  ctx.moveTo(-12, 8);
  ctx.quadraticCurveTo(-20, -4, -13, -12);
  ctx.quadraticCurveTo(-9, -15, -5, -8);
  ctx.quadraticCurveTo(-4, -22, 3, -20);
  ctx.quadraticCurveTo(9, -19, 8, -8);
  ctx.quadraticCurveTo(14, -20, 19, -14);
  ctx.quadraticCurveTo(22, -6, 13, 4);
  ctx.lineTo(11, 8);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  // Subtle cel shade
  ctx.fillStyle = 'rgba(180, 195, 225, 0.45)';
  ctx.beginPath();
  ctx.ellipse(3, 2, 8, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Classic 3 knuckle lines
  ctx.lineWidth = 2.6;
  for (const lx of [-5, 0, 5]) {
    ctx.beginPath();
    ctx.moveTo(lx, 7);
    ctx.lineTo(lx, 12);
    ctx.stroke();
  }
  ctx.restore();
}

function drawDizzyStar(ctx, x, y, r, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.strokeStyle = '#120a14';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? r : r * 0.4;
    const ang = (i / 8) * Math.PI * 2;
    const px = Math.cos(ang) * rad;
    const py = Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.restore();
}

function finalizeToon(hi) {
  const out = document.createElement('canvas');
  out.width = 144; out.height = 144;
  const octx = out.getContext('2d');
  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = 'high';
  octx.drawImage(hi, 0, 0, 144, 144);
  const id = octx.getImageData(0, 0, 144, 144);
  const d = id.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 130) {
      d[i + 3] = 0;
    } else {
      d[i + 3] = 255;
      // Slight cel posterize for crisp retro sprite look
      d[i] = Math.round(d[i] / 6) * 6;
      d[i + 1] = Math.round(d[i + 1] / 6) * 6;
      d[i + 2] = Math.round(d[i + 2] / 6) * 6;
    }
  }
  octx.putImageData(id, 0, 0);
  return out.toDataURL('image/png');
}

// 1. Chubby Sky-Blue Winged Cartoon Dragon ("プクドラ")
function drawToonDragon(mood) {
  const hi = document.createElement('canvas');
  hi.width = 288; hi.height = 288;
  const ctx = hi.getContext('2d');
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.save();
  if (mood === 'shock') ctx.translate(0, -14);

  // Stubby cartoon bat wings (behind body)
  const wingSpread = mood === 'shock' ? 0.25 : mood === 'smug' ? -0.1 : 0;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(144 + side * 46, 152);
    ctx.scale(side, 1);
    ctx.rotate(wingSpread);
    ctx.fillStyle = '#337fd1';
    ctx.strokeStyle = '#120a14';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(0, 10);
    ctx.quadraticCurveTo(34, -44, 68, -28);
    ctx.quadraticCurveTo(54, -8, 60, 10);
    ctx.quadraticCurveTo(40, 2, 34, 22);
    ctx.quadraticCurveTo(18, 12, 0, 32);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    // Pinkish inner wing membrane
    ctx.fillStyle = '#ff98b5';
    ctx.beginPath();
    ctx.moveTo(6, 10);
    ctx.quadraticCurveTo(32, -26, 52, -16);
    ctx.quadraticCurveTo(36, -2, 26, 16);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  // Curled tail on left
  ctx.fillStyle = '#48a4ff';
  ctx.strokeStyle = '#120a14';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(96, 224);
  ctx.quadraticCurveTo(48, 226, 54, 186);
  ctx.quadraticCurveTo(64, 174, 74, 188);
  ctx.quadraticCurveTo(72, 204, 98, 202);
  ctx.closePath();
  ctx.fill(); ctx.stroke();

  // Chubby pear body
  const bodyGrad = ctx.createRadialGradient(130, 168, 16, 144, 192, 86);
  bodyGrad.addColorStop(0, '#7cc6ff');
  bodyGrad.addColorStop(0.7, '#439aff');
  bodyGrad.addColorStop(1, '#2669c7');
  ctx.fillStyle = bodyGrad;
  ctx.strokeStyle = '#120a14';
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.ellipse(144, 194, 62, 68, 0, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();

  // Cream belly stripes
  ctx.fillStyle = '#fff5cc';
  ctx.beginPath();
  ctx.ellipse(144, 206, 38, 46, 0, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();
  ctx.lineWidth = 3.5;
  for (const sy of [190, 208, 226]) {
    ctx.beginPath();
    ctx.moveTo(114, sy);
    ctx.quadraticCurveTo(144, sy + 7, 174, sy);
    ctx.stroke();
  }

  // Cute round head
  const headGrad = ctx.createRadialGradient(132, 92, 14, 144, 114, 66);
  headGrad.addColorStop(0, '#8dd0ff');
  headGrad.addColorStop(0.7, '#439aff');
  headGrad.addColorStop(1, '#296ec9');
  ctx.fillStyle = headGrad;
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.ellipse(144, 118, 56, 50, 0, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();

  // Yellow crest horns
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#ffe052';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(144 + side * 24, 76);
    ctx.quadraticCurveTo(144 + side * 44, 42, 144 + side * 26, 34);
    ctx.quadraticCurveTo(144 + side * 12, 46, 144 + side * 8, 72);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  }

  // Oversized round cartoon cheeks / snout
  ctx.fillStyle = '#62b3ff';
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  ctx.ellipse(144, 138, 46, 26, 0, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();

  // Glossy specular sheen on forehead
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.beginPath();
  ctx.ellipse(122, 86, 14, 7, -0.45, 0, Math.PI * 2);
  ctx.fill();

  // Mouth / Grin
  if (mood === 'shock') {
    // Gaping panic jaw + trembling tongue
    ctx.fillStyle = '#2d0b18';
    ctx.strokeStyle = '#120a14';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(144, 146, 30, 26, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ff6b8b';
    ctx.beginPath();
    ctx.ellipse(144, 158, 18, 10, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    // Upper buck teeth
    ctx.fillStyle = '#fffdf5';
    ctx.fillRect(132, 121, 10, 9);
    ctx.fillRect(145, 121, 10, 9);
    ctx.strokeRect(132, 121, 10, 9);
    ctx.strokeRect(145, 121, 10, 9);
  } else if (mood === 'smug') {
    // Sly lopsided cartoon smirk
    ctx.strokeStyle = '#120a14';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(116, 140);
    ctx.quadraticCurveTo(148, 156, 178, 132);
    ctx.stroke();
    // Single sly fang tooth
    ctx.fillStyle = '#fffdf5';
    ctx.beginPath();
    ctx.moveTo(160, 142); ctx.lineTo(168, 140); ctx.lineTo(165, 151); ctx.closePath();
    ctx.fill(); ctx.stroke();
  } else {
    // Goofy wide buck-toothed grin
    ctx.fillStyle = '#3d1020';
    ctx.strokeStyle = '#120a14';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(112, 134);
    ctx.quadraticCurveTo(144, 168, 176, 134);
    ctx.quadraticCurveTo(144, 142, 112, 134);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fffdf5';
    ctx.fillRect(136, 138, 8, 9);
    ctx.fillRect(145, 138, 8, 9);
    ctx.strokeRect(136, 138, 8, 9);
    ctx.strokeRect(145, 138, 8, 9);
  }

  // Huge expressive pie-cut cartoon eyes
  drawPieEye(ctx, 122, 106, 20, 24, mood, 4, 2);
  drawPieEye(ctx, 166, 106, 20, 24, mood, -2, 2);

  // Nostrils
  ctx.fillStyle = '#120a14';
  ctx.beginPath(); ctx.arc(134, 129, 3, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(154, 129, 3, 0, Math.PI * 2); ctx.fill();

  // White cartoon glove hands
  drawWhiteGlove(ctx, mood === 'shock' ? 76 : 86, mood === 'shock' ? 148 : 186, mood === 'smug' ? -0.35 : 0.25, 0.92);
  drawWhiteGlove(ctx, mood === 'shock' ? 212 : 202, mood === 'shock' ? 148 : 186, mood === 'smug' ? 0.5 : -0.25, 0.92);

  if (mood === 'shock') {
    drawDizzyStar(ctx, 84, 52, 13, '#ffe44d');
    drawDizzyStar(ctx, 212, 58, 11, '#ff7ab8');
  }
  ctx.restore();
  return finalizeToon(hi);
}

// 2. Bouncy Violet & Gold Jack-in-the-Box Cartoon Imp ("ピエロン")
function drawToonJester(mood) {
  const hi = document.createElement('canvas');
  hi.width = 288; hi.height = 288;
  const ctx = hi.getContext('2d');
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Polka-dot jack-in-the-box at bottom
  ctx.fillStyle = '#ff4b7a';
  ctx.strokeStyle = '#120a14';
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.roundRect(78, 202, 132, 72, 10);
  ctx.fill(); ctx.stroke();
  // Yellow polka dots
  ctx.fillStyle = '#ffe052';
  for (const [dx, dy, r] of [[104, 224, 9], [144, 250, 10], [182, 224, 8], [108, 258, 7], [182, 256, 7]]) {
    ctx.beginPath(); ctx.arc(dx, dy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  // Open hinged lid behind box
  ctx.fillStyle = '#ff7297';
  ctx.beginPath();
  ctx.moveTo(78, 202); ctx.lineTo(54, 174); ctx.lineTo(186, 174); ctx.lineTo(210, 202);
  ctx.closePath();
  ctx.fill(); ctx.stroke();

  // Coiled spring neck
  const bounceY = mood === 'shock' ? -22 : mood === 'smug' ? -6 : 0;
  ctx.strokeStyle = '#120a14';
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.moveTo(144, 204);
  for (let i = 0; i < 4; i++) {
    const sy = 192 - i * (11 - bounceY * 0.25);
    ctx.lineTo(i % 2 === 0 ? 124 : 164, sy);
  }
  ctx.stroke();
  ctx.strokeStyle = '#d4dbe8';
  ctx.lineWidth = 5;
  ctx.stroke();

  ctx.save();
  ctx.translate(0, bounceY);

  // Scalloped ruffled jester collar
  ctx.fillStyle = '#ffe052';
  ctx.strokeStyle = '#120a14';
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  ctx.moveTo(92, 160);
  ctx.quadraticCurveTo(104, 182, 120, 168);
  ctx.quadraticCurveTo(132, 186, 144, 170);
  ctx.quadraticCurveTo(156, 186, 168, 168);
  ctx.quadraticCurveTo(184, 182, 196, 160);
  ctx.closePath();
  ctx.fill(); ctx.stroke();

  // Twin floppy jester cap horns + golden bells
  const hornColors = ['#8c44ff', '#ffca28'];
  [-1, 1].forEach((side, idx) => {
    ctx.fillStyle = hornColors[idx];
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(144, 86);
    ctx.quadraticCurveTo(144 + side * 42, 22, 144 + side * 90, 68);
    ctx.quadraticCurveTo(144 + side * 66, 80, 144 + side * 48, 114);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    // Golden bell
    ctx.fillStyle = '#ffe45c';
    ctx.beginPath();
    ctx.arc(144 + side * 90, 74, 15, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#120a14';
    ctx.beginPath();
    ctx.arc(144 + side * 90, 78, 4, 0, Math.PI * 2);
    ctx.fill();
  });

  // Violet cartoon head
  const jGrad = ctx.createRadialGradient(132, 102, 12, 144, 126, 58);
  jGrad.addColorStop(0, '#c094ff');
  jGrad.addColorStop(0.75, '#8c4dff');
  jGrad.addColorStop(1, '#5822b8');
  ctx.fillStyle = jGrad;
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.ellipse(144, 128, 52, 46, 0, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();

  // Cream face mask heart
  ctx.fillStyle = '#fff9eb';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(144, 134, 38, 32, 0, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();

  // Eyes
  drawPieEye(ctx, 125, 118, 17, 20, mood, 2, 1);
  drawPieEye(ctx, 163, 118, 17, 20, mood, -2, 1);

  // Little red clown nose
  ctx.fillStyle = '#ff3864';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(144, 133, 9, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(141, 130, 3, 0, Math.PI * 2); ctx.fill();

  // Mouth
  if (mood === 'shock') {
    ctx.fillStyle = '#240814';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.ellipse(144, 155, 22, 16, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ff6b8b';
    ctx.beginPath(); ctx.ellipse(144, 163, 12, 6, 0, 0, Math.PI * 2); ctx.fill();
  } else if (mood === 'smug') {
    ctx.fillStyle = '#120a14';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(118, 146);
    ctx.quadraticCurveTo(148, 166, 174, 140);
    ctx.quadraticCurveTo(146, 154, 118, 146);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  } else {
    ctx.fillStyle = '#1f0b18';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(118, 144);
    ctx.quadraticCurveTo(144, 170, 170, 144);
    ctx.quadraticCurveTo(144, 152, 118, 144);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  }

  // Springing white cartoon gloves
  drawWhiteGlove(ctx, 74, mood === 'shock' ? 124 : 158, -0.5, 0.96);
  drawWhiteGlove(ctx, 214, mood === 'shock' ? 120 : 152, 0.45, 0.96);

  if (mood === 'shock') {
    drawDizzyStar(ctx, 144, 34, 14, '#ffe44d');
  }
  ctx.restore();
  return finalizeToon(hi);
}

// 3. Squat Coral & Mint Single-Eyed Goofy Goblin-Knight ("メダマナイト")
function drawToonCyclops(mood) {
  const hi = document.createElement('canvas');
  hi.width = 288; hi.height = 288;
  const ctx = hi.getContext('2d');
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Tiny wooden toy sword held on left side
  ctx.save();
  ctx.translate(72, 194);
  ctx.rotate(mood === 'shock' ? -0.95 : -0.35);
  ctx.fillStyle = '#e0a954';
  ctx.strokeStyle = '#120a14';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(-8, -76, 16, 72, 6);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#a0602b';
  ctx.fillRect(-20, -10, 40, 12);
  ctx.strokeRect(-20, -10, 40, 12);
  ctx.restore();

  // Stubby mint cartoon body
  const cGrad = ctx.createRadialGradient(132, 186, 14, 144, 210, 74);
  cGrad.addColorStop(0, '#72f0c5');
  cGrad.addColorStop(0.75, '#34c496');
  cGrad.addColorStop(1, '#1d8567');
  ctx.fillStyle = cGrad;
  ctx.strokeStyle = '#120a14';
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.ellipse(144, 214, 58, 52, 0, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();

  // Coral tunic scarf belt
  ctx.fillStyle = '#ff6b6b';
  ctx.beginPath();
  ctx.roundRect(92, 198, 104, 24, 10);
  ctx.fill(); ctx.stroke();
  // Gold belt buckle
  ctx.fillStyle = '#ffe052';
  ctx.fillRect(130, 196, 28, 28);
  ctx.strokeRect(130, 196, 28, 28);

  // Oversized round coral/mint head
  const hGrad = ctx.createRadialGradient(130, 124, 18, 144, 144, 68);
  hGrad.addColorStop(0, '#ff9c8a');
  hGrad.addColorStop(0.7, '#ff6d62');
  hGrad.addColorStop(1, '#cf3e38');
  ctx.fillStyle = hGrad;
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.ellipse(144, 144, 62, 56, 0, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();

  // Expressive single giant eye!
  drawPieEye(ctx, 144, 134, 30, 32, mood, mood === 'smug' ? 6 : 2, 2);

  // Eyebrow / expression lid above single eye
  if (mood === 'smug') {
    ctx.strokeStyle = '#120a14';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(106, 98);
    ctx.quadraticCurveTo(144, 114, 182, 92);
    ctx.stroke();
  } else if (mood === 'shock') {
    ctx.strokeStyle = '#120a14';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(110, 88);
    ctx.quadraticCurveTo(144, 70, 178, 88);
    ctx.stroke();
  }

  // Mouth
  if (mood === 'shock') {
    ctx.fillStyle = '#290814';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(144, 180, 26, 15, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  } else if (mood === 'smug') {
    ctx.strokeStyle = '#120a14';
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.moveTo(116, 176);
    ctx.quadraticCurveTo(148, 190, 176, 170);
    ctx.stroke();
    ctx.fillStyle = '#fffdf5';
    ctx.beginPath(); ctx.moveTo(156, 176); ctx.lineTo(164, 174); ctx.lineTo(160, 186); ctx.closePath();
    ctx.fill(); ctx.stroke();
  } else {
    ctx.fillStyle = '#360c1a';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(114, 172);
    ctx.quadraticCurveTo(144, 196, 174, 172);
    ctx.quadraticCurveTo(144, 178, 114, 172);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fffdf5';
    ctx.beginPath(); ctx.moveTo(126, 174); ctx.lineTo(135, 175); ctx.lineTo(130, 185); ctx.closePath();
    ctx.fill(); ctx.stroke();
  }

  // Crooked oversized tin knight helmet (pops HIGH up on shock!)
  ctx.save();
  ctx.translate(144, mood === 'shock' ? 54 : 88);
  ctx.rotate(mood === 'shock' ? 0.22 : -0.14);
  // Red feather plume on top
  ctx.fillStyle = '#ffe052';
  ctx.strokeStyle = '#120a14';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, -34);
  ctx.quadraticCurveTo(-24, -68, 22, -62);
  ctx.quadraticCurveTo(32, -46, 10, -34);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  // Tin bowl
  const tGrad = ctx.createLinearGradient(-56, -34, 56, 10);
  tGrad.addColorStop(0, '#dbe4f0');
  tGrad.addColorStop(0.5, '#99a8bd');
  tGrad.addColorStop(1, '#647285');
  ctx.fillStyle = tGrad;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.ellipse(0, 0, 62, 34, 0, Math.PI, 0, false);
  ctx.lineTo(70, 8);
  ctx.quadraticCurveTo(0, 22, -70, 8);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  // Specular streak
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.beginPath(); ctx.ellipse(-26, -14, 14, 6, -0.45, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // White glove hands
  drawWhiteGlove(ctx, 76, 188, -0.25, 0.9);
  drawWhiteGlove(ctx, 212, mood === 'smug' ? 168 : 196, 0.35, 0.9);

  if (mood === 'shock') {
    drawDizzyStar(ctx, 82, 68, 12, '#ffe44d');
  }
  ctx.restore();
  return finalizeToon(hi);
}

window.renderToonSprite = (kind, mood) => {
  if (kind === 'dragon') return drawToonDragon(mood);
  if (kind === 'jester') return drawToonJester(mood);
  return drawToonCyclops(mood);
};

window.renderKainDaytimeShop = async (baseDataUri) => {
  // 2x supersampled 960x720 -> crisp 480x360 bright sunlit daytime interior-only game shop
  // Samples real painterly wood/shelf/game-box textures from SHOP_BG_SRC so left & right match seamlessly!
  const sw = 960, sh = 720;
  const hi = document.createElement('canvas');
  hi.width = sw; hi.height = sh;
  const ctx = hi.getContext('2d');
  ctx.scale(2, 2);

  const img = new Image();
  await new Promise((res, rej) => {
    img.onload = res;
    img.onerror = rej;
    img.src = baseDataUri;
  });

  // Prepare a relit full-resolution copy of SHOP_BG_SRC to sample matching painterly shelves from
  const relit = document.createElement('canvas');
  relit.width = sw; relit.height = sh;
  const rctx = relit.getContext('2d');
  rctx.drawImage(img, 0, 0, sw, sh);

  const smooth = (edge0, edge1, x) => {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  };

  const baseData = rctx.getImageData(0, 0, sw, sh);
  const bd = baseData.data;
  for (let py = 0; py < sh; py++) {
    const y = py / 2;
    // Smooth feathered weights (zero hard horizontal/vertical seams!)
    const ceilW = 1 - smooth(68, 128, y);
    const backY = smooth(84, 126, y) * (1 - smooth(212, 256, y));
    for (let px = 0; px < sw; px++) {
      const x = px / 2;
      const i = (py * sw + px) * 4;
      let r = bd[i], g = bd[i + 1], b = bd[i + 2];

      const backX = smooth(146, 186, x) * (1 - smooth(310, 350, x));
      const backW = backX * backY;

      // Soft warm daytime lift curve: keeps dark ink crisp while opening shadows into cheerful honey daylight
      const lum = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
      const gamma = 0.66 - ceilW * 0.08 + backW * 0.11;
      const liftMul = Math.pow(Math.max(0.008, lum), gamma) / Math.max(0.008, lum);
      const liftBlend = 0.72 + ceilW * 0.16 - backW * 0.10;

      let nr = r * liftMul * 1.04 + 14 + ceilW * 22;
      let ng = g * liftMul * 1.01 + 12 + ceilW * 20;
      let nb = b * liftMul * 0.94 + 6 + ceilW * 15;

      r = r * (1 - liftBlend) + nr * liftBlend;
      g = g * (1 - liftBlend) + ng * liftBlend;
      b = b * (1 - liftBlend) + nb * liftBlend;

      // Gentle saturation boost for colorful boxes/posters
      const avg = (r + g + b) / 3;
      const sat = 1.15 - backW * 0.08;
      r = avg + (r - avg) * sat;
      g = avg + (g - avg) * sat;
      b = avg + (b - avg) * sat;

      // Subtle dip directly behind Kain's spiky white hair so silhouette stays crisp
      const hairDip = 1 - backW * 0.14;
      bd[i] = Math.max(0, Math.min(255, Math.round(r * hairDip)));
      bd[i + 1] = Math.max(0, Math.min(255, Math.round(g * hairDip)));
      bd[i + 2] = Math.max(0, Math.min(255, Math.round(b * hairDip)));
    }
  }
  rctx.putImageData(baseData, 0, 0);

  // Draw smoothly relit base
  ctx.drawImage(relit, 0, 0, 480, 360);

  const INK = '#2a1a10';
  function box(x, y, w, h, fill, stroke = INK, lw = 0.9) {
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w, h);
    if (stroke && lw > 0) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw;
      ctx.strokeRect(x + lw * 0.5, y + lw * 0.5, w - lw, h - lw);
    }
  }
  function poly(pts, fill, stroke = INK, lw = 0.9) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke && lw > 0) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw;
      ctx.stroke();
    }
  }
  function drawTexQuadSlice(srcCanvas, sx, sy, swBox, shBox, dstX, dstYTop0, dstYBot0, dstW, dstYTop1, dstYBot1, flipX = false, tint = null) {
    // Column-by-column perspective texture mapping for exact 1-point interior wall matching!
    const steps = Math.max(24, Math.round(dstW * 2));
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      const tNext = (k + 1) / steps;
      const st = flipX ? (1 - tNext) : t;
      const cx = sx + st * swBox;
      const cw = Math.max(1, swBox / steps + 0.5);
      const dx = dstX + t * dstW;
      const dy0 = dstYTop0 + (dstYTop1 - dstYTop0) * t;
      const dy1 = dstYBot0 + (dstYBot1 - dstYBot0) * t;
      ctx.drawImage(srcCanvas, cx, sy, cw, shBox, dx, dy0, dstW / steps + 0.5, dy1 - dy0);
    }
    if (tint) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(dstX, dstYTop0);
      ctx.lineTo(dstX + dstW, dstYTop1);
      ctx.lineTo(dstX + dstW, dstYBot1);
      ctx.lineTo(dstX, dstYBot0);
      ctx.closePath();
      ctx.fillStyle = tint;
      ctx.fill();
      ctx.restore();
    }
  }

  // Soft sunlit plaster ceiling glow between wooden ceiling beams
  poly([[0, 0], [160, 0], [148, 44], [0, 30]], 'rgba(255, 248, 224, 0.14)', null, 0);
  poly([[178, 0], [340, 0], [326, 48], [168, 48]], 'rgba(255, 248, 224, 0.10)', null, 0);
  poly([[360, 0], [480, 0], [480, 44], [348, 48]], 'rgba(255, 248, 224, 0.14)', null, 0);

  // 2. Replace left exterior glass door (x=0..146, y=22..326) with MATCHING painterly interior shelves + noren doorway!
  // Base warm wood wall backing sampled from the relit back wall wood texture
  drawTexQuadSlice(relit, 232*2, 130*2, 92*2, 120*2, 0, 22, 326, 146, 36, 292, false, 'rgba(62, 36, 16, 0.22)');
  // Matching sunlit ceiling plaster header connecting cleanly to original wall
  drawTexQuadSlice(relit, 368*2, 0, 88*2, 34*2, 0, 0, 30, 148, 0, 48, true, 'rgba(255, 244, 212, 0.18)');
  // Diagonal cornice wooden beam matching original right ceiling beam
  drawTexQuadSlice(relit, 362*2, 30*2, 118*2, 24*2, 0, 22, 46, 148, 42, 60, true, 'rgba(42, 22, 8, 0.14)');

  // --- Cozy narrow back-room doorway (x=108..136) with real wood texture & split forest-green noren ---
  drawTexQuadSlice(relit, 248*2, 130*2, 28*2, 120*2, 108, 48, 284, 28, 52, 282, false, 'rgba(34, 20, 10, 0.56)');
  drawTexQuadSlice(relit, 238*2, 130*2, 34*2, 30*2, 108, 48, 74, 28, 52, 74, false, 'rgba(20, 12, 6, 0.14)');
  // Faint sunlit hallway steps receding behind doorway
  for (let sy = 150; sy < 236; sy += 10) {
    ctx.fillStyle = 'rgba(130, 96, 62, 0.34)';
    ctx.fillRect(112, sy, 20, 4);
    ctx.fillStyle = 'rgba(255, 232, 178, 0.22)';
    ctx.fillRect(112, sy, 20, 1);
  }
  const hallGlow = ctx.createLinearGradient(111, 108, 111, 152);
  hallGlow.addColorStop(0, 'rgba(255, 228, 160, 0.30)');
  hallGlow.addColorStop(1, 'rgba(255, 228, 160, 0)');
  ctx.fillStyle = hallGlow;
  ctx.fillRect(111, 108, 22, 44);
  // Textured door jamb frame
  ctx.strokeStyle = 'rgba(30, 16, 8, 0.72)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(108.5, 72.5, 27, 208);

  // Split retro forest-green cloth noren (shaded & textured like real fabric)
  box(108, 74, 28, 2.5, '#a87d4a', INK, 0.6);
  const norenL = ctx.createLinearGradient(110, 77, 122, 116);
  norenL.addColorStop(0, '#2c6d4d');
  norenL.addColorStop(0.5, '#255c41');
  norenL.addColorStop(1, '#1b4530');
  const norenR = ctx.createLinearGradient(123, 77, 134, 116);
  norenR.addColorStop(0, '#266044');
  norenR.addColorStop(0.5, '#205239');
  norenR.addColorStop(1, '#163a28');
  poly([[110, 77], [121.5, 77], [121.5, 116], [110, 117]], norenL, '#142b1f', 0.7);
  poly([[122.5, 77], [134, 77], [134, 115], [122.5, 116]], norenR, '#142b1f', 0.7);
  // Fabric fold highlights & original cream geometric turtle-shell crest
  ctx.fillStyle = 'rgba(130, 210, 165, 0.22)';
  ctx.fillRect(112, 78, 2, 37);
  ctx.fillRect(124.5, 78, 2, 36);
  ctx.fillStyle = 'rgba(242, 232, 198, 0.85)';
  ctx.fillRect(116, 94, 5, 1.5); ctx.fillRect(117, 96, 4, 4);
  ctx.fillRect(123, 94, 5, 1.5); ctx.fillRect(123, 96, 4, 4);
  ctx.fillStyle = '#205239';
  ctx.fillRect(118.2, 97, 1.4, 2); ctx.fillRect(124.2, 97, 1.4, 2);

  // --- PAINTERLY GRAFTED FLOOR-TO-CEILING GAME SHELVES (x=0..108) ---
  // Upper-to-middle shelves: mirrored right wall painterly binders, chess, & colorful board games!
  drawTexQuadSlice(relit, 392*2, 46*2, 88*2, 146*2, 0, 34, 214, 108, 60, 206, true, null);
  // Lower bay: grafted painterly left-back shelf game boxes & tins (cleanly below chess row)
  drawTexQuadSlice(relit, 174*2, 118*2, 48*2, 134*2, 0, 216, 316, 72, 208, 286, true, 'rgba(32, 18, 10, 0.14)');
  // Hanging foil card booster pack rack right next to the noren doorway (authentic shop density!)
  drawTexQuadSlice(relit, 146*2, 128*2, 30*2, 122*2, 70, 142, 294, 38, 148, 284, false, null);

  // Blend subtle retro-green cabinet cornice & warm AO shadows so shelves feel built into the room
  poly([[0, 32], [108, 56], [108, 62], [0, 38]], '#2e6347', '#1a2e22', 0.8);
  poly([[0, 32], [108, 56], [108, 58], [0, 34]], '#50946d', null, 0);
  // Corner shelf side molding framing the shelves tightly against the noren doorway
  poly([[106, 56], [110, 56], [110, 284], [106, 286]], '#6b492c', '#23160d', 0.7);
  // Soft inner ambient shadow along left top edge & floor fade
  const leftTopAo = ctx.createLinearGradient(0, 38, 0, 74);
  leftTopAo.addColorStop(0, 'rgba(28, 18, 10, 0.34)');
  leftTopAo.addColorStop(1, 'rgba(28, 18, 10, 0)');
  ctx.fillStyle = leftTopAo;
  ctx.fillRect(0, 38, 108, 36);
  // Subtle handcrafted yellow/crimson handwritten price POP tags tucked on the painterly shelf edge
  poly([[18, 132], [30, 134], [29, 145], [17, 143]], '#ffe868', '#a82c24', 0.8);
  ctx.fillStyle = '#9e261f'; ctx.fillRect(20, 136, 7, 1.4); ctx.fillRect(21, 139, 5, 1.4);
  poly([[50, 168], [61, 170], [60, 179], [49, 177]], '#e8523e', '#fff2c8', 0.75);
  ctx.fillStyle = '#fff5d4'; ctx.fillRect(52, 172, 6, 1.3);

  // Structural wooden corner pillar (x=135..148) textured directly from relit vertical wood post!
  drawTexQuadSlice(relit, 135*2, 36*2, 13*2, 240*2, 135, 36, 288, 13, 36, 288, false, 'rgba(255, 224, 172, 0.14)');
  ctx.strokeStyle = 'rgba(32, 18, 10, 0.65)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(135.5, 36); ctx.lineTo(135.5, 288);
  ctx.moveTo(147.5, 36); ctx.lineTo(147.5, 288);
  ctx.stroke();

  // Gentle vertical seam feathering around x=148 (joins new left wall seamlessly to original room)
  const seamGrad = ctx.createLinearGradient(142, 0, 158, 0);
  seamGrad.addColorStop(0, 'rgba(42, 24, 12, 0.14)');
  seamGrad.addColorStop(0.45, 'rgba(255, 232, 188, 0.10)');
  seamGrad.addColorStop(1, 'rgba(255, 232, 188, 0)');
  ctx.fillStyle = seamGrad;
  ctx.fillRect(142, 36, 16, 250);

  // 3. Tint existing painterly hanging lamp shade into retro forest-green enamel (preserves original painterly shading!)
  const lampPatch = ctx.getImageData(266*2, 62*2, 62*2, 30*2);
  const lp = lampPatch.data;
  for (let py = 0; py < 30*2; py++) {
    const ly = 62 + py / 2;
    for (let px = 0; px < 62*2; px++) {
      const lx = 266 + px / 2;
      const dx = (lx - 296) / ((ly - 60) * 0.85 + 6);
      if (ly < 65 || ly > 87 || Math.abs(dx) > 1.05) continue;
      const i = (py * 62*2 + px) * 4;
      const lum = (lp[i] * 0.299 + lp[i + 1] * 0.587 + lp[i + 2] * 0.114) / 255;
      // Map lamp glass shade smoothly to retro deep-emerald enamel while keeping painterly rim highlights
      const tr = 28 + lum * 78;
      const tg = 86 + lum * 124;
      const tb = 58 + lum * 84;
      lp[i] = Math.round(lp[i] * 0.18 + tr * 0.82);
      lp[i + 1] = Math.round(lp[i + 1] * 0.18 + tg * 0.82);
      lp[i + 2] = Math.round(lp[i + 2] * 0.18 + tb * 0.82);
    }
  }
  ctx.putImageData(lampPatch, 266*2, 62*2);
  // Subtle cream rim glint along enamel shade edge
  ctx.strokeStyle = 'rgba(220, 248, 224, 0.45)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(271, 86.5); ctx.lineTo(321, 86.5);
  ctx.stroke();
  // Soft warm daytime glow cone under shade
  const lampCone = ctx.createLinearGradient(296, 88, 296, 198);
  lampCone.addColorStop(0, 'rgba(255, 248, 206, 0.18)');
  lampCone.addColorStop(1, 'rgba(255, 248, 206, 0)');
  ctx.fillStyle = lampCone;
  ctx.beginPath();
  ctx.moveTo(270, 88); ctx.lineTo(322, 88); ctx.lineTo(358, 208); ctx.lineTo(234, 208);
  ctx.closePath(); ctx.fill();

  // 4. Tasteful muted vintage shop bunting along ceiling beam (softly shaded, clear of top-right 設定 button)
  ctx.strokeStyle = 'rgba(72, 46, 26, 0.75)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(148, 43); ctx.quadraticCurveTo(222, 56, 288, 46);
  ctx.moveTo(304, 46); ctx.quadraticCurveTo(360, 58, 412, 48);
  ctx.stroke();
  const flagCols = ['#bd5242', '#d4aa48', '#3c7a58', '#42709e', '#cc7a3c', '#9e4c6b'];
  const drawFlagRow = (x0, y0, x1, y1, cx, cy, count, sIdx) => {
    for (let k = 0; k < count; k++) {
      const t = (k + 0.5) / count;
      const it = 1 - t;
      const fx = it * it * x0 + 2 * it * t * cx + t * t * x1;
      const fy = it * it * y0 + 2 * it * t * cy + t * t * y1;
      const col = flagCols[(k + sIdx) % flagCols.length];
      poly([[fx - 4.0, fy], [fx + 4.0, fy], [fx, fy + 9.5]], col, 'rgba(42, 26, 16, 0.65)', 0.6);
      poly([[fx - 3.2, fy + 0.8], [fx + 0.6, fy + 0.8], [fx, fy + 7.5]], 'rgba(255, 248, 224, 0.16)', null, 0);
    }
  };
  drawFlagRow(148, 43, 288, 46, 222, 56, 9, 0);
  drawFlagRow(304, 46, 412, 48, 360, 58, 7, 2);

  // 5. Replace old lower-right floor showcase (x=332..480, y=184..316) using MATCHING painterly shelf textures
  //    so there is NO double-showcase collision and ZERO flat vector rectangles behind Kain's register!
  drawTexQuadSlice(relit, 232*2, 130*2, 72*2, 110*2, 336, 192, 314, 144, 186, 326, false, 'rgba(34, 20, 10, 0.28)');
  drawTexQuadSlice(relit, 174*2, 126*2, 48*2, 118*2, 342, 194, 286, 136, 190, 294, false, 'rgba(36, 22, 10, 0.10)');
  // Rich wood-grain counter lip separating shelf bay top from wall
  drawTexQuadSlice(relit, 178*2, 248*2, 90*2, 14*2, 332, 182, 194, 148, 176, 188, false, 'rgba(255, 224, 174, 0.10)');
  ctx.strokeStyle = 'rgba(42, 24, 12, 0.72)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(332, 182); ctx.lineTo(480, 176);
  ctx.moveTo(332, 194); ctx.lineTo(480, 188);
  ctx.stroke();
  // Soft painterly top-shelf cast shadow
  const rShad = ctx.createLinearGradient(0, 194, 0, 214);
  rShad.addColorStop(0, 'rgba(28, 16, 8, 0.34)');
  rShad.addColorStop(1, 'rgba(28, 16, 8, 0)');
  ctx.fillStyle = rShad;
  ctx.fillRect(334, 194, 146, 20);

  // 6. Keep original painterly clock dial bright & legible (centered at x=339, y=122)
  ctx.beginPath();
  ctx.arc(339, 122, 12.2, 0, Math.PI * 2);
  ctx.fillStyle = '#fbf4df';
  ctx.fill();
  ctx.strokeStyle = 'rgba(72, 46, 24, 0.85)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = '#2a1a10';
  for (let h = 0; h < 12; h++) {
    const a = (h / 12) * Math.PI * 2;
    ctx.fillRect(338.4 + Math.cos(a) * 9.5, 121.4 + Math.sin(a) * 9.5, 1.3, 1.3);
  }
  ctx.strokeStyle = '#2a1a10';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(339, 122); ctx.lineTo(344.5, 118.5);
  ctx.moveTo(339, 122); ctx.lineTo(347.5, 122);
  ctx.stroke();

  // 7. Gentle sunlit afternoon window rays streaming diagonally across the shop
  ctx.save();
  const rayGrad = ctx.createLinearGradient(10, 0, 290, 240);
  rayGrad.addColorStop(0, 'rgba(255, 249, 214, 0.22)');
  rayGrad.addColorStop(0.55, 'rgba(255, 244, 198, 0.08)');
  rayGrad.addColorStop(1, 'rgba(255, 244, 198, 0)');
  ctx.fillStyle = rayGrad;
  ctx.beginPath();
  ctx.moveTo(0, 10); ctx.lineTo(120, 0); ctx.lineTo(310, 250); ctx.lineTo(50, 260);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(165, 0); ctx.lineTo(235, 0); ctx.lineTo(395, 230); ctx.lineTo(285, 230);
  ctx.closePath(); ctx.fill();
  ctx.restore();

  // Downsample 960x720 -> crisp 480x360 with subtle Bayer 4x4 ordered dither
  const out = document.createElement('canvas');
  out.width = 480; out.height = 360;
  const octx = out.getContext('2d');
  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = 'high';
  octx.drawImage(hi, 0, 0, 480, 360);
  const od = octx.getImageData(0, 0, 480, 360);
  quantizeBayerDither(od, 480, 360, 8);
  octx.putImageData(od, 0, 0);
  return out.toDataURL('image/png');
};

window.renderKainShowcaseTable = () => {
  // 2x supersampled 960x896 -> crisp 480x448 RGBA glass showcase checkout counter for KAIN
  const sw = 960, sh = 896;
  const hi = document.createElement('canvas');
  hi.width = sw; hi.height = sh;
  const ctx = hi.getContext('2d');
  ctx.scale(2, 2);
  ctx.clearRect(0, 0, 480, 448);

  const INK = '#23160d';
  function box(x, y, w, h, fill, stroke = INK, lw = 1) {
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w, h);
    if (stroke && lw > 0) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw;
      ctx.strokeRect(x + lw * 0.5, y + lw * 0.5, w - lw, h - lw);
    }
  }
  function rrect(x, y, w, h, r, fill, stroke = INK, lw = 1) {
    roundRectPath(ctx, x, y, w, h, r);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke && lw > 0) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  }
  function poly(pts, fill, stroke = INK, lw = 1) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke && lw > 0) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  }

  // 1. Counter frame & honey-oak top rail (y=196..448)
  const frameGrad = ctx.createLinearGradient(0, 196, 0, 448);
  frameGrad.addColorStop(0, '#c89558');
  frameGrad.addColorStop(0.08, '#ad7842');
  frameGrad.addColorStop(0.88, '#966534');
  frameGrad.addColorStop(1, '#68421e');
  ctx.fillStyle = frameGrad;
  ctx.fillRect(0, 196, 480, 252);

  ctx.fillStyle = 'rgba(54, 30, 12, 0.14)';
  for (let gy = 199; gy < 209; gy += 3) ctx.fillRect(0, gy, 480, 1);
  for (let gy = 409; gy < 447; gy += 4) ctx.fillRect(0, gy, 480, 1);

  ctx.fillStyle = '#0e0905';
  ctx.fillRect(0, 196, 480, 1.5);
  ctx.fillStyle = '#f2ce96';
  ctx.fillRect(0, 197.5, 480, 2);

  // Recessed interior glass viewport polygon
  const GX0 = 15, GX1 = 465;
  const GBX0 = 9, GBX1 = 471;
  const GY0 = 210, GY1 = 404;

  // Brushed silver aluminum inner molding lip
  poly([[GX0 - 4, GY0 - 4], [GX1 + 4, GY0 - 4], [GBX1 + 4, GY1 + 4], [GBX0 - 4, GY1 + 4]], '#adb4bc', INK, 1.2);
  ctx.strokeStyle = '#eef4fa';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(GX0 - 3, GY0 - 3); ctx.lineTo(GX1 + 3, GY0 - 3);
  ctx.moveTo(GBX0 - 3, GY1 + 3); ctx.lineTo(GBX1 + 3, GY1 + 3);
  ctx.stroke();
  const drawBolt = (bx, by) => {
    ctx.beginPath(); ctx.arc(bx, by, 1.6, 0, Math.PI * 2);
    ctx.fillStyle = '#6c737c'; ctx.fill();
    ctx.fillStyle = '#eef4fa'; ctx.fillRect(bx - 0.8, by - 0.8, 1, 1);
  };
  drawBolt(GX0 - 1.5, GY0 - 1.5); drawBolt(GX1 + 1.5, GY0 - 1.5);
  drawBolt(GBX0 - 1.5, GY1 + 1.5); drawBolt(GBX1 + 1.5, GY1 + 1.5);

  // 2. Glass showcase interior (sage-emerald felt display liner)
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(GX0, GY0); ctx.lineTo(GX1, GY0);
  ctx.lineTo(GBX1, GY1); ctx.lineTo(GBX0, GY1);
  ctx.closePath();
  ctx.clip();

  const feltGrad = ctx.createLinearGradient(0, GY0, 0, GY1);
  feltGrad.addColorStop(0, '#3a6857');
  feltGrad.addColorStop(0.18, '#2d5346');
  feltGrad.addColorStop(0.75, '#244238');
  feltGrad.addColorStop(1, '#182e27');
  ctx.fillStyle = feltGrad;
  ctx.fillRect(0, GY0, 480, GY1 - GY0);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
  for (let fy = GY0; fy < GY1; fy += 3) ctx.fillRect(0, fy, 480, 1);
  ctx.fillStyle = 'rgba(8, 20, 16, 0.06)';
  for (let fx = 0; fx < 480; fx += 4) ctx.fillRect(fx, GY0, 1, GY1 - GY0);

  // Internal glass shelf dividers
  ctx.fillStyle = 'rgba(18, 34, 28, 0.45)';
  ctx.fillRect(0, 273, 480, 4);
  ctx.fillRect(0, 345, 480, 4);
  ctx.fillStyle = 'rgba(205, 240, 232, 0.22)';
  ctx.fillRect(0, 272, 480, 1.5);
  ctx.fillRect(0, 344, 480, 1.5);

  const stripGrad = ctx.createLinearGradient(0, GY0, 0, GY0 + 26);
  stripGrad.addColorStop(0, 'rgba(255, 252, 224, 0.34)');
  stripGrad.addColorStop(1, 'rgba(255, 252, 224, 0)');
  ctx.fillStyle = stripGrad;
  ctx.fillRect(0, GY0, 480, 26);

  function drawDisplayCard(cx, cy, w, h, frameCol, artCol, emblemKind, priceTag = null, tilt = 0) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tilt);
    ctx.fillStyle = 'rgba(10, 20, 16, 0.45)';
    ctx.fillRect(-w / 2 + 2.5, -h / 2 + 3, w, h);
    rrect(-w / 2 - 1.5, -h / 2 - 1.5, w + 3, h + 3, 2, 'rgba(220, 245, 255, 0.24)', 'rgba(160, 205, 220, 0.5)', 0.6);
    rrect(-w / 2, -h / 2, w, h, 1.5, frameCol, '#1d140c', 0.8);
    ctx.fillStyle = 'rgba(248, 238, 208, 0.78)';
    ctx.fillRect(-w / 2 + 2.2, -h / 2 + 2.2, w - 4.4, 3.8);
    ctx.fillStyle = artCol;
    ctx.fillRect(-w / 2 + 2.5, -h / 2 + 7.2, w - 5, h * 0.44);
    ctx.strokeStyle = 'rgba(30, 20, 12, 0.5)';
    ctx.lineWidth = 0.6;
    ctx.strokeRect(-w / 2 + 2.5, -h / 2 + 7.2, w - 5, h * 0.44);

    const ay = -h / 2 + 7.2 + h * 0.22;
    ctx.fillStyle = '#f8eab0';
    if (emblemKind === 0) {
      ctx.beginPath(); ctx.arc(0, ay, 4.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = artCol;
      ctx.beginPath(); ctx.arc(2.0, ay - 1.0, 3.4, 0, Math.PI * 2); ctx.fill();
    } else if (emblemKind === 1) {
      poly([[-4, ay - 3], [4, ay - 3], [2, ay + 2], [-2, ay + 2]], '#f2cc5c', null, 0);
      ctx.fillRect(-1, ay + 2, 2, 3);
    } else if (emblemKind === 2) {
      poly([[0, ay - 4.5], [4, ay], [0, ay + 4.5], [-4, ay]], '#9ef0ff', null, 0);
    } else if (emblemKind === 3) {
      poly([[-5, ay - 2], [-1, ay], [0, ay - 4], [1, ay], [5, ay - 2], [2, ay + 3], [-2, ay + 3]], '#ffcf7a', null, 0);
    } else if (emblemKind === 4) {
      ctx.beginPath(); ctx.ellipse(0, ay, 4.5, 3.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#6ce098'; ctx.fill();
      ctx.strokeStyle = '#1f5e38'; ctx.lineWidth = 0.7; ctx.stroke();
    } else if (emblemKind === 5) {
      poly([[-5, ay], [0, ay - 3], [5, ay], [0, ay + 3]], '#f5e27c', null, 0);
      ctx.fillStyle = '#381e4a'; ctx.fillRect(-1.2, ay - 1.2, 2.4, 2.4);
    } else {
      ctx.fillRect(-3, ay - 3.5, 6, 7);
      ctx.fillRect(-4.5, ay - 4.5, 2, 2.5);
      ctx.fillRect(2.5, ay - 4.5, 2, 2.5);
    }

    ctx.fillStyle = 'rgba(242, 232, 206, 0.72)';
    ctx.fillRect(-w / 2 + 2.5, h * 0.08, w - 5, h * 0.34);
    ctx.fillStyle = 'rgba(65, 50, 35, 0.55)';
    ctx.fillRect(-w / 2 + 4.5, h * 0.14, w - 9, 1.3);
    ctx.fillRect(-w / 2 + 4.5, h * 0.21, w - 12, 1.3);
    ctx.fillRect(-w / 2 + 4.5, h * 0.28, w - 10, 1.3);

    poly([[-w / 2 + 2, h / 2], [w / 2 - 8, -h / 2], [w / 2 - 2, -h / 2], [-w / 2 + 8, h / 2]], 'rgba(255, 255, 255, 0.12)', null, 0);

    if (priceTag) {
      ctx.fillStyle = '#f8f0d8';
      ctx.fillRect(-w / 2 + 3, h / 2 - 1, 18, 7.5);
      ctx.strokeStyle = '#b84232';
      ctx.lineWidth = 0.6;
      ctx.strokeRect(-w / 2 + 3, h / 2 - 1, 18, 7.5);
      ctx.fillStyle = '#382214';
      ctx.font = 'bold 4.8px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(priceTag, -w / 2 + 12, h / 2 + 3);
    }
    ctx.restore();
  }

  // Row 1: Rare sleeved collector cards on stands (cleanly clear of back-left rubber coin tray!)
  // Under the back-left coin tray edge (x=22..98, y=232..266): small neat flat sleeve box + dice pouch
  rrect(24, 238, 42, 26, 2.5, '#7c342c', INK, 0.8);
  ctx.fillStyle = '#e8c468'; ctx.fillRect(28, 244, 34, 3);
  ctx.fillStyle = 'rgba(255, 246, 214, 0.45)'; ctx.fillRect(28, 250, 24, 2);
  rrect(70, 242, 28, 22, 5, '#543c2a', INK, 0.8);
  ctx.fillStyle = '#d4a64a'; ctx.fillRect(74, 246, 20, 2);

  const row1Cards = [
    [122, 241, '#6e7e92', '#265c52', 4, '¥2500', -0.02],
    [166, 241, '#a87848', '#422c6a', 5, '¥800', 0.03],
    [212, 241, '#c4a04a', '#264878', 2, null, -0.01],
    [258, 241, '#b88c42', '#7a2a38', 1, null, 0.02],
    [304, 241, '#b8683a', '#5c2a42', 3, null, -0.02],
    [350, 241, '#8e7850', '#2a586a', 6, '¥980', 0.02],
    [396, 241, '#b89444', '#6b2c2c', 3, '¥1500', -0.01],
    [440, 241, '#706090', '#224468', 0, '¥3000', 0.03],
  ];
  for (const [cx, cy, fc, ac, em, tag, tilt] of row1Cards) {
    drawDisplayCard(cx, cy, 28, 38, fc, ac, em, tag, tilt);
  }

  // Row 2 Left: RPG Dice tray & booster pack
  rrect(24, 282, 92, 54, 3, '#6e4728', INK, 0.9);
  rrect(28, 286, 84, 46, 2, '#3d2817', null, 0);
  rrect(32, 290, 26, 38, 1.5, '#3468a2', INK, 0.7);
  ctx.fillStyle = '#f2cc58'; ctx.fillRect(35, 296, 20, 4);
  ctx.fillStyle = '#7cb8f0'; ctx.fillRect(36, 303, 18, 16);
  const dice = [
    [68, 296, '#d94848', '#ff9890'],
    [82, 298, '#3682cc', '#88c8ff'],
    [98, 296, '#e6b834', '#fff098'],
    [72, 314, '#369c68', '#8ce0b0'],
    [88, 316, '#8e4cb0', '#cf98eb'],
    [102, 313, '#e87838', '#ffba8a'],
    [65, 326, '#e6e0cc', '#ffffff'],
  ];
  for (const [dx, dy, col, hi] of dice) {
    poly([[dx, dy - 6], [dx + 5.5, dy - 2], [dx + 4, dy + 4.5], [dx - 4, dy + 4.5], [dx - 5.5, dy - 2]], col, INK, 0.65);
    poly([[dx, dy - 5], [dx + 4, dy - 1.5], [dx, dy + 1], [dx - 3.5, dy - 1.5]], hi, null, 0);
    ctx.fillStyle = '#fff'; ctx.fillRect(dx - 0.8, dy - 0.8, 1.5, 1.5);
  }

  // Row 2 Center: Muted singles grid beneath medallion bank
  const cList = [150, 186, 222, 258, 294, 330];
  for (let idx = 0; idx < cList.length; idx++) {
    drawDisplayCard(cList[idx], 310, 26, 35, idx % 2 === 0 ? '#9c7840' : '#7a6850', ['#2e4a6a', '#5a2d3a', '#2c5442', '#4a3662', '#6a4628', '#305468'][idx], idx % 7, null, 0);
  }

  // Row 2 Right: Antique carved puzzle box + chess pieces
  rrect(360, 282, 92, 54, 3, '#5c3c22', INK, 0.9);
  rrect(364, 286, 84, 46, 2, '#352214', null, 0);
  poly([[372, 300], [404, 296], [412, 306], [412, 326], [376, 328], [370, 318]], '#b6833c', INK, 0.9);
  poly([[372, 300], [404, 296], [412, 306], [378, 308]], '#dfb062', INK, 0.6);
  ctx.fillStyle = '#6e4214'; ctx.fillRect(386, 312, 16, 10);
  ctx.fillStyle = '#ffe588'; ctx.fillRect(390, 315, 8, 4);
  const drawChessPawn = (px, py, fill) => {
    poly([[px - 5, py + 12], [px + 5, py + 12], [px + 3, py + 2], [px - 3, py + 2]], fill, INK, 0.7);
    ctx.beginPath(); ctx.arc(px, py - 1, 3.8, 0, Math.PI * 2);
    ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 0.7; ctx.stroke();
  };
  drawChessPawn(426, 308, '#e8d4ac');
  drawChessPawn(440, 312, '#6c482e');
  box(380, 324, 22, 7.5, '#f8f0d8', '#b84232', 0.6);
  ctx.fillStyle = '#382214'; ctx.font = 'bold 4.8px monospace'; ctx.textAlign = 'center'; ctx.fillText('¥4800', 391, 329.5);

  // Row 3: Deck boxes & game tins
  const frontItems = [
    [32, 356, 38, 34, '#2d6296'],
    [80, 358, 32, 32, '#c84b3a'],
    [122, 360, 34, 30, '#347a54'],
    [168, 360, 32, 30, '#d19a34'],
    [212, 360, 36, 30, '#6a488a'],
    [262, 360, 34, 30, '#3c6e8a'],
    [308, 360, 34, 30, '#b86238'],
    [354, 358, 36, 32, '#3a7a62'],
    [402, 356, 44, 34, '#a63e4a'],
  ];
  for (const [fx, fy, fw, fh, fcol] of frontItems) {
    rrect(fx, fy, fw, fh, 2, fcol, INK, 0.8);
    ctx.fillStyle = 'rgba(255, 246, 214, 0.25)';
    ctx.fillRect(fx + 2, fy + 2, fw - 4, 6);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.fillRect(fx + 5, fy + 14, fw - 10, 3);
  }

  // Soft muting veil so items sit unmistakably under glass & coins stay super legible
  ctx.fillStyle = 'rgba(22, 42, 36, 0.28)';
  ctx.fillRect(0, GY0, 480, GY1 - GY0);

  // Deep recessed shadows under rails
  const topShad = ctx.createLinearGradient(0, GY0, 0, GY0 + 18);
  topShad.addColorStop(0, 'rgba(8, 16, 12, 0.56)');
  topShad.addColorStop(1, 'rgba(8, 16, 12, 0)');
  ctx.fillStyle = topShad;
  ctx.fillRect(0, GY0, 480, 18);
  const leftShad = ctx.createLinearGradient(GX0, 0, GX0 + 16, 0);
  leftShad.addColorStop(0, 'rgba(8, 16, 12, 0.40)');
  leftShad.addColorStop(1, 'rgba(8, 16, 12, 0)');
  ctx.fillStyle = leftShad;
  ctx.fillRect(GX0, GY0, 16, GY1 - GY0);
  const rightShad = ctx.createLinearGradient(GX1 - 16, 0, GX1, 0);
  rightShad.addColorStop(0, 'rgba(8, 16, 12, 0)');
  rightShad.addColorStop(1, 'rgba(8, 16, 12, 0.40)');
  ctx.fillStyle = rightShad;
  ctx.fillRect(GX1 - 16, GY0, 16, GY1 - GY0);

  // 3. Plate-glass daytime tint & diagonal reflection streaks
  ctx.fillStyle = 'rgba(220, 246, 255, 0.11)';
  ctx.fillRect(0, GY0, 480, GY1 - GY0);
  poly([[58, GY0], [134, GY0], [52, GY1], [-24, GY1]], 'rgba(255, 255, 255, 0.14)', null, 0);
  poly([[156, GY0], [176, GY0], [96, GY1], [76, GY1]], 'rgba(255, 255, 244, 0.09)', null, 0);
  poly([[368, GY0], [412, GY0], [344, GY1], [300, GY1]], 'rgba(235, 250, 255, 0.07)', null, 0);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(GX0 + 1, GY0 + 1); ctx.lineTo(GX1 - 1, GY0 + 1);
  ctx.stroke();

  ctx.restore();

  // Front wooden checkout lip housing action buttons (y=406..448) with wood grain texture
  const frontLip = ctx.createLinearGradient(0, 405, 0, 448);
  frontLip.addColorStop(0, '#c8965c');
  frontLip.addColorStop(0.18, '#a06e3b');
  frontLip.addColorStop(1, '#5c3b1c');
  ctx.fillStyle = frontLip;
  ctx.fillRect(0, 406, 480, 42);
  ctx.fillStyle = 'rgba(48, 26, 10, 0.14)';
  for (let wy = 410; wy < 444; wy += 4) {
    ctx.fillRect(0, wy, 480, 1);
  }
  ctx.fillStyle = 'rgba(255, 232, 186, 0.10)';
  ctx.fillRect(28, 412, 140, 1);
  ctx.fillRect(290, 434, 150, 1);
  ctx.fillStyle = '#f2cf94';
  ctx.fillRect(0, 406, 480, 2);
  ctx.fillStyle = '#23160d';
  ctx.fillRect(0, 446, 480, 2);
  for (const rx of [12, 468]) {
    ctx.beginPath(); ctx.arc(rx, 426, 2.8, 0, Math.PI * 2);
    ctx.fillStyle = '#8c6838'; ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 0.8; ctx.stroke();
    ctx.fillStyle = '#ffe8a0'; ctx.fillRect(rx - 1, 425, 1.5, 1.5);
  }

  // 4. Counter-top checkout props (strictly inside safe left/right margins)
  // Back-Left: Retro green rubber coin tray + sealed card packs + brass service bell
  rrect(16, 204, 86, 30, 5.5, 'rgba(20, 12, 6, 0.36)', null, 0);
  rrect(14, 199, 86, 30, 5.5, '#2e6e50', INK, 1.2);
  rrect(18, 202, 78, 23, 3.5, '#245840', '#4f9c76', 1.0);
  ctx.fillStyle = '#387e5c';
  for (let ny = 205; ny <= 221; ny += 4) {
    for (let nx = 23; nx <= 89; nx += 5) ctx.fillRect(nx, ny, 2, 2);
  }
  ctx.fillStyle = 'rgba(220, 255, 232, 0.25)';
  ctx.fillRect(19, 200.5, 76, 1.5);

  poly([[58, 196], [85, 187], [90, 196], [63, 203]], '#cc4238', INK, 0.9);
  ctx.fillStyle = '#f8d264'; ctx.fillRect(65, 192, 17, 3);
  poly([[55, 193], [82, 183], [87, 192], [60, 200]], '#2e6da8', INK, 0.9);
  ctx.fillStyle = '#f8e688'; ctx.fillRect(63, 189, 15, 3);

  ctx.fillStyle = 'rgba(18, 10, 6, 0.42)';
  ctx.beginPath(); ctx.ellipse(38, 200, 15, 4, 0, 0, Math.PI * 2); ctx.fill();
  rrect(24, 194, 28, 7, 3, '#2d221c', INK, 1);
  const bellGrad = ctx.createRadialGradient(33, 183, 2, 38, 189, 16);
  bellGrad.addColorStop(0, '#fff3b8');
  bellGrad.addColorStop(0.45, '#d6a442');
  bellGrad.addColorStop(1, '#6e4a16');
  ctx.beginPath(); ctx.arc(38, 194, 13, Math.PI, 0, false); ctx.closePath();
  ctx.fillStyle = bellGrad; ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 1.1; ctx.stroke();
  ctx.fillStyle = '#5c401a'; ctx.fillRect(36, 177.5, 4, 4);
  rrect(34, 175.5, 8, 3, 1.5, '#f2d068', INK, 0.8);

  // Back-Right: Original green ceramic turtle figurine + vintage mechanical cash register
  ctx.fillStyle = 'rgba(18, 10, 6, 0.42)';
  ctx.beginPath(); ctx.ellipse(373, 202, 14, 4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(373, 199, 13, 4, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#8e5e32'; ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 0.9; ctx.stroke();
  ctx.fillStyle = '#5ea86a'; ctx.strokeStyle = INK; ctx.lineWidth = 0.8;
  for (const lx of [365, 378]) {
    ctx.fillRect(lx, 195, 4, 4);
    ctx.strokeRect(lx, 195, 4, 4);
  }
  const shGrad = ctx.createRadialGradient(370, 187, 1, 374, 191, 12);
  shGrad.addColorStop(0, '#96e8aa');
  shGrad.addColorStop(0.55, '#3b965c');
  shGrad.addColorStop(1, '#1d5232');
  ctx.beginPath(); ctx.ellipse(374, 194, 10.5, 7.5, 0, Math.PI, 0, false); ctx.closePath();
  ctx.fillStyle = shGrad; ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#e8d89e'; ctx.fillRect(363.5, 193.5, 21, 2.2);
  ctx.strokeStyle = '#1f5432'; ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(371, 187); ctx.lineTo(377, 187);
  ctx.moveTo(370, 190.5); ctx.lineTo(378, 190.5);
  ctx.stroke();
  ctx.beginPath(); ctx.arc(363.5, 190.5, 4.2, 0, Math.PI * 2);
  ctx.fillStyle = '#6ec27c'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 0.9; ctx.stroke();
  ctx.fillStyle = '#1a120d'; ctx.fillRect(361.8, 189.5, 1.5, 1.8);
  ctx.fillStyle = '#fff'; ctx.fillRect(361.8, 189.5, 0.7, 0.7);
  ctx.fillStyle = '#fff'; ctx.fillRect(370, 187.5, 2, 1.5);

  // Vintage cream/sage mechanical cash register
  poly([[392, 206], [474, 206], [470, 218], [388, 216]], 'rgba(18, 10, 6, 0.44)', null, 0);
  rrect(394, 192, 76, 20, 2, '#5c6c64', INK, 1.2);
  rrect(397, 196, 70, 13, 1.5, '#76887e', '#3a4640', 0.8);
  ctx.fillStyle = '#d4dde0'; ctx.fillRect(422, 200, 20, 3);
  ctx.strokeStyle = INK; ctx.lineWidth = 0.6; ctx.strokeRect(422, 200, 20, 3);
  ctx.beginPath(); ctx.arc(406, 202.5, 2.2, 0, Math.PI * 2);
  ctx.fillStyle = '#d4a648'; ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#1c1814'; ctx.fillRect(405.5, 201.5, 1, 2.2);

  poly([[396, 192], [468, 192], [464, 162], [402, 162]], '#d8d0bc', INK, 1.2);
  poly([[396, 192], [404, 192], [409, 163], [402, 162]], '#ece6d6', null, 0);
  poly([[404, 189], [460, 189], [456, 171], [408, 171]], '#4f5e56', INK, 0.9);
  for (let row = 0; row < 3; row++) {
    const ky = 173 + row * 5;
    for (let col = 0; col < 5; col++) {
      const kx = 412 + col * 8.6 - row * 0.6;
      const keyCol =
        col === 4 && row === 2 ? '#c8a040' :
        col === 4 && row === 0 ? '#c84b3a' :
        col === 3 ? '#88b498' : '#f2ecd8';
      ctx.fillStyle = keyCol; ctx.fillRect(kx, ky, 6.2, 3.6);
      ctx.strokeStyle = INK; ctx.lineWidth = 0.55; ctx.strokeRect(kx, ky, 6.2, 3.6);
    }
  }
  box(406, 152, 14, 12, '#faf6ea', INK, 0.7);
  ctx.fillStyle = '#888072';
  ctx.fillRect(408, 155, 10, 1);
  ctx.fillRect(408, 158, 7, 1);
  rrect(422, 146, 40, 17, 2.5, '#c8c0ac', INK, 1.1);
  rrect(425, 149, 34, 11, 1.5, '#182c22', '#4a5a50', 0.8);
  ctx.fillStyle = '#7dffaa';
  ctx.font = 'bold 7px "Courier New", monospace';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText('¥000', 456, 154.5);

  ctx.fillStyle = 'rgba(255, 240, 200, 0.28)';
  ctx.fillRect(108, 198, 250, 2);

  // Downsample 960x896 -> crisp 480x448 RGBA while keeping clean binary alpha (zero halo)
  const out = document.createElement('canvas');
  out.width = 480; out.height = 448;
  const octx = out.getContext('2d');
  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = 'high';
  octx.drawImage(hi, 0, 0, 480, 448);
  const od = octx.getImageData(0, 0, 480, 448);
  quantizeBayerDither(od, 480, 448, 8);
  const d = od.data;
  for (let i = 0; i < d.length; i += 4) {
    d[i + 3] = d[i + 3] >= 128 ? 255 : 0;
  }
  octx.putImageData(od, 0, 0);
  return out.toDataURL('image/png');
};
</script>
</body>
</html>
"""


def save_data_url_png(data_url: str, dst_path: str, quantize_colors: int | None = None) -> None:
    b64 = data_url.split(",", 1)[1]
    raw = base64.b64decode(b64)
    im = Image.open(io.BytesIO(raw)).convert("RGBA")
    if quantize_colors is not None:
        # Quantize RGB channels while preserving razor-sharp binary alpha mask
        alpha = im.getchannel("A")
        rgb = im.convert("RGB").quantize(colors=quantize_colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert("RGBA")
        rgb.putalpha(alpha)
        rgb.save(dst_path, optimize=True)
    else:
        im.save(dst_path, optimize=True)
    print(f"Saved {os.path.relpath(dst_path, ROOT)} {im.size} ({os.path.getsize(dst_path)} B)")


def process_chroma_toon(src_path: str, kind: str, size: int = 144, colors: int = 64) -> None:
    # Work at 288x288 for fast, crisp connected-component cleanup and edge desaturation
    work = Image.open(src_path).convert("RGBA").resize((288, 288), Image.Resampling.LANCZOS)
    w, h = work.size
    px = work.load()

    # 1. Global neon #00FF00 chroma key (also clears enclosed green inside coiled spring!)
    for y in range(h):
        for x in range(w):
            r, g, b, _ = px[x, y]
            if g > 165 and (g - max(r, b)) > 48:
                px[x, y] = (0, 0, 0, 0)
            elif g > 125 and (g - max(r, b)) > 62:
                px[x, y] = (0, 0, 0, 0)

    # 2. Keep only largest connected foreground component (drops tiny stray green-rimmed sparkle specks)
    visited = [[False] * w for _ in range(h)]
    best_comp = []
    for sy in range(h):
        for sx in range(w):
            if visited[sy][sx] or px[sx, sy][3] == 0:
                continue
            q = deque([(sx, sy)])
            visited[sy][sx] = True
            comp = []
            while q:
                cx, cy = q.popleft()
                comp.append((cx, cy))
                for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                    nx, ny = cx + dx, cy + dy
                    if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx] and px[nx, ny][3] > 0:
                        visited[ny][nx] = True
                        q.append((nx, ny))
            if len(comp) > len(best_comp):
                best_comp = comp

    keep = set(best_comp)
    for y in range(h):
        for x in range(w):
            if (x, y) not in keep:
                px[x, y] = (0, 0, 0, 0)

    # 3. Gentle green-spill desaturation on boundary pixels touching transparency
    edge_fix = []
    for x, y in keep:
        touches_bg = False
        for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1), (-2, 0), (2, 0), (0, -2), (0, 2)):
            nx, ny = x + dx, y + dy
            if not (0 <= nx < w and 0 <= ny < h) or px[nx, ny][3] == 0:
                touches_bg = True
                break
        if touches_bg:
            r, g, b, a = px[x, y]
            mx = max(r, b)
            if g > mx + 8:
                # Neutralize neon green spill on outer rim
                edge_fix.append((x, y, (r, min(g, mx + 6), b, a)))
            elif g > 140 and (g - mx) > 32:
                edge_fix.append((x, y, (0, 0, 0, 0)))
    for x, y, col in edge_fix:
        px[x, y] = col

    # 4. Tight-crop around opaque sprite, pad to centered square, resize to 144x144
    bbox = work.getchannel("A").getbbox()
    cropped = work.crop(bbox)
    cw, ch = cropped.size
    side = int(max(cw, ch) * 1.12)
    sq = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    sq.paste(cropped, ((side - cw) // 2, side - ch - max(2, side // 24)))
    out = sq.resize((size, size), Image.Resampling.LANCZOS)

    # 5. Razor-sharp binary alpha + 64-color quantization
    alpha = out.getchannel("A").point(lambda a: 255 if a >= 135 else 0)
    rgb = out.convert("RGB").quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert("RGBA")
    rgb.putalpha(alpha)

    for mood in ["calm", "smug", "shock"]:
        dst_path = os.path.join(OUT_DIR, f"npc_toon_{kind}_{mood}.png")
        rgb.save(dst_path, optimize=True)
        print(f"Saved AI chroma {os.path.relpath(dst_path, ROOT)} {rgb.size} ({os.path.getsize(dst_path)} B)")


def main() -> None:
    # 1. Convert Toon World AI background (trim curved black corner vignette)
    convert_bg(TOON_BG_SRC, os.path.join(OUT_DIR, "bg_aurelius_toon.png"), crop_box=(32, 24, 1120, 840), colors=96)

    # Prepare base64 data URI of original shop art for Kain's daytime interior remake
    with open(SHOP_BG_SRC, "rb") as f:
        shop_b64 = base64.b64encode(f.read()).decode("ascii")
    shop_data_uri = f"data:image/jpeg;base64,{shop_b64}"

    # 2. Render exact VHS/CRT overlay + Canvas Toon Dragon + Kain daytime shop + Kain glass showcase counter
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 960, "height": 896})
        page.set_content(HTML_GENERATOR)

        overlay_url = page.evaluate("window.renderOverlayVhsTv()")
        save_data_url_png(overlay_url, os.path.join(OUT_DIR, "overlay_vhs_tv.png"), quantize_colors=96)

        for mood in ["calm", "smug", "shock"]:
            url = page.evaluate(f"window.renderToonSprite('dragon', '{mood}')")
            save_data_url_png(url, os.path.join(OUT_DIR, f"npc_toon_dragon_{mood}.png"), quantize_colors=64)

        kain_shop_url = page.evaluate("uri => window.renderKainDaytimeShop(uri)", shop_data_uri)
        kain_shop_raw = base64.b64decode(kain_shop_url.split(",", 1)[1])
        kain_shop_im = Image.open(io.BytesIO(kain_shop_raw)).convert("RGB")
        kain_shop_q = kain_shop_im.quantize(colors=96, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG)
        kain_shop_dst = os.path.join(OUT_DIR, "bg_kain_cardshop.png")
        kain_shop_q.save(kain_shop_dst, optimize=True)
        print(f"Saved {os.path.relpath(kain_shop_dst, ROOT)} {kain_shop_q.size} mode={kain_shop_q.mode} ({os.path.getsize(kain_shop_dst)} B)")

        kain_tbl_url = page.evaluate("window.renderKainShowcaseTable()")
        save_data_url_png(kain_tbl_url, os.path.join(OUT_DIR, "table_kain_showcase.png"), quantize_colors=None)

        browser.close()

    # 3. Convert painterly AI Toon Jester & Toon Cyclops sprites (solid #00FF00 chroma key)
    process_chroma_toon(TOON_JESTER_SRC, "jester", size=144, colors=64)
    process_chroma_toon(TOON_CYCLOPS_SRC, "cyclops", size=144, colors=64)

    # 4. Also build a quick visual contact sheet in tools/test/shots/ for inspection
    sheet = Image.new("RGBA", (432, 432), (26, 20, 40, 255))
    for r, kind in enumerate(["dragon", "jester", "cyclops"]):
        for c, mood in enumerate(["calm", "smug", "shock"]):
            sp = Image.open(os.path.join(OUT_DIR, f"npc_toon_{kind}_{mood}.png")).convert("RGBA")
            sheet.alpha_composite(sp, (c * 144, r * 144))
    sheet_path = os.path.join(ROOT, "tools", "test", "shots", "_toon_contact.png")
    os.makedirs(os.path.dirname(sheet_path), exist_ok=True)
    sheet.save(sheet_path)
    print(f"Saved contact sheet {os.path.relpath(sheet_path, ROOT)}")


if __name__ == "__main__":
    main()
