type Brush = CanvasRenderingContext2D;
type Point = { x: number; y: number; radius: number };

// Distance from the outside edge at successive heights. A negative value takes
// the water off the glass. The smaller channels only appear on wider panes.
const tracks = {
  left: [
    [54, 52, 55, 53, 59, 61, 60, 58, 49, 47, 46, 39, 38, 41, 39, 37, 42, 41, 40],
    [29, 28, 26, 27, 22, 20, 20, 17, 9, 7, -5, -10],
  ],
  right: [
    [51, 53, 52, 56, 58, 57, 58, 63, 64, 65, 68, 66, 62, 61, 62, 60, 55, 54, 56],
    [33, 30, 31, 28, 27, 26, 22, 21, 21, 17, 12, 10, 9, 4, -6, -10],
  ],
  // Give one side of a narrow phone a clear exit instead of framing the text.
  phoneRight: [[35, 34, 38, 42, 57, 63, 65, 57, 54, 56, 49, 31, 25, 4, -12]],
};

// Small pinned beads, measured from the outside edge. Leave areas of dry glass.
const beads = {
  left: [[22, 73, 5.2], [76, 38, 3.7], [32, 28, 2.5], [65, 85, 7.5], [72, 14, 6], [19, 61, 2]],
  right: [[30, 48, 4.2], [73, 18, 6.4], [42, 81, 3.2], [18, 86, 7.2], [38, 30, 2.6], [78, 66, 4]],
};

function curve(xs: number[], t: number) {
  const i = Math.floor(t);
  const at = (k: number) => xs[Math.max(0, Math.min(xs.length - 1, i + k))];
  const a = at(-1), b = at(0), c = at(1), d = at(2);
  const f = t - i;
  return b + 0.5 * f * (c - a + f * (2*a - 5*b + 4*c - d + f * (3*(b - c) + d - a)));
}

// The bright reflection and the darker refracted rim share the same blue tint.
function bead(ctx: Brush, x: number, y: number, radius: number, blue: string, stretch = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(radius, radius * stretch);
  ctx.beginPath();
  ctx.moveTo(-0.04, -1);
  ctx.bezierCurveTo(0.53, -1.03, 0.96, -0.42, 1, 0.13);
  ctx.bezierCurveTo(1.06, 0.74, 0.49, 1.04, -0.07, 1);
  ctx.bezierCurveTo(-0.77, 0.96, -1.07, 0.6, -0.98, 0);
  ctx.bezierCurveTo(-0.92, -0.48, -0.65, -0.97, -0.04, -1);
  const lens = ctx.createRadialGradient(-0.21, -0.26, 0, 0, 0.06, 1.05);
  lens.addColorStop(0, "#ebfbff");
  lens.addColorStop(0.53, blue);
  lens.addColorStop(0.82, "#7cbacc");
  lens.addColorStop(0.93, "#35728c");
  lens.addColorStop(0.99, "#c3f5ff");
  ctx.fillStyle = lens;
  ctx.fill();
  ctx.fillStyle = "#ffffffea";
  ctx.beginPath();
  ctx.ellipse(-0.36, -0.5, 0.29, 0.14, -0.75, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-0.56, 0.66);
  ctx.quadraticCurveTo(0.2, 1.12, 0.72, 0.4);
  ctx.quadraticCurveTo(0, 0.78, -0.56, 0.66);
  ctx.fill();
  ctx.restore();
}

