import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function toTexture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

export function createHazardStripeTexture(colorA = '#facc15', colorB = '#1e293b'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = colorA;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = colorB;
  for (let i = -256; i < 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 32, 0);
    ctx.lineTo(i + 32 + 256, 256);
    ctx.lineTo(i + 256, 256);
    ctx.closePath();
    ctx.fill();
  }
  return toTexture(c, 2, 1);
}

export function createConcreteTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 0, 256, 256);
  // Subtle aggregate speckles
  for (let i = 0; i < 850; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 1 + Math.random() * 2.4;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(100,116,139,0.22)' : 'rgba(255,255,255,0.26)';
    ctx.fillRect(x, y, r, r);
  }
  ctx.strokeStyle = 'rgba(71,85,105,0.25)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 252);
  return toTexture(c, 1, 1);
}

export function createWoodPlankTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#d97706';
  ctx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 4; row++) {
    const y = row * 64;
    ctx.fillStyle = row % 2 === 0 ? '#c2690a' : '#e08e1b';
    ctx.fillRect(0, y, 256, 62);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(0, y + 61, 256, 3);
    // grain lines
    ctx.strokeStyle = 'rgba(120,53,15,0.22)';
    ctx.lineWidth = 2;
    for (let g = 0; g < 6; g++) {
      ctx.beginPath();
      ctx.moveTo(0, y + 10 + g * 8);
      ctx.bezierCurveTo(85, y + 6 + g * 8, 170, y + 15 + g * 8, 256, y + 10 + g * 8);
      ctx.stroke();
    }
    // nails
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.arc(16, y + 14, 3, 0, Math.PI * 2);
    ctx.arc(16, y + 48, 3, 0, Math.PI * 2);
    ctx.arc(240, y + 14, 3, 0, Math.PI * 2);
    ctx.arc(240, y + 48, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  return toTexture(c, 1, 1);
}

export function createBrickTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, 256, 256);
  const rows = 8;
  const cols = 4;
  const rh = 256 / rows;
  const cw = 256 / cols;
  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : cw / 2;
    for (let col = -1; col <= cols; col++) {
      ctx.fillStyle = (r + col) % 3 === 0 ? '#b91c1c' : (r + col) % 2 === 0 ? '#c2410c' : '#dc2626';
      ctx.fillRect(col * cw + offset + 3, r * rh + 3, cw - 6, rh - 6);
    }
  }
  return toTexture(c, 2, 1);
}

export function createSimitTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#b45309';
  ctx.fillRect(0, 0, 256, 256);
  // Pekmezli altın kabuk
  for (let i = 0; i < 400; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    ctx.fillStyle = Math.random() > 0.45 ? '#d97706' : '#92400e';
    ctx.beginPath();
    ctx.arc(x, y, 4 + Math.random() * 6, 0, Math.PI * 2);
    ctx.fill();
  }
  // Susam taneleri
  ctx.fillStyle = '#fef3c7';
  for (let i = 0; i < 380; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.random() * Math.PI);
    ctx.beginPath();
    ctx.ellipse(0, 0, 4.5, 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  return toTexture(c, 3, 2);
}

export function createRoofTileTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#9a3412';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    for (let x = 0; x < 256; x += 32) {
      ctx.fillStyle = (x + y) % 64 === 0 ? '#c2410c' : '#ea580c';
      ctx.beginPath();
      ctx.arc(x + 16, y + 16, 15, 0, Math.PI, false);
      ctx.lineTo(x + 1, y);
      ctx.lineTo(x + 31, y);
      ctx.closePath();
      ctx.fill();
    }
  }
  return toTexture(c, 2, 2);
}

export function createTntTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#991b1b';
  ctx.fillRect(0, 0, 256, 28);
  ctx.fillRect(0, 228, 256, 28);
  // White band + TNT text
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 82, 256, 92);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 74px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TNT', 128, 130);
  return toTexture(c, 1, 1);
}

export function createLabelSprite(text: string, bg = 'rgba(15,23,42,0.85)', fg = '#facc15'): THREE.Sprite {
  const [c, ctx] = makeCanvas(640, 140);
  ctx.clearRect(0, 0, 640, 140);
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(14, 18, 612, 104, 48);
  ctx.fill();
  ctx.strokeStyle = fg;
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.fillStyle = fg;
  ctx.font = 'bold 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 320, 72, 556);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(5.8, 1.28, 1);
  return sprite;
}
