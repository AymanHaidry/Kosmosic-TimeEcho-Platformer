/* =====================================================
   TIME ECHO PLATFORMER v3 — renderer.js
   ===================================================== */
window.TEP = window.TEP || {};

TEP.Renderer = (() => {
  const C = TEP.CONFIG;
  let canvas, ctx, W, H;
  const particles = [];

  function init(c) {
    canvas = c; ctx = c.getContext('2d');
    W = c.width; H = c.height;
    ctx.imageSmoothingEnabled = true;
  }

  function px(x) { return Math.floor(x); }
  function py(y) { return Math.floor(y); }

  // ── Background: atmospheric, but readable ───────────
  function hillY(x, baseY, amp, freq) {
    return baseY + Math.sin(x * freq) * amp + Math.sin(x * freq * 2.3) * amp * 0.35;
  }
  function drawHillLayer(color, camX, parallax, baseY, amp, freq) {
    const off = camX * parallax;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W + 8; x += 4) {
      ctx.lineTo(x, hillY(x + off, baseY, amp, freq));
    }
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();
  }

  function drawBackground(camX, theme) {
    const lift = (hex, amount) => {
      const n = parseInt((hex || '#17243a').slice(1), 16);
      const r = Math.max(0, Math.min(255, (n >> 16) + amount));
      const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amount));
      const b = Math.max(0, Math.min(255, (n & 255) + amount));
      return 'rgb(' + r + ',' + g + ',' + b + ')';
    };
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, lift(theme.skyTop || '#071426', 18));
    sky.addColorStop(.62, lift(theme.skyBot || '#17243a', 28));
    sky.addColorStop(1, lift(theme.near || '#263957', 36));
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);

    const glow = ctx.createRadialGradient(W*.72, H*.18, 8, W*.72, H*.18, H*.8);
    glow.addColorStop(0, 'rgba(190,225,255,.20)');
    glow.addColorStop(1, 'rgba(20,30,60,0)');
    ctx.fillStyle = glow; ctx.fillRect(0,0,W,H);

    // Distant scenery stays colourful and low-contrast; the playable layer
    // remains the brightest, clearest thing on screen.
    const palettes = [
      [lift(theme.far || '#263957', 42), .035, H*.55, H*.13, .0022],
      [lift(theme.mid || '#1a2e3c', 38), .085, H*.68, H*.11, .0038],
      [lift(theme.near || '#101f2c', 34), .19, H*.79, H*.09, .006],
    ];
    for (const [color, speed, base, amp, freq] of palettes) {
      const offset = camX * speed;
      ctx.beginPath(); ctx.moveTo(0,H);
      for(let x=0;x<=W+12;x+=6) {
        const wx=x+offset;
        const y=base+Math.sin(wx*freq)*amp+Math.sin(wx*freq*1.73)*amp*.24;
        ctx.lineTo(x,y);
      }
      ctx.lineTo(W,H); ctx.closePath();
      const shade=ctx.createLinearGradient(0,base-amp,0,H);
      shade.addColorStop(0,color);
      shade.addColorStop(1,'rgba(4,8,18,.12)');
      ctx.fillStyle=shade; ctx.fill();
    }

    ctx.globalAlpha=1;
    const fog=ctx.createLinearGradient(0,H*.52,0,H);
    fog.addColorStop(0,'rgba(120,170,220,0)');
    fog.addColorStop(1,'rgba(5,10,22,.12)');
    ctx.fillStyle=fog; ctx.fillRect(0,H*.45,W,H*.55);
  }

  // ── Platform ──────────────────────────────────────────
  function drawPlatform(p, camX, camY, theme) {
    if (p.crumbled) return;
    const x = Math.round(p.x - camX), y = Math.round(p.y - camY), w = Math.round(p.w), h = Math.round(p.h);
    if (x + w < -24 || x > W + 24 || y + h < -32 || y > H + 32 || w < 4 || h < 2) return;

    // Hand-built, tile-like platform art: a carved slab with a readable top,
    // broken stone/metal face, and biome-coloured inlays. Gameplay geometry is untouched.
    const palette = (hex, amount) => {
      const n = parseInt(hex.slice(1), 16);
      const r = Math.max(0, Math.min(255, (n >> 16) + amount));
      const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amount));
      const b = Math.max(0, Math.min(255, (n & 255) + amount));
      return 'rgb(' + r + ',' + g + ',' + b + ')';
    };
    const baseTop = p.icy ? '#e3faff' : (p.crumbleTimer > 0 ? '#e5a36d' : palette(theme.platformTop || '#8e9eae', 34));
    const baseSide = p.icy ? '#70b7d0' : palette(theme.platformSide || '#26384c', 20);
    const light = theme.platformLight || '#c49a20';
    const hash = (n) => {
      let v = (Math.imul((n | 0) ^ 0x45d9f3b, 0x45d9f3b) ^ 0x27d4eb2d) >>> 0;
      v = Math.imul(v ^ (v >>> 16), 0x45d9f3b) >>> 0;
      return (v ^ (v >>> 16)) >>> 0;
    };
    const seed = hash(Math.floor(p.x * 3) ^ Math.floor(p.y * 7) ^ Math.floor(w));
    const topH = Math.max(3, Math.min(6, Math.round(h * .22)));
    const faceY = y + topH;
    const faceH = Math.max(1, h + 7 - topH);

    ctx.save();
    ctx.imageSmoothingEnabled = false;

    // Main underside: deliberately angular, like a carved floating monolith.
    ctx.fillStyle = baseSide;
    ctx.beginPath();
    ctx.moveTo(x + 2, faceY);
    ctx.lineTo(x + w - 2, faceY);
    ctx.lineTo(x + w - 1, y + h + 4);
    ctx.lineTo(x + w - 7, y + h + 8);
    ctx.lineTo(x + 5, y + h + 8);
    ctx.lineTo(x + 1, y + h + 4);
    ctx.closePath();
    ctx.fill();

    // Faceted light on the front face; no glossy rounded-card gradient.
    ctx.fillStyle = palette(baseSide, 13);
    ctx.fillRect(x + 3, faceY + 1, Math.max(0, w - 6), 2);
    ctx.fillStyle = palette(baseSide, -13);
    ctx.fillRect(x + 4, y + h + 5, Math.max(0, w - 9), 2);
    ctx.fillStyle = 'rgba(0,0,0,.22)';
    ctx.fillRect(x + 2, faceY + 4, Math.max(0, w - 4), Math.max(0, faceH - 5));

    // Top plane: crisp layered strata and a thin lit rim.
    ctx.fillStyle = palette(baseTop, -22);
    ctx.fillRect(x, y + 2, w, topH + 2);
    ctx.fillStyle = baseTop;
    ctx.fillRect(x + 1, y + 1, Math.max(0, w - 2), topH);
    ctx.fillStyle = palette(baseTop, 24);
    ctx.fillRect(x + 2, y + 1, Math.max(0, w - 4), 1);
    ctx.fillStyle = light;
    ctx.globalAlpha = .42;
    ctx.fillRect(x + 5, y + 2, Math.max(0, Math.min(w - 12, 22 + (seed % 19))), 1);
    ctx.globalAlpha = 1;

    // Chipped corners give each slab a crafted silhouette without changing its hitbox.
    ctx.fillStyle = palette(baseTop, -30);
    if ((seed & 1) === 0) ctx.fillRect(x + 1, y + 1, 2, 2);
    if ((seed & 4) !== 0 && w > 34) ctx.fillRect(x + w - 4, y + 2, 3, 1);

    // Individual stone/metal plates across the face, with restrained material marks.
    const segment = Math.max(18, Math.min(42, Math.floor(w / 4)));
    for (let sx = x + segment; sx < x + w - 5; sx += segment) {
      const notch = hash(sx ^ seed) % 4;
      ctx.fillStyle = 'rgba(0,0,0,.25)';
      ctx.fillRect(sx, faceY + 3, 1, Math.max(2, faceH - 5));
      ctx.fillStyle = palette(baseSide, 17 + notch * 3);
      ctx.fillRect(sx + 2, faceY + 4 + notch % 2, 2, 1);
    }
    for (let i = 0; i < Math.min(5, Math.floor(w / 16)); i++) {
      const dx = x + 6 + (hash(seed + i * 31) % Math.max(1, w - 12));
      const dy = faceY + 4 + (hash(seed + i * 73) % Math.max(1, Math.floor(faceH - 5)));
      ctx.fillStyle = 'rgba(255,255,255,.16)';
      ctx.fillRect(dx, dy, 2, 1);
    }

    // Fine cracks / inlaid seams: fixed per platform, never flicker between frames.
    if (w > 30 && (seed % 3 === 0 || p.crumbleTimer > 0)) {
      const cx = x + 8 + (seed % Math.max(1, w - 16));
      ctx.strokeStyle = p.crumbleTimer > 0 ? '#ffe0a6' : 'rgba(12,15,25,.52)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx, y + 2);
      ctx.lineTo(cx - 2, y + 4);
      ctx.lineTo(cx + 1, y + 6);
      ctx.stroke();
    }

    // Give each biome its own material signature without sacrificing the readable top edge.
    const biome = theme.name || '';
    if (/Crystal/.test(biome)) {
      ctx.fillStyle = 'rgba(238,252,255,.88)';
      ctx.beginPath(); ctx.moveTo(x + 12, y + 1); ctx.lineTo(x + 17, y - 5); ctx.lineTo(x + 22, y + 1); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(105,225,255,.72)'; ctx.fillRect(x + Math.floor(w * .62), faceY + 4, 9, 1);
    } else if (/Forest|Cave|Ruins/.test(biome)) {
      ctx.fillStyle = 'rgba(65,126,57,.88)';
      ctx.fillRect(x + 7, y, Math.min(18, w - 14), 2);
      ctx.fillRect(x + Math.max(8, w - 26), y + 1, 12, 1);
      ctx.fillStyle = 'rgba(40,80,38,.72)'; ctx.fillRect(x + Math.floor(w * .38), y + h + 3, 2, 4);
    } else if (/Neon|Time Rift|Paradox/.test(biome)) {
      ctx.fillStyle = light; ctx.globalAlpha = .88;
      ctx.fillRect(x + 10, y + 2, Math.max(8, w - 20), 1);
      ctx.fillRect(x + Math.floor(w * .34), faceY + 4, 2, 4);
      ctx.fillRect(x + Math.floor(w * .68), faceY + 4, 2, 4);
      ctx.globalAlpha = 1;
    } else if (/Frozen|Sky|Ocean/.test(biome)) {
      ctx.fillStyle = 'rgba(240,252,255,.9)'; ctx.fillRect(x + 6, y + 1, Math.min(w - 12, 20), 1);
      ctx.fillStyle = 'rgba(100,220,255,.7)'; ctx.fillRect(x + w - 19, faceY + 4, 10, 1);
    } else if (/Lava|Ember|Blood Moon/.test(biome)) {
      ctx.fillStyle = 'rgba(255,128,48,.92)';
      ctx.fillRect(x + 12, faceY + 4, Math.max(5, Math.floor(w * .24)), 1);
      ctx.fillRect(x + Math.floor(w * .66), faceY + 7, Math.max(4, Math.floor(w * .12)), 1);
    } else if (/Temple|Desert|Sunset/.test(biome)) {
      ctx.fillStyle = light; ctx.globalAlpha = .76;
      ctx.fillRect(x + 8, y + 2, Math.max(6, w - 16), 1);
      ctx.fillRect(x + Math.floor(w * .5), faceY + 4, 2, 2);
      ctx.globalAlpha = 1;
    }

    // Moving slabs get a pair of mechanical underlights; one-way slabs get a clear rim.
    if (p.moving) {
      ctx.fillStyle = 'rgba(105,225,255,.75)';
      ctx.fillRect(x + 5, y + h + 7, Math.max(4, w - 10), 1);
      ctx.fillStyle = 'rgba(105,225,255,.22)';
      ctx.fillRect(x + 8, y + h + 8, Math.max(0, w - 16), 2);
    }
    if (p.oneWay) {
      ctx.fillStyle = 'rgba(225,255,255,.9)';
      ctx.fillRect(x + 3, y, Math.max(0, w - 6), 1);
      ctx.fillStyle = 'rgba(80,220,255,.48)';
      ctx.fillRect(x + 5, y + 1, Math.max(0, w - 10), 1);
    }
    if (p.icy) {
      ctx.fillStyle = 'rgba(245,255,255,.8)';
      ctx.fillRect(x + 4, y + 2, Math.max(0, w - 8), 1);
      ctx.fillStyle = 'rgba(105,225,255,.4)';
      ctx.fillRect(x + 9, faceY + 3, Math.max(0, w - 18), 1);
    }
    ctx.restore();
  }

  // ── Lava — emits warm light into surroundings ─────────
  function drawLava(lv, camX, camY) {
    const sx = px(lv.x - camX), sy = py(lv.y - camY);
    if (sx + lv.w < -120 || sx > W + 120 || sy + lv.h < -120 || sy > H + 120) return;

    const t = Date.now() * 0.006;
    const pulse = 0.5 + Math.sin(t * 2) * 0.5;


    // ── CORE BODY ──
    ctx.fillStyle = '#6a1200';
    ctx.fillRect(sx, sy, lv.w, lv.h);

    ctx.fillStyle = '#cc2a00';
    ctx.fillRect(sx, sy + 3, lv.w, lv.h - 3);

    ctx.fillStyle = '#ff4a00';
    ctx.fillRect(sx, sy, lv.w, 3);

    // ── HOT SURFACE WAVES ──
    ctx.fillStyle = '#ff7a1a';
    for (let x = 0; x < lv.w; x += 6) {
      const wave = Math.sin(t * 2 + x * 0.18) * 2;
      ctx.fillRect(sx + x, sy + wave, 4, 3);
    }

    // Bright core glow on surface
    ctx.fillStyle = `rgba(255, 200, 80, ${0.18 + pulse * 0.14})`;
    ctx.fillRect(sx + 2, sy, lv.w - 4, 4);
  }

  // ── Spike ─────────────────────────────────────────────
  function drawSpike(s, camX, camY) {
    const sx = px(s.x - camX), sy = py(s.y - camY);
    if (sx + s.w < 0 || sx > W) return;
    const count = Math.max(1, Math.floor(s.w / 10));
    const sw2 = s.w / count;
    ctx.fillStyle = '#888fa0';
    for (let i = 0; i < count; i++) {
      ctx.beginPath();
      ctx.moveTo(px(sx + i * sw2), py(sy + s.h));
      ctx.lineTo(px(sx + i * sw2 + sw2 / 2), py(sy));
      ctx.lineTo(px(sx + i * sw2 + sw2), py(sy + s.h));
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#cc8888';
    for (let i = 0; i < count; i++) {
      ctx.fillRect(px(sx + i * sw2 + sw2 / 2 - 1), py(sy + 1), 2, 5);
    }
  }

  // ── Laser ─────────────────────────────────────────────
  function drawLaser(l, camX, camY) {
    if (!l.active) return;
    const sx = px(l.x - camX), sy = py(l.y - camY);
    const fl = 0.75 + Math.sin(Date.now() * 0.025) * 0.25;
    ctx.globalAlpha = fl;
    ctx.fillStyle = '#ff2244';
    ctx.fillRect(sx, sy, l.w, l.h);
    ctx.fillStyle = 'rgba(255,130,150,0.4)';
    ctx.fillRect(sx - 2, sy - 2, l.w + 4, l.h + 4);
    ctx.globalAlpha = 1;
  }

  // ── Switch (Lever) ────────────────────────────────────
  function drawSwitch(sw, camX, camY) {
    const sx = px(sw.x - camX), sy = py(sw.y - camY);
    if (sx + sw.w < 0 || sx > W) return;

    const on = sw.active;
    ctx.fillStyle = on ? '#5a8c30' : '#3a3a6a';
    ctx.fillRect(sx, sy + sw.h - 10, sw.w, 10);
    ctx.fillStyle = on ? '#88cc44' : '#6666aa';
    ctx.fillRect(sx + 2, sy + sw.h - 9, sw.w - 4, 7);
    ctx.strokeStyle = on ? '#ffdd44' : '#aaaacc';
    ctx.lineWidth = 3;
    const pivotX = sx + sw.w / 2;
    const pivotY = sy + sw.h - 4;
    const angle = on ? -0.5 : 0.5;
    ctx.beginPath();
    ctx.moveTo(px(pivotX), py(pivotY));
    ctx.lineTo(px(pivotX + Math.sin(angle) * 14), py(pivotY - Math.cos(angle) * 14));
    ctx.stroke();
    ctx.fillStyle = on ? '#ffdd44' : '#aaaacc';
    ctx.fillRect(
      px(pivotX + Math.sin(angle) * 14 - 4),
      py(pivotY - Math.cos(angle) * 14 - 4),
      8, 8
    );
    ctx.fillStyle = on ? '#ffdd44' : '#7777aa';
    ctx.font = 'bold 8px "Press Start 2P",monospace';
    ctx.textAlign = 'center';
    ctx.fillText(sw.id, px(pivotX), py(sy));
    ctx.textAlign = 'left';
  }

  // ── Door ──────────────────────────────────────────────
  function drawDoor(d, camX, camY) {
    const sx = px(d.x - camX);
    if (sx + d.w < 0 || sx > W) return;
    const gateY = d.fullHeight ? 0 : py(d.y - camY);
    const gateH = d.fullHeight ? H : d.h;
    const openH = Math.floor(gateH * d._openAnim);
    const closedH = gateH - openH;

    if (closedH > 0) {
      ctx.fillStyle = d.open ? 'rgba(76,210,160,.055)' : 'rgba(255,105,58,.16)';
      ctx.fillRect(sx, gateY + openH, d.w, closedH);
      ctx.fillStyle = d.open ? 'rgba(112,255,194,.7)' : 'rgba(255,176,92,.95)';
      ctx.fillRect(sx + 1, gateY + openH, 2, closedH);
      ctx.fillRect(sx + d.w - 3, gateY + openH, 2, closedH);
      ctx.fillStyle = d.open ? 'rgba(112,255,194,.32)' : 'rgba(255,176,92,.38)';
      for (let yy = gateY + openH + 18; yy < gateY + gateH; yy += 34) {
        ctx.fillRect(sx + 5, yy, d.w - 10, 2);
      }
    }

    ctx.fillStyle = d.open ? 'rgba(10,48,42,.9)' : 'rgba(45,22,16,.96)';
    ctx.fillRect(sx - 5, H / 2 - 13, d.w + 10, 26);
    ctx.strokeStyle = d.open ? '#70ffc2' : '#ffb05c';
    ctx.lineWidth = 1;
    ctx.strokeRect(sx - 5, H / 2 - 13, d.w + 10, 26);
    ctx.fillStyle = d.open ? '#baffdf' : '#fff0d8';
    ctx.font = 'bold 9px "Press Start 2P",monospace';
    ctx.textAlign = 'center';
    ctx.fillText(d.id, px(sx + d.w / 2), H / 2 + 4);
    ctx.textAlign = 'left';
  }

  // ── Pressure plate ────────────────────────────────────
  function drawPressurePlate(pp, camX, camY) {
    const sx = px(pp.x - camX), sy = py(pp.y - camY);
    ctx.fillStyle = pp.active ? '#ffd166' : '#5a6a80';
    ctx.fillRect(sx, sy + 4, pp.w, 5);
    ctx.fillStyle = pp.active ? '#ffe999' : '#8899aa';
    ctx.fillRect(sx + 3, sy, pp.w - 6, 6);
    if (pp.required > 1) {
      ctx.fillStyle = pp.active ? '#ffaa00' : '#aaa';
      ctx.font = '7px monospace';
      ctx.fillText('×' + pp.required, sx + pp.w / 2 - 5, sy - 2);
    }
  }

  // ── Goal Portal ───────────────────────────────────────
  function drawFlag(f, camX, camY) {
    const sx = px(f.x - camX), sy = py(f.y - camY);
    if (sx + f.w < -20 || sx > W) return;

    const t = f._t;
    const pulse = (Math.sin(t * 2.5) + 1) * 0.5;

    ctx.strokeStyle = `rgba(46,204,113,${0.5 + pulse * 0.4})`;
    ctx.lineWidth = 3;
    ctx.strokeRect(sx, sy, f.w, f.h);

    const g = ctx.createLinearGradient(sx, sy, sx, sy + f.h);
    g.addColorStop(0, `rgba(46,204,113,${0.12 + pulse * 0.12})`);
    g.addColorStop(1, `rgba(0,200,100,${0.06 + pulse * 0.06})`);
    ctx.fillStyle = g;
    ctx.fillRect(sx + 3, sy + 3, f.w - 6, f.h - 6);

    const dotC = `rgba(80,255,140,${0.6 + pulse * 0.4})`;
    ctx.fillStyle = dotC;
    ctx.fillRect(sx, sy, 6, 6);
    ctx.fillRect(sx + f.w - 6, sy, 6, 6);
    ctx.fillRect(sx, sy + f.h - 6, 6, 6);
    ctx.fillRect(sx + f.w - 6, sy + f.h - 6, 6, 6);

    ctx.fillStyle = `rgba(126,255,180,${0.7 + pulse * 0.3})`;
    ctx.font = '7px "Press Start 2P",monospace';
    ctx.textAlign = 'center';
    ctx.fillText('GOAL', px(sx + f.w / 2), py(sy - 6));
    ctx.textAlign = 'left';

    for (let i = 0; i < 3; i++) {
      const ang = t * 1.2 + i * 2.09;
      const r = 18 + pulse * 6;
      const px2 = sx + f.w / 2 + Math.cos(ang) * r;
      const py2 = sy + f.h / 2 + Math.sin(ang) * r;
      ctx.fillStyle = `rgba(126,255,180,${0.4 + pulse * 0.4})`;
      ctx.fillRect(Math.floor(px2), Math.floor(py2), 3, 3);
    }
  }

  // ── Echonaut ──────────────────────────────────────────
  function drawEchonaut(sx, sy, color, facingRight, frame, alpha, isMoving) {
    const a=alpha===undefined?1:alpha, moving=isMoving!==false;
    const swing=moving?Math.sin(frame*.22)*3:0;
    ctx.save();ctx.globalAlpha=a;
    ctx.shadowColor=color;ctx.shadowBlur=12;
    // Boots and articulated legs
    ctx.fillStyle='#101927';
    ctx.beginPath();ctx.roundRect(sx+4,sy+25+swing,7,13,3);ctx.fill();
    ctx.beginPath();ctx.roundRect(sx+13,sy+25-swing,7,13,3);ctx.fill();
    ctx.fillStyle=color;
    ctx.beginPath();ctx.roundRect(sx+3,sy+34+swing,9,5,2);ctx.fill();
    ctx.beginPath();ctx.roundRect(sx+12,sy+34-swing,9,5,2);ctx.fill();
    // Suit shell
    const suit=ctx.createLinearGradient(sx,sy+10,sx+24,sy+31);
    suit.addColorStop(0,'#f2fbff');suit.addColorStop(.12,color);suit.addColorStop(1,_darken(color,.34));
    ctx.fillStyle=suit;ctx.beginPath();ctx.roundRect(sx+3,sy+12,18,17,6);ctx.fill();
    ctx.fillStyle='rgba(255,255,255,.68)';ctx.beginPath();ctx.roundRect(sx+7,sy+16,10,8,3);ctx.fill();
    ctx.fillStyle='#eafaff';ctx.beginPath();ctx.arc(sx+12,sy+20,2.2,0,Math.PI*2);ctx.fill();
    // Arms
    ctx.fillStyle=_darken(color,.48);
    ctx.beginPath();ctx.roundRect(sx-1,sy+15+swing,6,12,3);ctx.fill();
    ctx.beginPath();ctx.roundRect(sx+19,sy+15-swing,6,12,3);ctx.fill();
    // Helmet and glass visor
    const helmet=ctx.createLinearGradient(sx+2,sy,sx+20,sy+14);
    helmet.addColorStop(0,'#f8ffff');helmet.addColorStop(.25,color);helmet.addColorStop(1,_darken(color,.32));
    ctx.fillStyle=helmet;ctx.beginPath();ctx.roundRect(sx+3,sy,18,16,7);ctx.fill();
    const visor=ctx.createLinearGradient(sx+5,sy+4,sx+18,sy+12);
    visor.addColorStop(0,'#071827');visor.addColorStop(.5,'#164b67');visor.addColorStop(1,'#020812');
    ctx.fillStyle=visor;ctx.beginPath();ctx.roundRect(sx+5,sy+4,14,7,4);ctx.fill();
    ctx.fillStyle='rgba(255,255,255,.9)';
    ctx.beginPath();ctx.ellipse(sx+(facingRight?15:9),sy+7.5,2.2,1.2,0,0,Math.PI*2);ctx.fill();
    // Scarf
    ctx.strokeStyle=color;ctx.lineWidth=3;ctx.lineCap='round';
    ctx.beginPath();ctx.moveTo(sx+6,sy+13);ctx.quadraticCurveTo(sx-3,sy+12+Math.sin(frame*.08)*3,sx-9,sy+18);ctx.stroke();
    ctx.restore();
  }

  function _darken(hex, f) {
    if (!hex || hex[0] !== '#' || hex.length < 7) return hex;
    const r = Math.floor(parseInt(hex.slice(1,3),16) * f);
    const g2 = Math.floor(parseInt(hex.slice(3,5),16) * f);
    const b = Math.floor(parseInt(hex.slice(5,7),16) * f);
    return `rgb(${r},${g2},${b})`;
  }

  let _walkFrame = 0;

  function drawActor(actor, camX, camY, alpha) {
    if (alpha === undefined) alpha = 1;
    const sx = px(actor.x - camX);
    const sy = py(actor.y - camY);
    if (sx + actor.w < -10 || sx > W + 10) return;
    if (!actor.isGhost) _walkFrame++;
    drawEchonaut(sx, sy, actor.color || '#00d4ff', actor.facingRight, actor.isGhost ? 0 : _walkFrame, alpha);
  }

  function drawActorTrail(actor, camX, camY, color) {
    const trail = actor.trail || [];
    const isMoving = Math.abs(actor.vx) > 0.4 || Math.abs(actor.vy) > 1.0;
    if (!isMoving || trail.length < 3) return;

    for (let i = 0; i < trail.length; i++) {
      const alpha = (i / trail.length) * 0.18;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      const sx2 = trail[i].x - camX + actor.w / 2 - 3;
      const sy2 = trail[i].y - camY + actor.h / 2 - 3;
      ctx.fillRect(px(sx2), py(sy2), 6, 6);
    }
    ctx.globalAlpha = 1;
  }

  // ── Echo ──────────────────────────────────────────────
  function drawEcho(echo, camX, camY) {
    const actor = echo.actor;
    const sx = px(actor.x - camX);
    const sy = py(actor.y - camY);
    if (sx + actor.w < -10 || sx > W + 10) return;

    ctx.globalAlpha = 0.10;
    ctx.fillStyle = echo.color;
    ctx.fillRect(sx - 40, sy - 40, actor.w + 80, actor.h + 80);

    ctx.globalAlpha = 0.07;
    ctx.fillRect(sx - 70, sy - 70, actor.w + 140, actor.h + 140);

    ctx.globalAlpha = 0.04;
    ctx.fillRect(sx - 110, sy - 110, actor.w + 220, actor.h + 220);

    ctx.globalAlpha = 1;

    drawActorTrail(actor, camX, camY, echo.color);
    drawEchonaut(sx, sy, echo.color, actor.facingRight, 0, 0.80);

    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = echo.color;
    ctx.lineWidth = 1;
    ctx.strokeRect(sx, sy, actor.w, actor.h);
    ctx.globalAlpha = 1;

    const t = echo.frames.length > 0 ? Math.min(1, echo.frameIndex / echo.frames.length) : 0;
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    ctx.fillRect(sx - 1, sy - 6, actor.w + 2, 3);
    ctx.fillStyle = echo.color;
    ctx.fillRect(sx - 1, sy - 6, Math.floor((actor.w + 2) * t), 3);
  }

  // ── Pet pixel drawing ─────────────────────────────────
  let _petFrame = 0;
  function drawStudioPet(c, x, y, frame, color, id) {
    const t=frame*.06, bob=Math.sin(t)*2.2, pulse=1+Math.sin(t*1.4)*.05;
    c.save();c.translate(x+22,y+21+bob);c.scale(pulse,pulse);
    c.shadowColor=color;c.shadowBlur=16;c.fillStyle=color;
    const orb=['star_jellyfish','echo_sprite','wisp_bird','neon_butterfly'].includes(id);
    if(orb){
      c.beginPath();c.ellipse(0,0,13,11,0,0,Math.PI*2);c.fill();
      c.fillStyle='rgba(255,255,255,.5)';c.beginPath();c.ellipse(-4,-4,5,3,-.4,0,Math.PI*2);c.fill();
      c.strokeStyle=color;c.lineWidth=2;
      for(let k=0;k<4;k++){const a=t+k*Math.PI/2;c.beginPath();c.moveTo(Math.cos(a)*8,Math.sin(a)*7);c.lineTo(Math.cos(a)*18,Math.sin(a)*17);c.stroke();}
    }else{
      c.beginPath();c.ellipse(0,2,15,10,0,0,Math.PI*2);c.fill();
      c.beginPath();c.arc(0,-7,10,Math.PI,Math.PI*2);c.fill();
      c.fillStyle='rgba(255,255,255,.35)';c.beginPath();c.ellipse(-4,-7,5,3,-.4,0,Math.PI*2);c.fill();
      c.fillStyle='#101522';
      c.beginPath();c.arc(-4,-4,1.8,0,Math.PI*2);c.arc(4,-4,1.8,0,Math.PI*2);c.fill();
      c.strokeStyle=color;c.lineWidth=3;c.lineCap='round';
      c.beginPath();c.moveTo(-10,7);c.lineTo(-14,13);c.moveTo(10,7);c.lineTo(14,13);c.stroke();
      if(id==='phantom_fox'||id==='shadow_wolf'||id==='paradox_pup'){
        c.beginPath();c.moveTo(-9,-13);c.lineTo(-13,-24);c.lineTo(-2,-17);c.fill();
        c.beginPath();c.moveTo(9,-13);c.lineTo(13,-24);c.lineTo(2,-17);c.fill();
        c.strokeStyle=color;c.lineWidth=5;c.beginPath();c.moveTo(12,4);c.quadraticCurveTo(27,-2,20,-13);c.stroke();
      }
      if(id==='time_turtle'){c.fillStyle='#fff';c.beginPath();c.ellipse(0,2,17,12,0,0,Math.PI*2);c.fill();}
    }
    c.restore();
  }
  function drawPet(petId, playerX, playerY, camX, camY) {
    if(!petId||petId==='none')return;
    const def=C.PETS?.find(p=>p.id===petId);if(!def)return;
    drawStudioPet(ctx,playerX-camX+10,playerY-camY-2,_petFrame++,def.color||'#7cecff',petId);
  }

  // ── Enemy ambient glow helper ─────────────────────────
  // Draws multi-layer soft light emission around an enemy
  function _drawEnemyGlow(sx, sy, w, h, color, intensity, pulse) {
    // intensity: 0.0–1.0 scale, pulse: 0.0–1.0 animated value
    const p = pulse || 0.5;
    const base = intensity || 0.5;

    // 4 expanding layers, each more transparent
    const layers = [
      { pad: 28, alpha: base * (0.13 + p * 0.07) },
      { pad: 55, alpha: base * (0.075 + p * 0.04) },
      { pad: 90, alpha: base * (0.042 + p * 0.022) },
      { pad: 140, alpha: base * (0.020 + p * 0.012) },
    ];

    for (const l of layers) {
      ctx.fillStyle = color;
      ctx.globalAlpha = l.alpha;
      ctx.fillRect(sx - l.pad, sy - l.pad, w + l.pad * 2, h + l.pad * 2);
    }
    ctx.globalAlpha = 1;
  }

  function drawEnemyName(name, cx, y, color, perk) {
    if(!name)return;
    const label=String(name).toUpperCase().slice(0,18);
    ctx.save();ctx.font='6px "Press Start 2P",monospace';ctx.textAlign='center';
    const ability=String(perk||'').toUpperCase().slice(0,28);
    ctx.font='6px \"Press Start 2P\",monospace';
    const width=Math.min(190,Math.max(ctx.measureText(label).width,ctx.measureText(ability).width*.72)+14);
    ctx.fillStyle='rgba(3,5,14,.88)';ctx.fillRect(cx-width/2,y-19,width,23);
    ctx.strokeStyle=color;ctx.globalAlpha=.82;ctx.strokeRect(cx-width/2,y-19,width,23);
    ctx.fillStyle='#f2ecff';ctx.globalAlpha=1;ctx.font='6px \"Press Start 2P\",monospace';ctx.fillText(label,cx,y-9);
    ctx.fillStyle=color;ctx.font='5px \"Rajdhani\",sans-serif';ctx.fillText(ability,cx,y+1);
    ctx.restore();
  }

  // ── Enemy drawings ────────────────────────────────────
  function drawEchoWisp(w, camX, camY) {
    const x=w.x-camX,y=w.y-camY,cx=x+w.w/2,cy=y+w.h/2;
    const t=Date.now()*.001, pulse=.5+.5*Math.sin(t*3+w._t);
    if(x+w.w<-130||x>W+130)return;
    const col=w.corrupt?'#ff3d9a':'#a58bff';
    ctx.save();
    // A torn rift, not a cute floating ball.
    ctx.globalAlpha=.18;ctx.strokeStyle=col;ctx.lineWidth=5;
    ctx.beginPath();ctx.arc(cx,cy,25+pulse*5,t*.7,t*.7+Math.PI*1.55);ctx.stroke();
    ctx.globalAlpha=.28;ctx.strokeStyle='#e5d9ff';ctx.lineWidth=1.5;
    ctx.beginPath();ctx.arc(cx,cy,34,t*-.35,t*-.35+Math.PI*1.25);ctx.stroke();
    ctx.globalAlpha=1;ctx.shadowColor=col;ctx.shadowBlur=25;
    const haze=ctx.createRadialGradient(cx,cy,2,cx,cy,31);
    haze.addColorStop(0,'rgba(12,7,28,.98)');haze.addColorStop(.55,'rgba(49,24,89,.95)');haze.addColorStop(1,'rgba(130,91,210,0)');
    ctx.fillStyle=haze;ctx.beginPath();ctx.ellipse(cx,cy,19,25,Math.sin(t)*.12,0,Math.PI*2);ctx.fill();
    // Broken mask and one predatory eye.
    ctx.fillStyle='#100b20';ctx.beginPath();ctx.moveTo(cx-15,cy-7);ctx.lineTo(cx-8,cy-20);ctx.lineTo(cx+11,cy-18);ctx.lineTo(cx+17,cy-3);ctx.lineTo(cx+10,cy+15);ctx.lineTo(cx-7,cy+20);ctx.lineTo(cx-17,cy+5);ctx.closePath();ctx.fill();
    ctx.fillStyle=col;ctx.shadowBlur=14;ctx.fillRect(cx-7,cy-3,13,3);
    ctx.fillStyle='#fff4ff';ctx.fillRect(cx+1,cy-4,5,2);
    ctx.strokeStyle=col;ctx.lineWidth=2;
    for(let i=0;i<3;i++){const ox=cx-10+i*10;ctx.beginPath();ctx.moveTo(ox,cy+13);ctx.quadraticCurveTo(ox-8,cy+26+Math.sin(t*4+i)*4,ox-5,cy+34);ctx.stroke();}
    for(let i=0;i<3;i++){const a=t*1.3+i*Math.PI*2/3;ctx.fillStyle=i===0?'#f7dfff':col;ctx.beginPath();ctx.arc(cx+Math.cos(a)*30,cy+Math.sin(a)*24,2.2,0,Math.PI*2);ctx.fill();}
    if(w.corrupt){ctx.strokeStyle='#ffb0dc';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(cx-24,cy-26);ctx.lineTo(cx+22,cy+25);ctx.stroke();}
    ctx.restore();
    drawEnemyName(w.name||'RIFT WISP',cx,cy-35,col,w.perk);
  }

  function drawChronoSentinel(s, camX, camY) {
    const x=s.x-camX,y=s.y-camY,t=Date.now()*.001;
    if(x+s.w<-100||x>W+100)return;
    const col=s.enraged?'#ff4a32':'#e4ad63',cx=x+s.w/2;
    ctx.save();ctx.globalAlpha=s.rewindFlash>0?.78:1;ctx.shadowColor=col;ctx.shadowBlur=s.enraged?26:14;
    // Heavy, angular armour silhouette.
    ctx.fillStyle='#090f1a';ctx.beginPath();ctx.moveTo(cx-18,y+8);ctx.lineTo(cx-13,y-3);ctx.lineTo(cx+13,y-3);ctx.lineTo(cx+18,y+8);ctx.lineTo(cx+15,y+37);ctx.lineTo(cx+10,y+49);ctx.lineTo(cx-10,y+49);ctx.lineTo(cx-15,y+37);ctx.closePath();ctx.fill();
    const metal=ctx.createLinearGradient(x,y,x+s.w,y+s.h);metal.addColorStop(0,'#f1d6a0');metal.addColorStop(.2,col);metal.addColorStop(.48,'#65452e');metal.addColorStop(1,'#101a2a');
    ctx.fillStyle=metal;ctx.beginPath();ctx.moveTo(cx-13,y+9);ctx.lineTo(cx-9,y+2);ctx.lineTo(cx+9,y+2);ctx.lineTo(cx+13,y+9);ctx.lineTo(cx+10,y+35);ctx.lineTo(cx,y+44);ctx.lineTo(cx-10,y+35);ctx.closePath();ctx.fill();
    ctx.fillStyle='#070d16';ctx.beginPath();ctx.moveTo(cx-13,y+14);ctx.lineTo(cx+13,y+14);ctx.lineTo(cx+10,y+25);ctx.lineTo(cx-10,y+25);ctx.closePath();ctx.fill();
    ctx.fillStyle=s.enraged?'#fff0a1':'#7cefff';ctx.shadowBlur=18;ctx.fillRect(cx-8,y+18,16,4);
    ctx.fillStyle='#fff';ctx.fillRect(cx-5,y+18,3,2);
    ctx.shadowBlur=0;ctx.strokeStyle='#d9a66a';ctx.lineWidth=3;
    ctx.beginPath();ctx.moveTo(cx-13,y+11);ctx.lineTo(cx-22,y+22);ctx.lineTo(cx-17,y+33);ctx.moveTo(cx+13,y+11);ctx.lineTo(cx+22,y+22);ctx.lineTo(cx+17,y+33);ctx.stroke();
    ctx.fillStyle='#151d2b';ctx.fillRect(cx-11,y+43,8,7);ctx.fillRect(cx+3,y+43,8,7);
    ctx.strokeStyle=col;ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(cx-7,y+30);ctx.lineTo(cx,y+34+Math.sin(t*3));ctx.lineTo(cx+7,y+30);ctx.stroke();
    if(s.enraged){ctx.strokeStyle='#ffb18a';ctx.lineWidth=2;ctx.beginPath();ctx.arc(cx,y+23,26,t,t+Math.PI*1.7);ctx.stroke();}
    ctx.restore();
    drawEnemyName(s.name||'CHRONO SENTINEL',cx,y-10,col,s.perk);
  }

  function drawParadoxBeast(b, camX, camY) {
    const x=b.x-camX,y=b.y-camY,w=b.w,h=b.h,t=Date.now()*.001;
    if(x+w<-130||x>W+130)return;
    const cx=x+w/2,cy=y+h/2,p=.5+.5*Math.sin(t*2);
    ctx.save();ctx.shadowColor='#bd4cff';ctx.shadowBlur=30;
    // Broad, asymmetrical shadow-beast with a split crown.
    ctx.fillStyle='#100b1d';ctx.beginPath();ctx.moveTo(cx-w*.55,cy-h*.15);ctx.lineTo(cx-w*.5,cy-h*.62);ctx.lineTo(cx-w*.18,cy-h*.42);ctx.lineTo(cx,cy-h*.72);ctx.lineTo(cx+w*.2,cy-h*.38);ctx.lineTo(cx+w*.53,cy-h*.58);ctx.lineTo(cx+w*.48,cy+h*.3);ctx.lineTo(cx+w*.2,cy+h*.58);ctx.lineTo(cx-w*.3,cy+h*.55);ctx.closePath();ctx.fill();
    const body=ctx.createRadialGradient(cx-w*.2,cy-h*.25,2,cx,cy,w*.9);
    body.addColorStop(0,'#67417d');body.addColorStop(.35,'#2c1744');body.addColorStop(1,'#080711');
    ctx.fillStyle=body;ctx.beginPath();ctx.ellipse(cx,cy,w*.55,h*.48,-.08,0,Math.PI*2);ctx.fill();
    // Three mismatched eyes.
    for(const [ex,ey,r] of [[cx-w*.2,cy-h*.12,4],[cx+w*.17,cy-h*.16,5],[cx+w*.02,cy+h*.08,2.8]]){
      ctx.fillStyle='#08040d';ctx.beginPath();ctx.ellipse(ex,ey,r+3,r+2,-.15,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#f4dcff';ctx.shadowColor='#ed9cff';ctx.shadowBlur=14;ctx.beginPath();ctx.ellipse(ex,ey,r,r*.72,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#ff365f';ctx.beginPath();ctx.arc(ex+Math.sin(t*1.8)*1.2,ey,1.8,0,Math.PI*2);ctx.fill();
    }
    // Split jaw and teeth.
    ctx.shadowBlur=0;ctx.fillStyle='#05030a';ctx.beginPath();ctx.moveTo(cx-w*.28,cy+h*.2);ctx.lineTo(cx+w*.28,cy+h*.18);ctx.lineTo(cx+w*.16,cy+h*.4);ctx.lineTo(cx,cy+h*.32);ctx.lineTo(cx-w*.15,cy+h*.42);ctx.closePath();ctx.fill();
    ctx.fillStyle='#e8d9ef';for(let i=0;i<5;i++){const tx=cx-w*.2+i*w*.1;ctx.beginPath();ctx.moveTo(tx,cy+h*.2);ctx.lineTo(tx+3,cy+h*.29);ctx.lineTo(tx+6,cy+h*.2);ctx.fill();}
    ctx.strokeStyle='#c05cff';ctx.lineWidth=2;ctx.globalAlpha=.6+p*.3;ctx.beginPath();ctx.arc(cx,cy,w*.78,t,t+Math.PI*1.35);ctx.stroke();
    if(b.roarTimer>0){ctx.globalAlpha=.9;ctx.strokeStyle='#ff6bca';ctx.lineWidth=3;ctx.beginPath();ctx.arc(cx,cy,w*.95,0,Math.PI*2);ctx.stroke();}
    ctx.restore();
    drawEnemyName(b.name||'THE MIRROR',cx,y-12,'#d78aff',b.perk);
    if(b.antiEcho&&!b.antiEcho.actor.dead){drawActorTrail(b.antiEcho.actor,camX,camY,'#ff6688');drawEchonaut(px(b.antiEcho.actor.x-camX),py(b.antiEcho.actor.y-camY),'#ff6688',b.antiEcho.actor.facingRight,0,.8);}
  }

  function drawTemporalSlime(s, camX, camY) {
    const x=s.x-camX,y=s.y-camY,scale=s.size||1,w=s.w*scale,h=s.h*scale,t=Date.now()*.001;
    if(x+w<-100||x>W+100)return;
    const cx=x+w/2,cy=y+h/2,p=.5+.5*Math.sin(t*4);
    ctx.save();ctx.shadowColor='#75f0a2';ctx.shadowBlur=20;
    const tar=ctx.createLinearGradient(x,cy-h/2,x+w,cy+h/2);tar.addColorStop(0,'#101d1b');tar.addColorStop(.45,s.hitFlash>0?'#c9ffe0':'#315c4d');tar.addColorStop(1,'#070f13');
    ctx.fillStyle=tar;ctx.beginPath();ctx.moveTo(x+2,y+h);ctx.lineTo(x+4,y+h*.38);ctx.lineTo(x+w*.22,y+h*.12);ctx.lineTo(x+w*.4,y+h*.28);ctx.lineTo(x+w*.62,y+h*.05);ctx.lineTo(x+w*.82,y+h*.3);ctx.lineTo(x+w-2,y+h*.38);ctx.lineTo(x+w-3,y+h);ctx.closePath();ctx.fill();
    // Uneven eyes and a narrow mouth make it feel like a moving tar mass.
    ctx.fillStyle='#050b0b';ctx.beginPath();ctx.ellipse(cx-w*.2,cy-h*.05,3.2,4,0,0,Math.PI*2);ctx.ellipse(cx+w*.18,cy-h*.1,4,5,0,0,Math.PI*2);ctx.ellipse(cx+w*.38,cy+h*.02,2.2,3,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#d8ffe5';ctx.shadowColor='#b5ffd1';ctx.shadowBlur=9;ctx.beginPath();ctx.arc(cx-w*.2,cy-h*.05,1.2,0,Math.PI*2);ctx.arc(cx+w*.18,cy-h*.1,1.6,0,Math.PI*2);ctx.arc(cx+w*.38,cy+h*.02,1,0,Math.PI*2);ctx.fill();
    ctx.shadowBlur=0;ctx.fillStyle='#020606';ctx.fillRect(cx-w*.18,cy+h*.22,w*.38,3);
    ctx.fillStyle='#c6ead8';for(let i=0;i<4;i++){const tx=cx-w*.13+i*w*.09;ctx.beginPath();ctx.moveTo(tx,cy+h*.22);ctx.lineTo(tx+2,cy+h*.36);ctx.lineTo(tx+4,cy+h*.22);ctx.fill();}
    ctx.strokeStyle='rgba(160,255,205,.55)';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(x+3,y+h*.55);ctx.lineTo(x-2,y+h*.75+Math.sin(t*4)*2);ctx.moveTo(x+w-3,y+h*.52);ctx.lineTo(x+w+2,y+h*.78+Math.cos(t*3)*2);ctx.stroke();
    ctx.restore();
    drawEnemyName(s.name||'TEMPORAL SLUDGE',cx,y-8,'#9fffc0',s.perk);
    for(const child of (s.splits||[]))drawTemporalSlime(child,camX,camY);
  }

  function drawVoidShade(s, camX, camY) {
    const x=s.x-camX,y=s.y-camY,a=Math.max(.24,s.alpha||0),t=Date.now()*.001;
    if(x+s.w<-110||x>W+110)return;
    const cx=x+s.w/2,cy=y+s.h/2;
    ctx.save();ctx.globalAlpha=a;ctx.shadowColor='#8d70ff';ctx.shadowBlur=s.charging?34:20;
    // Long, hooded silhouette with trailing, torn cloak.
    ctx.fillStyle='#080713';ctx.beginPath();ctx.moveTo(cx-s.w*.55,cy+s.h*.52);ctx.lineTo(cx-s.w*.42,cy-s.h*.12);ctx.lineTo(cx-s.w*.48,cy-s.h*.62);ctx.lineTo(cx-s.w*.18,cy-s.h*.42);ctx.lineTo(cx,cy-s.h*.72);ctx.lineTo(cx+s.w*.2,cy-s.h*.42);ctx.lineTo(cx+s.w*.48,cy-s.h*.6);ctx.lineTo(cx+s.w*.4,cy-s.h*.08);ctx.lineTo(cx+s.w*.62,cy+s.h*.48);ctx.lineTo(cx+s.w*.25,cy+s.h*.38);ctx.lineTo(cx,cy+s.h*.65);ctx.lineTo(cx-s.w*.2,cy+s.h*.42);ctx.closePath();ctx.fill();
    const cloak=ctx.createLinearGradient(x,cy-s.h*.5,x+s.w,cy+s.h*.5);cloak.addColorStop(0,'#a28bff');cloak.addColorStop(.2,'#39275f');cloak.addColorStop(.7,'#120d26');cloak.addColorStop(1,'#05040d');
    ctx.fillStyle=cloak;ctx.beginPath();ctx.ellipse(cx,cy,s.w*.48,s.h*.55,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#03020a';ctx.beginPath();ctx.moveTo(cx-s.w*.38,cy-s.h*.12);ctx.lineTo(cx-s.w*.3,cy-s.h*.5);ctx.lineTo(cx,cy-s.h*.62);ctx.lineTo(cx+s.w*.3,cy-s.h*.5);ctx.lineTo(cx+s.w*.38,cy-s.h*.12);ctx.lineTo(cx,cy+s.h*.1);ctx.closePath();ctx.fill();
    ctx.fillStyle=s.charging?'#fff1ff':'#c6b6ff';ctx.shadowBlur=18;ctx.fillRect(cx-s.w*.2,cy-s.h*.14,s.w*.13,3);ctx.fillRect(cx+s.w*.07,cy-s.h*.14,s.w*.13,3);
    ctx.strokeStyle='#8e72ff';ctx.lineWidth=2;ctx.globalAlpha=a*.8;ctx.beginPath();ctx.moveTo(cx-s.w*.22,cy+s.h*.25);ctx.lineTo(cx-s.w*.42,cy+s.h*.72+Math.sin(t*3)*3);ctx.moveTo(cx+s.w*.22,cy+s.h*.25);ctx.lineTo(cx+s.w*.45,cy+s.h*.72+Math.cos(t*3)*3);ctx.stroke();
    if(s.charging){ctx.strokeStyle='#c7b6ff';ctx.lineWidth=2;ctx.beginPath();ctx.arc(cx,cy,s.w*1.15,t,t+Math.PI*1.55);ctx.stroke();}
    ctx.restore();
    drawEnemyName(s.name||'VOID SHADE',cx,y-12,'#b8a6ff',s.perk);
  }

  function drawCollectible(c, camX, camY) {
    if (c.collected) return;
    const sx = px(c.x - camX), sy = py(c.y - camY + c.bobY);
    if (c.type === 'coin') {
      ctx.fillStyle = '#ffd700'; ctx.fillRect(sx+2,sy,10,14);
      ctx.fillStyle = '#ffaa00'; ctx.fillRect(sx,sy+2,2,10); ctx.fillRect(sx+12,sy+2,2,10);
      ctx.fillStyle = '#ffe066'; ctx.fillRect(sx+4,sy+2,6,3);
      if (Math.floor(Date.now()/350)%4===0) { ctx.fillStyle='#fff'; ctx.fillRect(sx+6,sy-3,2,2); }
    } else {
      ctx.fillStyle = '#a78bfa';
      ctx.beginPath(); ctx.moveTo(sx+7,sy); ctx.lineTo(sx+14,sy+7);
      ctx.lineTo(sx+7,sy+14); ctx.lineTo(sx,sy+7); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c4b5fd'; ctx.fillRect(sx+5,sy+2,4,4);
    }
  }

  // ── Pet pixel art ─────────────────────────────────────
  function _drawPixelCat(ctx2, x, y, t, color) {
    const leg = Math.sin(t*0.15)*2;
    ctx2.fillStyle = color; ctx2.fillRect(x+2,y+8,14,9);
    ctx2.fillRect(x+3,y+1,12,9);
    ctx2.fillRect(x+3,y-2,4,5); ctx2.fillRect(x+11,y-2,4,5);
    ctx2.fillStyle='#ffaaaa'; ctx2.fillRect(x+4,y-1,2,3); ctx2.fillRect(x+12,y-1,2,3);
    ctx2.fillStyle='#000'; ctx2.fillRect(x+5,y+3,3,3); ctx2.fillRect(x+10,y+3,3,3);
    ctx2.fillStyle='#40e0d0'; ctx2.fillRect(x+6,y+4,2,2); ctx2.fillRect(x+11,y+4,2,2);
    ctx2.fillStyle='#ff99bb'; ctx2.fillRect(x+8,y+6,2,2);
    ctx2.fillStyle=color;
    ctx2.fillRect(x+3,y+16+leg,4,5); ctx2.fillRect(x+11,y+16-leg,4,5);
    const tw=Math.sin(t*0.1)*5;
    ctx2.fillRect(x+16+tw,y+10,3,3); ctx2.fillRect(x+17+tw*1.4,y+7,2,4);
  }

  function _drawPixelDog(ctx2, x, y, t, color) {
    const leg=Math.sin(t*0.15)*2;
    ctx2.fillStyle=color;
    ctx2.fillRect(x+1,y+9,16,8);
    ctx2.fillRect(x+2,y+2,12,9);
    ctx2.fillStyle=_darken(color,0.65);
    ctx2.fillRect(x+1,y+4,4,7); ctx2.fillRect(x+13,y+4,4,7);
    ctx2.fillStyle='#000'; ctx2.fillRect(x+4,y+4,4,4); ctx2.fillRect(x+11,y+4,4,4);
    ctx2.fillStyle='#fff'; ctx2.fillRect(x+5,y+5,2,2); ctx2.fillRect(x+12,y+5,2,2);
    ctx2.fillStyle='#222'; ctx2.fillRect(x+6,y+9,6,4);
    ctx2.fillStyle=color;
    ctx2.fillRect(x+2,y+16+leg,5,5); ctx2.fillRect(x+11,y+16-leg,5,5);
    const ta=Math.sin(t*0.2)*6;
    ctx2.fillRect(x+17+Math.floor(ta*0.4),y+9,3,3);
    ctx2.fillRect(x+18+Math.floor(ta),y+6,2,4);
  }

  function _drawPixelBird(ctx2, x, y, t, color) {
    const wy=Math.sin(t*0.25)*4;
    ctx2.fillStyle='#111'; ctx2.fillRect(x+5,y+9,10,8);
    ctx2.fillRect(x+4,y+4,12,7);
    ctx2.fillStyle='#ffaa00'; ctx2.fillRect(x+14,y+6,5,3);
    ctx2.fillStyle='#fff'; ctx2.fillRect(x+5,y+5,6,5);
    ctx2.fillStyle='#000'; ctx2.fillRect(x+7,y+6,3,3);
    ctx2.fillStyle=color;
    ctx2.fillRect(x, py(y+6+wy), 6,8); ctx2.fillRect(x+14,py(y+6-wy),6,8);
    ctx2.fillStyle='#333'; ctx2.fillRect(x+5,y+16,5,5); ctx2.fillRect(x+10,y+16,5,5);
    ctx2.fillStyle='#ffaa00'; ctx2.fillRect(x+6,y+20,3,3); ctx2.fillRect(x+11,y+20,3,3);
  }

  function _drawPixelGolem(ctx2, x, y, t, color) {
    const arm=Math.sin(t*0.1)*3;
    ctx2.fillStyle='#8B6633'; ctx2.fillRect(x+2,y+8,16,12);
    ctx2.fillStyle='#a07840'; ctx2.fillRect(x+4,y+9,12,10);
    ctx2.fillStyle='#6b5020'; ctx2.fillRect(x+3,y+1,14,9);
    ctx2.fillStyle=color; ctx2.fillRect(x+5,y+3,10,4);
    ctx2.fillStyle='#fff'; ctx2.fillRect(x+6,y+4,3,2); ctx2.fillRect(x+11,y+4,3,2);
    ctx2.fillStyle='#8B6633';
    ctx2.fillRect(x-2,y+8+arm,5,8); ctx2.fillRect(x+17,y+8-arm,5,8);
    ctx2.fillStyle='#5a4010';
    ctx2.fillRect(x-3,y+14+arm,6,5); ctx2.fillRect(x+17,y+14-arm,6,5);
    ctx2.fillRect(x+4,y+19,5,5); ctx2.fillRect(x+11,y+19,5,5);
  }

  function _drawPixelFox(ctx2, x, y, t, color) {
    const leg=Math.sin(t*0.15)*2;
    ctx2.fillStyle=color;
    ctx2.fillRect(x+2,y+9,16,8);
    ctx2.fillRect(x+3,y+2,13,9);
    ctx2.fillRect(x+3,y-2,5,6); ctx2.fillRect(x+12,y-2,5,6);
    ctx2.fillStyle='#ffccaa'; ctx2.fillRect(x+4,y-1,3,4); ctx2.fillRect(x+13,y-1,3,4);
    ctx2.fillStyle='#ffccaa'; ctx2.fillRect(x+12,y+7,7,5); ctx2.fillRect(x+9,y+8,5,4);
    ctx2.fillStyle='#000'; ctx2.fillRect(x+14,y+6,3,3);
    ctx2.fillStyle='#000'; ctx2.fillRect(x+5,y+4,4,4); ctx2.fillRect(x+12,y+4,4,4);
    ctx2.fillStyle='#ff7733'; ctx2.fillRect(x+6,y+5,2,2); ctx2.fillRect(x+13,y+5,2,2);
    ctx2.fillStyle=color; ctx2.fillRect(x+2,y+16+leg,5,5); ctx2.fillRect(x+13,y+16-leg,5,5);
    const ta=Math.sin(t*0.08)*4;
    ctx2.fillRect(x+18+Math.floor(ta*0.4),y+8,4,5);
    ctx2.fillRect(x+20+Math.floor(ta),y+4,3,5);
    ctx2.fillStyle='#fff'; ctx2.fillRect(x+20+Math.floor(ta),y+3,3,4);
  }

  function _drawPixelJelly(ctx2, x, y, t, color) {
    const pulse=Math.sin(t*0.12)*2;
    ctx2.globalAlpha=0.85;
    ctx2.fillStyle=color;
    ctx2.fillRect(x+2,y+2+pulse,14,10-pulse);
    ctx2.fillRect(x,y+10,18,6);
    ctx2.globalAlpha=0.4; ctx2.fillStyle='#fff';
    ctx2.fillRect(x+3,y+3+pulse,6,4);
    ctx2.globalAlpha=1;
    ctx2.fillStyle='#fff'; ctx2.fillRect(x+5,y+8,3,3); ctx2.fillRect(x+10,y+8,3,3);
    ctx2.fillStyle='#000'; ctx2.fillRect(x+6,y+9,2,2); ctx2.fillRect(x+11,y+9,2,2);
    ctx2.fillStyle=color;
    for(let i=0;i<4;i++){
      const tx=x+3+i*4;
      const wave=Math.sin(t*0.15+i*0.9)*3;
      ctx2.fillRect(tx,y+16,2,4+Math.floor(wave));
    }
  }

  function _drawPixelFerret(ctx2, x, y, t, color) {
    const bob=Math.sin(t*0.12)*2;
    ctx2.fillStyle=color;
    ctx2.fillRect(x,y+9+bob,20,7);
    ctx2.fillRect(x+14,y+4+bob,8,8);
    ctx2.fillStyle='#eeeecc'; ctx2.fillRect(x+3,y+10+bob,14,5);
    ctx2.fillStyle='#000'; ctx2.fillRect(x+16,y+6+bob,3,3);
    ctx2.fillStyle='#f00'; ctx2.fillRect(x+17,y+7+bob,1,1);
    ctx2.fillStyle='#222'; ctx2.fillRect(x+20,y+8+bob,2,2);
    ctx2.fillStyle=color;
    const leg=Math.sin(t*0.2)*2;
    ctx2.fillRect(x+1,y+15+bob+leg,4,5); ctx2.fillRect(x+7,y+15+bob-leg,4,5);
    ctx2.fillRect(x+13,y+15+bob+leg,4,5);
    const ta=Math.sin(t*0.08)*3;
    ctx2.fillRect(ta,y+10+bob,4,6);
  }

  function _drawPixelSprite(ctx2, x, y, t, color) {
    const glow=(Math.sin(t*0.12)+1)*0.5;
    ctx2.globalAlpha=0.25+glow*0.15; ctx2.fillStyle=color;
    ctx2.fillRect(x-2,y-2,22,22);
    ctx2.globalAlpha=1;
    ctx2.fillStyle=color;
    ctx2.fillRect(x+5,y+4,8,8);
    ctx2.fillRect(x+2,y+7,14,2);
    ctx2.fillStyle='#fff'; ctx2.fillRect(x+6,y+5,2,2); ctx2.fillRect(x+10,y+5,2,2);
    ctx2.fillStyle='#000'; ctx2.fillRect(x+7,y+6,1,1); ctx2.fillRect(x+11,y+6,1,1);
    for(let i=0;i<4;i++){
      const ang=t*0.1+i*Math.PI/2;
      const sx2=x+9+Math.cos(ang)*9, sy2=y+8+Math.sin(ang)*9;
      ctx2.fillStyle='#fff'; ctx2.fillRect(Math.floor(sx2),Math.floor(sy2),2,2);
    }
    ctx2.globalAlpha=0.55; ctx2.fillStyle=color;
    ctx2.fillRect(x-5,y+5+Math.floor(Math.sin(t*0.2)*2),6,4);
    ctx2.fillRect(x+17,y+5-Math.floor(Math.sin(t*0.2)*2),6,4);
    ctx2.globalAlpha=1;
  }

  function _drawPixelWolf(ctx2, x, y, t, color) {
    ctx2.fillStyle=color;
    ctx2.fillRect(x+2,y+10,16,8);
    ctx2.fillRect(x+3,y+2,13,10);
    ctx2.fillRect(x+3,y-3,5,7); ctx2.fillRect(x+12,y-3,5,7);
    ctx2.fillStyle='#ffaaaa'; ctx2.fillRect(x+4,y-2,3,5); ctx2.fillRect(x+13,y-2,3,5);
    ctx2.fillStyle='#cc0000'; ctx2.fillRect(x+5,y+4,5,4); ctx2.fillRect(x+12,y+4,5,4);
    ctx2.fillStyle='#ff4444'; ctx2.fillRect(x+6,y+5,3,2); ctx2.fillRect(x+13,y+5,3,2);
    ctx2.fillStyle='#fff'; ctx2.fillRect(x+8,y+10,3,4); ctx2.fillRect(x+13,y+10,3,4);
    ctx2.fillStyle=_darken(color,0.7); ctx2.fillRect(x+13,y+7,6,5);
    ctx2.fillStyle='#000'; ctx2.fillRect(x+14,y+7,3,2);
    const leg=Math.sin(t*0.12)*2;
    ctx2.fillStyle=color;
    ctx2.fillRect(x+2,y+17+leg,6,7); ctx2.fillRect(x+12,y+17-leg,6,7);
    const ta=Math.sin(t*0.06)*5;
    ctx2.fillRect(x+18+Math.floor(ta*0.3),y+8,4,5);
    ctx2.fillRect(x+20+Math.floor(ta),y+3,3,7);
  }

  function _drawPixelTurtle(ctx2, x, y, t, color) {
    ctx2.fillStyle='#3a5a20'; ctx2.fillRect(x+3,y+6,16,12);
    ctx2.fillStyle='#4a7228'; ctx2.fillRect(x+5,y+4,12,6);
    ctx2.fillStyle='#5a8a30';
    ctx2.fillRect(x+5,y+6,5,5); ctx2.fillRect(x+12,y+6,5,5); ctx2.fillRect(x+8,y+10,6,5);
    ctx2.fillStyle='#3a5a20';
    ctx2.fillRect(x+5,y+6,1,6); ctx2.fillRect(x+12,y+6,1,6); ctx2.fillRect(x+8,y+10,1,5);
    const hb=Math.sin(t*0.07)*2;
    ctx2.fillStyle=color; ctx2.fillRect(x+16,y+5+hb,8,7);
    ctx2.fillStyle='#000'; ctx2.fillRect(x+18,y+6+hb,3,3);
    ctx2.fillStyle='#88ff88'; ctx2.fillRect(x+19,y+7+hb,2,2);
    ctx2.fillStyle='#886622'; ctx2.fillRect(x+22,y+9+hb,4,3);
    ctx2.fillStyle=color;
    const leg=Math.sin(t*0.06)*1;
    ctx2.fillRect(x+3,y+17+leg,5,6); ctx2.fillRect(x+14,y+17-leg,5,6);
    ctx2.fillRect(x,y+12,5,4);
    ctx2.fillRect(x+3,y+8,3,4);
  }

  function _drawPixelButterfly(ctx2, x, y, t, color) {
    const fl=Math.abs(Math.sin(t*0.2));
    const ww=Math.floor(8+fl*6);
    ctx2.globalAlpha=0.85; ctx2.fillStyle=color;
    ctx2.fillRect(x+9-ww,y+4,ww,9); ctx2.fillRect(x+9,y+4,ww,9);
    ctx2.fillRect(x+9-ww+3,y+12,ww-3,6); ctx2.fillRect(x+9,y+12,ww-3,6);
    ctx2.globalAlpha=0.4; ctx2.fillStyle='#fff';
    ctx2.fillRect(x+9-ww+2,y+5,ww-5,4); ctx2.fillRect(x+11,y+5,ww-5,4);
    ctx2.globalAlpha=1;
    ctx2.fillStyle='#333'; ctx2.fillRect(x+8,y+2,2,18);
    ctx2.fillRect(x+7,y+2,4,5);
    ctx2.fillStyle='#555'; ctx2.fillRect(x+7,y-1,2,4); ctx2.fillRect(x+9,y-1,2,4);
    ctx2.fillStyle=color; ctx2.fillRect(x+6,y-2,3,2); ctx2.fillRect(x+9,y-2,3,2);
  }

  function _drawPixelCrab(ctx2, x, y, t, color) {
    ctx2.fillStyle=color;
    ctx2.fillRect(x+4,y+8,14,9);
    ctx2.fillStyle=_darken(color,0.75); ctx2.fillRect(x+5,y+5,12,6);
    const ew=Math.sin(t*0.1)*2;
    ctx2.fillStyle=color; ctx2.fillRect(x+6,y+2+ew,2,5); ctx2.fillRect(x+14,y+2-ew,2,5);
    ctx2.fillStyle='#fff'; ctx2.fillRect(x+5,y+1+ew,4,4); ctx2.fillRect(x+13,y+1-ew,4,4);
    ctx2.fillStyle='#000'; ctx2.fillRect(x+6,y+2+ew,2,2); ctx2.fillRect(x+14,y+2-ew,2,2);
    const clSnap=Math.sin(t*0.1)*2;
    ctx2.fillStyle=color;
    ctx2.fillRect(x-2,y+7+clSnap,7,5); ctx2.fillRect(x-2,y+11+clSnap,5,3);
    ctx2.fillRect(x+17,y+7-clSnap,7,5); ctx2.fillRect(x+18,y+11-clSnap,5,3);
    const leg=Math.sin(t*0.15)*2;
    ctx2.fillRect(x+4,y+16+leg,4,6); ctx2.fillRect(x+9,y+16-leg,4,6);
    ctx2.fillRect(x+14,y+16+leg,4,6);
  }

  // ── Particles ─────────────────────────────────────────
  function spawnParticles(x, y, color, count=8, speed=3) {
    for (let i = 0; i < count; i++) {
      const ang = (i/count)*Math.PI*2+Math.random()*0.5;
      const spd = speed*(0.5+Math.random()*0.8);
      particles.push({x,y,vx:Math.cos(ang)*spd,vy:Math.sin(ang)*spd-1,color,life:45+Math.random()*20,maxLife:65,size:3+Math.random()*3});
    }
  }
  function updateParticles() {
    for (let i=particles.length-1;i>=0;i--) {
      const p=particles[i]; p.x+=p.vx; p.y+=p.vy; p.vy+=0.15; p.life--;
      if(p.life<=0) particles.splice(i,1);
    }
  }
  function drawParticles(camX,camY) {
    for(const p of particles){
      ctx.globalAlpha=p.life/p.maxLife;
      ctx.fillStyle=p.color;
      ctx.fillRect(Math.floor(p.x-camX),Math.floor(p.y-camY),p.size,p.size);
    }
    ctx.globalAlpha=1;
  }

  // ── Flash ─────────────────────────────────────────────
  let flashTimer=0, flashColor='#fff';
  function triggerFlash(color){ flashTimer=18; flashColor=color; }
  function drawFlash(){
    if(flashTimer<=0)return;
    ctx.globalAlpha=flashTimer/18*0.55;
    ctx.fillStyle=flashColor; ctx.fillRect(0,0,W,H);
    ctx.globalAlpha=1; flashTimer--;
  }

  // ── Main draw ─────────────────────────────────────────
  function drawWorld(state, camX, camY, theme) {
    const { level, player, echoes } = state;
    ctx.fillStyle = '#87CEEB';
    ctx.fillRect(0,0,W,H);
    drawBackground(camX, theme);

    // Lava first (behind platforms) — emits light upward
    for (const lv of (level.lava||[])) drawLava(lv, camX, camY);

    for (const p of level.platforms) drawPlatform(p, camX, camY, theme);

    for (const s of level.spikes)   drawSpike(s, camX, camY);
    for (const l of level.lasers)   drawLaser(l, camX, camY);

    for (const pp of level.pressurePlates) drawPressurePlate(pp, camX, camY);
    for (const sw of level.switches)       drawSwitch(sw, camX, camY);
    for (const d  of level.doors)          drawDoor(d, camX, camY);

    for (const c  of level.coins)  drawCollectible(c, camX, camY);
    for (const sh of level.shards) drawCollectible(sh, camX, camY);

    drawFlag(level.flagObj, camX, camY);

    for (const e of echoes) if(!e.actor.dead) drawEcho(e, camX, camY);

    for (const en of level.enemies) {
      if (en.dead) continue;
      if      (en instanceof TEP.EchoWisp)       drawEchoWisp(en, camX, camY);
      else if (en instanceof TEP.ChronoSentinel)  drawChronoSentinel(en, camX, camY);
      else if (en instanceof TEP.ParadoxBeast)    drawParadoxBeast(en, camX, camY);
      else if (en instanceof TEP.TemporalSlime)   drawTemporalSlime(en, camX, camY);
      else if (en instanceof TEP.VoidShade)       drawVoidShade(en, camX, camY);
    }

    const outfitId = TEP.Auth.getOutfit?.() || 'default';
    const outfit = C.OUTFITS?.find(o=>o.id===outfitId);
    drawActorTrail(player, camX, camY, outfit?.color||'#00d4ff');
    drawActor(player, camX, camY, player.dead?0.3:1);

    const petId = TEP.Auth.getPet?.();
    if (petId && petId !== 'none') drawPet(petId, player.x, player.y, camX, camY);

    drawParticles(camX, camY);
    drawFlash();
  }

  return {
    init,
    drawWorld,
    drawEchonaut,
    spawnParticles,
    updateParticles,
    triggerFlash,
    // Expose pixel-art pet drawers for use in shop UI
    drawPetPixelArt: Object.fromEntries((C.PETS||[]).map(p => [p.id, (c,x,y,f,color) => drawStudioPet(c,x,y,f,color||p.color,p.id)])),
    pxRect(x,y,w,h,fill){ctx.fillStyle=fill;ctx.fillRect(px(x),py(y),w,h);}
  };
})();