// Trace both banks of a rivulet. Varying the width along its length lets a
// travelling bulge taper into the water behind it, even around a bend.
function ribbon(ctx: Brush, points: Point[], blue: string) {
  function band(left: number, right: number, color: string) {
    ctx.beginPath();
    for (const p of points) ctx.lineTo(p.x + p.radius * left, p.y);
    for (let i = points.length - 1; i >= 0; i--) {
      const p = points[i];
      ctx.lineTo(p.x + p.radius * right, p.y);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }
  band(-1.08, 1.14, "#3b7b953d");
  band(-1, 1, "#609bb5");
  band(-0.88, 0.8, blue);
  band(-0.7, -0.42, "#ffffffea");
  band(-0.42, 0.32, "#ffffff68");
  band(0.7, 0.88, "#34789669");
  band(0.94, 1, "#e5ffff");
}

export function rainOnGlass(canvas: HTMLCanvasElement, right: boolean) {
  const ctx = canvas.getContext("2d");
  const { clientWidth: w, clientHeight: h } = canvas;
  const backing = document.createElement("canvas");
  const still = backing.getContext("2d");
  if (!ctx || !still || !w || !h) return () => {};
  const ratio = Math.min(2, Math.max(1.5, window.devicePixelRatio));
  backing.width = canvas.width = Math.round(w * ratio);
  backing.height = canvas.height = Math.round(h * ratio);
  still.scale(ratio, ratio);
  ctx.scale(ratio, ratio);
  const blue = getComputedStyle(canvas).color;
  const side = right ? "right" : "left";
  const scale = Math.min(1.15, 0.3 + w / 300);
  const fromEdge = (x: number) => w * (right ? 1 - x / 100 : x / 100);
  const guides = right && w < 44 ? tracks.phoneRight : tracks[side];
  const channels = guides.slice(0, w >= 135 ? 2 : 1).map((guide, i) => {
    const seed = (right ? 14 : 0) + i * 5;
    const radius = scale * (i ? 1.48 : 2.28);
    const length = h * (guide.length - 1) / 18;
    const point = (y: number): Point => {
      const n = y + seed * 25;
      const x = fromEdge(curve(guide, y / h * 18));
      const drift = 3 * Math.sin(n / 31) + 1.5 * Math.sin(n / 14)
        + 0.7 * Math.sin(n / 5.9) + 0.25 * Math.sin(n / 3.1);
      const width = 1 + 0.32 * Math.sin(n / 43) + 0.23 * Math.sin(n / 17) + 0.12 * Math.sin(n / 6);
      return { x: x + scale * drift, y, radius: radius * width };
    };

    // Cache the stationary tracks and beads, including the paused first frame.
    const path: Point[] = [];
    for (let y = -2; y <= length + 3; y += 2) path.push(point(y));
    still.globalAlpha = i ? 0.59 : 0.72;
    ribbon(still, path, blue);

    return (time: number) => {
      // A drop catches briefly, then slips forward. Bound speed in CSS pixels
      // per second so a taller monitor doesn't turn a trickle into a downpour.
      const size = scale * (i ? 5.1 : 8.2);
      const trail = size * 8;
      const span = length + trail + size * 4;
      const pace = i ? 16 : right ? 21 : 24;
      const phase = (time * pace / span + (right ? 0.33 : 0.68) + i * 0.5) % 1;
      const cycles = Math.PI * (i ? 6 : 8);
      const angle = phase * cycles;
      const y = span * (phase + 0.82 * Math.sin(angle) / cycles) - size * 2;
      if (y > length + trail || y < -size) return;

      // Surface tension rounds the leading edge. Faster water draws a longer,
      // thinner wake. Both sides stay on the same curved track as the stream.
      const speed = 0.5 + 0.5 * Math.cos(angle);
      const head = size * (1 - 0.24 * speed);
      const wake: Point[] = [];
      for (let j = -80; j <= 16; j++) {
        const dy = j / 10;
        const p = point(y + dy * size);
        const spread = dy < 0 ? 1.15 + speed * 1.6 : 0.82;
        const bulge = Math.exp(-((dy / spread) ** 2));
        const fade = dy < 0 ? (1 + dy / 8) ** 2 : 1 - dy / 1.6;
        p.radius = p.radius * fade + (head - p.radius * fade) * bulge;
        wake.push(p);
      }
      ctx.globalAlpha = 0.91;
      ribbon(ctx, wake, blue);
      const glint = point(y - size * 0.36);
      ctx.beginPath();
      ctx.ellipse(glint.x - head * 0.36, glint.y, head * 0.19, size * 0.32, 0.35, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffffed";
      ctx.fill();
    };
  });

  still.globalAlpha = 0.83;
  for (const [x, y, r] of beads[side].slice(0, w < 44 ? 2 : w < 135 ? 4 : 6)) {
    const radius = Math.max(1.4, r * scale);
    bead(still, fromEdge(x), h * y / 100, radius, blue, 1 + r / 36);
    if (w > 100 && r > 6) {
      bead(still, fromEdge(x) - 1.4 * radius, h * y / 100 - 2.6 * radius, radius * 0.32, blue);
    }
  }

  return (time: number) => {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "copy";
    ctx.drawImage(backing, 0, 0, w, h);
    ctx.globalCompositeOperation = "source-over";
    for (const draw of channels) draw(time);
  };
}
