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
    # 1. Convert the 2 AI-generated backgrounds (trim curved black corner vignette off Toon World)
    convert_bg(TOON_BG_SRC, os.path.join(OUT_DIR, "bg_aurelius_toon.png"), crop_box=(32, 24, 1120, 840), colors=96)
    convert_bg(SHOP_BG_SRC, os.path.join(OUT_DIR, "bg_kain_cardshop.png"), crop_box=None, colors=96)

    # 2. Render exact VHS/CRT overlay + Canvas Toon Dragon sprites via Chromium Canvas
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 960, "height": 720})
        page.set_content(HTML_GENERATOR)

        overlay_url = page.evaluate("window.renderOverlayVhsTv()")
        save_data_url_png(overlay_url, os.path.join(OUT_DIR, "overlay_vhs_tv.png"), quantize_colors=96)

        for mood in ["calm", "smug", "shock"]:
            url = page.evaluate(f"window.renderToonSprite('dragon', '{mood}')")
            save_data_url_png(url, os.path.join(OUT_DIR, f"npc_toon_dragon_{mood}.png"), quantize_colors=64)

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
