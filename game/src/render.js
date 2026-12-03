// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred. The static picture — grass, trees, the
// circuit, its kerbs and its start line — is painted once to an offscreen canvas at boot, so a
// frame only draws cars, particles and the interface. Text that holds a number is rebuilt only
// when the number changes, so a frame allocates nothing.
import { FIELD, FONT, HALF_WIDTH, LAPS, PALETTE, SAMPLES } from './config.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, top: 150, line: 36, bottom: 76 };
const MINIMAP = { x: FIELD.width - 232, y: FIELD.height - 132, w: 208, h: 108 };

function cachedLabel(prefix) {
  let value = null;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

function formatTime(seconds) {
  if (!seconds || seconds <= 0) return '--:--.-';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  return `${String(minutes).padStart(2, '0')}:${rest.toFixed(1).padStart(4, '0')}`;
}

function ordinal(position) {
  return position === 1 ? '1st' : position === 2 ? '2nd' : position === 3 ? '3rd' : `${position}th`;
}

export function createRenderer(canvas, track) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const lapLabel = cachedLabel('LAP ');
  const speedLabel = cachedLabel('');
  const timeLabel = cachedLabel('');
  const bestLabel = cachedLabel('BEST ');
  const posLabel = cachedLabel('');

  // ---- the static layer: grass, trees, grandstands, the circuit and its furniture. ----
  const staticLayer = document.createElement('canvas');
  staticLayer.width = FIELD.width;
  staticLayer.height = FIELD.height;
  const staticCtx = staticLayer.getContext('2d');
  const decor = createRandom(20261202);

  function paintStatic() {
    const g = staticCtx;
    g.fillStyle = PALETTE.grass;
    g.fillRect(0, 0, FIELD.width, FIELD.height);
    // Mown stripes across the grass, faint enough to stay out of the way.
    g.fillStyle = PALETTE.grassLight;
    for (let y = 0; y < FIELD.height; y += 96) g.fillRect(0, y, FIELD.width, 48);
    // Speckles.
    for (let i = 0; i < 900; i += 1) {
      g.fillStyle = decor() > 0.5 ? PALETTE.grassDark : PALETTE.grassLight;
      g.fillRect(Math.floor(decor() * FIELD.width), Math.floor(decor() * FIELD.height), 3, 3);
    }
    // Trees, kept clear of the road.
    for (let i = 0; i < 90; i += 1) {
      const x = decor() * FIELD.width;
      const y = decor() * FIELD.height;
      if (track.nearestSample(x, y, 0).distance < HALF_WIDTH + 46) continue;
      g.fillStyle = '#2c5a2a';
      g.beginPath();
      g.arc(x, y, 13 + decor() * 9, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#3f7a37';
      g.beginPath();
      g.arc(x - 3, y - 3, 9 + decor() * 6, 0, Math.PI * 2);
      g.fill();
    }
    // Grandstands along the start straight.
    for (let i = 0; i < 3; i += 1) {
      const x = 420 + i * 210;
      const y = 668;
      g.fillStyle = '#5a6274';
      g.fillRect(x, y, 170, 34);
      g.fillStyle = '#39415a';
      g.fillRect(x, y, 170, 10);
      for (let c = 0; c < 26; c += 1) {
        g.fillStyle = ['#e5484d', '#f2c94c', '#3f8cff', '#eef1f5'][Math.floor(decor() * 4)];
        g.fillRect(x + 8 + c * 6, y + 16 + (decor() > 0.5 ? 4 : 0), 4, 5);
      }
    }

    // The road: a dark shoulder, the asphalt, then its white edges.
    const points = track.points;
    function strokePath(width, style) {
      g.strokeStyle = style;
      g.lineWidth = width;
      g.lineJoin = 'round';
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(points[0][0], points[0][1]);
      for (let i = 1; i <= SAMPLES; i += 1) g.lineTo(points[i % SAMPLES][0], points[i % SAMPLES][1]);
      g.stroke();
    }
    strokePath(HALF_WIDTH * 2 + 22, PALETTE.asphaltEdge);
    strokePath(HALF_WIDTH * 2, PALETTE.asphalt);
    // Centre dashes.
    g.setLineDash([20, 26]);
    strokePath(3, PALETTE.centreDash);
    g.setLineDash([]);
    // White edges, drawn as offset polylines.
    for (const side of [-1, 1]) {
      g.strokeStyle = PALETTE.line;
      g.lineWidth = 3;
      g.beginPath();
      for (let i = 0; i <= SAMPLES; i += 1) {
        const p = points[i % SAMPLES];
        const h = track.heading[i % SAMPLES];
        const nx = -Math.sin(h) * side * (HALF_WIDTH - 4);
        const ny = Math.cos(h) * side * (HALF_WIDTH - 4);
        if (i === 0) g.moveTo(p[0] + nx, p[1] + ny);
        else g.lineTo(p[0] + nx, p[1] + ny);
      }
      g.stroke();
    }
    // Red-and-white kerbs on the outside of the sharp bends.
    for (let i = 0; i < SAMPLES; i += 1) {
      if (track.curvature[i] < 0.0035) continue;
      const p = points[i];
      const h = track.heading[i];
      // Outside of a bend is the side the heading turns away from.
      const h2 = track.heading[(i + 2) % SAMPLES];
      let turn = h2 - h;
      while (turn > Math.PI) turn -= 2 * Math.PI;
      while (turn < -Math.PI) turn += 2 * Math.PI;
      const side = turn > 0 ? 1 : -1;
      const nx = -Math.sin(h) * side;
      const ny = Math.cos(h) * side;
      g.fillStyle = i % 2 === 0 ? PALETTE.kerbRed : PALETTE.kerbWhite;
      g.save();
      g.translate(p[0] + nx * (HALF_WIDTH + 6), p[1] + ny * (HALF_WIDTH + 6));
      g.rotate(h);
      g.fillRect(-7, -5, 14, 10);
      g.restore();
    }
    // Boost pads: orange chevrons on the road.
    for (const pad of track.pads) {
      for (const cell of pad.cells) {
        const p = points[cell];
        const h = track.heading[cell];
        g.fillStyle = PALETTE.boost;
        g.save();
        g.translate(p[0], p[1]);
        g.rotate(h);
        g.beginPath();
        g.moveTo(-8, -14);
        g.lineTo(8, 0);
        g.lineTo(-8, 14);
        g.lineTo(-2, 0);
        g.closePath();
        g.fill();
        g.restore();
      }
    }
    // The start/finish line: a checkered band across the road at sample 0.
    const p0 = points[0];
    const h0 = track.heading[0];
    g.save();
    g.translate(p0[0], p0[1]);
    g.rotate(h0);
    const cell = 7;
    for (let row = -1; row <= 0; row += 1) {
      for (let col = 0; col < Math.floor((HALF_WIDTH * 2) / cell); col += 1) {
        g.fillStyle = (row + col) % 2 === 0 ? '#111111' : '#f5f5f5';
        g.fillRect(row * cell * 2 - cell, -HALF_WIDTH + col * cell, cell * 2, cell);
      }
    }
    g.restore();
    // The circuit's name painted on the start straight.
    g.save();
    g.translate(520, 600);
    g.rotate(0);
    g.font = `700 44px ${FONT}`;
    g.fillStyle = 'rgba(238,241,245,0.16)';
    g.textAlign = 'center';
    g.fillText('EMBERLINE', 0, 0);
    g.restore();
  }

  paintStatic();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${weight || 400}-${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight || 400} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function drawCar(car) {
    const spec = car.spec;
    context.save();
    context.translate(car.x, car.y);
    // Soft shadow, offset down-right.
    context.fillStyle = 'rgba(0,0,0,0.28)';
    context.beginPath();
    context.ellipse(3, 4, 20, 12, car.angle, 0, Math.PI * 2);
    context.fill();
    context.rotate(car.angle);
    // Wheels.
    context.fillStyle = '#14161c';
    for (const [wx, wy] of [[-11, -10], [11, -10], [-11, 10], [11, 10]]) {
      context.fillRect(wx - 4, wy - 3, 8, 6);
    }
    // Body: a rounded nose, a flat tail, a spoiler that says whose car it is.
    context.fillStyle = spec.color;
    context.beginPath();
    context.moveTo(18, 0);
    context.quadraticCurveTo(18, -9, 8, -9);
    context.lineTo(-14, -9);
    context.lineTo(-17, -6);
    context.lineTo(-17, 6);
    context.lineTo(-14, 9);
    context.lineTo(8, 9);
    context.quadraticCurveTo(18, 9, 18, 0);
    context.fill();
    // The player's white centre stripe; rivals wear their roof colour instead.
    if (spec.name === 'Ember') {
      context.fillStyle = '#f5f5f5';
      context.fillRect(-14, -2, 30, 4);
    }
    // Windshield and roof, shaped differently per car so the field reads at a glance.
    context.fillStyle = '#1b2230';
    context.beginPath();
    context.moveTo(6, -6);
    context.lineTo(-2, -6);
    context.lineTo(-4, 6);
    context.lineTo(6, 6);
    context.closePath();
    context.fill();
    context.fillStyle = spec.roof;
    if (spec.name === 'Solar') {
      // A fin on the roof.
      context.fillRect(-8, -1, 12, 2);
      context.beginPath();
      context.moveTo(-8, -6);
      context.lineTo(-2, -8);
      context.lineTo(-2, 6);
      context.lineTo(-8, 6);
      context.closePath();
      context.fill();
    } else {
      context.fillRect(-10, -6, 10, 12);
    }
    // Spoiler: wide for Violet, slim for the rest.
    context.fillStyle = spec.roof;
    const spoiler = spec.name === 'Violet' ? 12 : 8;
    context.fillRect(-18, -spoiler, 3, spoiler * 2);
    // Headlights.
    context.fillStyle = '#ffe9a8';
    context.fillRect(15, -6, 3, 3);
    context.fillRect(15, 3, 3, 3);
    // Race number on the roof.
    context.fillStyle = '#eef1f5';
    context.font = `700 10px ${FONT}`;
    context.textAlign = 'center';
    context.fillText(spec.name === 'Ember' ? '1' : spec.name === 'Cobalt' ? '2' : spec.name === 'Solar' ? '3' : '4', -5, 3.5);
    context.restore();
  }

  function drawParticles(particles) {
    for (const p of particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      if (p.color === 'speed') {
        context.strokeStyle = `rgba(238,241,245,${alpha * 0.5})`;
        context.lineWidth = p.size;
        context.beginPath();
        context.moveTo(p.x, p.y);
        context.lineTo(p.x - p.vx * 0.05, p.y - p.vy * 0.05);
        context.stroke();
      } else {
        context.fillStyle = p.color === 'smoke' ? `rgba(220,220,220,${alpha * 0.55})` : `rgba(210,190,140,${alpha * 0.5})`;
        context.beginPath();
        context.arc(p.x, p.y, p.size * (1.6 - alpha * 0.6), 0, Math.PI * 2);
        context.fill();
      }
    }
  }

  function drawMinimap(racers) {
    const m = MINIMAP;
    context.fillStyle = 'rgba(14,20,32,0.72)';
    context.fillRect(m.x - 8, m.y - 8, m.w + 16, m.h + 16);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(m.x - 8, m.y - 8, m.w + 16, m.h + 16);
    // Fit the circuit into the box.
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of track.points) {
      minX = Math.min(minX, p[0]);
      minY = Math.min(minY, p[1]);
      maxX = Math.max(maxX, p[0]);
      maxY = Math.max(maxY, p[1]);
    }
    const scale = Math.min(m.w / (maxX - minX), m.h / (maxY - minY));
    const ox = m.x + (m.w - (maxX - minX) * scale) / 2;
    const oy = m.y + (m.h - (maxY - minY) * scale) / 2;
    const px = (x) => ox + (x - minX) * scale;
    const py = (y) => oy + (y - minY) * scale;
    context.strokeStyle = '#8b93a3';
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(px(track.points[0][0]), py(track.points[0][1]));
    for (let i = 1; i <= SAMPLES; i += 1) context.lineTo(px(track.points[i % SAMPLES][0]), py(track.points[i % SAMPLES][1]));
    context.stroke();
    // The start line tick.
    context.strokeStyle = '#f5f5f5';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(px(track.points[0][0]) - 4, py(track.points[0][1]));
    context.lineTo(px(track.points[0][0]) + 4, py(track.points[0][1]));
    context.stroke();
    for (const racer of racers) {
      const car = racer.car;
      context.fillStyle = racer.spec.color;
      context.beginPath();
      context.arc(px(car.x), py(car.y), racer.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
      context.fill();
      if (racer.isPlayer) {
        context.strokeStyle = '#ffffff';
        context.lineWidth = 1.5;
        context.stroke();
      }
    }
  }

  function drawHud(state, screen) {
    const player = state.player;
    const car = player.car;
    // A dark strip keeps the numbers readable over the grass.
    context.fillStyle = 'rgba(14,20,32,0.66)';
    context.fillRect(0, 0, FIELD.width, 62);
    context.textBaseline = 'top';
    text(lapLabel(`${Math.min(player.lap, LAPS)}/${LAPS}`), 24, 14, 30, PALETTE.text, 'left', 700);
    const posColor = player.position === 1 ? PALETTE.gold : PALETTE.text;
    text(posLabel(ordinal(player.position)), 24, 42, 20, posColor, 'left', 700);
    text(timeLabel(formatTime(state.time)), FIELD.width / 2, 12, 26, PALETTE.text, 'center', 700);
    text(bestLabel(formatTime(state.bestLap)), FIELD.width / 2, 40, 18, PALETTE.muted, 'center');
    const kmh = Math.round(Math.abs(car.speed) * 0.68);
    text(speedLabel(String(kmh)), FIELD.width - 24, 6, 44, PALETTE.text, 'right', 700);
    text('km/h', FIELD.width - 24, 50, 14, PALETTE.muted, 'right');
    // Boost meter: orange while a pad is firing.
    if (car.boost > 0) {
      context.fillStyle = PALETTE.boost;
      context.fillRect(FIELD.width - 164, 56, 140 * (car.boost / 0.9), 5);
    }
    drawMinimap(state.racers);
    // Hints along the bottom, off the road, only while the race is young: the grandstands
    // sit down there too, so the hint carries its own dark pill to stay readable.
    if (screen === SCREEN_PLAY && state.time < 8) {
      context.fillStyle = 'rgba(14,20,32,0.66)';
      context.fillRect(16, FIELD.height - 34, 486, 26);
      text('↑ accelerate · ↓ brake · ← → steer · Space drift · P pause', 24, FIELD.height - 26, 15, 'rgba(238,241,245,0.85)', 'left');
    }
    // Messages: a lap, the final lap, the wrong way.
    if (state.messageTime > 0 && state.message) {
      const alpha = Math.min(1, state.messageTime);
      context.fillStyle = `rgba(242,201,76,${alpha})`;
      context.font = `700 52px ${FONT}`;
      context.textAlign = 'center';
      context.fillText(state.message, FIELD.width / 2, 150);
    }
    if (player.wrongWay > 1.2) {
      context.fillStyle = '#e5534b';
      context.font = `700 40px ${FONT}`;
      context.textAlign = 'center';
      context.fillText('WRONG WAY — TURN AROUND', FIELD.width / 2, 210);
    }
  }

  function drawPanel(title, lines, prompt, accent) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(14,20,32,0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 82, 46, accent || PALETTE.text, 'center', 700);
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 21, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 23, PALETTE.gold, 'center', 700);
  }

  /** Paint one frame: the field, the cars, then the HUD or a panel for the screen. */
  function draw(state, screen, best, countdown) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    context.drawImage(staticLayer, 0, 0);
    drawParticles(state.particles);
    // The back of the field first, so nearer cars overlap farther ones.
    const ordered = [...state.cars].sort((a, b) => a.y - b.y);
    for (const car of ordered) drawCar(car);
    if (screen === SCREEN_TITLE) {
      drawPanel(
        'EMBERLINE GP',
        [
          'Five laps of the Emberline Circuit against three rivals.',
          'Brake early for the hairpin, ride the orange boost pads,',
          'and mind the grass — it eats your speed.',
          `Best race: ${formatTime(best)}`,
        ],
        'Press Enter or click to race',
      );
      return;
    }
    drawHud(state, screen);
    if (screen === SCREEN_COUNTDOWN) {
      context.fillStyle = 'rgba(14,20,32,0.35)';
      context.fillRect(0, 0, FIELD.width, FIELD.height);
      context.fillStyle = countdown === 'GO' ? PALETTE.gold : PALETTE.text;
      context.font = `700 120px ${FONT}`;
      context.textAlign = 'center';
      context.fillText(countdown, FIELD.width / 2, FIELD.height / 2 + 40);
      return;
    }
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The field is waiting for you.'], 'Press P to resume');
      return;
    }
    if (screen === SCREEN_OVER) {
      const player = state.player;
      const lines = [
        `Total time ${formatTime(state.time)}   ·   Best lap ${formatTime(state.bestLap)}`,
        `Lap times: ${player.lapTimes.map((t) => formatTime(t)).join('  ·  ')}`,
        `Cobalt ${formatTime(state.racers[1].finishTime)}   ·   Solar ${formatTime(state.racers[2].finishTime)}   ·   Violet ${formatTime(state.racers[3].finishTime)}`,
        '',
      ];
      const title = player.position === 1 ? 'YOU WIN THE EMBERLINE GP' : `${ordinal(player.position).toUpperCase()} PLACE`;
      drawPanel(title, lines, 'Press Enter to race again', player.position === 1 ? PALETTE.gold : PALETTE.text);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
