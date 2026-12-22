  'use strict';

  /* v0.67: FAST START. On the published site (tools/make_public_site.py) the pictures and sounds are not base64 text inside the code but raw
     bytes in pack files, the ground is already painted (world file), and window.PF (a few lines in index.html) fetches them; here they are
     '@pack:n' references. In this single file PF does not exist and everything works as before. */
  const PF = window.PF || null;
  // v0.153 (his note: the first seconds after opening were heavy): every picture the game loads is counted until it is decoded and
  // prepared (its onload has run), so ENTER waits on the title screen until all the work is done instead of doing it while he plays
  const PEND = { n: 0 };
  const Image = function (w, h) {
    const im = new window.Image(w, h); PEND.n++;
    let done = false; const end = () => { if (done) return; done = true; setTimeout(() => { PEND.n--; }, 0); };
    im.addEventListener('load', end); im.addEventListener('error', end);
    return im;
  };
  const IMG = (v) => v[0] === '@' ? PF.url(v) : 'data:image/png;base64,' + v;
  function BYTES(v) {
    if (v[0] === '@') return PF.bytes(v);
    const bin = atob(v), arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr.buffer;
  }
  // work that is not needed for the first picture waits here and runs piece by piece once the game is on the screen
  const LATER = (() => {
    const q = []; let on = false, all = 0, ran = 0, over = false;
    const idle = window.requestIdleCallback ? (f) => requestIdleCallback(f, { timeout: 250 }) : (f) => setTimeout(f, 16);
    const step = () => { const f = q.shift(); if (!f) { on = false; over = true; return; } try { f(); } catch (e) { console.error(e); } ran++; idle(step); };
    return {
      add(f) { q.push(f); all++; over = false; },
      ready: () => over && q.length === 0 && PEND.n === 0 && WATER.ready(),   // v0.153 (the water is built in small steps after its task)
      progress: () => all ? Math.min(99, Math.round(ran / all * 90 + (PEND.n === 0 ? 9 : 0))) : 0,
      go() { if (on) return; on = true; (PF ? PF.lazy : Promise.resolve()).then(() => idle(step), () => idle(step)); }
    };
  })();

  /* ===========================================================================
     SECTION 1: CONFIG — WORLD CONSTANTS, ZOOM MODES & TIME-OF-DAY PRESETS
     =========================================================================== */
  // v0.23: trees are drawn this many times bigger than their 48x56 / 38x56 base design (native pixels, not upscaled). 2.3 makes an oak ~129px tall: about 2.3x the farmer (56px) and ~1.75x the horse with its rider (74px)
  const TREE_SCALE = 2.3;
  // v0.24: the farmer's house (static picture for now; the door will be animated from a video later)
  const FARMHOUSE = {
    x: 470, y: 540,            // center of the bottom of the stone foundation (ground line, Y-sort key)
    ax: 143, ay: 220,          // that point inside the sprite (287x244)
    w: 287, h: 244,
    wallL: 10, wallR: 277,     // walls inside the sprite (collision)
    depth: 60,                 // collision depth behind the front wall
    doorX: 144, doorTop: 137, doorBot: 197   // door inside the sprite (for the door video later)
  };
  // v0.33: chicken coop - across the north-south road from the house (the road runs between them), front facade facing the camera.
  // Sprite = Gemini picture sampled 1:1 on its own pixel grid (tools/pixel_grid_sample.py), so every pixel stays crisp.
  const COOP = {
    x: 843, y: 476,            // v0.36: where Gemini put it - back-left inside the pen
    ax: 71, ay: 126,           // that point inside the sprite (142x129)
    w: 142, h: 129,
    wallL: 7, wallR: 135,      // walls inside the sprite (collision)
    depth: 40                  // collision depth behind the front wall
  };
  // v0.34: the chickens' fenced pen around the coop - wooden posts + chicken wire, gate in the front fence facing the road.
  // Gate closed: the flock stays inside. Gate open: they wander out and spread over the whole farm.
  const PEN = {
    x0: 738, x1: 1098,         // v0.36: outer edges of the side columns (Gemini's full-pen proportions, 360 wide)
    yBack: 412, yFront: 552,   // ground lines of the back and front fence rows
    gateX: 887,                // left edge of the gate piece (its hinge post) in the front row; opening gateX+8 .. gateX+48
    sideYs: [432, 552],        // corner posts; v0.35 sides = Gemini's top-down side run (stacked post segments), tiled
    gateOpen: false,
    inside(x, y) { return x > this.x0 + 6 && x < this.x1 - 6 && y > this.yBack + 2 && y < this.yFront - 1; },
    gateIn() { return { x: this.gateX + 28, y: this.yFront - 12 }; },     // just inside the gate
    gateOut() { return { x: this.gateX + 28, y: this.yFront + 22 }; },    // just outside (on the road)
    nearGate(x, y) { return Math.abs(x - (this.gateX + 28)) < 34 && Math.abs(y - this.yFront) < 26; }
  };

  const CONFIG = {
    TILE: 16,
    COLS: 120,       // v0.53: the world grew 384 px east (room for the farm's animal quarter)
    ROWS: 120,       // v0.104: the world grew 768 px south (the forest lake)
    WORLD_W: 120 * 16, // 1920 world pixels (v0.53: was 1536; the river, lake and east woods moved 384 px east)
    WORLD_H: 120 * 16, // 1920 world pixels (v0.104: was 1152)
    OLD_H: 1152,       // the world before v0.104: all that stood there is still made exactly as it was

    PLAYER_WALK_SPEED: 74,
    PLAYER_RUN_SPEED: 126,
    CAMERA_LERP: 8.0,

    // Three Crisp Zoom Presets (Start at 1.5x Classic so the custom farmer shines!)
    ZOOMS: [
      { label: '1.0x', name: 'Wide Valley',    baseShort: 360 },
      { label: '1.5x', name: 'Classic',        baseShort: 240 },
      { label: '2.2x', name: 'Hero Close-Up',  baseShort: 164 }
    ],

    // Exact 1-pixel surface IDs in WORLD_GEN.surfaceMap
    SURF: {
      GRASS: 0,
      DIRT: 1,
      WATER: 2,
      BANK: 3,
      BRIDGE: 4,
      YARD: 5          // v0.51: the farm's trodden earth (bare dirt in the yard and the pen)
    },

    // Crafted Wooden Plank Bridge spanning the smooth curving river
    BRIDGE: {
      x: 1598,                 // v0.53: moved with the river +384 (v0.35: 1214)
      y: 536,
      w: 120,
      h: 44,
      walkYTop: 543,
      walkYBot: 574
    },

    // Central welcoming Farm Clearing
    YARD: {
      cx: 672,
      cy: 548,
      rx: 58,
      ry: 48
    },

    // Four Time-of-Day atmospheric lighting presets
    TIMES: [
      {
        id: 'dawn',
        label: 'DAWN',
        dotColor: '#ff9e8a',
        tint: [215, 118, 108],
        tintAlpha: 0.17,
        darkAlpha: 0.14,
        lantern: 0.25,
        fireflies: 0.35,
        butterflies: 0.4,
        cloudAlpha: 0.08
      },
      {
        id: 'day',
        label: 'DAY',
        dotColor: '#f5c84c',
        tint: [255, 245, 210],
        tintAlpha: 0.0,
        darkAlpha: 0.0,
        lantern: 0.0,
        fireflies: 0.0,
        butterflies: 1.0,
        cloudAlpha: 0.13
      },
      {
        id: 'sunset',
        label: 'SUNSET',
        dotColor: '#f27c38',
        tint: [212, 92, 34],
        tintAlpha: 0.29,
        darkAlpha: 0.24,
        lantern: 0.65,
        fireflies: 0.72,
        butterflies: 0.15,
        cloudAlpha: 0.08
      },
      {
        id: 'night',
        label: 'NIGHT',
        dotColor: '#8cb8ff',
        tint: [14, 24, 58],
        tintAlpha: 0.0,
        darkAlpha: 0.72,
        lantern: 1.0,
        fireflies: 1.0,
        butterflies: 0.0,
        cloudAlpha: 0.0
      }
    ]
  };

  /* v0.127/v0.128: the OLD STONE BRIDGE (Gemini, tools/build_stone_bridge.py -> assets/bridge/game/). v0.128: the simple bridge
     without walls (the user's choice): ONE picture at (x, y), sorted just before the walking band (a FRONT picture, drawn after
     the band, is still supported if STONE_BRIDGE_B64.front exists). One walks on the band bandTop..bandBot over the stone part
     stone[0]..stone[1]; lift[] = how much higher the road is there than at the ends (whoever stands on it is drawn that much higher).
     top/hole = the picture's solid part per column (the water is not drawn under it, but it is inside the arch). water = the wall's foot in the river.
     The old wooden bridge (CONFIG.BRIDGE) stays as the reserved area of the map, so nothing else on the map moved. */
  const STONE_BRIDGE = {"x":1531,"y":519,"w":248,"h":85,"lift":[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,-0.08,-0.18,-0.23,-0.23,-0.23,-0.23,-0.23,-0.15,0.05,0.24,0.34,0.43,0.71,1.01,1.31,1.61,1.91,2.21,2.61,2.88,3.08,3.38,3.63,3.83,4.17,4.53,4.81,5.23,5.59,5.98,6.39,6.74,7.04,7.34,7.61,7.91,8.21,8.57,8.99,9.36,9.67,10.06,10.35,10.66,10.89,11.09,11.29,11.49,11.64,11.8,12.08,12.38,12.61,12.9,13.2,13.5,13.78,13.91,14.01,14.11,14.17,14.26,14.46,14.66,14.86,15.04,15.24,15.44,15.6,15.64,15.64,15.64,15.64,15.65,15.75,15.85,15.95,16.05,16.15,16.25,16.34,16.38,16.38,16.38,16.38,16.38,16.38,16.38,16.35,16.25,16.15,16.05,15.95,15.85,15.75,15.66,15.64,15.64,15.64,15.64,15.6,15.42,15.22,15.04,14.84,14.64,14.44,14.24,14.17,14.12,14.02,13.93,13.78,13.51,13.21,12.91,12.61,12.38,12.1,11.8,11.63,11.48,11.28,11.08,10.88,10.67,10.38,10.07,9.68,9.37,9.0,8.59,8.22,7.91,7.64,7.34,7.04,6.74,6.39,5.98,5.59,5.27,4.86,4.54,4.18,3.84,3.64,3.38,3.09,2.9,2.59,2.19,1.89,1.59,1.3,1.07,0.77,0.51,0.41,0.31,0.13,-0.07,-0.27,-0.29,-0.29,-0.29,-0.29,-0.26,-0.18,-0.18,-0.18,-0.18,-0.18,-0.18,-0.18,-0.18,-0.18,-0.18,-0.18,-0.18,-0.18,-0.18,-0.18,-0.18,-0.18,-0.18,-0.18,-0.18,-0.18,-0.18,-0.18,-0.18,-0.18,-0.18,-0.18,-0.18,-0.18,-0.18,-0.18,-0.18,-0.18,-0.18,-0.18,-0.18,-0.18,-0.18,-0.18,-0.18,-0.18],"top":[552,553,552,553,552,553,552,553,553,551,548,547,548,549,546,547,545,545,545,545,544,543,544,545,542,542,543,541,542,541,539,537,536,535,534,534,534,534,534,534,534,534,535,535,535,534,534,534,534,534,534,534,534,533,532,532,532,532,531,531,531,531,531,530,530,530,529,528,528,528,528,527,527,527,527,526,526,525,525,524,524,524,524,523,523,523,523,522,522,522,522,522,521,521,521,520,520,520,520,520,520,520,520,520,519,519,519,519,519,519,519,519,519,519,519,519,519,519,519,519,519,519,519,519,519,519,519,519,519,519,519,519,519,519,519,519,519,519,519,519,519,519,519,520,520,520,520,520,520,520,520,520,521,521,521,522,522,522,522,523,523,523,523,523,524,524,524,524,525,525,526,526,526,527,527,527,528,528,528,528,529,530,530,530,531,531,531,531,531,532,532,532,532,533,534,534,534,534,534,534,534,534,535,535,535,535,534,534,534,534,534,534,535,535,536,537,542,539,539,541,542,540,542,543,543,545,544,544,544,542,544,547,548,549,550,547,548,553,554,554,552,553,552,553,554,553,554,9999],"hole":[-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,603,598,592,591,590,589,588,587,586,585,585,585,584,584,583,582,581,582,581,581,581,580,580,580,580,580,580,579,579,580,579,579,579,579,578,579,580,580,580,580,580,580,580,579,578,579,579,579,579,580,579,579,580,580,580,580,580,580,581,581,581,582,581,582,583,584,584,585,585,585,586,587,588,589,590,592,594,598,603,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1],"water":604,"stone":[1562,1743],"bandTop":557,"bandBot":567,"arch":[1614,1694]};
  const STONE_BRIDGE_B64 = { ground: "@0:0", back: "@0:1" };
  /* v0.133: the LAKE JETTY picture (Gemini, tools/build_jetty.py): 148 x 181 true pixels at (x, y). Parts in picture px: the walkway's
     planks walk[0]..walk[1], rows 0..deck[2]; the deck's planks deck[0]..deck[1], rows deck[2]..deck[3]; the water line at row water.
     It replaces the jetty painted by code (FOREST_LAKE.JETTY stays as the map's reserved area). No lantern on it for now (the user). */
  const JETTY_PIC = { x: 936, y: 1344, w: 148, h: 181, walk: [54, 95], deck: [3, 145, 118, 160], water: 176 };
  const JETTY_B64 = "@0:2";
  const BOAT_PIC = { w: 77, h: 46, ring: [2, 9], at: [1088, 1500], tie: [1077, 1497], keel: 40 };   // v0.135: the rowboat (tools/build_boat.py), drawn mirrored (bow to the left): its bow ring at 'at' (world), tied to the jetty's front-right bollard at 'tie'
  const BOAT_B64 = "@0:3";
  const LANTERN_ON = false;   // v0.133: the jetty's lantern comes back later, on its own
  function bridgeLift(x, y) {   // how high the road lifts whoever stands at (x, y)
    const B = STONE_BRIDGE, i = x - B.x;
    if (i < 0 || i >= B.w - 1 || y < B.bandTop - 4 || y > B.bandBot + 3 || x < B.stone[0] - 6 || x > B.stone[1] + 6) return 0;
    const k = Math.floor(i), f = i - k; return Math.round(B.lift[k] * (1 - f) + B.lift[k + 1] * f);
  }
  function bridgeHole(x, y) {   // v0.129: inside the arch's opening (the river flows on there, even where the walking band is marked)
    const B = STONE_BRIDGE, i = x - B.x; return i >= 0 && i < B.w && B.hole[i] >= 0 && y >= B.hole[i] && y <= B.water + 2;
  }
  function bridgeSolid(x, y) {   // a pixel the bridge covers (not the arch's opening)
    const B = STONE_BRIDGE, i = x - B.x; if (i < 0 || i >= B.w) return false;
    return y >= B.top[i] && y <= B.water && !(B.hole[i] >= 0 && y >= B.hole[i]);
  }

  function createRNG(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  // Smooth minimum for organic river-to-lake and road-junction blending
  function smin(a, b, k) {
    const h = Math.max(k - Math.abs(a - b), 0) / k;
    return Math.min(a, b) - h * h * k * 0.25;
  }

  // Deterministic 2D integer hash (0..255) for crisp pixel-art micro-texture
  function hash2D(x, y) {
    let h = (x * 374761393 + y * 668265263) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) & 255;
  }

  // 2x2 Bayer matrix (0..3) for ordered pixel-art dithering (zero blur!)
  const BAYER2 = [0, 2, 3, 1];
  function bayer2(x, y) {
    return BAYER2[((y & 1) << 1) | (x & 1)];
  }

  // v0.51: smooth value noise (0..1, cell size s px) - organic patch shapes for the farmyard earth
  function vnoise(x, y, s) {
    const gx = x / s, gy = y / s, xi = Math.floor(gx), yi = Math.floor(gy);
    let fx = gx - xi, fy = gy - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const a = hash2D(xi * 31 + 7, yi * 17 + 3), b = hash2D(xi * 31 + 38, yi * 17 + 3);
    const c = hash2D(xi * 31 + 7, yi * 17 + 20), d = hash2D(xi * 31 + 38, yi * 17 + 20);
    const top = a + (b - a) * fx, bot = c + (d - c) * fx;
    return (top + (bot - top) * fy) / 255;
  }

  // v0.84: the colours of the water, from the edge (0) to the deepest (9), and how deep a pixel LOOKS (d = its distance from the bank)
  const WATER_PAL = [[216, 244, 238], [122, 210, 198], [93, 193, 194], [73, 174, 188], [60, 155, 180], [48, 136, 171], [40, 118, 159], [34, 102, 146], [30, 88, 132], [27, 77, 119]];
  // v0.85: how wide the sand is at the water's edge here (0 = the grass goes down to the water)
  function beachWidth(x, y) {
    const n = vnoise(x + 211, y + 77, 50);
    const lk = y > 1300 ? FOREST_LAKE.beach(x, y) : 0;   // v0.104: the lake's own beaches
    return n < 0.43 && lk < 0.5 ? 0 : clamp((n - 0.43) * 30, 0, 8.5) + lk + (vnoise(x + 3, y + 8, 6) - 0.5) * 3.4;
  }
  function waterDepth(x, y, d) {
    if (d > 9 && FOREST_LAKE.inBox(x, y)) {       // v0.104: the big lake is not one dark plate: it deepens slowly, with shoals and hollows
      const big = FOREST_LAKE.still(x, y); if (big > 0) d += (9 + (1 - Math.exp((9 - d) / 24)) * 17 + (vnoise(x + 31, y + 77, 110) - 0.5) * 22 * clamp((d - 9) / 14, 0, 1) - d) * big;
    }
    const f = clamp((d - 3) / 10, 0, 1);
    return Math.max(0, d + ((vnoise(x + 13, y + 57, 34) - 0.5) * 13 + (vnoise(x + 5, y + 91, 11) - 0.5) * 4) * f);
  }


  /* v0.104: THE FOREST LAKE - the river now runs on south, through deep woods, into a big lake (about 1000 x 450 px). Its shore is a hand-drawn
     closed curve roughened by noise, with bays, spits and an island; every pixel near it gets its true distance to the shore (a distance
     transform), so that banks, sand, foam and depth come out as on the river. Its still west end is a swamp. */
  const FOREST_LAKE = (() => {
    const X0 = 400, Y0 = 1250, X1 = 1570, Y1 = 1880, BW = X1 - X0, BH = Y1 - Y0;
    const SHORE = [[1452, 1408], [1498, 1468], [1478, 1540], [1516, 1610], [1490, 1684], [1412, 1730], [1326, 1772], [1234, 1770], [1168, 1722], [1104, 1686],
      [1040, 1716], [968, 1778], [860, 1800], [752, 1768], [692, 1712], [630, 1738], [566, 1790], [494, 1758], [458, 1676], [500, 1606], [470, 1524], [540, 1452],
      [632, 1424], [700, 1456], [764, 1430], [820, 1378], [914, 1366], [980, 1352], [1062, 1368], [1124, 1334], [1208, 1338], [1266, 1388], [1330, 1354], [1400, 1362]];
    const ISLE = { x: 930, y: 1602, rx: 64, ry: 38 };
    const JETTY = { x: 1010, y0: 1346, y1: 1424, hw: 15, dw: 44, dh: 36 };   // the walkway's middle, where it starts, where its deck starts; half width, the deck's half width and depth
    const path = (() => {                        // closed Catmull-Rom curve through the points
      const out = [], n = SHORE.length;
      for (let i = 0; i < n; i++) { const a = SHORE[(i + n - 1) % n], b = SHORE[i], c = SHORE[(i + 1) % n], d = SHORE[(i + 2) % n];
        for (let k = 0; k < 10; k++) { const t = k / 10, f = (j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t); out.push([f(0), f(1)]); } }
      return out;
    })();
    // exact squared distance along one line (Felzenszwalb)
    function edt(f, n, step, off, v, z, d) {
      let k = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20;
      for (let q = 1; q < n; q++) {
        let s; do { const r = v[k]; s = (f[off + q * step] + q * q - f[off + r * step] - r * r) / (2 * q - 2 * r); } while (s <= z[k] && --k > -1);
        k++; v[k] = q; z[k] = s; z[k + 1] = 1e20;
      }
      k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const r = v[k]; d[q] = (q - r) * (q - r) + f[off + r * step]; }
      for (let q = 0; q < n; q++) f[off + q * step] = d[q];
    }
    let sd = null;
    function build() {
      const c = document.createElement('canvas'); c.width = BW; c.height = BH; const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.beginPath(); path.forEach((q, i) => i ? g.lineTo(q[0] - X0, q[1] - Y0) : g.moveTo(q[0] - X0, q[1] - Y0)); g.closePath(); g.fill();
      g.fillStyle = '#000'; g.beginPath(); g.ellipse(ISLE.x - X0, ISLE.y - Y0, ISLE.rx, ISLE.ry, -0.12, 0, 7); g.ellipse(ISLE.x - X0 + 34, ISLE.y - Y0 + 18, 40, 24, 0.2, 0, 7); g.fill();
      const im = g.getImageData(0, 0, BW, BH).data, a = new Float32Array(BW * BH), b = new Float32Array(BW * BH), IN = 1e9;
      for (let y = 0; y < BH; y++) for (let x = 0; x < BW; x++) {
        const X = x + X0, Y = y + Y0, calm = clamp(Math.abs(X - JETTY.x) / 60 - 0.4, 0.15, 1);   // a quiet shore at the jetty
        const wx = Math.round(x + ((vnoise(X, Y, 52) - 0.5) * 34 + (vnoise(X + 9, Y + 4, 17) - 0.5) * 11) * calm), wy = Math.round(y + ((vnoise(X + 400, Y + 90, 52) - 0.5) * 30 + (vnoise(X + 60, Y + 7, 17) - 0.5) * 11) * calm);
        const wet = wx >= 0 && wy >= 0 && wx < BW && wy < BH && im[(wy * BW + wx) * 4] > 128 && im[(wy * BW + wx) * 4 + 3] > 128;
        a[y * BW + x] = wet ? 0 : IN; b[y * BW + x] = wet ? IN : 0;
      }
      const m = Math.max(BW, BH), v = new Int32Array(m + 1), z = new Float64Array(m + 2), d = new Float64Array(m);
      for (const f of [a, b]) { for (let x = 0; x < BW; x++) edt(f, BH, BW, x, v, z, d); for (let y = 0; y < BH; y++) edt(f, BW, 1, y * BW, v, z, d); }
      sd = new Float32Array(BW * BH); for (let i = 0; i < sd.length; i++) sd[i] = Math.sqrt(a[i]) - Math.sqrt(b[i]) + (a[i] > 0 ? -0.5 : 0.5);
    }
    const inBox = (x, y) => x >= X0 && y >= Y0 && x < X1 && y < Y1;
    function dist(x, y) { if (!inBox(x, y)) return 999; if (!sd) build(); return sd[(y - Y0) * BW + x - X0]; }
    // 0 = clear lake, 1 = swamp (its west end; the border is uneven)
    function swamp(x, y) {
      if (x > 860 || y < 1330) return 0;
      const n = (vnoise(x + 70, y + 20, 60) - 0.5) * 90 + (vnoise(x + 7, y + 3, 18) - 0.5) * 26, t = clamp((700 + (y - 1620) * 0.30 - x + n) / 110 + 0.5, 0, 1);
      return t * t * (3 - 2 * t);
    }
    const still = (x, y) => clamp((1500 - x) / 90, 0, 1) * clamp((y - 1330) / 30, 0, 1);   // 0 = still the river, 1 = the lake
    function beach(x, y) { let w = 0; for (const [bx, by, r, m] of [[1440, 1716, 120, 13], [920, 1800, 110, 10], [1512, 1560, 80, 9], [1070, 1712, 60, 7]]) { const q = 1 - Math.hypot(x - bx, y - by) / r; if (q > 0) w = Math.max(w, m * Math.min(1, q * 2)); } return w * (0.75 + vnoise(x, y, 14) * 0.5); }
    // the glades kept open in the woods: the jetty's, the eastern one with its ring of mushrooms, a western one
    const hush = (x, y) => y < 1250 ? 1 : 1 - 0.72 * still(x, y);
    const busy = (x, y) => Math.abs(x - JETTY.x) < 24 && y > 1300 && y < JETTY.y1;
    const GLADES = [[1010, 1322, 96, 46], [1690, 1610, 112, 84], [230, 1500, 96, 74], [1200, 1845, 90, 34]];
    const glade = (x, y) => { let g = 0; for (const [gx, gy, rx, ry] of GLADES) g = Math.max(g, 1 - Math.hypot((x - gx) / rx, (y - gy) / ry)); return g; };
    return { hush, busy, still, beach, glade, GLADES, X0, Y0, X1, Y1, ISLE, JETTY, inBox, dist, swamp, free: () => { sd = null; } };
  })();

  /* ===========================================================================
     SECTION 2: SPLINE MATH — CATMULL-ROM CURVES & SPATIAL DISTANCE FIELDS
     =========================================================================== */
  const SPLINE = (() => {
    function catmullRom(p0, p1, p2, p3, t) {
      const t2 = t * t;
      const t3 = t2 * t;
      const evalAxis = (v0, v1, v2, v3) =>
        0.5 * (
          (2 * v1) +
          (-v0 + v2) * t +
          (2 * v0 - 5 * v1 + 4 * v2 - v3) * t2 +
          (-v0 + 3 * v1 - 3 * v2 + v3) * t3
        );
      return {
        x: evalAxis(p0[0], p1[0], p2[0], p3[0]),
        y: evalAxis(p0[1], p1[1], p2[1], p3[1]),
        r: evalAxis(p0[2], p1[2], p2[2], p3[2])
      };
    }

    function sampleSpline(ctrlPts, stepsPerSpan = 14) {
      const pts = [];
      const n = ctrlPts.length;
      for (let i = 0; i < n - 1; i++) {
        const p0 = ctrlPts[Math.max(0, i - 1)];
        const p1 = ctrlPts[i];
        const p2 = ctrlPts[i + 1];
        const p3 = ctrlPts[Math.min(n - 1, i + 2)];
        for (let s = 0; s < stepsPerSpan; s++) {
          pts.push(catmullRom(p0, p1, p2, p3, s / stepsPerSpan));
        }
      }
      const last = ctrlPts[n - 1];
      pts.push({ x: last[0], y: last[1], r: last[2] });

      const segments = [];
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const lenSq = dx * dx + dy * dy;
        const len = Math.sqrt(lenSq) || 1;
        segments.push({
          ax: a.x, ay: a.y, ar: a.r,
          bx: b.x, by: b.y, br: b.r,
          dx, dy, lenSq: lenSq || 1,
          tx: dx / len, ty: dy / len,
          nx: -dy / len, ny: dx / len,
          maxR: Math.max(a.r, b.r)
        });
      }
      return { pts, segments };
    }

    function segSignedDist(px, py, s) {
      let t = ((px - s.ax) * s.dx + (py - s.ay) * s.dy) / s.lenSq;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
      const cx = s.ax + s.dx * t;
      const cy = s.ay + s.dy * t;
      const rad = s.ar + (s.br - s.ar) * t;
      return Math.hypot(px - cx, py - cy) - rad;
    }

    function buildSpatialGrid(segments, worldW, worldH, cellSize, pad) {
      const gw = Math.ceil(worldW / cellSize);
      const gh = Math.ceil(worldH / cellSize);
      const cells = new Array(gw * gh);

      for (let i = 0; i < segments.length; i++) {
        const s = segments[i];
        const margin = s.maxR + pad;
        const x0 = clamp(Math.floor((Math.min(s.ax, s.bx) - margin) / cellSize), 0, gw - 1);
        const x1 = clamp(Math.floor((Math.max(s.ax, s.bx) + margin) / cellSize), 0, gw - 1);
        const y0 = clamp(Math.floor((Math.min(s.ay, s.by) - margin) / cellSize), 0, gh - 1);
        const y1 = clamp(Math.floor((Math.max(s.ay, s.by) + margin) / cellSize), 0, gh - 1);

        for (let gy = y0; gy <= y1; gy++) {
          const rowOff = gy * gw;
          for (let gx = x0; gx <= x1; gx++) {
            const cIdx = rowOff + gx;
            let bucket = cells[cIdx];
            if (!bucket) {
              bucket = [];
              cells[cIdx] = bucket;
            }
            bucket.push(s);
          }
        }
      }
      return { gw, gh, cellSize, cells };
    }

    return { sampleSpline, segSignedDist, buildSpatialGrid };
  })();

  /* ===========================================================================
     SECTION 3: AUDIO — STRICTLY NATURAL FOLEY & AMBIENCE (ZERO MUSIC!)
     =========================================================================== */
  const AUDIO = (() => {
    let ctx = null;
    let masterGain = null;
    let windGain = null;
    let windFilter = null;
    let waterGain = null;
    let waterFilter = null;
    let noiseBuf = null;
    let enabled = true;
    let initialized = false;

    function buildNoiseBuffer(audioCtx) {
      const len = audioCtx.sampleRate * 3;
      const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
      const data = buf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        b3 = 0.850 * b3 + w * 0.090;
        data[i] = clamp((b0 + b1 + b2 + b3) * 0.45, -1, 1);
      }
      return buf;
    }

    function unlock() {
      try {
        if (!ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          ctx = new AC();
          masterGain = ctx.createGain();
          masterGain.gain.value = enabled ? 1.0 : 0.0;
          // v0.113: a gentle safety limiter on everything: no sum of sounds ever jumps out or crackles
          const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -12; lim.knee.value = 6; lim.ratio.value = 6; lim.attack.value = 0.004; lim.release.value = 0.25;
          masterGain.connect(lim); lim.connect(ctx.destination);
          noiseBuf = buildNoiseBuffer(ctx);
        }
        if (ctx.state !== 'running' && !document.hidden) {
          ctx.resume();
        }
        if (!initialized && ctx) {
          initialized = true;
          startAmbientLoops();
        }
      } catch (e) {}
    }

    function startAmbientLoops() {
      if (!ctx || !noiseBuf) return;
      try {
        // Gentle meadow wind breeze (pure filtered noise)
        const windSrc = ctx.createBufferSource();
        windSrc.buffer = noiseBuf;
        windSrc.loop = true;

        windFilter = ctx.createBiquadFilter();
        windFilter.type = 'bandpass';
        windFilter.frequency.value = 300;
        windFilter.Q.value = 0.72;

        windGain = ctx.createGain();
        windGain.gain.value = 0.042;

        windSrc.connect(windFilter);
        windFilter.connect(windGain);
        windGain.connect(masterGain);
        windSrc.start();

        // Proximity-based river & lake water murmur (pure filtered noise)
        const waterSrc = ctx.createBufferSource();
        waterSrc.buffer = noiseBuf;
        waterSrc.loop = true;

        const waterHi = ctx.createBiquadFilter();
        waterHi.type = 'highpass';
        waterHi.frequency.value = 460;

        waterFilter = ctx.createBiquadFilter();
        waterFilter.type = 'bandpass';
        waterFilter.frequency.value = 1100;
        waterFilter.Q.value = 1.05;

        waterGain = ctx.createGain();
        waterGain.gain.value = 0.0;

        waterSrc.connect(waterHi);
        waterHi.connect(waterFilter);
        waterFilter.connect(waterGain);
        waterGain.connect(masterGain);
        waterSrc.start();
      } catch (e) {}
    }

    function updateAmbience(time, waterProximity) {
      if (!ctx || !initialized) return;
      const now = ctx.currentTime;
      const gust = 0.5 + 0.5 * Math.sin(time * 0.27) * Math.cos(time * 0.13);
      if (windFilter && windGain) {
        windFilter.frequency.setTargetAtTime(240 + gust * 210, now, 0.25);
        windGain.gain.setTargetAtTime((0.028 + gust * 0.032) * synthWind, now, synthWind ? 0.25 : 1.5);   // v0.110: fades out when the recorded wind is in
      }
      if (waterGain && waterFilter) {
        const babble = 0.86 + 0.14 * Math.sin(time * 3.2) * Math.sin(time * 1.65);
        waterFilter.frequency.setTargetAtTime(950 + Math.sin(time * 2.1) * 240, now, 0.12);
        waterGain.gain.setTargetAtTime(waterProximity * 0.145 * babble * synthWater, now, synthWater ? 0.14 : 1.5);   // v0.110: the recorded river replaces it
      }
    }

    function playNoiseBurst(dur, filterType, freqStart, freqEnd, q, peakVol) {
      if (!ctx || !enabled || !noiseBuf) return;
      try {
        const now = ctx.currentTime;
        const src = ctx.createBufferSource();
        src.buffer = noiseBuf;
        const offset = Math.random() * 2.4;

        const filt = ctx.createBiquadFilter();
        filt.type = filterType;
        filt.frequency.setValueAtTime(freqStart, now);
        if (freqEnd !== freqStart) {
          filt.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + dur);
        }
        filt.Q.value = q;

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(peakVol, now + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

        src.connect(filt);
        filt.connect(g);
        g.connect(masterGain);
        src.start(now, offset, dur + 0.02);
      } catch (e) {}
    }

    function playFootstep(surface, isRunning) {
      if (!ctx || !enabled) return;
      const v = isRunning ? 1.25 : 0.9;
      if (surface === 'grass') {
        playNoiseBurst(0.055, 'bandpass', 1550 + Math.random() * 450, 900, 1.2, 0.075 * v);
        playNoiseBurst(0.04, 'lowpass', 190, 90, 0.8, 0.06 * v);
      } else if (surface === 'dirt') {
        playNoiseBurst(0.048, 'bandpass', 1120 + Math.random() * 480, 620, 1.4, 0.115 * v);
        playNoiseBurst(0.032, 'highpass', 2200, 1400, 0.7, 0.05 * v);
      } else if (surface === 'wood') {
        playNoiseBurst(0.068, 'bandpass', 255 + Math.random() * 38, 165, 3.8, 0.23 * v);
        playNoiseBurst(0.032, 'bandpass', 720 + Math.random() * 110, 480, 2.2, 0.095 * v);
      } else if (surface === 'stone') {   // v0.127: the stone bridge: a short hard knock
        playNoiseBurst(0.035, 'bandpass', 1900 + Math.random() * 500, 1100, 1.6, 0.09 * v);
        playNoiseBurst(0.045, 'lowpass', 420, 160, 1.2, 0.08 * v);
      } else if (surface === 'water') {   // v0.46: wading slosh
        playNoiseBurst(0.16, 'bandpass', 700 + Math.random() * 260, 360, 1.1, 0.12 * v);
        playNoiseBurst(0.09, 'highpass', 3200 + Math.random() * 600, 1800, 0.8, 0.045 * v);
        playNoiseBurst(0.12, 'lowpass', 300, 140, 0.7, 0.07 * v);
      }
    }

    function playGrassRustle() {
      if (!ctx || !enabled) return;
      playNoiseBurst(0.13, 'bandpass', 2400 + Math.random() * 400, 1150, 1.3, 0.11);
    }

    // Natural cloth/sleeve rustle when striking the friendly pose (zero musical tones)
    function playClothRustle() {
      if (!ctx || !enabled) return;
      playNoiseBurst(0.11, 'bandpass', 1400, 720, 1.1, 0.08);
    }

    // v0.104: a frog (a rough low tone in quick pulses), something small falling into the water
    function playCroak(vol) {
      if (!ctx || !enabled || vol < 0.01) return;
      try {
        const n0 = ctx.currentTime, f0 = 92 + Math.random() * 46, beats = Math.random() < 0.5 ? 1 : 2;
        for (let b = 0; b < beats; b++) {
          const t0 = n0 + b * 0.34, o = ctx.createOscillator(), bp = ctx.createBiquadFilter(), am = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain(), g = ctx.createGain(), d = 0.2 + Math.random() * 0.1;
          o.type = 'sawtooth'; o.frequency.setValueAtTime(f0, t0); o.frequency.linearRampToValueAtTime(f0 * 1.14, t0 + d); bp.type = 'bandpass'; bp.frequency.value = 760 + Math.random() * 260; bp.Q.value = 2.4;
          lfo.type = 'square'; lfo.frequency.value = 27 + Math.random() * 8; lg.gain.value = 0.5; am.gain.value = 0.5; lfo.connect(lg); lg.connect(am.gain);
          g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(vol, t0 + 0.05); g.gain.setValueAtTime(vol, t0 + d * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
          o.connect(bp); bp.connect(am); am.connect(g); g.connect(masterGain); o.start(t0); lfo.start(t0); o.stop(t0 + d + 0.02); lfo.stop(t0 + d + 0.02);
        }
      } catch (e) {}
    }
    function playPlop(vol) {
      if (!ctx || !enabled || vol < 0.01) return;
      try {
        const t0 = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(520, t0); o.frequency.exponentialRampToValueAtTime(150, t0 + 0.11);
        g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(vol * 0.5, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.15); o.connect(g); g.connect(masterGain); o.start(t0); o.stop(t0 + 0.17);
      } catch (e) {}
      playNoiseBurst(0.2, 'bandpass', 1500, 500, 0.9, vol * 0.5);
    }

    function playWater() {   // v0.175: watering a pot - a short pour and a drop
      playNoiseBurst(0.55, 'bandpass', 1300, 800, 0.9, 0.09);
      playNoiseBurst(0.4, 'highpass', 2600, 1800, 0.7, 0.035);
      setTimeout(() => playPlop(0.3), 320);
    }

    function toggle() {
      enabled = !enabled;
      if (masterGain && ctx) {
        masterGain.gain.setTargetAtTime(enabled ? 1.0 : 0.0, ctx.currentTime, 0.04);
      }
      return enabled;
    }

    // v0.45: recorded sounds (the sound track of a Gemini clip): decoded once, played through the master volume (SFX button)
    const sampleBufs = {}, samplePending = {};
    function loadSample(key, b64) {
      if (!ctx || sampleBufs[key] || samplePending[key]) return;
      samplePending[key] = true;
      try {
        ctx.decodeAudioData(BYTES(b64), (buf) => { sampleBufs[key] = buf; }, () => {});
      } catch (e) { samplePending[key] = false; /* no sound, the game goes on */ }
    }
    function playSample(key, b64, vol, from, len) {   // v0.89: from / len = only a part of it (seconds)
      if (!ctx || !enabled) return;
      const buf = sampleBufs[key];
      if (!buf) { loadSample(key, b64); return; }
      const src = ctx.createBufferSource(), g = ctx.createGain();
      src.buffer = buf; g.gain.value = vol || 0.9; src.connect(g); g.connect(masterGain);
      if (len) src.start(0, from || 0, len); else src.start();
    }

    // v0.110: the outside world's bus (AMBIENCE): muffled and lower while the farmer is inside the coop
    let outLP = null, outGain = null, synthWind = 1, synthWater = 1;
    function outBus() {
      if (!ctx) return null;
      if (!outLP) { outLP = ctx.createBiquadFilter(); outLP.type = 'lowpass'; outLP.frequency.value = 20000; outLP.Q.value = 0.5; outGain = ctx.createGain(); outLP.connect(outGain); outGain.connect(masterGain); }
      return outLP;
    }
    const roomBus = () => ctx ? masterGain : null;   // v0.136: the coop's own sounds (rain on its roof): never muffled
    function setInside(v) { if (!outBus()) return; const t = ctx.currentTime; outLP.frequency.setTargetAtTime(v ? 650 : 20000, t, 0.35); outGain.gain.setTargetAtTime(v ? 0.5 : 1, t, 0.35); }
    // v0.124: a soft rain made by code (filtered noise + a few drops), until the recording of the rain comes (through the outside bus:
    // muffled in the coop, where it sounds like rain on the roof)
    let rainG = null, rainLP = null, rainV = 0;
    function setRainSynth(v) {
      if (!ctx || !noiseBuf) return;
      if (!rainG) {
        const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
        const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 500;
        rainLP = ctx.createBiquadFilter(); rainLP.type = 'lowpass'; rainLP.frequency.value = 6000;
        rainG = ctx.createGain(); rainG.gain.value = 0;
        src.connect(hp); hp.connect(rainLP); rainLP.connect(rainG); rainG.connect(outBus()); src.start();
      }
      rainV = v;
      rainG.gain.setTargetAtTime(0.11 * Math.pow(v, 0.8), ctx.currentTime, 0.6);
      rainLP.frequency.setTargetAtTime(3500 + 4500 * v, ctx.currentTime, 0.6);
      if (v > 0.05 && enabled && Math.random() < v * 0.5) playNoiseBurst(0.02 + Math.random() * 0.03, 'bandpass', 2500 + Math.random() * 3500, 1800, 1.4, 0.025 + Math.random() * 0.04 * v);   // a drop near by
    }
    function dropSample(key) { delete sampleBufs[key]; samplePending[key] = false; }   // v0.118: free the memory of a sound not needed now
    function sampleBuf(key, b64) { if (!ctx) return null; if (!sampleBufs[key]) loadSample(key, b64); return sampleBufs[key] || null; }
    function synth(which, on) { if (which === 'wind') synthWind = on ? 1 : 0; else synthWater = on ? 1 : 0; }

    // v0.83: silent while the game is in the background (another app, the home screen, the phone locked); the sound is back with the game
    let away = false;
    function hush() {
      const v = document.hidden || away;
      if (!ctx) return;
      try { const p = v ? ctx.suspend() : ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
    }
    document.addEventListener('visibilitychange', hush);
    window.addEventListener('pagehide', () => { away = true; hush(); });
    window.addEventListener('pageshow', () => { away = false; hush(); });
    document.addEventListener('freeze', () => { away = true; hush(); });
    document.addEventListener('resume', () => { away = false; hush(); });
    // a phone that wants a touch before it plays again gets it from the first touch
    window.addEventListener('pointerup', () => { away = false; if (ctx && ctx.state !== 'running' && !document.hidden) hush(); }, true);

    return { unlock, updateAmbience, playFootstep, playGrassRustle, playClothRustle, playCroak, playPlop, playWater, toggle, loadSample, playSample, state: () => ctx ? ctx.state : 'none',
      ctx: () => ctx, outBus, roomBus, setInside, sampleBuf, dropSample, synth, setRainSynth };   // v0.110: for AMBIENCE
  })();

  /* v0.83: SCREEN - on a phone the game is always sideways (landscape). In the app the lock usually works at once; a browser only
     allows it in full screen, which it only allows on a touch: so it is done on the first touch (the start button). If the player
     leaves full screen, or comes back from another app, it is done again. Computers are left alone. */
  const SCREEN = (() => {
    const so = window.screen && screen.orientation, el = document.documentElement;
    const phone = window.matchMedia && matchMedia('(pointer: coarse)').matches && !!(so && so.lock);
    let locked = false, busy = false, fails = 0;
    async function landscape(touch) {
      if (!phone || busy || locked || document.hidden) return;
      busy = true;
      try { await so.lock('landscape'); locked = true; }
      catch (e) {
        if (touch && fails < 4) {
          try {
            if (!document.fullscreenElement) await el.requestFullscreen({ navigationUI: 'hide' });
            await so.lock('landscape'); locked = true; fails = 0;
          } catch (e2) { fails++; }                        // this phone does not allow it: no nagging
        }
      }
      busy = false;
    }
    // v0.155: the v0.153 try (full screen on every touch, for the brown bar) was taken back: in the app it showed Chrome's
    // 'swipe to exit full screen' message and, when full screen ended, the game turned upright. The bar needs another way.
    const again = () => { locked = false; landscape(false); };
    if (phone) {
      for (const ev of ['pointerup', 'touchend', 'click']) window.addEventListener(ev, () => landscape(true), true);
      document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) again(); });
      document.addEventListener('visibilitychange', () => { if (!document.hidden) again(); });
      so.addEventListener && so.addEventListener('change', () => { if (!so.type.startsWith('landscape')) again(); });
      landscape(false);
    }
    return { landscape, locked: () => locked };
  })();

  /* ===========================================================================
     SECTION 4: PIXEL_ATLAS — HIGH-DETAIL 32x42 CUSTOM FARMER + 48x48 PORTRAIT
     =========================================================================== */
  const PIXEL_ATLAS = (() => {
    const sprites = {};

    function make(w, h, fn) {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d');
      g.imageSmoothingEnabled = false;
      fn(g, w, h);
      return c;
    }

    // Exact curated palette matching the custom reference farmer art
    const FP = {
      out:      '#19110D', // Crisp dark pixel outline
      hatHi:    '#F2CA69', // Sunlit straw highlight
      hatMid:   '#D9A14A', // Woven straw midtone
      hatSh:    '#A56E2C', // Straw shade
      hatDeep:  '#7D4F1E', // Brim underside shadow
      bandHi:   '#C92E2A', // Crimson hat ribbon lit
      bandMid:  '#B22A2A', // Crimson hat ribbon
      bandSh:   '#7E1919', // Crimson ribbon shadow
      hairHi:   '#693B25', // Hair sunlit sheen
      hairMid:  '#4B281A', // Warm dark brown hair
      hairDk:   '#31180E', // Deep hair shadow & eyebrows
      skinHi:   '#F5B683', // Sunlit tan skin highlight
      skinMid:  '#D88B59', // Warm tan skin midtone
      skinSh:   '#A8613A', // Tan skin shadow
      stubble:  '#8C583B', // Light brown jawline beard stubble
      stache:   '#4E2A19', // Classic dark brown mustache
      white:    '#FFFFFF', // Crisp eye glint
      teeth:    '#FFF7F0', // Cheerful smile teeth
      plaidR:   '#C92E2A', // Flannel bright red
      plaidRD:  '#921A1B', // Flannel dark red
      plaidW:   '#F6ECE6', // Flannel crisp white
      plaidWS:  '#D6C3BA', // Flannel shaded white
      denimHi:  '#70A1D4', // Denim highlight
      denimMid: '#4D7EB5', // Classic indigo denim
      denimSh:  '#366091', // Denim shade
      denimDk:  '#25436B', // Deep denim folds & stitching
      metalHi:  '#C8D2DC', // Metallic silver clasp buckle
      metalSh:  '#6B7785', // Buckle shadow
      brass:    '#D9A452', // Tiny pocket rivets
      bootRim:  '#98714D', // Tan/ochre top boot rim
      bootToe:  '#8D6646', // Worn leather toe highlight
      bootMid:  '#6E4C36', // Dark brown leather midtone
      bootSh:   '#4F3322', // Leather shade
      bootDk:   '#352014'  // Deep boot shadow
    };

    // Authentic pixel-art red-and-white checkered plaid flannel shader
    function plaidCol(x, y, shaded) {
      const cx = (x & 1);
      const cy = (y & 1);
      if (cx === cy) {
        return shaded ? FP.plaidRD : FP.plaidR;
      }
      if (cx === 0 && cy === 1) {
        return shaded ? FP.plaidWS : FP.plaidW;
      }
      return shaded ? FP.plaidRD : FP.plaidWS;
    }

    function fillPlaidRect(g, x, y, w, h, shadeRightEdge = true) {
      for (let py = y; py < y + h; py++) {
        for (let px = x; px < x + w; px++) {
          const shaded = shadeRightEdge && (px >= x + w - 1 || py >= y + h - 1);
          g.fillStyle = plaidCol(px, py, shaded);
          g.fillRect(px, py, 1, 1);
        }
      }
    }

    // Crisp automatic 1px #19110D exterior outline pass on a finished sprite canvas!
    function applyCrispOutline(srcCanvas) {
      const w = srcCanvas.width;
      const h = srcCanvas.height;
      const out = document.createElement('canvas');
      out.width = w;
      out.height = h;
      const og = out.getContext('2d');
      og.imageSmoothingEnabled = false;

      const sg = srcCanvas.getContext('2d');
      const data = sg.getImageData(0, 0, w, h).data;

      og.fillStyle = FP.out;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const a = data[(y * w + x) * 4 + 3];
          if (a > 0) continue;
          // 4-connected outline check (clean classic pixel-art silhouette without blobby corners!)
          const hasN = (y > 0 && data[((y - 1) * w + x) * 4 + 3] > 200);
          const hasS = (y < h - 1 && data[((y + 1) * w + x) * 4 + 3] > 200);
          const hasW = (x > 0 && data[(y * w + (x - 1)) * 4 + 3] > 200);
          const hasE = (x < w - 1 && data[(y * w + (x + 1)) * 4 + 3] > 200);
          if (hasN || hasS || hasW || hasE) {
            og.fillRect(x, y, 1, 1);
          }
        }
      }
      og.drawImage(srcCanvas, 0, 0);
      return out;
    }

    // Draw the wide-brimmed woven straw hat with crimson-red ribbon band (32x42 grid)
    function drawStrawHat(g, ox, oy, viewDir) {
      // Crown dome (y = 2..6)
      for (let y = 2; y <= 6; y++) {
        const halfW = y === 2 ? 3 : (y === 3 ? 4 : 5);
        for (let x = ox - halfW; x <= ox + halfW - 1; x++) {
          const rel = x - ox;
          let col = FP.hatMid;
          if (y <= 3 && rel <= 0) col = FP.hatHi;
          else if (rel <= -2) col = FP.hatHi;
          else if (rel >= 3) col = FP.hatSh;
          else if (((x + y) & 3) === 0) col = FP.hatHi;
          else if (((x + y) & 3) === 3) col = FP.hatSh;
          g.fillStyle = col;
          g.fillRect(x, oy + y, 1, 1);
        }
      }

      // Crimson-red ribbon band wrapped around base of crown (y = 6..7)
      for (let x = ox - 5; x <= ox + 4; x++) {
        const rel = x - ox;
        g.fillStyle = rel >= 2 ? FP.bandSh : (rel <= -2 ? FP.bandHi : FP.bandMid);
        g.fillRect(x, oy + 6, 1, 1);
        g.fillStyle = rel >= 1 ? FP.bandSh : FP.bandMid;
        g.fillRect(x, oy + 7, 1, 1);
      }

      // Wide slightly curved straw brim (y = 7..11, width ~20px)
      const brimLeft = viewDir === 'right' ? ox - 9 : ox - 10;
      const brimRight = viewDir === 'right' ? ox + 10 : ox + 9;
      for (let x = brimLeft; x <= brimRight; x++) {
        const rel = x - ox;
        const dist = Math.abs(rel);
        // Gentle downward curve at outer tips
        const tipDrop = dist >= 8 ? 2 : (dist >= 6 ? 1 : 0);
        const yTop = oy + 7 + (dist >= 7 ? 1 : 0);
        const yBot = oy + 9 + tipDrop;

        for (let y = yTop; y <= yBot; y++) {
          // Don't overwrite the middle of the red band
          if (y === oy + 7 && dist <= 4) continue;
          let col = FP.hatMid;
          if (y === yBot && dist <= 5 && viewDir !== 'up') {
            col = FP.hatDeep; // Underside shadow casting onto hair/forehead
          } else if (y === yTop && rel < 2) {
            col = FP.hatHi;
          } else if (rel > 4 || y === yBot) {
            col = FP.hatSh;
          } else if (((x + y) & 3) === 0) {
            col = FP.hatHi;
          }
          g.fillStyle = col;
          g.fillRect(x, y, 1, 1);
        }
      }

      // Crisp dark inner brim separation line above crown/brim seam
      g.fillStyle = FP.out;
      g.fillRect(ox - 5, oy + 7, 1, 1);
      g.fillRect(ox + 4, oy + 7, 1, 1);
      if (viewDir === 'up') {
        // Complete smooth top brim ridge on back view
        g.fillStyle = FP.hatHi;
        g.fillRect(ox - 6, oy + 8, 9, 1);
        g.fillStyle = FP.hatMid;
        g.fillRect(ox + 3, oy + 8, 4, 1);
      }
    }

    // Build dedicated crisp 48x48 Pixel-Art HUD Portrait (normal + blink)
    function buildFarmerPortrait() {
      const renderPortrait = (blink) => make(48, 48, (g) => {
        // Warm sunlit Sunvale meadow & golden sky backdrop inside portrait badge
        g.fillStyle = '#7ec4db'; g.fillRect(0, 0, 48, 22);
        g.fillStyle = '#a7dce8'; g.fillRect(0, 14, 48, 12);
        g.fillStyle = '#d9edc2'; g.fillRect(0, 24, 48, 8);
        g.fillStyle = '#6db354'; g.fillRect(0, 30, 48, 18);
        g.fillStyle = '#4e9140'; g.fillRect(0, 38, 48, 10);
        // Distant sunlit cloud
        g.fillStyle = '#f7f5e8';
        g.fillRect(4, 6, 10, 3); g.fillRect(6, 4, 6, 2);
        g.fillRect(34, 8, 9, 3);

        // Draw crisp bust onto transparent buffer then add bold dark pixel outline
        const bust = make(48, 48, (b) => {
          // --- SHOULDERS: RED-AND-WHITE PLAID FLANNEL COLLAR & SHIRT ---
          for (let y = 35; y < 48; y++) {
            const halfW = y < 38 ? 11 + (y - 35) * 2 : 17;
            for (let x = 24 - halfW; x < 24 + halfW; x++) {
              // 2x2 pixel flannel plaid pattern for rich portrait crispness!
              const gx = Math.floor(x / 2);
              const gy = Math.floor(y / 2);
              const shaded = x > 31;
              b.fillStyle = plaidCol(gx, gy, shaded);
              b.fillRect(x, y, 1, 1);
            }
          }

          // Open V-collar neck & denim overall straps + silver clasps!
          b.fillStyle = FP.skinMid; b.fillRect(19, 33, 10, 6);
          b.fillStyle = FP.skinSh;  b.fillRect(19, 33, 10, 2);
          b.fillStyle = FP.skinHi;  b.fillRect(21, 35, 5, 3);
          // Collar flaps
          b.fillStyle = FP.out;     b.fillRect(18, 35, 2, 3); b.fillRect(28, 35, 2, 3);
          b.fillStyle = FP.plaidR;  b.fillRect(19, 38, 3, 2); b.fillRect(26, 38, 3, 2);
          b.fillStyle = FP.plaidW;  b.fillRect(22, 39, 4, 2);

          // Blue denim overall straps & top of bib
          b.fillStyle = FP.denimDk;  b.fillRect(13, 36, 5, 12); b.fillRect(30, 36, 5, 12);
          b.fillStyle = FP.denimMid; b.fillRect(14, 36, 3, 12); b.fillRect(31, 36, 3, 12);
          b.fillStyle = FP.denimHi;  b.fillRect(14, 37, 1, 10); b.fillRect(31, 37, 1, 10);
          b.fillStyle = FP.denimMid; b.fillRect(14, 43, 20, 5);
          b.fillStyle = FP.denimHi;  b.fillRect(15, 43, 14, 2);
          // Silver clasp buckles
          b.fillStyle = FP.out;      b.fillRect(13, 42, 5, 4); b.fillRect(30, 42, 5, 4);
          b.fillStyle = FP.metalHi;  b.fillRect(14, 43, 3, 1); b.fillRect(31, 43, 3, 1);
          b.fillStyle = FP.metalSh;  b.fillRect(14, 44, 3, 1); b.fillRect(31, 44, 3, 1);

          // --- HEAD & FACE (Expressive close-up!) ---
          // Ears
          b.fillStyle = FP.skinMid; b.fillRect(12, 22, 3, 5); b.fillRect(33, 22, 3, 5);
          b.fillStyle = FP.skinSh;  b.fillRect(13, 24, 1, 2); b.fillRect(34, 24, 1, 2);

          // Face contour
          for (let y = 16; y <= 34; y++) {
            const inset = y >= 31 ? (y - 30) : (y <= 17 ? 1 : 0);
            for (let x = 14 + inset; x <= 33 - inset; x++) {
              let col = FP.skinMid;
              if (x < 25 && y < 27) col = FP.skinHi;
              if (x >= 30 || y >= 32) col = FP.skinSh;
              b.fillStyle = col;
              b.fillRect(x, y, 1, 1);
            }
          }

          // Warm dark brown hair & sideburns under hat brim
          b.fillStyle = FP.hairMid; b.fillRect(14, 15, 20, 4);
          b.fillStyle = FP.hairDk;  b.fillRect(14, 15, 20, 2);
          b.fillStyle = FP.hairMid; b.fillRect(14, 19, 2, 5); b.fillRect(32, 19, 2, 5);
          b.fillStyle = FP.hairHi;  b.fillRect(17, 17, 5, 1);
          // Signature forehead hair tuft
          b.fillStyle = FP.hairDk;  b.fillRect(20, 18, 4, 2);
          b.fillStyle = FP.hairMid; b.fillRect(21, 18, 2, 1);

          // Expressive dark eyebrows
          b.fillStyle = FP.hairDk;
          b.fillRect(17, 20, 5, 2);
          b.fillRect(26, 20, 5, 2);

          // Friendly eyes with crisp white glint
          if (blink) {
            b.fillStyle = FP.out;
            b.fillRect(17, 24, 5, 1);
            b.fillRect(26, 24, 5, 1);
          } else {
            b.fillStyle = FP.white; b.fillRect(17, 23, 4, 3); b.fillRect(27, 23, 4, 3);
            b.fillStyle = FP.out;   b.fillRect(18, 23, 3, 3); b.fillRect(27, 23, 3, 3);
            b.fillStyle = FP.white; b.fillRect(18, 23, 1, 1); b.fillRect(27, 23, 1, 1);
          }

          // Warm sculpted nose
          b.fillStyle = FP.skinHi; b.fillRect(23, 23, 2, 4);
          b.fillStyle = FP.skinSh; b.fillRect(23, 27, 3, 1);

          // Light brown jawline stubble
          b.fillStyle = FP.stubble;
          b.fillRect(15, 28, 2, 4); b.fillRect(31, 28, 2, 4);
          b.fillRect(16, 31, 16, 3);
          b.fillStyle = FP.skinMid; b.fillRect(20, 32, 8, 2);

          // Classic dark brown mustache!
          b.fillStyle = FP.stache;
          b.fillRect(19, 28, 10, 2);
          b.fillRect(18, 29, 12, 1);
          b.fillStyle = FP.hairDk;
          b.fillRect(18, 29, 2, 2); b.fillRect(28, 29, 2, 2);

          // Cheerful white-toothed smile!
          b.fillStyle = FP.out;   b.fillRect(20, 30, 8, 2);
          b.fillStyle = FP.teeth; b.fillRect(20, 30, 8, 1);
          b.fillStyle = '#e8d4c5'; b.fillRect(21, 31, 6, 1);

          // --- WIDE-BRIMMED STRAW HAT WITH CRIMSON RIBBON BAND ---
          // Crown dome (y = 3..11)
          for (let y = 3; y <= 11; y++) {
            const halfW = y === 3 ? 6 : (y === 4 ? 8 : (y === 5 ? 9 : 10));
            for (let x = 24 - halfW; x < 24 + halfW; x++) {
              let col = FP.hatMid;
              if (x < 23 && y < 9) col = FP.hatHi;
              else if (x > 29) col = FP.hatSh;
              else if (((x + y) & 3) === 0) col = FP.hatHi;
              b.fillStyle = col;
              b.fillRect(x, y, 1, 1);
            }
          }
          // Crimson-red ribbon band (y = 10..12)
          for (let x = 14; x < 34; x++) {
            b.fillStyle = x > 28 ? FP.bandSh : (x < 21 ? FP.bandHi : FP.bandMid);
            b.fillRect(x, 10, 1, 2);
            b.fillStyle = x > 26 ? FP.bandSh : FP.bandMid;
            b.fillRect(x, 12, 1, 1);
          }
          // Wide curved straw brim (x = 4..44, y = 12..18)
          for (let x = 4; x <= 43; x++) {
            const dist = Math.abs(x - 23.5);
            const drop = dist > 16 ? 3 : (dist > 12 ? 2 : (dist > 8 ? 1 : 0));
            const yTop = 12 + (dist > 13 ? 1 : 0);
            const yBot = 15 + drop;
            for (let y = yTop; y <= yBot; y++) {
              if (y === 12 && dist < 9.5) continue;
              let col = FP.hatMid;
              if (y === yBot && dist < 11) col = FP.hatDeep;
              else if (y === yTop && x < 27) col = FP.hatHi;
              else if (x > 31 || y === yBot) col = FP.hatSh;
              else if (((x + y) & 3) === 0) col = FP.hatHi;
              b.fillStyle = col;
              b.fillRect(x, y, 1, 1);
            }
          }
        });

        g.drawImage(applyCrispOutline(bust), 0, 0);
      });

      sprites.portrait_open = renderPortrait(false);
      sprites.portrait_blink = renderPortrait(true);
      // v0.132: the new portrait (Gemini, tools/build_portrait.py: 51 x 51 true pixels, open + blink) on a calm teal; replaces the drawn one once loaded
      LATER.add(() => {
        const P = { open: "@0:4", blink: "@0:5" };
        let n = 0; const got = {};
        for (const k in P) { const img = new Image(); img.onload = () => { got[k] = img; if (++n < 2) return;
          for (const q in got) sprites['portrait_' + q] = make(got[q].width, got[q].height, (g) => { g.fillStyle = '#6fa3a0'; g.fillRect(0, 0, got[q].width, got[q].height); g.drawImage(got[q], 0, 0); });
          sprites.portrait_img = got;   // v0.166: the pictures themselves, drawn straight onto the HUD
          sprites.portrait_ver = (sprites.portrait_ver || 0) + 1; }; img.src = IMG(P[k]); }
      });
    }

    // --- WORLD PROPS: WILDFLOWERS (YELLOW, WHITE, LAVENDER, RED), BRIDGE, TREES, BOULDERS ---
    function buildWildflowers() {
      // 4 distinct meadow wildflower species: Yellow, White, Lavender, Red
      const palettes = [
        { petal: '#ffdf6b', center: '#d97b29', hi: '#fff8cc' }, // Yellow buttercup
        { petal: '#f2f6fa', center: '#f5c84c', hi: '#ffffff' }, // White daisy
        { petal: '#c49eff', center: '#ffe575', hi: '#ece0ff' }, // Lavender bloom
        { petal: '#e85858', center: '#ffe375', hi: '#ffb3b3' }  // Red poppy
      ];
      palettes.forEach((p, idx) => {
        for (let f = 0; f < 2; f++) {
          sprites[`flower_${idx}_${f}`] = make(16, 16, (g) => {
            const s = f === 1 ? 1 : 0;
            const spots = [[4, 6], [11, 11]];
            for (const [bx, by] of spots) {
              g.fillStyle = '#36692f';
              g.fillRect(bx, by + 2, 1, 2);
              g.fillRect(bx + 1, by + 3, 1, 1);
              g.fillStyle = p.petal;
              g.fillRect(bx - 1 + s, by, 3, 2);
              g.fillRect(bx + s, by - 1, 1, 3);
              g.fillStyle = p.hi;
              g.fillRect(bx + s, by - 1, 1, 1);
              g.fillStyle = p.center;
              g.fillRect(bx + s, by, 1, 1);
            }
          });
        }
      });
    }

    function buildBridgeSprite() {
      LATER.add(() => { const im = new Image(); im.onload = () => { sprites.jetty_img = make(im.width, im.height, (g) => {   // v0.133
        g.drawImage(im, 0, 0);
        // v0.134: the walkway's first rows sink into the earth of the landing: fewer and fewer pixels toward the top (ordered dither), no hard edge
        const P = JETTY_PIC, x0 = P.walk[0] - 5, x1 = P.walk[1] + 5, d = g.getImageData(x0, 0, x1 - x0, 7), B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], keep = [3, 6, 9, 11, 13, 15, 16];
        for (let y = 0; y < 7; y++) for (let x = 0; x < x1 - x0; x++) if (B4[(y & 3) * 4 + ((x + x0) & 3)] >= keep[y]) d.data[(y * (x1 - x0) + x) * 4 + 3] = 0;
        g.putImageData(d, x0, 0);
      }); }; im.src = IMG(JETTY_B64); });
      LATER.add(() => { const im = new Image(); im.onload = () => { sprites.boat_img = make(im.width, im.height, (g) => { g.translate(im.width, 0); g.scale(-1, 1); g.drawImage(im, 0, 0); }); }; im.src = IMG(BOAT_B64); });   // v0.135
      LATER.add(() => { for (const k in STONE_BRIDGE_B64) { const img = new Image(); img.onload = () => { sprites['sbridge_' + k] = make(img.width, img.height, (g) => { g.drawImage(img, 0, 0); if (k === 'ground') TURF.recolor(g, img.width, img.height); }); }; img.src = IMG(STONE_BRIDGE_B64[k]); } });   // v0.127, v0.194: its earth and grass in the new ground's colours
      const bw = CONFIG.BRIDGE.w;
      const bh = CONFIG.BRIDGE.h;
      sprites.bridge_deck = make(bw, bh + 14, (g) => {
        const postXs = [16, 44, 72, 100];
        for (const px of postXs) {
          g.fillStyle = '#261409'; g.fillRect(px, bh - 2, 6, 12);
          g.fillStyle = '#633c20'; g.fillRect(px + 1, bh - 2, 4, 11);
          g.fillStyle = '#87542e'; g.fillRect(px + 1, bh - 2, 2, 9);
          g.fillStyle = '#3d2515'; g.fillRect(px + 1, bh + 6, 4, 3);
        }

        for (let x = 2; x < bw - 2; x += 6) {
          const plankW = Math.min(5, bw - 3 - x);
          const shade = ((x / 6) | 0) % 3;
          g.fillStyle = '#3d2413'; g.fillRect(x - 1, 6, 1, bh - 10);
          g.fillStyle = shade === 0 ? '#b8824e' : (shade === 1 ? '#ab7644' : '#c28d57');
          g.fillRect(x, 7, plankW, bh - 12);
          g.fillStyle = '#d4a16a'; g.fillRect(x, 7, plankW, 2);
          g.fillStyle = '#8c5c33'; g.fillRect(x + 1, 14 + (shade * 4), 1, 12);
          g.fillStyle = '#7d502b'; g.fillRect(x, bh - 7, plankW, 2);
          g.fillStyle = '#3b2416';
          g.fillRect(x + 2, 10, 1, 1);
          g.fillRect(x + 2, bh - 10, 1, 1);
        }

        g.fillStyle = '#382011'; g.fillRect(0, 6, 3, bh - 11); g.fillRect(bw - 3, 6, 3, bh - 11);
        g.fillStyle = '#996436'; g.fillRect(1, 7, 2, bh - 13); g.fillRect(bw - 3, 7, 2, bh - 13);

        g.fillStyle = '#301b0e'; g.fillRect(0, 1, bw, 6);
        g.fillStyle = '#c9935b'; g.fillRect(1, 2, bw - 2, 2);
        g.fillStyle = '#966335'; g.fillRect(1, 4, bw - 2, 2);
        const railPosts = [2, 24, 48, 72, 96, bw - 7];
        for (const rx of railPosts) {
          g.fillStyle = '#2e190c'; g.fillRect(rx, 0, 5, 9);
          g.fillStyle = '#deb078'; g.fillRect(rx + 1, 1, 3, 2);
          g.fillStyle = '#8c5a30'; g.fillRect(rx + 1, 3, 3, 5);
        }
      });

      sprites.bridge_bot_rail = make(bw, 11, (g) => {
        g.fillStyle = '#301b0e'; g.fillRect(0, 2, bw, 6);
        g.fillStyle = '#c9935b'; g.fillRect(1, 3, bw - 2, 2);
        g.fillStyle = '#8f5d32'; g.fillRect(1, 5, bw - 2, 2);
        const railPosts = [2, 24, 48, 72, 96, bw - 7];
        for (const rx of railPosts) {
          g.fillStyle = '#2e190c'; g.fillRect(rx, 1, 5, 9);
          g.fillStyle = '#deb078'; g.fillRect(rx + 1, 2, 3, 2);
          g.fillStyle = '#8c5a30'; g.fillRect(rx + 1, 4, 3, 5);
        }
      });
    }

    function buildTreesAndProps() {
      // Weathered Northern Split-Rail Wooden Fence + Gate Posts
      const makeFence = (connL, connR) => make(16, 18, (g) => {
        g.fillStyle = 'rgba(20, 38, 18, 0.3)'; g.fillRect(4, 15, 8, 2);
        if (connL) {
          g.fillStyle = '#382214'; g.fillRect(0, 5, 7, 4); g.fillRect(0, 10, 7, 4);
          g.fillStyle = '#9e6b3f'; g.fillRect(0, 6, 7, 2); g.fillRect(0, 11, 7, 2);
          g.fillStyle = '#bf8c5a'; g.fillRect(0, 6, 7, 1); g.fillRect(0, 11, 7, 1);
        }
        if (connR) {
          g.fillStyle = '#382214'; g.fillRect(9, 5, 7, 4); g.fillRect(9, 10, 7, 4);
          g.fillStyle = '#9e6b3f'; g.fillRect(9, 6, 7, 2); g.fillRect(9, 11, 7, 2);
          g.fillStyle = '#bf8c5a'; g.fillRect(9, 6, 7, 1); g.fillRect(9, 11, 7, 1);
        }
        g.fillStyle = '#331e10'; g.fillRect(5, 2, 6, 14);
        g.fillStyle = '#8c5b33'; g.fillRect(6, 3, 4, 12);
        g.fillStyle = '#c4915e'; g.fillRect(6, 3, 4, 2);
        g.fillStyle = '#a87444'; g.fillRect(6, 5, 2, 10);
        g.fillStyle = '#6e4524'; g.fillRect(9, 5, 1, 10);
      });
      sprites.fence_00 = makeFence(false, false);
      sprites.fence_10 = makeFence(true, false);
      sprites.fence_01 = makeFence(false, true);
      sprites.fence_11 = makeFence(true, true);

      sprites.arch_post = make(12, 34, (g) => {
        g.fillStyle = 'rgba(20, 38, 18, 0.34)'; g.fillRect(2, 30, 8, 3);
        g.fillStyle = '#2b170b'; g.fillRect(2, 2, 8, 29);
        g.fillStyle = '#8a572e'; g.fillRect(3, 3, 6, 27);
        g.fillStyle = '#c9945d'; g.fillRect(3, 3, 6, 2); g.fillRect(3, 5, 2, 25);
        g.fillStyle = '#663d1e'; g.fillRect(7, 5, 2, 25);
        g.fillStyle = '#332822'; g.fillRect(1, 0, 10, 3);
        g.fillStyle = '#d4a36a'; g.fillRect(2, 1, 8, 1);
      });

    }

    // ---- v0.4: real pixel-art side-walk frames (8 frames, 48x60) generated from the reference farmer ----
    const CUSTOM_WALK_B64 = "@1:0";
    function loadCustomWalk() {
      const img = new Image();
      img.onload = () => {
        const FW = 48, FH = 60, N = 8;
        const right = [], left = [];
        for (let k = 0; k < N; k++) {
          const c = make(FW, FH, (g) => { g.drawImage(img, k * FW, 0, FW, FH, 0, 0, FW, FH); });
          c._ax = 24; c._ay = 56;
          const m = make(FW, FH, (g) => { g.translate(FW, 0); g.scale(-1, 1); g.drawImage(c, 0, 0); });
          m._ax = 24; m._ay = 56;
          right.push(c); left.push(m);
        }
        sprites.farmer_right_walk8 = right;
        sprites.farmer_left_walk8 = left;
      };
      img.src = IMG(CUSTOM_WALK_B64);
    }

    // ---- v0.8: real FRONT and BACK idle (breathing) frames (6 frames each, 48x60) ----
    const CUSTOM_FRONT_IDLE_B64 = "@1:1";
    const CUSTOM_BACK_IDLE_B64 = "@1:2";
    function loadCustomFrontBackIdle() {
      const load = (b64, key, ms) => {
        const img = new Image();
        img.onload = () => {
          const FW = 48, FH = 60, N = 6;
          const arr = [];
          for (let k = 0; k < N; k++) {
            const c = make(FW, FH, (g) => { g.drawImage(img, k * FW, 0, FW, FH, 0, 0, FW, FH); });
            c._ax = 24; c._ay = 56;
            arr.push(c);
          }
          arr.ms = ms;
          sprites[key] = arr;
        };
        img.src = IMG(b64);
      };
      load(CUSTOM_FRONT_IDLE_B64, 'farmer_down_idle6', 312);
      load(CUSTOM_BACK_IDLE_B64, 'farmer_up_idle6', 333);
    }

    // ---- v0.7: real SIDE idle (breathing) frames (6 frames, 48x60) ----
    const CUSTOM_SIDE_IDLE_B64 = "@1:3";
    function loadCustomSideIdle() {
      const img = new Image();
      img.onload = () => {
        const FW = 48, FH = 60, N = 6;
        const right = [], left = [];
        for (let k = 0; k < N; k++) {
          const c = make(FW, FH, (g) => { g.drawImage(img, k * FW, 0, FW, FH, 0, 0, FW, FH); });
          c._ax = 24; c._ay = 56;
          const m = make(FW, FH, (g) => { g.translate(FW, 0); g.scale(-1, 1); g.drawImage(c, 0, 0); });
          m._ax = 24; m._ay = 56;
          right.push(c); left.push(m);
        }
        sprites.farmer_right_idle6 = right;
        sprites.farmer_left_idle6 = left;
      };
      img.src = IMG(CUSTOM_SIDE_IDLE_B64);
    }

    // ---- v0.5: real pixel-art FRONT-walk frames (8 frames, 48x60) ----
    const CUSTOM_FRONT_WALK_B64 = "@1:4";
    function loadCustomFront() {
      const img = new Image();
      img.onload = () => {
        const FW = 48, FH = 60, N = 8, arr = [];
        for (let k = 0; k < N; k++) {
          const c = make(FW, FH, (g) => { g.drawImage(img, k * FW, 0, FW, FH, 0, 0, FW, FH); });
          c._ax = 24; c._ay = 56;
          arr.push(c);
        }
        sprites.farmer_down_walk8 = arr;
      };
      img.src = IMG(CUSTOM_FRONT_WALK_B64);
    }

    // ---- v0.6: real pixel-art BACK-walk frames (8 frames, 48x60) ----
    const CUSTOM_BACK_WALK_B64 = "@1:5";
    // v0.61: the farmer's diagonal directions (up-right, v0.63 down-right; the left ones are their mirrors). Same 48x60 frames and feet anchor as the straight ones.
    const FARMER_UPRIGHT_WALK_B64 = "@1:6";
    const FARMER_UPRIGHT_IDLE_B64 = "@1:7";
    const FARMER_DOWNRIGHT_WALK_B64 = "@1:8";
    const FARMER_DOWNRIGHT_IDLE_B64 = "@1:9";
    function loadFarmerDiag() {
      const sheet = (b64, right, left, ms) => {
        const img = new Image();
        img.onload = () => {
          const FW = 48, FH = 60, N = Math.round(img.width / FW), R = [], L = [];
          for (let k = 0; k < N; k++) {
            const c = make(FW, FH, (g) => { g.drawImage(img, k * FW, 0, FW, FH, 0, 0, FW, FH); });
            const m = make(FW, FH, (g) => { g.translate(FW, 0); g.scale(-1, 1); g.drawImage(c, 0, 0); });
            c._ax = m._ax = 24; c._ay = m._ay = 56;
            R.push(c); L.push(m);
          }
          R.ms = L.ms = ms;
          sprites[right] = R; sprites[left] = L;
        };
        img.src = IMG(b64);
      };
      sheet(FARMER_UPRIGHT_WALK_B64, 'farmer_up_right_walk8', 'farmer_up_left_walk8', 0);
      sheet(FARMER_UPRIGHT_IDLE_B64, 'farmer_up_right_idle6', 'farmer_up_left_idle6', 333);
      sheet(FARMER_DOWNRIGHT_WALK_B64, 'farmer_down_right_walk8', 'farmer_down_left_walk8', 0);
      sheet(FARMER_DOWNRIGHT_IDLE_B64, 'farmer_down_right_idle6', 'farmer_down_left_idle6', 333);
    }
    function loadCustomBack() {
      const img = new Image();
      img.onload = () => {
        const FW = 48, FH = 60, N = 8, arr = [];
        for (let k = 0; k < N; k++) {
          const c = make(FW, FH, (g) => { g.drawImage(img, k * FW, 0, FW, FH, 0, 0, FW, FH); });
          c._ax = 24; c._ay = 56;
          arr.push(c);
        }
        sprites.farmer_up_walk8 = arr;
      };
      img.src = IMG(CUSTOM_BACK_WALK_B64);
    }

    // ---- v0.12: breathing HORSE idle (side view, facing right) - 12 frames, 90x74, seamless 2.5s loop ----
    const CUSTOM_HORSE_IDLE_B64 = "@1:10";
    function loadHorseIdle() {
      const img = new Image();
      img.onload = () => {
        const FW = 90, FH = 74, N = 12;
        const frames = [];
        for (let k = 0; k < N; k++) {
          const c = make(FW, FH, (g) => { g.drawImage(img, k * FW, 0, FW, FH, 0, 0, FW, FH); });
          c._ax = 45; c._ay = 70; // anchor = ground contact between the hooves
          frames.push(c);
        }
        sprites.horse_idle12 = frames; makeLeft();   // v0.138
      };
      img.src = IMG(CUSTOM_HORSE_IDLE_B64);
    }

    // ---- v0.14: farmer RIDING the horse (side view, facing right) - 12 frames, 90x74, seamless 2.0s breathing loop ----
    const CUSTOM_RIDER_IDLE_B64 = "@0:6";
    function loadRiderIdle() {
      const img = new Image();
      img.onload = () => {
        const FW = 90, FH = 74, N = 12;
        const frames = [];
        for (let k = 0; k < N; k++) {
          const c = make(FW, FH, (g) => { g.drawImage(img, k * FW, 0, FW, FH, 0, 0, FW, FH); });
          c._ax = 46; c._ay = 70; // hooves line up with the unmounted horse sprite
          frames.push(c);
        }
        sprites.rider_idle12 = frames; makeLeft();   // v0.138
      };
      img.src = IMG(CUSTOM_RIDER_IDLE_B64);
    }

    // ---- v0.14: farmer RIDING the horse WALKING (side view, facing right) - 14 frames, 90x74, seamless gait loop ----
    const CUSTOM_RIDER_WALK_B64 = "@0:7";
    function loadRiderWalk() {
      const img = new Image();
      img.onload = () => {
        const FW = 90, FH = 74, N = 14;
        const frames = [];
        for (let k = 0; k < N; k++) {
          const c = make(FW, FH, (g) => { g.drawImage(img, k * FW, 0, FW, FH, 0, 0, FW, FH); });
          c._ax = 46; c._ay = 70; // same anchor as the standing rider sheet
          frames.push(c);
        }
        sprites.rider_walk14 = frames; makeLeft();   // v0.138
      };
      img.src = IMG(CUSTOM_RIDER_WALK_B64);
    }

    // ---- v0.138: the horse facing LEFT. A real horse's socks do not swap sides: the side sheets face right (we see its LEFT side,
    // white sock on the near front leg = its left front). Facing left we see its RIGHT side: the near front leg (its right front) is
    // brown and the white sock is on the far front leg. So the left frames are not a plain mirror: mirror + this patch (only the
    // front-leg pixels that change, made by tools/horse_left_socks.py, assets/horse/left/). Rows of 90x74 frames: standing horse 12,
    // rider standing 12, rider walking 14. sprites.<name>_L, drawn without flipping (_ax mirrored); SKINS repaints them (mirror, then _patch).
    const HORSE_LEFT_PATCH_B64 = "@0:8";
    let leftPatch = null;
    function makeLeft() {
      if (!leftPatch) return;
      [['horse_idle12', 0], ['rider_idle12', 1], ['rider_walk14', 2]].forEach(([k, row]) => {
        const src = sprites[k];
        if (!src || sprites[k + '_L']) return;
        sprites[k + '_L'] = src.map((c, i) => {
          const patch = make(90, 74, (g) => { g.drawImage(leftPatch, i * 90, row * 74, 90, 74, 0, 0, 90, 74); });
          const m = make(90, 74, (g) => { g.translate(90, 0); g.scale(-1, 1); g.drawImage(c, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(patch, 0, 0); });
          m._ax = 90 - c._ax; m._ay = c._ay; m._patch = patch; m._L = true;
          return m;
        });
      });
    }
    function loadHorseLeft() { const img = new Image(); img.onload = () => { leftPatch = img; makeLeft(); }; img.src = IMG(HORSE_LEFT_PATCH_B64); }

    // ---- v0.140: RIDING IN TWO LAYERS (side view first, test). The horse walks on its own (a Gemini video of the horse alone,
    // 18 frames, 90x74 like the standing sheet), and the rider is a separate layer seated on its back (made by his idea: the
    // character ridden on our own horse coloured magenta, the magenta keyed out) - so any character can ride the same horse,
    // at its real walking size. The layer rises and falls with the horse's back (SEAT.walkBob), the reins are drawn from the
    // hand to the halter ring (SEAT.*Nose, per frame). Facing left = the walk mirrored + its sock patch (v0.138).
    const HORSE_SIDE_WALK18_B64 = "@2:0";
    const HORSE_SIDE_WALK18_L_PATCH_B64 = "@2:1";
    const FARMER_SEAT_SIDE_B64 = "@2:2";
    function loadSeatSide() {
      const w = new Image(), p = new Image(), st = new Image(); let n = 0;
      const done = () => {
        if (++n < 3) return;
        const fr = [], frL = [];
        for (let k = 0; k < 18; k++) {
          const c = make(90, 74, (g) => { g.drawImage(w, k * 90, 0, 90, 74, 0, 0, 90, 74); }); c._ax = 45; c._ay = 70; fr.push(c);
          const m = make(90, 74, (g) => { g.translate(90, 0); g.scale(-1, 1); g.drawImage(c, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(p, k * 90, 0, 90, 74, 0, 0, 90, 74); });
          m._ax = 90 - c._ax; m._ay = c._ay; m._L = true; frL.push(m);
        }
        const seat = make(90, 88, (g) => { g.drawImage(st, 0, 0); }); seat._ax = 45; seat._ay = 84;
        sprites.horse_walk18 = fr; sprites.horse_walk18_L = frL; sprites.seat_farmer_side = seat;
      };
      w.onload = done; p.onload = done; st.onload = done;
      w.src = IMG(HORSE_SIDE_WALK18_B64); p.src = IMG(HORSE_SIDE_WALK18_L_PATCH_B64); st.src = IMG(FARMER_SEAT_SIDE_B64);
    }

    // ---- v0.141: the FRONT DIAGONAL in two layers (like the side view, v0.140). Gemini videos of the horse alone facing
    // bottom-LEFT: walk 14 frames (one stride), standing loop 30 frames (2.5s at 12/s), and the weight shift 31 frames (a hind leg
    // lifted and set down: it starts where the loop ends and ends where it starts, so it slots in with no jump). 90x74 like the
    // v0.141c (his remark: standing alone it kept lowering and raising its head, too regular to look natural): the loop is
    // now only the calm head-up breathing (video frames 0..44, played forward then back = no seam), and the head going down
    // and up (46..102) and the leg shift (106..164) are two separate moments played now and then (FD clips below).
    // side sheets, hooves on row 70, same size and colour. v0.141d: bottom-LEFT = the frames + a sock patch (tools/horse_diag_socks.py,
    // the patch flipped back: the white front sock moves to its right front leg, screen-left; rows walk / base / head / leg),
    // bottom-RIGHT = the frames mirrored as they are. The seat = the farmer ridden on the magenta horse
    // (tools/seat_from_magenta.py), mirrored for bottom-right.
    const HORSE_FDIAG_WALK14_B64 = "@2:3";
    const HORSE_FDIAG_BASE23_B64 = "@3:0";
    const HORSE_FDIAG_HEAD29_B64 = "@3:1";
    const HORSE_FDIAG_LEG30_B64 = "@4:0";
    const HORSE_FDIAG_DL_PATCH_B64 = "@4:1";
    const FARMER_SEAT_FDIAG_B64 = "@4:2";
    function loadSeatFDiag() {
      const L = [['walk14', HORSE_FDIAG_WALK14_B64, 14], ['base23', HORSE_FDIAG_BASE23_B64, 23], ['head29', HORSE_FDIAG_HEAD29_B64, 29], ['leg30', HORSE_FDIAG_LEG30_B64, 30]];
      const imgs = L.map(() => new Image()), P = new Image(), st = new Image(); let n = 0;
      const done = () => {
        if (++n < L.length + 2) return;
        L.forEach(([k, , N], row) => {
          const fl = [], fr = [];
          for (let i = 0; i < N; i++) {
            // v0.141d: the white front sock is on its RIGHT front leg in every view (the front view shows it on the screen-left leg):
            // bottom-left = the frames + the sock patch (Gemini put it on the other leg), bottom-right = the frames mirrored as made
            const c = make(90, 74, (g) => { g.drawImage(imgs[row], i * 90, 0, 90, 74, 0, 0, 90, 74); g.drawImage(P, i * 90, row * 74, 90, 74, 0, 0, 90, 74); });
            c._ax = 45; c._ay = 70; c._L = true; fl.push(c);
            const m = make(90, 74, (g) => { g.translate(90, 0); g.scale(-1, 1); g.drawImage(imgs[row], i * 90, 0, 90, 74, 0, 0, 90, 74); });
            m._ax = 45; m._ay = 70; m._L = true; fr.push(m);   // _L: already facing their own way, never flipped
          }
          sprites['horse_fdl_' + k] = fl; sprites['horse_fdr_' + k] = fr;
        });
        const seat = make(90, 88, (g) => { g.drawImage(st, 0, 0); }); seat._ax = 45; seat._ay = 84;
        sprites.seat_farmer_fdiag = seat;
      };
      imgs.forEach((im) => { im.onload = done; }); P.onload = done; st.onload = done;
      L.forEach(([, b], i) => { imgs[i].src = IMG(b); }); P.src = IMG(HORSE_FDIAG_DL_PATCH_B64); st.src = IMG(FARMER_SEAT_FDIAG_B64);
    }

    // ---- v0.143: the seat = his own picture in a riding pose seen from the front (Gemini 1000149296), hat 16px like the other
    // views, his face above the horse's ears; the horse's head is drawn again over him.
    // ---- v0.142: the FRONT view in two layers (like the side and the front diagonal). The horse alone walking toward the camera
    // (Gemini video from horse_front_v4_start_16x9.png, 14 frames = one stride, same scale and colour as the other views) and,
    // until its standing video is made, the start picture standing still; the seat = the farmer ridden on the magenta horse
    // (reins taken out in Gemini, tools/seat_from_magenta.py), drawn over the horse; two reins drawn by the code.
    const HORSE_FRONT_WALK14_B64 = "@5:0";
    const HORSE_FRONT_STAND_B64 = "@5:1";
    const FARMER_SEAT_FRONT_B64 = "@5:2";
    function loadSeatFront() {
      const w = new Image(), st = new Image(), se = new Image(); let n = 0;
      const done = () => {
        if (++n < 3) return;
        const fr = [];
        for (let i = 0; i < 14; i++) { const c = make(90, 74, (g) => { g.drawImage(w, i * 90, 0, 90, 74, 0, 0, 90, 74); }); c._ax = 45; c._ay = 70; c._L = true; fr.push(c); }
        const s0 = make(90, 74, (g) => { g.drawImage(st, 0, 0); }); s0._ax = 45; s0._ay = 70; s0._L = true;
        const seat = make(90, 88, (g) => { g.drawImage(se, 0, 0); }); seat._ax = 45; seat._ay = 84;
        sprites.horse_fr_walk14 = fr; sprites.horse_fr_stand = [s0]; sprites.seat_farmer_front = seat;
      };
      w.onload = done; st.onload = done; se.onload = done;
      w.src = IMG(HORSE_FRONT_WALK14_B64); st.src = IMG(HORSE_FRONT_STAND_B64); se.src = IMG(FARMER_SEAT_FRONT_B64);
    }

    // ---- v0.139: the horse seen three-quarter from the front, bottom-RIGHT (Gemini videos made facing bottom-left, flipped by
    // tools/build_horse_diag.py: near front leg = its left front = white sock). 80x78 frames, hooves on row 74, centre x 40.
    // Rider walking 28 / standing 12 / weight shift 15, horse alone standing 12 / weight shift 14. Bottom-LEFT = mirrored + a
    // sock patch (tools/horse_left_socks.py auto, rows in the same order), like the side view in v0.138.
    const HORSE_DR_RIDER_WALK_B64 = "";
    const HORSE_DR_RIDER_IDLE_B64 = "";
    const HORSE_DR_RIDER_SHIFT_B64 = "";
    const HORSE_DR_IDLE_B64 = "";
    const HORSE_DR_SHIFT_B64 = "";
    const HORSE_DL_PATCH_B64 = "";
    function loadHorseDiag() {
      if (!HORSE_DR_RIDER_WALK_B64) return;   // v0.139b: the diagonal is off (his decision 2026-12-15: it did not match the side view); its sheets are kept in assets/horse/diag/
      const L = [['rider_dr_walk28', HORSE_DR_RIDER_WALK_B64, 28, 0], ['rider_dr_idle12', HORSE_DR_RIDER_IDLE_B64, 12, 1], ['rider_dr_shift15', HORSE_DR_RIDER_SHIFT_B64, 15, 2],
        ['horse_dr_idle12', HORSE_DR_IDLE_B64, 12, 3], ['horse_dr_shift14', HORSE_DR_SHIFT_B64, 14, 4]];
      const P = new Image(); let pOK = false;
      const left = () => {
        if (!pOK) return;
        for (const [k, , , row] of L) {
          const src = sprites[k], kl = k.replace('_dr_', '_dl_');
          if (!src || sprites[kl]) continue;
          sprites[kl] = src.map((c, i) => {
            const patch = make(80, 78, (g) => { g.drawImage(P, i * 80, row * 78, 80, 78, 0, 0, 80, 78); });
            const m = make(80, 78, (g) => { g.translate(80, 0); g.scale(-1, 1); g.drawImage(c, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(patch, 0, 0); });
            m._ax = 80 - c._ax; m._ay = c._ay; m._L = true; return m;
          });
        }
      };
      P.onload = () => { pOK = true; left(); }; P.src = IMG(HORSE_DL_PATCH_B64);
      for (const [k, b64, N] of L) {
        const img = new Image();
        img.onload = () => {
          const fr = [];
          for (let i = 0; i < N; i++) { const c = make(80, 78, (g) => { g.drawImage(img, i * 80, 0, 80, 78, 0, 0, 80, 78); }); c._ax = 40; c._ay = 74; fr.push(c); }
          sprites[k] = fr; left();
        };
        img.src = IMG(b64);
      }
    }

    // ---- v0.15: HORSE alone, FRONT view (facing the camera) - 12 frames, 56x74, seamless 2.0s breathing loop ----
    const CUSTOM_HORSE_FRONT_IDLE_B64 = "@5:3";
    function loadHorseFront() {
      const img = new Image();
      img.onload = () => {
        const FW = 56, FH = 74, N = 12;
        const frames = [];
        for (let k = 0; k < N; k++) {
          const c = make(FW, FH, (g) => { g.drawImage(img, k * FW, 0, FW, FH, 0, 0, FW, FH); });
          c._ax = 28; c._ay = 70; // ground contact, centred between the hooves
          frames.push(c);
        }
        sprites.horse_front_idle12 = frames;
      };
      img.src = IMG(CUSTOM_HORSE_FRONT_IDLE_B64);
    }

    // ---- v0.18: HORSE alone, BACK view (tail toward the camera) - 12 frames, 56x74, seamless 2.25s breathing loop. Loaded but NOT drawn yet: it goes live together with the rider-from-behind sheets ----
    const CUSTOM_HORSE_BACK_IDLE_B64 = "@5:4";
    function loadHorseBack() {
      const img = new Image();
      img.onload = () => {
        const FW = 56, FH = 74, N = 12;
        const frames = [];
        for (let k = 0; k < N; k++) {
          const c = make(FW, FH, (g) => { g.drawImage(img, k * FW, 0, FW, FH, 0, 0, FW, FH); });
          c._ax = 28; c._ay = 70; // same anchor and size as the front horse, so switching views never jumps
          frames.push(c);
        }
        sprites.horse_back_idle12 = frames;
      };
      img.src = IMG(CUSTOM_HORSE_BACK_IDLE_B64);
    }

    // ---- v0.19: farmer RIDING the horse, BACK view (facing away from the camera) - 12 frames, 56x78 (taller than the front: the hat reaches higher), seamless 2.67s breathing loop ----
    const CUSTOM_RIDER_BACK_IDLE_B64 = "@5:5";
    function loadRiderBack() {
      const img = new Image();
      img.onload = () => {
        const FW = 56, FH = 78, N = 12;
        const frames = [];
        for (let k = 0; k < N; k++) {
          const c = make(FW, FH, (g) => { g.drawImage(img, k * FW, 0, FW, FH, 0, 0, FW, FH); });
          c._ax = 28; c._ay = 74; // hooves line up with the unmounted back horse sprite (ground row 70 there, 74 here because the frame is 4px taller)
          frames.push(c);
        }
        sprites.rider_back_idle12 = frames;
      };
      img.src = IMG(CUSTOM_RIDER_BACK_IDLE_B64);
    }

    // ---- v0.20: farmer RIDING the horse WALKING, BACK view - 26 frames, 56x78, seamless gait loop (26 video frames = 1.08s at source speed) ----
    const CUSTOM_RIDER_BACK_WALK_B64 = "@6:0";
    const CUSTOM_HOUSE_B64 = "@1:11";
    // v0.33: chicken coop (static picture), 142x129, 1 game pixel per Gemini pixel-art block
    const CUSTOM_COOP_B64 = "@1:12";
    // v0.40: HAYSTACK - 6 stages (stage 0 = thinnest straw from Gemini try 1, 1..5 = try 3), 1 game px per Gemini block,
    // tools/build_haystack.py. _ax/_ay = centre / bottom row of the pile body (loose straws may lie below it), _bw = body width there.
    const HAY_B64 = [
      "@7:0",
      "@7:1",
      "@7:2",
      "@7:3",
      "@7:4",
      "@7:5"
    ];
    const HAY_ANCH = [[18, 4, 32], [11, 9, 19], [18, 19, 26], [23, 24, 33], [24, 38, 38], [44, 61, 52]];
    function loadHay() {
      sprites.hay = [];
      HAY_B64.forEach((b, k) => {
        const img = new Image();
        img.onload = () => {
          const c = make(img.width, img.height, (g) => { g.drawImage(img, 0, 0); });
          c._ax = HAY_ANCH[k][0]; c._ay = HAY_ANCH[k][1]; c._bw = HAY_ANCH[k][2];
          // a few straws on the top edge that sway in the wind (top-most pixel of 4 columns spread over the crown)
          const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, tops = [];
          for (let x = 0; x < c.width; x++) { for (let y = 0; y < c.height; y++) if (d[(y * c.width + x) * 4 + 3] > 0) { tops.push([x, y]); break; } }
          tops.sort((a, b) => a[1] - b[1]);
          c._tips = [];
          for (const t of tops) { if (c._tips.length >= 4) break; if (c._tips.every(q => Math.abs(q[0] - t[0]) > 3)) c._tips.push(t); }
          sprites.hay[k] = c;
        };
        img.src = IMG(b);
      });
    }
    // v0.41: FOREST - Gemini trees / plants / rocks, 1 game px per Gemini block (tools/build_flora_js.py): name -> [png, ax, ay, tw, w, h]
    // (ax, ay) = the point standing on the ground, tw = trunk / base width. Loaded into sprites['fl_' + name].
    const FLORA_B64 = {"oak_try1":["@7:6",86,128,42,163,129],"oak_young_try1":["@7:7",38,128,25,91,129],"oak_small1":["@7:8",43,87,10,86,88],"oak_small2":["@7:9",22,94,5,46,95],"oak_small3":["@7:10",17,95,6,60,96],"pine1":["@7:11",42,129,41,83,130],"pine2":["@7:12",34,109,20,68,110],"pine3":["@7:13",24,75,25,50,76],"birch1":["@7:14",38,128,10,79,129],"birch2":["@7:15",26,99,7,64,100],"birch3":["@7:16",16,60,4,35,61],"maple1":["@7:17",41,126,9,84,127],"maple2":["@7:18",48,97,14,97,98],"maple3":["@8:0",20,63,4,42,64],"willow1":["@8:1",53,125,53,106,126],"willow2":["@8:2",25,95,15,71,96],"willow3":["@8:3",20,61,6,45,62],"sapling_oak":["@8:4",8,39,18,18,40],"sapling_spruce":["@8:5",8,32,18,18,33],"sapling_birch":["@8:6",8,41,17,17,42],"sapling_maple":["@8:7",8,38,18,18,39],"sapling_willow":["@8:8",8,33,17,17,34],"berry_bush":["@8:9",20,35,42,42,36],"flower_bush":["@8:10",20,35,42,42,36],"fern":["@8:11",20,35,41,41,36],"stump":["@8:12",21,26,43,43,27],"mush_brown":["@8:13",4,7,10,10,8],"mush_red":["@8:14",5,9,11,11,10],"rock_moss":["@8:15",6,8,13,13,9],"pebbles":["@8:16",4,7,10,10,8],"flowers_yellow":["@8:17",6,8,12,12,9],"flowers_purple":["@8:18",6,8,12,12,9],"grass_tuft":["@8:19",6,10,12,12,11],"branch":["@8:20",6,10,12,12,11],"log_mossy":["@8:21",14,18,28,28,19],"log_hollow":["@8:22",12,18,25,25,19],"stump_broken":["@8:23",12,27,25,25,28],"root_upturned":["@8:24",16,31,32,32,32],"rock_big1":["@8:25",16,27,33,33,28],"rock_big2":["@8:26",14,29,30,30,30],"rock_big3":["@8:27",20,15,42,42,16],"rock_big4":["@8:28",18,26,36,36,27],"rock_big5":["@8:29",16,24,33,33,25],"rock_big6":["@8:30",18,28,37,37,29],"rock_round":["@8:31",4,6,8,8,7],"rock_flat":["iVBORw0KGgoAAAANSUhEUgAAAAgAAAAFCAYAAAB4ka1VAAAAkklEQVR4Xi2NQQqCQABF34wJRYusuUUrbxHerkVBumkXdJVaFBijIigRgdE2EGNyQust/ubB+4I/QbCwSEHT1FTVE33RolP9hNHKmrcB0SKtBUeisytRvEGEy7UdTYfoJMObjJHOgCQtcF2XvCyR2/2Ow/GEUgpvprjdH6R5wYeWV938Ljrmvm9NbcChr6TxuXdfYYM4Bo8+AOUAAAAASUVORK5CYII=",4,4,8,8,5],"rock_cracked":["@8:32",6,10,13,13,11],"rock_mossy":["@8:33",4,5,9,9,6],"rock_mossy_fern":["@8:34",6,9,13,13,10],"rock_sandy":["@8:35",4,6,9,9,7],"rock_pebbles4":["iVBORw0KGgoAAAANSUhEUgAAAAgAAAAGCAYAAAD+Bd/7AAAAoUlEQVR4XmNgYGBgYOXk/C8eJvsfxEYHLIxsTP8z8ksYXrx7x7CaYSqDQYH2/4nMZgyXLjxk6Pt2mYERpIOZgen/X6Z/DAz/GBjVOTn+Z9hYMHz9zcIw/fNRBkbNdPX/tVJeDHvPv2DY/HUfw6vdLxkZRBkg1r1mYGR6dPsWw53nnxkevn/DwP2LEyy+qzGbodbbEZuTICDESeu/o5E62BQACPs14QD7giYAAAAASUVORK5CYII=",4,5,8,8,6],"rock_wet_dark":["@8:36",5,7,11,11,8],"rock_pointed":["@8:37",4,6,8,8,7],"rock_pair_grass":["@8:38",4,7,10,10,8]};
    function loadFlora() {
      for (const name in FLORA_B64) {
        const f = FLORA_B64[name], img = new Image();
        img.onload = () => {
          const c = make(img.width, img.height, (g) => {
            g.drawImage(img, 0, 0);
            if (name.startsWith('birch')) {   // Gemini's birch leaves are very bright lime: tone the leaves (not the white bark) down a little
              const id = g.getImageData(0, 0, img.width, img.height), d = id.data;
              for (let i = 0; i < d.length; i += 4) if (d[i + 3] && d[i + 1] > d[i + 2] + 25) { d[i] *= 0.82; d[i + 1] *= 0.86; d[i + 2] *= 0.8; }
              g.putImageData(id, 0, 0);
            }
          });
          c._ax = f[1]; c._ay = f[2]; sprites['fl_' + name] = c;
        };
        img.src = IMG(f[0]);
      }
    }
    // v0.44: pen gate opening / closing (Gemini Neon video, 1:1 on the Gemini pixel grid, tools/build_gate.py): 23 frames 58x54,
    // 0 closed, 1-3 latch up, 4-11 swing OUT (toward the camera, strap hinges on the left), 12 open, 13-20 swing back, 21-22 latch down.
    const GATE_ANIM_B64 = "@6:1";
    function loadGateAnim() {
      const img = new Image();
      img.onload = () => { const W = 58, H = img.height; sprites.gate_anim = []; for (let k = 0; k < 23; k++) sprites.gate_anim.push(make(W, H, (g) => { g.drawImage(img, k * W, 0, W, H, 0, 0, W, H); })); };
      img.src = IMG(GATE_ANIM_B64);
    }
    // v0.48: the farmer opening the pen gate from outside WITHOUT stepping (Gemini 1000144998, frames 18-118, one game px per
    // Gemini block, tools/build_gate_farmer2.py + tools/fix_gate_clip2.py: his colours mapped to the game's back-view palette and
    // the game's dark outline added, so he looks exactly like the game farmer): 51 frames 59x65 at 12 fps; the gate in it lines
    // up with the gate sheet at x+2; gate_open_flat = the open gate alone (door edge-on at its left post); farmer_hold = him
    // alone in the last frame (shown, standing, until the player moves - no jump at the hand-over).
    const GATE_CLIP_B64 = "@6:2";
    const GATE_OPEN_FLAT_B64 = "@6:3";
    const FARMER_HOLD0_B64 = "@6:4";
    // v0.58: the gate from INSIDE the pen (tools/build_gate_inside2.py): the gate leaf drawn from the game's own gate picture,
    // the farmer = the game sprite with one arm from Gemini 1000145088 (him alone): opening = his arm pushes, closing = it pulls
    const GATE_IN_OPEN_B64 = "@6:5";
    const GATE_IN_CLOSE_B64 = "@6:6";
    const FARMER_HOLD_B64 = "@9:0";
    function loadGateClip() {
      const img = new Image();
      img.onload = () => { const W = 59, H = img.height; sprites.gate_clip = []; for (let k = 0; k < 51; k++) sprites.gate_clip.push(make(W, H, (g) => { g.drawImage(img, k * W, 0, W, H, 0, 0, W, H); })); };
      img.src = IMG(GATE_CLIP_B64);
      const im2 = new Image();
      im2.onload = () => { sprites.gate_open_flat = make(im2.width, im2.height, (g) => { g.drawImage(im2, 0, 0); }); };
      im2.src = IMG(GATE_OPEN_FLAT_B64);
      const im3 = new Image();
      im3.onload = () => { sprites.farmer_hold = make(im3.width, im3.height, (g) => { g.drawImage(im3, 0, 0); }); sprites.farmer_hold._ax = 11; sprites.farmer_hold._ay = 54; };
      im3.src = IMG(FARMER_HOLD_B64);
      const im4 = new Image();   // v0.49: him in the first frame = after the reversed (closing) clip
      im4.onload = () => { sprites.farmer_hold0 = make(im4.width, im4.height, (g) => { g.drawImage(im4, 0, 0); }); sprites.farmer_hold0._ax = 11; sprites.farmer_hold0._ay = 54; };
      im4.src = IMG(FARMER_HOLD0_B64);
      for (const [key, src] of [['gate_in_open', GATE_IN_OPEN_B64], ['gate_in_close', GATE_IN_CLOSE_B64]]) {   // v0.58: 61x74 frames
        const im = new Image();
        im.onload = () => { const W = 61, H = im.height; const a = []; for (let k = 0; k < im.width / W; k++) a.push(make(W, H, (g) => { g.drawImage(im, k * W, 0, W, H, 0, 0, W, H); })); sprites[key] = a; };
        im.src = IMG(src);
      }
    }
    // v0.59: the farmer going into / coming out of the coop (tools/build_coop_door.py): 88x77 frames over the coop picture
    // (pixels equal to the coop are transparent), 12 fps; enter 108 frames, exit 84 frames
    const COOP_ENTER_B64 = "@9:1";
    const COOP_EXIT_B64 = "@9:2";
    // v0.60: the inside of the coop (Gemini, tools/clean_coop_interior.py + tools/coop_interior_to_game.py): 301x168 game pixels
    // (v0.60b: sampled 0.55x so the crates and nests fit the farmer's size; same pixel size as the farm)
    const COOP_ROOM_B64 = "@9:3";
    // v0.146: the house (living room, empty) and its furniture, all on one grid (tools/house_room_to_game.py)
    const HOUSE_ROOM_B64 = "@10:0";   // v0.148: the straight room (no perspective), even bright light, empty fireplace
    // v0.157: the room in LAYERS (tools/house_layers.py): shell = frame + baseboard, the back door and the fireplace as their own pieces,
    // and seamless floor / wall tiles that fill the room cell by cell (HOUSE.compose)
    const HOUSE_SHELL_B64 = "@10:1";
    const HOUSE_DOOR_B64 = "@10:2";
    const DOOR_WHITE_B64 = "@10:3";   // v0.168: modern white panel door with a brass knob (tools/house_layers.py door)
    const HOUSE_FIRE_B64 = "@10:4";
    const TILE_FLOOR_WOOD_B64 = "@11:0";
    const TILE_WALL_WOOD_B64 = "@11:1";
    const TILE_FLOOR_WHITE_B64 = "@11:2";   // v0.159: modern cream ceramic tiles, 16 px each = one paint cell (tools/house_layers.py grid)
    const TILE_WALL_BLUE_B64 = "@11:3";   // v0.161: modern blue-grey board and batten, one batten per 16 px strip
    const TILE_FLOOR_COBBLE_B64 = "@11:4";   // v0.163: rustic cobblestone (mortar warmed by the code)
    const TILE_WALL_FLOWERS_B64 = "@11:5";   // v0.163: cream wallpaper with small roses
    const TILE_FLOOR_PINK_B64 = "@11:6";   // v0.164: pastel pink + cream checker (8 px tiles, 2 per paint cell)
    const TILE_WALL_PINK_B64 = "@11:7";   // v0.164: pastel pink wallpaper, thin stripes and little white hearts
    const TILE_FLOOR_HERRING_B64 = "@11:8";   // v0.165: light oak herringbone parquet, 128 px (the game's animal drawing style: dark outlines, rich shading)
    const TILE_WALL_GARDEN_B64 = "@11:9";   // v0.165: sage green wall with climbing roses, 128 px so the roses keep their petals
    const FURN_BED_B64 = "@11:10";   // v0.149: the straight bed (Stardew view)
    const FURN_BED_SLEEP_B64 = "@11:11";   // v0.149: the farmer asleep in it
    const FURN_BED_SIDE_B64 = "@11:12";   // v0.151: the bed crosswise (headboard left)
    const FURN_BED_SIDE_SLEEP_B64 = "@11:13";
    const FURN_TVSTAND_B64 = "@11:14";   // v0.154: the TV table (51x21), Gemini on green tvstand_alone_green_1000149992.jpg
    const FURN_TV_B64 = "@11:15";   // v0.154: the old black TV (42x51), tv_alone_green_1000149991.jpg
    const FURN_SOFA_FRONT_B64 = "@11:16";   // v0.156: the green sofa, 4 ways (front 69x41, side 31x65 + its mirror, back 69x35)
    const FURN_SOFA_SIDE_B64 = "@11:17";
    const FURN_SOFA_BACK_B64 = "@11:18";
    // v0.173: the rugs (Gemini, one green sheet assets/house/rugs/rugs_set1_green_1000150303.jpg, drawn from straight above; rebuilt on its
    // true pixel grid (6.55 px) and reduced 1.5x with flat colours (the runner 1.75x, so turned it fits the first room's floor); ROTATE turns them 90 degrees by the code: _r)
    const RUG_BRAIDED_B64 = "@11:19";
    const RUG_RED_B64 = "@11:20";
    const RUG_PINK_B64 = "@11:21";
    const RUG_ROSES_B64 = "@11:22";
    const RUG_RUNNER_B64 = "@11:23";
    // v0.175: the two pots (Gemini, white, assets/house/plants/pots_white_green_1000150365.jpg; 26x26 and 16x16 (v0.176: 12 was too small to read) + a dark outline by the code);
    // the HOUSE recolours them (POT_COLORS) like the doors
    const POT_BIG_B64 = "@11:24";
    const POT_SMALL_B64 = "@11:25";
    // v0.179: plush toys (Gemini assets/house/plush/plush_try1_green_1000150452.jpg; his choice: only the two bears and the bunny for now;
    // rebuilt on the 8.6 px grid, reduced with the eyes, nose and mouth kept dark: tools/house_plush_cut.py) - 32, 20 and 24 px tall
    const PLUSH_BEAR_BIG_B64 = "@11:26";
    const PLUSH_BEAR_B64 = "@11:27";
    const PLUSH_BUNNY_B64 = "@11:28";
    // v0.176: the six plants, four growth pictures each (Gemini: the pot four times with the plant growing, assets/house/plants/plant_*_green_*.jpg;
    // cut on the pot grid - the pot found by its white rows, 1 game pixel = pot height / 26 (big) or / 16 (small) - and over the pot only plant colours kept;
    // v0.178 (his note: the trunk looked outside the pot, behind it): trunks and stems are kept down into the soil (tools/house_plants_cut.py)
    const PLANT_MONSTERA_1_B64 = "@11:29";
    const PLANT_MONSTERA_2_B64 = "@11:30";
    const PLANT_MONSTERA_3_B64 = "@11:31";
    const PLANT_MONSTERA_4_B64 = "@11:32";
    const PLANT_ROSES_1_B64 = "iVBORw0KGgoAAAANSUhEUgAAAAwAAAAFCAYAAABxeg0vAAAATklEQVR4XmNgwALq56b9T2sJ+w+SyuqMAdNEgfTOUEzFMdY6/yNtdP6HWmiiSKY46mMo9jdVw22bi6HifxdDJRQF8dZaEH6MpTZunWgAAEqrGLNxy3CAAAAAAElFTkSuQmCC";
    const PLANT_ROSES_2_B64 = "@11:33";
    const PLANT_ROSES_3_B64 = "@11:34";
    const PLANT_ROSES_4_B64 = "@11:35";
    const PLANT_LEMON_1_B64 = "@11:36";
    const PLANT_LEMON_2_B64 = "@11:37";
    const PLANT_LEMON_3_B64 = "@11:38";
    const PLANT_LEMON_4_B64 = "@11:39";
    const PLANT_CACTUS_1_B64 = "iVBORw0KGgoAAAANSUhEUgAAAAoAAAACCAYAAABhYU3QAAAAPklEQVR4XmNgQAML9jT/L5mW9h9dnCXaWuc/IwMTg4w4L8MtZgaG+89fMHz+/hWsrjLA6v+9Nx8ZGP8yMAAASD8Te+MDEQMAAAAASUVORK5CYII=";
    const PLANT_CACTUS_2_B64 = "@11:40";
    const PLANT_CACTUS_3_B64 = "@11:41";
    const PLANT_CACTUS_4_B64 = "@11:42";
    const PLANT_TULIP_1_B64 = "iVBORw0KGgoAAAANSUhEUgAAAAoAAAAECAYAAAC3OK7NAAAAW0lEQVR4XmNgQAK5vYH/YdzCvhA4GyuYtDHjf+P8WAxFLMiq04N8/t958ILhyYOvGIYwxlkb/P/H8IdBQoSHgYHhH8MDSW6GNTP2M4JUFvla/X/z4QvD7z//GACQ9SDmoFigJgAAAABJRU5ErkJggg==";
    const PLANT_TULIP_2_B64 = "@12:0";
    const PLANT_TULIP_3_B64 = "@12:1";
    const PLANT_TULIP_4_B64 = "@12:2";
    const PLANT_LAVENDER_1_B64 = "iVBORw0KGgoAAAANSUhEUgAAAAoAAAAGCAYAAAD68A/GAAAAXElEQVR4XmNgQALuuc7/kfnIgAWZE+XpyaAoqfT/zdv3DD7uZgwJbmWMuDRSDhijbXX+MzIwMYgK8jAwMPxj6N90Amxdgb/NfyaG/wyv3n5i+PkXzQWl/pY4PQMA0cgXqM2BRcsAAAAASUVORK5CYII=";
    const PLANT_LAVENDER_2_B64 = "iVBORw0KGgoAAAANSUhEUgAAAAwAAAAHCAYAAAA8sqwkAAAAoklEQVR4XmNgQALu2SH/Qdw5m7v+T9/WA2bbZduBaRhghDFKZ5f/v3jhGsMz1g8M/lpWDG/ffmFgZ2Nk+PaDkeHmq4sMzMzsDPv7djPCNYBAYV/pf0YWFobvn78x/P//h+H6o0cM3o6mDGWRdSjq4KBjRT3c+qqZVShOIRswRtvq////l4FBUoSLoXfTcaxWJ9rq/f/xn5GBGZ81FQEWWJ0EAKATOJ73szVvAAAAAElFTkSuQmCC";
    const PLANT_LAVENDER_3_B64 = "@12:3";
    const PLANT_LAVENDER_4_B64 = "@12:4";
    function loadCoopDoor() {
      for (const [key, src] of [['house_room', HOUSE_ROOM_B64], ['house_shell', HOUSE_SHELL_B64], ['house_door', HOUSE_DOOR_B64], ['door_white', DOOR_WHITE_B64], ['house_fire', HOUSE_FIRE_B64], ['tile_floor_wood', TILE_FLOOR_WOOD_B64], ['tile_wall_wood', TILE_WALL_WOOD_B64], ['tile_floor_white', TILE_FLOOR_WHITE_B64], ['tile_wall_blue', TILE_WALL_BLUE_B64], ['tile_floor_cobble', TILE_FLOOR_COBBLE_B64], ['tile_wall_flowers', TILE_WALL_FLOWERS_B64], ['tile_floor_pink', TILE_FLOOR_PINK_B64], ['tile_wall_pink', TILE_WALL_PINK_B64], ['tile_floor_herring', TILE_FLOOR_HERRING_B64], ['tile_wall_garden', TILE_WALL_GARDEN_B64], ['furn_bed', FURN_BED_B64], ['furn_bed_sleep', FURN_BED_SLEEP_B64], ['furn_bed_side', FURN_BED_SIDE_B64], ['furn_bed_side_sleep', FURN_BED_SIDE_SLEEP_B64], ['furn_tvstand', FURN_TVSTAND_B64], ['furn_tv', FURN_TV_B64], ['furn_sofa_front', FURN_SOFA_FRONT_B64], ['furn_sofa_side', FURN_SOFA_SIDE_B64], ['furn_sofa_back', FURN_SOFA_BACK_B64], ['rug_braided', RUG_BRAIDED_B64], ['rug_red', RUG_RED_B64], ['rug_pink', RUG_PINK_B64], ['rug_roses', RUG_ROSES_B64], ['rug_runner', RUG_RUNNER_B64], ['pot_big', POT_BIG_B64], ['pot_small', POT_SMALL_B64], ['plush_bear_big', PLUSH_BEAR_BIG_B64], ['plush_bear', PLUSH_BEAR_B64], ['plush_bunny', PLUSH_BUNNY_B64], ['plant_monstera_1', PLANT_MONSTERA_1_B64], ['plant_monstera_2', PLANT_MONSTERA_2_B64], ['plant_monstera_3', PLANT_MONSTERA_3_B64], ['plant_monstera_4', PLANT_MONSTERA_4_B64], ['plant_roses_1', PLANT_ROSES_1_B64], ['plant_roses_2', PLANT_ROSES_2_B64], ['plant_roses_3', PLANT_ROSES_3_B64], ['plant_roses_4', PLANT_ROSES_4_B64], ['plant_lemon_1', PLANT_LEMON_1_B64], ['plant_lemon_2', PLANT_LEMON_2_B64], ['plant_lemon_3', PLANT_LEMON_3_B64], ['plant_lemon_4', PLANT_LEMON_4_B64], ['plant_cactus_1', PLANT_CACTUS_1_B64], ['plant_cactus_2', PLANT_CACTUS_2_B64], ['plant_cactus_3', PLANT_CACTUS_3_B64], ['plant_cactus_4', PLANT_CACTUS_4_B64], ['plant_tulip_1', PLANT_TULIP_1_B64], ['plant_tulip_2', PLANT_TULIP_2_B64], ['plant_tulip_3', PLANT_TULIP_3_B64], ['plant_tulip_4', PLANT_TULIP_4_B64], ['plant_lavender_1', PLANT_LAVENDER_1_B64], ['plant_lavender_2', PLANT_LAVENDER_2_B64], ['plant_lavender_3', PLANT_LAVENDER_3_B64], ['plant_lavender_4', PLANT_LAVENDER_4_B64]]) {   // v0.146 (+ v0.151, v0.154, v0.156)
        const im = new Image(); im.onload = () => {
          sprites[key] = make(im.width, im.height, (g) => g.drawImage(im, 0, 0));
          if (key.startsWith('rug_')) sprites[key + '_r'] = make(im.height, im.width, (g) => { g.translate(im.height, 0); g.rotate(Math.PI / 2); g.drawImage(im, 0, 0); });   // v0.173: a rug turned 90 degrees
          if (key.startsWith('furn_bed_side') || key === 'furn_sofa_side') sprites[key + '_m'] = make(im.width, im.height, (g) => { g.translate(im.width, 0); g.scale(-1, 1); g.drawImage(im, 0, 0); });   // v0.151: headboard right = the mirror
        }; im.src = IMG(src);
      }
      { const im = new Image(); im.onload = () => { sprites.coop_room = make(im.width, im.height, (g) => g.drawImage(im, 0, 0)); }; im.src = IMG(COOP_ROOM_B64); }
      for (const [key, src] of [['coop_enter', COOP_ENTER_B64], ['coop_exit', COOP_EXIT_B64]]) {
        const im = new Image();
        im.onload = () => { const W = 88, H = im.height, a = []; for (let k = 0; k < im.width / W; k++) a.push(make(W, H, (g) => { g.drawImage(im, k * W, 0, W, H, 0, 0, W, H); })); sprites[key] = a; };
        im.src = IMG(src);
      }
    }
    // v0.89: the farmer with his egg basket, always in his LEFT hand (tools/build_carry.py, build_egg_take.py, build_basket_atlas.py)
    const CARRY_B64 = "@12:5";
    const CARRY_EGGS_B64 = "@12:6";
    const TAKE_B64 = "@12:7";
    const TAKE_EGGS_B64 = "@12:8";
    const DOOR_B64 = "@12:9";        // v0.91: the basket over the coop door clips
    const DOOR_EGGS_B64 = "@12:10";
    function loadBasket() {
      const ways = ['down', 'up', 'right', 'left', 'up_right', 'up_left', 'down_right', 'down_left'];
      const cells = (img, x, y, w, h, n, ax, ay) => Array.from({ length: n }, (_, k) => { const c = make(w, h, (g) => { g.drawImage(img, x + k * w, y, w, h, 0, 0, w, h); }); c._ax = ax; c._ay = ay; return c; });
      const get = (b64, f) => { const im = new Image(); im.onload = () => f(im); im.src = IMG(b64); };
      get(CARRY_B64, (im) => ways.forEach((w, r) => { sprites['carry_' + w + '_walk8'] = cells(im, 0, r * 60, 48, 60, 8, 24, 56); sprites['carry_' + w + '_idle6'] = cells(im, 384, r * 60, 48, 60, 6, 24, 56); }));
      get(CARRY_B64, (im) => { sprites.carry_switch = cells(im, 0, 480, 48, 60, 5, 24, 56); });
      get(DOOR_B64, (im) => { sprites.door_basket = make(im.width, im.height, (g) => g.drawImage(im, 0, 0)); });
      get(DOOR_EGGS_B64, (im) => { sprites.door_eggs = make(im.width, im.height, (g) => g.drawImage(im, 0, 0)); });
      get(TAKE_B64, (im) => { sprites.egg_take = cells(im, 0, 0, 64, 64, im.width / 64, 30, 60); });
      get(CARRY_EGGS_B64, (im) => { sprites.carry_eggs = make(im.width, im.height, (g) => g.drawImage(im, 0, 0)); });
      get(TAKE_EGGS_B64, (im) => { sprites.take_eggs = make(im.width, im.height, (g) => g.drawImage(im, 0, 0)); });
    }
    function loadCoop() {
      const img = new Image();
      img.onload = () => { sprites.coop = make(COOP.w, COOP.h, (g) => { g.drawImage(img, 0, 0); }); };
      img.src = IMG(CUSTOM_COOP_B64);
    }
    // v0.34: pen fence pieces (from the Gemini fence picture, 1:1 pixel grid, shortened to 38px by removing rows - tools/build_fence.py)
    const FENCE_B64 = {
      back: "@8:39",
      front: "@8:40",
      frontOpen: "@8:41",
      sideLt: "@8:42",
      sideLb: "@8:43",
      sideRt: "@8:44",
      sideRb: "@8:45"
    };
    function loadFence() {
      for (const k in FENCE_B64) {
        const img = new Image();
        img.onload = () => { sprites['fence_' + k] = make(img.width, img.height, (g) => { g.drawImage(img, 0, 0); }); };
        img.src = IMG(FENCE_B64[k]);
      }
    }
    function loadHouse() {
      const img = new Image();
      img.onload = () => {
        const c = make(FARMHOUSE.w, FARMHOUSE.h, (g) => { g.drawImage(img, 0, 0); });
        sprites.farmhouse = c;
      };
      img.src = IMG(CUSTOM_HOUSE_B64);
    }
    function loadRiderBackWalk() {
      const img = new Image();
      img.onload = () => {
        const FW = 56, FH = 78, N = 26;
        const frames = [];
        for (let k = 0; k < N; k++) {
          const c = make(FW, FH, (g) => { g.drawImage(img, k * FW, 0, FW, FH, 0, 0, FW, FH); });
          c._ax = 28; c._ay = 74; // same anchor as the standing back rider, so stop/start never jumps
          frames.push(c);
        }
        sprites.rider_back_walk26 = frames;
      };
      img.src = IMG(CUSTOM_RIDER_BACK_WALK_B64);
    }

    // ---- v0.15: farmer RIDING the horse, FRONT view - 12 frames, 56x74, seamless 1.46s breathing loop ----
    const CUSTOM_RIDER_FRONT_IDLE_B64 = "@12:11";
    // v0.16: farmer RIDING the horse WALKING, FRONT view (facing the camera) - 28 frames, 56x74, seamless gait loop (28 video frames = 1.17s at source speed)
    const CUSTOM_RIDER_FRONT_WALK_B64 = "@12:12";
    function loadRiderFrontWalk() {
      const img = new Image();
      img.onload = () => {
        const FW = 56, FH = 74, N = 28;
        const frames = [];
        for (let k = 0; k < N; k++) {
          const c = make(FW, FH, (g) => { g.drawImage(img, k * FW, 0, FW, FH, 0, 0, FW, FH); });
          c._ax = 28; c._ay = 70; // same anchor as the standing front rider, so stop/start never jumps
          frames.push(c);
        }
        sprites.rider_front_walk28 = frames;
      };
      img.src = IMG(CUSTOM_RIDER_FRONT_WALK_B64);
    }

    function loadRiderFront() {
      const img = new Image();
      img.onload = () => {
        const FW = 56, FH = 74, N = 12;
        const frames = [];
        for (let k = 0; k < N; k++) {
          const c = make(FW, FH, (g) => { g.drawImage(img, k * FW, 0, FW, FH, 0, 0, FW, FH); });
          c._ax = 28; c._ay = 70; // hooves line up with the unmounted front horse sprite
          frames.push(c);
        }
        sprites.rider_front_idle12 = frames;
      };
      img.src = IMG(CUSTOM_RIDER_FRONT_IDLE_B64);
    }

    // ---- v0.25: chickens (hen and rooster) - side view facing LEFT (right = mirrored), from Gemini in-place videos ----
    // each sheet = 8 walk frames + 6 run frames in one row; frame 0 = standing pose until the peck videos arrive
    const CUSTOM_HEN_SIDE_RUN_B64 = "@8:46";   // v0.94
    const CUSTOM_HEN_FRONTDIAG_RUN_B64 = "@8:47";   // v0.95
    const CUSTOM_ROOSTER_FRONTDIAG_WALK_B64 = "@8:48";   // v0.96
    const CUSTOM_ROOSTER_FRONTDIAG_PECK_B64 = "@8:49";   // v0.97
    const CUSTOM_ROOSTER_FRONTDIAG_RUN_B64 = "@13:0";   // v0.100
    const CUSTOM_HEN_BACKDIAG_PECK_B64 = "@13:1";
    const CUSTOM_HEN_BACKDIAG_RUN_B64 = "@13:2";
    const CUSTOM_HEN_BACKDIAG_WALK_B64 = "@13:3";   // v0.101
    const CUSTOM_ROOSTER_BACKDIAG_WALK_B64 = "@13:4";   // v0.106
    const CUSTOM_ROOSTER_BACKDIAG_PECK_B64 = "@13:5";   // v0.107
    const CUSTOM_ROOSTER_BACKDIAG_RUN_B64 = "@13:6";   // v0.108
    const CUSTOM_HEN_B64 = "@13:7";
    // v0.26: rooster stand (1) + peck (16) + look around (10) frames, 32x27, from the rooster peck video (12 fps: every 2nd video frame)
    const CUSTOM_ROOSTER_PECK_B64 = "@13:8";
    // v0.27: hen stand (1) + peck (11) + look around (8) frames, 24x23, from the hen peck video (12 fps)
    const CUSTOM_HEN_PECK_B64 = "@13:9";
    const CUSTOM_ROOSTER_B64 = "@13:10";
    // v0.30: back-view chicken sheets (Gemini back stills -> in-place videos 1000144504/06 walk, 1000144509/10 peck)
    const CUSTOM_HEN_BACK_WALK_B64 = "@13:11";
    const CUSTOM_ROOSTER_BACK_WALK_B64 = "@13:12";
    const CUSTOM_HEN_BACK_PECK_B64 = "@14:0";
    // v0.31: back-view RUN sheets (6 frames, videos 1000144609 hen / 1000144610 rooster)
    const CUSTOM_HEN_BACK_RUN_B64 = "@14:1";
    const CUSTOM_ROOSTER_BACK_RUN_B64 = "@14:2";
    // v0.32: FRONT view (walking toward the camera) - hen only so far (videos 1000144620 walk, 1000144621/22 peck+look)
    const CUSTOM_HEN_FRONT_WALK_B64 = "@14:3";
    const CUSTOM_ROOSTER_FRONT_WALK_B64 = "@14:4";   // v0.74 (video 1000146458)
    const CUSTOM_ROOSTER_FRONT_PECK_B64 = "@14:5";   // v0.75 (video 1000146459, bowed deeper by tools/bow_rooster_front_peck.py)
    const CUSTOM_ROOSTER_FRONT_RUN_B64 = "@14:6";   // v0.76 (video 1000146460)
    const CUSTOM_HEN_FRONT_RUN_B64 = "@14:7";   // v0.77 (video 1000146462)
    const CUSTOM_HEN_FRONTDIAG_WALK_B64 = "@14:8";   // v0.78: 8 walk + 1 standing (video 1000146464)
    const CUSTOM_HEN_FRONTDIAG_PECK_B64 = "@14:9";   // v0.93
    const CUSTOM_HEN_FRONT_PECK_B64 = "@14:10";
    const CUSTOM_ROOSTER_BACK_PECK_B64 = "@14:11";
    function loadChickens() {
      const one = (b64, FW, FH, AX, AY, key) => {
        const img = new Image();
        img.onload = () => {
          const walk = [], run = [];
          for (let k = 0; k < 14; k++) {
            const c = make(FW, FH, (g) => { g.drawImage(img, k * FW, 0, FW, FH, 0, 0, FW, FH); });
            c._ax = AX; c._ay = AY;   // feet center (mirror-safe: AX is the exact middle)
            (k < 8 ? walk : run).push(c);
          }
          sprites[key + '_walk8'] = walk;
          if (key !== 'hen') sprites[key + '_run6'] = run;   // v0.94: the hen's side run has its own sheet
        };
        img.src = IMG(b64);
      };
      one(CUSTOM_HEN_B64, 24, 23, 12, 21, 'hen');
      one(CUSTOM_ROOSTER_B64, 32, 27, 16, 25, 'rooster');
      // v0.26: stand + peck + look-around clips (same frame size / anchor as the walk sheet of that bird)
      const acts = (b64, FW, FH, AX, AY, key, nPeck, nLook, noFlip) => {
        const img = new Image();
        img.onload = () => {
          const all = [];
          for (let k = 0; k < 1 + nPeck + nLook; k++) {
            const c = make(FW, FH, (g) => { g.drawImage(img, k * FW, 0, FW, FH, 0, 0, FW, FH); });
            c._ax = AX; c._ay = AY; if (noFlip) c._noFlip = true; all.push(c);
          }
          sprites[key + '_stand'] = all[0];
          sprites[key + '_peck'] = all.slice(1, 1 + nPeck);
          sprites[key + '_look'] = all.slice(1 + nPeck);
        };
        img.src = IMG(b64);
      };
      acts(CUSTOM_ROOSTER_PECK_B64, 32, 27, 16, 25, 'rooster', 16, 10);
      acts(CUSTOM_HEN_PECK_B64, 24, 23, 12, 21, 'hen', 11, 8);
      // v0.30: BACK view (walking away from the camera) - walk 8 + stand/peck/look, same frame, anchor and scale as the side sheets.
      // Back sprites are never mirrored (_noFlip): the bird is seen from behind, left/right flipping would only make the legs jump.
      const backWalk = (b64, FW, FH, AX, AY, key, n = 8, name = '_walk8', diag = false) => {   // v0.78 diag: may be mirrored; a frame after the n walk frames = standing
        const img = new Image();
        img.onload = () => {
          const walk = [];
          for (let k = 0; k < n; k++) {
            const c = make(FW, FH, (g) => { g.drawImage(img, k * FW, 0, FW, FH, 0, 0, FW, FH); });
            c._ax = AX; c._ay = AY; c._noFlip = !diag; walk.push(c);
          }
          if (diag && img.width > n * FW && !sprites[key + '_stand']) {   // until that view has its peck clip
            const c = make(FW, FH, (g) => { g.drawImage(img, n * FW, 0, FW, FH, 0, 0, FW, FH); });
            c._ax = AX; c._ay = AY; sprites[key + '_stand'] = c;
          }
          sprites[key + name] = walk;
        };
        img.src = IMG(b64);
      };
      backWalk(CUSTOM_HEN_BACK_WALK_B64, 24, 23, 12, 21, 'hen_back');
      backWalk(CUSTOM_ROOSTER_BACK_WALK_B64, 32, 27, 16, 25, 'rooster_back');
      backWalk(CUSTOM_HEN_SIDE_RUN_B64, 24, 23, 12, 21, 'hen', 14, '_run6', true);          // v0.94: side run, wings flapping (14 frames, mirrored for the right)
      backWalk(CUSTOM_HEN_BACK_RUN_B64, 24, 23, 12, 21, 'hen_back', 6, '_run6');          // v0.31: real back run
      backWalk(CUSTOM_ROOSTER_BACK_RUN_B64, 32, 27, 16, 25, 'rooster_back', 6, '_run6');
      backWalk(CUSTOM_HEN_FRONT_WALK_B64, 24, 23, 12, 21, 'hen_front');                   // v0.32: front view (never mirrored either)
      backWalk(CUSTOM_HEN_FRONT_RUN_B64, 24, 23, 12, 21, 'hen_front', 6, '_run6');          // v0.77: run, wings flapping
      backWalk(CUSTOM_HEN_FRONTDIAG_WALK_B64, 24, 23, 12, 21, 'hen_frontdiag', 8, '_walk8', true);   // v0.78: first diagonal (faces bottom-left, right = mirrored)
      backWalk(CUSTOM_HEN_FRONTDIAG_RUN_B64, 24, 23, 12, 21, 'hen_frontdiag', 12, '_run6', true);   // v0.95: run, wings flapping
      backWalk(CUSTOM_HEN_BACKDIAG_RUN_B64, 24, 23, 12, 21, 'hen_backdiag', 18, '_run6', true);   // v0.103: run, wings flapping
      backWalk(CUSTOM_HEN_BACKDIAG_WALK_B64, 24, 23, 12, 21, 'hen_backdiag', 8, '_walk8', true);   // v0.101: three-quarter back (faces top-left, right = mirrored)
      backWalk(CUSTOM_ROOSTER_FRONT_WALK_B64, 32, 27, 16, 25, 'rooster_front');   // v0.74
      backWalk(CUSTOM_ROOSTER_FRONTDIAG_WALK_B64, 32, 27, 16, 25, 'rooster_frontdiag', 8, '_walk8', true);   // v0.96: three-quarter front walk + standing frame
      backWalk(CUSTOM_ROOSTER_BACKDIAG_WALK_B64, 32, 27, 16, 25, 'rooster_backdiag', 8, '_walk8', true);   // v0.106: three-quarter back (faces top-left, right = mirrored)
      backWalk(CUSTOM_ROOSTER_BACKDIAG_RUN_B64, 32, 27, 16, 25, 'rooster_backdiag', 20, '_run6', true);   // v0.108: run, wings flapping (the last chicken video)
      backWalk(CUSTOM_ROOSTER_FRONTDIAG_RUN_B64, 32, 27, 16, 25, 'rooster_frontdiag', 15, '_run6', true);   // v0.100: run, wings flapping
      backWalk(CUSTOM_ROOSTER_FRONT_RUN_B64, 32, 27, 16, 25, 'rooster_front', 6, '_run6');   // v0.76: run, wings flapping
      acts(CUSTOM_ROOSTER_FRONT_PECK_B64, 32, 27, 16, 25, 'rooster_front', 36, 23, true);   // v0.98: a real front peck
      acts(CUSTOM_ROOSTER_FRONTDIAG_PECK_B64, 32, 27, 16, 25, 'rooster_frontdiag', 31, 20);   // v0.97: three-quarter front (mirrored for the right)
      acts(CUSTOM_ROOSTER_BACKDIAG_PECK_B64, 32, 27, 16, 25, 'rooster_backdiag', 35, 27);   // v0.107: three-quarter back (beak lowered to the ground by tools/rooster_backdiag_peck_low.py)
      acts(CUSTOM_HEN_FRONT_PECK_B64, 24, 23, 12, 21, 'hen_front', 18, 19, true);
      acts(CUSTOM_HEN_BACKDIAG_PECK_B64, 28, 23, 14, 21, 'hen_backdiag', 30, 20);   // v0.102: three-quarter back (wider frame: the neck stretches out)
      acts(CUSTOM_HEN_FRONTDIAG_PECK_B64, 24, 23, 12, 21, 'hen_frontdiag', 32, 20);   // v0.93: three-quarter front (mirrored for the right)
      acts(CUSTOM_HEN_BACK_PECK_B64, 24, 23, 12, 21, 'hen_back', 20, 18, true);
      acts(CUSTOM_ROOSTER_BACK_PECK_B64, 32, 27, 16, 25, 'rooster_back', 13, 14, true);
    }

    function init() {
      buildWildflowers();
      buildBridgeSprite();
      buildTreesAndProps();
      buildFarmerPortrait();
      // what the first picture and the first steps need
      loadCustomFrontBackIdle();
      loadCustomSideIdle();
      loadCustomWalk();
      loadCustomFront();
      loadCustomBack();
      loadFarmerDiag();
      loadHouse();
      loadCoop();
      loadFence();
      loadFlora();   // v0.41
      loadHorseIdle();
      loadChickens();
      loadHay();     // v0.40
      // v0.67: the rest right after it, one at a time
      for (const f of [loadBasket, loadRiderIdle, loadRiderWalk, loadHorseLeft, loadSeatSide, loadSeatFDiag, loadSeatFront, loadHorseDiag, loadHorseFront,
        loadHorseBack, loadRiderFront, loadRiderBack, loadRiderFrontWalk, loadRiderBackWalk, loadGateAnim, loadGateClip, loadCoopDoor]) LATER.add(f);
    }

    return { init, sprites, FLORA: FLORA_B64 };
  })();

  /* ===========================================================================
     v0.68: SKINS - the farmer's outfits. A skin is only a few colour ramps (brightness -> colour): FARMER_PARTS_B64 says which pixel of every
     walking / standing frame is overalls (1), shirt (2), strap (3), the far arm (4), a stray outline pixel to drop (5) or a notch to fill (6),
     and the frames are repainted in place. Made by tools/skins/. v0.69: the pen-gate pictures too, v0.70: the coop door, v0.71: riding, v0.73: plowing.
     =========================================================================== */
  const SKINS = (() => {
    const FW = 48, FH = 60;
    const FARMER_PARTS_B64 = "@14:12";
    const FARMER_PARTS_B64_GATE = "@14:13";   // v0.69: the pen gate (outside clip 51 x 59x65; under it inside open 19 and close 17 x 61x74, the two standing pictures 24x55)
    const FARMER_PARTS_B64_COOP = "@14:14";   // v0.70: the coop door (going in 108, under it coming out 84 x 88x77)
    const FARMER_PARTS_B64_RIDER = "@14:15";   // v0.71: riding (side, back, front: standing then walking)
    const FARMER_PARTS_B64_PLOW = "@14:16";   // v0.73: plowing (the U-turn; below it side, front, back)
    const FARMER_PARTS_B64_BASKET = "@14:17";   // v0.89
    const MAPS = [FARMER_PARTS_B64, FARMER_PARTS_B64_GATE, FARMER_PARTS_B64_COOP, FARMER_PARTS_B64_RIDER, FARMER_PARTS_B64_PLOW, FARMER_PARTS_B64_BASKET];
    // sprites (second name = its mirror), frame size, part map, place of the first frame in it (the others follow to the right)
    const SHEETS = ['right_walk8|left_walk8', 'right_idle6|left_idle6', 'down_walk8', 'down_idle6', 'up_walk8', 'up_idle6',
      'up_right_walk8|up_left_walk8', 'up_right_idle6|up_left_idle6', 'down_right_walk8|down_left_walk8', 'down_right_idle6|down_left_idle6']
      .map((k, i) => ({ k: k.split('|').map((n) => 'farmer_' + n), w: FW, h: FH, m: 0, x: 0, y: i * FH }))
      .concat([
        { k: ['gate_clip'], w: 59, h: 65, m: 1, x: 0, y: 0 }, { k: ['gate_in_open'], w: 61, h: 74, m: 1, x: 0, y: 65 }, { k: ['gate_in_close'], w: 61, h: 74, m: 1, x: 1159, y: 65 },
        { k: ['farmer_hold'], w: 24, h: 55, m: 1, x: 2196, y: 65 }, { k: ['farmer_hold0'], w: 24, h: 55, m: 1, x: 2220, y: 65 },
        { k: ['coop_enter'], w: 88, h: 77, m: 2, x: 0, y: 0 }, { k: ['coop_exit'], w: 88, h: 77, m: 2, x: 0, y: 77 },
        { k: ['rider_idle12', 'rider_idle12_L'], w: 90, h: 74, m: 3, x: 0, y: 0 }, { k: ['rider_walk14', 'rider_walk14_L'], w: 90, h: 74, m: 3, x: 1080, y: 0 },   // v0.138: + the left frames
        { k: ['rider_back_idle12'], w: 56, h: 78, m: 3, x: 0, y: 74 }, { k: ['rider_back_walk26'], w: 56, h: 78, m: 3, x: 672, y: 74 },
        { k: ['rider_front_idle12'], w: 56, h: 74, m: 3, x: 0, y: 152 }, { k: ['rider_front_walk28'], w: 56, h: 74, m: 3, x: 672, y: 152 },
        { k: ['plow_side'], w: 179, h: 72, m: 4, x: 0, y: 72 }, { k: ['plow_turn'], w: 179, h: 72, m: 4, x: 0, y: 0 },
        { k: ['plow_front'], w: 64, h: 88, m: 4, x: 2148, y: 72 }, { k: ['plow_back'], w: 72, h: 100, m: 4, x: 2788, y: 72 }, { k: ['egg_take'], w: 64, h: 64, m: 5, x: 0, y: 540 }, { k: ['carry_switch'], w: FW, h: FH, m: 5, x: 0, y: 480 }
      ], ['down', 'up', 'right', 'left', 'up_right', 'up_left', 'down_right', 'down_left'].flatMap((w, r) => [   // v0.89: with the basket
        { k: ['carry_' + w + '_walk8'], w: FW, h: FH, m: 5, x: 0, y: r * FH }, { k: ['carry_' + w + '_idle6'], w: FW, h: FH, m: 5, x: 384, y: r * FH }]));
    const LIST = [
      { id: 'classic', name: 'CLASSIC' },
      { id: 'pink', name: 'PINK',
        1: [[0,8,7,12],[25,26,25,38],[37,34,33,51],[52,48,48,67],[67,58,61,80],[80,70,77,94],[93,84,94,113],[105,93,106,126],[125,112,126,146]],
        2: [[0,10,3,8],[22,58,14,42],[38,99,25,60],[58,139,32,77],[74,182,39,96],[90,217,64,128],[106,237,80,147],[126,246,110,170],[157,255,150,197],[190,255,180,214]],
        3: [[35,28,30,40],[62,45,49,63],[79,54,58,75],[110,62,67,86]],
        4: [[30,58,32,25],[60,118,70,50],[85,160,98,68],[110,196,124,84]] }
    ];
    let cur = LIST[0], todo = [], asked = false;
    const maps = [];
    function table(ramp) {   // 256 brightness steps of one ramp
      const t = new Uint8Array(768);
      for (let l = 0; l < 256; l++) {
        let i = 0; while (i < ramp.length - 1 && l > ramp[i + 1][0]) i++;
        const a = ramp[i], b = ramp[Math.min(i + 1, ramp.length - 1)], k = b === a ? 0 : clamp((l - a[0]) / (b[0] - a[0]), 0, 1);
        for (let c = 0; c < 3; c++) t[l * 3 + c] = Math.round(a[c + 1] + (b[c + 1] - a[c + 1]) * k);
      }
      return t;
    }
    function askMap() {
      if (asked) return; asked = true;
      MAPS.forEach((b64, n) => {
        const img = new Image();
        img.onload = () => {
          const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
          const g = c.getContext('2d'); g.drawImage(img, 0, 0);
          const d = g.getImageData(0, 0, c.width, c.height).data, a = new Uint8Array(c.width * c.height);
          for (let i = 0; i < a.length; i++) a[i] = Math.round(d[i * 4] / 28);
          maps[n] = { a, w: c.width };
        };
        img.src = IMG(b64);
      });
    }
    function paint(c, sh, f, map, mirror) {
      const FW = sh.w, FH = sh.h, g = c.getContext('2d');
      if (!c._raw) c._raw = g.getImageData(0, 0, FW, FH);
      const out = new ImageData(new Uint8ClampedArray(c._raw.data), FW, FH), d = out.data;
      if (cur.t) for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
        let v = map.a[(sh.y + y) * map.w + sh.x + f * FW + x]; if (!v) continue;
        const i = (y * FW + x) * 4;
        if (v === 5) d[i + 3] = 0;
        else if (v === 6) { d[i] = 25; d[i + 1] = 17; d[i + 2] = 13; d[i + 3] = 255; }
        else {
          let l = 84;                                  // 7 / 8: a see-through pixel inside the shirt / overalls (it equalled the wall behind him)
          if (v > 6) { v = v === 7 ? 2 : 1; d[i + 3] = 255; } else l = Math.round(d[i] * 0.35 + d[i + 1] * 0.4 + d[i + 2] * 0.25);
          const t = cur.t[v]; l *= 3;
          d[i] = t[l]; d[i + 1] = t[l + 1]; d[i + 2] = t[l + 2];
        }
      }
      g.putImageData(out, 0, 0);
      if (mirror) { const m = mirror.getContext('2d'); m.setTransform(1, 0, 0, 1, 0, 0); m.clearRect(0, 0, FW, FH); m.translate(FW, 0); m.scale(-1, 1); m.drawImage(c, 0, 0); m.setTransform(1, 0, 0, 1, 0, 0); if (mirror._patch) m.drawImage(mirror._patch, 0, 0); }   // v0.138: the horse's left socks
    }
    function dress(job, end) {   // false = its pictures (or the part map) are not loaded yet, or the time of this turn is over
      const sh = job.sh, sets = sh.k.map((k) => PIXEL_ATLAS.sprites[k]), map = maps[sh.m];
      if (sets.some((a) => !a) || (cur.t && !map)) return false;
      const frames = sets.map((a) => Array.isArray(a) ? a : [a]), N = frames[0].length;
      while (job.f < N) { paint(frames[0][job.f], sh, job.f, map, frames[1] && frames[1][job.f]); job.f++; if (performance.now() > end) break; }
      return job.f >= N;
    }
    function tick(ms) {   // every frame: cheap, works only while something waits; v0.70: at most a few ms a turn, so a change never stutters
      if (!todo.length) return;
      const end = performance.now() + (ms || 5);
      todo = todo.filter((job) => performance.now() > end || !dress(job, end));
    }
    function mark() { for (const s of LIST) { const b = document.getElementById('btn-skin-' + s.id); if (b) b.classList.toggle('active', s === cur); } }
    function set(id) {
      const s = LIST.find((q) => q.id === id); if (!s || s === cur) return false;
      cur = s;
      if (s[1]) { askMap(); if (!s.t) { s.t = {}; for (const p of [1, 2, 3, 4]) s.t[p] = table(s[p]); } }
      todo = SHEETS.map((sh) => ({ sh, f: 0 }));
      mark(); tick(16);
      return true;
    }
    function bind(onPick) {   // the buttons of the SKINS list in the settings menu
      const box = document.getElementById('skins-list');
      for (const s of LIST) {
        const b = document.createElement('button');
        b.className = 'hud-btn'; b.id = 'btn-skin-' + s.id; b.textContent = s.name;
        b.addEventListener('click', () => { if (set(s.id)) onPick(s); });
        box.appendChild(b);
      }
      mark();
    }
    return { set, tick, bind, id: () => cur.id, waiting: () => todo.length };
  })();

  /* ===========================================================================
     SECTION 5: WORLD_GEN — SMOOTH 1-PIXEL SPLINE DISTANCE FIELDS & 2.5D VALLEY
     =========================================================================== */
  /* v0.194: TURF - the painted ground (his reference 2026-12-21: soft grass that thins out into the earth). Only the COLOUR of the
     ground: the surfaces (WORLD_GEN.surfaceMap) are decided as before, so nothing on the map moves.
     HOW: a seamless 384 px field of small blades (3-6 px, dark root, light tip, leaning a little), in 4 layers. Every blade has a rank;
     where the grass is thin (density) the blades of high rank are not there - it thins out blade by blade, never with a border - and
     what lies under shows: dark turf in thick grass, dry thatch, then the earth. Broad slow noise bends the colour (deep green ->
     olive -> straw) and the light. A small fixed palette, whole pixels: it stays pixel art.
     density() = how thick the grass is: thin where people and animals walk (roads, doors, the pen), patchy on the farm, thick outside. */
  const TURF = (() => {
    const N = 384, LAYERS = 4, rank = [], lum = [];
    const G = [   // four grasses, dark -> light
      [[52, 82, 38], [66, 99, 42], [79, 115, 46], [93, 130, 51], [110, 146, 57], [132, 163, 68]],
      [[66, 91, 40], [81, 107, 44], [96, 122, 48], [111, 136, 53], [129, 151, 61], [152, 169, 75]],
      [[84, 100, 43], [101, 116, 48], [117, 130, 53], [133, 143, 60], [152, 157, 70], [174, 176, 88]],
      [[112, 108, 52], [128, 123, 58], [144, 136, 64], [158, 148, 72], [174, 162, 84], [192, 180, 103]]];
    const E = [[118, 88, 50], [137, 105, 58], [153, 120, 66], [167, 133, 75], [180, 146, 86], [193, 160, 99], [207, 176, 117]];   // earth, dark -> light
    const STONE = [[122, 114, 98], [156, 148, 130], [90, 80, 64]];
    let made = false;
    function make() {
      made = true; const rnd = createRNG(19494);
      for (let l = 0; l < LAYERS; l++) {
        const R = new Uint8Array(N * N), L = new Uint8Array(N * N);
        for (let k = 0, n = N * N / 6.2; k < n; k++) {
          const x0 = Math.floor(rnd() * N), y0 = Math.floor(k / n * N), h = 3 + Math.floor(rnd() * rnd() * 4.2), lean = (rnd() - 0.5) * 2.4;   // the nearer blade over the farther one
          const r = 1 + Math.floor(rnd() * 254), b = rnd() < 0.12 ? 1 : 0;
          for (let j = 0; j < h; j++) {
            const x = (x0 + Math.round(lean * (j / h) * (j / h) * 1.6) + N) % N, y = (y0 - j + N) % N, i = y * N + x, t = j / (h - 1);
            R[i] = r; L[i] = Math.min(5, (t < 0.2 ? 1 : (t < 0.8 ? 2 : 3)) + b + (j === h - 1 && rnd() < 0.08 ? 1 : 0));
          }
        }
        rank.push(R); lum.push(L);
      }
    }
    const st = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
    // dw, dr = distance to the water and the road (px, < 0 inside); farm 0..1; worn 0..1 = trodden by people and animals; deep = the dark southern woods
    function density(x, y, dw, dr, farm, worn, deep) {
      const big = vnoise(x + 811, y + 377, 74), mid = vnoise(x + 23, y + 641, 27), sm = vnoise(x + 407, y + 59, 9);
      const n = big * 0.46 + mid * 0.36 + sm * 0.18;
      const wild = 0.80 + (n - 0.42) * 0.9, yard = 0.60 + (n - 0.5) * 2.0;
      let d = clamp(wild, 0.5, 1) * (1 - farm) + clamp(yard, 0.12, 0.95) * farm;
      d *= 1 - worn * (0.86 - sm * 0.12);
      d *= 1 - deep * 0.3;
      if (dr < 16) d *= st(-3.5, 13, dr + (mid - 0.5) * 9 + (sm - 0.5) * 7);      // the road's side is trodden too; a few blades stand on its edge
      if (dw < 12) d = Math.max(d, 0.94 * st(12, 3, dw) * st(-2, 5, dr));       // it stays green along the water
      return d;
    }
    function color(x, y, d, dr, deep) {
      if (!made) make();
      const i = (y % N) * N + x % N, h = hash2D(x, y), c = hash2D(x >> 1, y >> 1);
      const tone = vnoise(x + 131, y + 977, 58) * 0.6 + vnoise(x + 619, y + 211, 19) * 0.4, light = vnoise(x + 53, y + 87, 34) * 0.6 + vnoise(x + 5, y + 311, 11) * 0.4;
      const lift = light > 0.63 ? 1 : (light < 0.36 ? -1 : 0);
      const dry = (1 - d) * 2.5 + (tone - 0.5) * 2.9 - deep * 1.2 + 0.3;
      const g = G[clamp(Math.floor(dry + (c / 255 - 0.5) * 0.9 + 0.5), 0, 3)];
      const cut = (d < 0.5 ? d * d * 1.6 + d * 0.2 : d) * 255;                              // on nearly bare ground hardly a blade
      for (let l = 0; l < LAYERS; l++) {
        const r = rank[l][i]; if (!r || r > cut * (1 - l * 0.09)) continue;
        return g[clamp(Math.max(lum[l][i], d < 0.42 ? 2 : 0) + lift - (l > 1 ? 1 : 0) + (deep * 255 > c + 40 ? -1 : 0), 0, 5)];   // single blades on bare earth: no dark specks
      }
      // between the blades
      const under = d + (vnoise(x + 71, y + 13, 5) - 0.5) * 0.34 + (h / 255 - 0.5) * 0.12;
      if (under > 0.64) return g[clamp(1 + lift, 0, 2)];
      if (under > 0.50) return G[2][clamp(2 + lift, 1, 3)];
      if (under > 0.30) return G[3][clamp(2 + lift + (h > 200 ? 1 : 0), 1, 4)];        // dry thatch
      return earth(x, y, d, dr, h);
    }
    function earth(x, y, d, dr, h) {
      const v = vnoise(x + 13, (y + 41) * 1.7, 26) * 0.5 + vnoise(x + 5, (y + 77) * 1.8, 9) * 0.32 + vnoise(x + 301, (y + 9) * 1.5, 3) * 0.18;
      let k = 1.5 + v * 3.4 + (h / 255 - 0.5) * 0.7 - d * 1.1;
      if (dr < 0) k += st(0, 9, -dr) * 0.95 - 0.1;                                // the road: worn smooth and light in the middle
      if (dr > -3.2 && dr < 1.2) k -= 0.8 * (1 - Math.abs(dr + 1) / 2.2);         // its sunken edge
      const s = hash2D(x >> 1, y);                                               // small stones: 2 px and their shadow
      if (s === 77 && d < 0.4) return STONE[(x & 1) ? 0 : 1];
      if (hash2D(x >> 1, y - 1) === 77 && d < 0.4) return E[1];
      if (h === 9) return E[1];
      return E[clamp(Math.floor(k), 0, 6)];
    }
    function recolor(g, w, h) {   // an old picture of ground (the bridge's ends): its earth and grass, shade by shade, in these colours; the grey stones stay
      const im = g.getImageData(0, 0, w, h), a = im.data;
      for (let i = 0; i < a.length; i += 4) {
        const R = a[i], Q = a[i + 1], B = a[i + 2]; if (a[i + 3] < 8 || Math.max(R, Q, B) - Math.min(R, Q, B) < 34) continue;
        const l = R * 0.3 + Q * 0.59 + B * 0.11, P = Q > R ? G[1] : E;
        let best = P[0], bd = 999; for (const c of P) { const e = Math.abs(c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11 - l + (Q > R ? 14 : 12)); if (e < bd) { bd = e; best = c; } }
        a[i] = best[0]; a[i + 1] = best[1]; a[i + 2] = best[2];
      }
      g.putImageData(im, 0, 0);
    }
    // one blade of grass over something else (a stone's edge), or null
    function blade(x, y, d) { if (!made) make(); const i = (y % N) * N + x % N, r = rank[0][i]; return r && r <= d * 255 ? G[1][clamp(lum[0][i] + 1, 0, 5)] : null; }
    return { density, color, recolor, blade, G, E };
  })();

  const WORLD_GEN = (() => {
    const W = CONFIG.WORLD_W; // 1536
    const H = CONFIG.WORLD_H; // 1920
    const H0 = CONFIG.OLD_H;  // v0.104: the old world ends here; its own random numbers are used as before, so nothing in it moves
    const SURF = CONFIG.SURF;

    let surfaceMap = null, surfaceKeys = null;   // v0.67: surfaceKeys = the map holds ready-made pixel keys, this table gives their surface
    let waterDistHalf = null;
    let roadDistHalf = null;
    let waterProxGrid = null;

    let terrainCanvas = null;
    let minimapBase = null;

    let foamPoints = [];
    let currentStreams = [];
    let pondRipples = [];
    let flowers = [];
    let props = [];
    let colliders = [];
    let extraColliders = []; // v0.10: dynamic colliders that survive generate()

    let mainRiverSpline = null;
    let streamSpline = null;

    const POND_A = { cx: 1376, cy: 852, rx: 108, ry: 74 };
    const POND_B = { cx: 1476, cy: 878, rx: 86, ry: 66 };

    function evalPondDist(x, y) {
      const ax = (x - POND_A.cx) / POND_A.rx;
      const ay = (y - POND_A.cy) / POND_A.ry;
      const da = (Math.hypot(ax, ay) - 1.0) * 86;

      const bx = (x - POND_B.cx) / POND_B.rx;
      const by = (y - POND_B.cy) / POND_B.ry;
      const db = (Math.hypot(bx, by) - 1.0) * 74;

      return smin(da, db, 38);
    }

    function evalYardDist(x, y) {
      const dx = (x - CONFIG.YARD.cx) / CONFIG.YARD.rx;
      const dy = (y - CONFIG.YARD.cy) / CONFIG.YARD.ry;
      return (Math.hypot(dx, dy) - 1.0) * 50;
    }

    function bankWobble(x, y) {
      return Math.sin(x * 0.045 + y * 0.032) * 2.4 + Math.cos(x * 0.024 - y * 0.052) * 1.8;
    }

    function roadWobble(x, y) {
      return Math.sin(x * 0.065 - y * 0.055) * 1.35 + Math.cos(x * 0.042 + y * 0.072) * 0.95;
    }

    /* v0.51: the farm's ground is trodden earth, not the wild meadow: 0 = meadow ... 1 = bare earth.
       Bare in the chicken pen (they scratch it bare; tufts survive along the fence foot), in front of the house door and the
       pen gate; earth with thin grass around the house, the pen, the road junction and the wheat field; fades into the
       meadow over ~90 px and never reaches the river banks. */
    const sdBox = (x, y, x0, y0, x1, y1) => {
      const dx = Math.max(x0 - x, 0, x - x1), dy = Math.max(y0 - y, 0, y - y1);
      return (dx > 0 || dy > 0) ? Math.hypot(dx, dy) : -Math.min(x - x0, x1 - x, y - y0, y1 - y);
    };
    const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
    function farmArea(x, y) {   // v0.54: the farm clearing itself (1 inside), without the grass patches
      if (x < 220 || x > 1574 || y < 190 || y > 930) return 0;
      const warp = (vnoise(x + 300, y + 500, 70) - 0.5) * 56 + (vnoise(x + 90, y + 40, 24) - 0.5) * 22;
      return 1 - sstep(-30, 4, sdBox(x, y, 362, 298, 1432, 812) - 70 + warp);
    }
    function yardWeight(x, y) {
      // v0.52 (user: "everything inside the farm the same colour, like the road"): the whole farm clearing - between the
      // north fence, the west and south woods and the river - is trodden earth; it fades into the meadow at its edge
      if (x < 220 || x > 1574 || y < 190 || y > 930) return 0;
      const warp = (vnoise(x + 300, y + 500, 70) - 0.5) * 56 + (vnoise(x + 90, y + 40, 24) - 0.5) * 22;   // organic edge
      let w = 1 - sstep(-30, 4, sdBox(x, y, 362, 298, 1432, 812) - 70 + warp);   // v0.53: east edge +384   // rounded corners (r 70)
      const dw = waterDistHalf[y * W + x] * 0.5;
      if (dw < 26) w *= clamp((dw - 9) / 17, 0, 1);                                           // green river banks
      if (w <= 0.02) return w;
      // v0.54 (user: "some places with grass, professionally"): grass survives where nobody walks - in patches away from
      // the roads, the buildings and the field, in the shade under the old oaks and at the foot of the pen fence
      const HX0 = FARMHOUSE.x - FARMHOUSE.ax;
      const busy = Math.min(
        sdBox(x, y, HX0 - 10, FARMHOUSE.y - 160, HX0 + FARMHOUSE.w + 10, FARMHOUSE.y + 40),
        sdBox(x, y, PEN.x0, PEN.yBack - 40, PEN.x1, PEN.yFront + 34),
        sdBox(x, y, 452, 714, 768, 836));
      const rd = roadDistHalf[y * W + x] * 0.5;
      const free = sstep(16, 60, rd) * sstep(14, 64, busy);
      const blob = vnoise(x + 517, y + 913, 52) * 0.75 + vnoise(x + 71, y + 233, 17) * 0.25;
      let g = free * sstep(0.44, 0.72, blob + (vnoise(x + 3, y + 7, 7) - 0.5) * 0.16);
      for (const [ox, oy] of [[285, 290], [330, 825], [890, 315]]) {                            // shade of the old oaks
        const d = Math.hypot(x - ox, (y - oy + 6) * 1.5);
        g = Math.max(g, 1 - sstep(22, 50, d + (vnoise(x, y, 9) - 0.5) * 14));
      }
      const fo = Math.min(Math.abs(x - PEN.x0), Math.abs(x - PEN.x1), Math.abs(y - PEN.yFront), Math.abs(y - PEN.yBack));
      if (fo < 5 && x > PEN.x0 - 5 && x < PEN.x1 + 5 && y > PEN.yBack - 5 && y < PEN.yFront + 5) g = Math.max(g, 0.55 * (1 - fo / 5));   // fence foot
      return w * (1 - 0.82 * g);
    }
    const inFarm = (x, y) => farmArea(x, y) > 0.5;
    // v0.194: how trodden the ground is (0..1), for TURF: the pen (scratched bare), the doors, the buildings' feet, the yard where the roads meet, the field's edge
    function trodden(x, y) {
      if (x < 220 || x > 1574 || y < 190 || y > 930) return 0;
      const n = (vnoise(x + 61, y + 17, 21) - 0.5) * 26 + (vnoise(x + 7, y + 3, 8) - 0.5) * 9, near = (d, a, b) => 1 - sstep(a, b, d + n), HX0 = FARMHOUSE.x - FARMHOUSE.ax;
      let w = near(sdBox(x, y, HX0 + 4, FARMHOUSE.y - 60, HX0 + FARMHOUSE.w - 4, FARMHOUSE.y + 14), 2, 40) * 0.85;
      if (PEN.inside(x, y)) { const fo = Math.min(x - PEN.x0, PEN.x1 - x, PEN.yFront - y, y - PEN.yBack); w = Math.max(w, 0.9 * sstep(0, 11, fo + n * 0.25)); }
      else w = Math.max(w, near(sdBox(x, y, PEN.x0, PEN.yBack, PEN.x1, PEN.yFront), 2, 26) * 0.4);
      w = Math.max(w, near(Math.hypot(x - PEN.gateX, (y - PEN.yFront) * 1.2), 14, 52) * 0.9, near(evalYardDist(x, y), -4, 34) * 0.75, near(sdBox(x, y, 452, 714, 768, 836), 0, 24) * 0.4);
      return w;
    }

    /* v0.104: the jetty of the forest lake: a walkway of planks from the shore, a wide deck at its end. Painted on the ground; BRIDGE = one walks on it */
    function jetty(g) {
      const J = FOREST_LAKE.JETTY, dot = (x, y, c, s) => { if (s !== undefined) surfaceMap[y * W + x] = s; };   // v0.133: only its surfaces (the map was placed with them); the picture is JETTY_PIC
      const P = [['#d39a5e', '#b87c46', '#b27642', '#a86e3c', '#8c5830'], ['#c88f55', '#a96f3d', '#a56b3a', '#9b6335', '#81502b'], ['#dba468', '#c0844c', '#ba7e48', '#b07642', '#926036']];
      const face = (x0, x1, y) => {                // the front edge of the planks above the water: beam, shadow, posts
        for (let x = x0; x < x1; x++) for (let k = 0; k < 7; k++) dot(x, y + k, k === 0 ? '#2c1a0f' : k < 3 ? '#8c5830' : k < 4 ? '#6a4224' : k < 5 ? '#4a2c17' : '#2c1a0f', SURF.BANK);
      };
      const slab = (x0, x1, y0, y1) => {
        for (let y = y0; y < y1; y++) {
          const n = Math.floor((y - y0) / 6), k = (y - y0) % 6, c = P[hash2D(n * 7 + x0, 3) % 3], in0 = hash2D(n, 11) & 1, in1 = hash2D(n, 29) & 1;
          for (let x = x0 + in0; x < x1 - in1; x++) {
            let col = k === 5 ? '#4e301a' : c[k];
            if (k < 5 && hash2D(x >> 2, y * 5 + n) < 22) col = c[4];                       // grain
            if ((k === 2) && (x === x0 + 4 || x === x1 - 5)) col = '#4e301a';              // nails
            if (x === x0 + in0 || x === x1 - in1 - 1) col = '#2c1a0f';
            dot(x, y, col, SURF.BRIDGE);
          }
        }
      };
      const a = J.x - J.hw, b = J.x + J.hw, yd = J.y1 + J.dh;
      face(J.x - J.dw, J.x + J.dw, yd);
      slab(a, b, J.y0, J.y1); slab(J.x - J.dw, J.x + J.dw, J.y1, yd);
      for (let x = J.x - J.dw; x < J.x + J.dw; x++) { if (x < a || x >= b) dot(x, J.y1, '#2c1a0f'); }
      for (const x of [J.x - J.dw + 4, J.x - 3, J.x + J.dw - 9]) for (let i = 0; i < 5; i++) for (let k = 3; k < 11; k++) dot(x + i, yd + k, i === 0 || i === 4 || k === 10 ? '#24140b' : i === 1 ? '#8c5830' : '#5d3a20', SURF.BANK);
    }

    function generate() {
      const rng = createRNG(20260303);

      foamPoints = [];
      currentStreams = [];
      pondRipples = [];
      flowers = [];
      props = [];
      colliders = [];

      // 1. Smooth Catmull-Rom Splines (Winding River, Tributary & Dirt Roads)
      mainRiverSpline = SPLINE.sampleSpline([
        // v0.53: the whole river, its tributary and the lake moved 384 px east (room for stables and barns beside the chickens)
        [1714, -40, 36],
        [1664, 90,  36],
        [1574, 210, 38],
        [1542, 325, 37],
        [1619, 445, 38],
        [1658, 520, 36],
        [1658, 596, 36],
        [1554, 705, 40],
        [1414, 825, 44],
        [1456, 955, 40],
        [1529, 1075, 38],
        [1589, 1195, 38]
      ], 14);
      // v0.104: ...and on, through the southern woods, into the forest lake (a second piece, so that the old river keeps its exact course)
      {
        const on = SPLINE.sampleSpline([[1529, 1075, 38], [1589, 1195, 38], [1640, 1282, 37], [1632, 1362, 38], [1562, 1418, 41], [1476, 1440, 46], [1388, 1468, 52], [1290, 1500, 56], [1190, 1530, 60]], 14);
        mainRiverSpline = { pts: mainRiverSpline.pts.concat(on.pts.slice(15)), segments: mainRiverSpline.segments.concat(on.segments.slice(14)) };
      }

      streamSpline = SPLINE.sampleSpline([
        [2084, 200, 17],
        [1944, 240, 18],
        [1834, 295, 19],
        [1734, 368, 21],
        [1629, 435, 25]
      ], 14);

      const mainRoadSpline = SPLINE.sampleSpline([
        [660,  -30, 21],
        [660,  110, 21],
        [660,  215, 21],
        [642,  330, 21],
        [652,  445, 22],
        [672,  548, 24],
        [775,  596, 21],
        [900,  584, 21],
        [1015, 590, 20],      // v0.35: kept clear of the pen's front fence (y 552), then up to the moved bridge
        [1140, 586, 20],      // v0.53: on across the new animal quarter to the bridge (+384)
        [1270, 588, 20],
        [1400, 585, 20],
        [1514, 583, 20],
        [1556, 562, 19],      // v0.129 (what the map was placed with; v0.130 repaints the road at the bridge afterwards: ROAD_AT_BRIDGE)
        [1610, 556, 19],
        [1700, 556, 19],
        [1770, 553, 20],
        [1812, 518, 20],
        [1864, 465, 19],
        [1889, 415, 18]
      ], 14);

      // v0.54 (user: "what use is the road to the woods in front of the house? the road must go to the door"):
      // the old west path is gone; a short path leaves the main road and ends at the house steps
      const westPathSpline = SPLINE.sampleSpline([
        [664, 556, 14],
        [612, 574, 13],
        [548, 582, 13],
        [492, 578, 14],
        [471, 572, 15]
      ], 14);

      const lakeSpurSpline = SPLINE.sampleSpline([   // v0.53: follows the lake east (was 790,594 -> 852,822)
        [1250, 592, 13],
        [1262, 660, 12],
        [1276, 730, 12],
        [1296, 790, 13]
      ], 12);

      // v0.104: the path from the farm to the forest lake and its jetty
      const lakePathSpline = SPLINE.sampleSpline([
        [1006, 596, 12], [1018, 690, 11], [1002, 800, 12], [1016, 905, 12], [984, 1000, 12], [1004, 1092, 12], [1046, 1170, 12], [1026, 1256, 13], [1008, 1318, 14], [1010, 1350, 15]
      ], 14);

      terrainCanvas = document.createElement('canvas');
      terrainCanvas.width = W;
      terrainCanvas.height = H;
      const g = terrainCanvas.getContext('2d');
      g.imageSmoothingEnabled = false;
      const imgData = g.createImageData(W, H);
      const baked = PF && PF.world && PF.world.W === W && PF.world.H === H ? PF.world : null;
      if (baked) {   // v0.67: made once when the site was published (tools/bake_world.py): the same ground, maps and things, without the work
        const px32 = new Uint32Array(imgData.data.buffer), k = baked.key, col = baked.col, N = W * H;
        for (let i = 0; i < N; i++) px32[i] = col[k[i]];
        g.putImageData(imgData, 0, 0);
        surfaceMap = k; surfaceKeys = baked.srf;
        waterDistHalf = baked.water; roadDistHalf = baked.road;
        const t = baked.things;
        foamPoints = t.foam; flowers = t.flowers; pondRipples = t.ripples; props = t.props;
        currentStreams = t.streams.map((q) => Object.assign(q, { spline: q.spline ? streamSpline : mainRiverSpline }));
        colliders = t.colliders.map((c) => c.gate ? gateCollider : c);
        waterProxGrid = Float32Array.from(t.prox);
      } else {
      surfaceMap = new Uint8Array(W * H);
      waterDistHalf = new Int8Array(W * H);
      roadDistHalf = new Int8Array(W * H);
      waterDistHalf.fill(120);
      roadDistHalf.fill(120);
      // 2. Spatial Grids for Instant Per-Pixel Distance Field Evaluation
      const CELL = 8;
      for (const q of streamSpline.segments) q.stream = true;
      const allWaterSegs = [...mainRiverSpline.segments, ...streamSpline.segments];
      const allRoadSegs = [...mainRoadSpline.segments, ...westPathSpline.segments, ...lakeSpurSpline.segments];

      const waterGrid = SPLINE.buildSpatialGrid(allWaterSegs, W, H, CELL, 22);
      const roadGrid = SPLINE.buildSpatialGrid(allRoadSegs, W, H, CELL, 18);

      const pondX0 = Math.floor((POND_A.cx - POND_A.rx - 44) / CELL);
      const pondX1 = Math.ceil((POND_B.cx + POND_B.rx + 44) / CELL);
      const pondY0 = Math.floor((POND_A.cy - POND_A.ry - 44) / CELL);
      const pondY1 = Math.ceil((POND_B.cy + POND_B.ry + 44) / CELL);

      const yardX0 = Math.floor((CONFIG.YARD.cx - CONFIG.YARD.rx - 32) / CELL);
      const yardX1 = Math.ceil((CONFIG.YARD.cx + CONFIG.YARD.rx + 32) / CELL);
      const yardY0 = Math.floor((CONFIG.YARD.cy - CONFIG.YARD.ry - 32) / CELL);
      const yardY1 = Math.ceil((CONFIG.YARD.cy + CONFIG.YARD.ry + 32) / CELL);

      // 3. Pass 1: 1-Pixel Distance Fields
      const gw = waterGrid.gw;
      const gh = waterGrid.gh;
      for (let gy = 0; gy < gh; gy++) {
        const yStart = gy * CELL;
        const yEnd = Math.min(H, yStart + CELL);
        const inPondY = (gy >= pondY0 && gy <= pondY1);
        const inYardY = (gy >= yardY0 && gy <= yardY1);

        for (let gx = 0; gx < gw; gx++) {
          const cIdx = gy * gw + gx;
          const wBucket = waterGrid.cells[cIdx];
          const rBucket = roadGrid.cells[cIdx];
          const inPond = inPondY && gx >= pondX0 && gx <= pondX1;
          const inLake = FOREST_LAKE.inBox(gx * CELL, gy * CELL);
          const inYard = inYardY && gx >= yardX0 && gx <= yardX1;

          const xStart = gx * CELL;
          const xEnd = Math.min(W, xStart + CELL);

          if (wBucket || inPond || inLake) {
            for (let y = yStart; y < yEnd; y++) {
              const rowOff = y * W;
              for (let x = xStart; x < xEnd; x++) {
                let dMain = 999, dStr = 999;
                if (wBucket) {
                  for (let i = 0; i < wBucket.length; i++) {
                    const ds = SPLINE.segSignedDist(x, y, wBucket[i]);
                    if (wBucket[i].stream) { if (ds < dStr) dStr = ds; } else if (ds < dMain) dMain = ds;
                  }
                  dMain = dMain < 900 && dStr < 900 ? smin(dMain, dStr, 26) : Math.min(dMain, dStr);   // v0.84: the stream joins the river in a round mouth (it was a sharp point)
                }
                if (inPond) {
                  dMain = smin(dMain, evalPondDist(x, y), 34);
                }
                if (inLake) dMain = smin(dMain, FOREST_LAKE.dist(x, y), 30);
                if (!inLake || dMain < 900) dMain += bankWobble(x, y) * (inLake ? 0.5 : 1);
                waterDistHalf[rowOff + x] = clamp(Math.round(dMain * 2), -120, 120);
              }
            }
          }

          if (rBucket || inYard) {
            for (let y = yStart; y < yEnd; y++) {
              const rowOff = y * W;
              for (let x = xStart; x < xEnd; x++) {
                let dRoad = 999;
                if (rBucket) {
                  for (let i = 0; i < rBucket.length; i++) {
                    const ds = SPLINE.segSignedDist(x, y, rBucket[i]);
                    dRoad = i === 0 ? ds : smin(dRoad, ds, 12);
                  }
                }
                if (inYard) {
                  dRoad = smin(dRoad, evalYardDist(x, y), 22);
                }
                dRoad += roadWobble(x, y);
                roadDistHalf[rowOff + x] = clamp(Math.round(dRoad * 2), -120, 120);
              }
            }
          }
        }
      }

      // 4. Pass 2: 2.5D Crisp Pixel-Art Terrain Rasterization (Zero Anti-Aliasing Blur!)
      const px = imgData.data, sandPx = [];

      const C = {
        litterDk: [104, 92, 50], litterMid: [132, 108, 58], litterHi: [166, 126, 62], mudDk: [70, 64, 42], mudMid: [88, 80, 50], mudHi: [106, 96, 60], marsh: [85, 112, 45],   // v0.104
        grassSun:   [118, 141, 56],
        grassMid:   [100, 126, 49],
        grassRich:  [85, 112, 45],
        grassShade: [71, 98, 41],
        grassLip:   [58, 90, 40], // #3E7B3B
        grassRim:   [46, 74, 36],

        bankTop:    [152, 108, 72],
        bankMid:    [124, 88,  59], // #7C583B
        bankDeep:   [89,  59,  37], // #593B25
        bankWet:    [64,  43,  27],
        stoneHi:    [172, 170, 160],
        stoneMid:   [128, 126, 120],
        stoneDk:    [84,  82,  82],
        sandDry:    [216, 190, 136],
        sandMid:    [201, 172, 118],
        sandWet:    [164, 136, 92],
        sandEdge:   [134, 108, 72],

        roadRim:    [71, 98, 41],
        roadEdge:   [142, 98,  59],  // #8E623B
        roadMid:    [178, 130, 82],  // #B28252
        roadWarm:   [194, 148, 96],
        roadSun:    [201, 157, 107], // #C99D6B
        pebbleDk:   [114, 78,  46],
        pebbleHi:   [228, 198, 152],

        // v0.51: farmyard earth (duller and greyer than the road, lighter than plowed soil) and dry trodden grass
        yardHi:     [192, 170, 130],
        yardLt:     [172, 149, 110],
        yardMid:    [157, 133, 96],
        yardDk:     [140, 116, 82],
        yardEdge:   [117, 94,  64],
        dryHi:      [138, 172, 84],
        dryMid:     [120, 157, 74],
        dryDk:      [104, 142, 66]
      };

      const ground = (x, y) => {   // v0.104: one pixel of ground: its colour (and its surface)
        {
          const i = y * W + x;
          const dw = waterDistHalf[i] * 0.5;
          const h = hash2D(x, y);
          const b2 = bayer2(x, y);
          let col, keep = false, dk = 0;   // v0.194: keep = its own colours (water, banks, sand, mud, fallen leaves); the rest is painted by TURF

          if (dw < 0) {
            keep = true;
            let bankDepth = 0;
            for (let dy = 1; dy <= 12; dy++) {
              if (y - dy >= 0 && waterDistHalf[(y - dy) * W + x] >= 0) {
                bankDepth = dy;
                break;
              }
            }
            const brow = y - bankDepth, face = 6 + Math.floor(vnoise(x + 31, brow + 11, 17) * 3.6);   // v0.85: a real bank of earth, 6-9 px high

            if (bankDepth > 0 && bankDepth <= face) {
              surfaceMap[i] = SURF.BANK;
              const hang = [1, 2, 1, 3, 2, 4, 1, 2][hash2D(x * 7 + 3, brow >> 3) & 7];                // blades of grass hanging over it
              const t = bankDepth / face + (vnoise(x + 5, y * 2 + 9, 4) - 0.5) * 0.34;
              if (bankDepth <= hang) col = bankDepth === 1 ? C.grassLip : (bankDepth === hang ? C.grassRich : C.grassRim);
              else if (bankDepth === hang + 1) col = C.bankWet;                                       // their shadow
              else if (bankDepth === face) col = C.bankWet;
              else col = t < 0.42 ? C.bankTop : (t < 0.7 ? C.bankMid : C.bankDeep);
              if (bankDepth > hang + 1) {                                                             // stones held by the earth
                const cell = Math.floor(x / 9), q = hash2D(cell * 5 + 1, brow >> 4);
                if (q < 120) {
                  const ux = (x - cell * 9 - 4.5 + (q & 3) - 1.5) / (2.1 + (q % 3) * 0.5), uy = (bankDepth - face + 1.8 + (q & 1)) / 1.7, e = ux * ux + uy * uy;
                  if (e < 1) col = uy < -0.3 ? C.stoneHi : (uy < 0.45 ? C.stoneMid : C.stoneDk); else if (e < 1.7 && uy > 0) col = C.bankWet;
                }
              }
            } else {
              surfaceMap[i] = SURF.WATER;
              const vd = waterDepth(x, y, -dw);   // v0.84: the still picture (map, first moments); the living water is WATER
              col = WATER_PAL[clamp(Math.floor(Math.sqrt(vd) * 1.45), 1, WATER_PAL.length - 1)];
              if (bankDepth === face + 1 || (bankDepth === 0 && -dw < 1.8)) {
                col = WATER_PAL[1];
                if (((x + y) % 5 === 0) && h > 165) foamPoints.push({ x, y, phase: (x * 0.08 + y * 0.07) % 6.28 });
              }
            }
          } else {
            const dr = roadDistHalf[i] * 0.5;
            const dither = (b2 - 1.5) * 0.45;

            // v0.85: sand at the water's edge - where the land lies beside or below the water, never on top of a standing bank
            let sand = 0;
            if (dw < (y > 1300 ? 24 : 12) && y > 6 && y < H - 6 && dr > 3) {
              sand = beachWidth(x, y) * sstep(4, 20, dr) * sstep(-0.62, -0.12, (waterDistHalf[(y + 5) * W + x] - waterDistHalf[(y - 5) * W + x]) * 0.05);
            }
            if (sand > 0.8 && dw < sand) {
              keep = true; surfaceMap[i] = SURF.GRASS; sandPx.push(i);           // (becomes SURF.DIRT below, once the forest is planted)
              col = dw < 1.1 + (b2 - 1.5) * 0.4 ? C.sandEdge : (dw < 2.6 + dither ? C.sandWet : ((vnoise(x, y, 5) + dither * 0.3 > 0.5) ? C.sandDry : C.sandMid));
              if (dw > 2.4 && h < 9) col = C.pebbleDk; else if (dw > 2.4 && h > 250) col = C.stoneMid;
            } else if (sand > 0.8 && dw < sand + 1.3 + (h & 1)) {
              surfaceMap[i] = SURF.GRASS; keep = true;
              col = (h & 4) ? C.grassLip : C.grassShade;
            } else if (dw < 1.9) {
              surfaceMap[i] = SURF.GRASS; keep = true;
              col = (dw < 1.0) ? C.grassRim : C.grassLip;
            } else if (dr < 0 && inFarm(x, y)) {
              // v0.52: inside the farm the road runs over the yard earth, without its grass rim
              surfaceMap[i] = SURF.DIRT;
              const inset = -dr;
              // v0.54: the same colours as the road in the woods (the user saw the difference): dark edge, warm band,
              // sunny crown - only its green grass rim is replaced by a soft, broken edge into the yard earth
              if (inset + dither < 2.6) col = (h < 35 && inset < 1.2) ? C.roadWarm : ((h < 120 || inset > 1.4) ? C.roadEdge : C.roadMid);
              else if (inset + dither < 9.5) col = (h < 42) ? C.roadWarm : ((h > 222) ? C.roadEdge : C.roadMid);
              else col = (h < 105) ? C.roadSun : ((h > 225) ? C.roadMid : C.roadWarm);
              if (inset > 3.5 && h === 17) col = C.pebbleHi;
              else if (inset > 3.5 && hash2D(x, y - 1) === 17) col = C.pebbleDk;
            } else if (dr < 1.6 && !(dr < 3.2 && inFarm(x, y))) {
              if (dr >= 0) {
                surfaceMap[i] = SURF.GRASS;
                col = (h < 70 && dr > 0.7) ? C.grassMid : C.roadRim;
              } else {
                surfaceMap[i] = SURF.DIRT;
                const inset = -dr;
                if (inset + dither < 2.6) {
                  col = (h < 35 && inset < 1.2) ? C.roadRim : C.roadEdge;
                } else if (inset + dither < 9.5) {
                  col = (h < 42) ? C.roadWarm : ((h > 222) ? C.roadEdge : C.roadMid);
                } else {
                  col = (h < 105) ? C.roadSun : ((h > 225) ? C.roadMid : C.roadWarm);
                }
                if (inset > 3.5 && h === 17) col = C.pebbleHi;
                else if (inset > 3.5 && hash2D(x, y - 1) === 17) col = C.pebbleDk;
              }
            } else {
              surfaceMap[i] = SURF.GRASS;
              const patch =
                Math.sin(x * 0.017 + y * 0.012) * 0.55 +
                Math.cos(x * 0.025 - y * 0.022) * 0.45;
              // v0.104: under the southern woods the ground is darker, with fallen leaves; by the swamp it is mud
              const deep = y > 1140 ? sstep(1140, 1240, y) * sstep(22, 60, dw) * sstep(14, 40, dr) * (1 - sstep(0.02, 0.45, FOREST_LAKE.glade(x, y))) : 0;
              const mire = y > 1380 && x < 900 && dw < 46 ? FOREST_LAKE.swamp(x, y) * (1 - sstep(10, 40, dw + (vnoise(x + 3, y + 9, 13) - 0.5) * 26)) : 0;
              const pVal = patch + (b2 - 1.5) * 0.14 - deep * (0.55 + (vnoise(x + 2, y + 8, 38) - 0.5) * 0.9);

              dk = deep;
              if (pVal > 0.42) col = C.grassSun;
              else if (pVal > -0.10) col = C.grassMid;
              else if (pVal > -0.52) col = C.grassRich;
              else col = C.grassShade;

              if (h < 18) col = C.grassSun;
              else if (h > 240) col = C.grassShade;
              else if (h === 120) col = C.grassLip;
              if (deep > 0.15) {
                const lf = vnoise(x + 17, y + 23, 26) * 0.7 + vnoise(x + 1, y + 2, 7) * 0.3, q = hash2D(x + 5, y * 3 + 1);
                if (h < 18) col = C.grassMid;
                if (q < deep * (lf - 0.36) * 120 && (keep = true)) col = q % 3 === 0 ? C.litterHi : (q % 3 === 1 ? C.litterMid : C.litterDk);
              }
              if (mire > 0.04) {
                const v = mire + (vnoise(x + 41, y + 5, 9) - 0.5) * 0.5 + (b2 - 1.5) * 0.08;
                keep = keep || v > 0.12 || h > 250;
                if (v > 0.34) col = v > 0.7 ? (h < 60 ? C.mudMid : C.mudDk) : (h < 70 ? C.mudHi : C.mudMid); else if (v > 0.12) col = (h & 3) ? C.marsh : C.grassShade;
                if (h > 250) col = C.marsh;
              }

              // v0.51: the farmyard - bare earth where it is trodden, dry thin grass around it
              const yw = yardWeight(x, y);
              if (yw > 0.03) {
                const n = vnoise(x, y, 30) * 0.62 + vnoise(x + 71, y + 19, 9) * 0.38;
                const v = yw + (0.5 - n) * 0.22;
                // v0.56 (user: "the grass must not show its border - it should fade"): no edge line any more. Between grass and
                // earth there is a wide band where the earth takes over gradually: clumps of 2x2 px decide grass or earth
                // (hash + small clumping noise), the grass there is drier, the earth thinner - a soft, natural fade
                const t = (v - 0.22) / 0.62;
                const earth = t >= 1 || (t > 0 && t > hash2D(x >> 1, y >> 1) / 255 * 0.62 + vnoise(x + 11, y + 5, 3) * 0.38);
                if (earth) {
                  surfaceMap[i] = SURF.YARD;
                  // the same earth as the road, loose and dusty: broad light/dark patches, pebbles
                  const sub = vnoise(x + 13, y + 41, 20) * 0.75 + vnoise(x + 5, y + 77, 6) * 0.25 + (b2 - 1.5) * 0.07;
                  col = sub > 0.64 ? C.roadSun : (sub > 0.24 ? C.roadWarm : C.roadMid);
                  if (t < 0.7 && sub > 0.24) col = (h & 1) ? C.roadWarm : C.roadMid;      // thin soil among the grass
                  if (h < 6) col = C.pebbleHi;                                            // pebbles
                  else if (h > 250) col = C.pebbleDk;
                  else if (h > 246 && sub < 0.45) col = C.roadEdge;                       // specks
                  if (PEN.inside(x, y) && hash2D(x >> 2, y) < 8 && ((x + (y >> 1)) & 3) !== 0) col = C.roadEdge;   // scratch marks
                } else if (t > 0.15) {
                  col = t > 0.55 ? (pVal > 0.1 ? C.dryHi : C.dryMid) : (pVal > 0.2 ? C.grassSun : C.dryHi);   // drier towards the earth
                  if (h > 246) col = C.dryDk;
                }
              }
            }
          }

          if (keep) return col;
          const dr = roadDistHalf[i] * 0.5, dens = TURF.density(x, y, dw, dr, farmArea(x, y), trodden(x, y), dk);
          return TURF.color(x, y, dens, dr, dk);
        }
      };
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const col = ground(x, y), p4 = (y * W + x) << 2;
        px[p4] = col[0]; px[p4 + 1] = col[1]; px[p4 + 2] = col[2]; px[p4 + 3] = 255;
      }

      g.putImageData(imgData, 0, 0);

      // Subtle crisp pixel grass tufts & clovers
      for (let i = 0; i < 650; i++) {
        const tx = 18 + Math.floor(rng() * (W - 36));
        const ty = 18 + Math.floor(rng() * (H0 - 36));
        if (surfaceMap[ty * W + tx] !== SURF.GRASS) continue;
        if (waterDistHalf[ty * W + tx] < 10 || roadDistHalf[ty * W + tx] < 8) continue;

        if (i % 3 === 0) {
          g.fillStyle = '#3a5a28'; g.fillRect(tx, ty + 1, 3, 1);
          g.fillStyle = '#8da045'; g.fillRect(tx, ty, 1, 1); g.fillRect(tx + 1, ty - 1, 1, 1); g.fillRect(tx + 2, ty, 1, 1);
        } else {
          g.fillStyle = '#3a5a28'; g.fillRect(tx, ty + 1, 3, 1);
          g.fillStyle = '#8da045'; g.fillRect(tx, ty, 1, 1); g.fillRect(tx + 2, ty - 1, 1, 2);
        }
      }

      // 5. Wooden Plank Bridge
      const B = CONFIG.BRIDGE;   // v0.127: its area is kept (the map around it stays the same); the stone bridge is drawn as two pictures
      for (let y = B.walkYTop; y <= B.walkYBot; y++) {
        const rowOff = y * W;
        for (let x = B.x; x < B.x + B.w; x++) {
          surfaceMap[rowOff + x] = SURF.BRIDGE;
        }
      }
      colliders.push({ x: B.x + 2, y: B.y, w: B.w - 4, h: 7 });
      colliders.push({ x: B.x + 2, y: B.y + B.h - 6, w: B.w - 4, h: 6 });

      props.push({
        type: 'bridge_rail',
        spriteKey: 'bridge_bot_rail',
        x: B.x,
        y: B.y + B.h - 9,
        sortY: B.y + B.h - 2
      });

      // 6. Animated River Current Ripples Following Exact Spline Tangents
      const addCurrents = (spline, count, maxSpread, speedBase) => {
        const segCount = spline.segments.length;
        for (let i = 0; i < count; i++) {
          currentStreams.push({
            spline,
            segFloat: rng() * (segCount - 0.01),
            lateral: (rng() - 0.5) * 2 * maxSpread,
            speed: speedBase * (0.75 + rng() * 0.5),
            len: 4 + Math.floor(rng() * 4),
            phase: rng() * Math.PI * 2
          });
        }
      };
      addCurrents(mainRiverSpline, 95, 0.62, 1.35);
      addCurrents(streamSpline, 26, 0.5, 1.55);

      for (let i = 0; i < 24; i++) {
        const rx = POND_A.cx - 80 + rng() * 235;
        const ry = POND_A.cy - 55 + rng() * 135;
        if (getWaterDist(rx, ry) < -12) {
          pondRipples.push({ x: rx, y: ry, phase: rng() * Math.PI * 2, w: 4 + Math.floor(rng() * 4) });
        }
      }

      // 7. Water Proximity Grid for Realistic River & Lake Murmur
      waterProxGrid = new Float32Array(CONFIG.COLS * CONFIG.ROWS);
      for (let ty = 0; ty < CONFIG.ROWS; ty++) {
        for (let tx = 0; tx < CONFIG.COLS; tx++) {
          const cx = tx * 16 + 8;
          const cy = ty * 16 + 8;
          let minD = 160;
          if (getWaterDist(cx, cy) <= 0) {
            minD = 0;
          } else {
            for (let dy = -9; dy <= 9; dy++) {
              for (let dx = -9; dx <= 9; dx++) {
                const sx = cx + dx * 16;
                const sy = cy + dy * 16;
                if (sx >= 0 && sx < W && sy >= 0 && sy < H && waterDistHalf[sy * W + sx] < 0) {
                  const d = Math.hypot(dx * 16, dy * 16);
                  if (d < minD) minD = d;
                }
              }
            }
          }
          waterProxGrid[ty * CONFIG.COLS + tx] = clamp(1 - minD / 148, 0, 1);
        }
      }

      // 8. Northern Split-Rail Wooden Fence & Open Gate
      const fenceY = 192;
      const fenceTiles = [];
      for (let tx = 18; tx <= 58; tx++) {
        const fx = tx * 16;
        if (fx >= 618 && fx <= 688) continue;
        if (getWaterDist(fx + 8, fenceY + 8) < 22) continue;
        fenceTiles.push(tx);
      }
      const fenceSet = new Set(fenceTiles);
      for (const tx of fenceTiles) {
        const hasL = fenceSet.has(tx - 1);
        const hasR = fenceSet.has(tx + 1);
        props.push({
          type: 'fence',
          spriteKey: `fence_${hasL ? 1 : 0}${hasR ? 1 : 0}`,
          x: tx * 16,
          y: fenceY - 2,
          sortY: fenceY + 13
        });
        colliders.push({ x: tx * 16 + 2, y: fenceY + 6, w: 12, h: 8 });
      }
      for (const ax of [624, 686]) {
        props.push({ type: 'prop', spriteKey: 'arch_post', x: ax, y: fenceY - 18, sortY: fenceY + 13 });
        colliders.push({ x: ax + 2, y: fenceY + 5, w: 8, h: 8 });
      }

      // 9. Perimeter Oak & Pine Forest Framing the Vast Open Farm Meadow
      const treePoints = [];
      const canPlaceTree = (px, py) => {
        if (px < 26 || px > W - 26 || py < 36 || py > H0 - 24) return false;
        if (px > 235 && px < 940 && py > 225 && py < 905) return false;
        if (px > 1589 && px < 1829 && py > 375 && py < 615) return false;
        if (getWaterDist(px, py) < 28) return false;
        if (getRoadDist(px, py) < 26) return false;
        if (py > 168 && py < 220 && px > 270 && px < 940) return false;
        for (let i = 0; i < treePoints.length; i++) {
          if (Math.hypot(px - treePoints[i][0], py - treePoints[i][1]) < 38 * 1.7) return false;   // v0.23: wider spacing for the bigger trees
        }
        return true;
      };

      for (let gy = 3; gy < H0 / 16 - 1; gy += 2) {
        for (let gx = 2; gx < CONFIG.COLS - 1; gx += 2) {
          const px = gx * 16 + Math.round((rng() - 0.5) * 20);
          const py = gy * 16 + Math.round((rng() - 0.5) * 20);
          if (!canPlaceTree(px, py)) continue;
          const borderDist = Math.min(px, W - px, py, H0 - py);
          const chance = borderDist < 120 ? 0.78 : (borderDist < 220 ? 0.46 : 0.24);
          if (rng() < chance) {
            treePoints.push([px, py]);
            const isPine = (py < 240 || px < 170) ? rng() < 0.55 : rng() < 0.34;
            const sprKey = isPine ? 'tree_pine' : (rng() < 0.5 ? 'tree_oak_0' : 'tree_oak_1');
            props.push({
              type: 'tree',
              spriteKey: sprKey,
              x: px - Math.round((isPine ? 19 : 24) * TREE_SCALE),
              y: py - Math.round(50 * TREE_SCALE),
              h: Math.round(56 * TREE_SCALE),
              cx: px,
              cy: py,
              canopyW: Math.round((isPine ? 34 : 44) * TREE_SCALE),
              canopyH: Math.round(38 * TREE_SCALE),
              sortY: py
            });
            colliders.push({ x: px - 10, y: py - 8, w: 20, h: 9, tree: true });   // v0.23: wider trunk (v0.41: replaced by the new forest)
          }
        }
      }

      const scenicTrees = [
        [285, 290, 'tree_oak_0'],
        [330, 825, 'tree_oak_1'],
        [890, 315, 'tree_oak_0'],
        [1659, 650, 'tree_oak_1']
      ];
      for (const [px, py, key] of scenicTrees) {
        if (getWaterDist(px, py) > 30 && getRoadDist(px, py) > 30) {
          props.push({
            type: 'tree', spriteKey: key,
            x: px - Math.round(24 * TREE_SCALE), y: py - Math.round(50 * TREE_SCALE), h: Math.round(56 * TREE_SCALE), cx: px, cy: py,
            canopyW: Math.round(44 * TREE_SCALE), canopyH: Math.round(38 * TREE_SCALE), sortY: py
          });
          colliders.push({ x: px - 10, y: py - 8, w: 20, h: 9, tree: true });
        }
      }

      // Mossy Boulders
      const boulders = [
        [270, 460], [420, 260], [875, 265], [885, 745], [790, 880],
        [1624, 445], [1604, 775], [470, 875], [250, 730]
      ];
      for (const [bx, by] of boulders) {
        if (getWaterDist(bx, by) > 16 && getRoadDist(bx, by) > 20) {
          props.push({ type: 'prop', spriteKey: 'boulder', x: bx - 11, y: by - 14, sortY: by });
          colliders.push({ x: bx - 8, y: by - 7, w: 16, h: 8, rock: true });
        }
      }

      // Swaying Meadow Wildflowers (4 colors: yellow, white, lavender, red)
      for (let i = 0; i < 165; i++) {
        const fx = 180 + Math.floor(rng() * (W - 320));
        const fy = 225 + Math.floor(rng() * (H0 - 360));
        if (surfaceMap[fy * W + fx] === SURF.GRASS && getWaterDist(fx, fy) > 14 && getRoadDist(fx, fy) > 12) {
          flowers.push({ x: fx - 8, y: fy - 8, kind: Math.floor(rng() * 4), phase: rng() * Math.PI * 2 });
        }
      }

      // Interactive Tall Meadow Grass Patches
      const tallGrassCenters = [
        [335, 395], [465, 320], [785, 360], [905, 455], [530, 760],
        [720, 795], [845, 710], [1649, 585], [1699, 415], [385, 555], [590, 425]
      ];
      for (const [cx, cy] of tallGrassCenters) {
        const count = 3 + Math.floor(rng() * 3);
        for (let k = 0; k < count; k++) {
          const gx = Math.round(cx + (rng() - 0.5) * 34);
          const gy = Math.round(cy + (rng() - 0.5) * 28);
          if (gx > 20 && gx < W - 20 && gy > 20 && gy < H0 - 20 &&
              surfaceMap[gy * W + gx] === SURF.GRASS && getWaterDist(gx, gy) > 12 && getRoadDist(gx, gy) > 10) {
            props.push({
              type: 'tallgrass',
              x: gx - 8,
              y: gy - 10,
              cx: gx,
              cy: gy,
              sortY: gy + 3,
              bend: 0,
              bendVel: 0,
              rustleCooldown: 0,
              phase: rng() * Math.PI * 2
            });
          }
        }
      }

      // Swaying Cattail Reeds along Curved Banks
      for (let i = 0; i < 240; i++) {
        const rx = 860 + Math.floor(rng() * 640);
        const ry = 40 + Math.floor(rng() * (H0 - 80));
        if (rx > B.x - 16 && rx < B.x + B.w + 16 && ry > B.y - 16 && ry < B.y + B.h + 22) continue;
        const dw = getWaterDist(rx, ry);
        if (dw > -3.5 && dw < 1.2) {
          props.push({
            type: 'reed',
            x: rx - 3,
            y: ry - 6,
            sortY: ry + 2,
            phase: rng() * Math.PI * 2
          });
        }
      }

      // Floating Water Lilies & Blossoms in the Lake
      const lilySpots = [];
      for (let i = 0; i < 160 && lilySpots.length < 18; i++) {
        const lx = POND_A.cx - 95 + rng() * 255;
        const ly = POND_A.cy - 65 + rng() * 140;
        if (getWaterDist(lx, ly) < -13) {
          let ok = true;
          for (const [ox, oy] of lilySpots) {
            if (Math.hypot(lx - ox, ly - oy) < 20) { ok = false; break; }
          }
          if (ok) {
            lilySpots.push([lx, ly]);
            const r = rng();
            const key = r < 0.35 ? 'lily_pink' : (r < 0.6 ? 'lily_white' : 'lily_0');
            props.push({
              type: 'lily',
              spriteKey: key,
              x: Math.round(lx - 7),
              y: Math.round(ly - 6),
              sortY: Math.round(ly - 14),
              phase: rng() * Math.PI * 2
            });
          }
        }
      }

      // v0.24: farmer's house
      const HX0 = FARMHOUSE.x - FARMHOUSE.ax, HY0 = FARMHOUSE.y - FARMHOUSE.ay;
      const inHouse = (x, y) => x > HX0 - 8 && x < HX0 + FARMHOUSE.w + 8 && y > HY0 - 4 && y < HY0 + FARMHOUSE.h + 6;
      props = props.filter(q => !((q.type === 'tallgrass' || q.spriteKey === 'boulder') && inHouse(q.x + 8, q.y + 10)));
      flowers = flowers.filter(f => !inHouse(f.x + 8, f.y + 8));
      props.push({ type: 'house', spriteKey: 'farmhouse', x: HX0, y: HY0, w: FARMHOUSE.w, h: FARMHOUSE.h, sortY: FARMHOUSE.y });
      colliders.push({ x: HX0 + FARMHOUSE.wallL, y: FARMHOUSE.y - FARMHOUSE.depth, w: FARMHOUSE.wallR - FARMHOUSE.wallL, h: FARMHOUSE.depth - 2 });

      // v0.33: chicken coop (same treatment as the house: clear grass / boulders / flowers under it, Y-sorted prop, wall collider)
      const CX0 = COOP.x - COOP.ax, CY0 = COOP.y - COOP.ay;
      const inCoop = (x, y) => x > CX0 - 6 && x < CX0 + COOP.w + 6 && y > CY0 - 4 && y < CY0 + COOP.h + 4;
      props = props.filter(q => !((q.type === 'tallgrass' || q.spriteKey === 'boulder') && inCoop(q.x + 8, q.y + 10)));
      flowers = flowers.filter(f => !inCoop(f.x + 8, f.y + 8));
      props.push({ type: 'coop', spriteKey: 'coop', x: CX0, y: CY0, w: COOP.w, h: COOP.h, sortY: COOP.y });
      colliders.push({ x: CX0 + COOP.wallL, y: COOP.y - COOP.depth, w: COOP.wallR - COOP.wallL, h: COOP.depth - 2 });

      // v0.36: the pen exactly as Gemini drew it (pen_full_try1.jpg): 2 side columns cut 1:1 from that picture (with their
      // corner posts), and front / back rows built from the same fence pieces at Gemini's proportions (fence 53px,
      // wide panels, gate 2nd-3rd bay). Every part is a Y-sorted prop whose bottom row sits on its ground line.
      const P = PEN, FH = 53;
      const inPenArea = (x, y) => x > P.x0 - 8 && x < P.x1 + 8 && y > P.yBack - FH - 4 && y < P.yFront + 4;
      props = props.filter(q => !((q.type === 'tallgrass' || q.spriteKey === 'boulder') && inPenArea(q.x + 8, q.y + 10)));
      props = props.filter(q => !(q.type === 'tree' && q.cx > P.x0 - 20 && q.cx < P.x1 + 20 && q.cy > P.yBack - 12 && q.cy < P.yFront + 24));
      flowers = flowers.filter(f => !inPenArea(f.x + 8, f.y + 8) || P.inside(f.x + 8, f.y + 8));
      // v0.36b: columns 2px lower so the front corner posts stand on the ground line like the rows; rows start at x0+13 and are
      // 333 wide so they touch both corner posts (Gemini's rail stubs on the corners were removed - they caused the "break")
      const colTop = P.yFront - 192;   // the side columns are 15 wide: rows 0-138 = back corner + side run, 139+ = front corner post
      props.push({ type: 'penpiece', spriteKey: 'fence_back', x: P.x0 + 13, y: P.yBack - FH, w: 333, h: FH, sortY: P.yBack });
      props.push({ type: 'penpiece', spriteKey: 'fence_sideLt', x: P.x0, y: colTop, w: 15, h: 139, sortY: P.yBack + 0.5 });
      props.push({ type: 'penpiece', spriteKey: 'fence_sideRt', x: P.x1 - 15, y: colTop, w: 15, h: 139, sortY: P.yBack + 0.5 });
      props.push({ type: 'penpiece', spriteKey: 'fence_sideLb', x: P.x0, y: colTop + 139, w: 15, h: 55, sortY: P.yFront + 0.5 });
      props.push({ type: 'penpiece', spriteKey: 'fence_sideRb', x: P.x1 - 15, y: colTop + 139, w: 15, h: 55, sortY: P.yFront + 0.5 });
      props.push({ type: 'pengate', x: P.x0 + 13, y: P.yFront - FH, w: 333, h: FH, sortY: P.yFront });
      // colliders: thin walls on the ground lines; the gate part is a separate, switchable collider
      colliders.push({ x: P.x0, y: P.yBack - 3, w: P.x1 - P.x0, h: 4 });
      colliders.push({ x: P.x0, y: P.yFront - 3, w: P.gateX + 8 - P.x0, h: 4 });
      colliders.push({ x: P.gateX + 48, y: P.yFront - 3, w: P.x1 - P.gateX - 48, h: 4 });
      colliders.push({ x: P.x0 + 3, y: P.yBack - 3, w: 9, h: P.yFront - P.yBack + 1 });
      colliders.push({ x: P.x1 - 12, y: P.yBack - 3, w: 9, h: P.yFront - P.yBack + 1 });
      colliders.push(gateCollider);

      // v0.38: the wheat fields south of the yard (clear grass / rocks / flowers off the plots, and the trees whose crowns would hide them)
      const WF = WHEAT.AREA;
      const inWheat = (x, y) => x > WF.x0 - 10 && x < WF.x1 + 10 && y > WF.y0 - 30 && y < WF.y1 + 10;
      props = props.filter(q => !((q.type === 'tallgrass' || q.spriteKey === 'boulder') && inWheat(q.x + 8, q.y + 10)));
      props = props.filter(q => !(q.type === 'tree' && q.cx > WF.x0 - 40 && q.cx < WF.x1 + 40 && q.cy > WF.y0 - 10 && q.cy < WF.y1 + 95));
      flowers = flowers.filter(f => !inWheat(f.x + 8, f.y + 8));
      // v0.41: THE NEW FOREST. The old procedural trees and boulders are replaced (their RNG calls above are kept so the
      // rest of the map - flowers, grass, lilies - stays exactly the same). Own RNG = the same forest every time.
      props = props.filter(q => q.type !== 'tree' && q.spriteKey !== 'boulder');
      colliders = colliders.filter(c => !c.tree && !c.rock);
      FOREST.build(props, colliders, {
        W, H: H0, surfaceMap, SURF, getWaterDist, getRoadDist,
        blockedArea: (x, y) =>
          (x > FARMHOUSE.x - 160 && x < FARMHOUSE.x + 160 && y > FARMHOUSE.y - 235 && y < FARMHOUSE.y + 30) ||
          (x > P.x0 - 34 && x < P.x1 + 34 && y > P.yBack - 70 && y < P.yFront + 26) ||
          (x > WF.x0 - 24 && x < WF.x1 + 24 && y > WF.y0 - 30 && y < WF.y1 + 20) ||
          (Math.abs(x - (CONFIG.BRIDGE.x + CONFIG.BRIDGE.w / 2)) < 95 && Math.abs(y - (CONFIG.BRIDGE.y + CONFIG.BRIDGE.h / 2)) < 60)
      });
      // v0.85: the old reeds and lilies give way to BANKS (their RNG calls above are kept: the rest of the map stays the same)
      props = props.filter(q => q.type !== 'reed' && q.type !== 'lily');
      BANKS.build(props, colliders, { W, H: H0, surfaceMap, SURF, getWaterDist, getRoadDist, river: mainRiverSpline });

      // v0.104: THE SOUTH, once the old world stands: first the path to the lake (laid over the finished ground; what stood on it makes way)...
      {
        const grid = SPLINE.buildSpatialGrid(lakePathSpline.segments, W, H, CELL, 40), turned = [];
        for (let gy = 0; gy < grid.gh; gy++) for (let gx = 0; gx < grid.gw; gx++) {
          const bk = grid.cells[gy * grid.gw + gx]; if (!bk) continue;
          for (let y = gy * CELL; y < gy * CELL + CELL; y++) for (let x = gx * CELL; x < gx * CELL + CELL; x++) {
            let d = 999; for (const q of bk) { const e = SPLINE.segSignedDist(x, y, q); if (e < d) d = e; }
            const i = y * W + x, was = roadDistHalf[i], now = clamp(Math.round(smin(d + roadWobble(x, y), was >= 120 ? 999 : was * 0.5, 14) * 2), -120, 120);
            if (now < was) { roadDistHalf[i] = now; if (now < 14) turned.push(x, y); }
          }
        }
        const gi = g.getImageData(960, 560, 140, 830), gd = gi.data;
        for (let k = 0; k < turned.length; k += 2) {
          const x = turned[k], y = turned[k + 1], i = y * W + x; if (x < 960 || x >= 1100 || y < 560 || y >= 1390) continue;
          if (roadDistHalf[i] >= 4 && y < 1300) continue;       // only the path itself and its rim
          const col = ground(x, y), o = ((y - 560) * 140 + x - 960) * 4; gd[o] = col[0]; gd[o + 1] = col[1]; gd[o + 2] = col[2];
        }
        g.putImageData(gi, 960, 560);
        const on = (x, y, r) => y > 840 && y < 1400 && x > 900 && x < 1160 && roadDistHalf[Math.round(y) * W + Math.round(x)] * 0.5 < r;
        const gone = props.filter((q) => (q.type === 'tree' && on(q.cx, q.cy, 17)) || (q.type === 'flora' && on(q.bx, q.by, 7)) || (q.type === 'tallgrass' && on(q.cx, q.cy, 8)));
        // trees the new river took away
        for (const q of props) if (q.type === 'tree' && q.cy > 1060 && getWaterDist(q.cx, q.cy) < 10) gone.push(q);
        const out = new Set(gone); props = props.filter((q) => !out.has(q));
        colliders = colliders.filter((c) => !gone.some((q) => (q.type === 'tree' && Math.abs(c.x + c.w / 2 - q.cx) < 2 && Math.abs(c.y + 6 - q.cy) < 2 && c.h === 7) || (q.type === 'flora' && Math.abs(c.x + c.w / 2 - q.bx) < 2 && Math.abs(c.y + 5 - q.by) < 2 && c.h === 6)));
        flowers = flowers.filter((f) => !on(f.x + 8, f.y + 8, 8));
      }
      // ...then tufts of grass, the woods, the shores and the jetty
      {
        const r2 = createRNG(10401), E = { W, H, surfaceMap, SURF, getWaterDist, getRoadDist, flowers };
        for (let i = 0; i < 620; i++) {
          const tx = 18 + Math.floor(r2() * (W - 36)), ty = H0 - 10 + Math.floor(r2() * (H - H0 - 20));
          if (surfaceMap[ty * W + tx] !== SURF.GRASS || waterDistHalf[ty * W + tx] < 10 || roadDistHalf[ty * W + tx] < 8) continue;
          g.fillStyle = i % 3 ? '#407a35' : '#3c7333'; g.fillRect(tx, ty + 1, 3, 1); g.fillStyle = i % 3 ? '#7ec95b' : '#7ac756'; g.fillRect(tx, ty, 1, 1); g.fillRect(tx + 2, ty - (i % 2), 1, 1); g.fillRect(tx + 1, ty - 1, 1, 1);
        }
        jetty(g);
        FOREST.south(props, colliders, E);
        BANKS.south(props, colliders, E);
        LAKELIFE.place(props, colliders, E);
        // swaying flowers in the glades
        for (const [gx, gy, rx, ry] of FOREST_LAKE.GLADES) for (let i = 0; i < 16; i++) {
          const a = r2() * 6.28, q = Math.sqrt(r2()), fx = Math.round(gx + Math.cos(a) * q * rx), fy = Math.round(gy + Math.sin(a) * q * ry), kind = Math.floor(r2() * 4), phase = r2() * 6.28;
          if (surfaceMap[fy * W + fx] === SURF.GRASS && getWaterDist(fx, fy) > 16 && getRoadDist(fx, fy) > 12 && !FOREST_LAKE.busy(fx, fy)) flowers.push({ x: fx - 8, y: fy - 8, kind, phase });
        }
      }
      for (const i of sandPx) if (surfaceMap[i] === SURF.GRASS) surfaceMap[i] = SURF.DIRT;
      { // v0.127: the old stone bridge (after everything else was placed, so nothing else on the map moved)
        const SB = STONE_BRIDGE, inB = (x, y) => x >= SB.x - 2 && x < SB.x + SB.w + 2 && y >= SB.y && y <= SB.water + 3;
        props = props.filter((q) => q.type !== 'bridge_rail' && !inB((q.x || 0) + (q.w || 0) / 2, q.sortY !== undefined ? q.sortY : (q.y || 0) + (q.h || 0)));
        props.push({ type: 'sbridge', spriteKey: 'sbridge_ground', x: SB.x, y: SB.y, w: SB.w, h: SB.h, sortY: -1e6, ground: 1 });   // v0.130: the earth at its ends, under everything (it never hides the feet)
        props.push({ type: 'sbridge', spriteKey: 'sbridge_back', x: SB.x, y: SB.y, w: SB.w, h: SB.h, sortY: SB.bandTop - 1, by: SB.water });
        if (STONE_BRIDGE_B64.front) props.push({ type: 'sbridge', spriteKey: 'sbridge_front', x: SB.x, y: SB.y, w: SB.w, h: SB.h, sortY: SB.bandBot + 0.5, by: SB.water });
        const OB = CONFIG.BRIDGE; colliders = colliders.filter((c) => !(c.x === OB.x + 2 && c.w === OB.w - 4 && (c.y === OB.y || c.y === OB.y + OB.h - 6)));   // the wooden bridge's rails
        const s0 = SB.stone[0], sw = SB.stone[1] - SB.stone[0];   // over the river only: on the banks one walks freely
        colliders.push({ x: s0, y: SB.bandTop - 14, w: sw, h: 11 }, { x: s0, y: SB.bandBot + 4, w: sw, h: 12 });   // the feet (6 px tall, centred) stay in bandTop..bandBot
        // v0.130: the road meets the bridge properly: narrower, level and straight for a while at both ends, then it bends.
        // Done here, after everything was placed, so nothing else on the map moves: new road distances in a box around the
        // bridge, the ground there painted again by the same ground() as everywhere, flowers and small plants on the new road removed.
        const ROAD_AT_BRIDGE = SPLINE.sampleSpline([[1270, 588, 20], [1400, 585, 20], [1470, 580, 19], [1510, 566, 15], [1540, 559, 13], [1650, 559, 13], [1768, 559, 13], [1798, 553, 15], [1826, 526, 18], [1864, 465, 19], [1889, 415, 18]], 14).segments;
        const BX0 = 1400, BX1 = 1900, BY0 = 450, BY1 = 640, near = ROAD_AT_BRIDGE.filter((q) => Math.max(q.ax, q.bx) > BX0 - 40 && Math.min(q.ax, q.bx) < BX1 + 40 && Math.max(q.ay, q.by) > BY0 - 40 && Math.min(q.ay, q.by) < BY1 + 40);
        const box = g.getImageData(BX0, BY0, BX1 - BX0, BY1 - BY0), bd = box.data, onNew = new Uint8Array((BX1 - BX0) * (BY1 - BY0));
        for (let y = BY0; y < BY1; y++) for (let x = BX0; x < BX1; x++) {
          const i = y * W + x, was = roadDistHalf[i]; if (waterDistHalf[i] < 6) continue;   // the river and its banks stay as they are
          let d = 999; for (let k = 0; k < near.length; k++) { const ds = SPLINE.segSignedDist(x, y, near[k]); d = k === 0 ? ds : smin(d, ds, 12); }
          const now = clamp(Math.round((d + roadWobble(x, y)) * 2), -120, 120); if (now === was) continue;
          roadDistHalf[i] = now; if (now < 4) onNew[(y - BY0) * (BX1 - BX0) + x - BX0] = 1;
          if (was > 40 && now > 40) continue;                                        // far from both roads: the same grass
          const col = ground(x, y), o = ((y - BY0) * (BX1 - BX0) + x - BX0) * 4; bd[o] = col[0]; bd[o + 1] = col[1]; bd[o + 2] = col[2];
        }
        g.putImageData(box, BX0, BY0);
        const onRoad = (x, y) => x >= BX0 && x < BX1 && y >= BY0 && y < BY1 && onNew[(Math.round(y) - BY0) * (BX1 - BX0) + Math.round(x) - BX0];
        flowers = flowers.filter((f) => !onRoad(f.x, f.y));
        props = props.filter((q) => !((q.type === 'flora' || q.type === 'tallgrass' || q.type === 'stone' || q.type === 'boulder') && onRoad((q.x || 0) + (q.w || 0) / 2, q.sortY !== undefined ? q.sortY : (q.y || 0) + (q.h || 0))));
        for (let y = SB.bandTop - 3; y <= SB.bandBot + 3; y++) for (let x = s0; x < s0 + sw; x++) surfaceMap[y * W + x] = SURF.BRIDGE;
      }
      { // v0.133: the lake jetty's picture. The old painted jetty's area goes back to water, then the new planks are walked on.
        const JP = JETTY_PIC, J = FOREST_LAKE.JETTY, X = (c) => JP.x + c, Y = (r) => JP.y + r;
        for (let y = J.y0; y <= J.y1 + J.dh + 12; y++) for (let x = J.x - J.dw - 1; x <= J.x + J.dw + 1; x++) if (waterDistHalf[y * W + x] < 0) surfaceMap[y * W + x] = SURF.WATER;
        props.push({ type: 'sbridge', spriteKey: 'jetty_img', x: JP.x, y: JP.y, w: JP.w, h: JP.h, sortY: -1e6 + 1, ground: 1, by: Y(JP.water) });
        // v0.134: where it meets the land. The path ends in a small earthen landing a little wider than the walkway (a rounded patch,
        // ragged like every road edge), painted by the same ground() as the whole map; the first planks sink into it (the picture's
        // top rows thin out, see the sprite); grass tufts and stones at its two corners.
        { const LX = Math.round(X((JP.walk[0] + JP.walk[1]) / 2)), LY = Y(-7), HW = 31, HH = 11, R = 11, BX0 = LX - 50, BX1 = LX + 50, BY0 = LY - 22, BY1 = LY + 22;
          const box = g.getImageData(BX0, BY0, BX1 - BX0, BY1 - BY0), bd = box.data;
          for (let y = BY0; y < BY1; y++) for (let x = BX0; x < BX1; x++) {
            const i = y * W + x, was = roadDistHalf[i]; if (waterDistHalf[i] < 4) continue;
            const qx = Math.abs(x - LX) - (HW - R), qy = Math.abs(y - LY) - (HH - R);
            const d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - R + roadWobble(x, y) * 0.6;
            const now = Math.min(was, clamp(Math.round(d * 2), -120, 120)); if (now === was || now >= 8) continue;   // only the landing and its rim: the grass around keeps its baked look
            roadDistHalf[i] = now;
            const col = ground(x, y), o = ((y - BY0) * (BX1 - BX0) + x - BX0) * 4; bd[o] = col[0]; bd[o + 1] = col[1]; bd[o + 2] = col[2];
          }
          g.putImageData(box, BX0, BY0);
          const put = (k, x, y) => { const f = PIXEL_ATLAS.FLORA[k]; if (f) props.push({ type: 'flora', spriteKey: 'fl_' + k, x: x - f[1], y: y - f[2], w: f[4], h: f[5], bx: x, by: y, sortY: y }); };   // (x, y) = where it stands
          put('grass_tuft', X(JP.walk[0]) - 3, Y(2)); put('rock_mossy', X(JP.walk[0]) - 11, Y(7)); put('grass_tuft', X(JP.walk[0]) - 1, Y(9));
          put('grass_tuft', X(JP.walk[1]) + 3, Y(1)); put('pebbles', X(JP.walk[1]) + 11, Y(6)); put('grass_tuft', X(JP.walk[1]) + 1, Y(8));
        }
        const walk = (x0, x1, y0, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) surfaceMap[y * W + x] = SURF.BRIDGE; };
        walk(X(JP.walk[0]), X(JP.walk[1]), Y(0) - 4, Y(JP.deck[2] + 6)); walk(X(JP.deck[0] + 2), X(JP.deck[1] - 2), Y(JP.deck[2]), Y(JP.deck[3] - 1));
        colliders.push(   // the feet (12 x 6, centred) stay on the planks: off the ropes, the edges, the front bollards and the coil of rope
          { x: X(JP.walk[0]) - 12, y: Y(8), w: 13, h: JP.deck[2] - 14 }, { x: X(JP.walk[1]), y: Y(8), w: 13, h: JP.deck[2] - 14 },
          { x: X(JP.deck[0]) - 6, y: Y(JP.deck[2] - 4), w: X(JP.walk[0]) - X(JP.deck[0]) + 3, h: 9 }, { x: X(JP.walk[1]) + 3, y: Y(JP.deck[2] - 4), w: X(JP.deck[1]) - X(JP.walk[1]) + 3, h: 9 },
          { x: X(JP.deck[0]) - 8, y: Y(JP.deck[2]), w: 11, h: JP.deck[3] - JP.deck[2] + 8 }, { x: X(JP.deck[1]) - 3, y: Y(JP.deck[2]), w: 11, h: JP.deck[3] - JP.deck[2] + 8 },
          { x: X(JP.deck[0]), y: Y(JP.deck[3] - 1), w: JP.deck[1] - JP.deck[0], h: 12 },
          { x: X(4), y: Y(141), w: 13, h: 18 }, { x: X(132), y: Y(141), w: 14, h: 18 }, { x: X(110), y: Y(144), w: 21, h: 15 });
      }
      // v0.194: the steps sound like what one sees: farm ground that is still thick with grass counts as grass (everything is placed by now)
      for (let y = 190; y < 930; y++) for (let x = 220; x < 1575; x++) {
        const i = y * W + x; if (surfaceMap[i] !== SURF.YARD) continue;
        if (TURF.density(x, y, waterDistHalf[i] * 0.5, roadDistHalf[i] * 0.5, farmArea(x, y), trodden(x, y), 0) > 0.52) surfaceMap[i] = SURF.GRASS;
      }
      if (window.PF_BAKE) window.PF_BAKE({ W, H, ground: terrainCanvas, surfaceMap, waterDistHalf, roadDistHalf, things: JSON.stringify({ foam: foamPoints, flowers, ripples: pondRipples,
        props, colliders, streams: currentStreams.map((q) => Object.assign({}, q, { spline: q.spline === mainRiverSpline ? 0 : 1 })), prox: Array.from(waterProxGrid) }) });
      }
      WHEAT.generate(props);

      bakeMinimap();
    }

    function bakeMinimap() {
      const mw = 192;
      const mh = 144;
      minimapBase = document.createElement('canvas');
      minimapBase.width = mw;
      minimapBase.height = mh;
      const mg = minimapBase.getContext('2d');
      mg.imageSmoothingEnabled = false;
      const mImg = mg.createImageData(mw, mh);
      const d = mImg.data;

      for (let my = 0; my < mh; my++) {
        const wy = Math.min(H - 1, my * 8 + 4);
        const rowOff = wy * W;
        for (let mx = 0; mx < mw; mx++) {
          const wx = Math.min(W - 1, mx * 8 + 4);
          const surf = surfaceKeys ? surfaceKeys[surfaceMap[rowOff + wx]] : surfaceMap[rowOff + wx];
          let col;
          if (surf === SURF.WATER) col = [52, 148, 178];
          else if (surf === SURF.BANK) col = [118, 82, 50];
          else if (surf === SURF.BRIDGE) col = wy > 1200 ? [171, 118, 68] : [176, 164, 140];   // v0.127: stone
          else if (surf === SURF.DIRT) col = [196, 150, 98];
          else if (surf === SURF.YARD) col = [176, 146, 104];
          else col = [104, 126, 52];

          const idx4 = (my * mw + mx) << 2;
          d[idx4] = col[0]; d[idx4 + 1] = col[1]; d[idx4 + 2] = col[2]; d[idx4 + 3] = 255;
        }
      }
      mg.putImageData(mImg, 0, 0);

      for (const p of props) {
        if (p.type === 'tree') {
          mg.fillStyle = '#25542d';
          mg.fillRect(Math.floor(p.cx / 8) - 1, Math.floor(p.cy / 8) - 1, 3, 3);
          mg.fillStyle = '#38753b';
          mg.fillRect(Math.floor(p.cx / 8), Math.floor(p.cy / 8) - 1, 2, 2);
        } else if (p.type === 'house') {
          mg.fillStyle = '#7a4a2a';
          mg.fillRect(Math.floor((p.x + FARMHOUSE.wallL) / 8), Math.floor((FARMHOUSE.y - FARMHOUSE.depth) / 8), Math.ceil((FARMHOUSE.wallR - FARMHOUSE.wallL) / 8), Math.ceil(FARMHOUSE.depth / 8));
          mg.fillStyle = '#b4552f';
          mg.fillRect(Math.floor((p.x + FARMHOUSE.wallL) / 8), Math.floor((FARMHOUSE.y - FARMHOUSE.depth) / 8), Math.ceil((FARMHOUSE.wallR - FARMHOUSE.wallL) / 8), 4);
        } else if (p.type === 'coop') {
          mg.fillStyle = '#6e5238';
          mg.fillRect(Math.floor((p.x + COOP.wallL) / 8), Math.floor((COOP.y - COOP.depth) / 8), Math.ceil((COOP.wallR - COOP.wallL) / 8), Math.ceil(COOP.depth / 8));
          mg.fillStyle = '#b4552f';
          mg.fillRect(Math.floor((p.x + COOP.wallL) / 8), Math.floor((COOP.y - COOP.depth) / 8), Math.ceil((COOP.wallR - COOP.wallL) / 8), 2);
        } else if (p.type === 'wheatrow') {
          mg.fillStyle = '#b08a4a';
          mg.fillRect(Math.floor(p.plot.x0 / 8), Math.floor(p.sortY / 8), Math.ceil((p.plot.x1 - p.plot.x0) / 8), 1);
        } else if (p.type === 'pengate') {
          mg.strokeStyle = '#8a7a66'; mg.lineWidth = 1;
          mg.strokeRect(Math.floor(PEN.x0 / 8) + 0.5, Math.floor((PEN.yBack - 6) / 8) + 0.5, Math.ceil((PEN.x1 - PEN.x0) / 8) - 1, Math.ceil((PEN.yFront - PEN.yBack + 6) / 8) - 1);
        } else if (p.type === 'fence') {
          mg.fillStyle = '#754929';
          mg.fillRect(Math.floor((p.x + 8) / 8), Math.floor((p.y + 8) / 8), 2, 1);
        }
      }
    }

    function getWaterDist(wx, wy) {
      const x = clamp(Math.round(wx), 0, W - 1);
      const y = clamp(Math.round(wy), 0, H - 1);
      return waterDistHalf[y * W + x] * 0.5;
    }

    function getRoadDist(wx, wy) {
      const x = clamp(Math.round(wx), 0, W - 1);
      const y = clamp(Math.round(wy), 0, H - 1);
      return roadDistHalf[y * W + x] * 0.5;
    }

    function getSurfaceType(wx, wy) {
      const x = clamp(Math.round(wx), 0, W - 1);
      const y = clamp(Math.round(wy), 0, H - 1);
      const v = surfaceMap[y * W + x];
      return surfaceKeys ? surfaceKeys[v] : v;
    }

    function getSurfaceAudioName(wx, wy) {
      const own = PATHS.sound(wx, wy); if (own) return own;   // v0.197: a path the player laid
      const s = getSurfaceType(wx, wy);
      if (s === SURF.BRIDGE) return wy > 1200 ? 'wood' : 'stone';   // v0.127
      if (s === SURF.DIRT || s === SURF.YARD) return 'dirt';
      if (s === SURF.WATER) return 'water';   // v0.46: wading
      return 'grass';
    }

    function getWaterProximity(wx, wy) {
      const tx = clamp(Math.floor(wx / 16), 0, CONFIG.COLS - 1);
      const ty = clamp(Math.floor(wy / 16), 0, CONFIG.ROWS - 1);
      return waterProxGrid[ty * CONFIG.COLS + tx];
    }

    function getZoneName(wx, wy) {
      const s = getSurfaceType(wx, wy);
      if (s === SURF.BRIDGE) return wy > 1200 ? 'LAKE JETTY' : 'OLD STONE BRIDGE';
      if (wy > 960 && getWaterProximity(wx, wy) > 0.65) return wy < 1330 || wx > 1500 ? 'WINDING RIVERBANK' : (FOREST_LAKE.swamp(wx, wy) > 0.5 ? 'THE OLD SWAMP' : 'FOREST LAKE');
      if (wy > 960) return FOREST_LAKE.glade(wx, wy) > 0.15 ? 'QUIET GLADE' : 'SOUTHERN WOODS';
      if (evalYardDist(wx, wy) < 12) return 'FARM CLEARING';
      if (wy < 225 && wx > 580 && wx < 740) return 'NORTHERN GATE';
      if (getWaterProximity(wx, wy) > 0.65) {
        return (wy > 730 && wy < 980 && wx > 1224) ? 'LAKESHORE' : 'WINDING RIVERBANK';
      }
      if (WHEAT.inside(wx, wy)) return 'WHEAT FIELDS';
      if (wx > 1554) return 'EASTERN MEADOW';
      if (wx < 470 && wy > 360 && wy < 820) return 'WESTERN GLADE';
      if (wx < 220 || wx > W - 180 || wy < 210 || wy > H - 200) return 'FOREST EDGE';
      return 'CENTRAL MEADOW';
    }

    // v0.34: the pen gate's collider - only blocks while the gate is closed
    const gateCollider = { x: PEN.gateX + 8, y: PEN.yFront - 3, w: 40, h: 4, gate: true };
    // v0.46: wade = deepest water (px from the shore) the mover may step into; 0/undefined = no water at all
    function isBlocked(x, y, w, h, wade) {
      if (x < 14 || y < 22 || x + w > W - 14 || y + h > H - 14) return true;

      const pts = [
        [x + 1, y + 1],
        [x + w * 0.5, y + 1],
        [x + w - 1, y + 1],
        [x + 1, y + h - 1],
        [x + w * 0.5, y + h - 1],
        [x + w - 1, y + h - 1]
      ];
      for (let i = 0; i < pts.length; i++) {
        const s = getSurfaceType(pts[i][0], pts[i][1]);
        if ((s === SURF.WATER || s === SURF.BANK) && !(wade > 0 && getWaterDist(pts[i][0], pts[i][1]) >= -wade)) return true;
      }

      for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        if (c.gate && PEN.gateOpen) continue;
        if (x < c.x + c.w && x + w > c.x && y < c.y + c.h && y + h > c.y) return true;
      }
      for (let i = 0; i < extraColliders.length; i++) {
        const c = extraColliders[i];
        if (x < c.x + c.w && x + w > c.x && y < c.y + c.h && y + h > c.y) return true;
      }
      return false;
    }

    // v0.39: static colliders only (house, pen, coop, trees, rocks...), not the horse - used to know where the plow may go
    function hitsStatic(x, y, w, h) {
      for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        if (x < c.x + c.w && x + w > c.x && y < c.y + c.h && y + h > c.y) return true;
      }
      return false;
    }

    // v0.66: could somebody walk in a straight line from (x0, y0) to (x1, y1)? No fence, closed gate, tree, rock, wall, haystack or
    // deep water between. skip = a collider to ignore (the horse itself).
    function clearWalk(x0, y0, x1, y1, wade, skip) {
      const d = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(d / 2));
      for (let i = 0; i <= n; i++) {
        const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n;
        const s = getSurfaceType(x, y);
        if ((s === SURF.WATER || s === SURF.BANK) && getWaterDist(x, y) < -wade) return false;
        for (const list of [colliders, extraColliders]) for (let k = 0; k < list.length; k++) {
          const c = list[k];
          if (c === skip || (c.gate && PEN.gateOpen)) continue;
          if (x - 4 < c.x + c.w && x + 4 > c.x && y - 2 < c.y + c.h && y + 2 > c.y) return false;
        }
      }
      return true;
    }

    return {
      generate,
      isBlocked,
      clearWalk,
      hitsStatic,
      addCollider: (c) => { extraColliders.push(c); },
      getSurfaceType,
      getSurfaceAudioName,
      getWaterDist,
      getRoadDist,
      getWaterProximity,
      getZoneName,
      getTerrainCanvas: () => terrainCanvas,
      groundAt: (x, y) => {   // v0.197: what TURF needs to paint a pixel of ground again (PATHS)
        const i = y * W + x, dw = waterDistHalf[i] * 0.5, dr = roadDistHalf[i] * 0.5;
        return { dw, dr, farm: farmArea(x, y), worn: trodden(x, y), deep: y > 1140 ? sstep(1140, 1240, y) * sstep(22, 60, dw) * sstep(14, 40, dr) * (1 - sstep(0.02, 0.45, FOREST_LAKE.glade(x, y))) : 0 };
      },
      grassAt: (x, y) => TURF.density(x, y, waterDistHalf[y * W + x] * 0.5, roadDistHalf[y * W + x] * 0.5, farmArea(x, y), trodden(x, y), 0),   // v0.195: how thick the grass is
      getMinimapBase: () => minimapBase,
      getProps: () => props,
      getFlowers: () => flowers,
      getSplines: () => [mainRiverSpline, streamSpline],
      getFoamPoints: () => foamPoints,
      getCurrentStreams: () => currentStreams,
      getPondRipples: () => pondRipples
    };
  })();

  /* v0.46: WADING - the farmer and the horse may step into SHALLOW water near the banks, never into the deep middle
     (the river is ~80 px wide and ~38 px deep at its middle). In the water they sink a little (smoothly), move slower,
     splash at each step, and a ripple ring sits on the waterline. */
  const WADE = (() => {
    const LIM = { farmer: 26, horse: 18 };   // deepest wadeable water, px from the shore line (the river is ~38 deep in its middle)
    const SINK = { farmer: 10, horse: 12 };  // how deep the body sinks at most
    const cur = {};                          // smoothed sink per actor
    function depth(x, y) {
      if (WORLD_GEN.getSurfaceType(x, y) === CONFIG.SURF.BRIDGE) return 0;   // the bridge is dry
      const d = WORLD_GEN.getWaterDist(x, y); return d < 0 ? -d : 0;
    }
    function wet(x, y) { return WORLD_GEN.getSurfaceType(x, y) === CONFIG.SURF.WATER; }
    function ok(x, y, who) { return depth(x, y) <= LIM[who]; }
    function target(x, y, who) { return wet(x, y) ? Math.min(SINK[who], depth(x, y) * 0.9) : 0; }
    function slow(x, y, who) { const d = depth(x, y); return d <= 0 ? 1 : 1 - 0.5 * Math.min(1, d / LIM[who]); }
    function track(key, x, y, who, dt) {
      const t = target(x, y, who), c = cur[key] || 0;
      let n = c + (t - c) * Math.min(1, dt * 7);
      if (Math.abs(n - t) < 0.05) n = t;
      cur[key] = n; return n;
    }
    function sinkOf(key) { return Math.round(cur[key] || 0); }
    function sinkAt(x, y, who) { return Math.round(target(x, y, who)); }
    // nearest free spot (dry land first, then shallow water) - used if anything ever leaves an actor stuck
    function rescue(x, y, w, h, lim) {
      for (const L of [0, lim]) {
        for (let r = 0; r <= 220; r += 3) {
          const n = Math.max(1, Math.round(r * 0.6));
          for (let k = 0; k < n; k++) {
            const a = (k / n) * Math.PI * 2, nx = x + Math.cos(a) * r, ny = y + Math.sin(a) * r;
            if (!WORLD_GEN.isBlocked(nx - w / 2, ny - h / 2, w, h, L)) return [nx, ny];
          }
        }
      }
      return null;
    }
    // ripple ring on the waterline: a bright line across the legs and the front half of an expanding ring
    function ripple(g, cx, wy, hw, time, moving) {
      cx = Math.round(cx);
      // broken foam hugging the legs (drifts a little), a soft dark line under it
      const sh = Math.floor(time * (moving ? 12 : 4));
      for (let x = -hw; x < hw; x++) {
        const n = (((x + sh) * 7) % 5 + 5) % 5;
        if (n > 2) continue;
        g.fillStyle = n === 0 ? 'rgba(242, 251, 255, 0.85)' : 'rgba(200, 232, 248, 0.5)';
        g.fillRect(cx + x, wy, 1, 1);
      }
      g.fillStyle = 'rgba(25, 70, 100, 0.22)';
      g.fillRect(cx - hw + 1, wy + 1, hw * 2 - 2, 1);
      for (let ring = 0; ring < 2; ring++) {
        const ph = (time * (moving ? 1.9 : 0.8) + ring * 0.5) % 1;
        const rx = hw + 2 + ph * (moving ? 9 : 5), ry = Math.max(2, rx * 0.28);
        g.globalAlpha = 0.45 * (1 - ph);
        g.fillStyle = '#e8f7ff';
        for (let i = 0; i <= 14; i++) {
          const a = (i / 14) * Math.PI;
          g.fillRect(Math.round(cx + Math.cos(a) * rx), Math.round(wy + Math.sin(a) * ry), 1, 1);
        }
      }
      g.globalAlpha = 1;
    }
    // draw fn(dy) sunk by s px and cut at the waterline wy (screen y); the legs stay faintly visible just under the surface.
    // x0..x1 limit the cut to a part of the picture (the plow team sinks the farmer and the horse separately)
    // s may also be a slope {a, b, xa, xb}: sink a at screen x xa sliding to b at xb, drawn in 2-px strips, so a horse
    // with its front legs in the water and its hind legs still on the bank tilts down smoothly (no seam through the body)
    function drawSunk(g, s, wy, x0, x1, fn, rcx, hw, time, moving) {
      const slope = typeof s === 'object';
      const whole = x0 <= -4000 && x1 >= 8000;
      if (!slope && s <= 0) {
        if (whole) fn(0);
        else { g.save(); g.beginPath(); g.rect(x0, wy - 4000, x1 - x0, 8000); g.clip(); fn(0); g.restore(); }
        return;
      }
      const a = g.globalAlpha;
      if (!slope) {
        g.save(); g.beginPath(); g.rect(x0, wy - 4000, x1 - x0, 4000); g.clip(); fn(s); g.restore();
        g.save(); g.beginPath(); g.rect(x0, wy, x1 - x0, 3); g.clip(); g.globalAlpha = a * 0.22; fn(s); g.restore();
      } else {
        for (let x = Math.floor(x0); x < x1; x += 2) {
          const t = clamp((x + 1 - s.xa) / ((s.xb - s.xa) || 1), 0, 1), k = Math.round(s.a + (s.b - s.a) * t);
          g.save(); g.beginPath(); g.rect(x, wy - 4000, 2, k > 0 ? 4000 : 8000); g.clip(); fn(k); g.restore();
          if (k > 0) { g.save(); g.beginPath(); g.rect(x, wy, 2, 3); g.clip(); g.globalAlpha = a * 0.22; fn(k); g.restore(); }
        }
      }
      g.globalAlpha = a;
      if (hw > 0) ripple(g, rcx, wy, hw, time, moving);
    }
    return { LIM, SINK, depth, wet, ok, slow, track, sinkOf, sinkAt, rescue, drawSunk, ripple };
  })();

  /* v0.12: the horse - stands near the farm clearing and breathes (idle only, no riding yet) */
  const HORSE = {
    x: CONFIG.YARD.cx - 20,     // v0.33: moved off the coop's ramp (was cx + 64, right in front of the coop's chicken door)
    y: CONFIG.YARD.cy + 52,     // ground line (hooves) - also the Y-sort key; now on the road junction south of house and coop
    frameMs: 208,               // 12 frames x 208ms = 2.5s seamless breathing loop
    riderFrameMs: 167,          // v0.14: rider sheet, 12 frames x 167ms = 2.0s loop
    walkMs: 62,                 // v0.14: walk cycle, 14 frames x 62ms = 0.87s per gait cycle (legs match 108px/s)
    runMs: 40,                  // gallop: the same cycle played faster (0.56s)
    walkStart: 3,               // walk frame whose legs look most like the standing pose
    gaitT: 0,                   // seconds spent moving since the last stop
    frontMs: 167,               // v0.15: front horse alone, 12 frames x 167ms = 2.0s breathing loop
    riderFrontMs: 122,          // v0.15: front rider, 12 frames x 122ms = 1.46s breathing loop
    backMs: 187,                // v0.19: back horse alone, 12 frames x 187ms = 2.25s breathing loop
    backWalkMs: 38,             // v0.20: back walk, 26 frames x 38ms = 0.99s per gait cycle (source speed is 1.08s)
    backRunMs: 24,              // v0.20: gallop = the same back cycle played faster (0.62s)
    backWalkStart: 4,           // v0.20: back walk frame whose legs look most like the standing pose
    riderBackMs: 222,           // v0.19: back rider, 12 frames x 222ms = 2.67s breathing loop
    frontWalkMs: 36,            // v0.16: front walk, 28 frames x 36ms = 1.0s per gait cycle
    frontRunMs: 23,             // v0.16: gallop = the same front cycle played faster (0.64s)
    frontWalkStart: 3,          // v0.16: front walk frame whose legs look most like the standing pose
    side: 'right',              // v0.15: last horizontal facing (used if facing is 'down' but the front sheets are missing)
    facing: 'right',            // 'right' | 'left' (sprites face right; left = mirrored) | 'down' (v0.15: front view, facing the camera)
    view: null, viewOf: null,   // v0.139: the picture when it is a diagonal ('down_right' / 'down_left'; facing is then 'right' / 'left'); valid while facing === viewOf
    head: null, headOf: null,   // v0.139: heading in degrees (0 right, 90 up, -90 down), turns at a limited rate
    acc: 0                      // v0.139: 0..1 over its first steps
  };
  // v0.140: the side seat (two-layer riding): per frame of the horse sheets, the bob of its back (px) and its nose tip
  // (frame coords; the halter ring = 7px behind it, 1 below); the rider's hand in frame coords. Walk cycle 18 x 48ms = 0.87s
  // like the old side walk (the legs match 108px/s), 31ms at a gallop.
  const SEAT = {
    walkMs: 48, runMs: 31,
    walkBob: [-1, -1, -1, -1, -1, 0, 0, 0, 0, -1, -1, -1, -1, -1, 0, 0, 0, 0],
    walkNose: [[85, 23.0], [85, 22.0], [85, 21.0], [85, 22.0], [85, 22.5], [85, 23.5], [85, 24.5], [85, 24.0], [85, 23.5], [85, 22.5], [85, 21.5], [85, 21.0], [85, 21.5], [85, 22.5], [85, 23.5], [85, 24.5], [85, 24.5], [85, 23.5]],
    idleNose: [[86, 22.5], [86, 21.5], [86, 20.5], [86, 19.5], [86, 20.5], [86, 20.5], [86, 21.5], [86, 22.5], [86, 23.5], [86, 24.5], [86, 23.5], [86, 23.0]],
    hand: [53.6, 19.6],
    // v0.141: the front diagonal (frames face bottom-left; bottom-right = mirrored). One stride = the side's (18 x 48ms), its
    // first frame one behind so the back's rise and fall stay in step when the horse turns; the halter ring = 8px behind the
    // nose tip; the hand = where the code's reins leave the seat layer.
    fdiag: {
      walkMs: 864 / 14, runMs: 558 / 14, walkOff: 13, idleFps: 12,
      walkBob: [1, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 1],
      walkNose: [[16, 23.8], [16, 23.5], [17, 22.7], [17, 22.7], [17, 22.8], [17, 23.4], [16, 24.7], [16, 24.5], [16, 23.5], [16, 22.7], [16, 22.5], [16, 22.8], [16, 23.7], [16, 24.2]],
      clips: { head29: { resume: 24 }, leg30: { resume: 23 } },   // v0.141c: after a clip the loop goes on at this ping-pong step
      bob: {"base23": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], "head29": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], "leg30": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0]},
      nose: {"base23": [[16, 22.9], [16, 22.9], [16, 22.9], [16, 22.9], [16, 22.5], [16, 22.3], [16, 22.0], [16, 22.1], [16, 22.0], [16, 21.9], [16, 21.9], [16, 21.9], [16, 21.9], [16, 21.9], [16, 22.0], [16, 22.0], [16, 22.0], [17, 21.7], [16, 22.5], [16, 22.5], [16, 22.5], [16, 22.5], [16, 22.9]], "head29": [[16, 23.0], [16, 23.2], [16, 23.7], [15, 24.7], [15, 25.2], [15, 25.6], [14, 27.1], [14, 25.0], [13, 27.9], [13, 27.4], [12, 27.2], [12, 27.2], [11, 27.0], [11, 27.0], [11, 27.3], [12, 27.7], [12, 27.0], [12, 26.3], [13, 25.5], [14, 24.5], [15, 24.2], [15, 23.5], [16, 22.5], [16, 22.5], [16, 22.5], [16, 22.5], [16, 22.5], [16, 22.5], [16, 22.5]], "leg30": [[17, 22.2], [17, 22.2], [17, 22.2], [17, 22.5], [17, 22.3], [17, 22.3], [17, 22.3], [17, 22.3], [17, 22.3], [17, 22.3], [17, 22.3], [17, 22.5], [17, 23.0], [17, 23.0], [17, 23.0], [17, 22.4], [16, 22.3], [16, 22.5], [16, 22.8], [16, 23.4], [15, 24.5], [15, 24.9], [15, 25.3], [15, 24.8], [16, 23.7], [16, 23.0], [16, 22.5], [16, 22.5], [16, 22.5], [16, 22.5]]},
      ring: [8, 0], hand: [41.6, 23.7]   // v0.141b: the seat 13.4% bigger (see 2ص67)
    },
    // v0.142: the front view: one stride = the side's; per walk frame the body's bob and the head's shift (the halter rings
    // follow it); the rings and the hands in frame coordinates (the seat is drawn over the horse, never mirrored)
    front: {
      walkMs: 864 / 14, runMs: 558 / 14,
      walkBob: [1, 1, 1, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 1],   // v0.142c: down 1px while the head nods down (twice a stride)
      walkHead: [[0, 1], [0, 2], [0, 1], [0, 0], [0, 0], [0, 0], [1, 1], [1, 1], [1, 1], [0, 1], [0, 0], [0, 0], [0, 0], [0, 1]],
      hands: [[38.7, 18.5], [48.0, 18.5]], rings: [[41.9, 21.3], [48.0, 21.3]], headCut: 24   // v0.143: his fists; the horse's head (rows above 24) is drawn again over him
    }
  };
  // v0.14: riding speeds (px/s) - the farmer's own speeds are 74 walk / 126 run
  const HORSE_SPEED = { walk: 108, run: 184 };
  // Hoof-level blocking rectangle so the farmer walks around the horse; switched off while riding
  HORSE.collider = { x: HORSE.x - 24, y: HORSE.y - 8, w: 48, h: 8 };
  HORSE.setCollider = (on) => {
    const c = HORSE.collider;
    const hw = (HORSE.facing === 'down' || HORSE.facing === 'up') ? 15 : 24;   // v0.15: narrower when seen from the front
    if (on) { c.x = HORSE.x - hw; c.y = HORSE.y - 8; c.w = hw * 2; c.h = 8; }
    else { c.x = -1000; c.y = -1000; c.w = 0; c.h = 0; }
  };
  WORLD_GEN.addCollider(HORSE.collider);

  /* v0.28: CHICKENS - 4 hens + 1 rooster with natural farm behaviour (rewritten from v0.25).
     - ZONE: an ellipse in front of the farmhouse they forage in (the coop fence will replace it later: gate closed = fence,
       gate open = a bigger grazing zone). They may be chased a little past it (HARD = ZONE x1.35) and drift back slowly.
     - NO_GO: the whole house footprint incl. its steps and everything behind it (chickens only; the farmer is not affected).
     - every walk is checked along its whole path before starting; a blocked bird stops, looks around and picks another way.
     - fear: farmer standing very close -> step away; walking nearby -> watch him and walk away if he comes closer;
       walking right past -> startle (short real run); running or riding nearby -> real flee, then alert, then calm.
     - escape = best of 16 directions (away from the farmer AND open ground ahead), re-chosen when blocked.
     - forage rhythm: mostly standing + pecking, short stop-and-go walks, loose flock (hens drift toward the group / rooster). */
  const CHICKENS = (() => {
    // v0.34: zones. ZONE is the zone of the bird being updated (copied from PEN_ZONE or FARM_ZONE each step):
    // inside the closed pen -> the pen; gate open, or already outside -> the whole farm (they spread at random).
    const PEN_ZONE = { cx: 920, cy: 494, rx: 180, ry: 74 };   // v0.36: the yard in front of and east of the coop
    const FARM_ZONE = { cx: 700, cy: 600, rx: 520, ry: 380 };
    const ZONE = { cx: 920, cy: 494, rx: 180, ry: 74 };
    const outsideLife = (c) => PEN.gateOpen || !PEN.inside(c.x, c.y);
    function useZone(c) { Object.assign(ZONE, outsideLife(c) ? FARM_ZONE : PEN_ZONE); }
    const HARD = 1.35;                       // how far past ZONE a chased bird may go
    const NO_GO = [                          // farmhouse footprint (feet may not enter), measured from the house sprite + 3px
      { x0: 326, x1: 616, y0: 290, y1: 542 },   // walls and everything behind them
      { x0: 404, x1: 536, y0: 290, y1: 556 },   // lower steps
      { x0: 432, x1: 510, y0: 290, y1: 564 },   // upper steps (front)
      { x0: COOP.x - COOP.ax + COOP.wallL - 3, x1: COOP.x - COOP.ax + COOP.wallR + 3, y0: COOP.y - COOP.ay, y1: COOP.y + 1 },  // v0.33: coop
      // v0.35: inside the pen, the strip behind the coop and the narrow gap at its left are off limits (hidden / dead end)
      { x0: PEN.x0, x1: COOP.x - COOP.ax + COOP.wallR + 3, y0: PEN.yBack - 40, y1: COOP.y - 26 }
    ];
    const T = {
      hen:     { walk: 15, run: 60, walkMs: 125, runMs: 70, actMs: 83, peck: 0.9,
                 near: 13, watch: 46, startle: 22, flee: 78, calm: 105 },
      rooster: { walk: 17, run: 58, walkMs: 135, runMs: 80, actMs: 83, peck: 0.55,
                 near: 10, watch: 34, startle: 16, flee: 58, calm: 85 }      // braver: reacts later, calms sooner
    };
    const FOOT_W = 8, FOOT_H = 3;
    const list = [];                         // the birds outside; v0.79: a hen in the coop is only in `all` (NESTS)
    const all = [];
    const rnd = (a, b) => a + Math.random() * (b - a);
    const zoneD = (x, y) => Math.hypot((x - ZONE.cx) / ZONE.rx, (y - ZONE.cy) / ZONE.ry);   // 1 = zone edge

    function noGo(x, y) {
      for (let i = 0; i < NO_GO.length; i++) {
        const r = NO_GO[i];
        if (x + FOOT_W / 2 > r.x0 && x - FOOT_W / 2 < r.x1 && y > r.y0 && y - FOOT_H < r.y1) return true;
      }
      return false;
    }
    // can a chicken's feet stand here?
    function ok(x, y, limit) {
      if (zoneD(x, y) > (limit || HARD)) return false;
      if (noGo(x, y)) return false;
      return !WORLD_GEN.isBlocked(x - FOOT_W / 2, y - FOOT_H, FOOT_W, FOOT_H);
    }
    // is the straight path clear? (sampled every 3px)
    function pathOk(x0, y0, x1, y1, limit) {
      const L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(L / 3));
      for (let k = 1; k <= n; k++) if (!ok(x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n, limit)) return false;
      return true;
    }
    // how far can it go in direction (ux,uy), up to maxL
    function clearLen(x, y, ux, uy, maxL, limit) {
      for (let d = 4; d <= maxL; d += 4) if (!ok(x + ux * d, y + uy * d, limit)) return d - 4;
      return maxL;
    }

    function spawn(kind, i, n) {
      for (let tries = 0; tries < 80; tries++) {
        const a = (i / n) * Math.PI * 2 + rnd(-0.5, 0.5), d = rnd(0.1, 0.6);
        const x = ZONE.cx + Math.cos(a) * ZONE.rx * d, y = ZONE.cy + Math.sin(a) * ZONE.ry * d;
        if (ok(x, y, 1) && PEN.inside(x, y)) {
          list.push({ kind, x, y, face: Math.random() < 0.5 ? 'left' : 'right', mode: 'idle', t: rnd(0.3, 2.5),
            tx: x, ty: y, anim: rnd(0, 8), act: null, actT: 0, moving: false, ux: 0, uy: 0, panic: 0,
            pace: rnd(0.85, 1.15), stuckT: 0, lastD: 0, rethink: 0, walkLeft: 0, view: 'side',
            v: 0, pecks: 0, hdx: 0, hdy: 0, src: null, roost: null,   // v0.109
            homeAt: kind === 'rooster' ? rnd(1290, 1305) : rnd(1245, 1290), wakeAt: kind === 'rooster' ? rnd(355, 362) : rnd(366, 410) });   // v0.109: bed at 20:45-21:45, up at 05:55-06:50 (the rooster last in, first out)
          return;
        }
      }
    }
    function init() {
      for (let i = 0; i < 4; i++) spawn('hen', i, 5);
      spawn('rooster', 4, 5);
      all.push(...list);
    }
    function hide(c) { const k = list.indexOf(c); if (k >= 0) list.splice(k, 1); }
    function show(c) { if (!list.includes(c)) { list.push(c); list.sort((a, b) => all.indexOf(a) - all.indexOf(b)); } }

    // ---- v0.109: the day's rhythm and bedtime ----
    let CLK = 0, HOT = null;                 // CLK: seconds of play; HOT: a good feeding spot a bird just found ({x, y, until, by})
    const homeTime = (c) => { const m = CLOCK.minuteOfDay(); return m >= c.homeAt || m < c.wakeAt; };   // from its own dusk minute to its own dawn minute
    function restF() { const h = CLOCK.minuteOfDay() / 60; return h > 11 && h < 15 ? 1.4 : h < 9 ? 0.8 : 1; }   // midday: longer rests; early morning: busier
    function startChase(c) {                 // now and then a hen goes for a hen next to her, who runs off
      if (c.kind !== 'hen' || Math.random() > 0.06) return false;
      const o = list.find(o => o !== c && o.kind === 'hen' && (o.mode === 'idle' || o.mode === 'walk') && Math.hypot(o.x - c.x, o.y - c.y) < 40);
      if (!o) return false;
      setMode(c, 'chase', rnd(0.45, 0.75)); c.prey = o;
      setMode(o, 'startle', rnd(0.6, 0.9)); o.src = c; pickEscape(o, c.x, c.y);
      return true;
    }
    // the way home from anywhere on the farm: steps (8 px cells) to the outside of the gate, made when needed (again after 45 s)
    const CELL = 8; let FF = null;
    function field() {
      if (FF && CLK - FF.at < 45) return FF;
      Object.assign(ZONE, FARM_ZONE);
      const x0 = FARM_ZONE.cx - FARM_ZONE.rx * HARD, y0 = FARM_ZONE.cy - FARM_ZONE.ry * HARD;
      const W = Math.ceil(FARM_ZONE.rx * HARD * 2 / CELL) + 1, Hh = Math.ceil(FARM_ZONE.ry * HARD * 2 / CELL) + 1;
      const free = new Uint8Array(W * Hh), d = new Int32Array(W * Hh).fill(-1);
      for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) free[j * W + i] = ok(x0 + i * CELL, y0 + j * CELL, HARD) ? 1 : 0;
      const g = PEN.gateOut(), q = [Math.round((g.y - y0) / CELL) * W + Math.round((g.x - x0) / CELL)];
      d[q[0]] = 0; free[q[0]] = 1;
      for (let h = 0; h < q.length; h++) {
        const k = q[h], i = k % W, j = (k - i) / W;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          const ni = i + di, nj = j + dj; if ((!di && !dj) || ni < 0 || nj < 0 || ni >= W || nj >= Hh) continue;
          const n = nj * W + ni; if (!free[n] || d[n] >= 0) continue;
          if (di && dj && (!free[j * W + ni] || !free[nj * W + i])) continue;   // no cutting corners
          d[n] = d[k] + 1; q.push(n);
        }
      }
      return (FF = { at: CLK, x0, y0, W, H: Hh, d });
    }
    function homeStep(c) {                   // the farthest point down the steps that it can walk to in a straight line
      const F = field(), g = PEN.gateOut(), at = (k) => ({ x: F.x0 + (k % F.W) * CELL, y: F.y0 + Math.floor(k / F.W) * CELL });
      const i = Math.round((c.x - F.x0) / CELL), j = Math.round((c.y - F.y0) / CELL);
      if (i < 1 || j < 1 || i >= F.W - 1 || j >= F.H - 1) return g;
      let k = j * F.W + i;
      if (F.d[k] < 0) {                      // its own cell counts as blocked: start from the best one next to it
        let b = -1;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const n = (j + dj) * F.W + i + di; if (F.d[n] >= 0 && (b < 0 || F.d[n] < F.d[b])) b = n; }
        if (b < 0) return g; k = b;
      }
      let best = null, first = null; const k0 = k;
      for (let s = 0; s < 12 && F.d[k] > 0; s++) {
        const i0 = k % F.W, j0 = (k - i0) / F.W; let nb = -1;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          const ni = i0 + di, nj = j0 + dj; if (ni < 0 || nj < 0 || ni >= F.W || nj >= F.H) continue;
          const n = nj * F.W + ni; if (F.d[n] >= 0 && F.d[n] < F.d[k] && (nb < 0 || F.d[n] < F.d[nb])) nb = n;
        }
        if (nb < 0) break; k = nb;
        const pnt = at(k); if (!first) first = pnt;
        if (pathOk(c.x, c.y, pnt.x, pnt.y, HARD)) best = pnt; else if (best) break;
      }
      if (best) return best;
      // nothing ahead is in plain sight (a corner post in the way): the reachable cell next to it that is nearest home
      const i1 = k0 % F.W, j1 = (k0 - i1) / F.W; let alt = null, ad = 1e9;
      for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
        const ni = i1 + di, nj = j1 + dj; if (ni < 0 || nj < 0 || ni >= F.W || nj >= F.H) continue;
        const n = nj * F.W + ni, pnt = at(n);
        if (F.d[n] >= 0 && F.d[n] < ad && Math.hypot(pnt.x - c.x, pnt.y - c.y) > 2 && pathOk(c.x, c.y, pnt.x, pnt.y, HARD)) { ad = F.d[n]; alt = pnt; }
      }
      return alt || first || g;
    }
    function homeGoal(c) {                   // where a bird on its way to bed walks next (null = the gate is shut: wait at it)
      if (PEN.inside(c.x, c.y)) return NESTS.goal(c);
      if (!PEN.gateOpen) return null;
      const g = PEN.gateOut(), gi = PEN.gateIn();
      const atGate = Math.hypot(c.x - g.x, c.y - g.y) < 16 || (Math.abs(c.x - g.x) < 14 && c.y < g.y && c.y > gi.y - 6);   // in the gateway: straight on in (no turning back)
      return atGate ? NESTS.goal(c) : homeStep(c);
    }
    function pickWait(c) {                   // its place in the little crowd in front of the shut gate
      const g = PEN.gateOut();
      for (let k = 0; k < 30; k++) {
        const a = rnd(-0.2, 1.2) * Math.PI, r = rnd(4, 24) + k * 0.6;
        const x = g.x + Math.cos(a) * r, y = g.y - 2 + Math.abs(Math.sin(a)) * r * 0.45;
        if (!ok(x, y, HARD)) continue;
        if (all.some(o => o !== c && o.gx !== undefined && Math.hypot(o.gx - x, o.gy - y) < 13)) continue;
        c.gx = x; c.gy = y; return;
      }
      c.gx = g.x + rnd(-10, 10); c.gy = g.y + rnd(0, 6);
    }

    function flockCenter(skip) {
      let sx = 0, sy = 0, n = 0;
      for (let i = 0; i < list.length; i++) if (list[i] !== skip) { sx += list[i].x; sy += list[i].y; n++; }
      return n ? { x: sx / n, y: sy / n } : { x: ZONE.cx, y: ZONE.cy };
    }

    // a short foraging walk: best of 10 candidates (clear path, inside the zone, near the flock, not onto another bird)
    function pickForage(c) {
      // v0.34: gate open and still in the pen -> often head for the gate, then step out through it
      if (PEN.gateOpen && PEN.inside(c.x, c.y) && Math.random() < 0.55) {
        const gi = PEN.gateIn(), go = PEN.gateOut(), dIn = Math.hypot(c.x - gi.x, c.y - gi.y);
        if (dIn < 14) {
          const ox = go.x + rnd(-6, 6), oy = go.y + rnd(0, 10);
          if (pathOk(c.x, c.y, ox, oy, HARD)) { c.tx = ox; c.ty = oy; return true; }
        } else {
          const L = Math.min(dIn, rnd(15, 35)), tx = c.x + (gi.x - c.x) / dIn * L, ty = c.y + (gi.y - c.y) / dIn * L;
          if (pathOk(c.x, c.y, tx, ty, HARD)) { c.tx = tx; c.ty = ty; return true; }
        }
      }
      const roam = !PEN.inside(c.x, c.y);              // out on the farm: longer walks, loose flock -> they spread out
      const fc = flockCenter(c);
      const z = zoneD(c.x, c.y);
      const hot = HOT && HOT.until > CLK && HOT.by !== c && Math.hypot(c.x - HOT.x, c.y - HOT.y) < 90 && Math.random() < 0.4 ? HOT : null;   // v0.109: goes to see what she found
      const far = restF() > 1 ? 0.7 : 1;               // v0.109: midday: shorter walks
      let best = null, bestS = -1e9;
      for (let k = 0; k < 10; k++) {
        const a = rnd(0, Math.PI * 2), d = (roam ? rnd(12, 50) : rnd(8, 30)) * far;
        const tx = c.x + Math.cos(a) * d, ty = c.y + Math.sin(a) * d * 0.65;
        if (!pathOk(c.x, c.y, tx, ty, z > 1 ? HARD : 1)) continue;
        let sc = Math.random() * 0.6;
        // outside the zone (after a chase): prefer steps that lead back in - gently, not a straight march
        if (z > 1) sc += (z - zoneD(tx, ty)) * 6;
        const df = Math.hypot(tx - fc.x, ty - fc.y), d0 = Math.hypot(c.x - fc.x, c.y - fc.y);
        if (d0 > (roam ? 150 : 70)) sc += (d0 - df) / 16;         // v0.34b: only a far-drifted bird drifts back (each forages on its own)
        // v0.34b: hens no longer steer toward the rooster (they all ended up trailing him)
        for (let i = 0; i < list.length; i++) { const o = list[i]; if (o === c) continue; const dd = Math.hypot(o.x - tx, o.y - ty); if (dd < 11) sc -= 1.5; else if (dd < 22) sc -= 0.4; }   // spread out
        if (c.hdx || c.hdy) sc += ((tx - c.x) * c.hdx + (ty - c.y) * c.hdy) / d * 0.45;   // v0.109: keeps roughly its way (a wandering line, not a zigzag)
        if (hot) sc -= Math.hypot(tx - hot.x, ty - hot.y) / 14;
        if (c.kind === 'rooster' && list.length > 1) sc -= Math.abs(df - 34) / 22;      // v0.109: the rooster keeps to the edge of his flock, on guard
        if (sc > bestS) { bestS = sc; best = { tx, ty }; }
      }
      if (!best) return false;
      c.tx = best.tx; c.ty = best.ty;
      const hl = Math.hypot(best.tx - c.x, best.ty - c.y) || 1; c.hdx = (best.tx - c.x) / hl; c.hdy = (best.ty - c.y) / hl;
      return true;
    }

    // best escape direction: away from (fx,fy) and with open ground ahead
    function pickEscape(c, fx, fy) {
      let ax = c.x - fx, ay = c.y - fy; const an = Math.hypot(ax, ay) || 1; ax /= an; ay /= an;
      let best = null, bestS = -1e9;
      for (let k = 0; k < 16; k++) {
        const a = k * Math.PI / 8, ux = Math.cos(a), uy = Math.sin(a);
        const room = clearLen(c.x, c.y, ux, uy, 48, HARD);
        if (room < 6) continue;
        let sc = (ux * ax + uy * ay) * 1.6 + (room / 48) * 1.1 + Math.random() * 0.15;
        if (c.ux || c.uy) sc += (ux * c.ux + uy * c.uy) * 0.35;   // keep the current way (no jitter)
        if (sc > bestS) { bestS = sc; best = { ux, uy }; }
      }
      if (!best) { c.ux = 0; c.uy = 0; return false; }
      c.ux = best.ux; c.uy = best.uy; return true;
    }

    // advance a running peck/look clip; clears it when finished (or if its frames are not loaded)
    // v0.30/v0.32: which drawn view a bird uses: 'side' (left / right by c.face), 'back' (walking away from the camera)
    // or 'front' (walking toward it). Back / front only when the direction is mostly up / down; hysteresis
    // (enter > 50 deg, leave < 40 deg from horizontal) so a bird heading ~45 deg does not flicker.
    // A view is only used if that bird kind has its walk sheet.
    // v0.78: diagonals 'frontdiag' / 'backdiag' (left / right by c.face): side < 22 deg < diagonal < 67 deg < front / back, 5 deg of hysteresis.
    // Only if that bird has the diagonal's walk sheet (and, when it runs, its run sheet); if not, the old rule above.
    function setView(c, dx, dy, running) {
      if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) return;
      const up = Math.atan2(-dy, Math.abs(dx)) * 180 / Math.PI;     // 90 = straight up, 0 = sideways, -90 = straight down
      const SP = PIXEL_ATLAS.sprites;
      let v = 'side';
      const st = up > 0 ? 'back' : 'front', dg = st + 'diag', h = Math.abs(up);
      if (SP[c.kind + '_' + dg + '_walk8'] && (!running || SP[c.kind + '_' + dg + '_run6'])) {
        if (h > (c.view === 'side' ? 27 : c.view === dg ? 17 : 22)) v = h > (c.view === st ? 62 : c.view === dg ? 72 : 67) ? st : dg;
      }
      else if (up > (c.view === 'back' ? 40 : 50)) v = 'back';
      else if (up < -(c.view === 'front' ? 40 : 50)) v = 'front';
      c.view = (v !== 'side' && !SP[c.kind + '_' + v + '_walk8']) ? 'side' : v;
    }
    // sprite key for the bird's current view (falls back to the side sheet if that view has no such clip)
    function vkey(c, what) {
      const SP = PIXEL_ATLAS.sprites;
      if (c.view !== 'side' && SP[c.kind + '_' + c.view + '_' + what]) return c.kind + '_' + c.view + '_' + what;
      return c.kind + '_' + what;
    }
    function stepAct(c, P, dt) {
      if (!c.act) return;
      c.actT += dt * 1000 / P.actMs;
      const clip = PIXEL_ATLAS.sprites[vkey(c, c.act)];
      if (!clip || c.actT >= clip.length) c.act = null;
    }

    function setMode(c, m, t) { c.mode = m; c.t = t; c.act = null; c.stuckT = 0; c.rethink = 0; c.pecks = 0; c.hg = null; c.at = false; }

    function update(dt) {
      CLK += dt;
      const p = COOPDOOR.inside() ? { x: -9999, y: -9999, moving: false, mounted: false, running: false } : PLAYER.state, fast = p.mounted || p.running;   // v0.59: hidden in the coop
      const goIn = [];                                // v0.109: birds at the foot of the ramp, going in to sleep (after the loop: they leave `list`)
      for (let i = 0; i < list.length; i++) {
        const c = list[i], P = T[c.kind];
        useZone(c);                                   // v0.34: pen or whole farm, for this bird
        const dist = Math.hypot(c.x - p.x, (c.y - p.y) * 1.2);
        const closing = dist < c.lastD - 0.05;      // the farmer is coming closer
        c.lastD = dist;

        // ---- 1. fear (strongest reaction wins; never downgrades a running flee) ----
        const bold = c.mode === 'nest';             // v0.80: she has made up her mind: only a farmer running at her, or almost on her, stops her
        if (fast && dist < (bold ? 26 : P.flee)) {
          if (c.mode !== 'flee') { setMode(c, 'flee', 0); pickEscape(c, p.x, p.y); }
          c.panic = rnd(0.7, 1.2); c.src = null;
        } else if (p.moving && dist < (bold ? 8 : P.startle) && c.mode !== 'flee' && c.mode !== 'startle') {
          setMode(c, 'startle', rnd(0.45, 0.75)); c.src = null; pickEscape(c, p.x, p.y);
        } else if (!bold && c.mode !== 'flee' && c.mode !== 'startle' && c.mode !== 'away') {
          if ((p.moving && closing && dist < P.watch) || dist < P.near) {
            setMode(c, 'away', rnd(0.8, 1.4)); c.src = null; pickEscape(c, p.x, p.y);
          } else if (p.moving && dist < P.watch * 1.25 && c.mode !== 'alert' && c.mode !== 'watch') {
            setMode(c, 'watch', rnd(0.8, 1.6));     // stop and keep an eye on the farmer
          }
        }

        // a ridden horse can be left standing on top of a bird: walk out from under it
        if (c.mode === 'idle' && !ok(c.x, c.y, HARD + 0.5)) { setMode(c, 'away', 0.6); c.src = HORSE; pickEscape(c, HORSE.x, HORSE.y); }

        // ---- 2. behaviour ----
        let vx = 0, vy = 0, speed = 0, running = false;
        if (c.mode === 'flee' || c.mode === 'startle' || c.mode === 'away') {
          running = c.mode !== 'away';
          const fx = c.src ? c.src.x : p.x, fy = c.src ? c.src.y : p.y;   // v0.109: what it runs from (the farmer, or a hen that went for it)
          c.rethink -= dt;
          if (c.rethink <= 0) { c.rethink = 0.25; pickEscape(c, fx, fy); }
          vx = c.ux; vy = c.uy;
          speed = (running ? P.run : P.walk * 1.5) * c.pace;
          if (c.mode === 'flee') {
            if (!(fast && dist < P.calm)) c.panic -= dt;
            if (c.panic <= 0) setMode(c, 'alert', rnd(1.2, 2.2));
          } else {
            c.t -= dt;
            if (c.t <= 0) { const byHen = !!c.src && c.src !== HORSE; c.src = null; setMode(c, byHen ? 'idle' : c.mode === 'startle' ? 'alert' : 'watch', byHen ? rnd(0.5, 1.2) : rnd(0.8, 1.6)); }
          }
        } else if (c.mode === 'chase') {              // v0.109: a short squabble: she runs at another hen for a moment
          const o = c.prey, ex = o ? o.x - c.x : 0, ey = o ? o.y - c.y : 0, L = Math.hypot(ex, ey);
          c.t -= dt;
          if (!o || c.t <= 0 || L < 7 || !list.includes(o)) { setMode(c, 'idle', rnd(0.8, 1.6)); c.act = 'look'; c.actT = 0; c.prey = null; }
          else { running = true; vx = ex / L; vy = ey / L; speed = P.run * 0.7 * c.pace; }
        } else if (c.mode === 'alert' || c.mode === 'watch') {
          // stand still, face the farmer, look around now and then
          c.face = p.x < c.x ? 'left' : 'right';
          if (!c.act) setView(c, p.x - c.x, p.y - c.y);   // turn toward the farmer (back view if he is above), not mid-clip
          stepAct(c, P, dt);
          if (!c.act && c.mode === 'alert' && Math.random() < dt * 0.9) { c.act = 'look'; c.actT = 0; }
          c.t -= dt;
          if (c.t <= 0 && !c.act) setMode(c, 'idle', rnd(0.5, 1.5));
        } else if (c.mode === 'walk') {
          const ex = c.tx - c.x, ey = c.ty - c.y, L = Math.hypot(ex, ey);
          c.walkLeft -= dt;
          if (homeTime(c)) setMode(c, 'home', 0);     // v0.109: dusk: off home
          else if (L < 1.2 || c.walkLeft <= 0) setMode(c, 'idle', rnd(1.2, 4.5) * (c.kind === 'rooster' ? 1.3 : 1) * restF());
          else { vx = ex / L; vy = ey / L; speed = P.walk * c.pace * Math.min(1, 0.45 + L / 8); }   // v0.109: slows down as it arrives
        } else if (c.mode === 'home') {               // v0.109: on the way to bed: to the gate, through it, round the coop, to the ramp
          if (!homeTime(c)) { c.gx = undefined; setMode(c, 'idle', rnd(0.3, 0.8)); }
          else {
            c.rethink -= dt;
            if (c.rethink <= 0 || !c.hg || (!c.hg.end && Math.hypot(c.hg.x - c.x, c.hg.y - c.y) < 1.5)) { c.rethink = 0.4; c.hg = homeGoal(c) || null; useZone(c); }
            if (!c.hg) setMode(c, 'roostwait', 0);   // the gate is shut
            else {
              const ex = c.hg.x - c.x, ey = c.hg.y - c.y, L = Math.hypot(ex, ey);
              if (c.hg.end && L < 6) goIn.push(c);      // (the others crowding round keep it from the exact spot)
              else if (L > 0.01) { vx = ex / L; vy = ey / L; speed = P.walk * 1.45 * c.pace * (c.hg.end ? Math.min(1, 0.45 + L / 8) : 1); }
            }
          }
        } else if (c.mode === 'roostwait') {          // v0.109: night and the gate shut: they wait together in front of it
          if (!homeTime(c) || PEN.gateOpen || PEN.inside(c.x, c.y)) { if (!homeTime(c)) c.gx = undefined; setMode(c, homeTime(c) ? 'home' : 'idle', rnd(0.2, 0.5)); }
          else {
            if (c.gx === undefined) pickWait(c);
            let ex = c.gx - c.x, ey = c.gy - c.y, L = Math.hypot(ex, ey);
            if (L > 24) {                               // still far: the way round the obstacles, toward the gate
              c.rethink -= dt; if (c.rethink <= 0 || !c.hg) { c.rethink = 0.4; c.hg = homeStep(c); useZone(c); }
              ex = c.hg.x - c.x; ey = c.hg.y - c.y; const l2 = Math.hypot(ex, ey) || 1; c.at = false; vx = ex / l2; vy = ey / l2; speed = P.walk * 1.3 * c.pace;
              if (l2 < 1.5) c.hg = null;
            } else if (L > (c.at ? 4 : 1.2)) { c.at = false; vx = ex / L; vy = ey / L; speed = P.walk * c.pace * Math.min(1, 0.45 + L / 8); }
            else {
              if (!c.at) { c.at = true; const gx = PEN.gateX + 28; c.face = gx < c.x ? 'left' : 'right'; setView(c, gx - c.x, -14); }   // facing the gate
              if (c.act) stepAct(c, P, dt);
              else if (Math.random() < dt * 0.15) { c.act = Math.random() < 0.65 ? 'look' : 'peck'; c.actT = 0; }
            }
          }
        } else if (c.mode === 'nest') {               // v0.79: on her way to the coop to lay (NESTS takes over at the ramp)
          const g = NESTS.goal(c);
          if (!g) setMode(c, 'idle', rnd(0.5, 1.5));
          else { const ex = g.x - c.x, ey = g.y - c.y, L = Math.hypot(ex, ey) || 1; vx = ex / L; vy = ey / L; speed = P.walk * 1.3 * c.pace; }
        } else { // idle: forage on the spot (pecks in short runs, a look round), then a short walk
          const SP = PIXEL_ATLAS.sprites;
          if (c.act) {
            const was = c.act; stepAct(c, P, dt);
            if (!c.act && was === 'peck') {             // v0.109: pecked twice at the same stop: a good spot, the others may come over
              c.pecks = (c.pecks || 0) + 1;
              if (c.pecks >= 2) { HOT = { x: c.x, y: c.y, until: CLK + 8, by: c }; c.pecks = 0; }
              else if (Math.random() < 0.3) { c.act = 'look'; c.actT = 0; }   // and often lifts its head for a look round
            }
          } else if (SP[c.kind + '_peck'] && Math.random() < dt * P.peck / Math.sqrt(restF())) {
            c.act = Math.random() < (c.kind === 'rooster' ? 0.55 : 0.78) ? 'peck' : 'look';   // v0.109: the rooster looks round more: he keeps watch
            c.actT = 0;
          }
          const busy = !!c.act;
          if (!busy) c.t -= dt;            // a started clip always finishes first
          if (c.t <= 0 && !busy) {
            if (homeTime(c)) setMode(c, 'home', 0);
            else if (!startChase(c)) {
              if (pickForage(c)) { setMode(c, 'walk', 0); c.walkLeft = 3; }
              else c.t = rnd(0.4, 1.0);
            }
          }
        }

        // ---- 3. move: whole step must be allowed; slide along an obstacle if possible, otherwise stop & rethink ----
        c.moving = false;
        if (speed > 0 && (vx || vy)) {
          c.v = (c.v || 0) + (speed - (c.v || 0)) * Math.min(1, dt * (running ? 14 : 7));   // v0.109: eases into its pace
          const lim = ((c.mode === 'walk' || c.mode === 'roostwait') && zoneD(c.x, c.y) <= 1) ? 1 : HARD;
          const sx = vx * c.v * dt, sy = vy * c.v * dt;
          let mx = 0, my = 0;
          if (!ok(c.x, c.y, HARD + 0.5)) { mx = sx; my = sy; }   // standing on bad ground (e.g. the horse was left on top of it): just walk out
          else if (ok(c.x + sx, c.y + sy, lim)) { mx = sx; my = sy; }
          else if (ok(c.x + sx, c.y, lim) && Math.abs(vx) > 0.35) mx = sx;
          else if (ok(c.x, c.y + sy, lim) && Math.abs(vy) > 0.35) my = sy;
          if (!mx && !my) for (const a of [0.6, -0.6, 1.2, -1.2]) {   // v0.109: blocked straight ahead: turn a little, either way, and go round
            const cs = Math.cos(a), sn = Math.sin(a), qx = (vx * cs - vy * sn) * c.v * dt, qy = (vx * sn + vy * cs) * c.v * dt;
            if (ok(c.x + qx, c.y + qy, lim)) { mx = qx; my = qy; break; }
          }
          if (mx || my) {
            c.x += mx; c.y += my; c.moving = true;
            if (Math.abs(vx) > 0.2) c.face = vx < 0 ? 'left' : 'right';
            setView(c, vx, vy, running);
            c.anim += dt * 1000 / (running ? P.runMs : P.walkMs) * Math.max(0.6, Math.min(1.8, c.v / (running ? P.run : P.walk)));   // v0.109: the feet keep up with the speed
            c.stuckT = 0;
          } else {
            c.stuckT += dt;
            if (c.mode === 'walk') { setMode(c, 'idle', rnd(0.3, 0.8)); c.act = 'look'; c.actT = 0; }   // bumped: stop, look, rethink
            else if (c.mode === 'nest') { setMode(c, 'idle', rnd(0.2, 0.5)); c.nestWait = rnd(3, 6); }   // v0.79: forages a little, then tries again
            else if (c.mode === 'home' || c.mode === 'roostwait' || c.mode === 'chase') { if (c.stuckT > 0.4) { setMode(c, 'idle', rnd(0.3, 0.7)); c.act = 'look'; c.actT = 0; } }
            else if (c.stuckT > 0.15) { pickEscape(c, c.src ? c.src.x : p.x, c.src ? c.src.y : p.y); c.rethink = 0.25; }
          }
        } else c.v = 0;
      }
      // v0.109: in through the pop-hole, one at a time (the ramp is busy: wait a moment and try again)
      for (const c of goIn) if (list.includes(c) && !NESTS.roostIn(c)) { setMode(c, 'idle', rnd(0.4, 0.9)); c.act = 'look'; c.actT = 0; }

      // ---- 4. personal space between birds (only onto allowed ground; the fence colliders still hold) ----
      Object.assign(ZONE, FARM_ZONE);
      for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) {
        const A = list[a], B = list[b], ex = B.x - A.x, ey = B.y - A.y, L = Math.hypot(ex, ey);
        if (L > 0.01 && L < 12) {
          const push = (12 - L) * 0.3, ux = ex / L * push, uy = ey / L * push;
          if (A.mode !== 'nest' && ok(A.x - ux, A.y - uy)) { A.x -= ux; A.y -= uy; }
          if (B.mode !== 'nest' && ok(B.x + ux, B.y + uy)) { B.x += ux; B.y += uy; }
        }
      }
    }

    // sprite for one bird (null until the sheet has loaded)
    function sprite(c) {
      const SP = PIXEL_ATLAS.sprites;
      if (!SP[c.kind + '_walk8']) return null;
      const walk = SP[vkey(c, 'walk8')];
      // run: a view without its own run sheet uses its walk frames at run speed (c.anim advances by runMs)
      const run = SP[vkey(c, 'run6')];
      const running = c.mode === 'flee' || c.mode === 'startle' || c.mode === 'chase';
      if (c.moving && running && run && (c.view === 'side' || run !== SP[c.kind + '_run6'])) return run[Math.floor(c.anim * (run.length > 8 ? 1.75 : 1)) % run.length];   // v0.94: the 12-14 frame runs play faster
      if (c.moving) return walk[Math.floor(c.anim) % walk.length];
      const ak = c.act ? vkey(c, c.act) : null;
      // v0.74: a view with no clip of its own just stands: it must not snap to the side picture
      if (ak && SP[ak] && (c.view === 'side' || ak !== c.kind + '_' + c.act)) { const clip = SP[ak]; return clip[Math.min(clip.length - 1, Math.floor(c.actT))]; }
      return SP[vkey(c, 'stand')] || walk[0];
    }

    // v0.29: save / load (positions for now; the full life record comes with the animal framework in 0b)
    function serialize() { return all.map(c => ({ kind: c.kind, x: Math.round(c.x * 10) / 10, y: Math.round(c.y * 10) / 10, face: c.face, pace: c.pace, view: c.view, r: c.roost ? 1 : 0 })); }   // v0.109: r = asleep in the coop
    // v0.34: saves from before the pen (no `pen` in the save) keep the birds' fresh spawn inside the pen
    function restore(arr, penSave) {
      if (!Array.isArray(arr) || !penSave) return;
      Object.assign(ZONE, FARM_ZONE);                 // out on the farm is a valid saved place too
      for (let i = 0; i < all.length && i < arr.length; i++) {
        const c = all[i], d = arr[i];
        if (d) c._r = d.r ? 1 : 0;                  // v0.109: NESTS puts it back in the coop
        if (!d || d.kind !== c.kind || !isFinite(d.x) || !isFinite(d.y) || !ok(d.x, d.y, HARD)) continue;
        c.x = d.x; c.y = d.y; c.tx = d.x; c.ty = d.y;
        if (d.face === 'left' || d.face === 'right') c.face = d.face;
        if (isFinite(d.pace)) c.pace = d.pace;
        if (['side', 'back', 'front', 'frontdiag', 'backdiag'].includes(d.view)) c.view = d.view;
      }
    }

    return { init, update, sprite, list, all, hide, show, setMode, setView, ZONE, NO_GO, ok, serialize, restore, homeTime };
  })();

  /* v0.79: NESTS - the hens' eggs. Every hen has her own laying hour (a new one each day, 80% of the days). When it comes she walks
     to the coop, climbs the little ramp and goes in through the pop-hole: she leaves CHICKENS.list, so she is never in two places.
     Inside the room (COOPROOM) she walks to a nest (60% her favourite, 35% another one, 5% the straw on the floor), flutters up into it
     and sits 2-3 minutes with her legs in the straw; then she gets up, the egg is there, and she walks out again.
     An egg's nest, place and colour are chosen when it is laid and saved. While the game is closed the laying goes on by the clock
     (until MAX eggs wait in the coop). Room coordinates = pixels of the room picture (301 x 168). */
  const NESTS = (() => {
    const MAX = 12, PER = 3;
    const RAMP = { x: 804, y: 483 }, HOLE = { x: 807, y: 465, top: 449 };   // the pop-hole of the coop picture, in the world
    const DOOR = { x: 151, y: 186 }, HALL = [151, 150];                      // inside: the doorway at the bottom of the room
    // x, y = the middle of the straw, where an egg lies (its lowest row); w = how far it may lie from the middle; way = the walk to it
    // (v0.80: to the shelf up the little plank and along its ledge, the last point is where she flutters from)
    const LEDGE = (x) => [HALL, [82, 93], [86, 85], [105, 73], [113, 77], [x, 77]];
    const SPOTS = [
      // v0.88: the middle of each pressed hollow of the new picture
      ...[123, 147, 167, 189, 210].map(x => ({ x, y: 67, w: 1, way: LEDGE(x) })),
      { x: 48, y: 85, w: 1, way: [HALL, [71, 99]] }, { x: 41, y: 106, w: 1, way: [HALL, [63, 117]] },     // the crates on the left
      { x: 29, y: 135, w: 2, way: [HALL, [54, 146]] }, { x: 272, y: 135, w: 2, way: [HALL, [247, 146]] }, // the two front crates
      { x: 250, y: 101, w: 3, way: [HALL, [219, 112]] },                                                  // the tire
      { x: 68, y: 85, w: 2, way: [HALL, [78, 97]], floor: true }, { x: 247, y: 86, w: 3, way: [HALL, [224, 94]], floor: true }   // loose straw
    ];
    const rnd = (a, b) => a + Math.random() * (b - a);
    let H = null, eggs = [];            // H[i] = the laying record of hen i; eggs = { s: spot, k: place in it 0..2, dy, tone }

    // ---- the laying hour ----
    const dayOf = (m) => Math.floor(m / CLOCK.DAY);
    function plan(h, day) {
      while (Math.random() > 0.8) day++;
      h.start = day * CLOCK.DAY + rnd(390, 1110);       // v0.80: between 06:30 and 18:30, so a hen is on her way again and again
      h.dur = rnd(120, 180);                            // game minutes = real seconds
    }
    function taken(s, me) { return H.some(o => o !== me && o.spot === s); }
    function pickSpot(h) {
      const room = (s) => eggs.filter(e => e.s === s).length < (SPOTS[s].floor ? 1 : PER) && !taken(s, h);
      const all = SPOTS.map((_, s) => s).filter(room), r = Math.random();
      if (!all.length) return -1;
      const nests = all.filter(s => !SPOTS[s].floor), floor = all.filter(s => SPOTS[s].floor);
      if (r < 0.6 && room(h.fav)) return h.fav;
      if (r >= 0.95 && floor.length) return floor[Math.floor(Math.random() * floor.length)];
      const from = nests.length ? nests : all;
      return from[Math.floor(Math.random() * from.length)];
    }
    function lay(h) {
      if (h.spot < 0) return;
      const free = [0, 1, 2].filter(k => !eggs.some(e => e.s === h.spot && e.k === k));
      if (!free.length) return;
      eggs.forEach(e => { if (e.s === h.spot) delete e.px; });
      eggs.push({ s: h.spot, k: free[0], dy: Math.random() < 0.5 ? 0 : 1, tone: h.tone, j: Math.floor(rnd(0, 100)) });
    }
    const hens = () => CHICKENS.all.filter(c => c.kind === 'hen');
    function fresh() {
      hens().forEach(c => CHICKENS.show(c));
      const now = CLOCK.now(), n = hens().length, favs = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].sort(() => Math.random() - 0.5);
      H = hens().map((c, i) => { const h = { fav: favs[i], tone: i % 2, spot: -1, st: 'out', t: 0 }; plan(h, dayOf(now) + 1); return h; });
      eggs = [];
      for (let i = 0; i < Math.min(3, n); i++) { H[i].spot = pickSpot(H[i]); lay(H[i]); H[i].spot = -1; }   // a few are already there
      if (!CLOCK.isNight(now)) H.forEach((h, i) => { if (i < 2) h.start = now + (i ? rnd(150, 280) : rnd(20, 40)); });
    }
    function serialize() {
      if (!H) return undefined;
      return { e: eggs.map(e => [e.s, e.k, e.dy, e.tone, e.j]),
        h: H.map(h => ({ fav: h.fav, tone: h.tone, start: Math.round(h.start), dur: Math.round(h.dur), spot: h.spot, until: ['base', 'ramp', 'in', 'hop', 'sit'].includes(h.st) ? Math.round(h.until) : 0 })) };
    }
    function restore(d) { fresh(); restoreLaying(d); roostLoad(); }   // v0.109: then who sleeps in the coop
    function restoreLaying(d) {
      if (!d || !Array.isArray(d.h) || !Array.isArray(d.e)) return;
      const now = CLOCK.now();
      eggs = d.e.filter(e => SPOTS[e[0]] && e[1] >= 0 && e[1] < PER).map(e => ({ s: e[0], k: e[1], dy: e[2] ? 1 : 0, tone: e[3] ? 1 : 0, j: isFinite(e[4]) ? e[4] : (e[0] * 37 + e[1] * 13) % 100 }));
      H.forEach((h, i) => {
        const o = d.h[i]; if (!o || !isFinite(o.start) || !isFinite(o.dur)) return;
        h.start = o.start; h.dur = o.dur; h.tone = o.tone ? 1 : 0; h.spot = -1;
        if (SPOTS[o.fav]) h.fav = o.fav;
        if (o.until > 0 && SPOTS[o.spot]) {               // she was in her nest
          h.spot = o.spot;
          if (now < o.until) { seat(h, i, o.until); return; }
          lay(h); h.spot = -1; plan(h, dayOf(h.start) + 1);
        }
        // what she laid while the game was closed
        while (now > h.start + h.dur) {
          if (eggs.length >= MAX) { plan(h, dayOf(now) + 1); break; }
          h.spot = pickSpot(h); lay(h); h.spot = -1; plan(h, dayOf(h.start) + 1);
        }
        if (now >= h.start && !CLOCK.isNight(now)) { h.spot = pickSpot(h); if (h.spot >= 0) seat(h, i, h.start + h.dur); }
      });
    }
    function seat(h, i, until) {       // straight into the nest (loading a save)
      const c = hens()[i]; CHICKENS.hide(c);
      c.x = RAMP.x; c.y = RAMP.y; h.st = 'sit'; h.until = until; h.t = 0; c.rx = SPOTS[h.spot].x; c.ry = SPOTS[h.spot].y; pose(c);
    }
    const end = (S) => S.way[S.way.length - 1];
    function comeIn(h, c) { h.st = 'in'; h.t = 0; h.n = 0; c.rx = DOOR.x; c.ry = DOOR.y; c.alpha = 1; c.mode = 'walk'; c.act = null; }
    // v0.80: the TEST HEN button: a hen goes to lay now (45 s in the nest). If the farmer is in the coop she comes straight in.
    function test() {
      const now = CLOCK.now(), L = hens(), inside = COOPROOM.visible();
      let best = -1, bd = 1e9;
      H.forEach((h, i) => {
        if (h.st !== 'out' || L[i].mode === 'nest' || L[i].roost) return;
        const d = inside ? i : goal(L[i]) ? Math.abs(Math.hypot(L[i].x - RAMP.x, L[i].y - RAMP.y) - 110) + (PEN.inside(L[i].x, L[i].y) ? 0 : 2000) : 1e9;   // not the nearest: one he can watch walking there
        if (d < bd) { bd = d; best = i; }
      });
      if (best < 0) return H.some(h => h.st === 'out') ? 'OPEN THE GATE - THE HENS ARE OUTSIDE' : 'THE HENS ARE ALREADY IN THE COOP';
      const h = H[best], c = L[best];
      h.start = now; h.dur = 45; c.nestWait = 0;
      if (inside) {
        h.spot = pickSpot(h); if (h.spot < 0) return 'THE NESTS ARE FULL OF EGGS';
        CHICKENS.hide(c); c.x = RAMP.x; c.y = RAMP.y; h.until = now + 60; comeIn(h, c);
      } else { CHICKENS.setMode(c, 'idle', 3); c.act = 'look'; c.actT = 0; }   // she lifts her head, looks about, then goes
      return 'A HEN IS GOING TO LAY';
    }
    function pose(c) { c.view = 'side'; c.face = Math.random() < 0.5 ? 'left' : 'right'; c.moving = false; c.mode = 'idle'; c.act = null; c.actT = 0; }

    // ---- on the farm: where a hen on her way to lay should walk next (null = she cannot get in) ----
    function goal(c) {
      if (!PEN.inside(c.x, c.y)) {
        if (!PEN.gateOpen) return null;
        const a = PEN.gateOut(), b = PEN.gateIn();
        return Math.abs(c.x - a.x) < 9 && c.y < a.y + 5 && c.y > b.y - 4 ? b : a;
      }
      const right = COOP.x - COOP.ax + COOP.wallR + 8;
      if (c.x > right && c.y < COOP.y + 6) return { x: right + 8, y: COOP.y + 16 };    // round the corner of the coop
      const left = COOP.x - COOP.ax + COOP.wallL - 8;
      if (c.x < left + 6 && c.y < COOP.y + 2) return { x: Math.min(c.x, left), y: COOP.y + 12 };
      return { x: RAMP.x, y: RAMP.y, end: true };
    }

    // ---- every frame ----
    function step(c, tx, ty, v, dt) {        // in the room / on the ramp: straight on, true when there
      const X = c.rx, Y = c.ry, dx = tx - X, dy = ty - Y, L = Math.hypot(dx, dy), m = v * dt;
      c.moving = true; c.anim += dt * 1000 / (c.mode === 'flee' ? 70 : 125);
      if (L <= m) { c.rx = tx; c.ry = ty; return true; }
      if (Math.abs(dx) > 1) c.face = dx < 0 ? 'left' : 'right';
      CHICKENS.setView(c, dx, dy, c.mode === 'flee');
      c.rx += dx / L * m; c.ry += dy / L * m;
      return false;
    }
    function hop(c, h, x0, y0, x1, y1, dt) {  // a fluttering jump (the run frames flap the wings)
      h.t = Math.min(1, h.t + dt / 0.55); c.mode = 'flee'; c.moving = true; c.anim += dt * 1000 / 60;
      c.face = x1 < x0 ? 'left' : 'right';
      c.rx = x0 + (x1 - x0) * h.t; c.ry = y0 + (y1 - y0) * h.t; c.lift = Math.sin(h.t * Math.PI) * 9;
      if (h.t < 1) return false;
      c.lift = 0; c.mode = 'idle'; h.t = 0; return true;
    }
    function update(dt) {
      if (!H) fresh();
      roost(dt);                                // v0.109
      const now = CLOCK.now(), list = hens();
      for (let i = 0; i < H.length; i++) {
        const h = H[i], c = list[i], S = SPOTS[h.spot];
        if (h.st === 'out') {
          if (c.roost) continue;                                              // v0.109: asleep in the coop (or on the way in / out)
          if (now < h.start) { if (c.mode === 'nest') CHICKENS.setMode(c, 'idle', 1); continue; }
          if (CLOCK.isNight(now)) {                                          // she could not get in until the night
            plan(h, dayOf(now - 360) + 1); if (c.mode === 'nest') CHICKENS.setMode(c, 'idle', 1);
            continue;
          }
          c.nestWait = Math.max(0, (c.nestWait || 0) - dt);
          if (c.mode === 'nest') {
            if (Math.hypot(c.x - RAMP.x, c.y - RAMP.y) < 2.5) {
              h.spot = pickSpot(h);
              if (h.spot < 0) { plan(h, dayOf(now) + 1); CHICKENS.setMode(c, 'idle', 1); continue; }
              CHICKENS.hide(c); h.st = 'base'; h.t = 0; h.until = now + h.dur + 20;
              c.rx = c.x; c.ry = c.y; c.mode = 'idle'; c.act = 'look'; c.actT = 0; c.moving = false; c.alpha = 1; c.view = 'side'; c.x = RAMP.x; c.y = RAMP.y;
            }
          } else if ((c.mode === 'idle' && !c.act || ['walk', 'watch', 'alert'].includes(c.mode)) && !c.nestWait && goal(c)) CHICKENS.setMode(c, 'nest', 0);
        } else if (h.st === 'base') {
          h.t += dt; c.actT += dt * 1000 / 110; const clip = PIXEL_ATLAS.sprites.hen_look; if (clip && c.actT >= clip.length) { c.act = null; c.actT = 0; }
          if (h.t > 1.2) { h.st = 'ramp'; h.t = 0; c.act = null; c.mode = 'walk'; }
        } else if (h.st === 'ramp') {
          if (h.t === 0) { if (step(c, HOLE.x, HOLE.y, 10, dt)) h.t = 0.001; c.view = 'back'; }
          else { h.t += dt; c.ry = Math.max(HOLE.y - 2, c.ry - dt * 5); c.anim += dt * 8; c.alpha = Math.max(0, 1 - h.t / 0.7); if (c.alpha <= 0) comeIn(h, c); }
        } else if (h.st === 'in') {
          if (step(c, S.way[h.n][0], S.way[h.n][1], 22, dt) && ++h.n >= S.way.length) { h.st = 'hop'; h.t = 0; const e = end(S); CHICKENS.setView(c, S.x - e[0] || 0.01, S.y - e[1], true); }
        } else if (h.st === 'hop') {
          const e = end(S); if (hop(c, h, e[0], e[1], S.x, S.y, dt)) { h.st = 'sit'; pose(c); }
        } else if (h.st === 'sit') {
          if (c.act) { c.actT += dt * 1000 / 95; const clip = PIXEL_ATLAS.sprites.hen_look; if (!clip || c.actT >= clip.length) c.act = null; }
          else if (Math.random() < dt * 0.3) { c.act = 'look'; c.actT = 0; }
          if (now >= h.until && !c.act) { h.st = 'up'; h.t = 0; lay(h); }
        } else if (h.st === 'up') {          // she stands up: the egg is there
          h.t += dt;
          if (h.t > 1.3) { h.st = 'down'; h.t = 0; h.n = S.way.length - 2; const e = end(S); CHICKENS.setView(c, e[0] - S.x || 0.01, e[1] - S.y, true); }
        } else if (h.st === 'down') {
          const e = end(S); if (hop(c, h, S.x, S.y, e[0], e[1], dt)) h.st = 'leave';
        } else if (h.st === 'leave') {
          const w = h.n >= 0 ? S.way[h.n] : [DOOR.x, DOOR.y];
          if (step(c, w[0], w[1], 22, dt) && h.n-- < 0) {
            if (CHICKENS.homeTime(c)) { h.st = 'out'; h.spot = -1; plan(h, dayOf(now) + 1); bedIn(c); }   // v0.109: laid at bedtime: she stays in and goes to sleep
            else { h.st = 'peek'; h.t = 0; c.rx = HOLE.x; c.ry = HOLE.y; c.alpha = 0; c.view = 'front'; c.moving = false; c.mode = 'idle'; c.act = 'look'; c.actT = 0; }
          }
        } else if (h.st === 'peek') {         // her head comes out of the dark, she looks round
          h.t += dt; c.alpha = Math.min(1, h.t / 0.6); c.actT += dt * 1000 / 95;
          if (h.t > 1.5) { h.st = 'rampout'; h.t = 0; c.act = null; c.mode = 'walk'; c.alpha = 1; }
        } else if (h.st === 'rampout') {
          if (step(c, RAMP.x, RAMP.y, 12, dt)) { h.st = 'flap'; h.t = 0; }
          c.view = 'front';
        } else if (h.st === 'flap') {         // pleased with herself: a flap of the wings
          h.t += dt; c.mode = 'flee'; c.moving = true; c.view = 'front'; c.anim += dt * 1000 / 75;
          if (h.t > 0.9) {
            c.x = RAMP.x; c.y = RAMP.y; h.st = 'out'; h.spot = -1; plan(h, dayOf(now) + 1);
            CHICKENS.show(c); CHICKENS.setMode(c, 'idle', 0.6); c.moving = false;
          }
        }
      }
    }

    // ---- v0.109: bedtime. At dusk every bird walks home (CHICKENS 'home'), climbs the ramp and goes in through the pop-hole,
    // one at a time; inside it walks to its place on the floor in front of the nest boxes and sits down for the night
    // (the rooster a little apart, on the right). At dawn they get up and come out one by one, the rooster first, with a shake of the wings.
    const BEDS = [[118, 101], [137, 106], [156, 100], [175, 106], [194, 101], [127, 118], [185, 118]], ROOSTER_BED = [199, 122];   // (off the farmer's way in)
    const RAMPING = ['base', 'ramp', 'peek', 'rampout', 'flap'];
    function bedOf(c) {
      if (c.kind === 'rooster') return ROOSTER_BED;
      const used = CHICKENS.all.filter(o => o !== c && o.roost && o.bed).map(o => o.bed);
      return BEDS.find(b => !used.includes(b)) || BEDS[0];
    }
    function rampBusy(me) {                  // someone is on the ramp (one that is already slipping into the hole no longer counts)
      const busy = (st, t) => RAMPING.includes(st) && !(st === 'ramp' && t > 0.3);
      return (H || []).some(h => busy(h.st, h.t)) || CHICKENS.all.some(o => o !== me && busy(o.roost, o.rt));
    }
    function roostIn(c) {                    // at the foot of the ramp (false = the ramp is busy: wait)
      if (rampBusy(c)) return false;
      CHICKENS.hide(c); c.gx = undefined;
      c.roost = 'base'; c.rt = 0; c.rx = c.x; c.ry = c.y; c.x = RAMP.x; c.y = RAMP.y;
      c.mode = 'idle'; c.act = 'look'; c.actT = 0; c.moving = false; c.alpha = 1; c.view = 'side'; c.lift = 0; c.sit = 0;
      return true;
    }
    function bedIn(c) { c.roost = 'in'; c.n = 0; c.rt = 0; c.bed = bedOf(c); c.mode = 'walk'; c.alpha = 1; c.sit = 0; }   // inside, at the doorway
    function roost(dt) {
      const L = CHICKENS.all;
      for (let i = 0; i < L.length; i++) {
        const c = L[i], st = c.roost; if (!st) continue;
        const look = PIXEL_ATLAS.sprites[c.kind + '_look'];
        const lookOn = (ms) => { if (c.act) { c.actT += dt * 1000 / ms; if (!look || c.actT >= look.length) c.act = null; } };
        if (st === 'base') {                 // a look round at the foot of the ramp
          c.rt += dt; lookOn(110);
          if (c.rt > 0.8) { c.roost = 'ramp'; c.rt = 0; c.act = null; c.mode = 'walk'; }
        } else if (st === 'ramp') {          // up the ramp and into the dark of the pop-hole
          if (c.rt === 0) { if (step(c, HOLE.x, HOLE.y, 10, dt)) c.rt = 0.001; c.view = 'back'; }
          else { c.rt += dt; c.ry = Math.max(HOLE.y - 2, c.ry - dt * 5); c.anim += dt * 8; c.alpha = Math.max(0, 1 - c.rt / 0.7); if (c.alpha <= 0) { c.rx = DOOR.x; c.ry = DOOR.y; bedIn(c); } }
        } else if (st === 'in') {            // in the room: up from the doorway to its place
          const w = c.n ? c.bed : HALL;
          if (step(c, w[0], w[1], 20, dt) && ++c.n >= 2) { c.roost = 'sleep'; c.rt = 0; pose(c); c.face = c.rx < 151 ? 'right' : 'left'; }
        } else if (st === 'sleep') {         // sits down; now and then a sleepy look round
          c.sit = Math.min(1, (c.sit || 0) + dt / 0.7);
          if (c.act) lookOn(140); else if (Math.random() < dt * 0.04) { c.act = 'look'; c.actT = 0; }
          if (!CHICKENS.homeTime(c) && !c.act && !L.some(o => o.roost === 'wake' || o.roost === 'leave') && !rampBusy(c)) { c.roost = 'wake'; c.rt = 0; }
        } else if (st === 'wake') {          // dawn: it stands up
          c.sit = Math.max(0, c.sit - dt / 0.5);
          if (c.sit <= 0) { c.roost = 'leave'; c.n = 0; c.mode = 'walk'; }
        } else if (st === 'leave') {         // to the doorway, then its head comes out of the pop-hole
          const w = c.n ? [DOOR.x, DOOR.y] : HALL;
          if (step(c, w[0], w[1], 22, dt) && ++c.n >= 2) { c.roost = 'peek'; c.rt = 0; c.rx = HOLE.x; c.ry = HOLE.y; c.alpha = 0; c.view = 'front'; c.moving = false; c.mode = 'idle'; c.act = 'look'; c.actT = 0; }
        } else if (st === 'peek') {
          c.rt += dt; c.alpha = Math.min(1, c.rt / 0.6); if (c.act) c.actT += dt * 1000 / 95;
          if (c.rt > 1.3) { c.roost = 'rampout'; c.rt = 0; c.act = null; c.mode = 'walk'; c.alpha = 1; }
        } else if (st === 'rampout') {
          if (step(c, RAMP.x, RAMP.y, 12, dt)) { c.roost = 'flap'; c.rt = 0; }
          c.view = 'front';
        } else if (st === 'flap') {          // out in the morning air: a shake of the wings
          if (c.rt === 0 && c.kind === 'rooster') AMBIENCE.play('rooster_crow', RAMP.x, RAMP.y, 0.9, 30, 560);   // v0.110: and the rooster crows
          c.rt += dt; c.mode = 'flee'; c.moving = true; c.view = 'front'; c.anim += dt * 1000 / 75;
          if (c.rt > 0.8) { c.x = RAMP.x; c.y = RAMP.y; c.roost = null; c.sit = 0; CHICKENS.show(c); CHICKENS.setMode(c, 'idle', rnd(0.6, 1.4)); c.moving = false; }
        }
      }
    }
    function roostLoad() {                   // after loading a save: who is asleep in the coop now
      const m = CLOCK.minuteOfDay(), L = hens();
      CHICKENS.all.forEach(c => {
        const was = c._r; delete c._r; c.roost = null; c.sit = 0;
        const k = L.indexOf(c); if (k >= 0 && H[k].st !== 'out') return;      // she is in her nest
        if (!CHICKENS.homeTime(c)) { if (was) CHICKENS.show(c); return; }      // the morning came while the game was shut: it is out
        const late = m >= c.homeAt + 40 || m < c.wakeAt;                        // deep in the night: no walk home to wait for
        if (was || (late && (PEN.inside(c.x, c.y) || PEN.gateOpen))) {
          CHICKENS.hide(c); c.bed = bedOf(c); c.rx = c.bed[0]; c.ry = c.bed[1]; c.x = RAMP.x; c.y = RAMP.y;
          pose(c); c.face = c.rx < 151 ? 'right' : 'left'; c.roost = 'sleep'; c.sit = 1; c.alpha = 1;
        }
      });
    }

    // ---- drawing ----
    function blit(g, spr, x, y, flip) {
      const ax = spr._ax, ay = spr._ay;
      if (!flip) { g.drawImage(spr, x - ax, y - ay); return; }
      g.save(); g.translate(x, y); g.scale(-1, 1); g.drawImage(spr, -ax, -ay); g.restore();
    }
    const onRamp = (h) => ['base', 'ramp', 'peek', 'rampout', 'flap'].includes(h.st);
    function pushDraw(dl) {
      if (H) H.forEach((h, i) => { if (onRamp(h)) dl.push({ type: 'nesthen', c: hens()[i], sortY: COOP.y + 3 }); });
      CHICKENS.all.forEach(c => { if (RAMPING.includes(c.roost)) dl.push({ type: 'nesthen', c, sortY: COOP.y + 3 }); });   // v0.109: going to bed / getting up
    }
    function drawRamp(g, c, cx, cy) {       // up / down the ramp; inside the hole she is cut by its hatch and swallowed by the dark
      const spr = CHICKENS.sprite(c); if (!spr) return;
      const x = Math.round(c.rx - cx), y = Math.round(c.ry - cy);
      g.save(); g.beginPath(); g.rect(x - 30, Math.round(HOLE.top - cy), 60, 80); g.clip();
      if (c.ry > RAMP.y - 3) { g.fillStyle = 'rgba(20, 30, 15, 0.22)'; g.fillRect(x - 6, y - 1, 12, 2); g.fillRect(x - 4, y - 2, 8, 4); }
      g.globalAlpha = c.alpha === undefined ? 1 : c.alpha;
      blit(g, spr, x, y, c.face === 'right' && !spr._noFlip);
      g.restore();
    }
    // the eggs: the colours of Gemini's two eggs at the game's pixel size. v0.80: they LIE on their side in a hollow of the straw
    // (pointing right or left), always in the middle of the nest, with a few straws across their lower edge
    const EGG = [
      ['.oooo..', 'ohhmmo.', 'ohhmmmo', 'ohmmmso', 'ommsso.', '.oooo..'],
      ['..oooo.', '.ohhmmo', 'ohhmmmo', 'ohmmmso', '.ommsso', '..oooo.']
    ];
    const TONE = [{ o: '#63402f', h: '#fffbee', m: '#fbe7c8', s: '#e5b088' }, { o: '#5a2d22', h: '#ffd3a5', m: '#f0a976', s: '#cf7550' }];
    const eggSpr = {}, straw = [];
    function eggSprite(t, p) {
      const key = t + '_' + p;
      if (!eggSpr[key]) {
        const E = EGG[p], c = document.createElement('canvas'); c.width = E[0].length; c.height = E.length; const g = c.getContext('2d');
        E.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (r[x] !== '.') { g.fillStyle = TONE[t][r[x]]; g.fillRect(x, y, 1, 1); } });
        eggSpr[key] = c;
      }
      return eggSpr[key];
    }
    // one, two or three eggs of a nest: places around its middle (left edge of the lying egg, lowest row)
    const CLUTCH = [[], [[0, 0]], [[-3, 0], [4, 0]], [[0, -3], [-4, 0], [3, 0]]];
    function drawClutch(g, ox, oy, s, mine) {
      const S = SPOTS[s], n = Math.min(3, mine.length), a = mine[0].j;
      const bx = ox + S.x + (mine[0].px !== undefined || n > 1 && !(S.floor && n < 3) ? 0 : (a % (2 * S.w + 1)) - S.w), by = oy + S.y;      // the first egg's own place, never far from the middle
      const at = n === 1 && mine[0].px !== undefined ? [[mine[0].px, 0]] : CLUTCH[n], x0 = Math.min(...at.map(q => q[0])) - 3, x1 = Math.max(...at.map(q => q[0])) + 3;
      if (S.floor) {                                    // loose straw on the floor has no hollow of its own: shade under them
        g.fillStyle = 'rgba(74, 34, 16, 0.42)'; g.fillRect(bx + x0 - 1, by - 2, x1 - x0 + 2, 3); g.fillRect(bx + x0, by - 4, x1 - x0, 2);
        g.fillStyle = 'rgba(74, 34, 16, 0.25)'; g.fillRect(bx + x0 - 2, by - 1, x1 - x0 + 4, 2); g.fillRect(bx + x0 + 1, by + 1, x1 - x0 - 2, 1);
      } else {                                          // v0.88: the picture's hollow is the shade; only the dark line where each egg touches it
        g.fillStyle = 'rgba(52, 22, 14, 0.45)';
        at.forEach(q => g.fillRect(bx + q[0] - 4, by + q[1] - 2, 9, 2));
      }
      at.forEach((q, i) => {
        const e = mine[i], sp = eggSprite(e.tone, e.j % 2);
        g.drawImage(sp, bx + q[0] - 3, by + q[1] - sp.height + 1);
      });
      if (!S.floor) g.drawImage(strawOf(s, 0), ox + S.x - 17, by);   // v0.88: the low front edge of the straw stands before them
      // a few straws over the lower edge
      const st = ['#ffbe5c', '#e09a40', '#ffb04a'];
      for (let x = x0 - 1 + a % 2, k = a; x <= x1; x += 3 + (k % 3), k += 7) {
        g.fillStyle = st[k % 3]; const d = k % 3 === 0 ? -1 : 1;
        g.fillRect(bx + x, by, 1, 1); if (k % 2) g.fillRect(bx + x + d, by - 1, 1, 1);
      }
    }
    // the straw of a nest from row `dy` (from its egg line) down: drawn again over the eggs and the sitting hen, so they lie IN it
    function strawOf(s, dy) {
      const key = s * 10 + dy + 5;
      if (straw[key] === undefined) {
        const room = PIXEL_ATLAS.sprites.coop_room, S = SPOTS[s], w = 34, h = 10 - dy;
        const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
        g.drawImage(room, -(S.x - 17), -(S.y + dy));
        const im = g.getImageData(0, 0, w, h), d = im.data;
        for (let i = 0; i < d.length; i += 4) if (!(d[i] > 165 && d[i + 1] > 100 && d[i + 2] < 120 && d[i] - d[i + 2] > 85)) d[i + 3] = 0;
        g.putImageData(im, 0, 0); straw[key] = c;
      }
      return straw[key];
    }
    function drawRoom(g, ox, oy, ry, front) {   // front = false: everything behind the farmer, true: hens walking nearer than him
      if (!H) return;
      const L = hens();
      if (!front) {
        for (let s = 0; s < SPOTS.length; s++) {
          const mine = eggs.filter(e => e.s === s);
          if (mine.length) drawClutch(g, ox, oy, s, mine);
        }
        H.forEach((h, i) => {
          if (h.st !== 'sit' && h.st !== 'up') return;
          const c = L[i], S = SPOTS[h.spot], spr = CHICKENS.sprite(c); if (!spr) return;
          const up = h.st === 'up' ? Math.min(4, Math.round(h.t * 12)) : 0;
          g.save(); g.beginPath(); g.rect(ox + S.x - 20, oy + S.y - 39, 40, 40); g.clip();      // her legs are in the straw
          blit(g, spr, ox + S.x, oy + S.y + 5 - up, c.face === 'right'); g.restore();
          g.drawImage(strawOf(h.spot, -1), ox + S.x - 17, oy + S.y - 1);
        });
      }
      H.forEach((h, i) => {
        if (!['in', 'hop', 'down', 'leave'].includes(h.st)) return;
        const c = L[i], spr = CHICKENS.sprite(c); if (!spr || (c.ry > ry) !== front) return;
        const x = ox + Math.round(c.rx), y = oy + Math.round(c.ry);
        g.save(); g.beginPath(); g.rect(ox, oy, 301, 168); g.clip();
        g.fillStyle = 'rgba(20, 12, 6, 0.26)'; g.fillRect(x - 6, y - 1, 12, 2); g.fillRect(x - 4, y - 2, 8, 4);
        blit(g, spr, x, y - Math.round(c.lift || 0), c.face === 'right' && !spr._noFlip);
        g.restore();
      });
      CHICKENS.all.forEach(c => {            // v0.109: the flock asleep on the floor (sitting: the legs sink out of sight)
        if (!['in', 'sleep', 'wake', 'leave'].includes(c.roost)) return;
        const spr = CHICKENS.sprite(c); if (!spr || (c.ry > ry) !== front) return;
        const x = ox + Math.round(c.rx), y = oy + Math.round(c.ry), s = Math.round((c.sit || 0) * 4);
        g.save(); g.beginPath(); g.rect(ox, oy, 301, 168); g.clip();
        g.fillStyle = 'rgba(20, 12, 6, 0.26)'; g.fillRect(x - 7, y - 1, 14, 2); g.fillRect(x - 5, y - 2, 10, 4);
        g.beginPath(); g.rect(x - 30, y - 50, 60, 51); g.clip();
        blit(g, spr, x, y + s, c.face === 'right' && !spr._noFlip);
        g.restore();
      });
    }
    // v0.89: the farmer collects. A nest with a hen in it (or just getting in / out) is left alone
    const hasHen = (s) => !!H && H.some(h => h.spot === s && ['hop', 'sit', 'up', 'down'].includes(h.st));
    const ripe = (s) => hasHen(s) ? 0 : eggs.filter(e => e.s === s).length;
    function take(s) {   // the nearest egg to his hand; the others stay exactly where they lie
      const mine = eggs.filter(e => e.s === s); if (!mine.length) return -1;
      const e = mine[mine.length === 2 ? 1 : 0], rest = mine.filter(o => o !== e);
      rest.forEach(o => { delete o.px; }); if (mine.length === 2) rest[0].px = -3;
      eggs.splice(eggs.indexOf(e), 1);
      return e.tone;
    }
    return { update, goal, serialize, restore, pushDraw, drawRamp, drawRoom, state: () => ({ H, eggs }), SPOTS, test, ripe, take, TONE, roostIn };
  })();


  /* ===========================================================================
     SECTION 6: PARTICLES — DUST, LEAVES, BUTTERFLIES, POLLEN & FIREFLIES
     =========================================================================== */
  // v0.38: WHEAT FIELDS - the farm's dedicated wheat land south of the yard: 8 plots (4 x 2) separated by grass paths.
  // Each plot has its own sowing time and grows one stage per game day (24 real minutes, the TIME button skips 3h):
  //   -1 plowed, 0 sown, 1 sprouts, 2 tillering, 3 jointing (stems + leaves), 4 heading (green ears), 5 ripening, 6 ripe.
  // Every clump (5-7 stalks / leaves from one root) is a little pixel sprite drawn here in code, cached per
  // stage / variant / bend (-8..+8) / gust-lit, so moving costs one drawImage. Rows are Y-sorted props: tall wheat in
  // front of the farmer / horse / chickens hides their lower body. Each clump is a spring: wind + gust waves sway it,
  // bodies push it aside (young plants barely move), then it springs back.
  const WHEAT = (() => {
    const PW = 70, PH = 52, GX = 12, GY = 18;   // plots and the grass paths between them
    const AREA = { x0: 452, y0: 714, x1: 452 + 4 * PW + 3 * GX, y1: 714 + 2 * PH + GY };
    const plots = [];
    for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) {
      const x0 = AREA.x0 + c * (PW + GX), y0 = AREA.y0 + r * (PH + GY);
      plots.push({ x0, y0, x1: x0 + PW, y1: y0 + PH, sown: undefined, stage: -1 });
    }
    const STAGE_MIN = 1440;                         // one game day per stage
    const FLEX = { 1: 0.12, 2: 0.4, 3: 0.7, 4: 1, 5: 1, 6: 1 };
    const VARIANTS = 10, SW = 34, AX = 16, SH = 27, ROW_GAP = 6, BMAX = 8;

    const RIPE = { ol: '#6a4718', sd: '#8a6220', st: '#ad832d', sl: '#cca241', lf: '#a9853a', lf2: '#c9a24a',
      es: '#b0711a', em: '#d99a2c', el: '#f0c24e', eh: '#fcdf86', aw: '#f4d98a', core: '#4e3816' };
    const RIPENING = { ol: '#5b5418', sd: '#7c7a2a', st: '#9c973a', sl: '#bbb24e', lf: '#8e9a3c', lf2: '#aab04a',
      es: '#a3841f', em: '#c9ad3b', el: '#e2cb58', eh: '#f2e086', aw: '#ebe0a0', core: '#3f3a14' };
    const HEADING = { ol: '#2a5021', sd: '#3a722d', st: '#478a36', sl: '#5a9d41', lf: '#437f33', lf2: '#5e9f44',
      es: '#4b8131', em: '#68a243', el: '#86bb55', eh: '#a8d273', aw: '#b6d68c', core: '#213d1a' };
    const GREEN = { d: '#2f6a2a', m: '#4c933a', l: '#6fb94c', t: '#92d562', core: '#24461e' };

    let defs = null, soil = null, seeds = null;
    const cache = new Map();
    const rows = [];
    let rustleCd = 0, gustT = 0;

    function mkRnd(seed) { return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; }
    function lighten(hex, k) {
      const n = parseInt(hex.slice(1), 16);
      const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
      const m = (c, t) => Math.round(c + (t - c) * k);
      return `rgb(${m(r, 255)},${m(g, 240)},${m(b, 185)})`;
    }

    // one clump = 5-7 tillers fanning out of one root, like a real wheat plant
    function makeDefs() {
      const rnd = mkRnd(777), out = [];
      for (let v = 0; v < VARIANTS; v++) {
        const n = 5 + Math.floor(rnd() * 3), st = [];
        for (let i = 0; i < n; i++) {
          const f = i / (n - 1) - 0.5;
          st.push({ fan: Math.round(f * 9 + (rnd() - 0.5) * 2), hf: rnd(), af: Math.abs(f),
            e: 5 + Math.floor(rnd() * 2), awn: rnd() < 0.6, leaf: rnd() < 0.45 ? (rnd() < 0.5 ? -1 : 1) : 0, g: rnd() });
        }
        st.sort((a, b) => Math.abs(b.fan) - Math.abs(a.fan));   // outer stalks first, middle ones on top
        out.push(st);
      }
      return out;
    }

    function drawPlant(g, stage, def, bend, lit) {
      const base = SH - 2;
      const px = (x, y, c) => { g.fillStyle = c; g.fillRect(x, y, 1, 1); };
      const L = (c) => lit ? lighten(c, 0.2) : c;
      if (stage === 1) {            // sprouts: 2-3 tiny shoots in the furrow
        for (let i = 0; i < 3; i++) {
          const s = def[def.length - 1 - i], h = 2 + (s.hf > 0.45 ? 1 : 0) + (i === 0 ? 1 : 0);
          const x0 = AX + Math.round(s.fan * 0.25);
          for (let k = 0; k < h; k++) px(x0 + (k === h - 1 && bend > 1 ? 1 : (k === h - 1 && bend < -1 ? -1 : 0)), base - k, k === h - 1 ? GREEN.t : (k === 0 ? GREEN.m : GREEN.l));
        }
        return;
      }
      if (stage === 2 || stage === 3) {   // tillering: a rosette of leaf blades / jointing: stems + leaves
        px(AX, base, GREEN.core); px(AX - 1, base, GREEN.core); px(AX + 1, base, GREEN.core);
        for (const s of def) {
          const h = stage === 2 ? 5 + Math.round(s.hf * 3) - Math.round(s.af * 2) : 8 + Math.round(s.hf * 3) - Math.round(s.af * 3);
          const xAt = (k) => AX + Math.round(s.fan * (stage === 2 ? 1.1 : 0.8) * Math.pow(k / h, 1.15) + bend * Math.pow(k / h, 1.6));
          for (let k = 0; k <= h; k++) px(xAt(k), base - k, k < h * 0.35 ? GREEN.d : (k < h * 0.75 ? GREEN.m : GREEN.l));
          const tip = xAt(h), dir = s.fan === 0 ? (s.g < 0.5 ? -1 : 1) : Math.sign(s.fan);
          px(tip + dir, base - h, L(GREEN.t));                       // blade tip curling outward
          if (s.af > 0.3) px(tip + 2 * dir, base - h + 1, L(GREEN.l));  // outer blades droop
        }
        if (stage === 3) {               // 2-3 upright stems with a flag leaf above the rosette
          for (let i = 0; i < 3; i++) {
            const s = def[def.length - 1 - i], h = 12 + Math.round(s.hf * 3);
            const xAt = (k) => AX + Math.round(s.fan * 0.35 * (k / h) + bend * Math.pow(k / h, 1.7));
            for (let k = 0; k <= h; k++) px(xAt(k), base - k, k < h * 0.5 ? GREEN.m : GREEN.l);
            const d = i % 2 ? 1 : -1, nk = Math.round(h * 0.6);
            px(xAt(nk) + d, base - nk, GREEN.l); px(xAt(nk) + 2 * d, base - nk, GREEN.l); px(xAt(nk) + 3 * d, base - nk + 1, GREEN.m);
            px(xAt(h), base - h - 1, L(GREEN.t));
          }
        }
        return;
      }
      // heading / ripening / ripe: tall stalks with ears; ripe ears are heavy and nod
      const P0 = stage === 4 ? HEADING : (stage === 5 ? RIPENING : RIPE);
      px(AX - 2, base, P0.core); px(AX + 2, base, P0.core); g.fillStyle = P0.core; g.fillRect(AX - 1, base - 1, 3, 2);
      for (const s of def) {
        const P = (stage === 5 && s.g < 0.3) ? HEADING : P0;   // some tillers of a ripening plant are still green
        const h0 = 16 + Math.floor(s.hf * 5) - Math.round(s.af * 3) - (stage === 4 ? 1 : 0);
        const drop = Math.round(bend * bend / (h0 * 1.1));
        const top = h0 - drop, nod = stage === 6 ? (s.fan >= 0 ? 1 : -1) : 0;
        const xAt = (k) => AX + Math.round(s.fan * Math.pow(k / top, 1.3) + bend * Math.pow(k / top, 1.7));
        const stemTop = top - s.e;
        for (let k = 0; k <= stemTop; k++) px(xAt(k), base - k, k < stemTop * 0.4 ? P.sd : (k < stemTop * 0.8 ? P.st : P.sl));
        if (s.leaf) {
          const lk = Math.max(3, Math.round(stemTop * 0.5)), lx = xAt(lk), ly = base - lk, d = s.leaf;
          px(lx + d, ly, P.lf2); px(lx + 2 * d, ly, P.lf); px(lx + 3 * d, ly + 1, P.lf); px(lx + 4 * d, ly + 2, P.sd);
        }
        for (let j = 0; j < s.e; j++) {   // ear: 2px braided spike, light left / shaded right, dark outline right
          const k = stemTop + 1 + j, x = xAt(k) + Math.round(nod * j / s.e), y = base - k;
          if (j === s.e - 1) { px(x, y, L(P.eh)); px(x + 1, y, P.ol); break; }
          const odd = j % 2 === 1;
          px(x, y, L(odd ? P.em : P.el));
          px(x + 1, y, L(odd ? P.es : P.em));
          if (j === s.e - 2) px(x, y, L(P.eh));
          px(x + 2, y, P.ol);
          if (!odd && j > 0) px(x - 1, y, L(P.em));
        }
        px(xAt(stemTop + 1) + 1, base - stemTop, P.ol);
        if (s.awn) {
          const tx = xAt(top) + nod, ty = base - top, lean = bend > 2 ? 1 : (bend < -2 ? -1 : 0);
          px(tx + lean, ty - 1, L(P.aw)); px(tx + lean + (s.fan < 0 ? -1 : 1), ty - 2, L(P.aw));
        }
      }
    }

    function sprite(stage, v, b, lit) {
      const key = ((stage * VARIANTS + v) * 17 + b + BMAX) * 2 + (lit ? 1 : 0);
      let c = cache.get(key);
      if (!c) {
        c = document.createElement('canvas'); c.width = SW; c.height = SH;
        drawPlant(c.getContext('2d'), stage, defs[v], b, lit);
        cache.set(key, c);
      }
      return c;
    }

    function build() {
      defs = makeDefs();
      // plowed soil: a ridge under every plant row, dark furrows between, ragged edges (same for every plot)
      const w = PW + 4, h = PH + 9, top = 6;
      soil = document.createElement('canvas'); soil.width = w; soil.height = h;
      seeds = document.createElement('canvas'); seeds.width = w; seeds.height = h;
      const g = soil.getContext('2d'), sg = seeds.getContext('2d');
      const rnd = mkRnd(4242);
      const shade = ['#93704a', '#7d5b3c', '#6b4c31', '#5a3d26', '#5a3d26', '#6b4c31'];   // offset from a row line: -1, 0, +1..+4
      for (let y = 0; y < h; y++) {
        const cut = (y < 2 || y > h - 3) ? 2 + Math.floor(rnd() * 2) : Math.floor(rnd() * 2);
        const o = (((y - top + 1) % ROW_GAP) + ROW_GAP) % ROW_GAP;
        for (let x = cut; x < w - cut; x++) {
          const r = rnd();
          g.fillStyle = r < 0.1 ? '#8c6643' : (r < 0.17 ? '#523823' : shade[o]);
          g.fillRect(x, y, 1, 1);
          if (o === 1 && x > 3 && x < w - 4 && rnd() < 0.22) { sg.fillStyle = rnd() < 0.5 ? '#e0cc90' : '#c9ad6a'; sg.fillRect(x, y, 1, 1); }
        }
      }
    }

    function generate(props) {
      rows.length = 0;
      const rnd = mkRnd(9137);
      for (const p of plots) {
        for (let y = p.y0, r = 0; y <= p.y1; y += ROW_GAP, r++) {
          const row = { type: 'wheatrow', plot: p, stalks: [], x: p.x0 - AX - 4, y: y - SH, w: PW + SW + 8, h: SH + 2, sortY: y };
          let x = p.x0 + 2 + (r % 2) * 3.5 + rnd() * 2;
          const xEnd = p.x1 - 2 - rnd() * 2;
          while (x <= xEnd) {
            row.stalks.push({ x: Math.round(x), y, v: Math.floor(rnd() * VARIANTS), b: 0, bv: 0, lit: false });
            x += 6.2 + rnd() * 1.6;
          }
          rows.push(row);
          props.push(row);
        }
      }
    }

    // a new farm: the 8 plots show the whole cycle, plowed .. ripe, and keep growing from there
    function ensureSown() {
      if (plots[0].sown !== undefined) return;
      const now = CLOCK.now();
      plots.forEach((p, i) => { p.sown = i === 0 ? null : now - (i - 1) * STAGE_MIN - 60; });
    }
    function refreshStages() {
      ensureSown();
      const now = CLOCK.now();
      for (const p of plots) p.stage = p.sown === null ? -1 : Math.min(6, Math.max(0, Math.floor((now - p.sown) / STAGE_MIN)));
    }
    function serialize() { ensureSown(); return plots.map(p => p.sown === null ? null : Math.round(p.sown)); }
    function restore(arr) {
      if (!Array.isArray(arr) || arr.length !== plots.length) return;
      arr.forEach((v, i) => { plots[i].sown = (v === null || !isFinite(v)) ? null : v; });
    }

    function inside(x, y) { return x > AREA.x0 - 3 && x < AREA.x1 + 3 && y > AREA.y0 - 4 && y < AREA.y1 + 4; }
    function plotAt(x, y) { return plots.find(p => x > p.x0 - 2 && x < p.x1 + 2 && y > p.y0 - 3 && y < p.y1 + 3) || null; }

    function update(dt, time, bodies) {
      if (!rows.length) return;
      refreshStages();
      gustT += dt;
      const A = AREA, span = A.x1 - A.x0 + 260;
      const gx = A.x0 - 130 + (gustT * 52) % span;   // a gust front sweeps the fields every ~11s
      const near = bodies.filter(o => o.x + o.r > A.x0 - 4 && o.x - o.r < A.x1 + 4 && o.y + o.r > A.y0 - 6 && o.y - o.r < A.y1 + 6);
      const k = Math.min(dt, 0.05);
      for (const row of rows) {
        const st0 = row.plot.stage;
        if (st0 < 1) continue;
        const flex = FLEX[st0], y = row.sortY;
        for (const st of row.stalks) {
          const gd = (st.x + (y - A.y0) * 0.45 - gx) / 26;
          const gust = 2.6 * Math.exp(-gd * gd);
          let target = (0.8 * Math.sin(time * 1.7 + st.x * 0.06 + y * 0.03) + 0.45 * Math.sin(time * 0.83 + st.x * 0.021) + gust) * (0.3 + 0.7 * flex);
          for (const o of near) {
            const dx = st.x - o.x, dy = (y - o.y) * 1.7;
            const d = Math.hypot(dx, dy);
            if (d < o.r) {
              const dir = dx > 0.6 ? 1 : (dx < -0.6 ? -1 : (st.x % 2 ? 1 : -1));
              target += dir * o.s * (1 - d / o.r) * 1.5 * flex;
            }
          }
          if (target > BMAX) target = BMAX; else if (target < -BMAX) target = -BMAX;
          st.bv += ((target - st.b) * 70 - st.bv * 7) * k;
          st.b += st.bv * k;
          if (st.b > BMAX) st.b = BMAX; else if (st.b < -BMAX) st.b = -BMAX;
          st.lit = st0 >= 2 && gust > 1.1;
        }
      }
      // rustle when someone moves through plants that are tall enough; ripe wheat sheds chaff
      if (rustleCd > 0) rustleCd -= dt;
      const mover = near.find(o => o.moving && o.loud);
      const pl = mover && plotAt(mover.x, mover.y);
      if (pl && pl.stage >= 3 && rustleCd <= 0) {
        rustleCd = mover.fast ? 0.2 : 0.34;
        AUDIO.playGrassRustle();
        if (pl.stage >= 5) PARTICLES.spawnChaff(mover.x, mover.y - 12);
        else PARTICLES.spawnLeafRustle(mover.x, mover.y - 4);
      }
    }

    function drawSoil(g, cx, cy, viewW, viewH) {
      if (!soil) return;
      refreshStages();
      for (const p of plots) {
        const sx = Math.round(p.x0 - 2 - cx), sy = Math.round(p.y0 - 6 - cy);
        if (sx > viewW || sy > viewH || sx + soil.width < 0 || sy + soil.height < 0) continue;
        g.drawImage(soil, sx, sy);
        if (p.stage === 0 || p.stage === 1) g.drawImage(seeds, sx, sy);
      }
    }

    function drawRow(g, row, cx, cy) {
      const stage = row.plot.stage;
      if (!defs || stage < 1) return;
      const oy = Math.round(row.sortY - cy) - (SH - 1);
      for (const st of row.stalks) {
        g.drawImage(sprite(stage, st.v, Math.round(st.b), st.lit), Math.round(st.x - cx) - AX, oy);
      }
    }

    return { AREA, plots, build, generate, update, drawSoil, drawRow, inside, plotAt, serialize, restore, rows };
  })();

  // v0.39: plowing team sheets (Gemini videos -> game pixels, 255-colour PNGs; originals in assets/plow/)
  const PLOW_SIDE_B64 = "@15:0";
  const PLOW_TURN_B64 = "@15:1";
  const PLOW_FRONT_B64 = "@15:2";
  const PLOW_BACK_B64 = "@15:3";   // TEMPORARY: try1 (horse beside the farmer), redo after 12:00

  /* v0.39: FARMLAND + PLOW
     FARMLAND: the plowed ground of the whole farm, in cells of 3x6 px (one 6px row = one furrow line, the same rows
     as the wheat). mask[] says which cell is plowed; the soil is painted once per cell into 192x192 chunk canvases
     (made only where something is plowed) and drawn under everything. A cell can be plowed only if the ground
     around it (3px margin) is grass: so the plowed edge follows the curve of the road / river exactly, and never
     touches buildings, the pen, trees' trunks, rocks or the wheat plots. Saved as run-lengths.
     PLOW: the horse + plow + farmer team (Gemini videos, see notes 2ز). PLOW button: drag on the ground to mark a
     rectangle, choose BEDS (beds 72x54 with 12 / 18 px grass paths) or FULL, START: the team walks there (front /
     back / side views) and plows it band by band (12px per pass), with a real U-turn at each end. STOP any time. */
  const FARMLAND = (() => {
    const CW = 3, CH = 6, W = CONFIG.WORLD_W, H = CONFIG.WORLD_H;
    const GW = Math.ceil(W / CW), GH = Math.ceil(H / CH), CHUNK = 192, CPR = Math.ceil(W / CHUNK);
    const mask = new Uint8Array(GW * GH);
    const okCache = new Int8Array(GW * GH).fill(-1);
    const chunks = new Map();
    const SHADE = ['#93704a', '#7d5b3c', '#6b4c31', '#5a3d26', '#5a3d26', '#6b4c31'];   // ridge, slope, furrow
    const MARGIN = { water: 12, road: 5 };   // v0.47: grass left between the field and the water / the road (px)
    const hash = (x, y) => {
      let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0;
      h = Math.imul(h ^ (h >>> 13), 1274126177);
      return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    };
    let count = 0;

    function plowable(i, j) {
      if (i < 0 || j < 0 || i >= GW || j >= GH) return false;
      const k = j * GW + i;
      if (PATHS.at(i * CW + 1, j * CH + 3)) return false;   // v0.197: a path is not plowed
      if (okCache[k] >= 0) return okCache[k] === 1;
      const x = i * CW, y = j * CH;
      let ok = x > 18 && y > 30 && x + CW < W - 18 && y + CH < H - 18;
      for (let yy = y - 3; ok && yy <= y + CH + 2; yy += 2) {
        for (let xx = x - 3; xx <= x + CW + 2; xx += 2) {
          const sf = WORLD_GEN.getSurfaceType(xx, yy);
          if (sf !== CONFIG.SURF.GRASS && sf !== CONFIG.SURF.YARD) { ok = false; break; }   // v0.51: the yard earth can be plowed
        }
      }
      // v0.47: an even strip of grass along the water and the roads: the edge of the field runs parallel to their curves
      if (ok && (WORLD_GEN.getWaterDist(x + CW / 2, y + CH / 2) < MARGIN.water || WORLD_GEN.getRoadDist(x + CW / 2, y + CH / 2) < MARGIN.road)) ok = false;
      if (ok && WORLD_GEN.hitsStatic(x - 2, y - 2, CW + 4, CH + 4)) ok = false;
      const A = WHEAT.AREA;
      if (ok && x + CW > A.x0 - 6 && x < A.x1 + 6 && y + CH > A.y0 - 8 && y < A.y1 + 6) ok = false;
      if (ok && x + CW > PEN.x0 - 4 && x < PEN.x1 + 4 && y + CH > PEN.yBack - 60 && y < PEN.yFront + 6) ok = false;
      okCache[k] = ok ? 1 : 0;
      return ok;
    }
    const isOn = (i, j) => i >= 0 && j >= 0 && i < GW && j < GH && mask[j * GW + i] === 1;

    function chunkAt(x, y) {
      const cx = Math.floor(x / CHUNK), cy = Math.floor(y / CHUNK), key = cy * CPR + cx;
      let c = chunks.get(key);
      if (!c) {
        c = document.createElement('canvas'); c.width = CHUNK; c.height = CHUNK;
        c._x = cx * CHUNK; c._y = cy * CHUNK; c._g = c.getContext('2d');
        chunks.set(key, c);
      }
      return c;
    }

    function paintCell(i, j) {
      if (i < 0 || j < 0 || i >= GW || j >= GH) return;
      const x = i * CW, y = j * CH, c = chunkAt(x, y), g = c._g, lx = x - c._x, ly = y - c._y;
      g.clearRect(lx, ly, CW, CH);
      if (!isOn(i, j)) return;
      const L = !isOn(i - 1, j), R = !isOn(i + 1, j), U = !isOn(i, j - 1), D = !isOn(i, j + 1);
      for (let yy = 0; yy < CH; yy++) {
        for (let xx = 0; xx < CW; xx++) {
          const wx = x + xx, wy = y + yy, h = hash(wx, wy);
          if ((L && xx === 0 && h < 0.45) || (R && xx === CW - 1 && h < 0.45) || (U && yy === 0 && h < 0.55) || (D && yy === CH - 1 && h < 0.3)) continue;
          g.fillStyle = h < 0.08 ? '#8c6643' : (h > 0.93 ? '#523823' : SHADE[(wy + 1) % 6]);
          g.fillRect(lx + xx, ly + yy, 1, 1);
        }
      }
    }

    // plowed ground replaces the tall grass tufts that stood on it
    function clearGrass(x0, y0, x1, y1) {
      const props = WORLD_GEN.getProps();
      for (let k = props.length - 1; k >= 0; k--) {
        const q = props[k];
        if (q.type !== 'tallgrass' && q.type !== 'flora') continue;
        const gx = q.type === 'flora' ? q.bx : q.x + 8, gy = q.type === 'flora' ? q.by : q.y + 10;
        if (gx > x0 - 4 && gx < x1 + 4 && gy > y0 - 4 && gy < y1 + 4 && isOn(Math.floor(gx / CW), Math.floor(gy / CH))) props.splice(k, 1);
      }
    }

    function plowCell(i, j) {
      if (isOn(i, j) || !plowable(i, j)) return false;
      mask[j * GW + i] = 1; count++;
      paintCell(i, j); paintCell(i - 1, j); paintCell(i + 1, j); paintCell(i, j - 1); paintCell(i, j + 1);
      if (Math.random() < 0.08) clearGrass(i * CW - 8, j * CH - 8, i * CW + 11, j * CH + 14);
      return true;
    }

    function draw(g, cx, cy, vw, vh) {
      for (const c of chunks.values()) {
        const sx = c._x - cx, sy = c._y - cy;
        if (sx > vw || sy > vh || sx + CHUNK < 0 || sy + CHUNK < 0) continue;
        g.drawImage(c, sx, sy);
      }
    }

    function serialize() {   // run lengths, alternating unplowed / plowed, base 36
      const out = []; let cur = 0, run = 0;
      for (let k = 0; k < mask.length; k++) {
        if (mask[k] === cur) run++;
        else { out.push(run.toString(36)); cur = mask[k]; run = 1; }
      }
      out.push(run.toString(36));
      return out.join('.');
    }
    function restore(s, gw) {
      if (typeof s !== 'string' || !s) return;
      const runs = s.split('.').map(v => parseInt(v, 36));
      let k = 0, cur = 0;
      gw = gw || 512;   // v0.53: saves before the world grew were 512 cells wide (1536 / 3) - re-map them row by row
      for (const r of runs) {
        if (!isFinite(r)) return;
        if (cur) {
          if (gw === GW) mask.fill(1, k, Math.min(mask.length, k + r));
          else for (let q = k; q < k + r; q++) { const j = Math.floor(q / gw), i = q % gw; if (i < GW && j < GH) mask[j * GW + i] = 1; }
        }
        k += r; cur ^= 1;
      }
      count = 0;
      for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) if (mask[j * GW + i]) { count++; paintCell(i, j); }
      clearGrass(0, 0, W, H);
    }

    // v0.42: give plowed cells back to the grass (ERASE tool); returns how many cells were cleared
    function unplowRect(x0, y0, x1, y1) {
      const i0 = Math.max(0, Math.floor(Math.min(x0, x1) / CW)), i1 = Math.min(GW - 1, Math.floor(Math.max(x0, x1) / CW));
      const j0 = Math.max(0, Math.floor(Math.min(y0, y1) / CH)), j1 = Math.min(GH - 1, Math.floor(Math.max(y0, y1) / CH));
      let n = 0;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (isOn(i, j)) { mask[j * GW + i] = 0; count--; n++; }
      if (n) for (let j = j0 - 1; j <= j1 + 1; j++) for (let i = i0 - 1; i <= i1 + 1; i++) paintCell(i, j);
      return n;
    }

    return { CW, CH, GW, GH, plowable, plowCell, unplowRect, isOn, draw, serialize, restore, count: () => count };
  })();

  const PLOW = (() => {
    // side sheet: 179x72, faces right; the plow share touches the ground at (52, 69); farmer at x 14, horse at x 140
    const SW = 179, SHH = 72, SHARE_X = 52, GROUND = 69, FARMER_X = 14, HORSE_X = 140;
    const FW = 64, BW = 72, VH = 88, VAY = 86;           // front 64x88 frames, feet at y 86
    const BVH = 100, BVAY = 98;                          // v0.43: back 72x100 frames (horse ahead, team in one line), feet at y 98
    const SIDE_MS = 118, TURN_MS = 104, FRONT_MS = 125, BACK_MS = 84;   // v0.43: new back loop = 14 frames / 1.17 s
    const PLOW_SPEED = 26, WALK_SPEED = 32;
    const BED = { w: 24, h: 9, pw: 4, ph: 3 };          // in cells: beds 72x54 px, paths 12 px (x) / 18 px (y)
    const MAX_W = 360, MAX_H = 260;
    const S = { side: null, turn: null, front: null, back: null };
    const box = {};                                       // alpha bounding boxes used to join the turn to the passes
    let mode = 'off';                                     // off | mark | go
    let rect = null, drag = null, beds = true, preview = null, previewKey = '';
    let steps = [], si = 0, team = null, soundT = 0, dustT = 0, splashT = 0;
    let ui = {};

    function load(key, b64, n, fw) {
      const img = new Image();
      img.onload = () => {
        // v0.73: one canvas per frame, known to SKINS as plow_<key>, so the farmer's outfit is painted on them too
        const frames = S[key] = PIXEL_ATLAS.sprites['plow_' + key] = [];
        for (let k = 0; k < n; k++) {
          const f = document.createElement('canvas'); f.width = fw; f.height = img.height;
          f.getContext('2d').drawImage(img, -k * fw, 0); frames.push(f);
        }
        if (key === 'side' || key === 'turn') {
          const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
          const g = c.getContext('2d'); g.drawImage(img, 0, 0);
          const bb = (k) => {
            const d = g.getImageData(k * fw, 0, fw, img.height).data;
            let x0 = fw, x1 = 0, y1 = 0;
            for (let y = 0; y < img.height; y++) for (let x = 0; x < fw; x++) if (d[(y * fw + x) * 4 + 3] > 0) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y > y1) y1 = y; }
            return { c: (x0 + x1) / 2, b: y1 };
          };
          if (key === 'side') box.side = bb(0);
          else { box.t0 = bb(0); box.t1 = bb(n - 1); }
        }
      };
      img.src = IMG(b64);
    }

    function init() {
      LATER.add(() => load('side', PLOW_SIDE_B64, 12, SW));
      LATER.add(() => load('turn', PLOW_TURN_B64, 31, SW));
      LATER.add(() => load('front', PLOW_FRONT_B64, 10, FW));
      LATER.add(() => load('back', PLOW_BACK_B64, 14, BW));
      ui.btn = document.getElementById('plow-btn');
      ui.panel = document.getElementById('plow-panel');
      ui.hint = document.getElementById('plow-hint');
      ui.overlay = document.getElementById('plow-overlay');
      ui.beds = document.getElementById('plow-beds');
      ui.full = document.getElementById('plow-full');
      ui.start = document.getElementById('plow-start');
      ui.cancel = document.getElementById('plow-cancel');
      const tap = (el, fn) => el && el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); AUDIO.unlock(); fn(); });
      tap(ui.btn, toggleMode);
      tap(ui.beds, () => { beds = true; refreshUI(); });
      tap(ui.full, () => { beds = false; refreshUI(); });
      tap(ui.start, start);
      tap(ui.cancel, () => { if (mode === 'go') stop('PLOWING STOPPED'); else close(); });
      const ov = ui.overlay;
      ov.addEventListener('pointerdown', (e) => {
        if (mode !== 'mark') return;
        e.preventDefault(); ov.setPointerCapture(e.pointerId);
        const p = RENDERER.screenToWorld(e.clientX, e.clientY);
        drag = { x: p.x, y: p.y, id: e.pointerId };
        rect = { x0: p.x, y0: p.y, x1: p.x, y1: p.y };
        refreshUI();
      });
      ov.addEventListener('pointermove', (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        e.preventDefault();
        const p = RENDERER.screenToWorld(e.clientX, e.clientY);
        const x1 = clamp(p.x, drag.x - MAX_W, drag.x + MAX_W), y1 = clamp(p.y, drag.y - MAX_H, drag.y + MAX_H);
        rect = { x0: Math.min(drag.x, x1), y0: Math.min(drag.y, y1), x1: Math.max(drag.x, x1), y1: Math.max(drag.y, y1) };
      });
      const end = (e) => { if (drag && e.pointerId === drag.id) { drag = null; refreshUI(); } };
      ov.addEventListener('pointerup', end);
      ov.addEventListener('pointercancel', end);
      refreshUI();
    }

    function cellsOf(r) {
      const C = FARMLAND;
      const c = { i0: Math.ceil(r.x0 / C.CW), i1: Math.floor(r.x1 / C.CW) - 1, j0: Math.ceil(r.y0 / C.CH), j1: Math.floor(r.y1 / C.CH) - 1 };
      c.reach = reachOf(c);
      return c;
    }
    // v0.46: the team only plows the land it can reach on foot from where the farmer stands - never across the river
    let reachKey = '', reachGrid = null;
    function reachOf(c) {
      const C = FARMLAND, st = PLAYER.state, M = 40, MJ = 30;
      const gi0 = c.i0 - M, gj0 = c.j0 - MJ, gw = c.i1 - c.i0 + 1 + 2 * M, gh = c.j1 - c.j0 + 1 + 2 * MJ;
      let si = Math.floor(st.x / C.CW) - gi0, sj = Math.floor(st.y / C.CH) - gj0;
      const key = [gi0, gj0, gw, gh, si, sj].join(',');
      if (key === reachKey && reachGrid) return reachGrid;
      const land = (i, j) => WORLD_GEN.getWaterDist((gi0 + i + 0.5) * C.CW, (gj0 + j + 0.5) * C.CH) >= 0;
      const g = { gi0, gj0, gw, gh, m: new Uint8Array(Math.max(1, gw * gh)) };
      if (si < 0 || sj < 0 || si >= gw || sj >= gh) { reachKey = key; reachGrid = null; return null; }   // farmer far away: no limit
      if (!land(si, sj)) {   // wading: start from the nearest dry cell
        let best = null;
        for (let r = 1; r < 12 && !best; r++) for (let dj = -r; dj <= r && !best; dj++) for (let di = -r; di <= r; di++) {
          const a = si + di, b = sj + dj;
          if (a >= 0 && b >= 0 && a < gw && b < gh && land(a, b)) { best = [a, b]; break; }
        }
        if (best) { si = best[0]; sj = best[1]; }
      }
      const q = [sj * gw + si]; g.m[q[0]] = 1;
      for (let h = 0; h < q.length; h++) {
        const k = q[h], i = k % gw, j = (k - i) / gw;
        const nb = [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]];
        for (const [a, b] of nb) {
          if (a < 0 || b < 0 || a >= gw || b >= gh) continue;
          const kk = b * gw + a;
          if (!g.m[kk] && land(a, b)) { g.m[kk] = 1; q.push(kk); }
        }
      }
      reachKey = key; reachGrid = g; return g;
    }
    function target(c, i, j) {
      if (i < c.i0 || i > c.i1 || j < c.j0 || j > c.j1) return false;
      if (beds && (((i - c.i0) % (BED.w + BED.pw)) >= BED.w || ((j - c.j0) % (BED.h + BED.ph)) >= BED.h)) return false;
      const g = c.reach;
      if (g && !g.m[(j - g.gj0) * g.gw + (i - g.gi0)]) return false;
      return FARMLAND.plowable(i, j);
    }
    // v0.46: is this team position possible? the farmer (behind the plow) and the horse (ahead, both hoof pairs) may only wade in shallow water
    function teamOk(x, y, d) {
      const fx = x - d * (SHARE_X - FARMER_X), hx = x + d * (HORSE_X - SHARE_X);
      if (WORLD_GEN.hitsStatic(fx - 4, y - 3, 8, 4) || WORLD_GEN.hitsStatic(hx - 26, y - 5, 52, 5)) return false;   // fences, trees, rocks...
      if (WHEAT.plotAt(fx, y) || WHEAT.plotAt(hx - 22, y) || WHEAT.plotAt(hx, y) || WHEAT.plotAt(hx + 22, y)) return false;   // never trample the wheat
      return WADE.ok(fx, y, 'farmer') && WADE.ok(hx - 22, y, 'horse') && WADE.ok(hx, y, 'horse') && WADE.ok(hx + 22, y, 'horse');
    }
    // v0.47: the U-turn: it starts and ends in places teamOk already accepted; on the way the horse swings round toward the
    // camera, so what must stay free is the middle of the turning team (no deep water, nothing solid)
    function turnOk(x0, y0, x1, y1, d) {
      for (let k = 0; k <= 10; k++) {
        const e = k / 10, x = x0 + (x1 - x0) * e + d * 20 * Math.sin(Math.PI * e), y = y0 + (y1 - y0) * e;
        if (!WADE.ok(x, y, 'horse') || WORLD_GEN.hitsStatic(x - 10, y - 4, 20, 4)) return false;
      }
      return true;
    }
    function teamSlow() {
      const st = PLAYER.state;
      return Math.min(WADE.slow(st.x, st.y, 'farmer'), WADE.slow(HORSE.x, HORSE.y, 'horse'));
    }

    function refreshUI() {
      if (!ui.panel) return;
      ui.panel.classList.toggle('show', mode !== 'off');
      ui.overlay.classList.toggle('show', mode === 'mark');
      ui.beds.classList.toggle('on', beds); ui.full.classList.toggle('on', !beds);
      const marking = mode === 'mark';
      ui.beds.style.display = ui.full.style.display = ui.start.style.display = marking ? '' : 'none';
      ui.cancel.textContent = mode === 'go' ? 'STOP' : 'CANCEL';
      const big = rect && rect.x1 - rect.x0 >= 12 && rect.y1 - rect.y0 >= 12;
      ui.start.disabled = !big || !!drag;
      ui.hint.textContent = mode === 'go' ? 'PLOWING...' : (big ? 'BEDS OR FULL, THEN START' : 'DRAG ON THE GROUND TO MARK THE LAND');
    }

    function toggleMode() {
      if (mode === 'go') return;
      if (mode === 'mark') { close(); return; }
      const st = PLAYER.state;
      if (st.mountPhase !== 'none') return;
      if (st.mounted) { GAME.showToast('GET OFF THE HORSE FIRST'); return; }
      if (!RIDE.near()) { GAME.showToast('BRING THE HORSE CLOSER TO HITCH THE PLOW'); return; }
      mode = 'mark'; rect = null; drag = null; preview = null; previewKey = '';
      refreshUI();
    }
    function close() { mode = 'off'; rect = null; drag = null; preview = null; refreshUI(); }

    // ---- the plan: walk to the first band, then pass / U-turn / pass ... top to bottom, 2 rows (12px) per pass
    function start() {
      if (mode !== 'mark' || !rect || ui.start.disabled) return;
      const c = cellsOf(rect), C = FARMLAND, bands = [];
      for (let j = c.j0; j <= c.j1; j += 2) {
        let a = Infinity, b = -Infinity;
        for (let i = c.i0; i <= c.i1; i++) {
          if ((target(c, i, j) && !C.isOn(i, j)) || (j + 1 <= c.j1 && target(c, i, j + 1) && !C.isOn(i, j + 1))) { if (i < a) a = i; b = i; }
        }
        if (b >= a) bands.push({ j, a, b });
      }
      if (!bands.length) { GAME.showToast('NOTHING TO PLOW HERE'); return; }
      const st = PLAYER.state;
      const p0 = { x: st.x, y: st.y };
      let dir = p0.x <= (rect.x0 + rect.x1) / 2 ? 1 : -1;
      steps = [];
      const bandY = (bd) => (bd.j + 2) * C.CH - 1;
      const passFrom = (bd, d) => d > 0 ? bd.a * C.CW - 2 : (bd.b + 1) * C.CW + 2;
      const passTo = (bd, d) => d > 0 ? (bd.b + 1) * C.CW + 2 : bd.a * C.CW - 2;
      // v0.46: each pass only where the horse ahead and the farmer behind stay on land or in shallow water
      // (next to the river the last stretch is left as a headland, as on a real farm)
      const passes = [];
      let clipped = false;
      for (const bd of bands) {
        const y = bandY(bd), a = passFrom(bd, dir), b = passTo(bd, dir);
        let s0 = null, s1 = null;
        for (let x = a; dir > 0 ? x <= b : x >= b; x += dir * 2) {
          if (teamOk(x, y, dir)) { if (s0 === null) s0 = x; s1 = x; }
          else if (s0 !== null) break;
        }
        const pv = passes[passes.length - 1];
        if (s0 !== null && pv) while (!turnOk(pv.x1, pv.y, s0, y, pv.dir) && (dir > 0 ? s0 < s1 : s0 > s1)) s0 += dir * 2;
        if (s0 === null || (dir > 0 ? s0 > s1 : s0 < s1)) {
          // v0.47: a strip too narrow for the horse to walk toward the edge (the water is closer than the team is long):
          // the team stands just outside the row and the turn on the bank plows it (rowReach)
          s0 = null;
          for (let x = a - dir * 2; Math.abs(x - a) <= 96; x -= dir * 2) {
            if (teamOk(x, y, dir) && (!pv || turnOk(pv.x1, pv.y, x, y, pv.dir))) { s0 = s1 = x; break; }
          }
          if (s0 === null) { clipped = true; continue; }
        }
        bd.endX = b;
        if (s0 !== a || Math.abs(s1 - b) > 2) clipped = true;
        passes.push({ bd, y, x0: s0, x1: dir > 0 ? Math.min(s1, b) : Math.max(s1, b), dir });
        dir = -dir;
      }
      if (!passes.length) { GAME.showToast('NO ROOM FOR THE HORSE HERE (WATER OR OBSTACLE)'); return; }
      dir = passes[0].dir;
      const y0 = passes[0].y, sx = passes[0].x0;
      const w1 = { x: p0.x, y: y0 }, w2 = { x: sx - dir * 24, y: y0 };
      // the walk to the first pass may not cross deep water
      const walkOk = (A, B) => {
        const n = Math.ceil(Math.hypot(B.x - A.x, B.y - A.y) / 4);
        for (let k = 0; k <= n; k++) {
          const x = A.x + (B.x - A.x) * k / n, y = A.y + (B.y - A.y) * k / n;
          if (!WADE.ok(x, y, 'farmer') || !WADE.ok(x, y - 8, 'horse') || WORLD_GEN.hitsStatic(x - 8, y - 4, 16, 4)) return false;
        }
        return true;
      };
      if (!walkOk(p0, w1) || !walkOk(w1, w2) || !teamOk(w2.x, w2.y, dir)) { GAME.showToast('SOMETHING IN THE WAY - LEAD THE HORSE CLOSER'); return; }
      if (Math.abs(y0 - p0.y) > 4) steps.push({ t: 'walk', x: w1.x, y: w1.y });
      if (Math.abs(w2.x - p0.x) > 4) steps.push({ t: 'walk', x: w2.x, y: w2.y });
      // v0.47: how far the plow can go on its own row once the horse has turned on the bank (the farmer, now on the edge
      // side, may wade up to his knees): the turn first takes the share there, so every row ends on the same smooth edge
      const rowReach = (ps) => {
        const b = ps.bd.endX;
        if (b === undefined || (ps.dir > 0 ? b <= ps.x1 + 2 : b >= ps.x1 - 2)) return ps.x1;
        for (let x = b; ps.dir > 0 ? x > ps.x1 : x < ps.x1; x -= ps.dir * 2) if (teamOk(x, ps.y, -ps.dir) && turnOk(ps.x1, ps.y, x, ps.y, ps.dir)) return x;
        return ps.x1;
      };
      passes.forEach((ps, k) => {
        steps.push({ t: 'pass', dir: ps.dir, y: ps.y, x0: ps.x0, x1: ps.x1, band: ps.bd, c });
        const xm = rowReach(ps);
        if (k < passes.length - 1) {
          const np = passes[k + 1];
          steps.push({ t: 'turn', dir: ps.dir, x0: ps.x1, y0: ps.y, xm, x1: np.x0, y1: np.y, c });
        } else if (Math.abs(xm - ps.x1) > 2) {
          steps.push({ t: 'turn', dir: ps.dir, x0: ps.x1, y0: ps.y, xm, x1: xm, y1: ps.y, c });   // the last row
        }
      });
      dir = passes[passes.length - 1].dir;
      team = { x: p0.x, y: p0.y, dir: dir, view: 'side', anim: 0, tt: 0, turn: null };
      team.dir = steps[0].t === 'walk' ? (steps[0].x >= p0.x ? 1 : -1) : steps[0].dir;
      si = 0; mode = 'go';
      HORSE.setCollider(false);
      PARTICLES.spawnDust(p0.x, p0.y + 1, 'dirt');
      AUDIO.playClothRustle();
      GAME.showToast(beds ? 'PLOWING BEDS - TAP STOP TO END' : 'PLOWING - TAP STOP TO END');
      refreshUI();
      syncActors();
    }

    // the farmer and the horse follow the team, so the camera, the save, the chickens and the wheat know where they are
    function syncActors() {
      if (!team) return;
      const st = PLAYER.state, t = team;
      if (t.view === 'turn' && t.turn && t.turn.s) {
        const s = t.turn.s, d = s.dir, e = t.tt * t.tt * (3 - 2 * t.tt), ty = s.y0 + (s.y1 - s.y0) * e;
        const fA = s.x0 - d * (SHARE_X - FARMER_X), fB = s.x1 + d * (SHARE_X - FARMER_X);
        const hA = s.x0 + d * (HORSE_X - SHARE_X), hB = s.x1 - d * (HORSE_X - SHARE_X);
        st.x = fA + (fB - fA) * e; st.y = ty;
        HORSE.x = hA + (hB - hA) * e; HORSE.y = ty;
        const dd = t.tt < 0.5 ? d : -d;
        HORSE.facing = dd > 0 ? 'right' : 'left'; HORSE.side = HORSE.facing; st.dir = HORSE.facing;
      } else if (t.view === 'side' || t.view === 'turn') {
        const d = (t.view === 'turn' && t.turn) ? (t.tt < 0.5 ? t.turn.dir : -t.turn.dir) : t.dir;
        st.x = t.x - d * (SHARE_X - FARMER_X); st.y = t.y;
        HORSE.x = t.x + d * (HORSE_X - SHARE_X); HORSE.y = t.y;
        HORSE.facing = d > 0 ? 'right' : 'left'; HORSE.side = HORSE.facing; st.dir = HORSE.facing;
      } else {
        st.x = t.x - 10; st.y = t.view === 'front' ? t.y - 6 : t.y + 4;
        HORSE.x = t.x + 6; HORSE.y = t.view === 'front' ? t.y + 2 : t.y - 8;
        HORSE.facing = t.view === 'front' ? 'down' : 'up'; st.dir = HORSE.facing;
      }
      st.moving = true; st.running = false;
    }

    function stop(msg) {
      if (mode !== 'go') return;
      syncActors();
      const st = PLAYER.state;
      st.moving = false;
      if (HORSE.facing === 'up') HORSE.facing = HORSE.side || 'right';
      // v0.46: never leave the horse or the farmer in deep water or inside something
      if (WORLD_GEN.isBlocked(HORSE.x - 24, HORSE.y - 8, 48, 8, WADE.LIM.horse)) {
        const r = WADE.rescue(HORSE.x, HORSE.y - 4, 48, 8, WADE.LIM.horse);
        if (r) { HORSE.x = r[0]; HORSE.y = r[1] + 4; }
      }
      HORSE.setCollider(true);
      if (WORLD_GEN.isBlocked(st.x - st.footW / 2, st.y - st.footH / 2, st.footW, st.footH, WADE.LIM.farmer)) {
        const r = WADE.rescue(st.x, st.y, st.footW, st.footH, WADE.LIM.farmer);
        if (r) { st.x = r[0]; st.y = r[1]; }
      }
      team = null; steps = []; mode = 'off'; rect = null; preview = null;
      PARTICLES.spawnDust(st.x, st.y + 1, 'dirt');
      GAME.showToast(msg || 'PLOWING DONE');
      refreshUI();
    }

    function update(dt) {
      if (mode !== 'go' || !team) return;
      const t = team, s = steps[si];
      if (!s) { stop('PLOWING DONE'); return; }
      const slow = teamSlow();   // v0.46: wading makes the team heavier
      t.anim += dt * slow;
      if (s.t === 'walk') {
        const dx = s.x - t.x, dy = s.y - t.y, d = Math.hypot(dx, dy), m = WALK_SPEED * dt * slow;
        if (Math.abs(dy) > Math.abs(dx)) t.view = dy > 0 ? 'front' : 'back';
        else { t.view = 'side'; if (Math.abs(dx) > 0.5) t.dir = dx > 0 ? 1 : -1; }
        if (d <= m) { t.x = s.x; t.y = s.y; next(); }
        else { t.x += dx / d * m; t.y += dy / d * m; }
      } else if (s.t === 'pass') {
        t.view = 'side'; t.dir = s.dir; t.y = s.y;
        const prev = t.x;
        t.x += s.dir * PLOW_SPEED * dt * slow;
        const done = s.dir > 0 ? t.x >= s.x1 : t.x <= s.x1;
        if (done) t.x = s.x1;
        const C = FARMLAND, a = Math.floor(Math.min(prev, t.x) / C.CW), b = Math.floor(Math.max(prev, t.x) / C.CW);
        let any = false;
        for (let i = a; i <= b; i++) {
          for (let j = s.band.j; j <= s.band.j + 1; j++) if (target(s.c, i, j) && C.plowCell(i, j)) any = true;
        }
        if (any) {
          dustT -= dt;
          if (dustT <= 0) { dustT = 0.22; PARTICLES.spawnDust(t.x - s.dir * 3, t.y - 1, 'dirt'); }
          soundT -= dt;
          if (soundT <= 0) { soundT = 0.42; AUDIO.playFootstep('dirt', false); }
        }
        splashT -= dt;   // v0.46: the horse splashes when it wades
        if (splashT <= 0 && WADE.wet(HORSE.x, HORSE.y)) { splashT = 0.36 / slow; PARTICLES.spawnDust(HORSE.x + s.dir * 10, HORSE.y, 'water'); AUDIO.playFootstep('water', false); }
        if (done) next();
      } else if (s.t === 'turn') {
        t.view = 'turn';
        if (!t.turn || t.turnStep !== si) { t.turnStep = si; t.turn = { dir: s.dir, s }; t.tt = 0; }
        const dur = 31 * TURN_MS / 1000;
        t.tt = Math.min(1, t.tt + dt * slow / dur);
        // v0.47: the share (t.x/t.y) goes on to the end of the row first, then over to the next row: the plow finishes the
        // row right up to the edge while the horse turns on the bank (the picture itself still moves as before, see draw)
        const sm = (v) => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); };
        const prev = t.x, xm = s.xm === undefined ? s.x1 : s.xm;
        if (t.tt < 0.5) { t.x = s.x0 + (xm - s.x0) * sm(t.tt / 0.5); t.y = s.y0; }
        else { const v = sm((t.tt - 0.5) / 0.5); t.x = xm + (s.x1 - xm) * v; t.y = s.y0 + (s.y1 - s.y0) * v; }
        if (s.c) {
          const C = FARMLAND, a = Math.floor(Math.min(prev, t.x) / C.CW), b = Math.floor(Math.max(prev, t.x) / C.CW);
          const jb = Math.round((t.y + 1) / C.CH) - 2;
          let any = false;
          for (let i = a; i <= b; i++) for (let j = jb; j <= jb + 1; j++) if (target(s.c, i, j) && C.plowCell(i, j)) any = true;
          if (any) {
            dustT -= dt;
            if (dustT <= 0) { dustT = 0.22; PARTICLES.spawnDust(t.x, t.y - 1, 'dirt'); }
          }
        }
        if (t.tt >= 1) { t.dir = -s.dir; t.turn = null; next(); }
      }
      syncActors();
    }
    function next() { si++; team.anim = 0; if (si >= steps.length) stop('PLOWING DONE'); }

    // ---- drawing
    function blit(g, img, k, fw, fh, ox, oy, flip) {
      if (!img) return;
      if (!flip) { g.drawImage(img[k], ox, oy); return; }
      g.save(); g.translate(ox + fw, oy); g.scale(-1, 1);
      g.drawImage(img[k], 0, 0);
      g.restore();
    }
    function shadow(g, x, y, w) {
      g.fillStyle = 'rgba(20, 30, 15, 0.22)';
      g.fillRect(Math.round(x - w), Math.round(y - 1), w * 2, 2);
      g.fillRect(Math.round(x - w + 3), Math.round(y - 2), w * 2 - 6, 4);
    }

    function draw(g, cx, cy, time) {
      const t = team;
      if (!t) return;
      let px = t.x - cx, py = Math.round(t.y - cy);
      const sF = WADE.sinkOf('farmer'), sH = Math.max(WADE.sinkOf('horseF'), WADE.sinkOf('horseB'));   // v0.46: the farmer and the horse sink separately
      if (t.view === 'side') {
        const right = t.dir > 0, ox = Math.round(px - (right ? SHARE_X : SW - SHARE_X)), oy = Math.round(py - GROUND);
        const fx = ox + (right ? FARMER_X : SW - FARMER_X), hx = ox + (right ? HORSE_X - 6 : SW - HORSE_X + 6);
        if (!sF) shadow(g, fx, py, 8);
        if (!sH) shadow(g, hx, py, 26);
        const k = Math.floor(t.anim * 1000 / SIDE_MS) % 12;
        if (!sF && !sH) { blit(g, S.side, k, SW, SHH, ox, oy, !right); return; }
        // the picture is cut between the plow and the horse's tail (sheet x 92): each part has its own waterline
        const cut = right ? ox + 92 : ox + SW - 92;
        const fn = (dy) => blit(g, S.side, k, SW, SHH, ox, oy + dy, !right);
        WADE.drawSunk(g, sF, py, right ? ox - 2 : cut, right ? cut : ox + SW + 2, fn, fx, 6, time, true);
        const sHF = WADE.sinkOf('horseF'), sHB = WADE.sinkOf('horseB'), d = right ? 1 : -1, hc = Math.round(HORSE.x - cx);
        WADE.drawSunk(g, { a: sHB, b: sHF, xa: hc - d * 26, xb: hc + d * 14 }, py, right ? cut : ox - 2, right ? ox + SW + 2 : cut, fn, 0, 0, time, true);
        if (sHF) WADE.ripple(g, hc + d * 14, py, 11, time, true);
        if (sHB) WADE.ripple(g, hc - d * 26, py, 9, time, true);
      } else if (t.view === 'turn' && t.turn) {
        if (t.turn.s) {   // v0.47
          const ts = t.turn.s, e0 = t.tt * t.tt * (3 - 2 * t.tt);
          px = ts.x0 + (ts.x1 - ts.x0) * e0 - cx; py = Math.round(ts.y0 + (ts.y1 - ts.y0) * e0 - cy);
        }
        const k = Math.min(30, Math.floor(t.tt * 31)), d = t.turn.dir, sb = box.side, b0 = box.t0, b1 = box.t1;
        // where the clip must start (= the side frame it leaves) and end (= the mirrored side frame of the next pass)
        const s0 = { x: px - (d > 0 ? SHARE_X : SW - SHARE_X), y: py - GROUND };
        let ax = 0, bx = 0, by = 0;
        if (sb && b0 && b1) {
          ax = d > 0 ? sb.c - b0.c : b0.c - sb.c;
          bx = d > 0 ? (SW - sb.c) - b1.c : sb.c - (SW - b1.c);
          by = sb.b - b1.b;
        }
        const e = t.tt * t.tt * (3 - 2 * t.tt);
        const endOx = px - (d > 0 ? SW - SHARE_X : SHARE_X);
        const ox = Math.round(s0.x + ax + ((endOx + bx) - (s0.x + ax)) * e), oy = Math.round(s0.y + by * e);
        const sA = WADE.sinkAt(ox + SW / 2 + cx, py + cy, 'horse');   // the turn clip draws the team around its middle
        if (!sA) shadow(g, ox + SW / 2, py, 34);
        WADE.drawSunk(g, sA, py, -4000, 8000, (dy) => blit(g, S.turn, k, SW, SHH, ox, oy + dy, d < 0), ox + SW / 2, 30, time, true);
      } else if (t.view === 'front') {
        const sA = WADE.sinkAt(t.x, t.y, 'farmer');
        if (!sA) shadow(g, px, py, 14);
        WADE.drawSunk(g, sA, py, -4000, 8000, (dy) => blit(g, S.front, Math.floor(t.anim * 1000 / FRONT_MS) % 10, FW, VH, Math.round(px - FW / 2), Math.round(py - VAY) + dy, false), px, 14, time, true);
      } else if (t.view === 'back') {
        const sA = WADE.sinkAt(t.x, t.y, 'farmer');
        if (!sA) shadow(g, px, py, 22);
        WADE.drawSunk(g, sA, py, -4000, 8000, (dy) => blit(g, S.back, Math.floor(t.anim * 1000 / BACK_MS) % 14, BW, BVH, Math.round(px - BW / 2), Math.round(py - BVAY) + dy, false), px, 16, time, true);
      }
    }

    // the marked area: brown where it will be plowed (beds or full, only on plowable ground), gold frame
    function drawMark(g, cx, cy) {
      if (mode !== 'mark' || !rect) return;
      const c = cellsOf(rect), C = FARMLAND;
      const key = [c.i0, c.i1, c.j0, c.j1, beds].join(',');
      if (key !== previewKey) {
        previewKey = key;
        const w = Math.max(1, (c.i1 - c.i0 + 1) * C.CW), h = Math.max(1, (c.j1 - c.j0 + 1) * C.CH);
        preview = document.createElement('canvas'); preview.width = w; preview.height = h;
        const pg = preview.getContext('2d');
        pg.fillStyle = 'rgba(122, 84, 46, 0.62)';
        for (let j = c.j0; j <= c.j1; j++) for (let i = c.i0; i <= c.i1; i++) {
          if (target(c, i, j) && !C.isOn(i, j)) pg.fillRect((i - c.i0) * C.CW, (j - c.j0) * C.CH, C.CW, C.CH);
        }
      }
      const x = c.i0 * C.CW - cx, y = c.j0 * C.CH - cy;
      if (preview) g.drawImage(preview, Math.round(x), Math.round(y));
      g.strokeStyle = '#f5c84c'; g.lineWidth = 1;
      g.setLineDash([3, 2]);
      g.strokeRect(Math.round(rect.x0 - cx) + 0.5, Math.round(rect.y0 - cy) + 0.5, Math.round(rect.x1 - rect.x0), Math.round(rect.y1 - rect.y0));
      g.setLineDash([]);
    }

    return {
      init, update, draw, drawMark, toggleMode,
      busy: () => mode === 'go',
      active: () => mode !== 'off',
      teamOn: () => mode === 'go' && !!team,
      sortY: () => team ? team.y : 0,
      stop
    };
  })();

  /* v0.42: ERASE (temporary tool until the farm systems are finished): ERASE button / X key -> tap a haystack to remove it,
     or drag over plowed land to give it back to the grass. DONE (or ERASE again) ends the mode. */
  const ERASE = (() => {
    let on = false, drag = null, rect = null;
    const ui = {};
    function refresh() {
      ui.ov.classList.toggle('show', on); ui.panel.classList.toggle('show', on); ui.btn.classList.toggle('active', on);
    }
    function toggle(v) {
      const want = v === undefined ? !on : v;
      if (want && PLOW.active()) { GAME.showToast('FINISH PLOWING FIRST'); return; }
      on = want; drag = rect = null; refresh();
      if (on) GAME.showToast('ERASE: TAP A HAYSTACK OR DRAG OVER PLOWED LAND');
    }
    function finish() {
      if (!rect) return;
      const small = Math.abs(rect.x1 - rect.x0) < 6 && Math.abs(rect.y1 - rect.y0) < 6;
      let msg = 'NOTHING TO REMOVE HERE';
      if (small) {
        const s = HAY.at(rect.x0, rect.y0);
        if (s) { HAY.remove(s); msg = 'HAYSTACK REMOVED'; }
        else if (FARMLAND.unplowRect(rect.x0 - 6, rect.y0 - 6, rect.x0 + 6, rect.y0 + 6)) msg = 'PLOWED LAND CLEARED';
      } else {
        let piles = 0;
        for (const s of HAY.stacks.slice()) if (s.x > rect.x0 && s.x < rect.x1 && s.y > rect.y0 && s.y < rect.y1) { HAY.remove(s); piles++; }
        const n = FARMLAND.unplowRect(rect.x0, rect.y0, rect.x1, rect.y1);
        if (n || piles) msg = (n ? 'PLOWED LAND CLEARED' : '') + (n && piles ? ' + ' : '') + (piles ? piles + ' HAYSTACK' + (piles > 1 ? 'S' : '') + ' REMOVED' : '');
      }
      AUDIO.playGrassRustle();
      GAME.showToast(msg); GAME.save();
      rect = null;
    }
    function init() {
      ui.btn = document.getElementById('btn-erase'); ui.ov = document.getElementById('erase-overlay');
      ui.panel = document.getElementById('erase-panel'); ui.done = document.getElementById('erase-done');
      ui.btn.addEventListener('click', () => { AUDIO.unlock(); toggle(); });
      ui.done.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); toggle(false); });
      ui.ov.addEventListener('pointerdown', (e) => {
        if (!on) return;
        e.preventDefault(); ui.ov.setPointerCapture(e.pointerId);
        const p = RENDERER.screenToWorld(e.clientX, e.clientY);
        drag = { x: p.x, y: p.y, id: e.pointerId }; rect = { x0: p.x, y0: p.y, x1: p.x, y1: p.y };
      });
      ui.ov.addEventListener('pointermove', (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        e.preventDefault();
        const p = RENDERER.screenToWorld(e.clientX, e.clientY);
        rect = { x0: Math.min(drag.x, p.x), y0: Math.min(drag.y, p.y), x1: Math.max(drag.x, p.x), y1: Math.max(drag.y, p.y) };
      });
      const end = (e) => { if (drag && e.pointerId === drag.id) { drag = null; finish(); } };
      ui.ov.addEventListener('pointerup', end);
      ui.ov.addEventListener('pointercancel', end);
      refresh();
    }
    function drawMark(g, cx, cy) {
      if (!on || !drag || !rect) return;
      const x = Math.round(rect.x0 - cx), y = Math.round(rect.y0 - cy), w = Math.round(rect.x1 - rect.x0), h = Math.round(rect.y1 - rect.y0);
      g.fillStyle = 'rgba(210, 50, 30, 0.22)'; g.fillRect(x, y, w, h);
      g.strokeStyle = '#ff7a5c'; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, w, h);
    }
    return { init, toggle, drawMark, active: () => on };
  })();

  /* v0.197: PATHS - every player draws his own roads and paths (his order 2026-12-22). SETTINGS > PATHS opens the drawing mode.
     DATA (also for the MonoGame version): an ordered list of strokes [material, width, x0, y0, x1, y1, ...] in world pixels; 0 = the eraser.
     Everything else is made from it: raster() marks the pixels of a stroke in M, paint() colours them. So undo, cancel and loading = the
     list played again over the touched part. The farm's own old roads count as DIRT: they can be paved over or erased inside the farm;
     the roads outside, the water, the buildings, the wheat field and plowed land are never touched.
     Paths of one material melt into each other; stones, bricks and pebbles are kept whole at the edges; the grass (TURF) thins out beside them. */
  /* v0.198: the cobbles: whole river stones cut out of the Gemini picture (tools/build_path_stones.py), packed into a seamless tile:
     px = a colour of pal for every pixel (0 = the joint), then which stone it is; c = the middle of each stone */
  const COBBLES = { w: 168, h: 126, pal: [[0,0,0],[96,96,90],[96,96,96],[96,102,96],[102,96,90],[102,96,96],[102,102,90],[102,102,96],[102,102,102],[102,108,102],[108,96,90],[108,102,90],[108,102,96],[108,102,102],[108,108,96],[108,108,102],[108,108,108],[114,102,96],[114,108,96],[114,108,102],[114,114,114],[114,120,114],[114,120,120],[120,114,108],[120,114,114],[120,120,108],[120,120,114],[120,120,120],[120,126,120],[120,126,126],[126,114,108],[126,120,108],[126,120,114],[126,120,120],[126,126,114],[126,126,120],[126,126,126],[126,132,126],[126,132,132],[132,120,108],[132,120,114],[132,126,114],[132,126,120],[132,126,126],[132,132,126],[132,132,132],[132,138,132],[138,126,114],[138,126,120],[138,132,120],[138,132,126],[138,132,132],[138,138,126],[138,138,132],[138,138,138],[138,144,138],[138,144,144],[144,132,120],[144,132,126],[144,138,126],[144,138,132],[144,144,132],[144,144,138],[144,144,144],[144,150,144],[150,138,126],[150,138,132],[150,144,126],[150,144,132],[150,144,138],[150,150,138],[150,150,144],[150,150,150],[150,156,150],[156,144,132],[156,144,138],[156,150,132],[156,150,138],[156,150,144],[156,156,144],[156,156,150],[156,156,156],[156,162,156],[162,150,138],[162,150,144],[162,156,138],[162,156,144],[162,156,150],[162,162,150],[162,162,156],[162,162,162],[162,168,162],[162,168,168],[168,156,138],[168,156,144],[168,162,144],[168,162,150],[168,162,156],[168,168,156],[168,168,162],[168,168,168],[168,174,168],[174,162,144],[174,162,150],[174,168,150],[174,168,156],[174,168,162],[174,174,162],[174,174,168],[174,174,174],[180,168,150],[180,168,156],[180,168,162],[180,174,162],[180,174,168],[186,174,156],[186,174,162]],
      c: [[0.0,0.0],[4.5,4.5],[10.5,13.5],[17.5,20.5],[23.5,27.0],[29.0,34.0],[38.5,36.5],[44.0,43.5],[53.0,48.5],[60.0,54.5],[69.0,58.5],[78.0,65.0],[87.0,70.5],[96.5,75.0],[102.5,82.5],[108.0,89.5],[113.5,96.5],[122.0,101.0],[131.0,106.0],[137.5,113.5],[142.5,120.5],[150.5,0.5],[156.5,8.5],[162.0,16.0],[3.0,21.5],[10.5,26.5],[17.5,33.5],[21.5,40.5],[27.0,46.5],[32.0,52.5],[40.5,57.5],[46.0,64.5],[52.5,70.5],[63.0,75.0],[73.5,77.5],[81.5,84.5],[88.5,91.0],[95.5,97.5],[105.5,102.0],[112.5,108.5],[118.5,115.5],[126.5,121.0],[135.0,1.0],[141.0,8.5],[146.0,16.0],[151.5,23.0],[159.0,29.5],[166.5,35.5],[6.5,42.0],[12.0,49.5],[19.5,54.5],[28.5,61.0],[36.5,66.5],[40.5,73.5],[49.5,79.5],[58.5,83.5],[69.0,89.0],[78.5,94.5],[113.0,84.0],[120.5,89.0],[130.0,93.0],[138.0,98.5],[148.0,102.0],[150.5,108.5],[158.0,113.5],[164.5,120.5],[84.5,102.5],[88.5,109.5],[97.0,114.0],[107.5,117.5],[112.5,125.0],[120.5,4.0],[127.5,10.0],[132.0,17.5],[140.0,24.0],[148.0,31.0],[154.5,38.0],[160.5,45.5],[1.5,51.5],[7.5,59.0],[16.5,63.5],[22.5,71.5],[28.5,78.5],[38.0,85.0],[41.5,93.5],[49.0,99.5],[58.0,104.0],[65.5,109.0],[74.5,113.5],[84.5,116.5],[91.0,123.5],[96.0,4.5],[103.0,11.0],[109.0,17.0],[117.0,22.0],[126.5,26.0],[131.5,33.5],[140.5,38.5],[146.5,45.5],[159.0,104.0],[1.5,107.5],[12.0,111.0],[152.5,52.5],[17.5,117.5],[160.5,57.0],[24.5,124.0],[167.0,63.5],[30.0,5.5],[8.5,68.5],[38.0,10.5],[43.0,18.0],[49.0,24.5],[57.0,30.5],[13.5,76.5],[21.0,83.5],[27.5,90.5],[65.0,35.5],[75.5,38.5],[82.5,44.5],[92.0,50.0],[97.0,56.5],[104.5,62.5],[114.0,65.5],[120.0,71.5],[127.5,77.5],[135.5,83.5],[143.5,89.5],[34.0,98.5],[41.0,105.5],[48.5,110.5],[153.0,93.0],[52.5,117.5],[58.5,124.5],[66.5,3.5],[77.0,9.0],[84.5,16.0],[93.0,19.5],[96.0,26.5],[102.5,33.0],[110.0,38.5],[117.5,45.5],[125.5,51.0],[129.5,58.5],[135.5,65.5],[144.5,71.5],[153.0,75.5],[158.5,83.0],[167.0,87.5],[6.5,93.5],[14.5,101.0],[23.5,105.5],[29.5,113.5],[37.0,121.0],[43.0,3.0],[49.5,10.0],[59.0,14.0],[65.5,21.0],[75.0,25.5],[84.5,28.0],[89.5,35.5],[97.0,42.5],[104.5,48.5],[113.5,53.5],[4.0,116.0],[11.0,124.0],[17.5,6.5],[24.5,13.0],[31.5,19.5],[39.0,26.5],[164.0,97.0],[136.0,51.0],[144.0,57.0],[149.5,64.5],[158.0,67.5],[162.5,75.0],[3.5,77.5],[106.0,71.0],[60.0,93.0],[68.5,98.5],[10.0,85.0],[74.5,121.5],[75.0,105.5],[66.5,44.5],[74.5,50.5],[82.0,1.5],[82.0,56.5],[17.5,92.0],[89.0,62.5],[49.5,36.5],[117.5,30.0],[129.0,42.0],[64.0,117.5],[107.0,26.0],[60.0,62.5],[74.5,17.0],[57.5,41.5],[147.5,82.5],[163.0,2.5],[68.0,68.0],[114.0,11.0],[85.0,78.0],[50.5,56.5],[102.0,124.5],[92.5,82.5],[49.0,87.5],[97.5,106.5],[88.0,8.5],[122.0,37.0],[98.0,89.5],[5.0,101.0],[111.5,77.5],[96.0,67.0],[118.5,60.0],[35.5,44.0],[24.0,98.0],[124.0,65.0],[39.5,113.0],[120.5,15.0],[122.0,108.0],[141.0,106.0],[128.0,113.5],[66.5,28.5],[8.0,34.0],[68.0,11.0],[135.5,73.0],[58.0,23.0],[150.0,116.5],[57.0,6.0],[2.5,13.0],[93.5,12.5],[118.5,77.5],[38.5,48.5],[31.5,103.5],[31.0,28.5],[67.0,123.5],[101.0,19.5],[80.0,71.5],[44.5,122.0],[45.0,50.5],[107.0,4.0],[51.5,1.5],[115.5,102.5],[71.5,31.0],[109.5,32.5],[48.5,30.5],[125.5,17.5],[31.0,71.5],[139.5,77.5],[103.0,109.5],[147.5,8.5],[129.0,70.0],[44.0,117.5],[105.0,55.5],[29.0,39.5],[155.5,120.5],[57.0,110.5],[0.0,28.5],[126.5,83.5],[12.5,37.5],[32.0,13.5],[17.5,13.5],[75.0,32.5],[152.5,58.5],[52.0,18.5],[128.5,87.5],[73.5,71.5],[146.0,96.0],[160.0,22.5],[75.5,1.5],[90.0,56.5],[81.0,108.5],[44.5,29.5],[23.0,65.5],[102.0,93.5],[60.5,68.5],[65.5,81.0],[122.0,95.5],[73.5,44.5],[128.0,3.5],[33.5,108.0],[32.0,125.5],[104.0,76.5],[140.5,30.5],[165.0,9.0],[157.5,123.0],[134.0,120.5],[2.5,123.0],[9.5,105.5],[96.5,36.5],[112.0,5.5],[52.5,93.0],[143.0,2.5],[69.0,82.5],[153.5,16.5],[14.5,41.0],[50.5,42.5],[21.0,112.0],[160.0,89.5],[120.5,81.0],[80.0,34.5],[135.0,44.5],[106.0,95.5],[48.5,93.5],[29.0,84.5],[56.0,98.5],[86.5,21.5],[167.0,41.5],[164.5,113.5],[60.5,113.5],[134.5,10.0],[137.5,13.5],[0.0,57.5],[42.5,78.5],[104.5,42.5],[83.0,50.5],[98.0,119.5],[66.0,51.5],[142.5,79.5],[134.0,27.5],[130.0,98.5],[35.5,1.5],[92.0,102.5],[119.0,121.5],[106.5,111.5],[138.0,92.5],[16.5,44.5],[167.5,69.5],[0.5,45.5],[144.5,110.5],[161.5,39.5],[89.5,41.5],[10.5,6.5],[20.0,46.5],[52.5,63.5],[48.5,122.5],[10.5,20.5],[111.0,59.5],[155.5,61.5],[137.5,59.5],[111.0,44.5],[42.5,100.5],[143.5,50.5],[23.5,4.5],[34.5,92.0],[166.0,81.5],[73.5,83.5],[80.5,21.0],[60.5,48.5],[36.5,78.5],[20.5,77.5],[138.5,17.5],[139.5,44.5],[55.5,76.5],[142.5,63.0],[28.5,67.5],[97.5,15.0],[164.5,24.5],[86.5,96.5],[162.5,51.5],[29.5,120.5],[24.5,117.5],[92.5,117.5],[120.5,54.5],[83.5,38.5],[32.5,25.5],[116.5,36.5],[95.5,32.5],[77.5,100.5],[152.5,12.5],[35.5,31.5],[52.5,106.5]],
      px: [
      'AHNzc3NzcwASEkQqKioSEgAAAAAINjY2NhsbCAgAFBQUFABycgB0VlZWVlZWVlYqAGFHNTVhAB87Ozs7HwsAAGpqampqampqAABZWVkAYEVFRUUyMhoADAwMDAwMAAAAAAANPj4+PioqDQ0ACDY2NjY2GxsIAFpaWlpaWloAAAAAAHReXl5KSkpKSjAAAAAAAABzXV1E',
      'RERERCkAAABZWT4+Pj4+Pj4UAHNeXl5eXnMAABISEhIAAAAAAAAACAgICAgIAAAAAAAAAHJFKgB0VlZWVlZWREQqAGE1NTUgAAsLCwsLCwAAak5OTk5OTjwiAABZMhoAYEUyMjIyMhoAAAAAAAAAampqamoADQ0NDQ0NAAAAAAg2NjYbGwgAWkBAQEBAQBsAAAAAABNK',
      'SkpKSkpKSjAAampqagApRERERERERCkAAABZPj4+Pj4tLS0UAHNeXl5eXkpzAAAAAAAAZ2dnZ2cAAAAAAAAAAGdnZ2dnACoqKgB0VlZWREREREQqADU1NTUgAAAAAAAAAABqTk5OTk48PCIiAAAaGhoAMjIyMjIyMhoAAAAAAABqTk5OTk5qAAAAAAAAWlpaWgAICAgI',
      'CABaQEBANTU1NRsAYWFhAABKSkpKSjAwMDAAajw8IwBEKUREREREKSkAAABZPj4tLS0tLS0CAHNeXl5KSkovAAAAAGdnSkpKSkpnAGpqagBnZ0pKSkpKZwAAAABEREREREREREQqACA1NTUHAGdnZ2dnAGpOTjw8PDw8IiIiAAAAAAAABBoyGjIyBAQAAAAAAABqTk5O',
      'Tjw8agAAAABaPy0tLVoAAAAAAABaQDU1NTU1NRsAYTIyYQAwSkpKMDAwExMAIyMjIwBEKSkpKUREEREAAAACFC0tLS0tLRQAc15eSkpKSkovAAAAAGdKSkpKSkofAGo8IwBnSkpKSkpKHwAAAAAqREREREQqKioSAAcHBwcAZ01NTU0fADw8PDw8PDwiPDwiAAAAAAAA',
      'AAQEBAQEAAAAAAAAAABqTjw8PDw8IwAAAAAtLS0tLQIAcnJyAAA1NTU1NTU1GxsAGhoaGgATExMTExMTAAAAAAAAAAARERERERERAAAAAAAAAgItLS0UFBQAL0pKSkpKSkoSAGdnAGdKSkpKOTkfACMjIwBnOTlKOTk5HwAAAAASEhISRCoqKhIAAAAAAAAAZ007Ozsf',
      'ACIiPDw8PDw8PCIMAG9vb29vbwAAAAAAAF5eXl5eXgA8PDw8PDw8IwAAAAACAgICAgByRUUqAAA1NTU1NTUbGwgAAAAAAAAAAAAAAAAAcXFxcXFxcQAAAAAAAAAAAGFhYWFhAAACAgICAgIAEi9KSkpKSi8AZ0wfAGdKSjk5OTk5ZwAAAABKSjk5OTk5HwAAAAAAAAAA',
      'EhISEgAAZWVlZWUAOzs7OzsfAAwMDAwMDAwMDAwAb1NTU1NTU29vbwAAXkREREREHgAMIzwjPDwjDAAAAAAAAAAAAAAqKioqAAAICAg1NRsbCABaWlpaWlpaAAAAAABxV1dXV1dXKgAAAAAAAABhYUVFRUVFYWEAAAAAAAAAAC8vLy9KShIAHx8fAAo5OTk5OTk5HwAA',
      'AAAEOTk5HzkfBABhYWFhYWEAAAAAAGVlSUlJSSQACzs7OzsfAAAAAAAAAAAAAAAAb1NTU1NTU0JCKQAAXkRERERERF4ADAwMDAwMAABvb29vb29vAAAAAAAAAAAAAAAICAgIAFo/Pz8/Pz8bAAAAAABxV1dXV0VFKgBsbGwAAABhRUVFRUVFMhoAWlpaWlpaABISEhIS',
      'EgAAAAAAAAAfOTk5OTkfCgAAAAAABAQEBAQEAABhRkZGRkZhAAAAZUlJSTc3NzdlAAsLCwsLAAAAAGFhYWFhYWEAb1NTU0JCQkJCKQAAXjExRDExMR4AAAAAAAAAb29UVFRUVFQpAGxsbGxsbGxsbAAAAAAAWj8/Py0tLS0bAFdXVwBxV0VFRUVFKgBsPiQAAABhRUVF',
      'MjIyMhoAWj8tLS0aAAAAAAAAAABnZ2dnZwAKHx8fOQoKAFJSUlIAAAAAAAAAAGFGRkZGNDQgAAAAZUk3Nzc3NzckAAAAAAAAAAAAAGFGRkZGNCAADEJCQkJCQkJCKQAAREQxMTExMR4AAAAAAABvVFRUVFRUQkIpAGxQUFBQUD4+PmwAAAAAWj8tLS0tLS0bAFc+FwBF',
      'RUVFRUVFKgAkJCQAAAAFMjIyMjIyMhoALS0tLS0CWlpaWlpaAGdMTExMTGcACgoKCgAAUj8/Pz9SUlIAAAAAAGFGNDQ0NDQgAAAANzc3Nzc3NzckAGpqampqampqAGFGNDQ0NDRhAEJCQkJCKSkpDAAABAQxMR4xHgQAAAAAAABvVFRUQkJCQkIpAGxQPj4+Pj4+PiQA',
      'AAAALS0tLS0tLRsbADIyFwAPD0UqRUUqDwAAAAAAAAAABRoaMjIFBQUAAgICAgIAPz8/LS0VAGdMTExMTDtnAAAAAABSPz8/LS0tLRQAAAAAADQ0NDQ0NDQgAAAANzc3Nzc3JCQIAGpOTk5OTk4jAAc0NDQ0NDQgAAwMDEIpKSkMAAAAAAAEBAQEBABhYWFhAABCQkJC',
      'QkJCQkIpAD4+Pj4+Pj4+PgkAAAAAAi0tLS0tGxsbABcXFwAAAA8PDw8PAAAAAAAAAHJyAAUFBQUAAAAAAAAAAABaLS0tLS0CAGdMTEw7OzsfAG1tbQBSPy0tLS0tLRQAcnJyAAcgNCA0NAcHAAAACAg3NzckJCQAak5OPDxOTjw8agA0NDQ0NCAHAAAAAAwMDAwAAFJS',
      'UlIAAAAAAGE1NTUHAAAMQkJCQkIpDAwMAAkJCQk+JD4kCQBnZ2dnAAItLS0bAgICAAAAAG9vAAAAAAAAZ2dnZ2dnACpFcgAAAABgYGBgYGBgYABaLS0tLRUAZ0xMOzs7OzsfAG0/JAAtLS0tLS0tLRQAckVFcgAHBwcHBwAAAAAAAAAICAgICAgAak5OPDw8PDw8IwAH',
      'BwcHBwcAZGRkZAAAAAAAUj8/Pz9SUlIAAAcHBwcAcXEADEJCQikMAAAAAAAAAAAJCQkJAGdKSko5ZwACAgICAAAAAAAAAG9TbwAAZ2dnTU1NTU1NZwAqKgAAAGBEREREREREHwACFS0tLRUAHzs7Ozs7OzsfACQkJAAtLS0tLS0UFAIAKioqKgAAAAAAAGpqampqagAA',
      'AAAAAAAATjw8PDw8PDw8IwAAAAAAAABkSEhISGRkZABSPz8/LS0tLRQAAAAAAAAAcVBxAAwMDAwAbGxsbGxsbGwAAAAAZ0pKSko5HwAAAAAAampqampqACkpKQAAZ01NTU1NTTs7IAAAAAAAAGBEREREREQyMmAAAgICAgIAOx87Ozs7Ox8LAAAAAAAtLS0tLRQUAgAA',
      'AAAAAAAAAABqak5OTk5OTmpqAAAAAAAADSM8PDw8PCMNDQAAAAAAAGRISEg2NjY2GwBSPy0tLS0tLRQAAAAAAAAAKj4qAAAAAABsUFBQUFA+Pj5sAAAAOUo5OTk5HwAAAABqTk5OTk4iAAAAAAAAZ01NTTs7Ozs7IABbW1sAAGBEREQyMjIyMh8AAAAAAAAACwsfHx87',
      'OwsAAAAAAAACAgICAgICAG9vb29vb29vbwBqTk48PE5OPDwhAHFxcXFxAA0jPDw8PA0AAAAAAAAAAGRINjY2NjY2GwAtLS0tLS0tFBQAYmJiYmJiACoqAAAAAABsUD4+Pj4+Pj4kAAAAHzk5OTkfCwBvbwBqTk5OTjw8agBubm4AOzs7Ozs7Ozs7IABbNRsAADIyMjIy',
      'MjIyMh8AAAAAAAAAAAALCwsLCwAAbm5ubgAAAAAAAAAAb1RUVFRUVFRCKQBqTk48PDw8PDwhAHFXV1dFcQANDQ0NDQBaWlpaWlpaADY2NjY2NjYbGwACLS0tLS0UFAIAYk1NTU1NYgAAAFxcXAAPPj4+Pj4+Pj4PAAAACwsLCwsLAG9TKQBqTjw8PDw8IgBuUycAIDs7',
      'Ozs7ICALCwAbGxsAAB8yMjIyMh8fHx8AampqampqagAAAAAAAABuU1NTU25ubgAAAABvVFRUVFRUQkJCKQBOPDw8PDw8PDwhAHFFRUVFKgAAAAAAAFo/Pz8/Py4bAAg2NjY2NhsbCAAAAi0tLRQCAgBiTU1NTTw8IABcXEg2NlwAPj4+PiQ+JA8AAAAAAAAAAAAAACkp',
      'KQA8PDw8PDw8IgAnJycACws7OzsgCwsAAAAAAAAAAAQEBAQyHx8yBAQAak5OTk5OTmoAZGRkAG5TU1NTUzs7KAAAAABvVFRCQkJCQkJCKQA8ITw8PDw8IQwMAA8PRUUqDwAAAAAAAFo/Pz8uLi4uWgA2NjY2GxsbAGpqAAICAgIAAABiTTw8PDw8IABcNjY2NhsADw8P',
      'Dw8PDwBaWlpaWlpaWloAAAAAAAAiIjwiPDwiDAAAAAAAAAALCwsLAABpaWlpaWlpAAAAAAAEBAQEAAAATk5OTk5OPCEAZDYjAG5TOzs7Ozs7KAAAAAApQkJCQilCQkJCKQA8PCE8PDw8DAAAAAAADw8PAABnZ2dnAAguLi4uLi4bGwAICAgICAgIAGpOagAAAABycgA8',
      'PDw8PDw8IAAbNjY2NhsAAAAAAAAAAFo/Pz8/Py0tLRoAAAAAAAAMDAwMDAwMAGBgYGBgYAAAAAAAaWlOTk5OTk4gAGFhYWEAAAAAAGpqTjw8PDw8PCEAIyMjAAs7Ozs7Oyg7CwAAAABCKUJCKUJCQgwMDAAMDAwMDAwMAG9vb29vAAAAAGdNTU1NZwAuLi4uLhsbGwAA',
      'AAAAAAAAACM8IwAAAHI+KgAgIDwgPDwHBwAICAgICAgAAAAAAAAAAFo/LS0tLS0tLRoAAAAAAAAAAAAAAAAAYERERERERGBgYAAAaU5OTk5OTjwgAGFFRUVhYQAAAGpOPDw8PDw8PAwAAAAAAAALOzs7OygLAAAAAAAMDAwMDAwMDAAAAAAAAAAAAAAAb1NTU1NTb28A',
      'AGdNOzs7IAAuLi4bLi4bCABRUVFRUVFRUQAjIwAAACoqKgAHBwcHBwcAAAAAAAAAAAAAAAAAAAAAAAMtLS0tLS0tLQMAYWFhYWFhYWEAAAAAYERERERERDIyHwAAaU5OPE5OPDwgAGFFMjIyBQAAADw8PDw8PCEhDAAAaWlpaQAACwsLCwsAUVFRUQAAAAAAAAAAAABi',
      'YmJiYmJiYgAAb1NTU1NTUykAADs7Ozs7IAAbGy4uLi4bAABRNjY2NjY2NlEAAAAAAAAAAAAAAAAAAABZWVlZWVkAZGRkZGRkZGRkAAAtLS0tGi0aGgBhRUVFRUVFRRgAAAAAYERERDIyMjIyHwAAPDw8PDw8PDwgADIyMjIaAFlZAAwhDAwMDAwMAGlpTU1NTWlpAAAA',
      'AABRPz8/P1FRUQAAAGFhYQBiRkZGRkZGIAAAb0FBU0FBQSkAACA7Ozs7IAAICAgICAgIAFE2NjY2NiwsLBQAZGRkZGRkZGQAAFlZWVlFRUVFRRgAZEhISEhINjY2ZAADAwMDAwMDAwBhRUVFRUVFMhgAAAAABDIyMjIyMjIyHwAAIDw8PDw8PCAgAAUFBQUFABoyWQAM',
      'AAAAAAAAaU1NTU1NPDwgaQAAAFE/Pz8tLS0tFAAAABo1GgBiRkZGRjQ0IAAAU1NBQUFBQSkAAAsLCwsLCwAAAAAAAAAAAFE2NiwsLCwsLAIAZEhISEg2NhsAAFlFRUVFRUVFMhgAZEg2NjY2NjY2IwAAAAAAAAAAAABhRUUyRUUyMhgAAAAAAAQyMjIyHx8fBAAABwcH',
      'PDwgBwcHAAAAAAAAAAAaGgAAV1dXAABpTU08PDw8PCAgIAAAAFE/LS0tLS0tFAAAAAAaGgBiRjQ0NDQ0IAAADAxBQSlBKQwAAAAAAAAAAABkZGRkZGRkAAIULCwsLCwsFABkSEhINjY2NhsAAFlFRTIyMjIyMhgANjY2NjY2NjY2IwBaWlpaWlpaWgAyMjIyMjIyMhgA',
      'UVFRAAAyMjIfHzIEAAAAAAAABwcHAAAAAFlZWVlZWQAAAFdXRDIXAAA8PDw8PDw8IDw8IAAAAC0tLS0tLS0UFABaWloAAAA0NDQ0NDQ0IAAAAAAMDAwMDAAAcnJycnJycgBkSEg2NjY2ZAACAiwsLBQUFABkNjY2NjY2GxsAADIyMjIyMjIyMgUACAg2NjYjNiM2IwBa',
      'Pz8/Pz8tGwAFMjIyMjIyGBgAUSUlUQAEBAQEBAQAZ2dnZ2dnAAAAAFlZWT8/Pz8/P1kAV0REMjIXAAAgIDw8PDw8PDwgDAAAAAItLS0tLRQUFABaLi5aAAAHBzQgNDQgBwB0dAAAAAAAAAByV1dXV1dXKgAINjY2NjY2NggAAAICAgICAgBINjY2NjYbGxsAABgYMjIy',
      'MhgYBQAAAAAICAgICAgICABaPz8/LS0tLVoAMjIyMhgFBQUAFBQUFAAAAAAAAABnSkpKSkpKZ2dnAFk/Pz8/Py0tLRQAVzIyMhcXAAAMDAwMDAwMDAwMAAAAAAACLS0tFAICAgAbGxsbAAAAAAcHBwcHAHReLwBaWloAAHJXV1dFRUVFV3IANjY2NjY2CABYWAAAAAAA',
      'AAA2NjY2GzY2GxsAAAUFBQUFBQUFAFpaWloAAAAAAAAAAABaLS0tLS0tGxsABQUFBQUAAAAAAAAAAAAAAG9vbwBnSkpKSkpKOjofAFk/Py0tLS0tLRQAFzIyBAQEAAAAAAAAAAAAAAAAAHNzc3MAAgICAgAAAAAAAAAAAGRkZAAAAAAAAC8vLwBaLhoAAHJXRUVFRUVF',
      'RSoACAgICAgIAFg+GAAAAAAAAAA2Gxs2NjYICAgAAAAAAAAAAAAAWj8/Pz9aWloAAAAAAAA/LS0tLS0bGxsAAAAAAABvb29vb29vb28AAG9TKQBnSkpKOjo6OjofAC0ULS0tLS0tLQIABAQEAAAAAGdnZ2dnZ2dnAHNzc1ZWVlZzAAAAAFFRUVFRUVFRACM3IwAAAAAA',
      'AAAAAAAaGhoAAA9FRUVFRUVFRQ8AAAAAAAAAADIyGABkZGQAAAAICAgICAgAAAAAAAAAAGRkZABaPz8/LS0tLRsAY2NjAAAtLS0tGy0tGxsAAAAAb29WVlZWVilEVikAACkpKQA6Ojo6Ojo6OjofAC0UFC0tLRQUAgAAAAAAb29vAGdNTU1NTU0fAHNWVlZWVkREcwAA',
      'UT4+Pj4+LCwsUQAjIwAAAAAAAAAAAAAAAAAAAAAPKipFRUVFDwAAZGRkZGRkABgYAGQ2NhwAAAAAAAAAAABubm5ubm5uACM2IwBaPy0tLS0tLRsAYzYbAAAtGxstLS0tAwMAAAAAb1ZWVlZWRERWRCkAAAAAAAAfOjo6OjofHx8EAAICAgICAgICAG9vb29vU0EpAGdN',
      'TU1NOzsfAHNWREREREREKQAAUT4sLCwsLCwsFAAAAGBgYGBgYGAAZ2dnZ2dnZ2cADw8PDw8PAGRkSEhISEhIZAAAABwcHBwAYmJiYgAAAG5NTU1NTU07bgAjIwAtLS0tLS0tLRsAGxsbAAADAwMDAwMDAAAAAAAAb1ZWVkRERERERCkAAAAAAAAEBAQ6Oh8fOgQAAAAA',
      'AAAAAAAAb1NTU1NTQUEpADs7Ozs7OzsfABJERERERClEKQAALCwsLCwsLCwsAgBgYEREREREMhcAZ0pKSkpKSjlnAAAAAAAAZEhISEhINjY2IwAAAAAAAAAAIEdHIAAAAG5NTU07Ozs7JwAAAAACLS0tLS0bGwIAAAAAAAAAAAAAAAAAdHR0dHQAKURERERERERERAwA',
      'AAAAAAAAAAAEBAQEBABaWlpaWlpaAAAAb1NTU0FBQUEpAB87Ozs7OwsLAAASRERERCkSEgAAAgIsLCwULBQCAGBERERERDIyFxcAZ0pKSjk5OTkfAAAAAAAAZEhINjY2NjY2CABqampqamoAACAgIAAAAG5NOzs7Ozs7JwBiYgAALS0tLRsbAgAAWFhYWFhYAFlZWQB0',
      'VlZWVikAKSlEREQpKUQMDABgYGBgYGBgYAAAAAAAAFo/Pz8/Pz8bAAAAb1NBQUFBQUEpAAsLCwsLCwAAZ2cAEhISEhIAAAAAAAACAgICAgIAYEREMjIyMjIXFxcAZ0o5OTk5OTkfAAAAAAAANiM2NjY2NjYjAABqTk5OTk5qagAAAAAAADs7Ozs7Ozs7JwBiNWIAAgIC',
      'AgICAABYPj4+Pj4YABoyGgB0VkRERCkADAwMDAwMDAwAAGBEREREREREMWAAAAAAWj8/Py4uLi4bAAAAQUFBQUFBKQwMAAAAAAAAAABnSh8AAAAAAABqampqagAAAAAAAAAAMjIyMjIyMhcyMhcAOTk5OTk5OTkfAAAAAAAACAgINjY2IyMjAGpOTk5OTk5OTmpqAG5u',
      'AAs7Ozs7OycnJwAaGhoAAAAAAAAAWFg+PjIyMjI+WAAaGgBERERERCkAAAAAAAAAAAAAYERERERERDExMR4AAAAAWj8uLi4uLi4bAAAADEFBQUFBDAAAWlpaWlpaWgAfHx8AAABqampOTk5OTmoAUVFRUQAABAQEBDIyMjIyBAQABAQ5OTk5Hx8EAGdnZ2cAAAAACAgI',
      'CAgIAGpOTk5OTjw8PDwiAG5TbgALCwsLCwsLCwAAAAAAAAAAAAAAWD4yMjIyMjIyGAAAAAApRERERBIAb29vb29vb28AYEREMTExMTExMR4AAAAALi4uLi4uLhsbAG9vAAwMDAwMAABaPz8/Pz8tGwAAAABqagBqTk5OTk5OPCMAUS0tFAAAAAAAAAQEBAQEAAAAAAAE',
      'BAQEBAQAZ01NTU1nZ2cAAAAAAAAAACI8PDw8PDw8PDwiACgoKAAAAAAAAAAAAABhYWFhYWFhAAAABTIyMjIyMjIyBQAAAAASEhISEgBvU1NTU1NTUykAHjExMTEeMTExMR4AAAAALi4uLi4uGxsbAG9TbwAAAAAAUgBaPz8/LS0tLVoAAGpOIQBqTk5OPDw8PCMAFBQU',
      'FAB0dHR0dAAAAAAAaGhoaGgAAAAAAABnTU1NTU07Ox8Ab29vb29vAAw8IiI8PDw8DAwMAAAAAAAAAFlZWQBhYWFFRUVFRTMaAAAAAAUYGDIyMjIFAAAAAAAAAAAAAG9TU1NTU1NCQikAMR4xMR4xMTExBAQAAAAABy4uLi4bBwcHACkpKQAAUlJSFABaLS0tLS0tGxsA',
      'ADw8IQANPDw8PDw8PA0AAAAAAAB0Xl5eXnR0AGhoTU1NTU1oAGRkZABnTTs7Ozs7Ox8Ab1NTU1NTbwAMDAwMDAwMAAAAcXFxcXFxABotGgBhRUVFMzMzM0UaAGZmAAAFBQUFBQUAAG9vb29vb28AAG9TU1NCQkJCQikABAQEBAQEBAQEAAAAAAAAAAcHBwcHAAAAAAAA',
      'AAAAUi0tFAACLS0tLS0bGxsAACEhAAAADSMjIyM8DQAAAAAAAAB0Xl5eXl4pAGhNTU1NTU0fAGQ2GwA7Ozs7OzsfOwsAb1NTU1NTQW8AAAAAAAAAAHFxV1dXV1cqAAAaGgBhRTMzMzMzMzMaAGZKZgAAAAAAAAAAb1NTU1NTUykAAEJCQkJCQkJCQgwAAAAAAAAAAAAA',
      'AG9vb29vAAAAAAAAAGlpaWlpaWkAFBQUAAAALS0tGy0tGxsAAAAAbm4AAA0NDQ0NAGBgYGBgYAB0Xl5eXkQpAGg7O007OzsfABsbGwALCzs7OzsfHwAAb1NTU0FBQSgAWVlZAABxcVdXV1dXRUUqcQAAAAAaMzMzMzMzMzMHAB8fHwAAAGpqamoAb1NTU1NTQykAAClC',
      'QkJCQikpDABkZGQAb29vAG9vb1NTU1NTbwAAAABpaU5OTk5OTiAAAAAAbGwAGxstLS0tLQIAAAAAblNuAAAAAAAAYEVFRUVFGQBEXl5ERCkpAE1NOzs7OzsfAAAAAAAAAAsLCwsLCwBvU1NBQUFBQSgAWSwaAABxV1dFRUVFRSoqKgAAAAAzGhoaMzMzMwcAAAAAAAAA',
      'AGpOTiEAb1NTU0NDQykAAEIpQkJCKSkpAGQ2NhsAb1UpAG9TU1NTU0FBKQAAAABpTk5OTk5OTk5paQBsPiQAAgICAgICAgAAAAAAKCgoAHFxcQBgRUVFRTIyGQApREREREQSAAs7OzsfOx8LAFtbW1tbWwAAAAAAAAAoQUFBQUFBQQwAGhoaAABFRUVFRUVFKkVFKgAA',
      'AAAHBwcHBwcHBwBnZ2dnZ2dnACEhIQBvU1NDQ0NDQykAAAwMDAwMDAwMABsbGxsAKSkpAG9TQUFBQUFBKQAAAABpTk5OTk48PDw8IABsJCQAAAAAAAAAAABqampqAAAAcT4+KgBgRTIyMjIyGQBEKUREEhIAAAALCwsLCwsAW0dHR0dHR1tbWwAAAAAMKEFBQUFBKAAA',
      'AAAAAAAPDw9FRUVFRUUPDwAAAAAAAAAAAAAAAGdKSkpKSh86ZwAAAAApQ0NDQ0NDQxEAAAAAAAAAAAAAAAAAAAAAAAAAAEFBQUFBQSlBKQAAAAAgPDw8PDw8PDw8IAAkAAAAAAAAAGpqampPT09PamoAKioqKgAyMjIyMjIyGQASEhISAABubgAAAAAAAAAAW0dHR0dH',
      'NTU1GwBjY2MAKCgoKEFBDABxcXFxcQAAAAAPDw8PDw8AAFFRUVFRUVFRUQAAZ0pKSkpKOjpKOmcAAABDKUNDQ0NDKQAAWlpaWlpaWgBXV1dXV1dXV1dXAAwMQUFBQSkMDAAAAAAgPCAgPDw8PDwHBwAAZmZmZmZmAGpPT08+Pj4+TyMAAAAAAAAZGTIZMjIEBAAAAAAA',
      'AG5NJwAAcXFxcXEACEdHNTU1NTU1GwBjNhsADAwMDAwMAHFWVlZWVnFxcQAAAAAAAAAAUTc3Nzc3LCwsFAAAZ0pKSjo6Ojo6Oh8AAAAREREpKUNDEQBaPz8/Py0tGwBXPDw8PDw8PDwXAAAADAwMDAwAAAAAAAAHBwcHBwcHBwcAAGZmSkpKSjkfAGpPPj4+Pj4+PiMA',
      'AAAAAAAEBAQEBAQAAABra2trACcnJwAAcVZWVkRxABs1NTU1NTU1CAAbGxsAAAAAAAAAcVZWVlZWRERWRHEAYWFhYQAAUTcsLCwsLCwsFAAAHzo6Ojo6Ojo6OgYAAAAAAAARERERAFo/Pz8tLS0tGwBXPDwsLDw8LCwXAGdnAAAAAABhYWFhYQAAAAAAAAAAAAAAZkpK',
      'Sjk5OTkfACM+Pj4+Pj4+Pg0AAAAAAAAAAAAAAABra2tQUFAjAAAAAAAAcUREREQqABsbNTU1GwgIAAAAAAAAAHJycnIAcVZWVkRERERERCkAYTIyGgAALCwsLCwsLCwsFAAAHx86OjofHzo6BgBqampqagAAAAAAAFotLS0tLS0bGwBXPDwsLCwsLCwXAGdKZwAAAGFF',
      'RUVFRWFhYQAAAABhYWEAZkpKOTk5OTkfAD4jIyM+Pj4+DQAAampqampqagAAa2tQUD4+Pj5QawAAAAAAD0RERA8PAAgICAgICAAAaGhoaGhoAHJFRSoAKURERERERERERBIAGhoaGgAAAiwsLCwULBQCAgAABgYGBgYGBgYGAABqTk5OTmpqagAAAD8tLS0tLRsbGwA8',
      'LCwsLCwsLCwBAB8fHwAAAGFFRUVFRUUyGgAAAAAaNRoAZko5OTk5OTkfAA0NDQ0NDQ0NAGpqTk5OTk48IAAAa1A+Pj4+Pj4+IwAAAAAAAA8PDwAAAAAAAAAAAABoTU1NTU0fACoqKioAKSlEREQpKUQSEgAAAAAAAAAAAAICAgICAgIAAAAAAAAAAAAAAAAAAGpOTk5O',
      'Tk48IQAAAAItLS0bLS0bGwAsFywsLCwsFwEAAAAAAAAAAGFFRUUyMjIyGgAAAAAAGhoAOTk5OTk5HwQEAAAAAAAAAAAAak5OTk5OTk48IAAAIz4+Pj4+Pj4+DQBvb29vbwAAAABvb29vb29vbwBoTU1NTU1NaAAAAAAAEhISEhISEhIAAABaWlpaWlpaAAAAAAAAAABh',
      'YWFhYWEAYWFhYWFhAGpOTk48PDw8IQBubgACGy0tLQICAgABARcsLCwsAQBxcXFxcXFxAAUyMjIyMjIyBQBaWlpaAAAABDk5BAQEBAAAAAAAAAAAAABqTk5OTk48PDw8IAAAPiMjIz4+Pj4jAG9TU1NTU29vAG9TU1NTU1NBKABoOztNOzs7HwAAAAAAAAAAAAAAAAAA',
      'Wlo/Pz8/Pz8bAAAAAAAAYWFGRkZGRiAAYUVFRTIgACE8PDw8PDw8IQBuU24AAgICAgAAAAAAAAEBAQEBAHFWVlZWVlZWcQAFGhoaGjIFAFo/Pz8/WloAAAQEAAAAAABtbW1tbW1tAAAgPDw8PDw8PDw8IAAADQ0NDQ0NDQ0NAG9TU1NTU0EpAG9TU1NBQUFBKABNTTs7',
      'Ozs7HwBhYWFhYWFhYWEAAABaPz8/Pz8tLS0bAHJycnIAYUZGRkY0NCAAYTIyMjIgADwhISEhIQwMDAAoKCgAAAAAAABgYGBgAAAAAAAAAHFWVlZWVlZERHEABQUFBQUAWj8/Py0tLS1aAAAAZWUAbW1RUVFRUVEkAAAgPCAgPDw8PDwgDAAAAAAAAAAAAAAAAG9TU1NB',
      'QUEpAG9TQUFBQUFBKAAfOzs7HzsfCwBhR0dHR0dHRyAAAABaPz8tLS0tLS0bAHJFRSoAYUY0NDQ0NCAAIDIyMiAgAAwMDAwMDAAAAAAAAAAAAGBgYGBFRUVFYGBgAAAAAHFWVlZERERERCkAAAAAAAAAWj8tLS0tLS0bAGVlNyQAbVFRUT8/Pz8kAAAMDAwMDAwMDAwM',
      'AABkZGRkZGRkAAAAb1NTQUFBQUEpAEFBQUFBQUFBKAALCwsLCwsLAGFHR0dHR0dHNSAAAAAtGy0tLS0tLS0HACoqKioANDQ0NDQ0NCAABwcHBwcHAAAAAAAAAGNjY2NjY2NjAGBFRUVFRUVFRTIaAAAAAAxERERERERERCkAAFpaWgAALS0tLS0tLS0bAGU3JCQAbVE/',
      'Pz8/Pz8kAAAAAAAAAAAAAAAAAGRISEhISEgbAAAAKUFBQUFBQUEpAChBQUFBQSgoKAAAAAAAAAAAAGFHRzU1NTU1NSAAAAAtGxstLS0bGwcAAAAAAAAAByA0IDQ0BwcAAAAAAAAAAGtra2sAY0hINjY2NjYbAGBFRUVFRTIyMjIaAGdnZwBERERERCkpKSkAAFo1GwAA',
      'Ai0tLS0tGxsCACQkAAAAPz8/Pz8/Pz8kAF9fX19fX19fAAAAZEhISDY2NjYbAAAAQSlBQUFBQSkRAAwMDAwMDAwMDABycnJycnJyAAc1NTU1NTU1NSAAAAAHBwcHBwcHBwAAY2NjY2NjAAcHBwcHAAAAWVlZWVlZAGs+PioAYzY2NjY2NjYbABoyMjIyMjIyMjIaAGdK',
      'HwAMDAxEKSkpDAwAABsbGwAAAAItLS0bGwIAAAAAcnIACT8/Pz8/JCQkAF9EREREREQeAAAAZEg2NjY2NjYbAAAAQSkpKSlBQREAAAAAAAAAAAAAAAByUFBQUFBQcgAHNTU1NSAgBwcAAAAAAAAAAAAAAGNjR0dHR0dHYwAAAAAAAFlZRUVFRUUYACoqKioACDY2NjY2',
      'NjYIAAQEBBoyMjIyMhoEAB8fHwAAAAAMDAwMAAAAAAAAAABnZwACAgICAgBycnJyVyoAAAk/Pz8kJCQJAF9ERERERDEeAAAANjY2NjY2NjYbAAAAEREREREREQBvb29vb28AAAAAAHJQUFBQUFBQPnIABwcHBwcHAAB0dHR0dHR0dHQAY0dHR0dHNTU1GwAAAAAAAFlF',
      'RUVFRUUyWQAAAAAAAAgICDY2GwgAAAAAAAQEBAQEBAQAAAAAAAAAYmIAAAAAAGpqampqAGdKHwAAAAAAAHJXV1dXV1dycgAJCQkJCQkAAF9EREQxMTEeAAAACDY2NjY2GxsIAAAAAAAAAAAAAG9TU1NTUykAZ2dnAHJQUD4+Pj4+PioAAAAAAAAAAHReXl5eXl5eXjAA',
      'Y0dHNTU1NTU1CAAAAAAAAFlFRUUyMjIyGABqampqagAAAAgICABpaWlpaQAAAAAAAABgYGBgYGAAYkdiAGpqak5OTk4jAB8fHwAAAAAAcldXV1dXPj4+KgAAAAAAAAAAX0REMTExMTEeAAAAAAg2NjYbGwgAampqampqamoAb1NTU1NTUykAZ0ofAD4+Pj4+Pj4+Pg0A',
      'AAAAAAAAAHReXl5eXl5ERDAANRs1NTU1NTUbAAAAAAAAAAUyMjIyMjIyBQBqTk5OTmpqAAAAAGlNTU1NPGkAAGBgYGBEREQeMR4AIDUgAGpOTk5OTk48agAAAAAAAAAAcldXPj4+Pj4+KgAAAAAAAAAAHjExMTExMTEEAGFhYQAICAgICAAAak5OTk5OTiMAb0FBU0FB',
      'QSkAHx8fACoqPj4+PioqDQAAAAAAAAAAAHReXl5ERERERDAANRsbNTU1GxsIAGJiYmJiAAAYGBgYGDIYAGpOTk5OTk5OamoAaU1NPDw8PCAAAGBERERERDExRDFgACAgAGpOTk48PDw8IwBhYWFhYWEADz4+Pj4+KioPDwBqampqamoABB4xMTExMR4AYUVFGgAAAAAA',
      'AABqTk5OTk5OPCMAU1NBQUFBQSkAAAAAAA0NDQ0NDQ0NAFlZWVlZWVlZABNERERERERERDAACAgICAgICAgAYkZGRjQ0YgAFBQUFBQUFAGpOTjw8PDw8PCMAPDw8PDw8PCAAAGBEREQxMTExMTEeAAAAACM8PDw8PDw8DABhRUVFRUVhACo+Pj4+Dw8AAGpPT09PT09q',
      'AAQEHh4xMQQAGhoaGgAAZGRkAABqTk5OPDw8PCMAKUFBQSlBDAwAAAAAAAAAAAAAAAAAWT4+Pj4+LS0tWQBERERERDAwMBMAAAAAAAAAAABiRjQ0NDQ0IAAAAAAAAAAAAA08PDw8PDw8PCMADAwMPDw8IAwAAAQxMTExMTExMTEeAAAAAAwMDCMjIzwjAGFFRUVFMjIa',
      'AA8PDw8PAAAAak9PT09PT09PagAABAQEBAAAAAAAAAAAZDYjAAAMPDw8PDw8PCMADAwMDAwMAAAAaWlpaWlpaQBsbGwAWT4tLS0tLS0tFQAwREREMDAwEwBaWlpaWlpaWgA0NDQ0NDQ0IABxcXFxcXFxAAANPDw8PCMjDQ0AAAAADAwMDAAAAAAEBDExHh4xMQQEAAAA',
      'AAAAAAwMDAwMAGFFMjIyMjIaAAAAAAAAcnIAak9PT09PPT09PWoAAAAAAG9vb29vb28AIyMAAAAADCMjIyMMDAwAAAAAAAAAaWlpTU1NIDtNIABsPiQALS0tLS0tLS0tAgATExMTExMTAFo/Pz8/Pz8/GwAHNDQ0NDQgIABxVlZWVlZWcXEADQ0NDQ0NAABqampqAAAA',
      'AGRkZGQAAAQEBAQEBAAAZ2dnZ2dnZwAAAAAAADIyMjIyMjIaAAAAcnJyRSoAIz09PT09PT09PSMAAAAAb1NTU1NTU0FvAABkZGQAAAwMDAwAAAAAAAAAAABpTU1NTU07O007IAAkJCQAAgICAi0VLRUCAAAAAAAAAAAAAFo/Pz8/Py0tLVoABwcHBwcHBwBxVlZWVlZW',
      'RERxAAAAAAAAampOTk5OamoAZEg2NjZkAAAAAAAAAABnSkpKSkpKO2cAAAAAABoaMhoyMgcHAAAAckVFDw8AIz0jIz09PT0MDAwAAAAAb1NTU0FBQUEpAGRISDZkZAAAAABwcHBwcHBwcABpTU1NOzs7Ozs7IAAAAAAAAAAAAAICAgIAYWFhYQAAZGRkAAc/Py0tLS0t',
      'LRsAAAAAAAAAAABxVlZWREREREQqAAAAAGpqTk5OTk5OPCEANjY2NjYIAGdnZ2dnZwBnSkpKOzs7Ox8AAAAAAAcHBwcHBwAAAAAADw8PAAAADAwMDAwMDAwAAAAAAAAAb1NBQUFBQUEpAGQ2NjY2HQBwcHBPT09PT089KgAgOzs7Ozs7Ozs7IABhYWFhYWFhAAAAAABh',
      'MjIyGgAAZDY2ZAAbLS0tLS0tLQcAWlpaWlpaWgASREREREREREQqAAAAAGpOTjw8PDw8PCEACAgICAgAZ0pKSko7HwBnSjs7Ozs7Ox8AAAAAAAAAAAAAAABkZGRkAAAAAAAAAAAAAAAAAABvb29vb28AQUFBQUFBQUEpAB02NjY2HQBwT09PT09PPT0qKgAgIDs7OyAg',
      'OzsgDABhRUVFRUVFYWEAAAAFBQUFBQAAHBwcHAAbGy0tLRsbGwBaPz8/Pz8tFQAAREREREQqKioqAAAAADw8PDw8PDw8PAwAAAAAAAAAZ0pKSko7HwA7Ozs7Ozs7Ox8AaWlpaWlpaQBkZGRISEhIZGQAZmZmZmZmZmYAb29VVVVVVSkADEFBQUFBKQwMAAgICAgICABw',
      'T089PT09PSoqKgAMDAwMDAwMDAwMAGFFRTIyRUUyMhoAAAAAAAAAAAAAAAAAAAAHBwcHBwcHBwBaPz8/LS0tLVoAEhISRCoqRBISAAAAAAwMPDw8PCEhDAAAAAAAAAAAO0o7Ozs7HwAfOzs7OzsfHwsAaU1NTU1NIABkSEhINjY2NhsAZkpKSkpKSh8Ab1VVVVVVVSkA',
      'AAwMDAwMDAAAAAAAAAAAAAA9PT09PT09Kj09KgAAAAAAAAAAAAAAAGFFRTIyMjIyMhoAWFhYWFhYWFhYWAAAAAAAAAAAAAAAAABaLS0tLS0tFRUAAAAAEhISEgAAAAAAAAAADAwMDAwMAABvb29vb28ACws7OzsfCwALCwsLCwsLCwBpTU1NTTw8IABkSDY2NjY2NhsA',
      'ZkpKSkpKOR8Ab1VVVVVDQ0NvAAAAAAAAAABxcXFxcXFxcQAMDD09PT09DAwMDAAAAAAAAAAAbW1tAEUyMjIyMjIyMgUAWEREREREREQyFwBsbGxsbGxsbGxsAAA/LS0tLS0VFRUAUlJSAAAAAGRkZGRkZGQAAAAAAAAAb29UVFRUKURvAAALCwsLAAAAAAAAAAAAAABp',
      'TTw8PDw8IAA2NjY2NjY2GxsAZkpKSjk5OR8Ab1VVQ0NDQ0MpAGNjYwBxcXFWVlZWVlZEKQAAAAwMDAwMAAAAAABnZ2dnZ2cAbT8kADIaMjIyMjIaGgAAWEREREREMjIXFwBsUFBQUFA+Pj4kAAAtLS0tFS0tFRUAUi0tUgBkZEhINjY2NhwAbW1tAABvVFRUVFRERFRE',
      'bwAAAAAAampqagAAAAAAAAA8PDw8PDw8IAA2NjY2NjYbGwgASko5OTk5OR8AKUNDQ0NDQ0MpAGM2GwBxVlZWVlZWREREKQBvbwAAAAAAZ2cAZ2dKSkpKSh8AJCQkADIyGjIyMjIFBQBYREQyMjIyMhcXFwBsUD4+Pj4+Pj4kAAACAgItLS0tAgIAFBQUFABkNjY2NjY2',
      'NhwAbT8kAABvVFRUREREREREKQAAAABqPDw8DAAAAAAAAAAHIDwgPDwHBwAICAg2NhsbGwBmOTk5OTk5OR8AQylDQ0NDQykRABsbGwBxVlZEREREREREKQBvU28AAABnSh8AZ0pKSkpKOTlnAAAAAAUFBQUFBQUAAAAyMjIyMjIyFzIyFwA+Pj4+Pj4+Pj4IAAAAAAAC',
      'AgICAAAAAAAAAAAINjY2NjY2NhwAJCQkAAAMREREREREREREKQAAAAAMDAwMAHJyAAAAAAAABwcHBwcAAAAAAAAICAgICAAfHzk5OTk5Hx8AQykpKSlDQxEAAAAAAAAMRERERClEREREKQAoKCgAAAAfHx8AZ0o5OTk5OTkfAAAAAAAAAAAAAABYWAAEBAQEMjIyMjIE',
      'BAAICAgIPiQ+JAgAAGdnZ2cAAAAAZ2dnZ2dnZwAACAgICAgICAgAAAAAYWEAKURERCkpREQMDAAAAAAAAAAAckUrAFdXV1dXAAAAAABiYmJiYmIAAAAAAAAEBB8fHzk5BAQAEREREREREQAAYWFhYQAADAxEKUREREQpDAAAAAAAAAAAAAAAOTk5OTk5HzkKAGBgYGBg',
      'YGBgAFhFGAAAAAAABAQEBAQAAAAAAAAACAgICABnZ0pKSkpnZwBnSkpKSkpKOmcAAAAAAAAAAAAAAABhRRoADAwMDAwMDAwAAABhYWFhYWEAKysAVz09PT09V1dXAGJHR0dHR0diYgBRUVEAAAQEBAQEAAAAAAAAAAAAAABhRUVFRWFhAAAMDAwMDAwMAABpaWlpaWlp',
      'aQAAOR85OTk5HwoAYEVFRUVFRUUZADIyGABqamoAAAAAAAAAYGBgYGBgAAAAAGdKSkpKSjk5HwBnSkpKOjo6Oh8AUVFRUVFRUVFRUQAyMhoAAAAAAAAAAAAAYWFGRkZGRiAAAABXPT09PT09PSwXAGJHR0dHR0c1IABRJSVRAAAAAAAAWlpaWlpaWlpaAGFFRUVFRUVF',
      'YWEAAAAAAAAAAGlNTU1NTU1NIAAACgoKCgoKCgBgRUVFRUVFMjIZABgYAGo8PCMAYWFhAGBgSkpKSkpKYGBgAGdKOTk5OTk5HwBnSjo6Ojo6Oh8AUTc3Nzc3LCwsFAAaGhoAAABZWVkAAGFhRkZGRkY0NCBhAFc9PT09PSwsLCwXAGJHRzVHRzU1IAAUFBQUAAAAAABa',
      'Pz8/Pz8tLS0aAGFFRTIyMjIyMhoAWlpaWgAAaU1NTU1NTTs7IAAAAAAAAAAAAABgRUUyMjIyMhkZYAAAACMjIyMAYTUaAGBKSkpKSko6OjofADk5OTk5OR85HwA6Ojo6Ojo6Oh8AUTcsLCwsLCwsFAAAAAAAAABZLRoAAGFGRjQ0NDQ0ICAgABcsLCwsLCwsLCwXADU1',
      'NTU1NTU1IAAAAAAAampqAABaPy0tLS0tLS0aADIyMjIyMjIyMhoAWi4uGwAAaU1NTTs7Ozs7IAAAb29vb29vbwAyMjIyMjIyGTIyGQAAAAAAAAAAGhoaAGBKSjo6Ojo6OjofADkfOTk5OR8EBAALOjo6OjofCwsAAiwsLCwsLCwsAgAAAAAAAAAaGhoAADQ0NDQ0NDQg',
      'NDQgAAQEBBcsLCwsLBcXACA1NTU1NTUgBwBqampqTk4jAAAtLS0tLS0tLS0aABoaMjIyMhoaBQUAGxsbGwAAOzs7Ozs7Ozs7IAAAb1NTU1NTKAAEGTIyMjIyMjIZBABnZ2dnZ2cAAAAAAB86Ojo6Hzo6OjoEAAQEBAQEBAQAAAAACwsLCwsLAAAAAAICAiwULBQCAGRk',
      'ZGRkZAAAAAAAAAcHNDQ0NDQ0NAcHAAAAAAQEBAQEBAQEADU1NTU1ICAgAGpOTk5OPDwjAAAtLS0tLRotGgMDAAUFBQUFBQUFAAAAAAAAAAAAIDs7Ozs7ICAgIAAAb1NTU1NTU28ABAQEBAQEBAQEAGdLS0tLS0tnZ2cAADofOjofOjo6BAQAAAAAAAAAAABXV1dXAAAA',
      'AAAAampqAAAAAAICAgIAZEhISEhISGQAYWFhYQAABwcHBwcHBwAAZ2dnZwAAAAAAAAAAAAcHBwcHBwcHAGpOTk5OPDwjAAADAwMDAwMDAwAAAAAAAAAAAAAAZ2dnZ2dnZ2cAOyA7OzsgDAwMDAAAbzs7Uzs7OygAAAAAAAAAAAAAAGdLS0tLS0s6Oh8AAAQEBAQEBAQE',
      'AABXV1dXV1dXAFc+Pj4+V1dXAGpqTk5OampqAAAAAABkSEhINjY2NhsAYTIyMmEAAAAAAAAAAABnSkpKSmdnZwAAAAAAAAAAAAAAAAAAAGpOPDw8PDwjAAAAAAAAAAAAAABaWlpaWlpaWgBnTExMTExMOx8ADAwMDAwMAAAAAAAAU1M7Ozs7OygAAAAAAAAAAAAAAGdL',
      'S0s6Ojo6Oh8AAAAAAAAAAAAAV1c+Pj4+Pj4XAFc+Pj4+PiwXAGpOTk48PDw8amoAAABkSDY2NjY2NhsABQUFBQUAAAAAAAAAAGdKSkpKSjs7HwAAAAAAAAAAAABaWlpaADw8PDw8PCMMAAAAAAAAAAAAAFo/Pz8/Py0tGwBnTExMOzs7Ox8AAAAAAAAAc3Nzc3MADDs7',
      'Oyg7KAwAAGdnZ2dnZ2dnAAY6Ojo6Ojo6Oh8AAAAAAAAAAAAAVz4+Pj4+PiwXAFc+Pj4+LCwXAGpOPDw8PDw8PCEAAAA2NjY2NjY2GxsAAAAAAAAAAAAAAAAAAGdKOzs7Ozs7HwBhYWFhYWFhYQAbLi4bACMjPCM8DAwAAGlpaWlpaWlpAFo/Pz8tLS0tGwBnTDs7Ozs7',
      'Ox8AYWFhAHNzVVVVVVVzAAwMDAwMDAAAAGdLS0tLS0tLZwAGOjo6Oh8fHwYAAAAAAAAAAAAAVz4+LD4+LCwXACwsLCwsLCwBAAc8PDw8PDw8PCEAAAA2NjY2NjYbGwgAY2NjY2NjY2NjAAAAAAs7Ozs7Ox87CwBhRUVFRUVFIAAAGxsbAAwMDAwMAABpaU1NTU1NTTsg',
      'AFotLS0tLS0bGwA7Ozs7Ozs7Ox8AYUUaAHNVVVVVVVUpAAAAAAAAAGFhAGdLS0tLS0s7O2cAOjo6Hx8fBgAAcXFxcXFxcXEALCwsLCwsLCwXACwXLCwsAQEAAAAHISE8PDw8BwcAAAAICDY2NhsbGwBjR0dHR0c2NjYbAGpqagALOzs7Ox8fAGFFRTU1RUU1NWEAAAAA',
      'AAAAAAAAAGlNTU1NTU07OzsgAD8tLS0tLRsbGwAfOzs7OzsfHx8AMjIaAHNVVVVVREREcwBjY2MAYUUaAGdLS0s7Ozs7Ox8ABgYGBgYGAABxVlZWVlZWVioABCwsLCwsLBcEAAEBAQEBAABkZGQABwcHBwcHAAAAAAAAAAgICAgICABjRzY2NjY2NjYbAGo8PGoACwsL',
      'CwsLAGFFRTU1NTU1NSAAAAAAAAAAAAAAAGlNTTs7Ozs7OzsgAC0tLS0bLS0bAgALCwsLCwsLCwsAGhoaAHNVVUREREREKQBjNRsANTUaADs7Ozs7Ozs7Ox8AAAAAAAAAAHFWVlZWVlZERERxAAQELCwXBAQAAAAAAAAAAGQ2NhwAAAAAAAAAAGFhYWFhAAAAAAAAAAA2',
      'NjY2NjY2NjYIACMjIyMAAAAAAAAAAAc1NTU1NTU1NSAAaWlpaWlpaWlpAAw7Ozs7IDs7OzsgAC0bGy0tLQICAAAAAAAAAAAAAAAAAAAAABFEREREREREKQAbGxsAGhoaAB87Ozs7Ox8fHwsAAAAAAAAAAHFWVkREREREREQqAAAABAQEAAAAcXFxcXFxABwcHBwAZWVl',
      'AGFhYUVFRUVFYQAAUVFRUQA2NjY2Nhs2CAgAAAAAAAAAAABtbW1tbQAHNTU1NTUgICAAaU1NTU1NTU0oaQAgOzsgOzs7OyAMAAICAgICAgAAAFpaWlpaWgAAb29vb29vAAApREREREQpEQAAAAAAAAAAAAsLCws7Hx8fCwAAYGBgYGBgAA5EREREKkREREQqAGZmAAAA',
      'AHFxVlZWVlZWcQAAAABlNzckAGFFRUVFRUUyGgAAUS0tFAAICAgICAgIAAAAcnJycnJycgBtUT8/P20AIDU1NTUgICAAaU1NTU1NTTs7KAAMDAwMDAwMDAwAAAAAAAAAAABaWj8/LS0tGwAAb1NTU1NTbwARKSkpREQRAABoaGhoaGgAAAAAAAALCwsLAGBgRERERB4x',
      'YAAOREQqRERERCoqAGZKZgAAcVZWVlZWVkVFKnEAAAAkJCQkAGFFRUUyMjIyGgAAFBQUFAAAAAAAAAAAAHJyV1dXV1dXKgAQPz8/PyQABwcHBwcHBwcAaU1NTTs7Ozs7KAAAAAAAAAAAAABycnJycnJycgBaLS0tLS0tGwAAb1NTU1NTU28AEREREREAAGhNTU1NTR8A',
      'W1tbWwAAAAAAYEREREREMTFEMWAADg4ODg4ODg4OAB8fHwAAcVZWRUVFRUUqKioAAAAAAAAAAAcyMjIyMjIyBwAAAAAAAAAAAABlZWVlAHJXV1dFRUVFV3IAEBAQEBAAAAAAAAAAAAAAOzs7Ozs7Ozs7DABubm5ubm5uAHJXV1dXV1dXKgAtLS0tLS0tGwAAb0FBU0FB',
      'QSkAAAAAAAAAaE1NTU1NTR8AWzY2GwAAAAAAYERERDExMTExMR4AAAAAAAAAAAAAAAAAAAAARUVFRUVFRSpFRSoAUVFRUVFRAAAHGhoaGjIHAGRkZGRkZGRkZABlODgkAHJXRUVFRUVFRSoAAAAAAAAAAAAAAAAAAAAADAwMOzs7KCgoAABuTU1NTU0oAHJXV1dXV1dF',
      'KgAtLS0tLS0tGwAAU1NBQUFBQSkAAABvb28AaDs7TTs7Ox8AGxsbGwAAAAAABDExMTExMTExMR4AAFlZWQBubm5ubm5ubm4ADw8PD0VFRUVFKg8AUTY2NjY2UQAABwcHBwcAZEhISEhINjY2HAAkJCQkACpFRUVFRUVFRQ8AZGRkZGRkZGRkAAAAAAAAAAAADDsoKDso',
      'AG5NTU1NOzsoAHJXV0VXV0VFKgADAwMDAwMDAwAADAxBQSlBKQwAAABvUykATU07Ozs7Ox8AAAAAAAAAAAAAAB4xMTEeHjExBAQAABotGgBuTU1NTU1NOycAAAAAAA8PDw8PDwBRNjY2JSUlJVEAAAAAAAAAZEg2NjY2NjY2HAAAAAAAAA8PKipFRUVFKgBkSEhISEg3',
      'NzcjAGBgYGBgYGAAAAwMDAwMADs7Ozs7OzsoAEVFRUVFRUVFKgAAAAAAAAAAAAAAAAAMDAwMDAAAAAApKSkACzs7Ox87HwsAY2NjY2NjY2NjAAQEBAQEBAQEAAAAAAAaGgBuTU1NOzs7OycAampqagAAAAAAAABRNiUlJSUlJRQAAAAAc3MACDY2NjY2NjY2CAAAAAAA',
      'AAAADw8PDw8PDwBkSDc3Nzc3NzcjAGBERERERERgYAAAAAAAAAsLCzs7OygLAA9FRUVFRUUqDwBmZmZmZmZmZgAAdHQAAAAAAABjY2MAAAAAAAsLCwsLCwBjSEhISEg2NjYbAAAAAAAAAAAAaWlpaWkAAABuTTs7Ozs7OycAaj09IwAAAAAAAAAlJSUlJSUlFBQAAAAA',
      'c15zADY2NjYcNhwIAHR0dHR0dHQAAAAAAAAAAAAINzc3Nzc3NzcjAGBEREREREQyMmAAAAAAAAAAAAsLCwsAAAAPRUVFKioqAGZKSkpKSko5HwAAdF50AAAAY2NHR0djY2NjAAAAAAAAAABjSDY2NjY2NjYbAAAAAAAAAABpTk5OTk5paQA7Ozs7Ozs7OycAIyMjIwBn',
      'Z2dnZwACJSUlJSUUFAIAAAAAKSkpAAgICAgICAgAdFZWVlZWVlZ0dABSUlJSUlIACDc3NyMICAgIAGBEREQyMjIyMh8AAAAAb29vbwAAAABkZGQADw8PDw8PAGZKSko5OTk5HwAALy8vAAAAY0dHRzU1NTVHYwAAAAAAAAAINjY2NjY2NjYIAAAAAAAAAABpTk5OTjw8',
      'IAAnOzs7OzsnCwsAAAAAAGdKSkpKSmcAAiUlJRQCAgAAAAAAAAAAAAAAAAAAAAAAdFZWVlZWVkREKgBSPz8/LS1SAAgICAgAAAAAAAQyMjIyMjIyMh8Ab29vVFRUVG9vbwBkNyMAAAAAAAAAAGZKOTk5OTk5HwAAAAAAAAAAY0c1NTU1NTU1IAAAAAAAbGwACDY2Nhs2',
      'CAgAUVFRUVFRUQBpTjw8PDw8IAALCwsLCwsLAAAAAAAAZ0pKSkpKOjpnAAICAgIAAABoaGhoaGhoAGlpaWlpaWkAdFZWVkREREREKgBSLS0tLS0tUgAAAABnZ2dnAAAEMjIyMh8fHwQAb1RUVFRUREREKQAjIyMAAAAAAAAAADk5OTk5OTk5HwAAAABqamoAIDU1NTU1',
      'NTU1BwAAAAAAKj5sAAgICAgIAABRNjY2NjY2FAA8PDw8PDw8IAAAAAAAAAAAampqamoAZ0o6Ojo6OjofAAAAAAAAaGhNTU1NTU0oAGlNTU1NTSAAEkREREREREREKgAtLS0tLS0tFABnZ2dKSkpKZwAAMjIyHx8yHwBvVFRUREREREREKQAAAAAAAAAAAAAAAB85OTk5',
      'OR8fBAAAAABqTiAANSAgIDU1NTUHAABnZ2dnACoqAAAAAAAAAFE2NjYsLCwsFAAgIDwgPDwgBwBRUVEAampqTk5OTiAACzo6Ojo6HzoLAAAAAAAAaE1NTU1NOzsoAGlNTU1NTTtpAEREREREKioqKgAtLS0tLQICAgBnSkpKSko5OWcABAQEBAQEBABvVFRERClERERE',
      'DABSUlJSUlJSUlIAAAQEBAQEBAQEAAAAAAAgPCAABwcHBwcHBwcAZ2dKSkpKZwAAAFpaWlpaAFE2LCwsLCwsFAAHBwcHBwcHAFEmJhQAak5OTk5OTjxqAB86Ojo6HwsAZGRkAAAAaE07Ozs7OzsoAE1NOzs7OzsgACpEREQqKioSEgACAgICAgAAAABnSjk5OTk5OR8A',
      'AAAAAAAAAAApREREKUREREQpAFI+Pj4+Pi0tLRQAAAAAAAAAAAAAbm5ubm4AICAAAAAAAAAAAABnSkpKSko5OWcAWj8/LS0WACwsLCwsLCwUFAAAAAAAAAAAABQUFBQAak5OTjw8PDwgAAsLCwsLCwBkNjYbAAAACzs7Ozs7KDsoACA7Ozs7ICAHABISEhISEhIAAAAA',
      'AAAAAABnZwAEOTk5OTkfOQQAAAAAAAAAAABEKUREDAwMDAwMAFI+LS0tLS0tLRQAZGRkZGRkAG5uU1NTU1NuAAAAc3Nzc3NzcwBnSjk5OTk5OR8AWi0tLS0WAAIsLCwsLBQUAgBnZ2dnZ2dnAAAAAAAAIDw8PDw8PDwHAAAAAAAAAAAbGxsbAGFhACg7Ozs7KAsLAAcH',
      'BwcHBwcAAAAAAAAAAABubm5ubm5ubgBnTGcAHzk5OTkfBABiYmJiYmJiAAAMDAwMAAAAAAAAAAItLS0tLS0tLRQAZEg2NjYcAG5TU1NTU1NBbgBzXV1dXV1dKQAEOTk5OTkfOR8AFi0tLS0CAAACLCwsFBQUAGdKSkpKSko7ZwAAAAAABwcHICAgPAcAbGxsbGxsbGwA',
      'AAAAYTUaAAsLCwsLCwAAAAAAAAAAAABpaWlpaWlpAG5NTU1NTU07JwAfHx8ABAQEBAQEAGJGRkZGRkYgAAAAAAAAYmJiYmJiYgACAi0tFC0UAgIACAg2NjYcAG5TU1NTQUFBKABzXV1dXURERHMAHzk5OTkfBAQAAgICAgIAa2sAAgICAgICAGdKSko7Ozs7HwAAAAAA',
      'AAAABwcHBwBsUFBQUFA/Pz9sAAAAGhoaAAAAAAAAAABYWFhYWFhYAGlNTU1NTU0gAG5NTU07Ozs7JwAAAAAAAAAAAAAAAGJGRkZGPDwgAHNzcwBiR0dHR0dHR2IAAAICAgICAAAAAAAICAgIAG5TU0FBQUFBKAApRERERERERCkABAQEBAQEAAAAAAAAAABrPiMAAAAA',
      'AAAAAGdKOzs7Ozs7HwBiYmJiYmJiAAAAAABsUD8/Pz8/Pz8kAAAAAAAAAAAAAAAAWFg+Pj4+Pj4YAGlNTTw8PDwgAG5NOzs7Ozs7JwAAAABXV1dXV1dXAGJGPDw8PDwgAHNVKQBiR0c1NUdHNTViAAAAAAAAAF9fX18AAAAAAChBQUFBQUFBKABEKUREREREKREAAAAA',
      'AAAAZ2dnZ2dnZwAjIwAAcnJycnJyADs7Ozs7Ozs7HwBiTU1NTU1NYmJiAAAPPz8/Pz8/Pz8PAGBgYGBgYGBgYGAAWD4+Pj4+PjIYACA8PDw8PDwgADs7Ozs7Ozs7JwAAAABXPj4+Pj4XADw8PDw8PDwgACkpKQBiR0c1NTU1NTUgAAAAAF9fX0RERERfXwAAAAsoQUFB',
      'QUEoCwAREREREREREQAAAABnZ2dnS0tLHzpLHwAAAHJyUFBQUFAqAB87Ozs7Ox8fCwBiTU1NTU1NTTwgAAAADw8/PyQ/JCQAAGBEREREREREMRcAWD4+PjIyMjIYAAwMDAwMDAwMACc7Ozs7OycLCwAAAABXPj4+Pj4XAAcgPCA8PCAHAAAAAABiNTU1NTU1NTUgAAAA',
      'AF9ERERERDExHgBubgALKCgoQUELAAAAAAAAAAAAAHJycgBnS0tLS0s6Oks6HwByclBQUFBQUD4qAAsLCwsLCwsLAGJNTU1NTTw8PDwgAHR0AAAPDw8PDw8AYERERERERDExMRcAGDIyMjIyMjIEAAAAAAAAAAAAAAsLCwsLCwsAAAAAAAABPj4+PiwsVwAHBwcHBwcA',
      'AAAAAAAHBzU1NTU1ICAgAAAAAF9EMTExMTExHgBuU24ACwsLCwsAAGFhYWFhYWEAckVFKgBnS0tLOjo6Ojo6HwByUFA+Pj4+Pj4qAAAAAAAAAAAAACA8PDw8PDw8PDwgAHRedAAAAAAAAAAAYEREMTExMTExMRcAMhgYGDIyMgQAAFdXV1dXV1cAAAAAAAAAAAAAaGho',
      'aAAALCwsLCwsFwAAAAAAAAAAb29vbwAAAAc1NTU1IAcHAAAAAAQxMTExMR4xBAAoKCgAAAAAAAAAYUdHR0dHRyAAKioqKgAfOjo6Ojo6Ojo6HwA+Pj4+Pj4+Pj4NAGlpaWlpaWlpAAcHICA8PDw8PCAHAC8vLwAAZGRkZAAAFzExMTEXMTExMRcABAQEBAQEBABXVz4+',
      'Pj4+PhcAAAAAAAAAaGhoTU1NTWgAASwsLCwXAQAAAAAAAG9vU1NTU29vbwAHBwcHBwAAAAAAAAAEMTExMR4EAAAAAAAAAFlZWQBhR0c1NUdHNTVhAAAAAAALCws6Oh8fOjoLCwANDT4+Pj4qKioAAGlNTU1NTU1NaQAABwcHBwcHBwcAAAAAAAAAZDY2HAAABBcxMRcx',
      'MTEEBAQAAAAAAAAAAABXPj4+Pj4+LBcAampqagAAaE1NTU1NOztoAAEBAQEBAGRkZAAAAG9TU1NTU0FBKAAAAAAAAHR0dHR0dAAABAQEBAQAAGRkZGRkABotGgBhR0c1NTU1NTUgAFhYWAAAAAALCwsLCwsAAAAAAA0NDQ0NDQ0AaU1NTU1NTTs7O2kAAAAAAAAAAABq',
      'ampqamoAHBwcAAAAAAQEBAQEBAQAAAAAAAAAYWFhYQBXPj4sPj4sLBcAajw8IwAAaE07Ozs7OzsfAAAAAAAAAGQ2IwAAAG9TQUFBQUFBDABycgAAdF5eXl5eXnR0AAAAAAAAZEhISEhIZAAaGgBHNTU1NTU1NTUgAFhFGABZWVkAAAAAAAAAZ2dnZwAAAAAAAAAAaU1N',
      'Ozs7Ozs7OyAAAAAAAAAAampOTk5OTiIAAAAAcnJycgAAAAAAAAAAZGRkZGQAYTIyGgAsLCwsLCwsLBcAIyMjIwAAOzs7Ozs7HzsLAAAAAAAAACMjAGpqAEFBQUFBQShBAHJXKgAAdF5eXl5eXkREdAAAAABkSEhINjY2NmQAAAAHIDU1NTU1ICAgADIyGABZLRoAAAAA',
      'Z2dnTU1NTWdnAABycnIADDs7OzsgOzs7OyAAAAAAAAAAak5OTk48PCIAAHJyUFBQUHJycnIAZGRkSEhISBsAGhoaGgAXLCwsLCwsFwQAAAAAAAAACws7Ozs7HwsAAHNzc3NzAAAAak4jAEEoQUFBQSgoAEVFKgAAdF5eXkREREREKgAAAABkSDY2NjY2NhsAAAAAByA1',
      'NTU1BwcHABgYGAAaGgAAAAAAZ01NTU1NOzsfAAByRUVyACA7OyA7Ozs7IAwAAAAAAAAAak48PDw8PCIAAHJQUFBQUFBQPioAZEhISDY2NjZkAAAAAAAsLCwsLBcXBAB0dHR0dHQAAAALCwsLCwAAc11dXV1dc3MAPDwjAAwMDAwMDAwMACoqKgAAEkREREREREREKgAA',
      'AAA2NjY2NjY2NhsAUVFRAAcHBwcHAAAAAAAAAAAAAABhYWEAZ007Ozs7OzsfAAAqKioqAAwMDAwMDAwMDABgYGBgYGAAPDw8PDw8PCIAAHJQUD4+Pj4+PioAZEg2NjY2NjYbAAAAAAAEBAQEBAQEAHReXl5eXl50dAAAAAAAAABzXV1dXV1dRCkAIyMjAAAAAAAAAAAA',
      'AAAAAAAAABJEREREKioqKgAAAAA2NjY2NjYbGxsAUS0tUQAAAAAAdHR0dHR0dHR0AGFHRyAACzs7Ozs7HzsLAAAAAAAAAAAAAAAAAAAAAGBFRUVFRRoAIiI8Ijw8DAwAAA0+Pj4+Pj4+PioANjY2NjY2NjYbAAAAAAAAAAAAAAAAAHReXl5eXl5KSnQAAAAAAABzXV1d',
      'XURERCkAAAAAAFlZWVlZWVlZAAEBAQEBAQCkpKSkpKSkpAAAAABpaWlpaWlpaWkAGBgYGABAQACZmZmZmZmZmZmZAPDw8PDwAISEhISEhIQAAIWFhYWFhYWFAAAMDAwAuLi4uLi4uLgAWlpaWlpaAAAAAADKysrKysrKysoARkZGRkZGRkZGAEdHR0dHR0cAAAAAACoq',
      'KioqKioqKioAAAAAAAAVFRUVFRUVFRUAAADFxcXFxcXFxcXFAAEBAQEBAQEAAKSkpKQAAAAAAAAAaWlpaWlpAAAAAAAAAEBAQACZmZmZmZmZmZmZAPDw8PDwAISEhISEhAAAhYWFhYWFhYWFAAAMDAwAuLi4uLi4uLgAAAAAAAAAW1tbW1sAysrKysrKAAAAAEZGRkZG',
      'RkYAR0dHR0dHR0cAAAAAACoqKioqKioqKioAIyMjIwAVFRUVFRUVFRUAAADFxcXFxcXFxcXFAAEBAQEBAQEBAAAAAAAApaWlpaUAAAAAAAAAAGtra2trAEBAQACZmZmZmZmZmZmZAPDw8PDwAAAAAAAAAACFhYWFhYWFhYWFAAAMDAwAuLi4uLi4uLgAAAAAAABbW1tb',
      'W1tbAAAAAAAA7+/v7wBGRkZGRgBHR0dHR0dHR0cAFhYWAAAqKioqKioqKioAIyMjIwAVFRUVFRUVFRUAAADFxcXFxcXFxcXFAAEBAQEBAQEBAAAAAKWlpaWlpaWlAFZWVgBra2tra2trawAAAACZmZmZmZmZmZmZAPDw8PDwAOPj4+PjAIWFhYWFhYWFhYWFAAAAAAAA',
      'uLi4uLi4uLgAAAAAAABbW1tbW1tbWwAAAADv7+/v7+8AAAAAAABHR0dHR0dHR0cAFhYWFgAqKioqKioqKioAIyMjIwAVFRUVFRUVFRUAAADFxcXFxcXFxcUAAQEBAQEBAQEBAAAAAKWlpaWlpaWlAFZWVgBra2tra2trawAAAACZmZmZmZmZmZmZAPDw8PAA4+Pj4+Pj',
      'AIWFhYWFhYWFhYWFAAAAAAAAALi4uLi4AAAAAAAAAABbW1tbW1tbWwAAAADv7+/v7+8AISEhAABHR0dHR0dHR0cAFhYWFgAqKioqKioqAAAAAAAAAAAVFRUVFRUVAAAAAAAAxcXFxcXFxcUAAQEBAQEBAQEBAEtLAKWlpaWlpaWlAFZWVgBra2tra2trawAAAACZmZmZ',
      'mZmZmZkAAAAAAAAA4+Pj4+PjAIWFhYWFhYWFhYWFAIaGhoaGhgAAAAAAAM7Ozs7OzgBbW1tbW1tbWwAAAADv7+/v7wAhISEhAABHR0dHR0dHR0cAAAAAAAAAAAAAAAAAKysrKysrKwAAAAAAAAAAABYWFhYWAADFxcXFxcUAAQEBAQEBAQEAS0tLAKWlpaWlpaWlpQAA',
      'AABra2tra2trawAAAAAAAAAAmZmZmQAAmpqampoA4+Pj4+PjAIWFhYWFhYWFhYUAhoaGhoaGhoaGhgAAzs7Ozs7OzgBbW1tbW1tbWwAAAAAAAAAAAAAhISEhAABHR0dHR0dHRwBISEhISEhIAAAAAAArKysrKysrKwAAAAAAAAAWFhYWFhYWFhYAAAAAAAAAAAEBAQEB',
      'AQEAS0tLAKWlpaWlpaWlpQAAAABra2tra2trawBtbW1tbW0AAAAAAJqampqampoA4+Pj4+PjAAAAAAAAAAAAAAAAhoaGhoaGhoaGhgAAzs7Ozs7Ozs4AW1tbW1tbAABcXFxcXFxcAAAAAAAAAAAAAABHR0dHAEhISEhISEhIAAAAAAArKysrKysrKwD5+fkAAAAWFhYW',
      'FhYWFhYAGxsbGxsbAAEBAQEBAQAAAAAAAAClpaWlpaWlpQAAAAAAa2tra2trAABtbW1tbW1tAAAAmpqampqampqaAOPj4+PjAAAAAN/f39/f398AhoaGhoaGhoaGhgAAzs7Ozs7Ozs4AAAAAAAAAXFxcXFxcXFxcAMfHx8fHx8fHxwAAAAAASEhISEhISEhIADU1NQAr',
      'KysrKysrKwD5+fkAAAAWFhYWFhYWFhYAGxsbGxsbAAAAAAAAAAACAgICAgClpaWlpaWlAKampqYAAAAAAAAAAG1tbW1tbW1tAAAAmpqampqampqaAAAAAAAAAAAAAN/f39/f398AhoaGhoaGhoaGhgAAzs7Ozs7Ozs4AAAAAAABcXFxcXFxcXFxcAMfHx8fHx8fHx8cA',
      'AAAASEhISEhISEhIADU1NQArKysrKysrKwD5+fkAAAAWFhYWFhYWFhYAGxsbGxsb5OTk5OTkAAICAgICAgIApaWlpQAApqampqampqYAAAAAAG1tbW1tbW1tAAAAmpqampqampqaAJubm5ubm5ubAN/f39/f39/fAIaGhoaGhoaGhgAAzs7Ozs7Ozs4AAAAAAABcXFxc',
      'XFxcXFxcAMfHx8fHx8fHx8cAAAAASEhISEhISEhIADU1NQArKysrKysrKwAAAAAAAAAAFhYWFhYWFhYAGxsbGxsA5OTk5OTkAAICAgICAgICAAAAAACmpqampqampqYAAAAAAG1tbW1tbW1tAAAAmpqampqampqaAJubm5ubm5ubAN/f39/f39/fAIaGhoaGhoaGAAAA',
      'AADOzs7OzgDl5eXlAABcXFxcXFxcXFxcAMfHx8fHx8fHx8cAAAAASEhISEhISEhIADU1NQAAACsrKysrAAAAAAAAAHBwABYWFhYAAAAAAAAAAADk5OTk5OTkAAICAgICAgICAAQEBACmpqampqampqYAAwMDAG1tbW1tbW1tAAAAmpqampqampoAm5ubm5ubm5ubmwDf',
      '39/f39/fAAAAAIaGhoYAAIeHh4cAAAAAAOXl5eXlAABcXFxcXFxcXFxcAMfHx8fHx8fHxwDZ2dnZAEhISEhISEhIAAAAADY2AAAAAAAALCwsLCwsAHBwcAAAAAAXFxcXFxcXFwDk5OTk5OQAAgICAgICAgICAAQEBACmpqampqampqYAAwMDAwBtbW1tbQAAAAAAAACa',
      'mpqampoAm5ubm5ubm5ubmwDf39/f398AwsLCwgAAAAAAh4eHh4eHh4cAAOXl5eUAY2MAXFxcXFxcAAAAAAAAAADHx8fHANnZ2dnZ2QBISEhIAAAAAAAAADY2NgAALCwsLCwsLCwsLABwcAAAABcXFxcXFxcXFwDk5OTk5OQAAgICAgICAgICAAQEBACmpqampqampqYA',
      'AwMDAwAAAAAAAG5ubm5ubgAAAAAAAAAAm5ubm5ubm5ubmwAAAAAAAADCwsLCwsLCwgCHh4eHh4eHh4cAAAAAAAAAY2NjAFxcXFwAXV1dXV1dXV0AAAAA2dnZ2dnZ2QAAAAAASUlJSUlJADY2NgAALCwsLCwsLCwsLAAAAAAAABcXFxcXFxcXFxcA5OTk5OQAAgICAgIC',
      'AgICAAAAAACmpqampqampgAAAAAAAAAAAABubm5ubm5ubm5uAAAAAAAAm5ubm5ubm5ubmwAAAAAAAMLCwsLCwsLCwgCHh4eHh4eHh4cAAAAAAAAAY2NjAAAAAABdXV1dXV1dXV1dAAAA2dnZ2dnZ2QAAAABJSUlJSUlJAAAAAAAALCwsLCwsLCwsLAAlJSUAABcXFxcX',
      'FxcXFxcAAAAAAAAAAgICAgICAgIAAAAAAACmpqampqamAKenp6enp6enpwBubm5ubm5ubm5uAAcHBwcHAJubm5ubm5sAAAAAAAAAAMLCwsLCwsLCwgCHh4eHh4eHh4cAiIiIiIiIAGNjAAAAAABdXV1dXV1dXV1dAAAA2dnZ2dnZ2QD19QBJSUlJSUlJSQBeXl4ALCws',
      'LCwsLCwsLAAlJSUAABcXFxcXFxcXFxcAAAAAAAAAAAACAgICAgAAAwMDAwAAAAAAAAAAp6enp6enp6enpwBubm5ubm5ubm5uAAcHBwcHBwCbm5ubmwCcnJycnJycAMLCwsLCwsLCwgCHh4eHh4eHh4cAiIiIiIiIiAAAAOvr6wBdXV1dXV1dXV1dAAAA2dnZ2dnZAPX1',
      '9QBJSUlJSUlJSQBeXl4ALCwsLCwsLCwsLAAlJSUAABcXFxcXFxcXFxcAGBgYGBgYGAAAAAAAAAADAwMDAwMDAwAAAACnp6enp6enp6enpwBubm5ubm5ubm5uAAcHBwcHBwAAAAAAAJycnJycnJycAMLCwsLCwsLCwgAAh4eHh4eHhwCIiIiIiIiIiADr6+vr6+sAXV1d',
      'XV1dXV0AAAAAAAAAAAAAAPX19QBJSUlJSUlJSQBeXl4ALCwsLCwsLCwAAAAAAAAAABcXFxcXFxcXFxcAGBgYGBgYGBgAT09PAAMDAwMDAwMDAwAAAACnp6enp6enp6enpwBubm5ubm5ubm5uAAcHBwcHBwAAAAAAAJycnJycnJycnADCwsLCwsLCAFpaAIeHh4cAAACI',
      'iIiIiIiIiADr6+vr6+sAXV1dXV1dXQBeXl5eXl5eXl4AAAAAAABJSUlJSUlJSQAAAAAAAAAsLCwsAAAtLS0tLS0tAAAAAAAXFxcXAAAAGBgYGBgYGBgAT09PAAMDAwMDAwMDAwAAAACnp6enp6enp6enpwBubm5ubm5ubgAAAAAABwcHAADh4eHhAJycnJycnJycnADC',
      'wsLCwsLCAFpaWgAAAAAxMQCIiIiIiIiIiADr6+vr6+sAAAAAAAAAAF5eXl5eXl5eXl4AAAAAAABJSUlJSUlJAEpKSkpKSgAAAAAALS0tLS0tLS0tAAsLCwsAAAAAABgYGBgYGBgYGBgAT09PAAMDAwMDAwMDAwAAAACnp6enp6enp6enpwBubm5ubm5uAG9vb29vAAAA',
      'AOHh4eHh4QCcnJycnJycnAAAAAAAAAAAAFpaWgAAADExMQCIiIiIiIiIiADr6+vr6+sAAAAAAAAAAF5eXl5eXl5eXl4AAAAAAAAAAAAAAAAASkpKSkpKSkpKSgAALS0tLS0tLS0tAAsLCwsLCwAAABgYGBgYGBgYGBgAAAAAAAADAwMDAwMDAAAAAACnp6enp6enpwAA',
      'AAAAAAAAAAAAb29vb29vb28AAOHh4eHh4QCcnJycnJycnACdnZ2dnZ2dnQBaWgAAADExMQCIiIiIiIgAAAAAAAAAAAAAAAAAAAAAAF5eXl5eXl5eXl4AX19fX19fX18AAAAASkpKSkpKSkpKSgAALS0tLS0tLS0tAAsLCwsLCwAAABgYGBgYGBgYGAAAGRkZGQAAAwMD',
      'AwMABAQEBAAAAAAAAAAAAACoqKioqKioqAAAb29vb29vb28AAOHh4eHh4QCcnJycnJycAACdnZ2dnZ2dnZ0AAAAAAAAAAAAAAAAAAACJiYmJiYkAwMDAwMDAwMDAAABeXl5eXl5eXgBfX19fX19fX18AAAAASkpKSkpKSkpKSgAALS0tLS0tLS0tAAsLCwsLAGRkABgY',
      'GBgYGBgYABkZGRkZGRkZAAAAAAAEBAQEBAQEBAAAAGxsbACoqKioqKioqAAAb29vb29vb28AAOHh4eHh4QCcnJycnJycAJ2dnZ2dnZ2dnZ0Anp6enp6enp4AAImJiYmJiYmJiYkAwMDAwMDAwMDAwABeXl5eXl5eXgBfX19fX19fX18AAAAASkpKSkpKSkpKSgAALS0t',
      'LS0tLS0tAAsLCwsLAGRkZAAYAAAAAAAAGRkZGRkZGRkZGQAAAAQEBAQEBAQEBAAAAGxsbACoqKioqKioqAAAb29vb29vb28AAOHh4eHh4QAAAAAAAAAAAJ2dnZ2dnZ2dnZ0Anp6enp6enp4AAImJiYmJiYmJiYkAwMDAwMDAwMDAwAAAAAAAAAAAAABfX19fX19fX18A',
      'AAAAAEpKSkpKSkpKSgAALS0tLS0tLS0tAAAAAAAAAABkZAAAAAAAAAAZGRkZGRkZGRkZGQAAAAQEBAQEBAQEBAAAAABsbACoqKioqKioqAAAb29vb29vb28AAAAAAAAAAADd3d3d3d3dAJ2dnZ2dnZ2dnQCenp6enp6enp4AAImJiYmJiYmJiYkAwMDAwMDAwMDAwAC9',
      'vb29vb29vQBfX19fX19fX18APj4+AABKSkpKSkpKAAAAAAAALS0tAAAAAC4uLi4uLgAAAAAAAAAAAAAZGRkZGRkZGRkZGQAAAAQEBAQEBAQEBADp6ekAAACoqKioqKioqAAAAABvb29vbwAAcHBwcHBwcADd3d3d3d3d3QCdnZ2dnZ2dnQCenp6enp6enp4AAImJiYmJ',
      'iYmJiYkAwMDAwMDAwMDAwAC9vb29vb29vQBfX19fX19fX18APj4+PgBKSkpKSkoAS0tLS0tLAAAAAC4uLi4uLi4uLi4AAAAAAAAAAAAZGRkZGRkZGRkZGQAAAAQEBAQEBAQEBADp6enpAACoqKioqKioqAAPDwAAAAAAAABwcHBwcHBwcADd3d3d3d3d3d0AAJ2dnZ2d',
      'nQCenp6enp6enp4AAImJiYmJiYmJiQAAAADAwMDAwMDAwAC9vb29vb29vb0AX19fX19fX18APj4+PgAAAAAAAABLS0tLS0tLS0tLAC4uLi4uLi4uLi4AAAAAAAAAAAAZGRkZGRkZGRkZAAAAAAAEBAQEBAQEBADp6enpAAAAAKioqKioAA8PDwD09PQAAHBwcHBwcHBw',
      'cHAA3d3d3d3d3QDy8gAAAAAAAACenp6enp6enp4AAImJiYmJiYmJAIqKiooAAAAAAAAAAAC9vb29vb29vb0AX19fX18AAAAAAAAAAAAAABoaGgBLS0tLS0tLS0tLAC4uLi4uLi4uLi4AAAAAAAAAAAAAAAAAAAAAAAAAABoaGhoABAQEBAAAAAAAAAAAAHFxcQAAAAAA',
      'AA8PDwD09PQAAHBwcHBwcHBwcHAA3d3d3d3dAPLy8gAAAAAAAACenp6enp6enp4AAAAAAAAAAAAAioqKioqKiooAAAAAAAC9vb29vb29vb0AAAAAAABgYGBgYGBgYGAAABoaGgBLS0tLS0tLS0tLAC4uLi4uLi4uLi4AAAAAAAAAAN7e3t7e3t7eABoaGhoaGhoaAAAA',
      'AAUFBQUFBQUFAHFxcQAAAAAAAAAAAAD09PQAAHBwcHBwcHBwcHAAAAAAAAAAAPLy8gAFBQUAAACenp6enp4AAAAAAAAAAG5ubgCKioqKioqKiooA8/PzAAC9vb29vb29vb0AAAAAYGBgYGBgYGBgYGAAABoaGgBLS0tLS0tLS0tLAC4uLi4uLi4uLgAAAAAALy8vAN7e',
      '3t7e3t7eABoaGhoaGhoaGgAABQUFBQUFBQUFBQBxcQAAAAAAAAAAAAAAAAAAAABwcHBwcHBwcAAAdHR0dHR0APLyAAUFBQUAAAAAAAAAAACfn5+fn5+fAG5ubgCKioqKioqKiooA8/PzAAC9vb29vb29vb0AAAAAYGBgYGBgYGBgYGAAAAAAAABLS0tLS0tLS0tLAC4u',
      'Li4uLi4uAC8vLy8vLy8vAN7e3t7e3t7eABoaGhoaGhoaGgAABQUFBQUFBQUFBQAAAAYGBgYGBgYAvLy8vLy8vLwAcHBwcHBwAHR0dHR0dHR0dAAAAAUFBQUAKysrKwAAAJ+fn5+fn5+fnwBubgCKioqKioqKiooA8/PzAAC9vb29vb29AAAAAAAAYGBgYGBgYGBgYGAA',
      'AAAAAABLS0tLS0tLS0sAAAAAAAAAAAAALy8vLy8vLy8vAN7e3t7e3t7eABoaGhoaGhoaGgAABQUFBQUFBQUFBQAGBgYGBgYGBgYAvLy8vLy8vLy8AAAAAAAAdHR0dHR0dHR0dAAAAAAAAAAAKysrKwAAAJ+fn5+fn5+fnwAAAACKioqKioqKiooAAAAAAAAAAAAAAAAA',
      'z8/Pz88AYGBgYGBgYGBgYGAAAAAAAAAAAABLS0tLSwBMTExMTExMAAAALy8vLy8vLy8vAN7e3t7e3t7eAAAaGhoaGhoaGgAABQUFBQUFBQUFAAYGBgYGBgYGBgYAvLy8vLy8vLy8AAAAAAAAdHR0dHR0dHR0dAB1dXV1dXUAACsrKwAAAJ+fn5+fn5+fnwAgIAAAioqK',
      'ioqKigAAi4uLi4uLAG1tbQDPz8/Pz88AYGBgYGBgYGBgYABhYWFhYWFhYQAAAAAAAExMTExMTExMAAAALy8vLy8vLy8vAN7e3t7e3gAAAgIAGhoaGhoAAAAAAAAFBQUFBQUABgYGBgYGBgYGBgYAvLy8vLy8vLy8AAAAAAAAdHR0dHR0dHR0AAB1dXV1dXV1dQAAAAAA',
      'AJ+fn5+fn5+fnwAgICAAioqKioqKAACLi4uLi4uLAG1tbQDPz8/Pz88AYGBgYGBgYGAAAGFhYWFhYWFhYWEAAAAATExMTExMTExMAAAALy8vLy8vLy8vAAAAAAAAAAACAgIAAAAAAAAbGxsbGwAAAAAAAAAABgYGBgYGBgYGBgYAvLy8vLy8vLy8AAAAAAAAdHR0dHR0',
      'dHR0AHV1dXV1dXV1dXV1AGtrAJ+fn5+fn5+fnwAgICAAAAAAAAAAi4uLi4uLi4uLiwBtbQDPz8/Pz88AAAAAAAAAAAAAYWFhYWFhYWFhYWEAAAAATExMTExMTExMAAAALy8vLy8vLwAAMDAwMDAwMAACAgIAAAAbGxsbGxsbGxsA/f39/QAABgYGBgYGBgYGBgYAvLy8',
      'vLy8vLy8AMPDw8MAAAAAdHR0dHR0AHV1dXV1dXV1dXV1AGtrawCfn5+fn5+fnwAAAAAAAAAAAAAAi4uLi4uLi4uLiwAAAADPz8/Pz88Avr6+vr6+vr4AYWFhYWFhYWFhYWEAAAAATExMTExMTExMAElJAC8vLy8vAAAwMDAwMDAwMAAAAAAmJgAbGxsbGxsbGxsA/f39',
      '/QAAAAAAAAYGBgYGAAAAAAC8vLy8vLwAw8PDw8PDw8MAAAAAAAAAAHV1dXV1dXV1dXV1AGtrawAAAAAAAAAAAACgoKCgoKCgAAAAi4uLi4uLi4uLiwAAAADPz8/PzwC+vr6+vr6+vr4AYWFhYWFhYWFhYWEAAAAATExMTExMTExMAElJSQAAAAAAMgAwMDAwMDAwMDAA',
      'ACYmJgAbGxsbGxsbGxsA/f39/QDV1dXV1QAAAAAABwcHBwcAAAAAAADDw8PDw8PDw8MAtra2tra2AHV1dXV1dXV1dXV1AAAAAAAAAEpKSgCgoKCgoKCgoKCgAAAAAIuLi4uLi4uLAAAAAAAAAAAAAL6+vr6+vr6+vr4AYWFhYWFhYWFhYWEAAAAATExMTExMTExMAElJ',
      'SQAAMjIyMgAwMDAwMDAwMDAAACYmJgAbGxsbGxsbGxsAAAAAAADV1dXV1dXVAAcHBwcHBwcHACcnJwDDw8PDw8PDw8MAtra2tra2tgB1dXV1dXV1AAAAdnZ2dnZ2AEpKSgCgoKCgoKCgoKCgADk5AACLi4uLi4sAAIyMjIyMjIwAAL6+vr6+vr6+vr4AYWFhYWFhYWFh',
      'AAAAAAAAAExMTExMAAAAAAAAAAAAMjIyMgAwMDAwMDAwMDAAACYmAAAAGxsbGxsbGwAAAAAAAADV1dXV1dXVAAcHBwcHBwcHACcnJwDDw8PDw8PDw8MAtra2tra2trYAAAAAAAAAAHZ2dnZ2dnZ2AABKSgCgoKCgoKCgoKCgADk5OQAAAAAAAAAAjIyMjIyMjIwAAL6+',
      'vr6+vr6+vr4AAAAAAAAAAAAAAGJiYmJiAAAAAAAAAE1NTU1NTU0AMjIyAAAAMDAwMDAwMDAAAAAARUUAABsbGxsbABwcHBwcHADV1dXV1dXVAAcHBwcHBwcHACcnJwDDw8PDw8PDwwAAtra2tra2trYAFRUVAAB2dnZ2dnZ2dnZ2dgAAAACgoKCgoKCgoKCgADk5OQAA',
      'AFNTU1MAjIyMjIyMjIwAAL6+vr6+vr6+vgAsLCwAX19fAGJiYmJiYmJiYgAAAABNTU1NTU1NTU0AAAAAR0cAMDAwMDAwMDAAAAAARUVFAAAAAAAAHBwcHBwcHADV1dXV1dXVAAcHBwcHBwcHAAAAAAAAAMPDw8PDwwC2tra2tra2trYAFRUVAAB2dnZ2dnZ2dnZ2dgAA',
      'AACgoKCgoKCgoKAAAAAAAAAAAFNTU1MAjIyMjIyMjIwAAL6+vr6+vr6+ACwsLCwAX19fAGJiYmJiYmJiYgAAAABNTU1NTU1NTU1NTQBHR0cAMDAwMDAwMAAAAAAARUVFAExMTAAcHBwcHBwcHADV1dXV1dXVAAcHBwcHBwcHAAgICAgICAAAAAAAAAC2tra2tra2trYA',
      'FRUVAAB2dnZ2dnZ2dnZ2dgAAAACgoKCgoKCgoAChoaGhoaGhAFNTUwCMjIyMjIyMjIwAAL6+vr6+vr6+ACwsLCwAX19fAGJiYmJiYmJiYgAAAABNTU1NTU1NTU1NTQBHR0cAAAAAAAAAAAAxMTExAAAATExMTAAcHBwcHBwcHADV1dXV1dUAAAAHBwcHBwcACAgICAgI',
      'CAgICAAAAAC2tra2tra2tgAAAAAAAAB2dnZ2dnZ2dnZ2dgAAAAAAAAAAAAAAAKGhoaGhoaGhoQAAAACMjIyMjIyMjIwAAAAAAAAAAAAAAAAAAAAAAAAAAGJiYmJiYmJiYgAAAABNTU1NTU1NTU1NTQBHAAAAAAAAADExMTExMTExMTEATExMTAAcHBwcHBwcHADV1dXV',
      'AADn5wAAAAAAAAAACAgICAgICAgICABbW1sAtra2tra2tgC3t7e3twAAAAB2dnZ2dnYAAHd3d3d3d3d3dwAAoaGhoaGhoaGhoaEAAACMjIyMjIyMjAAAjY2NjY2NjQCqqqqqqqqqqqqqAGJiYmJiYmJiYgAAAABNTU1NTU1NTU1NTQAATk5OTk5OADExMTExMTExMTEA',
      'AAAAAAAcHBwcHBwcHAAAAAAAAOfn5wAA7u7u7u4ACAgICAgICAgICABbW1sAtra2tra2ALe3t7e3t7e3twAAAAAAAAAAd3d3d3d3d3d3dwAAoaGhoaGhoaGhoaEAAACMjIyMjIyMjACNjY2NjY2NjQCqqqqqqqqqqqqqAAAAYmJiYmIAAAAAAABNTU1NTU1NTU0AAE5O',
      'Tk5OTk5OADExMTExMTExMTEAAAAAAAAcHBwcHBwAAAAdHR0dAOfn5wAA7u7u7u7uAAgICAgICAgICABbW1sAAAAAAAAAt7e3t7e3t7e3t7cAOjo6OgAAd3d3d3d3d3d3dwAAoaGhoaGhoaGhoaEAAAAAAACMjIyMAI2NjY2NjY2NjQCqqqqqqqqqqqqqAFVVAAAAAABm',
      'ZmZmZgAAAAAAAAAAAAAATk5OTk5OTk5OADExMTExMTExMTEAAAAAAAAAAAAAAAAdHR0dHR0dAAAAAAAA7u7u7u7uAAgICAgICAgIAAAAAAAAADw8PDwAt7e3t7e3t7e3t7cAOjo6OgAAd3d3d3d3d3d3dwAAoaGhoaGhoaGhoQCioqKiogAAAAAAAI2NjY2NjY2NjQCq',
      'qqqqqqqqqqqqAFVVVQAAAGZmZmZmZmZmZgAAAABmZmYATk5OTk5OTk5OADExMTExMTExMQAAMjIyMjIyMgAAHR0dHR0dHR0dHQAAAAAA7u7u7u7uAAgICAgICAAACQkJCQkJADw8PDwAt7e3t7e3t7e3t7cAOjo6OgAAd3d3d3d3d3d3dwAAoaGhoaGhoaGhAACioqKi',
      'oqKiogAAAI2NjY2NjY2NjQCqqqqqqqqqqqqqAFVVVQAAAGZmZmZmZmZmZgAAAABmZmYATk5OTk5OTk5OADExMTExMTExADIyMjIyMjIyMgAAHR0dHR0dHR0dHQAAAAAAAO7u7gAAAAAAAAAAAAAJCQkJCQkJADw8PDwAt7e3t7e3t7e3twAAAAAAAAAAAHd3d3d3d3cA',
      'AAAAAAAAAAAAAAAAAKKioqKioqKiogAAAI2NjY2NjY2NjQCqqqqqqqqqqqoAAAAAAAAAAGZmZmZmZmZmZgAAAAAAZmYATk5OTk5OTk5OAAAAAAAAAAAAMjIyMjIyMjIyMgAAHR0dHR0dHR0dHQAeHh4eHgAAAADJycnJycnJyQAJCQkJCQkJCQAAAAAAt7e3t7e3t7cA',
      'AAC5ubm5ubm5AAAAAAAAAAB4eHh4eHgA/Pz8/Pz8AKKioqKioqKiogBqagCNjY2NjY2NjQCqqqqqqqqqqgCrq6urq6urAGZmZmZmZmZmZgBoaGhoAAAATk5OTk5OTgAAAAAAAAAAAAAyMjIyMjIyMjIyMgAAHR0dHR0dHR0dAB4eHh4eHh4eAMnJycnJycnJyQAJCQkJ',
      'CQkJCQAAAAAAAAAAAAAAAAAAubm5ubm5ubm5AAAAAAAAeHh4eHh4eHgA/Pz8/Pz8AKKioqKioqKiogBqamoAjY2NjQAAAAAAAKqqqqqqAKurq6urq6urqwBmZmZmZmZmAGhoaGhoaGgAAE5OAAAAAABPT09PT09PAAAyMjIyMjIyMjIyMgAAHR0dHR0dHR0dAB4eHh4e',
      'Hh4eAMnJycnJycnJyQAJCQkJCQkJCQAKCgoKCgoKCgoAAAC5ubm5ubm5ubm5AA0NDQ0AeHh4eHh4eHgA/Pz8/Pz8AKKioqKioqKiogBqamoAAAAAAACOjo6OAAAAAAAAAKurq6urq6urq6sAZmZmZmYAaGhoaGhoaGhoAAAANzcAT09PT09PT09PAAAyMjIyMjIyMjIy',
      'MgAAAAAAAAAAAAAAAB4eHh4eHh4eAMnJycnJycnJyQAJCQkJCQkJCQAKCgoKCgoKCgoAAAC5ubm5ubm5ubm5AA0NDQ0AeHh4eHh4eHgA/Pz8/Pz8AKKioqKiogAAAAAAAAAAAI6Ojo6Ojo6Ojo6OAAAAAKurq6urq6urq6sAAAAAAAAAaGhoaGhoaGhoADc3NzcAT09P',
      'T09PT09PAAAyMjIyMjIyMjIyAAAzMzMzMzMzAAAAHh4eHh4eHh4eAMnJycnJycnJyQAJCQkJCQkJAAoKCgoKCgoKCgoAAAC5ubm5ubm5ubm5AA0NDQ0AeHh4eHh4eHgA/Pz8/Pz8AAAAAAAAANTU1NTU1NTUAI6Ojo6Ojo6Ojo6OAAAAAKurq6urq6urq6sAAAYGBgAA',
      'aGhoaGhoaGhoADc3NzcAT09PT09PT09PAAAAAAAAAAAAAAAAADMzMzMzMzMzAAAAHh4eHh4eHh4eAMnJycnJycnJyQAAAAAAAAAAAAoKCgoKCgoKCgoAAAC5ubm5ubm5ubkAAAAAAAAAeHh4eHh4eHgAAAAAAAAAAFBQUFAA1NTU1NTU1NTUAI6Ojo6Ojo6Ojo6OAFJS',
      'UgCrq6urq6urq6sAAAYGBgAAaGhoaGhoaGhoADc3AAAAT09PT09PT09PAFBQUFBQUFBQAAAAMzMzMzMzMzMzAAAAHh4eHh4eHh4eAMnJycnJycnJyQDBwcHBwcHBAAoKCgoKCgoKCgoAAAC5ubm5ubm5uQAAu7u7u7u7AHh4eHh4AAAAeXl5eXl5AFBQUFAA1NTU1NTU',
      '1NTUAI6Ojo6Ojo6Ojo6OAFJSUgCrq6urq6urq6sAAAYGBgAAAGhoaGhoaGgAAAAAamoAT09PT09PT09PAFBQUFBQUFBQAAAAMzMzMzMzMzMzAAAAHh4eHh4eHh4AAAAAAAAAAAAAAADBwcHBwcHBwQAKCgoKCgoKCgoAAAAAAAAAAAAAALu7u7u7u7u7uwAAAAAAAHl5',
      'eXl5eXl5AFBQUFAA1NTU1NTU1NTUAI6Ojo6Ojo6Ojo6OAFJSUgAAAACrq6urAAAAAAAAAABRUQBoaGhoaABqampqamoAAE9PT09PT09PAFBQUFBQUFBQAAAAMzMzMzMzMzMzAAAAHh4eHh4eHgAfHx8fHx8AAAAAAMHBwcHBwcHBwcEACgoKCgoKAAALCwsLCwsLCwsA',
      'u7u7u7u7u7u7uwAAAAAAAHl5eXl5eXl5eQAAAAAAANTU1NTU1NQAAAAAAI6Ojo6Ojo4AAAAAAAAAYWEAAAAAAKysrKysAFFRUQAAAAAAAGpqampqampqagBPT09PT08AAFBQUFBQUFBQAAAAMzMzMzMzMzMzAAAAAAAAAAAAAB8fHx8fHx8ATU1NAMHBwcHBwcHBwcEA',
      'AAAAAAAAAAsLCwsLCwsLCwsAu7u7u7u7u7u7uwAAAAAAAHl5eXl5eXl5eQB6enp6egAAANTU1ADX19fX1wAAAAAAAACPj4+Pj48AYWFhAKysrKysrKysAFFRUQAAAAAAampqampqampqagAAAAAAAAAAUFBQUFBQUFBQAAAAADMzMzMzMzMANDQ0NDQ0NDQAHx8fHx8f',
      'Hx8ATU1NAMHBwcHBwcHBwcEAAAAAAAAAAAsLCwsLCwsLCwsAu7u7u7u7u7u7AAAAAAAAAHl5eXl5eXl5eQB6enp6enp6AAAAANfX19fX19cAAI+Pj4+Pj4+Pj48AYWFhAKysrKysrKysrAAAAAAAAAAAampqampqampqagAAAAAAAAAAUFBQUFBQUFBQABAQEAAzMzMz',
      'MwAANDQ0NDQ0NDQAHx8fHx8fHx8ATU1NAMHBwcHBwcHBwQAAAAAAAAAAAAsLCwsLCwsLCwsAu7u7u7u7u7u7ANPT09PTAAB5eXl5eXl5AHp6enp6enp6enoA19fX19fX19cAAI+Pj4+Pj4+Pj4+PAGFhAKysrKysrKysrACtra2tra0AampqampqampqagBsbGxsbGwA',
      'UFBQUFBQUFAAEBAQEAAAAAAAAAA0NDQ0NDQ0NDQAHx8fHx8fHx8AAAAAAMHBwcHBwcHBAMbGxsbGxsbGAAsLCwsLCwsLCwsAu7u7u7u7u7sA09PT09PT0wB5eXl5eXl5AHp6enp6enp6enoA19fX19fX19cAAI+Pj4+Pj4+Pj4+PAAAAAKysrKysrKysrACtra2tra2t',
      'AGpqampqamoAAGxsbGxsbGxsAFBQUFBQUFAAEBAQEAAAYmJiAAA0NDQ0NDQ0NDQAHx8fHx8fHx8AAAAAAAAAAAAAAAAAxsbGxsbGxsbGxgALCwsLCwsLCwsAAAAAAAAAAADT09PT09PT0wAAAAAAAAAAAHp6enp6enp6enoA19fX19fX19cAAI+Pj4+Pj4+Pj4+PAAAA',
      'AKysrKysrKysAK2tra2tra2tAGpqampqAAAAbGxsbGxsbGxsbAAAUFBQUAAAAAAAAAAAYmJiAAA0NDQ0NDQ0NDQAHx8fHx8fAAAAICAgICAgIAASEhIAxsbGxsbGxsbGxgALCwsLCwsLCwAMDAwMDAwMDADT09PT09PT0wCwsLCwsLCwAAB6enp6enp6enoAAAAA19fX',
      '1wAAAACPj4+Pj4+Pj4+PAAAAAAAAAKysrKysAK2tra2tra2tAAAAAAAARkYAbGxsbGxsbGxsbGwAAAAAAFFRUVFRUVEAYmIAAAAANDQ0NDQ0NDQAAAAAAAAAICAgICAgICAgIAASEhIAxsbGxsbGxsbGxgALCwsLCwsLAAwMDAwMDAwMDADT09PT09PT0wCwsLCwsLCw',
      'sLAAenp6enp6AAB7e3t7AAAAAPr6+voAAI+Pj4+PjwAAkJCQkJCQkAAAAAAAAK2tra2tra2tAAAARkZGRkYAbGxsbGxsbGxsbGwAAAAAUVFRUVFRUVFRAAD29vYAADQ0NDQAAAAAAAAAAAAgICAgICAgICAgIAASEhIAxsbGxsbGxsbGAAAAAAAAAAAAAAwMDAwMDAwM',
      'DAwA09PT09PT0wCwsLCwsLCwsLCwAAAAAAAAe3t7e3t7e3sA+vr6+vr6AAAAAAAAAACQkJCQkJCQkJAAAAAAAK2tra2tra2tAAAARkZGRkYAbGxsbGxsbGxsbGwAAAAAUVFRUVFRUVFRAPb29vb29gAAAAA1NTU1NTU1NQAgICAgICAgICAgIAAAAAAAAAAAAMbGxsYA',
      'CQkJCQAA7OzsAAwMDAwMDAwMDAwAAAAAAAAAAACwsLCwsLCwsLCwAAAAAHt7e3t7e3t7e3sA+vr6+vr6AODg4ODg4ACQkJCQkJCQkJAAAAAAAK2tra2trQAAAAAARkZGAAAAbGxsbGxsbGwAAAAAAAAAUVFRUVFRUVFRAPb29vb29gA1NTU1NTU1NTU1NQAgICAgICAg',
      'ICAgIAAhISEhISEhAAAAAAAJCQkJCQAA7Ozs7AAMDAwMDAwMDAwADQ0NDQ0NDQCwsLCwsLCwsLCwAAAAAHt7e3t7e3t7e3sA+vr6+voA4ODg4ODg4ACQkJCQkJCQkJAAAAAAAAAAAAAAAACurq6uAAAAAAAAAAAAAAAAAABxcXFxcXEAUVFRUVFRUVFRAPb29vb29gA1',
      'NTU1NTU1NTU1NQAgICAgICAgICAgIAAhISEhISEhISEAAAAJCQkJCQAA7Ozs7AAMDAwMDAwMDAANDQ0NDQ0NDQAAsLCwsLCwsLCwAAAAAHt7e3t7e3t7e3sAAAAAAAAA4ODg4ODg4ACQkJCQkJCQkJAAkZGRkZGRkQCurq6urq6urq4Ar6+vr6+vr68AcXFxcXFxcXEA',
      'UVFRUVFRUVFRAPb29vb29gA1NTU1NTU1NTU1NQAgICAgICAgICAgACEhISEhISEhISEAAAAAAAAAAAAAAAAAAAAMDAwMDAwMDAANDQ0NDQ0NDQ0AsLCwsLCwsLCwAAAAAHt7e3t7e3t7ewAAAAAAAAAA4ODg4ODg4ACQkJCQkJCQkJAAkZGRkZGRkQCurq6urq6urq4A',
      'r6+vr6+vr68AcXFxcXFxcXEAAFFRUVFRUQAAAAAAAAAAAAA1NTU1NTU1NTU1NQAAAAAAAAAAAAAAACEhISEhISEhISEAIiIiIiIiIiIiIgAAAAAAAAAAAAAAAAANDQ0NDQ0NDQ0AAAAAsLCwsAAAAAAAAAAAe3t7e3t7AAB8fHx8fHwA4ODg4ODg4ACQkJCQkJCQkACR',
      'kZGRkZGRkQCurq6urq6urq4Ar6+vr6+vr68AcXFxcXFxcXFxAAAAAAAAAABSUlJSUlJSUgA1NTU1NTU1NTU1NQAAAAAAAAAAYGBgACEhISEhISEhISEAIiIiIiIiIiIiIgDIyMjIyMjIyMjIAAANDQ0NDQ0NDQ0AGRkZAAAAANLS0tLS0tIAAAAAAAAAfHx8fHx8fHx8',
      'AADg4ODgAAAAAAAAAAAAAACRkZGRkZGRkQCurq6urq6urq4Ar6+vr6+vr68AcXFxcXFxcXFxAF1dXQBSUlJSUlJSUlJSUgAAADU1NTU1AAAAAAA2NjY2NjYAYGBgACEhISEhISEhIQAAIiIiIiIiIiIiIgDIyMjIyMjIyMjIAAANDQ0NDQ0NDQ0AGRkZGQDS0tLS0tLS',
      '0tIA5ubmAAB8fHx8fHx8fHx8fAAAAAAA9/f39wAAAAAAAACRkZGRkZGRkQCurq6urq6urq4Ar6+vr6+vr68AcXFxcXFxcXFxAF1dXQBSUlJSUlJSUlJSUgBcXAAAAAAAODgANjY2NjY2NjYAYGBgACEhISEhISEhIQAiIiIiIiIiIiIiIgDIyMjIyMjIyMjIAAANDQ0N',
      'DQ0NDQ0AGRkZGQDS0tLS0tLS0tIA5ubmAAB8fHx8fHx8fHx8fAAAAAD39/f39wAAAAAAAACRkZGRkZGRkQCurq6urq6urgCvr6+vr6+vr68AcXFxcXFxcXFxAF1dXQBSUlJSUlJSUlJSUgBcXFwAAAA4ODgANjY2NjY2NjY2AAAAACEhISEhISEAAAAiIiIiIiIiIiIi',
      'IgDIyMjIyMjIyMjIAAAAAAANDQ0NAAAAAAAAAADS0tLS0tLS0tIA5ubmAAB8fHx8fHx8fHx8fAAAAAD39/f3AD09AAAAAAAAkZGRkZEAAAAAAACurq6urgCvr6+vr6+vr68AcXFxcXFxcXEAAAAAAABSUlJSUlJSUlJSUgBcXFwAAAA4ODgANjY2NjY2NjY2AAAAAAAA',
      'AAAAAAATEwAiIiIiIiIiIiIiIgDIyMjIyMjIyMgAAMvLy8sAAAAADg4ODg4ODgAA0tLS0tLS0tIAAAAAKioAfHx8fHx8fHx8fAAAAAAAAAAAPT09AMTExMTEAAAAAACSkpKSkpIAAAAAAACvr6+vr6+vr68AcXFxcXFxcQAAcnJycgAAUlJSUlJSUlJSUgAAAAAAAAAA',
      'AAAANjY2NjY2NjY2ADc3Nzc3Nzc3ABMTEwAAAAAAIiIiIiIAAAAAAAAAyMjIyADLy8vLy8vLywAODg4ODg4ODg4AAAAAAAAAAAAAAAAqKioAfHx8fHx8fHwAAAB9fX19fX0APT0AxMTExMTExMTEAJKSkpKSkpKSkgBYWFgAAK+vr6+vAAAAAAAAAAAAAABycnJycnJy',
      'AABSUlJSUlJSAABTU1NTU1NTUwAANjY2NjY2NjYANzc3Nzc3Nzc3ABMTEwAkJCQAAAAAAAAAIyMjIyMjAAAAAMvLy8vLy8vLywAODg4ODg4ODg4AOjo6Ojo6Ojo6OgAqKioAAAAAAAAAAAAAfX19fX19fX0AAADExMTExMTExMTEAJKSkpKSkpKSkgBYWFhYAAAAAAAA',
      's7Ozs7Ozs7OzAHJycnJycnJycnIAAAAAAAAAAFNTU1NTU1NTUwAANjY2NjY2NgA3Nzc3Nzc3Nzc3ABMTACQkJCQAWVlZACMjIyMjIyMjIyMjAMvLy8vLy8vLywAODg4ODg4ODg4AOjo6Ojo6Ojo6OgAqKioAAAABAQEAAH19fX19fX19fX19AMTExMTExMTExMTEAJKS',
      'kpKSkpKSkgBYWFhYAAAAAACzs7Ozs7Ozs7OzAHJycnJycnJycnIALy8vLwAAU1NTU1NTU1NTUwAAAAAAAAAAAAA3Nzc3Nzc3Nzc3NwAAACQkJCQAWVlZACMjIyMjIyMjIyMjAMvLy8vLy8vLywAODg4ODg4ODg4AOjo6Ojo6Ojo6OgAAAAAAAAABAQEAAH19fX19fX19',
      'fX19AMTExMTExMTExMTEAJKSkpKSkpKSkgAAAAAAk5OTAACzs7Ozs7Ozs7OzAHJycnJycnJycnIALy8vLwAAU1NTU1NTU1NTUwAAzMzMzMzMzAA3Nzc3Nzc3Nzc3NwAAAAAAAAAAWVlZACMjIyMjIyMjIyMjAMvLy8vLy8vLywAODg4ODg4ODg4AOjo6Ojo6Ojo6OgAA',
      'AAAAAAABAQEAAH19fX19fX19fX19AMTExMTExMTExMTEAJKSkpKSkpKSkgCTk5OTk5OTAACzs7Ozs7Ozs7OzAHJycnJycnJycnIALy8vLwAAU1NTU1NTU1NTUwAAzMzMzMzMzAA3Nzc3Nzc3Nzc3NwA4ODg4ODgAAAAAACMjIyMjIyMjIyMjAMvLy8vLy8sAAAAADg4O',
      'Dg4OAAAAADo6Ojo6Ojo6ADs7Ozs7OwAAAAAAAH19fX19fX19fX19AAAAAMTExMTExMTEAJKSkpKSkpKSAJOTk5OTk5OTAACzs7Ozs7Ozs7OzAHJycnJycnJyAAAAAAAAAAAAU1NTU1NTU1NTUwAAzMzMzMzMzMwANzc3Nzc3Nzc3ADg4ODg4ODg4ODgAACMjIyMjIyMj',
      'IyMAAAAAAAAAAADQ0NDQAAAAAAAADw8PAAAAADo6OjoAOzs7Ozs7OzsACAgICAAAfX19fX19fQAAfn5+fgAAAAAAAAAAAJKSkpKSkpKSAJOTk5OTk5OTAACzs7Ozs7OzswAAAAAAAAAAAAAAc3Nzc3Nzc3MAU1NTU1NTU1NTUwAAzMzMzMzMzMwAAAAAAAAAAAAAADg4',
      'ODg4ODg4ODgAACMjIyMjIyMjAAAkJCQkJCQkANDQ0NDQ0NDQAA8PDw8PDw8PAAAAAAA7Ozs7Ozs7OzsACAgICAgAAAAAAAAAAAB+fn5+fn5+fgAAAAAAAAAAAAAAAAAAAJOTk5OTk5OTAAAAAAAAAAAAAAC6urq6urq6ugBzc3Nzc3Nzc3MAU1NTU1NTAAAAAAAAzMzM',
      'zMzMzMwAAAAAAAAAAAAAADg4ODg4ODg4ODgAAAAAAAAAAAAAJCQkJCQkJCQkANDQ0NDQ0NDQAA8PDw8PDw8PDw8AAAA7Ozs7Ozs7OzsACAgICAgAAAAAAAAAAH5+fn5+fn5+fgAAAAAAAAAAAAApKSkpAJOTk5OTk5OTAAAAAAAAAAAAALq6urq6urq6ugBzc3Nzc3Nz',
      'c3MAAAAAAAAAVFRUVFQAzMzMzMzMzMwAALGxsbGxsbGxADg4ODg4ODg4ODgAAAAAAAAAAAAAJCQkJCQkJCQkANDQ0NDQ0NDQAA8PDw8PDw8PDw8AAAA7Ozs7Ozs7OzsAAAAAAAAAAAAAAAAAAH5+fn5+fn5+fgCCgoKCgoKCggApKSkpAJOTk5OTk5MAAJSUlJSUlJSU',
      'ALq6urq6urq6ugBzc3Nzc3Nzc3MAV1dXAFRUVFRUVFRUAMzMzMzMzAAAALGxsbGxsbGxsQA4ODg4ODg4ODgAAAAAAAAAAAAAJCQkJCQkJCQkANDQ0NDQ0NDQAA8PDw8PDw8PDw8AAAA7Ozs7Ozs7OzsAPDw8PDw8PDw8AAAAAH5+fn5+fn5+fgCCgoKCgoKCggAAKSkp',
      'AJOTk5OTAACUlJSUlJSUlJSUALq6urq6urq6ugBzc3Nzc3Nzc3MAV1dXAFRUVFRUVFRUAAAAAAAAACIiALGxsbGxsbGxsbEAODg4ODg4OAAAOTk5OTk5OTkAJCQkJCQkJCQkANDQ0NDQ0NAAAAAPDw8PDw8PDw8AAAA7Ozs7Ozs7OwA8PDw8PDw8PDw8AERERAB+fn5+',
      'fn5+AIKCgoKCgoKCgoIAAAAAAAAAAAAAAJSUlJSUlJSUlJSUALq6urq6urq6ugBzc3Nzc3Nzc3MAV1dXAFRUVFRUVFRUVAAuLi4AIiIiALGxsbGxsbGxsbEAODg4ODg4AAA5OTk5OTk5OTkAJCQkJCQkJCQkANDQ0NDQAAAREREADw8PDw8PAAAAAAAAADs7Ozs7OwA8',
      'PDw8PDw8PDw8AEREREQAfn5+fn5+AIKCgoKCgoKCgoIAAAAAAAAAAAAAAJSUlJSUlJSUlJSUALq6urq6urq6ugBzc3Nzc3Nzc3MAV1dXAFRUVFRUVFRUVAAuLi4AIiIiALGxsbGxsbGxsbEAAAAAAAAAADk5OTk5OTk5OTk5ACQkJCQkJCQAAAAAAAAAABEREREAAAAA',
      'AAAAABAQEBAQAAAAAAAAAAA8PDw8PDw8PDw8AEREREQAAAAAAAAAAIKCgoKCgoKCgoIAqampqampqampAJSUlJSUlJSUlJSUALq6urq6urq6AAAAAAAAAAAAAAAAAAAAAFRUVFRUVFRUVAAuLi4AIiIiALGxsbGxsbGxsbEAAAAAAAAAADk5OTk5OTk5OTk5AAAAJCQk',
      'AAAAJSUlJSUlABEREREALS0tABAQEBAQEBAQEAAAFBQUFAA8PDw8PDw8PDwAAAAAAAAAAAAKCgoKCgCCgoKCgoKCgoIAqampqampqampqQCUlJSUlJSUlJSUALq6urq6ugAAANbW1tbW1gAAf39/f39/AABUVFRUVFRUVAAAAAAAAAAAALGxsbGxsbGxsQAAsrKysrKy',
      'ADk5OTk5OTk5OTk5AGVlAAAAACUlJSUlJSUlJQAAAAAtLS0tABAQEBAQEBAQEAAAFBQUFAA8PDw8PDw8AAAAPT09PT09PQAKCgoKCgoAgoKCgoKCgoIAqampqampqampqQCUlJSUlJSUlJQAAAAAAAAAAADW1tbW1tbW1gAAf39/f39/fwBUVFRUVFRUAABVVVVVVVUA',
      'AAAAAACxsbGxALKysrKysrKysgA5OTk5OTk5OTk5AGVlZQAAJSUlJSUlJSUlJSUAAAAtLS0tABAQEBAQEBAQEAAAFBQUFAAAAAAAAAAAAD09PT09PT09PQAKCgoKCgoAgoKCgoKCgoIAqampqampqampqQAAAAAAAAAAAACVlZWVlZWVlQDW1tbW1tbW1gAAf39/f39/',
      'f38AVFRUVFQAAFVVVVVVVVUAMDAwMAAAAAAAsrKysrKysrKysrIAOTk5OTk5OTk5AGVlZQAAJSUlJSUlJSUlJSUAAAAAAAAAABAQEBAQEBAQEAAAAAAAAAAAAAA/Pz8/AD09PT09PT09PT0ACgoKCgoAAAAAAAAAAAAAqampqampqampqQDR0dHR0dHRAJWVlZWVlZWV',
      'lQDW1tbW1tbW1gAAf39/f39/f38AAAAAAAAAVVVVVVVVVVUAMDAwMAAAAAAAsrKysrKysrKysrIAAAAAAAAAAAAAAAAAAAAAJSUlJSUlJSUlJSUAJiYmJiYmAAAQEBAQEBAQABEREREREREREQA/Pz8/AD09PT09PT09PT0AAAAAAAAAAAAAAAAAAAAAqampqampqamp',
      'AADR0dHR0dHRAJWVlZWVlZWVlQDW1tbW1tbW1gAAf39/f39/f38AAABUVFQAVVVVVVVVVVUAMDAwMAAAAAAAsrKysrKysrKysrIAAG9vbwBCQkJCQkJCQkIAJSUlJSUlJSUlJSUAJiYmJiYmJgAAEBAQEBAAEREREREREREREQA/Pz8/AD09PT09PT09PT0APj4+Pj4+',
      'Pj4+AAAAAAAAAAAAqampqampANHR0dHR0dHRAJWVlZWVlZWVlQDW1tbW1tbW1gAAf39/f39/f38AAABUVFQAVVVVVVVVVVUAAAAAAAAAAAAAALKysrKysrKysrIAAG9vbwBCQkJCQkJCQkIAAAAAACUlJSUlJQAmJiYmJiYmJiYAAAAAAAAAEREREREREREREQAAAAAA',
      'AD09PT09PT09PQA+Pj4+Pj4+Pj4+AGNjY2NjY2MAAKmpqampANHR0dHR0dHRAJWVlZWVlZWVlQAAAAAAAAAAAAAAAAB/f39/fwAAAABUVFQAVVVVVVVVVVUAVlZWVlZWVlZWALKysrKysrKyAAAAAABvbwBCQkJCQkJCQkIAQUFBQQAAAAAAAAAmJiYmJiYmJiYAAAAA',
      '8fEAEREREREREREREQAAAAAAAAAAPT09PT09PQA+Pj4+Pj4+Pj4+AGNjY2NjY2NjYwAAAAAAANHR0dHR0dHRAJWVlZWVlZWVlQCWlpaWlpaWlgAA6OgAAAAAAACAgIAAAAAAAFVVVVVVVQBWVlZWVlZWVlZWAAAAAAAAAAAAtbW1tbUAAABCQkJCQkJCQkIAQUFBQQAA',
      'AAAAAAAmJiYmJiYmJiYAAAAA8fHxABERERERERERABISEhISEhIAAAAAAAAAAAA+Pj4+Pj4+Pj4+AGNjY2NjY2NjY2MAAAAAAAAAANHR0dEAAACVlZWVlZWVAJaWlpaWlpaWlgAA6OjoAAAAgICAgICAgICAAAAAAAAAAABWVlZWVlZWVlZWAAAAAAAAAAC1tbW1tbW1',
      'tQBCQkJCQkJCQkIAQUFBQQDNzc3NzQAmJiYmJiYmJiYAAAAA8fHxABEREREREREAEhISEhISEhISEgDb29vb29sAPj4+Pj4+Pj4+AGNjY2NjY2NjY2MAAAAAZGRkZAAAAAAfHx8AlZWVlZWVAJaWlpaWlpaWlgAA6OjoAAAAgICAgICAgICAgAAAAAAAAABWVlZWVlZW',
      'VlZWAAAAAAAAAAC1tbW1tbW1tQBCQkJCQkJCQkIAAAAAAM3Nzc3Nzc0AJiYmJiYmJgAAAAAAAAAAAAAAAAAAAAAAEhISEhISEhISEgDb29vb29vbAD4+Pj4AAAAAAGNjY2NjY2NjY2MAZGRkZGRkZGRkZAAfHx8AAAAAAAAAAJaWlpaWlpaWlgAAAAAAAAAAgICAgICA',
      'gICAgAAAAAAAcnIAVlZWVlZWVlYAV1dXV1dXVwC1tbW1tbW1tQBCQkJCQkJCAAAAAAAAzc3Nzc3Nzc3NACYmJiYAAAAnJycnJycnANra2tra2toAEhISEhISEhISEgDb29vb29vb2wAAAAA/Pz8/AABjY2NjY2NjY2MAZGRkZGRkZGRkZAAfHx8AAAAAAAAAAJaWlpaW',
      'lpaWlgAAAAAXFxcAgICAgICAgICAgAAAAAAAcnJyAFZWVlZWAABXV1dXV1dXVwC1tbW1tbW1tQAAAAAAAAAAQ0NDQ0MAzc3Nzc3Nzc3NAAAAAAAAJycnJycnJycnANra2tra2toAEhISEhISEhISEgDb29vb29vb2wA/Pz8/Pz8/PwAAY2NjY2NjYwBkZGRkZGRkZGRk',
      'ZAAAAAAAAAAAAAAAAJaWlpaWlpaWlgAAAAAXFxcAgICAgICAgICAAACBgYGBAHJyAAAAAAAAAFdXV1dXV1dXVwC1tbW1tbW1tQAODg4AQ0NDQ0NDQ0MAzc3Nzc3Nzc3NAAAAAAAAJycnJycnJycnANra2tra2traABISEhISEhISEgDb29vb29vb2wA/Pz8/Pz8/Pz8A',
      'Y2NjY2NjYwBkZGRkZGRkZGRkZABlZWVlZWVlZWUAAJaWlpaWlpaWAAAAAAAXFxcAgICAgICAgIAAgYGBgYGBgQAAAP//////AFdXV1dXV1dXVwC1tbW1tbW1AA4ODg4AQ0NDQ0NDQ0NDAM3Nzc3Nzc0A+Pj4AAAAJycnJycnJycnANra2tra2traABISEhISEhISEgDb',
      '29vb2wAAAAA/Pz8/Pz8/Pz8AAAAAAAAAAABkZGRkZGRkZGRkAGVlZWVlZWVlZWUAAAAAAAAAAAAAl5eXl5cAFxcAAAAAAAAAAACBgYGBgYGBgYEA////////AFdXV1dXV1dXVwAAAAAAAAAAAA4ODg4AQ0NDQ0NDQ0NDAM3Nzc3NzQD4+Pj4AAAAJycnJycnJycnANra',
      '2tra2traABISEhISEhIAAAAAAAAAAABISAA/Pz8/Pz8/Pz8AAAAAAAAAAABkZGRkZGRkZGRkAGVlZWVlZWVlZWUAKCgoKCgoAJeXl5eXl5eXAAAA2NjY2NjY2ACBgYGBgYGBgYEA////////AFdXV1dXV1dXVwBYWFhYWFhYAAAAAAAAQ0NDQ0NDQ0NDAAAAAAAAAAD4',
      '+Pj4AENDACcnJycnJycnANra2tra2toAAAAAAAAAAAATExMTExMTEwBISEgAPz8/Pz8/PwBAQEBAQEBAAABkZGRkAAAAAAAAAGVlZWVlZWVlZWUAKCgoKCgoAJeXl5eXl5eXlwDY2NjY2NjY2ACBgYGBgYGBgYEA////////AABXV1dXV1dXAFhYWFhYWFhYWAAAAAAA',
      'Q0NDQ0NDQ0MAREREREREREQAAAAAQ0NDACcnJycnJwAAAAAAAAAAAADc3Nzc3NzcABMTExMTExMTEwBISEgAPz8/Pz8/AEBAQEBAQEBAAAAAAAAAo6Ojo6OjowBlZWVlZWVlZWUAKCgoKCgoAJeXl5eXl5eXlwDY2NjY2NjY2NgAgYGBgYGBgYEA//////8ANDQAV1dX',
      'V1dXAFhYWFhYWFhYWAAAAAAAAAAAQ0NDQwBEREREREREREREAAAAQ0NDAAAAAAAAAAAoKCgoKCgoANzc3Nzc3NzcABMTExMTExMTEwAAAAAAAAAAAAAAAEBAQEBAQEBAADMzMwCjo6Ojo6Ojo6MAAGVlZWVlAAAAAAAoKCgoAJeXl5eXl5eXlwDY2NjY2NjY2NgAgYGB',
      'gYGBAAAAAAAAAAA0NDQAAAAAAAAAAFhYWFhYWFhYWABZWVlZWVlZAAAAAABEREREREREREREAAAAAAAAAAAAAAAAKCgoKCgoKCgoANzc3Nzc3NzcABMTExMTExMTEwAAAADi4uLi4uLiAEBAQEBAQEBAADMzMwCjo6Ojo6Ojo6OjAAAAAAAAAGdnZ2cAAAAAAJeXl5eX',
      'l5eXlwDY2NjY2NjY2NgAAAAAAAAAg4ODg4ODgwA0NAAAv7+/v7+/AFhYWFhYWFhYWABZWVlZWVlZWVlZAABEREREREREREREAEVFRUVFRUVFRUUAKCgoKCgoKCgoANzc3Nzc3NzcABMTExMTExMTEwAAAADi4uLi4uLiAEBAQEBAQEBAADMzMwCjo6Ojo6Ojo6OjAAAA',
      'AGdnZ2dnZ2dnZwAAAJeXl5eXl5eXlwDY2NjY2NjY2AAAAACDg4ODg4ODg4ODgwAAAL+/v7+/v7+/AFhYWFhYWFhYWABZWVlZWVlZWVlZAAAAREREREREREQAAEVFRUVFRUVFRUUAKCgoKCgoKCgoANzc3Nzc3NzcABMTExMTExMTEwAAAADi4uLi4uLiAEBAQEBAQEBA',
      'AAAAAACjo6Ojo6Ojo6OjAAAAAGdnZ2dnZ2dnZwBoaACXl5eXl5eXAAAAAAAAAAAAAPv7+wCDg4ODg4ODg4ODgwC/v7+/v7+/v7+/AFhYWFhYWFhYAFlZWVlZWVlZWVlZAGlpAABEREREREQARUVFRUVFRUVFRUUAKCgoKCgoKCgoAAAAAAAAAAAAABMTExMTExMAAAAA',
      'AADi4uLi4uLi4gBAQEBAQEAAAAAAAACjo6Ojo6Ojo6OjAAAAAGdnZ2dnZ2dnZwBoaGgAl5eXl5cAAJiYmJiYmJgA+/v7+wCDg4ODg4ODg4ODgwC/v7+/v7+/v7+/AAAAAAAAAAAAAFlZWVlZWVlZWVlZAGlpaQAAAAAAAAAARUVFRUVFRUVFRUUAKCgoKCgoKCgAACkp',
      'KSkpKSkAAAAAAAAAAAAAFBQUFAAA4uLi4uLi4gAAAAAAAAAAQUFBQQAAAKOjo6Ojo6OjAAAAAGdnZ2dnZ2dnZwBoaGgAAAAAAAAAmJiYmJiYmJgA+/v7+wCDg4ODg4ODg4ODgwC/v7+/v7+/v7+/ALS0tLS0tLS0AFlZWVlZWVlZWVlZAGlpaQAAOzs7OwAARUVFRUVF',
      'RUVFRUUAKCgoKCgoKAApKSkpKSkpKSkAAAAAAAAAFBQUFBQUFBQA4uLi4uLi4gAAAAAAAEFBQUFBQUFBQQCjo6OjowAAAAAAAABnZ2dnZ2dnAAAAAAAAAGdnZwCYmJiYmJiYmJiYAAAAAACDg4ODg4ODg4ODgwC/v7+/v7+/v78AALS0tLS0tLS0tAAAWVlZWVlZWVkA',
      'AAAAAAAAOzs7OwAARUVFRUVFRUVFRUUAAAAAAAAAAAApKSkpKSkpKSkAHR0dHQAAFBQUFBQUFBQUAOLi4uLiAP7+/gAAAEFBQUFBQUFBQQAAAAAAAKSkpKSkpAAAZ2dnZ2cAAGlpaWlpAGdnZwCYmJiYmJiYmJiYAO3t7QAAAACDg4ODg4MAAAAAAL+/v7+/v78AtLS0',
      'tLS0tLS0tLQAAAAAAAAAAABaWlpaWloAOzs7AAAAAEVFRUVFRUUAAAAAAAAAQkJCQgApKSkpKSkpKSkAHR0dHQAAFBQUFBQUFBQUAAAAAAAAAP7+/gAAAEFBQUFBQUFBQQAeHgAApKSkpKSkpKSkAAAAAAAAaWlpaWlpaQBnZwCYmJiYmJiYmJiYAO3t7QBOTk4AAAAA',
      'AAAAhISEhAAAAAAAAAAAtLS0tLS0tLS0tLQAAAAAAAAAWlpaWlpaWloAAAAAysrKygAAAAAAAAAARkZGRkYAQkJCQgApKSkpKSkpKSkAHR0dHQAAFBQUFBQUFBQUAAAAAAAAAP7+ABwcAEFBQUFBQUFBAB4eHgAApKSkpKSkpKSkpAAAAABpaWlpaWlpaWkAAACYmJiY',
      'mJiYmJiYAO3t7QBOTk4AAAAAhISEhISEhISEAADq6uoAtLS0tLS0tLS0tLQAAAAAAAAAWlpaWlpaWloAAMrKysrKysrKysoARkZGRkZGRkYAQkJCQgApKSkpKSkpKSkAAAAAAAAAFBQUFBQUFBQAABUVFRUVAAAAHBwcAEFBQUFBQUFBAB4eHgAApKSkpKSkpKSkpAAA',
      'AABpaWlpaWlpaWkAAAAAmJiYmJiYmJiYAO3t7QBOTgAAAAAAhISEhISEhISEAADq6urqALS0tLS0tLS0tLQAAAAAAAAAWlpaWlpaWloAAMrKysrKysrKysoARkZGRkZGRkZGAAAAAAApKSkpKSkpKQAqKioqKioAAAAUFBQUFAAAFRUVFRUVFRUAHBwcAEFBQUFBQUFB',
      'AB4eHgAApKSkpKSkpKSkpAAAAABpaWlpaWlpaWkAGBgYAJiYmJiYAAAAAAAAAAAAAADw8PAAhISEhISEhISEAADq6urqALS0tLS0tLS0tAC4uLi4uLgAWlpaWlpaWloAAMrKysrKysrKysoARkZGRkZGRkZGAAAAAAApKSkpKSkpACoqKioqKioqKgAAAAAAAAAVFRUV',
      'FRUVFRUAHBwcAAAAAAAAAAAAAAAAAAAAAKSkpKSkpKSkpAAAAABpaWlpaWlpaWkAGBgYGAAAAAAAmZmZmZmZmZmZAPDw8PAAhISEhISEhISEAAAAAAAAAAAAAAAAAAAAALi4uLi4uLgAWlpaWlpaWloAAMrKysrKysrKysoARkZGRkZGRkZGAAAAAAAAAAAAAAAAACoq',
      'KioqKioqKioAAAAAAAAVFRUVFRUVFRUAAAAAAMXFxcXFxcXFAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQABAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAAAAAAAAAAAAAAAAAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQAAAAAAAAAAAAAAAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAAAAAAAAAAAAAAAAAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAAAAAAAAAAAAAAEB',
      'AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAQEBAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAA',
      'AQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAABAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAEBAQAAAAAAAAAAAAAAAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEBAQAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEB',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAABAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEAAAAAAAAAAAAAAAAAAAAAAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEBAQAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAEBAQEBAAEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEBAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQAAAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAEBAQAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEAAQEBAQAAAAAAAAAAAAAAAAABAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAA',
      'AAAAAAAAAAAAAAABAQAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAAABAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAABAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEB',
      'AQAAAAAAAQAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAEBAQAAAQEBAQAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAEBAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQAAAAAAAAAAAAAAAAEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQAAAAAAAAAAAAAAAAEBAQAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAAAAAAAAAAAAAAAAAAAAAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAEBAQAAAAEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEAAAAAAAAAAAAAAAAAAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEAAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAQEBAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEAAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAQEBAQAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAA',
      'AQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEAAAAAAAAAAAAAAAAAAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEAAAAAAAAAAAAAAAAAAQEBAQAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAABAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQAAAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAABAQAAAAAAAQEAAAAAAAAAAAAAAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAABAQEAAAABAQEAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAB',
      'AQEAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAAAAAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQABAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAABAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAAEBAQEAAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAABAQEAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEAAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEB',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAAAAAAAAAAAAAAAAAAAAAAEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAAAAAAAAAAAAAAABAQEAAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAAAAAAAAAAAAAAABAQEAAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAQEBAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEAAQEBAAAAAAAAAAAAAAAAAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAAAAAAAAAAAAAAAAAAAAAAABAQEBAAAAAAAAAAAAAAAAAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAABAQEBAAAAAAAAAAAAAAAAAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAAAAAAAAAAAAAAAAAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEB',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQAAAAAAAAAAAAAAAQEBAQAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAABAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAAEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAEBAQAAAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQAAAAAAAAAAAAAAAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQAAAAAA',
      'AAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQAAAAAAAAAAAAAAAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAAAAAAAAAAAA',
      'AAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAQEBAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'] };
  const PATHS = (() => {
    const W = CONFIG.WORLD_W, H = CONFIG.WORLD_H, CH = 192, HALF = [10, 17, 27], MAX = 900, OFF = 255;
    const sm = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
    const NAMES = ['ERASE', 'DIRT', 'GRAVEL', 'COBBLE', null, 'STEPS'], SHOW = [0, 1, 2, 3, 5], SOUND = [null, 'dirt', 'dirt', 'stone', null, 'stone'];
    const GRAVEL = [[104, 96, 82], [128, 119, 102], [148, 138, 119], [165, 155, 135], [181, 172, 152], [198, 190, 171]];
    const STONE = [[82, 80, 78], [104, 102, 99], [124, 121, 115], [143, 139, 130], [161, 156, 145], [180, 175, 163]], WARM = [[92, 82, 68], [116, 104, 86], [138, 125, 104], [157, 143, 120], [174, 160, 136], [190, 178, 155]];
    const M = new Uint8Array(W * H); let U = null, V = null;      // U = how far along the stroke, V = across it (+64) and its width << 8: planks and stepping stones
    let ops = [], chunks = new Map(), ver = 0;
    const idx = (x, y) => y * W + x, inMap = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
    const old = (x, y) => WORLD_GEN.getRoadDist(x, y) < 0;         // one of the farm's own roads
    const farm = (x, y) => WORLD_GEN.groundAt(x, y).farm > 0.5;
    function free(x, y) {                                          // may a path lie here?
      if (x < 8 || y < 8 || x > W - 9 || y > H - 9 || WORLD_GEN.getWaterDist(x, y) < 3) return false;
      const s = WORLD_GEN.getSurfaceType(x, y), S = CONFIG.SURF; if (s !== S.GRASS && s !== S.YARD && !(s === S.DIRT && old(x, y) && farm(x, y))) return false;
      if (FARMLAND.isOn(Math.floor(x / FARMLAND.CW), Math.floor(y / FARMLAND.CH))) return false;
      const A = WHEAT.AREA; if (x > A.x0 - 3 && x < A.x1 + 3 && y > A.y0 - 4 && y < A.y1 + 3) return false;
      const hx = FARMHOUSE.x - FARMHOUSE.ax; if (x > hx + 13 && x < hx + FARMHOUSE.w - 13 && y > FARMHOUSE.y - 70 && y < FARMHOUSE.y - 2) return false;
      return true;
    }
    // a hand-drawn line: steadied, thinned out, then a smooth curve through what is left
    function steady(p) {
      let q = p.slice();
      for (let k = 0; k < 3; k++) q = q.map((a, i) => i === 0 || i === q.length - 1 ? a : [(q[i - 1][0] + a[0] * 2 + q[i + 1][0]) / 4, (q[i - 1][1] + a[1] * 2 + q[i + 1][1]) / 4]);
      const r = [q[0]]; for (const a of q) { const b = r[r.length - 1]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) >= 14) r.push(a); }
      const e = q[q.length - 1], b = r[r.length - 1]; if (r.length > 1 && Math.hypot(e[0] - b[0], e[1] - b[1]) < 7) r.pop(); r.push(e);
      return r.map((a) => [Math.round(a[0]), Math.round(a[1])]);
    }
    function curve(p) {
      if (p.length < 3) return p;
      const o = [], at = (i) => p[clamp(i, 0, p.length - 1)];
      for (let i = 0; i < p.length - 1; i++) {
        const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), n = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / 4));
        for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; o.push([0, 1].map((z) => 0.5 * (2 * b[z] + (c[z] - a[z]) * t + (2 * a[z] - 5 * b[z] + 4 * c[z] - d[z]) * t2 + (3 * b[z] - a[z] - 3 * c[z] + d[z]) * t3))); }
      }
      o.push(p[p.length - 1]); return o;
    }
    function make(m, w, p) {
      const q = curve(p), b = [1e9, 1e9, -1e9, -1e9], r = HALF[w] + 5; for (const a of q) { b[0] = Math.min(b[0], a[0]); b[1] = Math.min(b[1], a[1]); b[2] = Math.max(b[2], a[0]); b[3] = Math.max(b[3], a[1]); }
      return { m, w, p, q, box: [Math.max(0, Math.floor(b[0] - r)), Math.max(0, Math.floor(b[1] - r)), Math.min(W - 1, Math.ceil(b[2] + r)), Math.min(H - 1, Math.ceil(b[3] + r))] };
    }
    function raster(o, clip) {
      const x0 = Math.max(o.box[0], clip[0]), y0 = Math.max(o.box[1], clip[1]), x1 = Math.min(o.box[2], clip[2]), y1 = Math.min(o.box[3], clip[3]); if (x0 > x1 || y0 > y1) return;
      const w = x1 - x0 + 1, n = w * (y1 - y0 + 1), D = new Float32Array(n).fill(99), S = new Float32Array(n), L = new Float32Array(n), hw = HALF[o.w], R = hw + 5, q = o.q.length > 1 ? o.q : [o.q[0], [o.q[0][0] + 0.01, o.q[0][1]]];
      const flat = o.m === 5; let s0 = 0;
      for (let i = 0; i < q.length - 1; i++) {
        const [ax, ay] = q[i], dx = q[i + 1][0] - ax, dy = q[i + 1][1] - ay, len = Math.hypot(dx, dy) || 0.01;
        const X0 = Math.max(x0, Math.floor(Math.min(ax, ax + dx) - R)), X1 = Math.min(x1, Math.ceil(Math.max(ax, ax + dx) + R)), Y0 = Math.max(y0, Math.floor(Math.min(ay, ay + dy) - R)), Y1 = Math.min(y1, Math.ceil(Math.max(ay, ay + dy) + R));
        for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) {
          const t = ((x - ax) * dx + (y - ay) * dy) / (len * len);
          const c = clamp(t, 0, 1), ex = x - ax - dx * c, ey = y - ay - dy * c, d = Math.hypot(ex, ey), k = (y - y0) * w + x - x0;
          if (d < D[k]) { D[k] = d; S[k] = s0 + c * len; L[k] = (ex * -dy + ey * dx) >= 0 ? d : -d; }
        }
        s0 += len;
      }
      if (flat) for (const [e, f] of [[q[0], q[1]], [q[q.length - 1], q[q.length - 2]]]) {      // planks and bricks end straight, not round
        const ux = f[0] - e[0], uy = f[1] - e[1]; for (let y = Math.max(y0, Math.floor(e[1] - R - 3)); y <= Math.min(y1, e[1] + R + 3); y++) for (let x = Math.max(x0, Math.floor(e[0] - R - 3)); x <= Math.min(x1, e[0] + R + 3); x++) {
          const k = (y - y0) * w + x - x0; if ((x - e[0]) * ux + (y - e[1]) * uy < 0 && Math.hypot(x - e[0], y - e[1]) < R + 3 && D[k] > Math.hypot(x - e[0], y - e[1]) - 1.5) D[k] = 99;
        }
      }
      const soft = o.m === 1 ? 5 : (o.m === 2 ? 2.5 : 0);
      if ((o.m === 5) && !U) { U = new Uint16Array(W * H); V = new Uint16Array(W * H); }
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const k = (y - y0) * w + x - x0; if (D[k] > R) continue;
        const h = hw + (soft ? (vnoise(x + 9, y + 4, 13) - 0.5) * soft + (vnoise(x + 90, y + 31, 5) - 0.5) * soft * 0.5 : 0); if (D[k] >= h) continue;
        const i = idx(x, y);
        if (o.m === 0) { M[i] = old(x, y) && farm(x, y) ? OFF : 0; continue; }
        if (!free(x, y)) continue;
        M[i] = o.m === 1 && old(x, y) ? 0 : o.m;
        if (o.m === 5) { U[i] = S[k] & 0xffff; V[i] = clamp(Math.round(L[k]) + 64, 0, 127) | o.w << 8; }
      }
    }
    const eff = (x, y) => { if (!inMap(x, y)) return 0; const v = M[idx(x, y)]; return v === OFF ? 0 : (v || (old(x, y) ? 1 : 0)); };
    function cell(x, y, z, sy) {                                   // the pebble / stone this pixel belongs to
      const Y = y * sy, cx = Math.floor(x / z), cy = Math.floor(Y / z); let a = 1e9, b = 1e9, px = 0, py = 0, id = 0;
      for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) {
        const X = cx + u, Q = cy + v, h = hash2D(X * 3 + z, Q * 5 + 1), g = hash2D(X * 7 + 2, Q * 3 + z), qx = (X + 0.08 + h / 304) * z, qy = (Q + 0.08 + g / 304) * z, d = Math.hypot(x - qx, Y - qy);
        if (d < a) { b = a; a = d; px = qx; py = qy; id = h ^ (g << 1); } else if (d < b) b = d;
      }
      return { gap: b - a, px: Math.round(px), py: Math.round(py / sy), dx: x - px, dy: Y - py, id };
    }
    // v0.198: a stone is laid whole or not at all: it is there when its MIDDLE lies on the path, and then all of it is drawn, past the edge too.
    // So the edge of the path is the stones' own outline and the grass grows up to them.
    let tile = null;
    function stone(x, y) {                                         // 0 = joint, -1 = a stone that is not laid here, else its colour
      if (!tile) { const s = atob(COBBLES.px.join('')); tile = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) tile[i] = s.charCodeAt(i); }
      const w = COBBLES.w, h = COBBLES.h, tx = x % w, ty = y % h, i = ty * w + tx, k = tile[w * h + i] | tile[2 * w * h + i] << 8; if (!k) return 0;
      let dx = COBBLES.c[k][0] - tx, dy = COBBLES.c[k][1] - ty; if (dx > w / 2) dx -= w; else if (dx < -w / 2) dx += w; if (dy > h / 2) dy -= h; else if (dy < -h / 2) dy += h;
      const X = Math.round(x + dx), Y = Math.round(y + dy); if (eff(X, Y) !== 3) return -1;
      const c = COBBLES.pal[tile[i]], q = 0.93 + hash2D(Math.floor(x + dx - COBBLES.c[k][0] + 0.5) + k * 7, Math.floor(y + dy - COBBLES.c[k][1] + 0.5) + k) / 255 * 0.13;   // no two tiles quite alike
      return [Math.min(255, c[0] * q | 0), Math.min(255, c[1] * q | 0), Math.min(255, c[2] * q | 0)];
    }
    const laid = (x, y) => x >= 0 && y >= 0 && typeof stone(x, y) === 'object';
    const dim = (c, q) => [c[0] * q | 0, c[1] * q | 0, c[2] * q | 0];
    function cobble(x, y, d, inside, soil) {                       // d = depth inside the road (< 0 outside); null = the plain ground shows
      if (!K) { const q = stone(x, y); return typeof q === 'object' ? q : (inside ? dim(ground(x, y, -2), 0.8) : null); }      // the button's little picture
      const k = (y - K.y) * K.w + x - K.x, v = K.c[k];
      if (v) {
        if (d < 3.2 && vnoise(x + 40, y + 12, 11) > 0.46) { const b = TURF.blade(x, y, 0.34 * (1 - Math.max(0, d) / 3.2)); if (b) return b; }                     // here and there grass leans over the outer stones
        return [v & 255, v >> 8 & 255, v >> 16 & 255];
      }
      const up = K.c[k - K.w]; if (!inside && !up) return null;
      const c = soft(x, y, -d, soil); if (up) return dim(c, 0.70);                                                              // the shade lies only at the foot of a stone; the rest is the farm's own ground as it is
      return K.c[k - 1] || K.c[k + 1] || K.c[k - 2 * K.w] ? dim(c, 0.88) : c;
    }
    /* v0.200: a built edge, as a mason lays it: along the border of the path runs a course of its own, larger stones set side by side; the small
       stones of the floor fill the inside (each one whole) and the course closes up to them. Made for the painted part at once: K[pixel] = its colour, 0 = no stone. */
    const COURSE = 7.5; let K = null;                              // { x, y, w, h, c }
    function lay(X0, Y0, w, h, T, edge) {
      const n = w * h, low = new Float32Array(n).fill(99), mid = new Int32Array(n).fill(-1), id = new Int32Array(n), c = new Uint32Array(n), W0 = COBBLES.w, H0 = COBBLES.h, seeds = [], cand = [];
      for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k++) {
        if (T[k] === 3 && Math.abs(edge[k] - 4) < 0.75) cand.push([Math.imul(X0 + x, 73856093) ^ Math.imul(Y0 + y, 19349663), x, y]);
        const wx = X0 + x, wy = Y0 + y, tx = wx % W0, ty = wy % H0, i = ty * W0 + tx, q = tile[W0 * H0 + i] | tile[2 * W0 * H0 + i] << 8; if (!q) continue;
        let dx = COBBLES.c[q][0] - tx, dy = COBBLES.c[q][1] - ty; if (dx > W0 / 2) dx -= W0; else if (dx < -W0 / 2) dx += W0; if (dy > H0 / 2) dy -= H0; else if (dy < -H0 / 2) dy += H0;
        const cx = Math.round(x + dx), cy = Math.round(y + dy); if (cx < 0 || cy < 0 || cx >= w || cy >= h) continue; const m = cy * w + cx; if (T[m] !== 3) continue;
        mid[k] = m; low[m] = Math.min(low[m], T[k] === 3 ? edge[k] : 0); id[k] = 1 + q;
        // the floor: calm broad tones, lighter where it is walked on most, a little darker towards the sides
        const P = COBBLES.pal[tile[i]], f = (0.95 + hash2D(Math.floor(wx + dx + 0.5) * 3 + q, Math.floor(wy + dy + 0.5) + q) / 255 * 0.1) * (0.90 + vnoise(X0 + cx + 40, Y0 + cy + 9, 58) * 0.16 + Math.min(1, (edge[m] - COURSE) / 9) * 0.04 + WORLD_GEN.groundAt(clamp(X0 + cx, 0, W - 1), clamp(Y0 + cy, 0, H - 1)).worn * 0.05);
        c[k] = 255 << 24 | Math.min(255, P[2] * f) << 16 | Math.min(255, P[1] * f) << 8 | Math.min(255, P[0] * f);
      }
      for (let k = 0; k < n; k++) if (id[k] && low[mid[k]] < 6.2) { id[k] = 0; c[k] = 0; }
      cand.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const grid = new Map(), g = (x, y) => (y >> 3) * 4096 + (x >> 3);
      const near = (x, y, f) => { for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) { const l = grid.get(g(x, y) + v * 4096 + u); if (l) for (const q of l) f(q); } };
      for (const [r, x, y] of cand) { let ok = true; const gap = 8.6 + (r >>> 28) * 0.16; near(x, y, (q) => { if (Math.hypot(q.x - x, q.y - y) < gap) ok = false; }); if (!ok) continue; const q = { x, y, id: 100000 + seeds.length, r: r >>> 0 }; seeds.push(q); const k = g(x, y); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(q); }
      const touch = (k) => (id[k - 1] > 0 && id[k - 1] < 100000) || (id[k + 1] > 0 && id[k + 1] < 100000) || (id[k - w] > 0 && id[k - w] < 100000) || (id[k + w] > 0 && id[k + w] < 100000);
      const own = new Int32Array(n);
      for (let y = 1, k; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
        k = y * w + x; if (T[k] !== 3 || id[k] || edge[k] > COURSE + 3.5 || touch(k)) continue;
        let a = 99, b = 99, best = null; near(x, y, (q) => { const d = Math.hypot(q.x - x, (q.y - y) * 1.1); if (d < a) { b = a; a = d; best = q; } else if (d < b) b = d; });
        if (best && a < 5.9 + (best.r >>> 5 & 7) * 0.12 && b - a > 1.1) own[k] = best.id - 99999;
      }
      { const A = seeds.map(() => [0, 1e9, 1e9, -1, -1]); for (let k = 0; k < n; k++) if (own[k]) { const q = A[own[k] - 1], x = k % w, y = (k / w) | 0; q[0]++; q[1] = Math.min(q[1], x); q[2] = Math.min(q[2], y); q[3] = Math.max(q[3], x); q[4] = Math.max(q[4], y); }
        for (let k = 0; k < n; k++) if (own[k]) { const q = A[own[k] - 1], a = q[3] - q[1] + 1, b = q[4] - q[2] + 1; if (q[0] < 14 || a < 4 || b < 4 || q[0] / (a * b) < 0.56) own[k] = 0; } }
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
        const k = y * w + x, o = own[k]; if (!o) continue; const q = seeds[o - 1], up = own[k - w] === o, dn = own[k + w] === o, lf = own[k - 1] === o, rt = own[k + 1] === o; if (!up && !dn && !lf && !rt) continue;
        const l = (x - q.x) * 0.5 + (y - q.y) * 1.2, z = !dn ? 0.70 : (!up || (!lf && y < q.y) ? 1.16 : (!rt ? 0.84 : (l < -3 ? 1.05 : (l > 3 ? 0.92 : 1)))) - (hash2D(X0 + x, Y0 + y) < 12 ? 0.07 : 0);
        const f = z * (0.90 + (q.r >>> 8 & 15) / 15 * 0.13), t = [[156, 147, 134], [150, 146, 140], [143, 145, 146], [152, 143, 132]][q.r >>> 12 & 3];
        c[k] = 255 << 24 | Math.min(255, t[2] * f) << 16 | Math.min(255, t[1] * f) << 8 | Math.min(255, t[0] * f);
      }
      const P = [];                                                // pebbles in the holes that are left, and a few that rolled off into the grass
      for (let y = 3; y < h - 3; y++) for (let x = 3; x < w - 3; x++) { const k = y * w + x, inn = T[k] === 3; if (!inn && (T[k] !== 0 || edge[k] > 7)) continue; const g = Math.imul(X0 + x, 83492791) ^ Math.imul(Y0 + y, 29876423), u = (g ^ g >>> 13) >>> 0; if (inn ? (u % 100 < 24) : (u % 1000 < 4)) P.push([u, x, y]); }
      P.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      for (const [u, x, y] of P) {
        const a = 2 + (u >>> 9 & 1), b = 2 + (u >>> 11 & 1) * (a === 3 ? 1 : 0); let ok = true; for (let v = -1; v <= b && ok; v++) for (let q = -1; q <= a; q++) if (c[(y + v) * w + x + q]) { ok = false; break; } if (!ok) continue;
        const f = 0.84 + (u >>> 14 & 7) * 0.02; for (let v = 0; v < b; v++) for (let q = 0; q < a; q++) { if (a === 3 && b === 3 && (u >>> 17 & 1) && q === 2 && v === 0) continue; const z = f * (v === 0 ? 1.1 : (v === b - 1 ? 0.8 : 0.95)); c[(y + v) * w + x + q] = 255 << 24 | 136 * z << 16 | 142 * z << 8 | 149 * z; }
      }
      K = { x: X0, y: Y0, w, h, c };
    }
    function step(x, y) {                                          // is this pixel on a stepping stone? (they lie one after another along the path)
      if (!inMap(x, y) || M[idx(x, y)] !== 5) return 0;
      const s = U[idx(x, y)], v = V[idx(x, y)], l = (v & 127) - 64, w = v >> 8, r = Math.floor(s / 17), n = w + 1;
      let best = 0;
      for (let k = 0; k < n; k++) {
        const j = hash2D(r * 3 + k, 71), c = n === 1 ? (r & 1 ? 2 : -2) : (k - (n - 1) / 2) * 16.5 + (j % 3 - 1), a = 6.6 + j % 3 * 0.35, b = 6.4 + (j >> 3) % 3 * 0.4;
        const e = Math.pow(Math.abs(s - r * 17 - 8.5 - (k & 1 ? 3 : 0)) / a, 2.5) + Math.pow(Math.abs(l - c) / b, 2.5) + (vnoise(x + 3, y + 8, 4) - 0.5) * 0.4; if (e < 1) best = 1 + (j ^ r * 5) % 200;
      }
      return best;
    }
    function chamfer(A, w, h) {
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; let d = A[i]; if (x) d = Math.min(d, A[i - 1] + 1); if (y) { d = Math.min(d, A[i - w] + 1); if (x) d = Math.min(d, A[i - w - 1] + 1.4); if (x < w - 1) d = Math.min(d, A[i - w + 1] + 1.4); } A[i] = d; }
      for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; let d = A[i]; if (x < w - 1) d = Math.min(d, A[i + 1] + 1); if (y < h - 1) { d = Math.min(d, A[i + w] + 1); if (x) d = Math.min(d, A[i + w - 1] + 1.4); if (x < w - 1) d = Math.min(d, A[i + w + 1] + 1.4); } A[i] = d; }
      return A;
    }
    function paint(box) {
      const NEAR = 22, x0 = Math.max(0, box[0] - NEAR), y0 = Math.max(0, box[1] - NEAR), x1 = Math.min(W - 1, box[2] + NEAR), y1 = Math.min(H - 1, box[3] + NEAR), G = 34;
      const X0 = x0 - G, Y0 = y0 - G, w = x1 - x0 + 1 + 2 * G, h = y1 - y0 + 1 + 2 * G, n = w * h, T = new Uint8Array(n), mine = new Float32Array(n), soil = new Float32Array(n), hard = new Float32Array(n), edge = new Float32Array(n);
      for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k++) { const X = X0 + x, Y = Y0 + y, t = T[k] = eff(X, Y); mine[k] = inMap(X, Y) && M[idx(X, Y)] ? 0 : 99; soil[k] = t === 1 ? 0 : 99; hard[k] = t === 2 || t === 3 ? 0 : 99; }
      for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k++) { const t = T[k]; edge[k] = (x && T[k - 1] !== t) || (x < w - 1 && T[k + 1] !== t) || (y && T[k - w] !== t) || (y < h - 1 && T[k + w] !== t) ? 0.5 : 99; }
      chamfer(mine, w, h); chamfer(soil, w, h); chamfer(hard, w, h); chamfer(edge, w, h);
      stone(0, 0); if (T.includes(3)) lay(X0, Y0, w, h, T, edge); else K = { x: X0, y: Y0, w, h, c: new Uint32Array(n) };
      const im = new ImageData(x1 - x0 + 1, y1 - y0 + 1), d = im.data;
      for (let y = y0, o = 0; y <= y1; y++) for (let x = x0; x <= x1; x++, o += 4) {
        const k = (y - Y0) * w + x - X0; if (mine[k] > NEAR) continue;
        const s = WORLD_GEN.getSurfaceType(x, y), S = CONFIG.SURF; if (s !== S.GRASS && s !== S.YARD && s !== S.DIRT) continue;
        const t = T[k]; if (s === S.DIRT && !old(x, y)) continue;           // sand
        if (t === 1 && old(x, y) && mine[k] > 5) continue;                  // the old road itself, away from the change
        const c = colour(x, y, t, edge[k], soil[k], hard[k]); d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
      }
      for (let cy = Math.floor(y0 / CH); cy <= Math.floor(y1 / CH); cy++) for (let cx = Math.floor(x0 / CH); cx <= Math.floor(x1 / CH); cx++) {
        const key = cy * 100 + cx; let c = chunks.get(key); if (!c) { c = document.createElement('canvas'); c.width = c.height = CH; chunks.set(key, c); }
        c.getContext('2d').putImageData(im, x0 - cx * CH, y0 - cy * CH);
      }
      K = null; ver++;
    }
    function ground(x, y, dr) { const a = WORLD_GEN.groundAt(x, y), e = TURF.density(x, y, a.dw, dr, a.farm, a.worn, a.deep); return TURF.color(x, y, e, dr, a.deep); }
    // v0.201: the ground in and beside a stone road. dr runs on through the border (< 0 inside), so nothing changes AT the border: the grass thins out
    // blade by blade from the meadow to the middle of the road, more in one place, less in another
    function soft(x, y, dr, soil) {
      const a = WORLD_GEN.groundAt(x, y), n = vnoise(x + 5, y + 61, 26) * 0.6 + vnoise(x + 88, y + 7, 9) * 0.4, v = dr + (n - 0.42) * 17;
      const full = TURF.density(x, y, a.dw, soil, a.farm, a.worn * 0.6, a.deep), e = full * sm(-9, 9, v); return TURF.color(x, y, e, soil < 9 ? soil : 99, a.deep);
    }
    function colour(x, y, t, d, soil, hard) {
      if (t < 2 && hard < 9) { const q = cobble(x, y, -hard, false, soil); if (q) return q; }       // the outer stones reach over the edge
      if (t === 0) return hard < 22 ? soft(x, y, hard, soil) : ground(x, y, Math.min(soil, 99));
      if (t === 1) return ground(x, y, -d);
      if (t === 5) {
        const q = step(x, y); if (!q) return step(x, y - 1) ? TURF.E[0] : ground(x, y, step(x - 1, y) || step(x + 1, y) || step(x, y + 1) ? 5 : 15);
        const P = q % 3 ? STONE : WARM, u = !step(x, y - 1), v = !step(x, y + 1), l = !step(x - 1, y), r = !step(x + 1, y);
        return P[clamp(3 + (q % 2) + (u || l ? 1 : 0) - (v ? 3 : (r ? 2 : 0)) - (hash2D(x, y) < 22 ? 1 : 0), 0, 5)];
      }
      if (t === 3) return cobble(x, y, d, true, 99);
      if (t !== 4 && d < 3) { const b = TURF.blade(x, y, 0.18 * (1 - d / 3)); if (b) return b; }                                 // a few blades lean over the edge
      if (t === 2) {
        const c = cell(x, y, 3.3, 1.2); if (eff(c.px, c.py) !== 2) return soft(x, y, -d, 99);
        if (c.gap < 0.55) return GRAVEL[c.id % 3 ? 1 : 0];
        const l = c.dx + c.dy * 1.4; return (c.id % 11 === 0 ? WARM : GRAVEL)[clamp(2 + c.id % 3 + (l < -0.8 ? 1 : 0) - (l > 1 ? 1 : 0), 1, 5)];
      }
      return ground(x, y, 3);
    }
    const meet = (a, b) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];
    function again(box) { for (let y = box[1]; y <= box[3]; y++) M.fill(0, idx(box[0], y), idx(box[2], y) + 1); for (const o of ops) if (meet(o.box, box)) raster(o, box); paint(box); }
    function add(m, w, p) { const o = make(m, w, p); ops.push(o); raster(o, o.box); paint(o.box); return o; }
    const union = (l) => l.reduce((a, o) => a ? [Math.min(a[0], o.box[0]), Math.min(a[1], o.box[1]), Math.max(a[2], o.box[2]), Math.max(a[3], o.box[3])] : o.box.slice(), null);

    // ---- the drawing mode
    let on = false, mat = 1, wid = 1, tool = 'free', view = null, zoom0 = 1, back = [], line = null, fingers = new Map(), pan = null, last = null; const ui = {};
    const layer = document.createElement('canvas');
    function snap(a, b) {                                          // a straight line sticks to the level, the upright and the diagonals when it is close to them
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]), g = Math.atan2(b[1] - a[1], b[0] - a[0]), k = Math.round(g / (Math.PI / 4)) * Math.PI / 4; return Math.abs(g - k) < 0.11 ? [a[0] + Math.cos(k) * l, a[1] + Math.sin(k) * l] : b;
    }
    const drawn = () => !line ? null : (tool === 'line' ? [line[0], snap(line[0], line[line.length - 1])].map((a) => a.map(Math.round)) : steady(line));
    function refresh() {
      ui.ov.classList.toggle('show', on); ui.panel.classList.toggle('show', on); document.getElementById('hud').classList.toggle('building', on); document.getElementById('touch-ui').classList.toggle('building', on);
      if (!on) return;
      ui.mats.forEach((b, i) => b.classList.toggle('on', tool !== 'move' && SHOW[i] === mat)); ui.wids.forEach((b, i) => b.classList.toggle('on', i === wid));
      for (const k of ['free', 'line', 'move']) ui[k].classList.toggle('on', tool === k);
      ui.undo.disabled = ops.length <= back.length && ops.every((o, i) => o === back[i]);
      ui.hint.textContent = tool === 'move' ? 'DRAG TO LOOK AROUND' : (mat === 0 ? 'DRAG OVER A PATH TO ERASE IT' : (tool === 'line' ? 'DRAG FROM THE START TO THE END' : 'DRAW THE PATH WITH YOUR FINGER')) + ' - TWO FINGERS: MOVE';
    }
    function open() {
      if (on) return; const st = PLAYER.state;
      if (st.mountPhase !== 'none' || PLOW.active() || ERASE.active() || GATECLIP.active() || COOPDOOR.active() || COOPDOOR.inside() || HOUSE.active() || HOUSE.visible()) { GAME.showToast('NOT NOW'); return; }
      on = true; back = ops.slice(); view = { x: st.x, y: st.y }; tool = tool === 'move' ? 'free' : tool; zoom0 = RENDERER.zoom(); RENDERER.setZoomIndex(0); refresh();
    }
    function close(keep) {
      if (!on) return;
      if (!keep) { const b = union(ops.filter((o) => !back.includes(o)).concat(back.filter((o) => !ops.includes(o)))); ops = back.slice(); if (b) again(b); }
      on = false; line = null; pan = null; fingers.clear(); RENDERER.setZoomIndex(zoom0); refresh(); if (keep) GAME.save();
    }
    function undo() { if (ops.length <= back.length) return; const o = ops.pop(); again(o.box); AUDIO.playGrassRustle(); refresh(); }
    function finish() {
      const p = drawn(); line = null; if (!p) return;
      if (ops.length >= MAX) { GAME.showToast('NO MORE PATHS'); return; }
      const l = p.length > 1 ? Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) : 0; if (mat !== 0 && p.length < 3 && l < 5) return;      // only a tap
      const o = add(mat, wid, p);
      if (mat !== 0) { let any = false; for (const a of o.q) if (free(Math.round(a[0]), Math.round(a[1]))) any = true; if (!any) { ops.pop(); again(o.box); GAME.showToast('NO PATH CAN LIE HERE'); refresh(); return; } }
      if (mat === 0) AUDIO.playGrassRustle(); else for (let i = 0; i < 3; i++) setTimeout(() => AUDIO.playFootstep(SOUND[mat], false), i * 90);
      refresh();
    }
    function init() {
      const $ = (i) => document.getElementById(i); ui.ov = $('path-overlay'); ui.panel = $('path-panel'); ui.hint = $('path-hint'); ui.undo = $('path-undo');
      for (const k of ['free', 'line', 'move']) ui[k] = $('path-' + k);
      ui.mats = SHOW.map((m) => { const n = NAMES[m]; const b = document.createElement('button'); b.type = 'button'; b.className = 'path-mat'; b.innerHTML = `<canvas width="30" height="22"></canvas><span>${n}</span>`; $('path-mats').append(b); return b; });
      ui.wids = [0, 1, 2].map((i) => $('path-w' + i));
      const tap = (el, f) => el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); AUDIO.unlock(); f(); refresh(); });
      ui.mats.forEach((b, i) => tap(b, () => { mat = SHOW[i]; if (tool === 'move') tool = 'free'; })); ui.wids.forEach((b, i) => tap(b, () => { wid = i; }));
      for (const k of ['free', 'line', 'move']) tap(ui[k], () => { tool = k; });
      tap(ui.undo, undo); tap($('path-done'), () => close(true)); tap($('path-cancel'), () => close(false));
      $('btn-paths').addEventListener('click', () => { AUDIO.unlock(); open(); });
      const at = (e) => { const p = RENDERER.screenToWorld(e.clientX, e.clientY); return [p.x, p.y]; }, mid = () => { const f = [...fingers.values()]; return [f.reduce((a, q) => a + q[0], 0) / f.length, f.reduce((a, q) => a + q[1], 0) / f.length]; };
      ui.ov.addEventListener('pointerdown', (e) => {
        if (!on) return; e.preventDefault(); try { ui.ov.setPointerCapture(e.pointerId); } catch (x) { /* a made-up pointer */ }
        fingers.set(e.pointerId, [e.clientX, e.clientY]);
        if (fingers.size > 1 || tool === 'move') { line = null; pan = mid(); } else if (!pan) { line = [at(e)]; last = e; }
      });
      ui.ov.addEventListener('pointermove', (e) => {
        if (!fingers.has(e.pointerId)) return; e.preventDefault(); fingers.set(e.pointerId, [e.clientX, e.clientY]);
        if (pan) { const m = mid(), k = RENDERER.pixel(); view.x -= (m[0] - pan[0]) / k; view.y -= (m[1] - pan[1]) / k; pan = m; hold(); return; }
        if (!line) return; last = e; push(at(e));
      });
      const end = (e) => { if (!fingers.delete(e.pointerId)) return; if (pan) { if (!fingers.size) pan = null; else pan = mid(); return; } if (e.type === 'pointercancel') line = null; else finish(); };
      ui.ov.addEventListener('pointerup', end); ui.ov.addEventListener('pointercancel', end);
      swatches(); refresh();
    }
    const push = (p) => { const b = line[line.length - 1]; if (line.length === 1 || tool === 'line' || Math.hypot(p[0] - b[0], p[1] - b[1]) > 3) line.push(p); };
    const hold = () => { view.x = clamp(view.x, 100, W - 100); view.y = clamp(view.y, 80, H - 80); };
    function update(dt) {                                          // a line drawn to the side of the screen takes the view along
      if (!on || !line || !last) return;
      const r = ui.ov.getBoundingClientRect(), E = 42, f = (v, a, b) => v < a + E ? (v - a - E) / E : (v > b - E ? (v - b + E) / E : 0), sx = f(last.clientX, r.left, r.right), sy = f(last.clientY, r.top, r.bottom);
      if (!sx && !sy) return; view.x += sx * 170 * dt; view.y += sy * 170 * dt; hold(); const p = RENDERER.screenToWorld(last.clientX, last.clientY); push([p.x, p.y]);
    }
    function drawMark(g, cx, cy, vw, vh) {
      const p = on && drawn(); if (!p) return;
      if (layer.width !== vw || layer.height !== vh) { layer.width = vw; layer.height = vh; }
      const l = layer.getContext('2d'), q = curve(p); l.clearRect(0, 0, vw, vh); l.lineCap = 'round'; l.lineWidth = HALF[wid] * 2;
      for (let i = 0; i < Math.max(1, q.length - 1); i++) {
        const a = q[i], b = q[i + 1] || a, n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6));
        for (let k = 0; k < n; k++) { const u = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n], v = [a[0] + (b[0] - a[0]) * (k + 1) / n, a[1] + (b[1] - a[1]) * (k + 1) / n];
          l.strokeStyle = mat === 0 ? '#ff7a5c' : (free(Math.round(v[0]), Math.round(v[1])) ? '#fff0b8' : '#e0452c'); l.beginPath(); l.moveTo(u[0] - cx, u[1] - cy); l.lineTo(v[0] - cx + 0.01, v[1] - cy); l.stroke(); }
      }
      g.globalAlpha = 0.5; g.drawImage(layer, 0, 0); g.globalAlpha = 1;
    }
    function swatches() {                                          // the buttons show the real thing
      const X = 40, Y = 40, keep = []; if (!U) { U = new Uint16Array(W * H); V = new Uint16Array(W * H); }
      ui.mats.forEach((b, n) => {
        const m = SHOW[n];
        const g = b.querySelector('canvas').getContext('2d'), im = g.createImageData(30, 22);
        if (m === 0) { g.fillStyle = '#5f7d31'; g.fillRect(0, 0, 30, 22); g.strokeStyle = '#ffd9c9'; g.lineWidth = 3; g.beginPath(); g.moveTo(9, 5); g.lineTo(21, 17); g.moveTo(21, 5); g.lineTo(9, 17); g.stroke(); return; }
        for (let y = -3; y < 25; y++) for (let x = -3; x < 33; x++) { const i = idx(X + x, Y + y); if (m === 1) keep.push([i, M[i]]); M[i] = y >= 2 && y < 20 ? m : 0; U[i] = x + 7; V[i] = clamp(y - 11 + 64, 0, 127) | 1 << 8; }
        for (let y = 0; y < 22; y++) for (let x = 0; x < 30; x++) { const inn = y >= 2 && y < 20, d = inn ? Math.min(y - 1, 20 - y) : Math.min(Math.abs(y - 1), Math.abs(20 - y)) + 1; let c; const f = m === 1 || m === 2;
          c = inn ? (m === 1 ? TURF.color(X + x, Y + y, 0, -d - 3, 0) : colour(X + x, Y + y, m, d, 99, 99)) : TURF.color(X + x, Y + y, 0.8, 20, 0); if (m === 5 && inn && !step(X + x, Y + y)) c = TURF.color(X + x, Y + y, 0.8, 20, 0);
          const o = (y * 30 + x) * 4; im.data[o] = c[0]; im.data[o + 1] = c[1]; im.data[o + 2] = c[2]; im.data[o + 3] = 255; }
        g.putImageData(im, 0, 0);
      });
      for (const [i, v] of keep) M[i] = v;
    }
    function draw(g, cx, cy, vw, vh) { for (const [k, c] of chunks) { const x = (k % 100) * CH - cx, y = Math.floor(k / 100) * CH - cy; if (x < vw && y < vh && x + CH > 0 && y + CH > 0) g.drawImage(c, x, y); } }
    const at = (x, y) => { x = Math.round(x); y = Math.round(y); if (!inMap(x, y)) return 0; const v = M[idx(x, y)]; return v === OFF ? 0 : v; };
    return {
      init, open, close, undo, update, draw, drawMark, at, add, free, active: () => on, view: () => on ? view : null, version: () => ver, count: () => ops.length,
      hides: (x, y) => ver > 0 && at(x, y) > 0 && !WORLD_GEN.hitsStatic(x - 1, y - 3, 2, 3),                                  // a flower or a small plant under the path
      sound: (x, y) => { if (!ver) return null; x = Math.round(x); y = Math.round(y); if (!inMap(x, y)) return null; const v = M[idx(x, y)]; return v === OFF ? 'grass' : (v === 5 && !step(x, y) ? null : SOUND[v] || null); },
      serialize: () => ops.map((o) => [o.m, o.w].concat(...o.p)),
      restore: (l) => {
        if (!Array.isArray(l)) return;
        for (const a of l.slice(0, MAX)) { if (!Array.isArray(a) || a.length < 4 || a.length % 2 || !a.every(Number.isFinite) || !SHOW.includes(a[0]) || !HALF[a[1]]) continue; const p = []; for (let i = 2; i < a.length; i += 2) p.push([a[i], a[i + 1]]); ops.push(make(a[0], a[1], p)); }
        const b = union(ops); if (b) again(b);
      }
    };
  })();

  const PARTICLES = (() => {
    const bursts = [];
    const butterflies = [];
    const pollen = [];
    const fireflies = [];

    function init() {
      const rng = createRNG(8080);
      const bColors = ['#ffe575', '#ff9ec2', '#99e6ff', '#ffffff'];
      for (let i = 0; i < 18; i++) {
        butterflies.push({
          x: 240 + rng() * (CONFIG.WORLD_W - 460),
          y: 230 + rng() * (CONFIG.OLD_H - 420), maxY: CONFIG.OLD_H,
          angle: rng() * Math.PI * 2,
          turnTimer: rng() * 2,
          wingPhase: rng() * Math.PI * 2,
          color: bColors[Math.floor(rng() * bColors.length)]
        });
      }
      for (let i = 0; i < 46; i++) {
        pollen.push({
          x: rng() * CONFIG.WORLD_W,
          y: rng() * CONFIG.OLD_H,
          phase: rng() * Math.PI * 2,
          speed: 5 + rng() * 8
        });
      }
      for (let i = 0; i < 44; i++) {
        fireflies.push({
          x: 180 + rng() * (CONFIG.WORLD_W - 320),
          y: 180 + rng() * (CONFIG.OLD_H - 320),
          phase: rng() * Math.PI * 2,
          speed: 0.6 + rng() * 0.9
        });
      }
    }

    LATER.add(() => {                             // v0.104
      const r = createRNG(1048), bc = ['#ffe575', '#ff9ec2', '#99e6ff', '#ffffff'];
      for (let i = 0; i < 9; i++) { const g = FOREST_LAKE.GLADES[i % 3]; butterflies.push({ x: g[0] + (r() - 0.5) * 90, y: g[1] + (r() - 0.5) * 60, angle: r() * 6.28, turnTimer: r() * 2, wingPhase: r() * 6.28, color: bc[i % 4] }); }
      for (let i = 0; i < 30; i++) pollen.push({ x: r() * CONFIG.WORLD_W, y: CONFIG.OLD_H + r() * (CONFIG.WORLD_H - CONFIG.OLD_H), phase: r() * 6.28, speed: 5 + r() * 8 });
      for (let i = 0; i < 64; i++) { const g = i < 22 ? FOREST_LAKE.GLADES[i % 4] : null; fireflies.push({ x: g ? g[0] + (r() - 0.5) * g[2] * 1.6 : i < 44 ? 450 + r() * 300 : 500 + r() * 1000, y: g ? g[1] + (r() - 0.5) * g[3] * 1.6 : 1400 + r() * 400, phase: r() * 6.28, speed: 0.6 + r() * 0.9 }); }
    });

    function spawnDust(x, y, surface) {
      if (surface === 'water') {   // v0.46: splash droplets that fall back
        const wc = ['#eef9ff', '#c4e7f7', '#94cde8'];
        for (let i = 0; i < 5; i++) {
          bursts.push({
            x: x + (Math.random() - 0.5) * 9, y: y - 1,
            vx: (Math.random() - 0.5) * 26, vy: -14 - Math.random() * 18, gravity: 70,
            life: 0.3 + Math.random() * 0.2, maxLife: 0.5, size: 1,
            color: wc[Math.floor(Math.random() * wc.length)]
          });
        }
        return;
      }
      const colors = surface === 'dirt' ? ['#e0be8f', '#c79a63', '#f5e2c4']
                   : (surface === 'wood' ? ['#d4a772', '#a87544'] : ['#d9e8c5', '#a9cf82', '#e8f0d8']);
      for (let i = 0; i < 3; i++) {
        bursts.push({
          x: x + (Math.random() - 0.5) * 7,
          y: y + (Math.random() - 0.5) * 3,
          vx: (Math.random() - 0.5) * 20,
          vy: -8 - Math.random() * 14,
          life: 0.26 + Math.random() * 0.22,
          maxLife: 0.46,
          size: Math.random() > 0.4 ? 2 : 1,
          color: colors[Math.floor(Math.random() * colors.length)]
        });
      }
    }

    function spawnLeafRustle(x, y) {
      const colors = ['#7ac458', '#4fa145', '#a1de6f'];
      for (let i = 0; i < 5; i++) {
        bursts.push({
          x: x + (Math.random() - 0.5) * 8,
          y: y - 4 + (Math.random() - 0.5) * 4,
          vx: (Math.random() - 0.5) * 32,
          vy: -16 - Math.random() * 20,
          gravity: 55,
          life: 0.35 + Math.random() * 0.3,
          maxLife: 0.65,
          size: Math.random() > 0.5 ? 2 : 1,
          color: colors[Math.floor(Math.random() * colors.length)]
        });
      }
    }

    // v0.37: golden chaff / loose grains kicked up when walking through ripe wheat
    function spawnChaff(x, y) {
      const colors = ['#efc65a', '#d39b34', '#f7e2a0', '#b38a3c'];
      for (let i = 0; i < 4; i++) {
        bursts.push({
          x: x + (Math.random() - 0.5) * 10,
          y: y + (Math.random() - 0.5) * 4,
          vx: (Math.random() - 0.5) * 26,
          vy: -10 - Math.random() * 16,
          gravity: 40,
          life: 0.4 + Math.random() * 0.35,
          maxLife: 0.75,
          size: 1,
          color: colors[Math.floor(Math.random() * colors.length)]
        });
      }
    }

    function update(dt, time) {
      for (let i = bursts.length - 1; i >= 0; i--) {
        const p = bursts[i];
        p.life -= dt;
        if (p.life <= 0) {
          bursts.splice(i, 1);
          continue;
        }
        if (p.gravity) p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }

      for (const b of butterflies) {
        b.turnTimer -= dt;
        if (b.turnTimer <= 0) {
          b.turnTimer = 0.8 + Math.random() * 1.8;
          b.angle += (Math.random() - 0.5) * 1.8;
        }
        b.x += Math.cos(b.angle) * 16 * dt;
        b.y += Math.sin(b.angle) * 12 * dt + Math.sin(time * 5 + b.wingPhase) * 6 * dt;
        if (b.x < 160) b.angle = 0;
        if (b.x > CONFIG.WORLD_W - 160) b.angle = Math.PI;
        if (b.y < 160) b.angle = Math.PI * 0.5;
        if (b.y > (b.maxY || CONFIG.WORLD_H) - 160) b.angle = -Math.PI * 0.5; if (!b.maxY && b.y < 1200) b.angle = Math.PI * 0.5;
      }

      for (const m of pollen) {
        m.x += m.speed * dt;
        m.y += Math.sin(time * 0.8 + m.phase) * 4 * dt;
        if (m.x > CONFIG.WORLD_W) m.x -= CONFIG.WORLD_W;
      }

      for (const f of fireflies) {
        f.x += Math.sin(time * f.speed + f.phase) * 9 * dt;
        f.y += Math.cos(time * f.speed * 0.85 + f.phase) * 7 * dt;
      }

      const streams = WORLD_GEN.getCurrentStreams();
      for (let i = 0; i < streams.length; i++) {
        const st = streams[i];
        st.segFloat += st.speed * dt;
        const maxS = st.spline.segments.length;
        if (st.segFloat >= maxS) st.segFloat -= maxS;
      }
    }

    return {
      init, spawnDust, spawnLeafRustle, spawnChaff, update,
      bursts, butterflies, pollen, fireflies
    };
  })();

  /* ===========================================================================
     SECTION 7: INPUT — KEYBOARD + 360° MOBILE THUMBSTICK + POSE/RUN BUTTONS
     =========================================================================== */
  const INPUT = (() => {
    const keys = {};
    const joy = { active: false, pointerId: null, dx: 0, dy: 0 };
    let runTouch = false;
    let runPointerId = null;

    const isTouchLikely =
      ('ontouchstart' in window) ||
      (navigator.maxTouchPoints > 0) ||
      (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);

    let touchUiShown = isTouchLikely;

    function init(onShortcut) {
      window.addEventListener('keydown', (e) => {
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
          e.preventDefault();
        }
        if (!keys[e.code] && onShortcut) onShortcut(e.code);
        keys[e.code] = true;
      }, { passive: false });

      window.addEventListener('keyup', (e) => { keys[e.code] = false; });

      window.addEventListener('blur', () => {
        for (const k in keys) keys[k] = false;
        resetJoystick();
        runTouch = false;
        document.getElementById('run-btn').classList.remove('pressed');
      });

      window.addEventListener('touchstart', () => {
        if (!touchUiShown) {
          touchUiShown = true;
          updateTouchVisibility(true);
        }
      }, { passive: true });

      bindVirtualJoystick();
      bindRunButton();
    }

    function resetJoystick() {
      joy.active = false;
      joy.pointerId = null;
      joy.dx = 0;
      joy.dy = 0;
      const knob = document.getElementById('joy-knob');
      if (knob) knob.style.transform = 'translate3d(0px, 0px, 0px)';
    }

    function bindVirtualJoystick() {
      const zone = document.getElementById('joy-zone');
      const knob = document.getElementById('joy-knob');

      function updateFromClient(clientX, clientY) {
        const rect = zone.getBoundingClientRect();
        const cx = rect.left + rect.width * 0.5;
        const cy = rect.top + rect.height * 0.5;
        const maxR = rect.width * 0.34;

        let ox = clientX - cx;
        let oy = clientY - cy;
        const dist = Math.hypot(ox, oy);
        if (dist > maxR) {
          ox = (ox / dist) * maxR;
          oy = (oy / dist) * maxR;
        }
        knob.style.transform = `translate3d(${ox.toFixed(1)}px, ${oy.toFixed(1)}px, 0px)`;

        const norm = dist / maxR;
        const deadzone = 0.2;
        if (norm < deadzone) {
          joy.dx = 0;
          joy.dy = 0;
        } else {
          // v0.64: one walking speed in every direction. (ox, oy) were already cut to the ring but divided by the full distance,
          // so the further the thumb went past the ring the SLOWER he walked - to the right there is room for that, to the left the screen ends.
          const len = Math.hypot(ox, oy) || 1;
          joy.dx = ox / len;
          joy.dy = oy / len;
        }
      }

      zone.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        AUDIO.unlock();
        if (joy.pointerId !== null) return;
        joy.active = true;
        joy.pointerId = e.pointerId;
        zone.setPointerCapture(e.pointerId);
        updateFromClient(e.clientX, e.clientY);
      });

      zone.addEventListener('pointermove', (e) => {
        if (!joy.active || e.pointerId !== joy.pointerId) return;
        e.preventDefault();
        updateFromClient(e.clientX, e.clientY);
      });

      const endJoy = (e) => {
        if (e.pointerId !== joy.pointerId) return;
        e.preventDefault();
        resetJoystick();
      };
      zone.addEventListener('pointerup', endJoy);
      zone.addEventListener('pointercancel', endJoy);
    }

    function bindRunButton() {
      const btn = document.getElementById('run-btn');
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        AUDIO.unlock();
        runPointerId = e.pointerId;
        runTouch = true;
        btn.setPointerCapture(e.pointerId);
        btn.classList.add('pressed');
      });
      const endRun = (e) => {
        if (e.pointerId !== runPointerId) return;
        e.preventDefault();
        runPointerId = null;
        runTouch = false;
        btn.classList.remove('pressed');
      };
      btn.addEventListener('pointerup', endRun);
      btn.addEventListener('pointercancel', endRun);
    }

    function updateTouchVisibility(isPlaying) {
      document.getElementById('touch-ui').classList.toggle('visible', isPlaying && touchUiShown);
    }

    function getMoveVector() {
      let vx = 0, vy = 0;
      if (RENDERER.MAP.isOpen() || PATHS.active()) return { vx: 0, vy: 0 };   // v0.55: the farmer waits while the full map is open
      if (keys.KeyA || keys.ArrowLeft) vx -= 1;
      if (keys.KeyD || keys.ArrowRight) vx += 1;
      if (keys.KeyW || keys.ArrowUp) vy -= 1;
      if (keys.KeyS || keys.ArrowDown) vy += 1;

      if (vx !== 0 || vy !== 0) {
        const len = Math.hypot(vx, vy);
        vx /= len;
        vy /= len;
      } else if (joy.active) {
        vx = joy.dx;
        vy = joy.dy;
      }

      const sprint = Boolean(keys.ShiftLeft || keys.ShiftRight || runTouch);
      return { vx, vy, sprint };
    }

    return { init, getMoveVector, updateTouchVisibility };
  })();

  /* ===========================================================================
     SECTION 8: PLAYER — CUSTOM FARMER CONTROLLER, BLINK, EMOTE & BANK SLIDING
     =========================================================================== */
  /* v0.42: FOREST - places the Gemini trees, undergrowth, rocks and dead wood over the world (end of WORLD_GEN.generate).
     THE FARM STAYS READABLE: no tree inside the farm bounds (FARM_BOUNDS) and a soft edge around them: first an open
     ring with only bushes, ferns and saplings, then a band of sparse small trees, then the real forest.
     ZONES with one dominant species (~78%) and a few from the neighbouring zones; zone borders are bent by noise so the
     woods blend into each other: north = spruce / pine, west = oak, south = maple, east of the river = birch, willows
     along the water. Density = forest depth x a slow noise (clumps and glades).
     SMART DETAILS: nothing is placed where a crown would hide it; undergrowth sits in FRONT of trunks; saplings grow near
     a parent of the same species on the forest edge; dead wood (logs, stumps, roots) lies in forest gaps with mushrooms
     next to it; big boulders sit in open ground with small stones around them; wet stones line the banks; the farm
     meadow only gets flowers, grass tufts and a few pebbles. Own RNG = the same world every time. */
  const FARM_BOUNDS = { x0: 250, y0: 205, x1: 1509, y1: 915 };   // v0.53: x1 +384 (was 1125)
  const FOREST = (() => {
    const TREES = {
      oak:    { big: ['oak_young_try1'], mid: ['oak_small1', 'oak_small3'], small: ['oak_small2'] },
      pine:   { big: ['pine1'], mid: ['pine2'], small: ['pine3'] },
      birch:  { big: ['birch1'], mid: ['birch2'], small: ['birch2'] },   // v0.105g: the small birch and the birch sapling were taken out at the user's request
      maple:  { big: ['maple1'], mid: ['maple2'], small: ['maple3'] },
      willow: { big: ['willow1'], mid: ['willow2'], small: ['willow3'] }
    };
    const SAPLING = { oak: 'sapling_oak', pine: 'sapling_spruce', birch: 'sapling_maple', maple: 'sapling_maple', willow: 'sapling_willow' };
    const SECOND = { pine: [['oak', 5], ['birch', 4], ['maple', 2]], oak: [['maple', 5], ['pine', 3], ['birch', 2]],
                     maple: [['oak', 5], ['birch', 3], ['pine', 2]], birch: [['pine', 4], ['maple', 4], ['oak', 2]],
                     willow: [['birch', 6], ['oak', 4]] };
    function makeNoise(seed, size) {
      const h = (i, j) => { let k = Math.imul(i, 374761393) + Math.imul(j, 668265263) + seed * 1013 | 0; k = Math.imul(k ^ (k >>> 13), 1274126177); return ((k ^ (k >>> 16)) >>> 0) / 4294967296; };
      return (x, y) => {
        const fx = x / size, fy = y / size, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j;
        const su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
        return (h(i, j) * (1 - su) + h(i + 1, j) * su) * (1 - sv) + (h(i, j + 1) * (1 - su) + h(i + 1, j + 1) * su) * sv;
      };
    }
    function pick(rng, table) {
      let t = 0; for (const e of table) t += e[1];
      let r = rng() * t; for (const e of table) { r -= e[1]; if (r <= 0) return e[0]; }
      return table[table.length - 1][0];
    }
    const UNDER = [['fern', 30], ['mush_brown', 12], ['mush_red', 6], ['berry_bush', 10], ['rock_moss', 8], ['branch', 10],
                   ['grass_tuft', 8], ['rock_mossy', 6], ['rock_mossy_fern', 5], ['flower_bush', 5]];
    const FARM_MEADOW = [['flowers_yellow', 26], ['flowers_purple', 22], ['grass_tuft', 30], ['pebbles', 8], ['rock_round', 5], ['rock_flat', 4], ['rock_pebbles4', 5]];
    const WILD_MEADOW = [['flowers_yellow', 16], ['flowers_purple', 16], ['grass_tuft', 18], ['pebbles', 6], ['rock_round', 6], ['rock_flat', 5],
                         ['rock_sandy', 6], ['rock_pointed', 5], ['rock_pair_grass', 6], ['rock_pebbles4', 4], ['branch', 4], ['flower_bush', 4], ['berry_bush', 4]];
    const BANK = [['rock_wet_dark', 34], ['rock_round', 16], ['rock_mossy', 14], ['rock_pebbles4', 14], ['rock_flat', 10], ['pebbles', 8], ['grass_tuft', 8]];
    const EDGE = [['berry_bush', 28], ['flower_bush', 24], ['fern', 26], ['rock_mossy_fern', 8], ['grass_tuft', 14]];
    const DEADWOOD = [['log_mossy', 30], ['log_hollow', 22], ['stump', 22], ['stump_broken', 14], ['root_upturned', 12]];
    const SOLID = { stump: 0.6, stump_broken: 0.6, root_upturned: 0.6, log_mossy: 0.85, log_hollow: 0.85 };
    const BIG = ['rock_big1', 'rock_big2', 'rock_big3', 'rock_big4', 'rock_big5', 'rock_big6'];
    const SMALLROCK = [['rock_round', 3], ['rock_flat', 3], ['rock_pebbles4', 2], ['pebbles', 2], ['rock_mossy', 2], ['rock_pointed', 1]];
    let count = 0;

    // distance from a point to the farm bounds (0 inside)
    const FB = FARM_BOUNDS;
    const outDist = (x, y) => Math.hypot(Math.max(FB.x0 - x, 0, x - FB.x1), Math.max(FB.y0 - y, 0, y - FB.y1));
    const inFarm = (x, y) => x >= FB.x0 && x <= FB.x1 && y >= FB.y0 && y <= FB.y1;

    function build(props, colliders, E) {
      const F = PIXEL_ATLAS.FLORA, rng = createRNG(42042);
      const nDen = makeNoise(11, 170), nZx = makeNoise(23, 210), nZy = makeNoise(37, 210), nMix = makeNoise(51, 90);
      const trees = [], smalls = [];
      const grass = (x, y) => { x = x | 0; y = y | 0; return x >= 0 && y >= 0 && x < E.W && y < E.H && E.surfaceMap[y * E.W + x] === E.SURF.GRASS; };
      const hits = (x, y, w, h) => colliders.some(c => x < c.x + c.w && x + w > c.x && y < c.y + c.h && y + h > c.y);
      const okGround = (x, y, road, water) => x > 20 && y > 30 && x < E.W - 20 && y < E.H - 14 && grass(x, y) &&
        E.getRoadDist(x, y) >= road && E.getWaterDist(x, y) >= water && !E.blockedArea(x, y);
      const nearTree = (x, y, d) => trees.some(t => Math.hypot(t.x - x, t.y - y) < d);
      const nearest = (x, y) => { let b = null, bd = 1e9; for (const t of trees) { const d = Math.hypot(t.x - x, t.y - y); if (d < bd) { bd = d; b = t; } } return b ? { t: b, d: bd } : null; };
      // a small thing is useless where a crown covers it (it is drawn before the tree and sits inside its picture)
      const hidden = (x, y) => trees.some(t => y <= t.y + 1 && y > t.y - t.h * 0.9 && Math.abs(x - t.x) < t.w * 0.44);
      const spaceOk = (x, y, r) => trees.every(t => Math.hypot(t.x - x, (t.y - y) * 1.2) > (t.r + r) * 0.78 && Math.hypot(t.x - x, t.y - y) > 18);
      const smallOk = (x, y, d) => smalls.every(q => Math.hypot(q[0] - x, q[1] - y) > (d || 9));
      const zoneOf = (x, y, water) => {
        if (water < 40) return 'willow';
        const px = x + (nZx(x, y) - 0.5) * 170, py = y + (nZy(x, y) - 0.5) * 170;
        if (py < 215) return 'pine';
        if (px > 1534) return 'birch';
        if (py > 905) return 'maple';
        if (px < 255) return 'oak';
        return py < 560 ? 'pine' : 'maple';
      };

      function addTree(name, sp, x, y) {
        const f = F[name], ax = f[1], ay = f[2], tw = f[3], w = f[4], h = f[5];
        props.push({ type: 'tree', spriteKey: 'fl_' + name, x: x - ax, y: y - ay, w, h, cx: x, cy: y,
                     canopyW: w, canopyH: Math.round(h * 0.72), sortY: y });
        const cw = Math.max(8, Math.min(22, Math.round(tw * 0.55)));
        colliders.push({ x: x - cw / 2, y: y - 6, w: cw, h: 7 });
        trees.push({ x, y, r: w * 0.36, w, h, sp }); count++;
      }
      function addItem(name, x, y, solid) {
        const f = F[name]; if (!f) return false;
        const ax = f[1], ay = f[2], tw = f[3], w = f[4], h = f[5];
        if (hidden(x, y)) return false;
        if (solid) { const cw = Math.round(tw * solid); if (hits(x - cw / 2, y - 5, cw, 6)) return false; colliders.push({ x: x - cw / 2, y: y - 5, w: cw, h: 6 }); }
        props.push({ type: 'flora', spriteKey: 'fl_' + name, x: x - ax, y: y - ay, w, h, bx: x, by: y, sortY: y });
        smalls.push([x, y]); count++; return true;
      }

      // 1. old oaks standing alone in the farm meadow (farm landmarks)
      for (const [x, y] of [[285, 290], [330, 825], [890, 315], [1659, 650]]) {
        const sf = E.surfaceMap[y * E.W + x];   // v0.52: the farm's old shade oaks stand on the yard earth too
        if ((sf === E.SURF.GRASS || sf === E.SURF.YARD) && E.getRoadDist(x, y) >= 34 && E.getWaterDist(x, y) >= 34 &&
            !E.blockedArea(x, y) && !hits(x - 12, y - 8, 24, 9)) addTree('oak_try1', 'oak', x, y);
      }
      // 2. the forest, by zones, fading out towards the farm
      for (let gy = 34; gy < E.H - 12; gy += 17) {
        for (let gx = 20; gx < E.W - 18; gx += 17) {
          const x = gx + Math.round((rng() - 0.5) * 13), y = gy + Math.round((rng() - 0.5) * 13);
          const a = rng(), b = rng(), c = rng(), d = rng(), e = rng(), f2 = rng();
          if (!okGround(x, y, 24, 18)) continue;
          if (y > 160 && y < 228 && x > 262 && x < 960) continue;          // the northern fence line
          if (x > 1589 && x < 1829 && y > 375 && y < 615) continue;        // the glade east of the river
          const od = outDist(x, y), water = E.getWaterDist(x, y);
          if (od < 50) continue;                                            // open ring around the farm
          const border = Math.min(x, E.W - x, y, E.H - y);
          let dens = od < 115 ? 0.16 : (border < 110 ? 0.66 : (border < 210 ? 0.46 : 0.3));
          dens *= 0.28 + 1.2 * nDen(x, y);
          if (a >= dens) continue;
          const zone = zoneOf(x, y, water);
          const sp = (b < 0.78 || zone === 'willow' && water < 30) ? zone : pick(() => nMix(x, y) * 0.999, SECOND[zone]);
          if (sp === 'willow' && water >= 40) continue;
          if (sp !== 'willow' && water < 26) continue;
          let size = border < 100 ? (c < 0.55 ? 'big' : c < 0.88 ? 'mid' : 'small') : (c < 0.3 ? 'big' : c < 0.66 ? 'mid' : 'small');
          if (od < 115) size = c < 0.55 ? 'small' : 'mid';                // the edge band: young trees only
          const list = TREES[sp][size], name = list[Math.floor(d * list.length)];
          const r = F[name][4] * 0.36;
          if (od < 50 + r * 0.5) continue;                                  // crowns stay off the open ring
          if (!spaceOk(x, y, r) || hits(x - 11, y - 8, 22, 9)) continue;
          addTree(name, sp, x, y);
          if (e < 0.5) {   // undergrowth in FRONT of the trunk (where it is seen)
            const ux = Math.round(x + (rng() - 0.5) * 36), uy = Math.round(y + 6 + rng() * 18), un = pick(rng, UNDER);
            if (okGround(ux, uy, 10, 12) && smallOk(ux, uy) && !hits(ux - 5, uy - 3, 10, 5)) addItem(un, ux, uy);
          }
          if (f2 < 0.05) rng();
        }
      }
      // 3. the open ring around the farm: bushes, ferns and saplings of the nearest species (the forest "spreading")
      for (let i = 0; i < 900; i++) {
        const x = 30 + Math.round(rng() * (E.W - 60)), y = 40 + Math.round(rng() * (E.H - 60)), od = outDist(x, y);
        if (od < 6 || od > 130) continue;
        if (!okGround(x, y, 16, 18) || !smallOk(x, y, 14) || hits(x - 8, y - 4, 16, 6)) continue;
        const n = nearest(x, y);
        if (!n || n.d > 95 || n.d < 22) continue;
        if (rng() < 0.42) { if (rng() < 0.6) addItem(SAPLING[n.t.sp], x, y); }
        else addItem(pick(rng, EDGE), x, y);
      }
      // 4. dead wood in the gaps of the forest, with mushrooms beside it
      let dead = 0;
      for (let i = 0; i < 2500 && dead < 30; i++) {
        const x = 30 + Math.round(rng() * (E.W - 60)), y = 40 + Math.round(rng() * (E.H - 60));
        if (outDist(x, y) < 120 || !okGround(x, y, 18, 20) || nearTree(x, y, 22) || !nearTree(x, y, 60) || !smallOk(x, y, 26)) continue;
        const nm = pick(rng, DEADWOOD);
        if (!addItem(nm, x, y, SOLID[nm])) continue;
        dead++;
        if (rng() < 0.7) { const mx = x + (rng() < 0.5 ? -1 : 1) * (10 + Math.round(rng() * 8)), my = y + 2 + Math.round(rng() * 6);
          if (okGround(mx, my, 10, 12) && smallOk(mx, my, 6)) addItem(rng() < 0.65 ? 'mush_brown' : 'mush_red', mx, my); }
      }
      // 5. big boulders in OPEN ground (edges, near roads, the wild glades), each with a few small stones around it
      let big = 0;
      for (let i = 0; i < 3000 && big < 16; i++) {
        const x = 40 + Math.round(rng() * (E.W - 80)), y = 60 + Math.round(rng() * (E.H - 100)), od = outDist(x, y);
        if (od < 20 && !(x > 1589 && x < 1829 && y > 375 && y < 615)) continue;
        if (!okGround(x, y, 22, 20) || nearTree(x, y, 34) || !smallOk(x, y, 40)) continue;
        if (!addItem(BIG[Math.floor(rng() * BIG.length)], x, y, 0.7)) continue;
        big++;
        const k = 1 + Math.floor(rng() * 3);
        for (let j = 0; j < k; j++) {
          const sx = Math.round(x + (rng() - 0.5) * 56), sy = Math.round(y + 2 + (rng() - 0.3) * 14);
          if (Math.abs(sx - x) < 16 || !okGround(sx, sy, 10, 12) || !smallOk(sx, sy, 7)) continue;
          addItem(pick(rng, SMALLROCK), sx, sy);
        }
      }
      // 6. wet stones on the river and lake banks, in small groups
      for (let i = 0; i < 6000; i++) {
        const x = 30 + Math.round(rng() * (E.W - 60)), y = 40 + Math.round(rng() * (E.H - 60)), w = E.getWaterDist(x, y);
        if (w < 9 || w > 22 || rng() > 0.3) continue;
        if (!okGround(x, y, 10, 9) || !smallOk(x, y, 12) || hits(x - 5, y - 3, 10, 5)) continue;
        addItem(pick(rng, BANK), x, y);
      }
      // 7. meadows: the farm meadow is kept tidy (flowers, grass, a few pebbles); the wild ones get more variety
      for (let i = 0; i < 190; i++) {
        const x0 = 40 + rng() * (E.W - 80), y0 = 50 + rng() * (E.H - 80), farm = inFarm(x0, y0);
        const table = farm ? FARM_MEADOW : WILD_MEADOW, nm = pick(rng, table), k = 1 + Math.floor(rng() * (farm ? 3 : 2));
        for (let j = 0; j < k; j++) {
          const x = Math.round(x0 + (rng() - 0.5) * 30), y = Math.round(y0 + (rng() - 0.5) * 18);
          if (!okGround(x, y, 10, 14) || nearTree(x, y, 18) || !smallOk(x, y) || hits(x - 5, y - 3, 10, 5)) continue;
          addItem(j === 0 ? nm : pick(rng, table), x, y);
        }
      }
      // 8. medium stones along the roadsides (outside the farm)
      for (let i = 0; i < 2000; i++) {
        const x = 40 + Math.round(rng() * (E.W - 80)), y = 60 + Math.round(rng() * (E.H - 100)), rd = E.getRoadDist(x, y);
        if (rd < 14 || rd > 24 || inFarm(x, y) || rng() > 0.25) continue;
        if (!okGround(x, y, 14, 14) || nearTree(x, y, 16) || !smallOk(x, y, 30)) continue;
        addItem(pick(rng, [['rock_cracked', 30], ['rock_mossy_fern', 20], ['rock_sandy', 20], ['rock_pair_grass', 15], ['rock_pointed', 15]]), x, y);
      }
    }
    /* v0.104: THE SOUTHERN WOODS around the forest lake: dense and dark, the same trees; maples in the north, birches in the east, pines in the south, oaks
       in the west; willows on the shore, drowned dead trees in the swamp. Glades stay open; below the lake (where crowns would hide the water) only small trees */
    function south(props, colliders, E) {
      const F = PIXEL_ATLAS.FLORA, rng = createRNG(104104), L = FOREST_LAKE, Y0 = 1120, S = E.SURF, surf = (x, y) => E.surfaceMap[(y | 0) * E.W + (x | 0)];
      const nDen = makeNoise(71, 150), nZx = makeNoise(73, 190), nZy = makeNoise(79, 190), nMix = makeNoise(83, 90);
      const trees = props.filter((p) => p.type === 'tree' && p.cy > 960).map((p) => ({ x: p.cx, y: p.cy, r: p.w * 0.36, w: p.w, h: p.h, sp: 'maple' }));
      const smalls = props.filter((p) => p.type === 'flora' && p.by > 1040).map((p) => [p.bx, p.by]);
      const near = (x, y, w, h) => colliders.some((c) => c.y > 1000 && x < c.x + c.w && x + w > c.x && y < c.y + c.h && y + h > c.y);
      const ok = (x, y, road, water) => x > 18 && y > Y0 - 10 && x < E.W - 18 && y < E.H - 12 && surf(x, y) === S.GRASS && E.getRoadDist(x, y) >= road && E.getWaterDist(x, y) >= water;
      const space = (x, y, r) => trees.every((t) => Math.hypot(t.x - x, (t.y - y) * 1.2) > (t.r + r) * 0.74 && Math.hypot(t.x - x, t.y - y) > 18);
      const nearTree = (x, y, d) => trees.some((t) => Math.hypot(t.x - x, t.y - y) < d);
      const free = (x, y, d) => smalls.every((q) => Math.hypot(q[0] - x, q[1] - y) > (d || 9));
      const hidden = (x, y) => trees.some((t) => y <= t.y + 1 && y > t.y - t.h * 0.9 && Math.abs(x - t.x) < t.w * 0.44);
      const zone = (x, y, water) => {
        if (water < 46) return 'willow';
        const px = x + (nZx(x, y) - 0.5) * 220, py = y + (nZy(x, y) - 0.5) * 180;
        if (py > 1780) return 'pine'; if (px > 1600) return py > 1500 ? 'pine' : 'birch'; if (px < 380) return py < 1400 ? 'oak' : 'pine';
        return py < 1290 ? 'maple' : (px > 1480 ? 'birch' : 'oak');
      };
      function tree(name, sp, x, y, key, wet) {
        const f = F[name], ax = f[1], ay = f[2], tw = f[3], w = f[4], h = f[5];
        props.push({ type: 'tree', spriteKey: key || 'fl_' + name, x: x - ax, y: y - ay, w, h, cx: x, cy: y, canopyW: w, canopyH: Math.round(h * 0.72), sortY: y });
        const cw = Math.max(8, Math.min(22, Math.round(tw * 0.55))); colliders.push({ x: x - cw / 2, y: y - 6, w: cw, h: 7 });
        trees.push({ x, y, r: w * 0.36, w, h, sp }); count++;
      }
      function item(name, x, y, solid) {
        const f = F[name]; if (!f || hidden(x, y)) return false;
        if (solid) { const cw = Math.round(f[3] * solid); if (near(x - cw / 2, y - 5, cw, 6)) return false; colliders.push({ x: x - cw / 2, y: y - 5, w: cw, h: 6 }); }
        props.push({ type: 'flora', spriteKey: 'fl_' + name, x: x - f[1], y: y - f[2], w: f[4], h: f[5], bx: x, by: y, sortY: y }); smalls.push([x, y]); count++; return true;
      }
      // 1. landmarks: the island's old willow, the willow of the southern spit, the two that frame the jetty
      const I = L.ISLE;
      for (const [n, sp, x, y] of [['willow1', 'willow', I.x - 6, I.y + 12], ['birch2', 'birch', I.x + 40, I.y + 6], ['willow3', 'willow', I.x - 44, I.y + 2], ['willow1', 'willow', 1104, 1716], ['willow2', 'willow', 908, 1352], ['willow1', 'willow', 1120, 1318]])
        if (surf(x, y) === S.GRASS) tree(n, sp, x, y);
      item('flower_bush', I.x + 20, I.y + 24); item('rock_mossy_fern', I.x - 28, I.y + 24); item('fern', I.x + 8, I.y + 28);
      // 2. the woods
      for (let gy = Y0; gy < E.H - 10; gy += 17) for (let gx = 20; gx < E.W - 18; gx += 17) {
        const x = gx + Math.round((rng() - 0.5) * 13), y = gy + Math.round((rng() - 0.5) * 13), a = rng(), b = rng(), c = rng(), d = rng(), e = rng();
        if (!ok(x, y, 24, 16)) continue;
        const gl = L.glade(x, y); if (gl > 0.08) continue;
        const water = E.getWaterDist(x, y), border = Math.min(x, E.W - x, E.H - y), isle = Math.hypot((x - I.x) / 1.5, y - I.y) < 70; if (isle) continue;
        let above = 0; for (let k = 8; k <= 168 && !above; k += 8) if (y - k > 0 && surf(x, y - k) === S.WATER) above = k;      // water just north of here: its crown would cover it
        let dens = (border < 110 ? 0.78 : 0.5) * (0.4 + 1.1 * nDen(x, y)); if (gl > -0.25) dens *= 0.5; if (above && above < 100) dens *= 0.28; else if (above && above < 150) dens *= 0.7;
        if (a >= dens) continue;
        const z = zone(x, y, water), sp = (b < 0.74 || (z === 'willow' && water < 30)) ? z : pick(() => nMix(x, y) * 0.999, SECOND[z]), mire = L.swamp(x, y) > 0.4 && water < 110;
        if (sp === 'willow' && water >= 46) continue;
        if (sp !== 'willow' && water < 26) continue;
        let size = c < 0.46 ? 'big' : (c < 0.82 ? 'mid' : 'small'); if (above && above < 110) size = c < 0.75 ? 'small' : 'mid'; else if (above) size = c < 0.4 ? 'small' : 'mid'; if (gl > -0.25 && size === 'big') size = 'mid';
        const name = TREES[sp][size][Math.floor(d * TREES[sp][size].length)];
        if (!space(x, y, F[name][4] * 0.36) || near(x - 11, y - 8, 22, 9)) continue;
        if (mire && b < 0.24 && water < 80) { LAKELIFE.dead(props, colliders, x, y, Math.floor(d * 3)); trees.push({ x, y, r: 18, w: 46, h: 70, sp: 'oak' }); continue; }
        tree(name, sp, x, y, mire && sp === 'willow' ? 'lk_' + name : null);
        if (e < 0.6) { const ux = Math.round(x + (rng() - 0.5) * 36), uy = Math.round(y + 6 + rng() * 18), un = pick(rng, UNDER); if (ok(ux, uy, 10, 12) && free(ux, uy) && !near(ux - 5, uy - 3, 10, 5)) item(un, ux, uy); }
      }
      // 3. undergrowth where the light falls in: ferns, bushes, saplings, mushrooms
      for (let i = 0; i < 620; i++) {
        const x = 24 + Math.round(rng() * (E.W - 48)), y = Y0 + Math.round(rng() * (E.H - Y0 - 24)), r = rng();
        if (!ok(x, y, 14, 16) || !free(x, y, 16) || near(x - 8, y - 4, 16, 6) || !nearTree(x, y, 80) || nearTree(x, y, 16)) continue;
        if (r < 0.22) { const t = trees.find((q) => Math.hypot(q.x - x, q.y - y) < 80); item(SAPLING[t.sp] || 'sapling_oak', x, y); } else item(pick(rng, r < 0.6 ? EDGE : UNDER), x, y);
      }
      // 4. dead wood
      let dead = 0;
      for (let i = 0; i < 3000 && dead < 34; i++) {
        const x = 30 + Math.round(rng() * (E.W - 60)), y = Y0 + Math.round(rng() * (E.H - Y0 - 30));
        if (!ok(x, y, 18, 18) || nearTree(x, y, 22) || !nearTree(x, y, 64) || !free(x, y, 24)) continue;
        const nm = pick(rng, DEADWOOD); if (!item(nm, x, y, SOLID[nm])) continue; dead++;
        if (rng() < 0.75) { const mx = x + (rng() < 0.5 ? -1 : 1) * (10 + Math.round(rng() * 8)), my = y + 2 + Math.round(rng() * 6); if (ok(mx, my, 10, 12) && free(mx, my, 6)) item(rng() < 0.6 ? 'mush_brown' : 'mush_red', mx, my); }
      }
      // 5. boulders
      let big = 0;
      for (let i = 0; i < 3000 && big < 14; i++) {
        const x = 40 + Math.round(rng() * (E.W - 80)), y = Y0 + Math.round(rng() * (E.H - Y0 - 40));
        if (!ok(x, y, 22, 18) || nearTree(x, y, 30) || !free(x, y, 34)) continue;
        if (!item(BIG[Math.floor(rng() * BIG.length)], x, y, 0.7)) continue; big++;
        for (let j = 0; j < 3; j++) { const sx = Math.round(x + (rng() - 0.5) * 56), sy = Math.round(y + 2 + (rng() - 0.3) * 14); if (Math.abs(sx - x) > 15 && ok(sx, sy, 10, 12) && free(sx, sy, 7)) item(pick(rng, SMALLROCK), sx, sy); }
      }
      // 6. stones on the shore; flowers and grass in the glades; the ring of mushrooms
      for (let i = 0; i < 9000; i++) {
        const x = 420 + Math.round(rng() * 1300), y = 1150 + Math.round(rng() * 730), w = E.getWaterDist(x, y);
        if (w < 8 || w > 22 || rng() > 0.2 || !ok(x, y, 14, 8) || !free(x, y, 15) || near(x - 5, y - 3, 10, 5)) continue; item(pick(rng, BANK), x, y);
      }
      for (let k = 0; k < 11; k++) { const a = k / 11 * 6.283, x = Math.round(1690 + Math.cos(a) * 34), y = Math.round(1606 + Math.sin(a) * 21); if (ok(x, y, 10, 14)) item(k % 3 ? 'mush_red' : 'mush_brown', x, y); }
      for (const [gx, gy, rx, ry] of L.GLADES) for (let i = 0; i < 46; i++) {
        const a = rng() * 6.283, q = Math.sqrt(rng()), x = Math.round(gx + Math.cos(a) * q * rx), y = Math.round(gy + Math.sin(a) * q * ry), nm = pick(rng, WILD_MEADOW);
        if (!ok(x, y, 12, 14) || !free(x, y, 11) || L.busy(x, y) || near(x - 5, y - 3, 10, 5)) continue; item(nm, x, y);
      }
    }
    return { build, south, count: () => count };
  })();

  /* v0.44: PEN GATE ANIMATION. Opening: latch up, the leaf swings OUT toward the camera (its strap hinges are on the
     front face), and the gate counts as open (chickens may leave) only once it is fully open. Closing: it blocks at once,
     swings back and the latch drops. While nothing moves, a closed gate is the plain fence row, an open one frame 12. */
  const GATE = (() => {
    const OPEN = [[1, 110], [2, 110], [3, 110], [4, 75], [5, 75], [6, 75], [7, 75], [8, 75], [9, 75], [10, 75], [11, 75]];
    const CLOSE = [[13, 75], [14, 75], [15, 75], [16, 75], [17, 75], [18, 75], [19, 75], [20, 75], [21, 140], [22, 120]];
    let seq = null, k = 0, t = 0, opening = false;
    function start(open) {
      opening = open; seq = open ? OPEN : CLOSE; k = 0; t = 0;
      if (!open) PEN.gateOpen = false;           // closing blocks the gateway at once
      AUDIO.playClothRustle();
    }
    function update(dt) {
      if (!seq) return;
      t += dt * 1000;
      while (seq && t >= seq[k][1]) {
        t -= seq[k][1]; k++;
        if (k >= seq.length) { if (opening) PEN.gateOpen = true; seq = null; }
      }
    }
    // which picture of the gate to draw now (null = the plain closed fence row)
    function frame() {
      if (seq) return seq[k][0];
      return PEN.gateOpen ? 12 : null;
    }
    return { start, update, frame, busy: () => !!seq };
  })();

  /* v0.45: THE FARMER OPENS THE GATE HIMSELF (from outside, seen from behind). OPEN pressed outside the closed gate ->
     he walks to his spot in front of the latch, then the Gemini clip plays (he lifts the latch, pulls the gate open - it
     swings out and folds flat against the fence on the left - and steps to the right of the right post), with the clip's
     own sound. Then the gate is open (and stays drawn folded flat) and the farmer is free, standing beside the post.
     Clip placement: frame top-left = fence row top-left + (105, 2); his feet start at (+68, +63) and end at (+97, +63). */
  const GATECLIP = (() => {
    const N = 51, FPS = 12, OX = 133, OY = 2;          // 12 fps = the video's own speed (every 2nd frame), so the sound stays in sync
    const FEET0 = [39, 63], FEET1 = [39, 63];            // v0.48: he never steps - his feet end where they start
    const SND = "@15:4";
    // v0.57: from inside the pen (the farmer faces the camera behind the gate): closing = the clip, opening = backwards
    const IN = { NO: 19, NC: 17, OX: 133, OY: -18, FEET: [31, 59], MOVE: 7, SHUT: 14 };   // v0.58: MOVE: the gate starts to swing; SHUT: it hits the post
    const SND_IN_CREAK = "@16:0";
    const SND_IN_KNOCK = "@16:1";
    const SND_CREAK = "@16:2";
    const SND_CLICK = "@16:3";
    let phase = 'off', t = 0, target = null, hold = null, closing = false, sndA = false, sndB = false, inside = false;
    const inReady = () => { const S = PIXEL_ATLAS.sprites; return S.gate_in_open && S.gate_in_open.length === IN.NO && S.gate_in_close && S.gate_in_close.length === IN.NC; };
    const isIn = (st) => st.y <= PEN.yFront - 2 && st.y > PEN.yBack;
    function canStartIn(st) { return !PEN.gateOpen && !GATE.busy() && isIn(st) && inReady(); }
    function canCloseIn(st) { return PEN.gateOpen && !GATE.busy() && isIn(st) && inReady(); }
    function startIn(st, close) {
      phase = 'walk'; t = 0; closing = close; hold = null; inside = true; sndA = sndB = false;
      target = { x: rowX() + IN.OX + IN.FEET[0], y: rowY() + IN.OY + IN.FEET[1] };
      AUDIO.loadSample('gate_in_creak', SND_IN_CREAK); AUDIO.loadSample('gate_in_knock', SND_IN_KNOCK);
    }
    const rowX = () => PEN.x0 + 13, rowY = () => PEN.yFront - 53;
    function canStart(st) {
      return !PEN.gateOpen && !GATE.busy() && st.y > PEN.yFront && PIXEL_ATLAS.sprites.gate_clip && PIXEL_ATLAS.sprites.gate_clip.length === N;
    }
    function start(st) {
      phase = 'walk'; t = 0; closing = false; hold = null; inside = false;
      target = { x: rowX() + OX + FEET0[0], y: rowY() + OY + FEET0[1] + 1 };
      AUDIO.loadSample('gate_open', SND);
    }
    // v0.49: closing from outside = the opening clip played backwards (his feet never move, so it reads as him swinging the
    // door shut and dropping the latch); the sound is not reversed: the door's creak plays while it swings, then the click
    function canClose(st) {
      return PEN.gateOpen && !GATE.busy() && st.y > PEN.yFront && PIXEL_ATLAS.sprites.gate_clip && PIXEL_ATLAS.sprites.gate_clip.length === N;
    }
    function startClose(st) {
      phase = 'walk'; t = 0; closing = true; hold = null; sndA = sndB = false; inside = false;
      target = { x: rowX() + OX + FEET1[0], y: rowY() + OY + FEET1[1] + 1 };
      AUDIO.loadSample('gate_creak', SND_CREAK); AUDIO.loadSample('gate_click', SND_CLICK);
    }
    function update(dt) {
      const st = PLAYER.state;
      if (phase === 'walk') {
        const dx = target.x - st.x, dy = target.y - st.y, d = Math.hypot(dx, dy), step = 58 * dt;
        if (d <= step) {
          st.x = target.x; st.y = target.y; st.dir = inside ? 'down' : 'up'; st.moving = false;
          phase = 'clip'; t = 0;
          if (!closing && !inside) AUDIO.playSample('gate_open', SND, 0.85);
        } else {
          st.x += dx / d * step; st.y += dy / d * step; st.moving = true; st.running = false;
          PLAYER.face(dx, dy, dt);
          st.animTimer += dt * 7.2;
        }
      } else if (phase === 'clip') {
        t += dt;
        if (inside) {   // v0.57: the creak while the gate swings, the knock when it shuts (opening: no knock, it rests at the post)
          const tMove = IN.MOVE / FPS, tShut = IN.SHUT / FPS, NN = closing ? IN.NC : IN.NO;
          if (!sndA && t >= tMove) { sndA = true; AUDIO.playSample('gate_in_creak', SND_IN_CREAK, 0.8); }
          if (closing && !sndB && t >= tShut) { sndB = true; AUDIO.playSample('gate_in_knock', SND_IN_KNOCK, 0.85); }
          if (t * FPS >= NN) {
            phase = 'off'; inside = false;
            PEN.gateOpen = !closing;
            st.x = rowX() + IN.OX + IN.FEET[0]; st.y = rowY() + IN.OY + IN.FEET[1]; st.dir = 'down'; st.moving = false;
            hold = { spr: (PIXEL_ATLAS.sprites.farmer_down_idle6 || [])[0], dir: 'down', open: !closing };   // the clip ends on this picture
            GAME.save();
          }
          return;
        }
        if (closing) {
          if (!sndA && t >= 0.15) { sndA = true; AUDIO.playSample('gate_creak', SND_CREAK, 0.85); }
          if (!sndB && t >= 2.5) { sndB = true; AUDIO.playSample('gate_click', SND_CLICK, 0.9); }
        }
        if (t * FPS >= N) {
          phase = 'off';
          PEN.gateOpen = !closing;                               // open: the chickens may go out now; closed: shut again
          const F = closing ? FEET0 : FEET1;
          st.x = rowX() + OX + F[0]; st.y = rowY() + OY + F[1] + 1; st.dir = 'up'; st.moving = false;
          hold = { key: closing ? 'farmer_hold0' : 'farmer_hold', dir: 'up', open: !closing };   // he keeps standing exactly as the clip leaves him
          GAME.save();
        }
      }
    }
    // the current clip picture and where it goes (null when the farmer is not in the clip)
    function clipFrame() {
      if (phase !== 'clip') return null;
      if (inside) {
        const fr = PIXEL_ATLAS.sprites[closing ? 'gate_in_close' : 'gate_in_open'];
        return { spr: fr[Math.min(fr.length - 1, Math.floor(t * FPS))], x: rowX() + IN.OX, y: rowY() + IN.OY };
      }
      const k = Math.min(N - 1, Math.floor(t * FPS));
      return { spr: PIXEL_ATLAS.sprites.gate_clip[closing ? N - 1 - k : k], x: rowX() + OX, y: rowY() + OY };
    }
    // v0.48: after the clip the farmer is drawn with the clip's last picture of him until he moves (then the game sprites take over)
    function holdSprite() {
      if (!hold) return null;
      const st = PLAYER.state;
      if (st.moving || st.mounted || st.mountPhase !== 'none' || st.dir !== hold.dir || PEN.gateOpen !== hold.open) { hold = null; return null; }
      return hold.spr || PIXEL_ATLAS.sprites[hold.key] || null;
    }
    // v0.57: from inside, the clip (farmer behind the gate) is drawn after the fence row, so its gate leaf lies in front
    const sortY = () => (inside ? PEN.yFront + 0.5 : PLAYER.state.y);
    return { canStart, start, canClose, startClose, canStartIn, canCloseIn, startIn, update, clipFrame, holdSprite, sortY,
      active: () => phase !== 'off', hidesFarmer: () => phase === 'clip', OX, OY };
  })();

  /* v0.59: COOPDOOR - the farmer goes into the coop and comes out by himself (two Gemini clips, tools/build_coop_door.py).
     Like the pen gate (v0.48): the clip starts from the exact game picture and ends on it, so there is no jump.
     He stands beside the door on the handle side (feet at coop-sprite (98, 130)); ENTER: he walks there, faces the door,
     the clip plays (he opens it, ducks in, pulls it shut) and he stays INSIDE (hidden; the coop interior comes later);
     EXIT: the door opens from the dark (v0.59b: no arm is seen), he ducks out, closes it behind him and stands there facing the camera.
     Sound: only the door (latch, creak open, creak shut, latch) - tools/coop_door_audio.py. */
  const COOPDOOR = (() => {
    const FPS = 12, OX = 30, OY = 58, FX = 98, FY = 130;
    const SND_ENTER = "@16:4";
    const SND_EXIT = "@16:5";
    let phase = 'off', t = 0, target = null;   // off | walk | enter | inside | exit
    const x0 = () => COOP.x - COOP.ax, y0 = () => COOP.y - COOP.ay;
    const spot = () => ({ x: x0() + FX, y: y0() + FY });
    const ready = () => { const S = PIXEL_ATLAS.sprites; return !!(S.coop_enter && S.coop_exit); };
    function near(st) {
      if (st.mounted || st.mountPhase !== 'none' || phase !== 'off') return false;
      // v0.66: the whole strip in front of the coop, wall to wall, not only beside the door
      return st.x > x0() - 6 && st.x < x0() + COOP.w + 6 && st.y > COOP.y - 3 && st.y < COOP.y + 42 && PEN.inside(st.x, st.y);
    }
    function canUse(st) { return phase === 'inside' || (near(st) && ready()); }
    let fade = 0;   // v0.60: black over the farm (dithered) while going into / coming out of the room
    function toggle(st) {
      if (phase === 'inside') {   // come out: he walks to the doorway inside, the room fades out, then the exit clip
        if (COOPROOM.leave()) GAME.showToast('LEAVING THE COOP');
        return;
      }
      if (phase !== 'off' || !near(st) || !ready()) return;
      AUDIO.loadSample('coop_enter', SND_ENTER); AUDIO.loadSample('coop_exit', SND_EXIT);
      phase = 'walk'; t = 0; target = spot();
      GAME.showToast('GOING INTO THE COOP');
    }
    function startExit() {   // called by the room once it is black
      const st = PLAYER.state, sp = spot();
      st.x = sp.x; st.y = sp.y; st.moving = false; st.running = false;
      phase = 'exit'; t = 0; fade = 1;
      AUDIO.loadSample('coop_exit', SND_EXIT);
      AUDIO.playSample('coop_exit', SND_EXIT, 0.9);
    }
    function update(dt) {
      const st = PLAYER.state;
      if (phase === 'walk') {
        const dx = target.x - st.x, dy = target.y - st.y, d = Math.hypot(dx, dy), step = 58 * dt;
        if (d <= step) {
          st.x = target.x; st.y = target.y; st.dir = 'up'; st.moving = false; st.running = false;
          t = 0; fade = 0;
          if (BASKET.inHand()) { phase = 'switch'; AUDIO.playClothRustle(); }   // v0.91: his left hand opens the door: first the basket goes over to the right one
          else { phase = 'enter'; AUDIO.playSample('coop_enter', SND_ENTER, 0.9); }
        } else {
          st.x += dx / d * step; st.y += dy / d * step; st.moving = true; st.running = false;
          PLAYER.face(dx, dy, dt);
          st.animTimer += dt * 7.2;
        }
      } else if (phase === 'enter') {
        t += dt;
        const n = PIXEL_ATLAS.sprites.coop_enter.length;
        // the door is shut: the farm fades to black over the last frames (dithered, eased), then the room
        const f0 = (n - 6) / FPS;
        if (t > f0) fade = Math.min(1, (t - f0) / 0.55);
        if (t * FPS >= n && fade >= 1) {
          const sp = spot(); st.x = sp.x; st.y = sp.y; st.moving = false; st.running = false; st.dir = 'up';
          phase = 'inside'; COOPROOM.enter(true); fade = 0;
          GAME.save();
        }
      } else if (phase === 'switch') {
        t += dt;
        if (t >= BASKET.SWITCH) { phase = 'enter'; t = 0; AUDIO.playSample('coop_enter', SND_ENTER, 0.9); }
      } else if (phase === 'exit') {
        t += dt;
        fade = Math.max(0, 1 - t / 0.6);   // the farm comes back from black while the door is still shut
        const fr = PIXEL_ATLAS.sprites.coop_exit;
        if (t * FPS >= fr.length) {
          const sp = spot(); st.x = sp.x; st.y = sp.y; st.moving = false; st.running = false;
          phase = 'off'; st.dir = 'down'; fade = 0;   // the clip ends on the game's own standing picture (facing the camera)
          GAME.save();
        }
      } else if (phase === 'inside') COOPROOM.update(dt);
    }
    function clipFrame() {
      if (phase !== 'enter' && phase !== 'exit') return null;
      const fr = PIXEL_ATLAS.sprites[phase === 'enter' ? 'coop_enter' : 'coop_exit'];
      const k = Math.min(fr.length - 1, Math.floor(t * FPS));
      return { spr: fr[k], x: x0() + OX, y: y0() + OY, k, row: phase === 'enter' ? 0 : 1 };
    }
    // a saved game left inside the coop starts inside it
    function restore(d) { if (d && d.inside) { const sp = spot(), st = PLAYER.state; st.x = sp.x; st.y = sp.y; st.dir = 'up'; phase = 'inside'; COOPROOM.enter(false); } }
    return { near, canUse, toggle, update, clipFrame, restore, startExit, worldFade: () => fade,
      active: () => phase !== 'off', inside: () => phase === 'inside',
      hidesFarmer: () => phase === 'enter' || phase === 'exit' || phase === 'inside',
      switching: () => phase === 'switch' ? t : -1,   // v0.91
      clipOn: () => phase === 'enter' || phase === 'exit', sortY: () => spot().y };
  })();

  /* v0.60: COOPROOM - the inside of the coop. After the enter clip the farm fades to black (ordered 4x4 dither, so the
     fade itself is pixel art) and he is in the room: he steps in from the doorway at the bottom while it fades in,
     then walks freely (same sprites, speeds and wooden footsteps); the nests, crates, tire and walls stop him.
     EXIT (or F): he walks back down through the doorway, the room fades to black, then the exit clip plays on the farm
     (fading in while the door is still shut). Light follows the farm clock: in the day the window lets a little light
     on the room; at dusk / night the room darkens and the lantern glows in stepped rings; the window goes dark at night.
     Room coordinates = pixels of the room picture (301 x 168 since v0.60b; it sits in the middle of the screen with
     black around it when the screen is larger, like the interiors of classic farm games). */
  const COOPROOM = (() => {
    const RW = 301, RH = 168, DOOR_X = 151;   // v0.60b: the room at 0.55x (was 548x306: the farmer looked tiny)
    const WIN = { x: 141, y: 20, w: 20, h: 18 }, LAMP = { x: 98, y: 21 };
    // where his feet may not go (sprite bounds of the crates and the tire, so he is never hidden behind them)
    const BLOCK = [
      { x: 33, y: 72, w: 30, h: 34 },    // crate, back left
      { x: 24, y: 95, w: 31, h: 33 },    // crate, middle left
      { x: 10, y: 122, w: 35, h: 36 },   // crate, front left
      { x: 256, y: 122, w: 35, h: 36 },  // crate, front right
      { x: 226, y: 80, w: 48, h: 37 }    // tire
    ];
    const BACK = 94, FRONT = 156;       // in front of the nest shelf .. behind the low front wall
    let on = false, phase = 'off', fade = 0, rx = DOOR_X, ry = 165, camX = 0, camY = 0, camInit = false;
    const st = () => PLAYER.state;
    const sideL = (y) => 33 - (y - 77) * 0.2667, sideR = (y) => 268.4 + (y - 77) * 0.2667;
    function free(x, y) {
      const hw = 6, hh = 3;
      for (const [px, py] of [[x - hw, y - hh], [x + hw, y - hh], [x - hw, y + hh], [x + hw, y + hh]]) {
        const inDoor = Math.abs(px - DOOR_X) < 22;
        if (py < BACK || (py > FRONT && !inDoor) || py > RH - 4) return false;
        if (px < sideL(py) + 2 || px > sideR(py) - 2) return false;
        for (const b of BLOCK) if (px > b.x && px < b.x + b.w && py > b.y && py < b.y + b.h) return false;
      }
      return true;
    }
    function enter(withFade) {
      on = true; rx = DOOR_X; ry = withFade ? 165 : 140; camInit = false;
      phase = withFade ? 'in' : 'free'; fade = withFade ? 1 : 0;
      const s = st(); s.dir = 'up'; s.moving = false; s.running = false;
    }
    function leave() {
      if (!on || phase !== 'free') return false;
      phase = 'out'; return true;
    }
    function walkTo(tx, ty, dt, speed) {
      const s = st(), dx = tx - rx, dy = ty - ry, d = Math.hypot(dx, dy), step = speed * dt;
      if (d <= step) { rx = tx; ry = ty; return true; }
      rx += dx / d * step; ry += dy / d * step; s.moving = true; s.running = false;
      PLAYER.face(dx, dy, dt);
      s.animTimer += dt * 7.2;
      return false;
    }
    let stepT = 0;
    function steps(dt, running) {
      stepT -= dt;
      if (stepT <= 0) { AUDIO.playFootstep('wood', running); stepT = running ? 0.24 : 0.36; }
    }
    function update(dt) {
      if (!on) return;
      const s = st();
      PLAYER.updateBlink(dt);
      if (phase === 'in') {
        fade = Math.max(0, fade - dt / 0.7);
        const done = walkTo(DOOR_X, 140, dt, 40); steps(dt, false);
        if (done) { s.moving = false; s.dir = 'up'; if (fade <= 0) phase = 'free'; }
      } else if (phase === 'free') {
        const { vx, vy, sprint } = INPUT.getMoveVector();
        const mag = Math.hypot(vx, vy);
        s.moving = mag > 0.05; s.running = s.moving && sprint && !BASKET.inHand();   // v0.89: nobody runs with eggs
        if (s.moving) {
          PLAYER.face(vx, vy, dt);
          const sp = s.running ? CONFIG.PLAYER_RUN_SPEED : CONFIG.PLAYER_WALK_SPEED;
          const dx = vx * sp * dt, dy = vy * sp * dt;
          if (free(rx + dx, ry + dy)) { rx += dx; ry += dy; }
          else { if (free(rx + dx, ry)) rx += dx; if (free(rx, ry + dy)) ry += dy; }
          s.animTimer += dt * (s.running ? 11.2 : 7.2);
          steps(dt, s.running);
        } else { s.animTimer += dt * 1.85; stepT = 0.08; }
      } else if (phase === 'collect') {   // v0.89: he walks to the nest and takes its eggs one by one
        const w = BASKET.stand();
        if (w) { if (walkTo(w.x, w.y, dt, 58)) { s.moving = false; s.dir = 'up'; s.diag = 'up_right'; BASKET.arrived(); } else steps(dt, false); }
        else if (BASKET.work(dt)) { phase = 'free'; s.moving = false; s.dir = 'up'; s.diag = 'up_right'; }
      } else if (phase === 'out') {
        // to the doorway, then down through it while the room fades to black
        if (ry < FRONT - 2 && Math.abs(rx - DOOR_X) > 1) walkTo(DOOR_X, Math.max(ry, FRONT - 8), dt, 70);
        else walkTo(DOOR_X, RH + 30, dt, 46);
        steps(dt, false);
        if (Math.abs(rx - DOOR_X) < 2 && ry > FRONT - 8) fade = Math.min(1, fade + dt / 0.6);
        if (fade >= 1) { on = false; phase = 'off'; s.moving = false; COOPDOOR.startExit(); }
      }
    }

    // ---- drawing ----
    const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    const pats = [];
    function dither(g, w, h, a) {   // a = 0..1 black, as an ordered 4x4 dither (crisp pixels, 17 steps)
      if (a <= 0.001) return;
      if (a >= 0.999) { g.fillStyle = '#05050a'; g.fillRect(0, 0, w, h); return; }
      const lv = Math.max(1, Math.min(15, Math.round(a * 16)));
      if (!pats[lv]) {
        const c = document.createElement('canvas'); c.width = c.height = 4;
        const cg = c.getContext('2d'); cg.fillStyle = '#05050a';
        for (let i = 0; i < 16; i++) if (BAYER[i] < lv) cg.fillRect(i % 4, i >> 2, 1, 1);
        pats[lv] = g.createPattern(c, 'repeat');
      }
      g.fillStyle = pats[lv]; g.fillRect(0, 0, w, h);
    }
    const lc = document.createElement('canvas'), lg = lc.getContext('2d');
    function draw(g, vw, vh, time, tod) {
      const S = PIXEL_ATLAS.sprites, room = S.coop_room;
      g.fillStyle = '#05050a'; g.fillRect(0, 0, vw, vh);
      if (!room) return;
      // camera: centred on the farmer, held inside the room (centred when the room is smaller than the screen)
      const tx = RW > vw ? Math.max(0, Math.min(RW - vw, rx - vw / 2)) : (RW - vw) / 2;
      const ty = RH > vh ? Math.max(0, Math.min(RH - vh, ry - 33 - vh / 2)) : (RH - vh) / 2;   // a little above him: the nests stay in view
      if (!camInit) { camX = tx; camY = ty; camInit = true; } else { camX += (tx - camX) * 0.12; camY += (ty - camY) * 0.12; }
      const ox = -Math.round(camX), oy = -Math.round(camY);
      g.drawImage(room, ox, oy);
      const night = Math.max(0, Math.min(1, (tod.darkAlpha || 0) / 0.72)), lamp = Math.max(night, tod.lantern || 0);
      // the window's glass goes dark at night (by day the picture's own bright window is the light)
      if (night > 0.02) { g.globalAlpha = 0.82 * night; g.fillStyle = '#1a2440'; g.fillRect(ox + WIN.x, oy + WIN.y, WIN.w, WIN.h); g.globalAlpha = 1; }
      NESTS.drawRoom(g, ox, oy, ry, false);   // v0.79: eggs, sitting hens
      // the farmer (same sprite as outside, anchored at his feet)
      const spr = (phase === 'collect' && BASKET.workSprite()) || PLAYER.getSprite();
      if (spr) {
        const fx = Math.round(rx) + ox, fy = Math.round(ry) + oy;
        g.fillStyle = 'rgba(20, 12, 6, 0.28)'; g.fillRect(fx - 7, fy - 1, 14, 2); g.fillRect(fx - 5, fy - 2, 10, 4);
        g.drawImage(spr, fx - (spr._ax || 16), fy - (spr._ay || 39));
      }
      NESTS.drawRoom(g, ox, oy, ry, true);
      g.save(); g.beginPath(); g.rect(ox, oy, RW, RH); g.clip();   // v0.60b: light and colour only on the room, never on the black around it
      // dawn / sunset colour, a touch softer than outside
      if ((tod.tintAlpha || 0) > 0.005) { const [r, gg, b] = tod.tint; g.fillStyle = `rgba(${r},${gg},${b},${(tod.tintAlpha * 0.6).toFixed(3)})`; g.fillRect(0, 0, vw, vh); }
      // darkness with the lantern's light cut out in steps (pixel-art bands, gentle flicker)
      const dark = 0.12 + 0.6 * night;
      if (lc.width !== vw || lc.height !== vh) { lc.width = vw; lc.height = vh; }
      lg.globalCompositeOperation = 'source-over'; lg.clearRect(0, 0, vw, vh);
      lg.fillStyle = `rgba(8, 10, 26, ${dark.toFixed(3)})`; lg.fillRect(0, 0, vw, vh);
      const fl = 1 + 0.035 * Math.sin(time * 9.1) + 0.02 * Math.sin(time * 23.7);
      const Lx = ox + LAMP.x, Ly = oy + LAMP.y;
      if (lamp > 0.01) {
        lg.globalCompositeOperation = 'destination-out';
        for (const [r, a] of [[84, 0.22], [60, 0.22], [40, 0.24], [22, 0.26]]) {
          lg.fillStyle = `rgba(0,0,0,${(a * lamp).toFixed(3)})`;
          lg.beginPath(); lg.arc(Lx, Ly, Math.round(r * fl), 0, Math.PI * 2); lg.fill();
        }
      }
      g.drawImage(lc, 0, 0);
      if (lamp > 0.01) {
        g.globalCompositeOperation = 'lighter';
        for (const [r, a] of [[36, 0.045], [19, 0.06], [7, 0.10]]) {
          g.fillStyle = `rgba(255, 168, 70, ${(a * lamp).toFixed(3)})`;
          g.beginPath(); g.arc(Lx, Ly, Math.round(r * fl), 0, Math.PI * 2); g.fill();
        }
        g.globalCompositeOperation = 'source-over';
      }
      g.restore();
      dither(g, vw, vh, ease(fade));
    }
    const ease = (a) => a * a * (3 - 2 * a);
    const collect = () => { if (on && phase === 'free') phase = 'collect'; };   // v0.89
    return { enter, leave, collect, update, draw, dither, ease, visible: () => on, phase: () => phase, pos: () => ({ x: rx, y: ry }) };
  })();


  /* v0.146: HOUSE - inside the farmhouse (his plan, 2026-12-15/16): the house starts EMPTY and the player puts the furniture where
     he wants, like Stardew Valley; one piece at a time, each piece made by Gemini IN ITS PLACE in a copy of the room on green, so it
     has the room's own size, angle and pixel grid (tools/house_room_to_game.py). The room: 299x168 game px (same scale as the coop).
     ENTER HOUSE at the front door -> the farm fades to black (dither), he walks in from the doorway at the bottom; EXIT walks him out.
     FURNITURE (button) opens the pixel panel: a grid of square slots (his reference: a "dex" screen), the piece's picture, PLACE /
     MOVE / STORE. Placing: the piece follows the finger (or the stick), green where it fits, red where it does not (outside the
     floor, on the hearth, on another piece, in the doorway, on the farmer); PLACE / CANCEL. A piece blocks the farmer's feet.
     SLEEP (near the bed): a little hop into the bed (the bed's sleeping picture, the farmer in it), the room fades to black, the
     clock goes on to 06:00 the next morning, the room comes back, he hops out. Other characters later: only their sleeping picture
     in the same bed. */
  const HOUSE = (() => {
    // v0.148: the room is drawn STRAIGHT now (top-down 3/4 like Stardew, no vanishing point), so a piece fits anywhere on the floor;
    // straight side walls, back wall base at y 74, the fire is drawn by the code inside the empty fireplace (FIRE_ON)
    // v0.170: the room can grow: width, height, the entrance, the back door, the fireplace and the front edge follow the size (v0.171: geom)
    let RW = 299, RH = 168, DOOR_X = 150, FRONT = 157; const WALL = 74, BACK = 78;
    const FIRE = { x: 216, y: 70 };
    let FIRE_ON = true;
    const sideL = () => 10, sideR = () => RW - 10;
    const HEARTH = { x: 190, y: 60, w: 54, h: 28 };
    const DOORWAY = { x: DOOR_X - 15, y: 138, w: 30, h: 40 };
    const BACKDOOR = { x: 126, y: 70, w: 46, h: 18 };   // the door to the kitchen (later) stays free
    // the catalogue: picture (sprite key), its floor footprint inside the picture, what it does
    const CATALOG = {
      bed: { name: 'BED', cat: 'beds', desc: 'WOODEN BED, PATCHWORK QUILT. SLEEP UNTIL THE MORNING.', use: 'sleep', rots: [   // v0.151: ROTATE turns it
        { spr: 'furn_bed', sleep: 'furn_bed_sleep', foot: { x: 1, y: 21, w: 44, h: 46 }, surf: { x: 5, y: 23, w: 36, soft: true } },               // lengthwise, headboard against the wall (46x67)
        { spr: 'furn_bed_side', sleep: 'furn_bed_side_sleep', foot: { x: 1, y: 14, w: 65, h: 36 }, surf: { x: 4, y: 30, w: 58, soft: true } },     // crosswise, headboard left (67x52)
        { spr: 'furn_bed_side_m', sleep: 'furn_bed_side_sleep_m', foot: { x: 1, y: 14, w: 65, h: 36 }, surf: { x: 5, y: 30, w: 58, soft: true } }  // crosswise, headboard right (mirror)
      ] },
      // v0.154: a table has a SURFACE (surf: the line where things stand on it, x range inside the picture); a TOP piece (top: true)
      // stands only on a surface, moves with its table, goes back to the store with it, and never blocks the farmer
      tvstand: { name: 'TV TABLE', cat: 'tables', desc: 'LOW WOODEN TABLE WITH TWO DRAWERS. SMALL THINGS GO ON TOP OF IT.', spr: 'furn_tvstand', foot: { x: 0, y: 10, w: 51, h: 11 }, surf: { x: 1, y: 6, w: 49 } },
      tv: { name: 'OLD TV', cat: 'electronics', desc: 'AN OLD BLACK TELEVISION WITH AN ANTENNA. PUT IT ON A TABLE.', spr: 'furn_tv', top: true, foot: { x: 0, y: 48, w: 42, h: 3 } },
      // v0.156: the sofa turns four ways with ROTATE (clockwise seen from above): facing the camera, facing left, back to the camera, facing right
      sofa: { name: 'SOFA', cat: 'seating', desc: 'GREEN TWO-SEAT SOFA. ROTATE TURNS IT FOUR WAYS.', rots: [
        { spr: 'furn_sofa_front', foot: { x: 0, y: 26, w: 69, h: 15 }, surf: { x: 10, y: 28, w: 49, soft: true } },   // v0.179: plush toys sit on the seat    // backrest against the wall (69x41)
        { spr: 'furn_sofa_side_m', foot: { x: 0, y: 14, w: 30, h: 51 } },   // seat facing left, backrest on the right (31x65, mirror)
        { spr: 'furn_sofa_back', foot: { x: 0, y: 17, w: 69, h: 18 } },     // back to the camera (69x35)
        { spr: 'furn_sofa_side', foot: { x: 1, y: 14, w: 30, h: 51 } }      // seat facing right, backrest on the left (31x65)
      ] },
      // v0.173: RUGS lie flat on the floor (flat: true): under the furniture and the farmer, he walks over them, furniture may stand on them,
      // only another rug blocks a rug; they may lie in front of the doors (not on the hearth). ROTATE turns them 90 degrees.
      rug_braided: { name: 'BRAIDED RUG', cat: 'rugs', flat: true, desc: 'A COZY OVAL RAG RUG, BRAIDED BY HAND IN WARM FARMHOUSE COLOURS.', rots: [{ spr: 'rug_braided', foot: { x: 0, y: 0, w: 64, h: 45 } }, { spr: 'rug_braided_r', foot: { x: 0, y: 0, w: 45, h: 64 } }] },
      rug_red: { name: 'RED CLASSIC RUG', cat: 'rugs', flat: true, desc: 'A RICH RED RUG WITH A BLUE MEDALLION AND A FRINGE. ELEGANT IN ANY ROOM.', rots: [{ spr: 'rug_red', foot: { x: 0, y: 0, w: 88, h: 51 } }, { spr: 'rug_red_r', foot: { x: 0, y: 0, w: 51, h: 88 } }] },
      rug_pink: { name: 'PINK FLUFFY RUG', cat: 'rugs', flat: true, desc: 'A ROUND, SOFT PASTEL PINK RUG. CUTE AND COZY UNDER BARE FEET.', spr: 'rug_pink', foot: { x: 0, y: 0, w: 55, h: 54 } },
      rug_roses: { name: 'ROSE GARDEN RUG', cat: 'rugs', flat: true, desc: 'A CREAM RUG WITH A BORDER OF CLIMBING PINK ROSES. MADE FOR THE GARDEN SET.', rots: [{ spr: 'rug_roses', foot: { x: 0, y: 0, w: 83, h: 52 } }, { spr: 'rug_roses_r', foot: { x: 0, y: 0, w: 52, h: 83 } }] },
      rug_runner: { name: 'STRIPED RUNNER', cat: 'rugs', flat: true, desc: 'A LONG CREAM RUNNER WITH BLUE STRIPES. GREAT IN FRONT OF A DOOR OR A BED.', rots: [{ spr: 'rug_runner', foot: { x: 0, y: 0, w: 77, h: 24 } }, { spr: 'rug_runner_r', foot: { x: 0, y: 0, w: 24, h: 77 } }] }
    };
    // v0.179 (his wish: plush toys, of different sizes, and clear): the big bear sits on the floor; the small ones go anywhere - floor,
    // table, and (soft surfaces, plush only) on a bed or on the sofa. A new plush = one line + its picture.
    CATALOG.plush_bear_big = { name: 'BIG TEDDY BEAR', cat: 'plush', desc: 'A BIG SOFT TEDDY BEAR THAT SITS ON THE FLOOR. ALMOST AS BIG AS A CHAIR.', spr: 'plush_bear_big', foot: { x: 3, y: 20, w: 26, h: 4 } };
    CATALOG.plush_bear = { name: 'TEDDY BEAR', cat: 'plush', both: true, desc: 'A LITTLE TEDDY BEAR WITH A RED BOW. ON THE FLOOR, A TABLE, THE BED OR THE SOFA.', spr: 'plush_bear', foot: { x: 2, y: 17, w: 12, h: 3 } };
    CATALOG.plush_bunny = { name: 'PINK BUNNY', cat: 'plush', both: true, desc: 'A SOFT PINK BUNNY WITH LONG EARS. ON THE FLOOR, A TABLE, THE BED OR THE SOFA.', spr: 'plush_bunny', foot: { x: 1, y: 21, w: 11, h: 3 } };
    // v0.175 (his wish: plants are put in pots, planted, and grow into plants; later many flowers and plants, and pots of many shapes):
    // a POT is a piece (BIG on the floor, SMALL on a table); one white picture per shape, recoloured by the code into POT_COLORS.
    // A new shape = one line in POT_SIZES (+ its picture); a new colour = one line in POT_COLORS. soil = where a plant grows from.
    const POT_COLORS = { white: { name: 'WHITE' }, terra: { name: 'TERRACOTTA', ramp: [[112, 52, 34], [194, 100, 62], [232, 154, 112]] },
      pink: { name: 'PINK', ramp: [[146, 82, 96], [224, 154, 170], [248, 210, 218]] }, sage: { name: 'SAGE', ramp: [[66, 88, 66], [130, 158, 122], [186, 208, 174]] },
      oak: { name: 'OAK', ramp: [[86, 52, 28], [166, 114, 68], [214, 168, 116]] }, black: { name: 'BLACK', ramp: [[22, 22, 26], [58, 56, 62], [112, 110, 116]] } };
    const POT_SIZES = { b: { base: 'pot_big', name: 'BIG POT', foot: { x: 3, y: 21, w: 20, h: 5 }, soil: { x: 4, y: 3, w: 18, h: 4, px: 13, py: 5 },
        desc: 'A BIG POT FOR THE FLOOR. PLANT A SEED IN IT, WATER IT EVERY DAY AND WATCH IT GROW.' },
      s: { base: 'pot_small', name: 'SMALL POT', both: true, foot: { x: 0, y: 13, w: 16, h: 3 }, soil: { x: 3, y: 2, w: 10, h: 3, px: 8, py: 3 },
        desc: 'A SMALL POT FOR A TABLE OR THE FLOOR. PLANT A SEED IN IT, WATER IT EVERY DAY AND WATCH IT GROW.' } };
    for (const z in POT_SIZES) for (const c in POT_COLORS) {
      const Z = POT_SIZES[z];
      CATALOG['pot_' + z + '_' + c] = Object.assign({ name: POT_COLORS[c].name + ' ' + Z.name, cat: 'plants', pot: z, color: c, desc: Z.desc, spr: 'pot_' + z + '_' + c, foot: Z.foot }, Z.both ? { both: true } : {});
    }
    // v0.175: PLANTS grow in a pot of their size: st = the four growth pictures (sprout, young, growing, grown); v0.176: at = where each
    // picture sits, from the pot picture's top-left. A plant without its pictures is not offered. A new plant = one line + its pictures.
    const PLANTS = {
      monstera: { name: 'MONSTERA', pot: 'b', desc: 'BIG LEAVES WITH HOLES, LUSH AND TROPICAL.', st: ['plant_monstera_1', 'plant_monstera_2', 'plant_monstera_3', 'plant_monstera_4'], at: [[6, -5], [3, -13], [-2, -26], [-8, -38]] },
      roses: { name: 'ROSE BUSH', pot: 'b', desc: 'A BUSH COVERED WITH PINK ROSES.', st: ['plant_roses_1', 'plant_roses_2', 'plant_roses_3', 'plant_roses_4'], at: [[6, 1], [4, -12], [0, -22], [-3, -39]] },
      lemon: { name: 'DWARF LEMON TREE', pot: 'b', desc: 'A LITTLE TREE WITH LEMONS AND WHITE BLOSSOMS.', st: ['plant_lemon_1', 'plant_lemon_2', 'plant_lemon_3', 'plant_lemon_4'], at: [[6, -4], [6, -14], [0, -27], [-5, -39]] },
      cactus: { name: 'CACTUS', pot: 's', desc: 'TOUGH AND CUTE, WITH A PINK FLOWER ON TOP.', st: ['plant_cactus_1', 'plant_cactus_2', 'plant_cactus_3', 'plant_cactus_4'], at: [[3, 1], [1, -5], [2, -11], [1, -19]] },
      tulip: { name: 'PINK TULIPS', pot: 's', desc: 'THREE SOFT PINK TULIPS.', st: ['plant_tulip_1', 'plant_tulip_2', 'plant_tulip_3', 'plant_tulip_4'], at: [[3, -1], [0, -11], [1, -16], [-1, -21]] },
      lavender: { name: 'LAVENDER', pot: 's', desc: 'PURPLE SPIKES THAT SMELL LIKE SUMMER.', st: ['plant_lavender_1', 'plant_lavender_2', 'plant_lavender_3', 'plant_lavender_4'], at: [[3, -2], [2, -3], [1, -15], [-3, -23]] }
    };
    const IDS = Object.keys(CATALOG);
    // v0.172: cat = the panel category of a piece: beds, seating, tables, electronics, rugs, plants, decor (vases, ornaments...),
    // walldecor (paintings, windows, clocks, shelves), lighting, storage
    // v0.157: FLOORS and WALLS are tile types (a seamless picture repeated); the floor is a grid of 16 x 16 cells and the wall a row of
    // 16 px strips, each holding a type id, so they can be changed cell by cell later (painting). The room picture is composed from them.
    // edge: how a type meets a different one ('line' = a clean threshold strip, like between rooms in a real house)
    // v0.160 (his wish): ORIGINAL = the house's first picture itself: a cell of this type shows the same part of the original room
    // in its own place (src: the picture, icon: the part shown in the panel), so a house left as it is looks exactly as it was
    const FLOORS = { orig: { name: 'ORIGINAL FLOOR', desc: 'THE FARMHOUSE FLOOR AS IT WAS BUILT. OLD BOARDS WITH THEIR OWN STORY.', spr: 'house_room', orig: true, icon: { x: 40, y: 86, w: 64, h: 64 }, edge: 'line' },
      wood: { name: 'WOOD FLOOR', desc: 'LONG WARM FLOORBOARDS. THE CLASSIC FARMHOUSE FLOOR.', spr: 'tile_floor_wood', edge: 'line' },
      white: { name: 'CREAM TILES', desc: 'MODERN SQUARE CERAMIC TILES IN SOFT CREAM, WITH LIGHT GROUT.', spr: 'tile_floor_white', edge: 'line' },   // v0.159
      cobble: { name: 'COBBLESTONE', desc: 'OLD ROUNDED STONES SET BY HAND. WARM, RUSTIC AND STRONG.', spr: 'tile_floor_cobble', edge: 'line' },   // v0.163
      pink: { name: 'PINK CHECKER', desc: 'SWEET PASTEL PINK AND CREAM CHECKERED TILES, GLOSSY AND CUTE.', spr: 'tile_floor_pink', edge: 'line' },   // v0.164
      herring: { name: 'OAK HERRINGBONE', desc: 'LIGHT OAK PARQUET LAID IN A ZIGZAG. ELEGANT AND WARM.', spr: 'tile_floor_herring', edge: 'line' } };   // v0.165 (garden set)
    const WALLS = { orig: { name: 'ORIGINAL WALL', desc: 'THE FARMHOUSE WALL AS IT WAS BUILT, WITH ITS OLD STAINS.', spr: 'house_room', orig: true, icon: { x: 20, y: 6, w: 64, h: 64 }, edge: 'line' },
      wood: { name: 'WOOD PLANKS', desc: 'TALL WOODEN WALL PLANKS, RUSTIC AND COZY.', spr: 'tile_wall_wood', edge: 'line', trim: 'dark' },
      blue: { name: 'BLUE BATTEN', desc: 'MODERN BOARD AND BATTEN WALL, PAINTED A CALM BLUE-GREY.', spr: 'tile_wall_blue', edge: 'line', trim: 'white', door: 'white' },   // v0.161
      flowers: { name: 'ROSE WALLPAPER', desc: 'SOFT CREAM WALLPAPER WITH LITTLE RED ROSES. COZY FARMHOUSE CHARM.', spr: 'tile_wall_flowers', edge: 'line', trim: 'light', door: 'sage' },   // v0.163
      pink: { name: 'PINK HEARTS', desc: 'PASTEL PINK WALLPAPER WITH SOFT STRIPES AND LITTLE WHITE HEARTS.', spr: 'tile_wall_pink', edge: 'line', trim: 'white', door: 'white' },   // v0.164
      garden: { name: 'CLIMBING ROSES', desc: 'SAGE GREEN WALL WITH CLIMBING ROSE BRANCHES IN FULL BLOOM.', spr: 'tile_wall_garden', edge: 'line', trim: 'light', door: 'oak' } };   // v0.165 (garden set)
    WALLS.orig.trim = 'dark';
    // v0.162: TRIM = the room's frame (tops of the cut walls) and the baseboard. The picture keeps its wood texture; the code recolours it
    // along a ramp (dark, middle, light). AUTO = the trim suggested by the wall type that covers most of the wall.
    const TRIMS = { dark: { name: 'DARK WOOD', sw: '#5a2a18' }, light: { name: 'LIGHT WOOD', sw: '#c8955c', ramp: [[86, 52, 30], [190, 142, 92], [236, 198, 148]] },
      white: { name: 'WHITE', sw: '#eeeae2', ramp: [[120, 118, 116], [220, 217, 210], [252, 250, 244]] }, black: { name: 'BLACK', sw: '#262326', ramp: [[16, 15, 17], [50, 47, 50], [98, 94, 94]] },
      stone: { name: 'STONE GREY', sw: '#8c8c8e', ramp: [[58, 60, 64], [126, 126, 128], [182, 182, 180]] } };
    let trimSel = 'auto';
    // v0.168: the back door is chosen like the trim: AUTO = the door suggested by the wall that covers most of the wall, or one picked
    // v0.169 (his wish: "like the white one, but play with its colours to suit our floors and walls"): the white panel door recoloured by
    // the code along a ramp (dark, middle, light); the brass knob keeps its colour. Made once, kept (doorPic).
    const DOORS = { orig: { name: 'RUSTIC PLANK DOOR', spr: 'house_door' }, white: { name: 'WHITE PANEL DOOR', spr: 'door_white' },
      sage: { name: 'SAGE PANEL DOOR', base: 'door_white', ramp: [[44, 62, 48], [124, 148, 116], [176, 198, 164]] },
      oak: { name: 'OAK PANEL DOOR', base: 'door_white', ramp: [[78, 46, 24], [184, 134, 84], [226, 186, 134]] },
      pink: { name: 'ROSE PANEL DOOR', base: 'door_white', ramp: [[120, 62, 74], [220, 150, 162], [246, 206, 212]] },
      blue: { name: 'BLUE PANEL DOOR', base: 'door_white', ramp: [[42, 56, 76], [112, 134, 158], [170, 188, 206]] },
      black: { name: 'BLACK PANEL DOOR', base: 'door_white', ramp: [[10, 10, 12], [44, 42, 46], [92, 90, 92]] } };
    const doorCache = {};
    function doorPic(k) {
      const D = DOORS[k]; if (!D) return null;
      if (!D.base) return S()[D.spr];
      const src = S()[D.base]; if (!src) return null;
      if (doorCache[k] && doorCache[k].src === src) return doorCache[k].cv;
      const cv = document.createElement('canvas'); cv.width = src.width; cv.height = src.height;
      const g = cv.getContext('2d'); g.drawImage(src, 0, 0);
      const im = g.getImageData(0, 0, cv.width, cv.height), d = im.data, [c0, c1, c2] = D.ramp;
      for (let i = 0; i < d.length; i += 4) {
        if (!d[i + 3]) continue;
        const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]);
        if (mx - mn > 45) continue;   // the brass knob
        const L = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11, t = Math.max(0, Math.min(1, (L - 86) / (240 - 86)));
        const [a, b, f] = t < 0.55 ? [c0, c1, t / 0.55] : [c1, c2, (t - 0.55) / 0.45];
        for (let q = 0; q < 3; q++) d[i + q] = Math.round(a[q] + (b[q] - a[q]) * f);
      }
      g.putImageData(im, 0, 0); doorCache[k] = { src, cv }; return cv;
    }
    let doorSel = 'auto';
    function doorNow() { return doorSel !== 'auto' && DOORS[doorSel] ? doorSel : doorAuto(); }
    function doorAuto() {   // v0.172: the door AUTO gives now
      const n = {}; for (const t of wallMap) n[t] = (n[t] || 0) + 1;
      const top = Object.keys(n).sort((a, b) => n[b] - n[a])[0];
      const d = WALLS[top] && WALLS[top].door; return DOORS[d] && doorPic(d) ? d : 'orig';
    }
    const trimCache = {};
    function trimNow() { return trimSel !== 'auto' && TRIMS[trimSel] ? trimSel : trimAuto(); }
    function trimAuto() {   // v0.172: the trim AUTO gives now
      const n = {}; for (const t of wallMap) n[t] = (n[t] || 0) + 1;
      const top = Object.keys(n).sort((a, b) => n[b] - n[a])[0];
      return (WALLS[top] && WALLS[top].trim) || 'dark';
    }
    function trimShell(key) {   // the shell recoloured for one trim style (made once, kept)
      const src = S().house_shell, T = TRIMS[key]; if (!src || !T || !T.ramp) return src;
      if (trimCache[key] && trimCache[key].src === src) return trimCache[key].cv;
      const cv = document.createElement('canvas'); cv.width = src.width; cv.height = src.height;
      const g = cv.getContext('2d'); g.drawImage(src, 0, 0);
      const im = g.getImageData(0, 0, cv.width, cv.height), d = im.data, [c0, c1, c2] = T.ramp;
      for (let i = 0; i < d.length; i += 4) {
        if (!d[i + 3]) continue;
        const L = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
        if (L < 16) {   // v0.166 (his note: a black line between a light wall and a light floor): outlines take the trim's own dark tone,
          const px = (i >> 2) % cv.width, py = (i >> 2) / cv.width | 0;   // and the lowest dark row of the baseboard is left out so the floor meets it softly
          if (py === WB && px > 10 && px < cv.width - 11) { d[i + 3] = 0; continue; }
          for (let k = 0; k < 3; k++) d[i + k] = c0[k]; continue;
        }
        const t = Math.max(0, Math.min(1, (L - 16) / (134 - 16)));
        const [a, b, f] = t < 0.5 ? [c0, c1, t / 0.5] : [c1, c2, (t - 0.5) / 0.5];
        for (let k = 0; k < 3; k++) d[i + k] = Math.round(a[k] + (b[k] - a[k]) * f);
      }
      g.putImageData(im, 0, 0); trimCache[key] = { src, cv }; return cv;
    }
    let tab = 'furn', selF = 'orig', selW = 'orig', paintKind = null, paintHover = null;   // v0.158
    const CELL = 16, WB = 74; let FC = Math.ceil(RW / CELL), FR = Math.ceil((RH - WB) / CELL), WC = Math.ceil(RW / CELL);
    let floorMap = new Array(FC * FR).fill('orig'), wallMap = new Array(WC).fill('orig'), roomCv = null, roomDirty = true;
    const DOOR_POS = { x: 129, y: 10 }, FIRE_POS = { x: 190, y: 0 };   // the back door and the fireplace (pieces of their own)
    // ---- v0.170 (his wish: the house stays the same outside, it grows INSIDE): the room size ----
    // v0.171 (his wish: the entrance always stays in the MIDDLE of the front wall, and the room can grow in width): two levels of their own,
    // WIDTH and DEPTH (1..3 each). WIDER opens 48 px (3 tiles) on the LEFT and 48 px on the RIGHT: copies of the plain strips x 20-110
    // and x 248-286 of the first room, so the entrance, the back door and the fireplace stay in the middle and everything placed moves
    // with them. DEEPER opens 16 px (one tile row) in the floor (copy of the plain rows from y 106, a tile row joint); what stands in front
    // of it (and the front wall) moves forward with it, what stands at the back stays.
    const WMAX = 3, DMAX = 3, WSTEP = 48, DSTEP = 16;
    let lw = 1, ld = 1, OX = 0;   // OX = how far the first room moved right (the new space on the left)
    const XL = [20, 90], XR = [248, 38], XF = [182, 98], YB = 93, YC = [106, 32];   // [cut, length] of the plain strips of the first room that are repeated
    // (on the right the wall strip between the fireplace and the corner is short, so below the hearth, from the floorboard joint at y 93,
    // the floor uses the long plain strip x 182-280 instead (x 179-180 is the edge of the front frame at the entrance): fewer repeats, no visible pattern)
    function segs(a, b, ins) {   // target range [a, b) of the bigger room -> runs of [target, source, length, mirrored] in the first room
      // ins = [[cut, len, d]...]: d new pixels at the source position cut. They repeat the strip from cut forward, mirrored, forward...
      // and always end mirrored back at cut, so boards, grain and planks run on across every joint (no visible seam)
      const out = []; let x = a;
      while (x < b) {
        let off = 0, sx = null, run = b - x, flip = false;
        for (const [cut, len, d] of ins) {
          const tc = cut + off;
          if (x < tc) { sx = x - off; run = Math.min(run, tc - x); break; }
          if (x < tc + d) {
            const n = Math.ceil(d / (2 * len)), A = Math.max(1, Math.floor(d / (2 * n))), q = x - tc, rp = Math.floor(q / A), k = q - rp * A;
            run = Math.min(run, A - k, tc + d - x); flip = rp % 2 === 1; sx = flip ? cut + A - k - run : cut + k; break;
          }
          off += d;
        }
        if (sx === null) sx = x - off;
        out.push([x, sx, run, flip]); x += run;
      }
      return out;
    }
    function blitMapped(g, src, x0, y0, w, h) {   // draw a part of a first-room picture (299 x 168) into the bigger room
      const R = RW - 299 - OX, iy = [[YC[0], YC[1], RH - 168]];
      for (const [ty, sy, rh, fy] of segs(y0, y0 + h, iy).flatMap((q) => q[0] < YB && q[0] + q[2] > YB ? [[q[0], q[1], YB - q[0], q[3]], [YB, q[1] + YB - q[0], q[0] + q[2] - YB, q[3]]] : [q]))
        for (const [tx, sx, rw, fx] of segs(x0, x0 + w, [[XL[0], XL[1], OX], ty < YB ? [XR[0], XR[1], R] : [XF[0], XF[1], R]])) {
        if (!fx && !fy) { g.drawImage(src, sx, sy, rw, rh, tx, ty, rw, rh); continue; }
        g.save(); g.translate(fx ? tx + rw : tx, fy ? ty + rh : ty); g.scale(fx ? -1 : 1, fy ? -1 : 1);
        g.drawImage(src, sx, sy, rw, rh, 0, 0, rw, rh); g.restore();
      }
    }
    function geom() {   // everything that depends on the size
      OX = WSTEP * (lw - 1); RW = 299 + 2 * OX; RH = 168 + DSTEP * (ld - 1);
      DOOR_X = 150 + OX; FRONT = RH - 11;
      HEARTH.x = 190 + OX; DOORWAY.x = DOOR_X - 15; DOORWAY.y = RH - 30; BACKDOOR.x = 126 + OX; FIRE.x = 216 + OX;
      DOOR_POS.x = 129 + OX; FIRE_POS.x = 190 + OX;
      FC = Math.ceil(RW / CELL); FR = Math.ceil((RH - WB) / CELL); WC = Math.ceil(RW / CELL);
      roomDirty = true; camInit = false;
    }
    function shiftCols(m, n0, n1, rows, k) {   // a map of rows x n0 columns -> rows x n1 columns, old column c at c + k (new ones copy the edge)
      const out = new Array(rows * n1);
      for (let r = 0; r < rows; r++) for (let c = 0; c < n1; c++) out[r * n1 + c] = m[r * n0 + Math.max(1, Math.min(n0 - 2, c - k))];
      for (let r = 0; r < rows; r++) for (let c = 0; c < n1; c++) { const oc = c - k; if (oc >= 0 && oc < n0) out[r * n1 + c] = m[r * n0 + oc]; }
      return out;
    }
    function setSize(w, d, move) {   // move = the room is being enlarged now: what is in it moves with its part of the room
      w = Math.max(1, Math.min(WMAX, w | 0)); d = Math.max(1, Math.min(DMAX, d | 0));
      const o = { OX, RH, FC, FR, WC };
      lw = w; ld = d; geom();
      if (!move) { floorMap = new Array(FC * FR).fill('orig'); wallMap = new Array(WC).fill('orig'); return; }
      const dx = OX - o.OX, dy = RH - o.RH, sc = Math.round(dx / CELL), cr = (YC[0] - WB) / CELL, nr = FR - o.FR;
      const rows = [];   // new rows open before row cr and copy it (like the picture)
      for (let r = 0; r < FR; r++) rows.push(r < cr ? r : r < cr + nr ? cr : r - nr);
      const fc = shiftCols(floorMap, o.FC, FC, o.FR, sc), nf = new Array(FC * FR);
      for (let r = 0; r < FR; r++) for (let c = 0; c < FC; c++) nf[r * FC + c] = fc[rows[r] * FC + c];
      floorMap = nf; wallMap = shiftCols(wallMap, o.WC, WC, 1, sc);
      for (const p of placed) if (!isTop(p)) { const f = foot(p); p.x += dx; if (dy && f.y + f.h / 2 >= YC[0]) p.y += dy; }
      rx += dx; if (ry >= YC[0]) ry += dy; roomDirty = true;
    }
    function compose(over) {   // v0.172: over = { trim, door } -> a separate preview picture of the room with them (the room itself unchanged)
      const SP = S(), need = ['house_shell', 'house_door', 'house_fire'];
      for (const k of need) if (!SP[k]) return null;
      for (const t of new Set(floorMap)) if (!FLOORS[t] || !SP[FLOORS[t].spr]) return null;
      for (const t of new Set(wallMap)) if (!WALLS[t] || !SP[WALLS[t].spr]) return null;
      const cv = over ? document.createElement('canvas') : (roomCv || document.createElement('canvas')); cv.width = RW; cv.height = RH;
      const g = cv.getContext('2d'); g.imageSmoothingEnabled = false; g.clearRect(0, 0, RW, RH);
      const fill = (spr, x0, y0, w, h, oy) => {   // the tile picture repeated, anchored to the room (so neighbouring cells of one type join)
        if (spr === SP.house_room) { blitMapped(g, spr, x0, y0, w, h); return; }   // v0.160: ORIGINAL = the same place of the first picture (v0.170: stretched with the room)
        for (let y = y0; y < y0 + h; y++) { const ty = ((y - oy) % spr.height + spr.height) % spr.height;
          for (let x = x0; x < x0 + w;) { const tx = ((x - OX) % spr.width + spr.width) % spr.width, run = Math.min(spr.width - tx, x0 + w - x); g.drawImage(spr, tx, ty, run, 1, x, y, run, 1); x += run; } }
      };
      for (let c = 0; c < WC; c++) fill(SP[WALLS[wallMap[c]].spr], c * CELL, 0, Math.min(CELL, RW - c * CELL), WB, 0);
      for (let r = 0; r < FR; r++) for (let c = 0; c < FC; c++) {
        const y = WB + r * CELL; fill(SP[FLOORS[floorMap[r * FC + c]].spr], c * CELL, y, Math.min(CELL, RW - c * CELL), Math.min(CELL, RH - y), WB);
      }
      // v0.158: where two different types meet, a clean threshold strip (dark line + light line), drawn by the code for any pair
      const strip = (x, y, w, h, vert) => { g.fillStyle = 'rgba(46, 24, 12, 0.75)'; g.fillRect(x, y, w, h); g.fillStyle = 'rgba(255, 228, 180, 0.28)'; if (vert) g.fillRect(x + 1, y, 1, h); else g.fillRect(x, y + 1, w, 1); };
      for (let r = 0; r < FR; r++) for (let c = 0; c < FC; c++) {
        const t0 = floorMap[r * FC + c], y = WB + r * CELL;
        if (c + 1 < FC && floorMap[r * FC + c + 1] !== t0) strip((c + 1) * CELL - 1, y, 2, Math.min(CELL, RH - y), true);
        if (r + 1 < FR && floorMap[(r + 1) * FC + c] !== t0) strip(c * CELL, y + CELL - 1, Math.min(CELL, RW - c * CELL), 2, false);
      }
      for (let c = 0; c + 1 < WC; c++) if (wallMap[c + 1] !== wallMap[c]) strip((c + 1) * CELL - 1, 0, 2, WB, true);
      // the same soft light on every floor and wall: a little shadow under the top beam and where the floor meets the wall
      for (const [y, a] of [[7, 0.16], [8, 0.13], [9, 0.10], [10, 0.06], [11, 0.03]]) for (let c = 0; c < WC; c++) if (!WALLS[wallMap[c]].orig) { g.fillStyle = `rgba(0,0,0,${a})`; g.fillRect(c * CELL, y, CELL, 1); }
      for (const [y, a] of [[WB, 0.10], [WB + 1, 0.06], [WB + 2, 0.03]]) for (let c = 0; c < FC; c++) if (!FLOORS[floorMap[c]].orig) { g.fillStyle = `rgba(0,0,0,${a})`; g.fillRect(c * CELL, y, CELL, 1); }   // (the original has its own light)
      blitMapped(g, trimShell((over && over.trim) || trimNow()), 0, 0, RW, RH); g.drawImage(doorPic((over && over.door) || doorNow()) || SP.house_door, DOOR_POS.x, DOOR_POS.y); g.drawImage(SP.house_fire, FIRE_POS.x, FIRE_POS.y);
      if (!over) roomDirty = false; return cv;
    }
    const OWN0 = { bed: 1, tvstand: 1, tv: 1, sofa: 1, rug_braided: 1, rug_red: 1, rug_pink: 1, rug_roses: 1, rug_runner: 1 };   // v0.173: + the five rugs
    for (const id in CATALOG) if (CATALOG[id].pot || CATALOG[id].cat === 'plush') OWN0[id] = 1;   // (v0.179: + the plush toys)   // v0.175: + one pot of each shape and colour   // what a new player has in the store (v0.154: + the TV table and the TV)
    let own = Object.assign({}, OWN0), placed = [], U = 1;   // placed = [{ id, x, y, u }] floor pieces (top-left of the picture) + [{ id, on, ox }] top pieces
    // v0.177 (his wish: the small pots go anywhere, floor or table): a 'both' piece is a top piece while it stands on a table (on), a floor piece otherwise
    const isTop = (p) => !!(CATALOG[p.id] && (CATALOG[p.id].top || (CATALOG[p.id].both && p.on != null)));
    const isFlat = (p) => !!(CATALOG[p.id] && CATALOG[p.id].flat);   // v0.173: a rug
    const sameLayer = (a, b) => isFlat(a) === isFlat(b);   // rugs block only rugs, furniture only furniture
    const tableOf = (u) => placed.find((q) => q.u === u && !isTop(q));
    function topPos(p, tb) {   // where a top piece stands: on its table's surface line
      tb = tb || tableOf(p.on); const spr = S()[CATALOG[p.id].spr]; if (!tb || !spr) return null;
      const sf = view(tb).surf; if (!sf) return null;
      return { x: tb.x + sf.x + p.ox, y: tb.y + sf.y - spr.height };
    }
    let on = false, phase = 'off', fade = 0, wfade = 0, rx = DOOR_X, ry = 150, camX = 0, camY = 0, camInit = false, t = 0;
    let ghost = null, sel = IDS[0], page = 0, sleepAt = -1, hop = null, lastVW = 320;
    const st = () => PLAYER.state;
    const S = () => PIXEL_ATLAS.sprites;
    const doorOut = () => ({ x: FARMHOUSE.x - FARMHOUSE.ax + FARMHOUSE.doorX, y: FARMHOUSE.y + 7 });
    const inStore = (id) => (own[id] || 0) - placed.filter((p) => p.id === id).length;
    const view = (p) => { const c = CATALOG[p.id]; return c.rots ? c.rots[(p.r || 0) % c.rots.length] : c; };   // v0.151: the piece's current rotation
    const foot = (p) => { const f = view(p).foot; return { x: p.x + f.x, y: p.y + f.y, w: f.w, h: f.h }; };
    const hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
    const onFloor = (x, y) => y >= BACK - 4 && y <= FRONT && x >= sideL(y) + 1 && x <= sideR(y) - 1;
    // v0.153: a piece dragged near a wall (or into it) sticks to it - back wall, left wall, right wall; the front edge only stops it
    const SNAP = 6;
    function snapPos(g, x, y) {
      const f = view(g).foot, fx = x + f.x, fy = y + f.y;
      let sx = x, sy = y, hitW = false;
      if (fy <= WALL + SNAP) { sy = WALL - f.y; hitW = true; }
      else if (fy + f.h > FRONT) sy = FRONT - f.h - f.y;
      if (fx <= sideL() + SNAP) { sx = sideL() - f.x; hitW = true; }
      else if (fx + f.w >= sideR() - SNAP) { sx = sideR() - f.w - f.x; hitW = true; }
      return { x: sx, y: sy, hitW };
    }
    function tableSnap() {   // v0.154: a top piece near a table's surface jumps onto it (nearest table); elsewhere it floats, red
      const spr = S()[CATALOG[ghost.id].spr]; if (!spr) return;
      const W = spr.width, H = spr.height, rx0 = Math.round(ghost.rx), ry0 = Math.round(ghost.ry), base = ry0 + H, cx = rx0 + W / 2;
      let best = null;
      placed.forEach((tb, i) => {
        if (isTop(tb)) return; const sf = view(tb).surf; if (!sf || sf.w < W || (sf.soft && CATALOG[ghost.id].cat !== 'plush')) return;   // v0.179: beds and sofas: plush only
        const tx = tb;
        const sy = tx.y + sf.y, x0 = tx.x + sf.x, dy = Math.abs(base - sy);
        const dx = cx < x0 ? x0 - cx : cx > x0 + sf.w ? cx - x0 - sf.w : 0;
        if (dy > 16 || dx > 10) return;
        const d = dy + dx; if (!best || d < best.d) best = { d, tb, x0, sy, sf };
      });
      if (!best) { if (ghost.on) ghost.stuck = false; ghost.on = null; ghost.x = rx0; ghost.y = ry0; return; }
      const ox = Math.max(0, Math.min(best.sf.w - W, rx0 - best.x0));
      if (ghost.on !== best.tb.u) AUDIO.playFootstep('wood', false);   // a small knock when it lands on the table
      ghost.on = best.tb.u; ghost.ox = ox; ghost.x = best.x0 + ox; ghost.y = best.sy - H;
    }
    function applySnap() {   // the raw spot follows the finger/stick; the piece shows where it sticks
      if (!ghost) return;
      if (isTop(ghost) || CATALOG[ghost.id].both) { tableSnap(); if (isTop(ghost) || CATALOG[ghost.id].top) return; }   // v0.177: a small pot: on a table near one, else on the floor
      if (!ghost.snap) { ghost.x = Math.round(ghost.rx); ghost.y = Math.round(ghost.ry); ghost.stuck = false; return; }
      const p = snapPos(ghost, Math.round(ghost.rx), Math.round(ghost.ry));
      if (p.hitW && !fits(Object.assign({}, ghost, { x: p.x, y: p.y }))) {   // sticks only where it fits (not in front of a door / the fireplace)
        const f = view(ghost).foot, rx0 = Math.round(ghost.rx), ry0 = Math.round(ghost.ry);
        p.x = Math.max(sideL() - f.x, Math.min(sideR() - f.w - f.x, rx0)); p.y = Math.max(WALL - f.y, Math.min(FRONT - f.h - f.y, ry0)); p.hitW = false;
      }
      if (p.hitW && !ghost.stuck) AUDIO.playFootstep('wood', false);   // a small knock when it touches the wall
      ghost.x = p.x; ghost.y = p.y; ghost.stuck = p.hitW;
    }

    // ---- going in and out (outside part) ----
    function near(s) {
      if (s.mounted || s.mountPhase !== 'none' || phase !== 'off') return false;
      const d = doorOut();
      return Math.abs(s.x - d.x) < 18 && s.y > d.y - 10 && s.y < d.y + 24;
    }
    const canEnter = (s) => near(s) && !!S().house_room;
    function toggle() {
      if (on) { if (phase === 'free') { phase = 'out'; GAME.showToast('LEAVING THE HOUSE'); } return; }
      const s = st();
      if (!canEnter(s)) return;
      if (BASKET.inHand()) { GAME.showToast('PUT THE BASKET DOWN FIRST'); return; }
      phase = 'walk'; GAME.showToast('GOING INTO THE HOUSE');
    }
    function enter(withFade) {
      on = true; rx = DOOR_X; ry = withFade ? RH + 4 : 146; camInit = false;
      phase = withFade ? 'in' : 'free'; fade = withFade ? 1 : 0;
      const s = st(); s.dir = 'up'; s.moving = false; s.running = false;
    }

    // ---- the farmer inside ----
    function free(x, y) {
      const hw = 6, hh = 3;
      for (const [px, py] of [[x - hw, y - hh], [x + hw, y - hh], [x - hw, y + hh], [x + hw, y + hh]]) {
        const inDoor = Math.abs(px - DOOR_X) < 22;
        if (py < BACK || (py > FRONT && !inDoor) || py > RH + 6) return false;
        if (px < sideL(Math.min(py, FRONT)) + 2 || px > sideR(Math.min(py, FRONT)) - 2) return false;
        if (px > HEARTH.x && px < HEARTH.x + HEARTH.w && py > HEARTH.y && py < HEARTH.y + HEARTH.h) return false;
        for (const p of placed) { if (isTop(p) || isFlat(p)) continue; const f = foot(p); if (px > f.x && px < f.x + f.w && py > f.y && py < f.y + f.h) return false; }
      }
      return true;
    }
    function walkTo(tx, ty, dt, speed) {
      const s = st(), dx = tx - rx, dy = ty - ry, d = Math.hypot(dx, dy), step = speed * dt;
      if (d <= step) { rx = tx; ry = ty; return true; }
      rx += dx / d * step; ry += dy / d * step; s.moving = true; s.running = false;
      PLAYER.face(dx, dy, dt); s.animTimer += dt * 7.2;
      return false;
    }
    let stepT = 0;
    function steps(dt, running) { stepT -= dt; if (stepT <= 0) { AUDIO.playFootstep('wood', running); stepT = running ? 0.24 : 0.36; } }

    // ---- placing ----
    function topFits(g) {   // v0.154: on a table, not over another top piece of the same table
      if (!g.on) return false; const tb = tableOf(g.on); if (!tb) return false;
      const spr = S()[CATALOG[g.id].spr], W = spr ? spr.width : 0;
      for (let i = 0; i < placed.length; i++) {
        const q = placed[i]; if (i === g.from || !isTop(q) || q.on !== g.on) continue;
        const qs = S()[CATALOG[q.id].spr], qw = qs ? qs.width : 0;
        if (g.ox < q.ox + qw && g.ox + W > q.ox) return false;
      }
      return true;
    }
    function fits(g) {
      if (isTop(g)) return topFits(g);
      const f = foot(g);
      // v0.148: straight room - the whole footprint on the floor (it may touch the back wall)
      if (f.y < WALL || f.y + f.h > FRONT || f.x < sideL() || f.x + f.w > sideR()) return false;
      if (hit(f, HEARTH) || (!isFlat(g) && (hit(f, DOORWAY) || hit(f, BACKDOOR)))) return false;   // v0.173: a rug may lie in front of a door
      for (let i = 0; i < placed.length; i++) if (i !== g.from && !isTop(placed[i]) && sameLayer(g, placed[i]) && hit(f, foot(placed[i]))) return false;
      if (!isFlat(g) && hit(f, { x: rx - 6, y: ry - 3, w: 12, h: 6 })) return false;
      return true;
    }
    function startPlace(id, from) {
      const p = from >= 0 ? placed[from] : null, r = p ? (p.r || 0) : 0;
      const spr = S()[view({ id, r }).spr]; if (!spr) return;
      const tp = p && isTop(p) ? topPos(p) : null;
      ghost = { id, from, r, x: tp ? tp.x : p ? p.x : Math.round(RW / 2 - spr.width / 2), y: tp ? tp.y : p ? p.y : Math.round(112 - spr.height / 2) };
      if (tp) { ghost.on = p.on; ghost.ox = p.ox; }
      const nr = (CATALOG[id].rots || [0]).length;
      document.getElementById('place-rot').style.display = nr > 1 ? '' : 'none';
      const C = CATALOG[id];
      if (!p && (C.top || C.both)) {   // v0.154: a new top piece starts on the first table with room for it (v0.177: a small pot too, if there is room)
        const W = spr.width;
        for (const tb of placed) {
          if (isTop(tb) || ghost.on) continue; const sf = view(tb).surf; if (!sf || sf.w < W || sf.soft) continue;   // (a new piece starts on a real table)
          for (let k = 0; k <= sf.w; k++) {
            const o = Math.round((sf.w - W) / 2) + (k % 2 ? -1 : 1) * Math.ceil(k / 2); if (o < 0 || o > sf.w - W) continue;
            const g = { id, from, on: tb.u, ox: o };
            if (topFits(g)) { ghost.on = tb.u; ghost.ox = o; ghost.x = tb.x + sf.x + o; ghost.y = tb.y + sf.y - spr.height; break; }
          }
        }
      }
      if (!p && !C.top && !ghost.on) {   // a new piece starts on the nearest free spot (from the back wall forward, the middle first)
        let best = null;
        for (let y = 40; y <= RH - spr.height; y += 2) for (let x = 0; x <= RW - spr.width; x += 2) {
          const g = { id, from, r, x, y };
          if (!fits(g)) continue;
          const d = Math.abs(x + spr.width / 2 - RW / 2) + Math.abs(y - 60) * 0.5;
          if (!best || d < best.d) best = { x, y, d };
        }
        if (best) { ghost.x = best.x; ghost.y = best.y; }
      }
      ghost.rx = ghost.x; ghost.ry = ghost.y; ghost.snap = !p; ghost.stuck = false;   // v0.153: a moved piece keeps its exact spot until he drags it
      if (!p && !isTop(ghost)) { const q = snapPos(ghost, ghost.x, ghost.y), t0 = { id, from, r, x: q.x, y: q.y }; if (q.hitW && fits(t0)) { ghost.x = ghost.rx = q.x; ghost.y = ghost.ry = q.y; ghost.stuck = true; } }
      phase = 'place'; closePanel();
      document.getElementById('place-overlay').style.display = 'block';
      document.getElementById('place-bar').classList.add('show');
      const s = st(); s.moving = false; s.running = false;
    }
    function endPlace(ok) {
      if (!ghost) return;
      if (ok) {
        if (!fits(ghost)) { AUDIO.playUiTick && AUDIO.playUiTick(); GAME.showToast(isTop(ghost) || CATALOG[ghost.id].top ? (ghost.on ? 'NO ROOM ON THIS TABLE' : 'PUT IT ON A TABLE') : 'IT DOES NOT FIT THERE'); return; }
        const q = isTop(ghost) ? { id: ghost.id, on: ghost.on, ox: Math.round(ghost.ox) }   // v0.154
          : { id: ghost.id, r: ghost.r || 0, x: Math.round(ghost.x), y: Math.round(ghost.y), u: (ghost.from >= 0 && placed[ghost.from].u) || U++ };   // (v0.177: a pot from a table gets its own u)
        if (ghost.from >= 0) { if (placed[ghost.from].pl) q.pl = placed[ghost.from].pl; placed[ghost.from] = q; }   // v0.175: a pot keeps its plant
        else { const sp = storedPl[q.id]; if (sp && sp.length) q.pl = sp.pop(); placed.push(q); }
        if (!isTop(q)) {   // v0.179: turned so that nothing can sit on it any more (the sofa's back or side): its toys go back to the store
          const sf = view(q).surf, before = placed.length;
          placed = placed.filter((t) => { if (!isTop(t) || t.on !== q.u) return true; const w = (S()[CATALOG[t.id].spr] || {}).width || 0; const ok = sf && t.ox + w <= sf.w; if (!ok && t.pl) (storedPl[t.id] = storedPl[t.id] || []).push(t.pl); return ok; });
          if (placed.length < before) GAME.showToast('WHAT SAT ON IT WENT BACK TO THE STORE');
        }
        AUDIO.playFootstep('wood', true);
        GAME.save();
      }
      ghost = null; phase = 'free';
      document.getElementById('place-overlay').style.display = 'none';
      document.getElementById('place-bar').classList.remove('show');
    }
    function rotate() {   // v0.151
      if (!ghost) return;
      const rots = CATALOG[ghost.id].rots; if (!rots || rots.length < 2) return;
      const a = foot(ghost), cx = a.x + a.w / 2, cy = a.y + a.h / 2;
      ghost.r = ((ghost.r || 0) + 1) % rots.length;
      const f = view(ghost).foot;
      ghost.x = ghost.rx = Math.round(cx - f.w / 2 - f.x); ghost.y = ghost.ry = Math.round(cy - f.h / 2 - f.y);
      ghost.stuck = false; applySnap();   // v0.153: still sticks to the wall after turning
      AUDIO.playFootstep('wood', false);
    }
    function store(id) {
      const i = placed.findIndex((p) => p.id === id); if (i < 0) return;
      const gone = placed.splice(i, 1)[0];
      const keep = (p) => { if (p.pl) (storedPl[p.id] = storedPl[p.id] || []).push(p.pl); };   // v0.175: a pot put away keeps its plant
      keep(gone);
      if (!isTop(gone)) placed = placed.filter((p) => { const off = isTop(p) && p.on === gone.u; if (off) keep(p); return !off; });   // v0.154: what stood on it goes back too
      GAME.save(); renderPanel();
    }

    // ---- v0.158: painting the floor / wall cell by cell ----
    function startPaint(kind) {
      paintKind = kind; paintHover = null; phase = 'paint'; closePanel();
      document.getElementById('paint-hint').textContent = kind === 'floor' ? 'TAP OR DRAG ON THE FLOOR' : 'TAP OR DRAG ON THE WALL';
      document.getElementById('paint-overlay').style.display = 'block'; document.getElementById('paint-bar').classList.add('show');
      const s = st(); s.moving = false; s.running = false;
    }
    function endPaint() {
      if (phase !== 'paint') return;
      phase = 'free'; paintKind = null; paintHover = null;
      document.getElementById('paint-overlay').style.display = 'none'; document.getElementById('paint-bar').classList.remove('show');
      GAME.save();
    }
    function cellAt(x, y) {   // room point -> the floor cell or the wall strip under it (or null)
      if (paintKind === 'floor') { if (y < WB || y >= RH || x < 0 || x >= RW) return null; return { i: Math.floor((y - WB) / CELL) * FC + Math.floor(x / CELL) }; }
      if (y < 0 || y >= WB + 6 || x < 0 || x >= RW) return null; return { i: Math.floor(x / CELL) };
    }
    function paintAt(x, y) {
      const c = cellAt(x, y); paintHover = c; if (!c) return;
      const map = paintKind === 'floor' ? floorMap : wallMap, t = paintKind === 'floor' ? selF : selW;
      if (map[c.i] !== t) { map[c.i] = t; roomDirty = true; AUDIO.playFootstep('wood', false); }   // (an AUTO trim follows by itself: compose asks trimNow)
    }
    function fillAll(kind) {
      const map = kind === 'floor' ? floorMap : wallMap, t = kind === 'floor' ? selF : selW;
      let ch = false; for (let i = 0; i < map.length; i++) if (map[i] !== t) { map[i] = t; ch = true; }
      if (ch) { roomDirty = true; AUDIO.playFootstep('wood', true); GAME.save(); }
      GAME.showToast(ch ? 'DONE - ALL ' + (kind === 'floor' ? 'FLOOR' : 'WALL') + ' CHANGED' : 'IT IS ALL LIKE THIS ALREADY');
    }

    // ---- sleeping ----
    function bedNear() {
      for (let i = 0; i < placed.length; i++) {
        const p = placed[i]; if (isTop(p) || CATALOG[p.id].use !== 'sleep') continue;
        const f = foot(p);
        if (rx > f.x - 10 && rx < f.x + f.w + 10 && ry > f.y - 8 && ry < f.y + f.h + 12) return i;
      }
      return -1;
    }
    const canSleep = () => on && phase === 'free' && bedNear() >= 0;
    function sleep() {
      const i = bedNear(); if (i < 0 || phase !== 'free') return;
      const p = placed[i], f = foot(p);
      sleepAt = i; t = 0; phase = 'sleep';
      hop = { x0: rx, y0: ry };   // v0.147: no flying hop (his note): he fades out here, is in the bed, and comes back here
      const s = st(); s.moving = false; s.running = false; s.dir = 'down';
    }
    function morning() {
      const m = CLOCK.minuteOfDay(); let add = (CLOCK.DAY_START - m + CLOCK.DAY) % CLOCK.DAY; if (add < 60) add += CLOCK.DAY;
      CLOCK.advance(add);
    }

    function update(dt) {
      const s = st();
      if (phase === 'walk') {
        const d = doorOut(), dx = d.x - s.x, dy = d.y - s.y, dd = Math.hypot(dx, dy), step = 58 * dt;
        if (dd <= step) { s.x = d.x; s.y = d.y; s.dir = 'up'; s.moving = false; phase = 'fadeout'; }
        else { s.x += dx / dd * step; s.y += dy / dd * step; s.moving = true; s.running = false; PLAYER.face(dx, dy, dt); s.animTimer += dt * 7.2; }
        return;
      }
      if (phase === 'fadeout') { wfade = Math.min(1, wfade + dt / 0.55); if (wfade >= 1) { enter(true); wfade = 0; GAME.save(); } return; }
      if (phase === 'back') { wfade = Math.max(0, wfade - dt / 0.6); if (wfade <= 0) { phase = 'off'; GAME.save(); } return; }
      if (!on) return;
      PLAYER.updateBlink(dt);
      if (drops) { drops.t += dt; if (drops.t > 0.9) drops = null; }   // v0.175
      growT -= dt; if (growT <= 0) { growT = 2; if (growAll()) GAME.save(); }
      if (phase === 'in') {
        fade = Math.max(0, fade - dt / 0.7);
        const done = walkTo(DOOR_X, 146, dt, 40); steps(dt, false);
        if (done) { s.moving = false; s.dir = 'up'; if (fade <= 0) phase = 'free'; }
      } else if (phase === 'free') {
        const { vx, vy, sprint } = INPUT.getMoveVector();
        const mag = Math.hypot(vx, vy);
        s.moving = mag > 0.05; s.running = s.moving && sprint;
        if (s.moving) {
          PLAYER.face(vx, vy, dt);
          const sp = s.running ? CONFIG.PLAYER_RUN_SPEED : CONFIG.PLAYER_WALK_SPEED;
          const dx = vx * sp * dt, dy = vy * sp * dt;
          if (free(rx + dx, ry + dy) || !free(rx, ry)) { rx += dx; ry += dy; }   // v0.147: never stuck inside a piece
          else { if (free(rx + dx, ry)) rx += dx; if (free(rx, ry + dy)) ry += dy; }
          rx = Math.max(4, Math.min(RW - 4, rx)); ry = Math.max(BACK, Math.min(RH + 6, ry));
          s.animTimer += dt * (s.running ? 11.2 : 7.2); steps(dt, s.running);
        } else { s.animTimer += dt * 1.85; stepT = 0.08; }
      } else if (phase === 'place') {
        const { vx, vy } = INPUT.getMoveVector();
        if (ghost && Math.hypot(vx, vy) > 0.05) { ghost.rx += vx * 70 * dt; ghost.ry += vy * 70 * dt; ghost.snap = true; }
        if (ghost) {
          const spr = S()[view(ghost).spr];
          ghost.rx = Math.max(0, Math.min(RW - spr.width, ghost.rx)); ghost.ry = Math.max(isTop(ghost) ? 0 : 40, Math.min(RH - spr.height, ghost.ry));
          applySnap();
        }
        s.moving = false; s.animTimer += dt * 1.85;
      } else if (phase === 'paint' || phase === 'seed') {   // (v0.175: choosing a seed)
        s.moving = false; s.animTimer += dt * 1.85;
      } else if (phase === 'sleep') {
        t += dt;
        if (t >= 2.0 && t - dt < 2.0) { morning(); }
        if (t < 1.3) fade = 0;
        else if (t < 2.0) fade = Math.min(1, (t - 1.3) / 0.7);
        else if (t < 2.6) fade = 1;
        else if (t < 3.5) fade = Math.max(0, 1 - (t - 2.6) / 0.9);
        else fade = 0;
        if (t >= 2.6 && t - dt < 2.6) GAME.showToast('GOOD MORNING - DAY ' + CLOCK.dayNumber());
        if (t >= 4.7) { rx = hop.x0; ry = hop.y0; phase = 'free'; sleepAt = -1; hop = null; s.dir = 'down'; GAME.save(); }
      } else if (phase === 'out') {
        if (ry < FRONT - 2 && Math.abs(rx - DOOR_X) > 1) walkTo(DOOR_X, Math.max(ry, FRONT - 8), dt, 70);
        else walkTo(DOOR_X, RH + 30, dt, 46);
        steps(dt, false);
        if (Math.abs(rx - DOOR_X) < 2 && ry > FRONT - 8) fade = Math.min(1, fade + dt / 0.6);
        if (fade >= 1) {
          on = false; phase = 'back'; wfade = 1; fade = 0;
          const d = doorOut(); s.x = d.x; s.y = d.y + 4; s.dir = 'down'; s.moving = false;
        }
      }
    }

    // ---- drawing ----
    const tc = document.createElement('canvas'), tg = tc.getContext('2d');
    const lc = document.createElement('canvas'), lg = lc.getContext('2d');
    function tinted(spr, col) {
      if (tc.width !== spr.width || tc.height !== spr.height) { tc.width = spr.width; tc.height = spr.height; }
      tg.globalCompositeOperation = 'source-over'; tg.clearRect(0, 0, tc.width, tc.height); tg.drawImage(spr, 0, 0);
      tg.globalCompositeOperation = 'source-atop'; tg.fillStyle = col; tg.fillRect(0, 0, tc.width, tc.height);
      tg.globalCompositeOperation = 'source-over';
      return tc;
    }
    // v0.153: a light shadow under each piece - its own outline, dark, 1px out at the sides and 3px below (pixel steps, no blur)
    const shadows = {};
    // ---- v0.175: pots and plants ----
    function ensurePots() {   // the coloured pots, made once from the white pictures (put into the atlas, so every part of the code finds them)
      const SP = S();
      for (const z in POT_SIZES) {
        const src = SP[POT_SIZES[z].base]; if (!src) continue;
        for (const c in POT_COLORS) {
          const key = 'pot_' + z + '_' + c; if (SP[key] && SP[key]._src === src) continue;
          const cv = document.createElement('canvas'); cv.width = src.width; cv.height = src.height;
          const g = cv.getContext('2d'); g.drawImage(src, 0, 0);
          const R = POT_COLORS[c].ramp;
          if (R) {
            const im = g.getImageData(0, 0, cv.width, cv.height), d = im.data, [c0, c1, c2] = R;
            for (let i = 0; i < d.length; i += 4) {
              if (!d[i + 3]) continue;
              const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]);
              if (mx - mn > 30) continue;   // the soil keeps its colour
              const L = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; if (L < 70) continue;   // and the outline too
              const t = Math.max(0, Math.min(1, (L - 120) / (250 - 120)));
              const [a, b, f] = t < 0.5 ? [c0, c1, t / 0.5] : [c1, c2, (t - 0.5) / 0.5];
              for (let q = 0; q < 3; q++) d[i + q] = Math.round(a[q] + (b[q] - a[q]) * f);
            }
            g.putImageData(im, 0, 0);
          }
          cv._src = src; SP[key] = cv;
        }
      }
    }
    let growT = 0;   // the growth check every 2 s
    let storedPl = {};   // the plants of pots put away: { pot id: [plant, ...] } (a pot placed again from the store takes one back)
    const today = () => CLOCK.dayNumber();
    const seedsFor = (z) => Object.keys(PLANTS).filter((k) => PLANTS[k].pot === z && PLANTS[k].st.every((q) => S()[q]));
    function drawPlant(g, p, x, y) {   // the plant of a pot drawn at (x, y) (the pot picture's top-left)
      const pl = p.pl, c = CATALOG[p.id]; if (!pl || !c || !c.pot) return;
      const so = POT_SIZES[c.pot].soil;
      if (pl.w === today()) { g.fillStyle = 'rgba(30, 14, 4, 0.38)'; g.fillRect(x + so.x, y + so.y, so.w, so.h); }   // watered today: darker soil
      if (pl.s === 0) {   // a seed just planted: a little mound
        g.fillStyle = '#3b2210'; g.fillRect(x + so.px - 1, y + so.py, 3, 1); g.fillStyle = '#6b4123'; g.fillRect(x + so.px, y + so.py - 1, 1, 1); return;
      }
      const P = PLANTS[pl.k], n = Math.min(4, pl.s) - 1, spr = P && S()[P.st[n]];
      if (spr) g.drawImage(spr, x + P.at[n][0], y + P.at[n][1]);
    }
    function growAll() {   // one stage for every day it was watered (seen the next day); never dies
      const d = today(); let ch = false;
      const grow = (pl) => { if (pl && pl.s < 4 && pl.w && pl.w < d && pl.g !== pl.w) { pl.s++; pl.g = pl.w; ch = true; } };
      for (const p of placed) grow(p.pl);
      for (const id in storedPl) for (const pl of storedPl[id]) grow(pl);
      return ch;
    }
    function potNear() {   // the pot the farmer stands next to (a small pot: next to its table)
      let best = -1, bd = 1e9;
      placed.forEach((p, i) => {
        const c = CATALOG[p.id]; if (!c || !c.pot) return;
        let f;
        if (isTop(p)) { const tb = tableOf(p.on), pp = tb && topPos(p, tb), ft = tb && foot(tb), spr = S()[c.spr]; if (!pp || !spr) return; f = { x: pp.x, y: ft.y, w: spr.width, h: ft.h }; }
        else f = foot(p);
        if (rx > f.x - 12 && rx < f.x + f.w + 12 && ry > f.y - 10 && ry < f.y + f.h + 14) {
          const dd = Math.abs(rx - (f.x + f.w / 2)) + Math.abs(ry - (f.y + f.h)); if (dd < bd) { bd = dd; best = i; }
        }
      });
      return best;
    }
    function tendKind() {   // what the PLANT / WATER button does now (null = it hides)
      if (!on || phase !== 'free') return null;
      const i = potNear(); if (i < 0) return null; const p = placed[i];
      if (!p.pl) return seedsFor(CATALOG[p.id].pot).length ? 'plant' : null;
      return p.pl.s < 4 && p.pl.w !== today() ? 'water' : null;
    }
    let drops = null;   // the water drops falling on the pot just watered
    function tend() {
      const k = tendKind(), i = potNear(); if (!k || i < 0) return;
      const p = placed[i];
      if (k === 'water') { p.pl.w = today(); AUDIO.playWater(); drops = { p, t: 0 }; GAME.save(); GAME.showToast('WATERED - IT GROWS BY TOMORROW'); return; }
      openSeeds(i);
    }
    let seedPot = -1;
    function openSeeds(i) {
      seedPot = i; phase = 'seed'; const s = st(); s.moving = false; s.running = false;
      const row = document.getElementById('seed-row'); row.innerHTML = '';
      for (const k of seedsFor(CATALOG[placed[i].id].pot)) {
        const P = PLANTS[k], b = document.createElement('button'); b.type = 'button'; b.className = 'seed-b';
        const cv = document.createElement('canvas'), spr = S()[P.st[3]]; cv.width = spr.width; cv.height = spr.height; cv.getContext('2d').drawImage(spr, 0, 0); b.appendChild(cv);
        const n = document.createElement('span'); n.textContent = P.name; b.appendChild(n);
        b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); AUDIO.unlock(); plantSeed(k); });
        row.appendChild(b);
      }
      document.getElementById('seed-bar').classList.add('show');
    }
    function closeSeeds() { document.getElementById('seed-bar').classList.remove('show'); if (phase === 'seed') phase = 'free'; seedPot = -1; }
    function plantSeed(k) {
      const p = placed[seedPot]; if (p && !p.pl) { p.pl = { k, s: 0, w: 0, g: 0 }; AUDIO.playFootstep('grass', false); GAME.save(); GAME.showToast('PLANTED - WATER IT EVERY DAY'); }
      closeSeeds();
    }
    const validPl = (q) => q && typeof q === 'object' && typeof q.k === 'string' ? { k: q.k, s: Math.max(0, Math.min(4, q.s | 0)), w: q.w | 0, g: q.g | 0 } : null;
    const sils = {};
    function silOf(key) {   // v0.173: a rug's silhouette in a dark floor colour (its edge)
      const spr = S()[key]; if (!spr) return null;
      if (sils[key] && sils[key].src === spr) return sils[key].cv;
      const cv = document.createElement('canvas'); cv.width = spr.width; cv.height = spr.height;
      const c = cv.getContext('2d'); c.drawImage(spr, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = 'rgb(28, 14, 6)'; c.fillRect(0, 0, cv.width, cv.height);
      sils[key] = { src: spr, cv }; return cv;
    }
    function shadowOf(key) {
      const spr = S()[key]; if (!spr) return null;
      if (shadows[key] && shadows[key].src === spr) return shadows[key].cv;
      const w = spr.width + 2, h = spr.height + 5, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      const c = cv.getContext('2d');
      for (const [dx, dy] of [[0, 2], [2, 2], [0, 3], [2, 3], [1, 4], [1, 1]]) c.drawImage(spr, dx, dy);
      c.globalCompositeOperation = 'source-in'; c.fillStyle = 'rgb(20, 12, 6)'; c.fillRect(0, 0, w, h);
      shadows[key] = { src: spr, cv };
      return cv;
    }
    function draw(g, vw, vh, time, tod) {
      lastVW = vw;
      const SP = S(); ensurePots();   // v0.175
      if (roomDirty) { const c = compose(); if (c) roomCv = c; }
      const room = roomCv || SP.house_room;   // v0.157: the layered room; the old single picture only until the layers are ready
      g.fillStyle = '#05050a'; g.fillRect(0, 0, vw, vh);
      if (!room) return;
      const fx = ghost ? ghost.x + 30 : rx, fy = ghost ? ghost.y + 30 : ry;
      const tx = RW > vw ? Math.max(0, Math.min(RW - vw, fx - vw / 2)) : (RW - vw) / 2;
      const ty = RH > vh ? Math.max(0, Math.min(RH - vh, fy - 33 - vh / 2)) : (RH - vh) / 2;
      if (!camInit) { camX = tx; camY = ty; camInit = true; } else { camX += (tx - camX) * 0.12; camY += (ty - camY) * 0.12; }
      const ox = -Math.round(camX), oy = -Math.round(camY);
      g.drawImage(room, ox, oy);
      // v0.158: the fire is inside the fireplace on the back wall, so it is drawn BEHIND the farmer and the furniture (his note).
      // v0.148: the fire, drawn by the code in the empty fireplace (logs + pixel flames that flicker)
      if (FIRE_ON) {
        const fx0 = ox + FIRE.x, fy0 = oy + 74;
        g.fillStyle = '#3a2213'; g.fillRect(fx0 - 9, fy0 - 2, 18, 2); g.fillStyle = '#5a3418'; g.fillRect(fx0 - 7, fy0 - 3, 14, 1);
        const cols = [['#c2410c', 0], ['#f08a24', 1], ['#ffd25a', 2]];
        for (let i = -6; i <= 6; i++) {
          const base = 9 - Math.abs(i) * 1.1, hgt = Math.max(1, Math.round(base + 2.2 * Math.sin(time * 9 + i * 1.7) + 1.3 * Math.sin(time * 15.3 + i * 0.9)));
          for (const [c, k] of cols) {
            const h2 = Math.round(hgt * (1 - k * 0.32)); if (h2 <= 0 || Math.abs(i) > 6 - k * 2) continue;
            g.fillStyle = c; g.fillRect(fx0 + i, fy0 - 3 - h2, 1, h2);
          }
        }
      }
      // v0.173: the rugs lie on the floor under everything else: a thin dark edge below them (their thickness) and a soft one around
      placed.forEach((p, i) => {
        if ((ghost && ghost.from === i) || !isFlat(p)) return;
        const key = view(p).spr, spr = SP[key], sil = silOf(key); if (!spr) return;
        if (sil) { g.globalAlpha = 0.16; for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 2]]) g.drawImage(sil, ox + p.x + dx, oy + p.y + dy); g.globalAlpha = 0.42; g.drawImage(sil, ox + p.x, oy + p.y + 1); g.globalAlpha = 1; }
        g.drawImage(spr, ox + p.x, oy + p.y);
      });
      // v0.153: the shadows lie on the floor, under everything
      g.globalAlpha = 0.3;
      placed.forEach((p, i) => {
        if ((ghost && ghost.from === i) || isTop(p) || isFlat(p)) return;
        const sh = shadowOf(view(p).spr); if (sh) g.drawImage(sh, ox + p.x - 1, oy + p.y - 1);
      });
      g.globalAlpha = 1;
      // furniture and the farmer, sorted by where they touch the floor
      const items = [];
      const drawTop = (p, tb, a) => {   // v0.154: a top piece with its own light shadow on the table
        const pp = topPos(p, tb), spr = S()[CATALOG[p.id].spr]; if (!pp || !spr) return;
        const sh = shadowOf(CATALOG[p.id].spr);
        g.globalAlpha = 0.3 * a; if (sh) g.drawImage(sh, ox + pp.x - 1, oy + pp.y - 1);
        g.globalAlpha = a; g.drawImage(spr, ox + pp.x, oy + pp.y); drawPlant(g, p, ox + pp.x, oy + pp.y); g.globalAlpha = 1;
      };
      placed.forEach((p, i) => {
        if ((ghost && ghost.from === i) || isFlat(p)) return;   // (the rugs are drawn already)
        if (isTop(p)) {
          const tb = tableOf(p.on); if (!tb || (ghost && ghost.from >= 0 && placed[ghost.from] === tb)) return;   // on the table being moved: drawn with it
          const f = foot(tb); items.push({ y: f.y + f.h + 0.5, d: () => drawTop(p, tb, 1) }); return;
        }
        const c = view(p), asleep = phase === 'sleep' && i === sleepAt && t >= 0.4 && t < 4.3;
        const spr = SP[asleep && SP[c.sleep] ? c.sleep : c.spr];
        if (spr) { const f = foot(p); items.push({ y: f.y + f.h, d: () => { g.drawImage(spr, ox + p.x, oy + p.y); drawPlant(g, p, ox + p.x, oy + p.y); } }); }
      });
      const hidden = phase === 'sleep' && t >= 0.4 && t < 4.3;
      if (!hidden) {
        // v0.147: going to bed / getting up = a short fade where he stands (no jump through the air)
        const px = phase === 'sleep' && hop ? hop.x0 : rx, py = phase === 'sleep' && hop ? hop.y0 : ry;
        const a = phase !== 'sleep' ? 1 : (t < 0.4 ? 1 - t / 0.4 : Math.min(1, (t - 4.3) / 0.4));
        const spr = PLAYER.getSprite();
        if (spr) items.push({ y: py, d: () => {
          const X = Math.round(px) + ox, Y = Math.round(py) + oy;
          g.globalAlpha = a;
          g.fillStyle = 'rgba(20, 12, 6, 0.28)'; g.fillRect(X - 7, Y - 1, 14, 2); g.fillRect(X - 5, Y - 2, 10, 4);
          g.drawImage(spr, X - (spr._ax || 16), Y - (spr._ay || 39));
          g.globalAlpha = 1;
        } });
      }
      items.sort((a, b) => a.y - b.y).forEach((it) => it.d());
      if (drops) {   // v0.175: a few drops falling on the soil of the pot just watered
        const p = drops.p, c = CATALOG[p.id], so = c && c.pot && POT_SIZES[c.pot].soil, tb = isTop(p) ? tableOf(p.on) : null, pp = tb ? topPos(p, tb) : (isTop(p) ? null : p);
        if (so && pp) { g.fillStyle = 'rgba(150, 200, 255, 0.9)';
          for (let k = 0; k < 5; k++) { const tt = (drops.t * 1.6 + k * 0.17) % 1; g.fillRect(ox + pp.x + so.px - 4 + k * 2, oy + pp.y + so.py - 10 + Math.round(tt * 9), 1, 2); } }
      }
      // the piece being placed: green where it fits, red where it does not
      if (ghost) {
        const spr = SP[view(ghost).spr], ok = fits(ghost), f = foot(ghost);
        g.fillStyle = ok ? 'rgba(107, 191, 80, 0.30)' : 'rgba(201, 46, 42, 0.32)';
        g.fillRect(ox + Math.round(f.x), oy + Math.round(f.y), f.w, f.h);
        g.globalAlpha = 0.9; g.drawImage(tinted(spr, ok ? 'rgba(120, 220, 90, 0.28)' : 'rgba(230, 60, 50, 0.38)'), ox + Math.round(ghost.x), oy + Math.round(ghost.y)); g.globalAlpha = 1;
        g.strokeStyle = ok ? '#bff59a' : '#ff8a80'; g.lineWidth = 1;
        g.strokeRect(ox + Math.round(f.x) + 0.5, oy + Math.round(f.y) + 0.5, f.w - 1, f.h - 1);
        if (!isTop(ghost) && ghost.from >= 0) {   // v0.154: a table being moved carries what stands on it
          const tb = placed[ghost.from], gt = { id: tb.id, r: ghost.r, x: Math.round(ghost.x), y: Math.round(ghost.y), u: tb.u };
          for (const q of placed) if (isTop(q) && q.on === tb.u) drawTop(q, gt, 0.9);
        }
      }
      // v0.158: painting guides: the cells (floor) or strips (wall), the one under the finger lit
      if (phase === 'paint') {
        g.fillStyle = 'rgba(255, 240, 196, 0.22)';
        if (paintKind === 'floor') { for (let c = 1; c < FC; c++) g.fillRect(ox + c * CELL, oy + WB, 1, RH - WB); for (let r = 1; r < FR; r++) g.fillRect(ox, oy + WB + r * CELL, RW, 1); }
        else for (let c = 1; c < WC; c++) g.fillRect(ox + c * CELL, oy, 1, WB);
        if (paintHover) {
          const i = paintHover.i, x = paintKind === 'floor' ? (i % FC) * CELL : i * CELL, y = paintKind === 'floor' ? WB + Math.floor(i / FC) * CELL : 0, h = paintKind === 'floor' ? CELL : WB;
          g.strokeStyle = '#fff0c4'; g.lineWidth = 1; g.strokeRect(ox + x + 0.5, oy + y + 0.5, CELL - 1, h - 1);
        }
      }
      // light: the room stays bright and even so it is comfortable to play (his wish); at night only a light blue touch + the fire
      g.save(); g.beginPath(); g.rect(ox, oy, RW, RH); g.clip();
      const night = Math.max(0, Math.min(1, (tod.darkAlpha || 0) / 0.72));
      const dark = 0.16 * night;
      if (lc.width !== vw || lc.height !== vh) { lc.width = vw; lc.height = vh; }
      lg.globalCompositeOperation = 'source-over'; lg.clearRect(0, 0, vw, vh);
      lg.fillStyle = `rgba(8, 10, 26, ${dark.toFixed(3)})`; lg.fillRect(0, 0, vw, vh);
      // v0.167 (his note: the round light of the fire and the arc of light around it look unprofessional): no hard circles any more.
      // A real fire lights the floor in front of it (a soft, wide, flattened pool that fades to nothing) and the inside of the fireplace;
      // it flickers in strength, not in size. Soft gradients, so there is no visible edge anywhere.
      const fl = 1 + 0.06 * Math.sin(time * 8.3) + 0.04 * Math.sin(time * 21.1) + 0.02 * Math.sin(time * 3.7);
      const Lx = ox + FIRE.x, Ly = oy + FIRE.y, Fy = oy + 84;   // Fy: the floor just in front of the hearth
      const pool = (ctx, x, y, r, sy, stops) => {   // a soft ellipse of light (sy < 1 = flattened on the floor)
        ctx.save(); ctx.translate(x, y); ctx.scale(1, sy);
        const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, r); for (const [o, c] of stops) gr.addColorStop(o, c);
        ctx.fillStyle = gr; ctx.fillRect(-r, -r, 2 * r, 2 * r); ctx.restore();
      };
      lg.globalCompositeOperation = 'destination-out';
      if (FIRE_ON && dark > 0.005) pool(lg, Lx, Fy, 120, 0.6, [[0, `rgba(0,0,0,${(0.85 * fl).toFixed(3)})`], [0.45, 'rgba(0,0,0,0.45)'], [1, 'rgba(0,0,0,0)']]);
      if (dark > 0.005) g.drawImage(lc, 0, 0);
      if (FIRE_ON) {
        g.globalCompositeOperation = 'lighter';
        const k = (0.55 + 0.45 * night) * fl;
        pool(g, Lx, Fy, 78, 0.45, [[0, `rgba(255, 150, 70, ${(0.16 * k).toFixed(3)})`], [0.5, `rgba(255, 130, 55, ${(0.06 * k).toFixed(3)})`], [1, 'rgba(255, 120, 50, 0)']]);
        pool(g, Lx, Ly + 2, 16, 1, [[0, `rgba(255, 170, 80, ${(0.18 * k).toFixed(3)})`], [1, 'rgba(255, 150, 60, 0)']]);   // inside the fireplace
        g.globalCompositeOperation = 'source-over';
      }
      g.restore();
      COOPROOM.dither(g, vw, vh, COOPROOM.ease(fade));
    }

    // ---- the furniture panel ----
    // v0.172 (his wish: arranged professionally, under clear titles, so the player finds his way by himself, and ready for the many
    // things still to come - vases, plants...): three SECTIONS on top, their CATEGORIES in the rail on the left, the items in a scrolling
    // grid (only what exists, no empty slots, no pages), and the detail card always in the same order: preview, name, chips, description,
    // main button (green, left) and second button (right). A category shows only when it has something: RUGS, PLANTS, DECOR, WALL DECOR,
    // LIGHTING, STORAGE, ROOMS and EXTERIOR are ready and appear with their first piece (a piece's category = CATALOG[id].cat).
    const SECTIONS = [
      { id: 'furnish', name: 'FURNISH', cats: [['all', 'ALL'], ['beds', 'BEDS'], ['seating', 'SEATING'], ['tables', 'TABLES'], ['electronics', 'ELECTRONICS'],
        ['rugs', 'RUGS'], ['plants', 'PLANTS'], ['plush', 'PLUSH TOYS'], ['decor', 'DECOR'], ['walldecor', 'WALL DECOR'], ['lighting', 'LIGHTING'], ['storage', 'STORAGE']] },
      { id: 'style', name: 'STYLE', cats: [['floor', 'FLOOR'], ['walls', 'WALLS'], ['trim', 'TRIM'], ['doors', 'DOORS']] },
      { id: 'house', name: 'HOUSE', cats: [['size', 'ROOM SIZE'], ['rooms', 'ROOMS'], ['exterior', 'EXTERIOR']] }];
    let sec = 'furnish', selT = null, selD = null;   // selT / selD: the trim and door picked in the panel (APPLY puts them on the room)
    const catSel = { furnish: 'all', style: 'floor', house: 'size' };
    // v0.174 (his wish): SETS - pieces of one style that make a set; a set is complete when the player HAS all its pieces (owns them;
    // he does not need to place them). No reward for now. Many sets will come: a new piece only needs its line in a set here.
    // Pieces: ['furn', CATALOG id] / ['floor', FLOORS id] / ['wall', WALLS id] / ['trim', TRIMS id] / ['door', DOORS id]. One piece = one set.
    // (Floors, walls, trims and doors are free for everyone for now, so they count as had; when the shop comes they will be bought.)
    const SETS = [
      { id: 'rustic', name: 'RUSTIC FARMHOUSE', desc: 'THE FARMHOUSE AS IT WAS BUILT: OLD BOARDS, DARK WOOD AND A WARM BRAIDED RUG.',
        items: [['floor', 'orig'], ['wall', 'orig'], ['trim', 'dark'], ['door', 'orig'], ['furn', 'rug_braided'], ['furn', 'bed'], ['furn', 'plush_bear'], ['furn', 'pot_b_oak'], ['furn', 'pot_s_oak']] },
      { id: 'pastel', name: 'SWEET PASTEL', desc: 'SOFT PINKS AND CREAM, LITTLE HEARTS AND A FLUFFY RUG. SWEET AND CUTE.',
        items: [['floor', 'pink'], ['wall', 'pink'], ['trim', 'white'], ['door', 'pink'], ['furn', 'rug_pink'], ['furn', 'plush_bunny'], ['furn', 'pot_b_pink'], ['furn', 'pot_s_pink']] },
      { id: 'garden', name: 'ROSE GARDEN', desc: 'CLIMBING ROSES, LIGHT OAK AND HERRINGBONE. THE GARDEN COMES INSIDE.',
        items: [['floor', 'herring'], ['wall', 'garden'], ['trim', 'light'], ['door', 'oak'], ['furn', 'rug_roses'], ['furn', 'pot_b_sage'], ['furn', 'pot_s_sage']] },
      { id: 'cottage', name: 'COUNTRY COTTAGE', desc: 'STONE FLOORS, ROSE WALLPAPER AND A RICH RED RUG. OLD COUNTRY CHARM.',
        items: [['floor', 'cobble'], ['wall', 'flowers'], ['trim', 'stone'], ['door', 'sage'], ['furn', 'rug_red'], ['furn', 'pot_b_terra'], ['furn', 'pot_s_terra']] },
      { id: 'seaside', name: 'SEASIDE', desc: 'CREAM TILES, BLUE PANELS AND A STRIPED RUNNER. FRESH LIKE THE SEA AIR.',
        items: [['floor', 'white'], ['wall', 'blue'], ['door', 'blue'], ['furn', 'rug_runner'], ['furn', 'pot_b_white'], ['furn', 'pot_s_white']] },
      { id: 'retro', name: 'RETRO LIVING', desc: 'A COMFY SOFA AND AN OLD TV ON ITS TABLE. EVENINGS AT HOME.',
        items: [['furn', 'sofa'], ['furn', 'tvstand'], ['furn', 'tv'], ['furn', 'pot_b_black'], ['furn', 'pot_s_black']] }];
    const SET_BY = {}; for (const q of SETS) SET_BY[q.id] = q;
    SECTIONS.push({ id: 'sets', name: 'SETS', cats: SETS.map((q) => [q.id, q.name]) }); catSel.sets = SETS[0].id;
    const selPiece = {};   // the piece picked in each set
    const hasPiece = (t, k) => t === 'furn' ? (own[k] || 0) > 0 : true;
    const setHave = (q) => q.items.filter(([t, k]) => hasPiece(t, k)).length;
    function setOf(t, k) { for (const q of SETS) if (q.items.some(([a, b]) => a === t && b === k)) return q; return null; }
    const setChip = (t, k) => { const q = setOf(t, k); return q ? [['SET: ' + q.name, false]] : []; };
    function pieceName(t, k) {
      return t === 'furn' ? CATALOG[k].name : t === 'floor' ? FLOORS[k].name : t === 'wall' ? WALLS[k].name : t === 'trim' ? TRIMS[k].name + ' TRIM' : DOORS[k].name;
    }
    function pieceDesc(t, k) {
      return t === 'furn' ? CATALOG[k].desc : t === 'floor' ? FLOORS[k].desc : t === 'wall' ? WALLS[k].desc
        : t === 'trim' ? 'THE ROOM FRAME AND THE BASEBOARD IN ' + TRIMS[k].name + '.' : 'THE BACK DOOR OF THE ROOM, WITH ITS FRAME.';
    }
    const pieceType = (t, k) => t === 'furn' ? (CATALOG[k].flat ? 'RUG' : 'FURNITURE') : t.toUpperCase();
    function catItems(c) {   // the items of a category ([] = the category stays hidden)
      if (SET_BY[c]) return SET_BY[c].items.map(([t, k]) => t + ':' + k);   // v0.174
      if (c === 'floor') return Object.keys(FLOORS);
      if (c === 'walls') return Object.keys(WALLS);
      if (c === 'trim') return ['auto'].concat(Object.keys(TRIMS));
      if (c === 'doors') return ['auto'].concat(Object.keys(DOORS));
      if (c === 'size') return ['size'];
      if (c === 'rooms' || c === 'exterior') return [];
      const o = IDS.filter((id) => (own[id] || 0) > 0);
      return c === 'all' ? o : o.filter((id) => CATALOG[id].cat === c);
    }
    const catsOf = (s) => SECTIONS.find((q) => q.id === s).cats.filter(([c]) => c === 'all' || catItems(c).length > 0);
    const isFurn = (c) => !['floor', 'walls', 'trim', 'doors', 'size', 'rooms', 'exterior'].includes(c);
    const trimKey = (k) => k === 'auto' ? trimAuto() : k;
    const doorKey = (k) => k === 'auto' ? doorAuto() : k;
    function icon(cv, id) {
      const spr = S()[view({ id, r: 0 }).spr];
      if (!spr) return;
      // v0.151 (his note): the whole piece shows in the slot - the canvas is the picture itself, the CSS fits it in the square
      cv.width = spr.width; cv.height = spr.height;
      const c = cv.getContext('2d'); c.imageSmoothingEnabled = false; c.clearRect(0, 0, cv.width, cv.height); c.drawImage(spr, 0, 0);
    }
    function tileIcon(cv, spr, ic) {   // a tile shown as a 2 x 2 repeat, so the player sees how it joins
      if (!spr) return;
      if (ic) { cv.width = ic.w; cv.height = ic.h; const c = cv.getContext('2d'); c.imageSmoothingEnabled = false; c.drawImage(spr, ic.x, ic.y, ic.w, ic.h, 0, 0, ic.w, ic.h); return; }   // v0.160: ORIGINAL
      cv.width = spr.width; cv.height = spr.height;
      const c = cv.getContext('2d'); c.imageSmoothingEnabled = false; c.clearRect(0, 0, cv.width, cv.height);
      for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) c.drawImage(spr, 0, 0, spr.width, spr.height, x * spr.width / 2, y * spr.height / 2, spr.width / 2, spr.height / 2);
    }
    function cropTo(cv, src, x, y, w, h) { cv.width = w; cv.height = h; const c = cv.getContext('2d'); c.imageSmoothingEnabled = false; c.clearRect(0, 0, w, h); if (src) c.drawImage(src, x, y, w, h, 0, 0, w, h); }
    const trimIcon = (cv, k) => cropTo(cv, trimShell(trimKey(k)), 0, 30, 44, 50);   // the room's left corner: side frame + baseboard
    function doorIcon(cv, k) { const d = doorPic(doorKey(k)) || S().house_door; if (d) cropTo(cv, d, 0, 0, d.width, d.height); }
    function catIcon(cv, c) {   // the small picture in front of a category's name
      if (c === 'all') { cv.width = 9; cv.height = 9; const g = cv.getContext('2d'); g.fillStyle = '#6b4125'; for (const [x, y] of [[0, 0], [5, 0], [0, 5], [5, 5]]) g.fillRect(x, y, 4, 4); return; }
      if (c === 'floor') return tileIcon(cv, S()[FLOORS[selF].spr], FLOORS[selF].icon);
      if (c === 'walls') return tileIcon(cv, S()[WALLS[selW].spr], WALLS[selW].icon);
      if (c === 'trim') return trimIcon(cv, trimSel);
      if (c === 'doors') return doorIcon(cv, doorSel);
      if (c === 'size') { const h = S().farmhouse; if (h) cropTo(cv, h, 0, 0, h.width, h.height); return; }
      if (SET_BY[c]) { const q = SET_BY[c], p = q.items.find(([t]) => t === 'furn') || q.items[0]; return pieceIcon(cv, p[0], p[1]); }   // v0.174
      const it = catItems(c)[0]; if (it) icon(cv, it);
    }
    function pieceIcon(cv, t, k) {   // v0.174: any piece's picture
      if (t === 'furn') icon(cv, k); else if (t === 'floor') tileIcon(cv, S()[FLOORS[k].spr], FLOORS[k].icon); else if (t === 'wall') tileIcon(cv, S()[WALLS[k].spr], WALLS[k].icon);
      else if (t === 'trim') trimIcon(cv, k); else doorIcon(cv, k);
    }
    function fitBig(src, sx, sy, sw, sh) {   // the preview: the picture as big as it fits, in whole pixels when it can grow
      const cv = document.getElementById('fp-big'), box = document.getElementById('fp-pv').getBoundingClientRect();
      sw = Math.max(1, Math.round(sw)); sh = Math.max(1, Math.round(sh));
      cv.width = sw; cv.height = sh;
      const c = cv.getContext('2d'); c.imageSmoothingEnabled = false; c.clearRect(0, 0, sw, sh); if (src) c.drawImage(src, sx, sy, sw, sh, 0, 0, sw, sh);
      const bw = Math.max(16, box.width - 18), bh = Math.max(16, box.height - 18);
      let k = Math.min(bw / sw, bh / sh); if (k >= 1) k = Math.floor(k);
      cv.style.width = Math.max(1, Math.round(sw * k)) + 'px'; cv.style.height = Math.max(1, Math.round(sh * k)) + 'px';
    }
    const fitCanvas = (cv) => fitBig(cv, 0, 0, cv.width, cv.height);
    function planCanvas() {   // ROOM SIZE: the room seen from above in the most space it can reach; dashed = what each button adds
      const MW = 299 + 2 * WSTEP * (WMAX - 1), MH = 168 + DSTEP * (DMAX - 1), P = 6;
      const cv = document.createElement('canvas'); cv.width = MW + 2 * P; cv.height = MH + 2 * P;
      const g = cv.getContext('2d');
      g.fillStyle = '#e2c793'; g.fillRect(P, P, MW, MH);
      g.fillStyle = '#cfae74'; for (let y = P + 2; y < P + MH; y += 6) for (let x = P + 2 + (((y - P - 2) / 6) % 2) * 3; x < P + MW; x += 6) g.fillRect(x, y, 2, 2);
      const x0 = P + (MW - RW) / 2;
      if (roomCv) g.drawImage(roomCv, x0, P); else { g.fillStyle = '#a8763f'; g.fillRect(x0, P, RW, RH); }
      const dash = (w, h, col) => { g.strokeStyle = col; g.lineWidth = 3; g.setLineDash([8, 5]); g.strokeRect(P + (MW - w) / 2 + 1.5, P + 1.5, w - 3, h - 3); g.setLineDash([]); };
      if (ld < DMAX) dash(RW, RH + DSTEP, '#4f7a2c');
      if (lw < WMAX) dash(RW + 2 * WSTEP, RH, '#c8901a');
      return cv;
    }
    function chips(list) {   // [text, lit]
      const el = document.getElementById('fp-stat'); el.innerHTML = '';
      for (const [t, on] of list) { const c = document.createElement('span'); c.className = 'fp-chip' + (on ? ' on' : ''); c.textContent = t; el.appendChild(c); }
    }
    function buttons(a, aOff, b, bOff) {   // b = null: one wide main button
      const bp = document.getElementById('fp-place'), bs = document.getElementById('fp-store');
      bp.textContent = a; bp.disabled = !!aOff;
      bs.style.display = b ? '' : 'none'; if (b) { bs.textContent = b; bs.disabled = !!bOff; }
    }
    function renderPanel() {
      ensurePots();   // v0.175
      const $ = (id) => document.getElementById(id);
      const mk = (tag, cls, fn) => { const b = document.createElement(tag); if (tag === 'button') b.type = 'button'; b.className = cls;
        if (fn) b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); AUDIO.unlock(); fn(); }); return b; };
      // the sections
      const secs = $('fp-secs'); secs.innerHTML = '';
      for (const q of SECTIONS) { const b = mk('button', 'fp-sec' + (q.id === sec ? ' on' : ''), () => { if (sec !== q.id) { sec = q.id; AUDIO.playFootstep('wood', false); renderPanel(); } }); b.textContent = q.name; secs.appendChild(b); }
      // the categories
      const cats = catsOf(sec); if (!cats.some(([c]) => c === catSel[sec])) catSel[sec] = cats[0][0];
      const cat = catSel[sec], items = catItems(cat), rail = $('fp-rail'); rail.innerHTML = '';
      for (const [c, name] of cats) {
        const b = mk('button', 'fp-cat' + (c === cat ? ' on' : ''), () => { if (catSel[sec] !== c) { catSel[sec] = c; renderPanel(); } });
        const cv = document.createElement('canvas'); catIcon(cv, c); b.appendChild(cv);
        const t = document.createElement('span'); t.textContent = name; b.appendChild(t);
        if (SET_BY[c]) { const n = document.createElement('b'), h = setHave(SET_BY[c]), m = SET_BY[c].items.length; n.textContent = h + '/' + m; if (h === m) n.className = 'done'; b.appendChild(n); }   // v0.174
        else if (c !== 'size') { const n = document.createElement('b'); n.textContent = catItems(c).length; b.appendChild(n); }
        rail.appendChild(b);
      }
      $('fp-count').textContent = sec === 'sets' ? 'SETS  ·  ' + SETS.filter((q) => setHave(q) === q.items.length).length + '/' + SETS.length + ' COMPLETE'
        : cats.find(([c]) => c === cat)[1] + (cat === 'size' ? '' : '  ·  ' + items.length);
      // the items
      const main = $('fp-main'); main.innerHTML = '';
      if (cat === 'size') {
        const pl = mk('div', 'fp-plan'); pl.appendChild(planCanvas());
        const lg = mk('div', 'fp-legend');
        lg.innerHTML = '<span><i style="border-color:#3a2213"></i>NOW</span>' + (lw < WMAX ? '<span><i style="border-color:#c8901a;border-top-style:dashed"></i>EXPAND WIDTH</span>' : '') +
          (ld < DMAX ? '<span><i style="border-color:#4f7a2c;border-top-style:dashed"></i>EXPAND DEPTH</span>' : '');
        pl.appendChild(lg); main.appendChild(pl);
      } else if (SET_BY[cat]) {   // v0.174: the set: its progress, its words, its pieces
        const q = SET_BY[cat], h = setHave(q), m = q.items.length;
        const hd = mk('div', 'fp-sethead');
        hd.innerHTML = '<span></span><div class="fp-bar"><i style="width:' + Math.round(h / m * 100) + '%"></i></div><b' + (h === m ? ' class="done"' : '') + '>' + (h === m ? 'COMPLETE ' : '') + h + '/' + m + '</b>';
        hd.firstChild.textContent = q.name; main.appendChild(hd);
        const ds = mk('div', 'fp-setdesc'); ds.textContent = q.desc; main.appendChild(ds);
        const grid = mk('div', 'fp-grid'); main.appendChild(grid);
        if (!items.includes(selPiece[cat])) selPiece[cat] = items[0];
        for (const [t, k] of q.items) {
          const key = t + ':' + k, have = hasPiece(t, k);
          const b = mk('button', 'fp-slot' + (key === selPiece[cat] ? ' sel' : '') + (have ? '' : ' miss'), () => { selPiece[cat] = key; renderPanel(); });
          const cv = document.createElement('canvas'); b.appendChild(cv); pieceIcon(cv, t, k);
          if (have) b.appendChild(mk('i', 'fp-tag'));
          grid.appendChild(b);
        }
      } else {
        const grid = mk('div', 'fp-grid'); main.appendChild(grid);
        let cur = cat === 'floor' ? selF : cat === 'walls' ? selW : cat === 'trim' ? (selT || trimSel) : cat === 'doors' ? (selD || doorSel) : sel;
        if (!items.includes(cur)) cur = items[0];
        if (cat === 'floor') selF = cur; else if (cat === 'walls') selW = cur; else if (cat === 'trim') selT = cur; else if (cat === 'doors') selD = cur; else if (cur) sel = cur;
        for (const id of items) {
          const b = mk('button', 'fp-slot' + (id === cur ? ' sel' : ''), () => {
            if (cat === 'floor') selF = id; else if (cat === 'walls') selW = id; else if (cat === 'trim') selT = id; else if (cat === 'doors') selD = id; else sel = id;
            renderPanel(); });
          const cv = document.createElement('canvas'); b.appendChild(cv);
          let used = false;
          if (cat === 'floor') { tileIcon(cv, S()[FLOORS[id].spr], FLOORS[id].icon); used = floorMap.includes(id); }
          else if (cat === 'walls') { tileIcon(cv, S()[WALLS[id].spr], WALLS[id].icon); used = wallMap.includes(id); }
          else if (cat === 'trim') { trimIcon(cv, id); used = trimSel === id; }
          else if (cat === 'doors') { doorIcon(cv, id); used = doorSel === id; }
          else { icon(cv, id); const n = inStore(id); used = n < (own[id] || 0);
            if (n > 0) { const s = mk('span', 'fp-badge'); s.textContent = n; b.appendChild(s); } }
          if (id === 'auto') { const s = mk('span', 'fp-auto'); s.textContent = 'AUTO'; b.appendChild(s); }
          if (used) b.appendChild(mk('i', 'fp-tag'));
          grid.appendChild(b);
        }
      }
      // the detail card
      if (SET_BY[cat]) {   // v0.174: the piece picked in the set; GO TO IT opens its own category with it picked
        const [t, k] = selPiece[cat].split(':'), have = hasPiece(t, k);
        if (t === 'trim' || t === 'door') {
          const pv = compose(t === 'trim' ? { trim: k, door: doorNow() } : { trim: trimNow(), door: k });
          if (pv) { if (t === 'trim') fitBig(pv, 0, 0, Math.min(RW, DOOR_POS.x - 6), Math.min(RH, 100)); else fitBig(pv, DOOR_POS.x - 16, 0, 74, Math.min(RH, 96)); }
        } else { const tc = document.createElement('canvas'); pieceIcon(tc, t, k); fitCanvas(tc); }
        $('fp-name').textContent = pieceName(t, k);
        chips([[have ? 'COLLECTED' : 'MISSING', have], [pieceType(t, k), false]]);
        $('fp-desc').textContent = pieceDesc(t, k);
        buttons('GO TO IT', !have, null);
        return;
      }
      if (cat === 'size') {
        const h = S().farmhouse; if (h) fitCanvas(h); else fitBig(null, 0, 0, 1, 1);
        $('fp-name').textContent = 'LIVING ROOM';
        chips([['WIDTH ' + lw + '/' + WMAX, lw >= WMAX], ['DEPTH ' + ld + '/' + DMAX, ld >= DMAX], [FC + ' X ' + FR + ' TILES', false]]);
        $('fp-desc').textContent = lw < WMAX || ld < DMAX ? 'THE HOUSE STAYS THE SAME OUTSIDE. WIDTH OPENS BOTH SIDES, DEPTH MOVES THE FRONT FORWARD.'
          : 'THE ROOM HAS ITS BIGGEST SIZE. NEW ROOMS WILL COME LATER.';
        buttons(lw < WMAX ? 'EXPAND WIDTH' : 'MAX WIDTH', lw >= WMAX, ld < DMAX ? 'EXPAND DEPTH' : 'MAX DEPTH', ld >= DMAX);
        return;
      }
      if (cat === 'floor' || cat === 'walls') {
        const T = cat === 'floor' ? FLOORS : WALLS, map = cat === 'floor' ? floorMap : wallMap, k = cat === 'floor' ? selF : selW, n = map.filter((t) => t === k).length;
        const tc = document.createElement('canvas'); tileIcon(tc, S()[T[k].spr], T[k].icon); fitCanvas(tc);
        $('fp-name').textContent = T[k].name;
        chips([[n > 0 ? 'IN THIS ROOM ' + n + '/' + map.length : 'NOT USED', n > 0]].concat(setChip(cat === 'floor' ? 'floor' : 'wall', k)));
        $('fp-desc').textContent = T[k].desc;
        buttons(cat === 'floor' ? 'PAINT TILES' : 'PAINT PANELS', false, 'PAINT ROOM', n === map.length);
        return;
      }
      if (cat === 'trim' || cat === 'doors') {
        const k = cat === 'trim' ? selT : selD, inUse = k === (cat === 'trim' ? trimSel : doorSel);
        const pv = compose(cat === 'trim' ? { trim: trimKey(k), door: doorNow() } : { trim: trimNow(), door: doorKey(k) });
        if (pv) { if (cat === 'trim') fitBig(pv, 0, 0, Math.min(RW, DOOR_POS.x - 6), Math.min(RH, 100)); else fitBig(pv, DOOR_POS.x - 16, 0, 74, Math.min(RH, 96)); }
        const nm = cat === 'trim' ? (k === 'auto' ? 'AUTO TRIM' : TRIMS[k].name + ' TRIM') : (k === 'auto' ? 'AUTO DOOR' : DOORS[k].name);
        $('fp-name').textContent = nm;
        chips([[inUse ? 'IN USE' : 'NOT USED', inUse]].concat(k === 'auto' ? [['NOW: ' + (cat === 'trim' ? TRIMS[trimAuto()].name : DOORS[doorAuto()].name), false]] : setChip(cat === 'trim' ? 'trim' : 'door', k)));
        $('fp-desc').textContent = cat === 'trim'
          ? (k === 'auto' ? 'THE ROOM FRAME AND THE BASEBOARD TAKE THE COLOUR THAT SUITS YOUR WALL, AND CHANGE WITH IT.' : 'THE ROOM FRAME AND THE BASEBOARD IN ' + TRIMS[k].name + '.')
          : (k === 'auto' ? 'THE BACK DOOR THAT SUITS YOUR WALL, CHANGING WITH IT.' : 'THE BACK DOOR OF THE ROOM, WITH ITS FRAME.');
        buttons(inUse ? 'IN USE' : 'APPLY', inUse, null);
        return;
      }
      const c = CATALOG[sel], have = c ? own[sel] || 0 : 0, n = c ? inStore(sel) : 0;
      if (c) { const tc = document.createElement('canvas'); icon(tc, sel); fitCanvas(tc); } else fitBig(null, 0, 0, 1, 1);
      $('fp-name').textContent = c ? c.name : 'NOTHING HERE YET';
      chips(c ? [['PLACED ' + (have - n), have - n > 0], ['STORED ' + n, false]].concat(setChip('furn', sel)).concat(c.flat ? [['WALKABLE', false]] : []).concat(c.pot ? [['GROWS PLANTS', false]] : []).concat(c.pot && !c.top && !c.both ? [['ON THE FLOOR', false]] : []).concat(c.both ? [[c.cat === 'plush' ? 'FLOOR, TABLE, BED, SOFA' : 'FLOOR OR TABLE', false]] : []).concat(c.rots ? [['ROTATES', false]] : c.top ? [['GOES ON A TABLE', false]] : c.surf ? [['HOLDS THINGS', false]] : []) : []);
      $('fp-desc').textContent = c ? c.desc : '';
      buttons(n > 0 ? 'PLACE' : 'MOVE', !c || have === 0, 'PUT AWAY', !c || n >= have);
    }
    function openPanel() {
      if (!on || phase !== 'free') return;
      if (!(own[sel] > 0)) sel = IDS.find((id) => own[id] > 0) || IDS[0];
      selT = null; selD = null;
      document.getElementById('furn-panel').classList.add('show'); document.body.classList.add('fp-open');
      renderPanel();   // after showing it: the preview needs the size of its box
      const s = st(); s.moving = false;
    }
    function closePanel() { document.getElementById('furn-panel').classList.remove('show'); document.body.classList.remove('fp-open'); }
    const panelOpen = () => document.getElementById('furn-panel').classList.contains('show');
    function init() {
      const $ = (id) => document.getElementById(id);
      const tap = (id, fn) => $(id).addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); AUDIO.unlock(); fn(); });
      tap('fp-close', closePanel);
      $('furn-panel').addEventListener('pointerdown', (e) => { if (e.target.id === 'furn-panel') closePanel(); });
      tap('paint-done', endPaint);
      tap('seed-cancel', closeSeeds);   // v0.175
      tap('ex-save', () => closeExt(true)); tap('ex-cancel', () => closeExt(false)); tap('ex-close', () => closeExt(false));   // v0.180
      document.getElementById('ext-panel').addEventListener('pointerdown', (e) => { if (e.target.id === 'ext-panel') { e.preventDefault(); closeExt(false); } });
      tap('paint-fill', () => fillAll(paintKind));
      const po = $('paint-overlay'); let down = false;
      const roomPt = (e) => { const r = document.getElementById('game-canvas').getBoundingClientRect(), k = lastVW / Math.max(1, r.width);
        return { x: (e.clientX - r.left) * k + Math.round(camX), y: (e.clientY - r.top) * k + Math.round(camY) }; };
      po.addEventListener('pointerdown', (e) => { e.preventDefault(); down = true; po.setPointerCapture(e.pointerId); const p = roomPt(e); paintAt(p.x, p.y); });
      po.addEventListener('pointermove', (e) => { const p = roomPt(e); if (down) paintAt(p.x, p.y); else paintHover = cellAt(p.x, p.y); });
      for (const ev of ['pointerup', 'pointercancel']) po.addEventListener(ev, () => { down = false; });
      // v0.172: the two buttons of the detail card do what the open category needs
      tap('fp-place', () => {
        const c = catSel[sec];
        if (SET_BY[c]) {   // v0.174: GO TO IT
          const [t, k] = (selPiece[c] || '').split(':'); if (!t || !hasPiece(t, k)) return;
          if (t === 'furn') { sec = 'furnish'; catSel.furnish = CATALOG[k].cat; sel = k; }
          else { sec = 'style'; catSel.style = t === 'floor' ? 'floor' : t === 'wall' ? 'walls' : t === 'trim' ? 'trim' : 'doors';
            if (t === 'floor') selF = k; else if (t === 'wall') selW = k; else if (t === 'trim') selT = k; else selD = k; }
          AUDIO.playFootstep('wood', false); renderPanel(); return;
        }
        if (c === 'size') { if (lw < WMAX) { setSize(lw + 1, ld, true); AUDIO.playFootstep('wood', true); GAME.save(); GAME.showToast('THE ROOM IS WIDER NOW'); renderPanel(); } return; }
        if (c === 'floor' || c === 'walls') { startPaint(c === 'floor' ? 'floor' : 'wall'); return; }
        if (c === 'trim') { const k = selT || trimSel; if (k !== trimSel) { trimSel = k; roomDirty = true; AUDIO.playFootstep('wood', false); GAME.save(); renderPanel(); } return; }
        if (c === 'doors') { const k = selD || doorSel; if (k !== doorSel) { doorSel = k; roomDirty = true; AUDIO.playFootstep('wood', false); GAME.save(); renderPanel(); } return; }
        const n = inStore(sel); if (n > 0) startPlace(sel, -1); else { const i = placed.findIndex((p) => p.id === sel); if (i >= 0) startPlace(sel, i); } });
      tap('fp-store', () => {
        const c = catSel[sec];
        if (c === 'size') { if (ld < DMAX) { setSize(lw, ld + 1, true); AUDIO.playFootstep('wood', true); GAME.save(); GAME.showToast('THE ROOM IS DEEPER NOW'); renderPanel(); } return; }
        if (c === 'floor' || c === 'walls') { fillAll(c === 'floor' ? 'floor' : 'wall'); renderPanel(); return; }
        if (c === 'trim' || c === 'doors') return;
        store(sel); });
      tap('place-ok', () => endPlace(true));
      tap('place-rot', rotate);   // v0.151
      // v0.150: the arrows move the piece one pixel per tap; held, it keeps moving (slow, then faster)
      document.querySelectorAll('.pb-a').forEach((b) => {
        const [dx, dy] = b.dataset.d.split(',').map(Number); let tm = null, n = 0;
        const step = () => { if (ghost) { ghost.rx = ghost.x + dx; ghost.ry = ghost.y + dy; ghost.snap = false; } };   // v0.153: arrows = exact pixels, no sticking
        const stop = () => { if (tm) clearTimeout(tm); tm = null; };
        const rep = () => { step(); n++; tm = setTimeout(rep, n < 6 ? 110 : 40); };
        b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); AUDIO.unlock(); stop(); n = 0; step(); tm = setTimeout(rep, 320); });
        for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, stop);
      });
      tap('place-cancel', () => endPlace(false));
      // drag the piece with the finger (anywhere on the screen moves it by the same amount)
      const ov = $('place-overlay'); let last = null;
      ov.addEventListener('pointerdown', (e) => { e.preventDefault(); last = { x: e.clientX, y: e.clientY }; ov.setPointerCapture(e.pointerId); });
      ov.addEventListener('pointermove', (e) => {
        if (!last || !ghost) return;
        const r = document.getElementById('game-canvas').getBoundingClientRect(), k = lastVW / Math.max(1, r.width);
        if (!ghost.snap) { ghost.rx = ghost.x; ghost.ry = ghost.y; ghost.snap = true; }
        ghost.rx += (e.clientX - last.x) * k; ghost.ry += (e.clientY - last.y) * k; last = { x: e.clientX, y: e.clientY };
      });
      const up = () => { last = null; if (ghost) { ghost.rx = ghost.x; ghost.ry = ghost.y; } };   // v0.153: let go = it stays where it shows
      ov.addEventListener('pointerup', up); ov.addEventListener('pointercancel', up);
    }

    // v0.180: which pixel of the house picture (outside) is which part: red channel = part x 30 (1 roof, 2 walls, 3 trim, 4 door,
    // 5 chimney, 6 foundation, 7 never changed, 8 the air around the roof); tools/house_exterior_parts.py + tools/house_roof_layers.py
    // v0.185: on his phone the map PICTURE never loaded ("HOUSE STYLES COULD NOT LOAD (MAP)"), so it is now plain text read directly:
    // runs over the 287x244 pixels, row by row: <part digit><run length in base 36>, separated by dots (tools/house_parts_rle.py)
    const HOUSE_PARTS_W = 287, HOUSE_PARTS_H = 244;
    const HOUSE_PARTS_RLE = "03s.8e.07k.8g.07i.85.18.85.07g.86.18.86.07e.85.1c.85.07c.86.1c.86.07a.85.1g.85.079.85.1g.86.077.85.1j.85.075.85.1k.86.072.86.1n.85.01n.5u.04j.86.1o.86.01l.5w.04h.86.1r.85.01j.5y.04f.86.1s.86.01i.5y.04e.86.1u.86.01h.5y.04d.85.1x.86.01g.5y.04c.86.1y.86.01f.5y.04b.85.112.85.01e.5y.04a.86.112.86.01d.5y.049.85.116.85.01c.5y.048.86.116.86.01b.5y.047.85.11a.85.01a.5y.046.86.11a.86.019.5y.045.85.11e.85.018.5y.044.86.11e.86.017.5y.043.85.11i.85.016.5y.042.86.11i.86.015.5y.041.85.11m.85.014.5y.81.01b.82u.11m.816.03.5y.8o.0n.82t.11q.817.5y.8p.0l.82u.11q.817.5y.8q.0j.82t.11u.815.5y.8r.0h.82u.11u.814.5z.11.8r.0f.85.15m.511.1o.85.0d.86.15s.5q.1t.85.0c.85.15u.5r.1t.85.0b.85.15u.5r.1t.85.0b.85.15u.5r.1u.85.0a.85.15u.5s.1t.85.0a.85.15u.5s.1s.85.0b.85.15u.5s.1s.85.0b.85.15u.5o.11.52.1u.85.0b.85.15t.5s.1r.86.0d.85.15s.5s.1r.85.0e.85.15s.5s.1r.85.0e.85.15s.5s.1r.85.0e.85.13n.21.124.5s.1r.85.0e.85.13m.23.123.5s.1r.85.0d.85.13m.25.122.5s.1r.86.0b.85.13m.27.121.5s.1t.85.0a.85.13l.29.11z.5t.1s.85.0b.85.13k.2b.11z.5r.1t.85.0b.85.13k.2c.11x.5t.1s.85.0b.85.13j.2d.11y.5s.1s.85.0b.85.13i.2f.11x.5s.1s.85.0b.85.13h.2h.11w.5s.1s.85.0b.85.13g.2j.11v.5s.1s.85.0b.85.13f.2l.11u.5s.1s.85.0b.85.139.3w.11p.5s.1s.85.0b.85.139.34.71.31.71.31.71.3j.71.33.11p.5s.1s.85.0b.85.139.3w.11p.5r.1t.85.0b.85.139.31.72.31.71.3p.71.31.11p.5r.1u.85.0a.85.139.32.71.3t.11p.52.13.55.11.56.12.51.13.53.1u.85.0a.85.13a.71.3u.71.21.11s.52.12.51.11c.85.08.85.13b.3w.22.139.85.07.85.13a.21.3w.23.138.85.07.85.139.22.38.76.34.76.38.23.138.85.07.85.138.23.36.78.34.78.36.24.137.85.07.85.137.24.36.78.34.78.36.25.136.85.07.85.136.25.36.78.34.78.36.26.135.85.07.85.135.26.31.71.34.78.34.78.36.27.134.85.06.85.135.27.36.78.34.78.36.28.134.85.04.85.136.27.37.77.34.78.36.29.134.85.03.85.135.28.36.78.34.78.36.2a.133.85.03.85.134.29.36.78.34.78.36.2b.132.85.03.85.133.2a.3w.2c.131.85.03.85.132.2b.3u.71.31.2d.130.85.03.85.131.2c.3w.2e.12z.85.03.85.130.2d.3w.2f.12y.85.03.85.12z.2e.36.78.34.78.36.2f.12y.85.03.85.12y.2f.37.77.34.77.37.2g.12x.85.03.85.12x.2g.36.78.34.78.36.2h.12w.85.02.86.12w.2h.36.78.34.78.36.2i.12v.86.01.84.12y.2h.36.78.34.78.36.2j.12w.89.12x.2i.36.78.34.78.36.2k.12v.89.12w.2j.36.78.34.78.36.2l.12u.89.12v.2k.37.77.34.78.36.2m.12t.89.12u.2l.3o.71.37.2n.12s.89.12t.2m.3w.2o.12r.89.12s.2n.3w.2p.12q.89.12r.2o.3w.2q.12p.89.12q.2p.32.71.3r.71.31.2r.12o.89.12p.2q.3w.2r.12o.89.12p.22e.12n.89.12o.22g.12m.89.12n.22i.12l.89.12m.22k.12k.89.12l.22m.12j.89.12k.22o.12j.86.17u.85.17u.85.17u.85.17u.85.17u.85.17u.85.17u.85.17u.85.17u.85.17u.85.17u.87.17r.88.17q.89.226.13g.224.84.02.83.226.13g.224.83.04.84.224.13g.222.84.06.83.25.3c.21n.13g.21l.3d.24.83.08.88.3b.21n.13g.21l.3c.87.0h.3b.21n.13g.21l.3c.0o.3b.21n.13g.21l.3c.0o.3b.21n.13g.21l.3c.0o.3b.21n.13g.21l.3c.0o.3b.21n.13g.21l.3c.0o.3b.21n.12.33b.13.21l.3c.0o.3b.21p.33b.21o.3c.0o.3b.21p.33b.21o.3c.0o.3b.2a.317.28.33b.28.317.29.3c.0o.3b.2a.317.28.33b.28.317.29.3c.0o.3b.2a.317.28.33b.28.317.29.3c.0o.3b.2a.317.28.33b.28.317.29.3c.0o.3b.2a.317.28.33b.28.317.29.3c.0o.3b.2a.317.28.33b.28.317.29.3c.0o.3b.2a.317.29.3e.2h.31j.2g.3e.2a.317.29.3c.0o.3b.2a.317.29.3e.2h.31j.2g.3e.2a.317.29.3c.0o.3b.2a.317.29.3e.2h.31j.2g.3e.2a.317.29.3c.0o.3b.2a.317.29.3e.2h.31j.2g.3e.2a.317.29.3c.0o.3b.2a.3e.71.32.72.38.72.3e.29.3e.2h.31j.2g.3e.2a.3d.72.38.72.32.72.3e.29.3c.0o.3b.2a.38.7b.37.78.39.29.3e.2h.36.416.37.22.7d.21.3e.2a.38.78.37.7b.39.29.3c.0o.3b.2a.38.7c.36.78.39.29.3e.2h.36.416.37.27.74.25.3e.2a.38.79.36.7b.39.29.3c.0o.3b.2a.38.7c.36.78.39.29.3e.2h.36.416.37.27.74.25.3e.2a.38.79.36.7b.39.29.3c.0o.3b.2a.38.7c.35.79.39.29.3e.2h.36.416.37.22.73.21.79.21.3e.2a.38.79.36.7b.39.29.3c.0o.3b.2a.38.7c.35.79.39.29.3e.2h.36.416.37.22.7d.21.3e.2a.38.79.36.7b.39.29.3c.0o.3b.2a.38.7c.35.79.39.29.3e.2h.36.416.37.25.76.25.3e.2a.38.79.36.7b.39.29.3c.0o.3b.2a.38.7c.35.79.39.29.3e.2h.36.416.37.25.76.25.3e.2a.38.79.36.7b.39.29.3c.0o.3b.2a.38.7c.35.79.39.29.3e.2h.36.416.37.25.76.25.3e.2a.38.79.36.7b.39.29.3c.0o.3b.2a.38.7c.35.79.39.29.3e.2h.36.416.37.25.76.25.3e.2a.38.79.36.7b.39.29.3c.0o.3b.2a.38.7c.35.79.39.29.3e.2h.36.416.37.23.7c.21.3e.2a.38.79.36.7b.39.29.3c.0o.3b.2a.38.7c.35.79.39.29.3e.2h.36.416.37.23.7a.23.3e.2a.38.79.36.7b.39.29.3c.0o.3b.2a.38.7c.35.79.39.29.3e.2h.36.416.37.22.7c.22.3e.2a.38.79.36.7b.39.29.3c.0o.3b.2a.38.7c.35.79.39.29.3e.2h.36.416.37.22.7a.21.71.22.3e.2a.38.79.36.7b.39.29.3c.0o.3b.2a.3a.79.36.78.3a.29.3e.2h.36.416.37.23.7a.23.3e.2a.3a.77.36.79.3b.29.3c.0o.3b.2a.317.29.3e.2h.36.416.37.23.7a.23.3e.2a.3o.71.3i.29.3c.0o.3b.2a.317.29.3e.2h.36.416.37.23.7a.23.3e.2a.317.29.3c.0o.3b.2a.317.29.3e.2h.36.416.37.23.7a.23.3e.2a.317.29.3c.0o.3b.2a.3a.7a.35.78.3a.29.3e.2h.36.416.37.22.76.21.73.21.72.21.3e.2a.39.78.36.79.3b.29.3c.0o.3b.2a.39.7b.35.78.3a.29.3e.2h.36.416.37.22.76.21.73.21.72.21.3e.2a.39.78.36.7b.39.29.3c.0o.3b.2a.38.7c.35.79.39.29.3e.2h.36.416.37.22.76.21.76.21.3e.2a.38.79.36.7b.39.29.3c.0o.3b.2a.38.7c.35.79.39.29.3e.2h.36.416.37.23.77.21.72.23.3e.2a.38.79.36.7b.39.29.3c.0o.3b.2a.38.7c.31.71.33.79.39.29.3e.2h.36.416.37.22.7c.22.3e.2a.38.79.36.7b.39.29.3c.0o.3b.2a.38.7c.31.71.33.79.39.29.3e.2h.36.416.37.23.79.24.3e.2a.38.79.36.7b.39.29.3c.0o.3b.2a.38.7c.35.79.39.29.3e.2h.36.416.37.22.71.21.77.22.72.21.3e.2a.38.79.36.7b.39.29.3c.0o.3b.2a.38.7c.35.79.39.29.3e.2h.36.416.37.22.71.2a.72.21.3e.2a.38.79.36.7b.39.29.3c.0o.3b.2a.38.7c.35.79.39.29.3e.2h.36.416.37.24.72.21.78.21.3e.2a.38.79.36.7b.39.29.3c.0o.3b.2a.38.7c.35.79.39.29.3e.2h.36.416.37.2g.3e.2a.38.79.36.7b.39.29.3c.0o.3b.2a.38.7c.35.79.39.29.3e.2h.36.416.37.2g.3e.2a.38.79.36.7b.39.29.3c.0o.3b.2a.38.7c.35.79.39.29.3e.2h.36.411.72.43.37.2g.3e.2a.38.79.36.7b.39.29.3c.0o.3b.2a.38.7c.35.79.39.29.3e.2h.36.410.73.43.37.2g.3e.2a.38.79.36.7b.39.29.3c.0o.3b.2a.38.7c.35.79.39.29.3e.2h.36.4v.76.45.37.2g.3e.2a.38.79.36.7b.39.29.3c.0o.3b.2a.38.7b.36.79.39.29.3e.2h.36.4v.76.45.37.2g.3e.2a.38.79.36.7b.39.29.3c.0o.3b.2a.317.29.3e.2h.36.416.37.2g.3e.2a.317.29.3c.0o.3b.2a.317.29.3e.2h.36.416.37.2g.3e.2a.317.29.3c.0o.3b.2a.317.29.3e.2h.36.416.37.2g.3e.2a.317.29.3c.0o.3b.2a.317.29.3e.2h.36.4z.71.46.37.2g.3e.2a.317.29.3c.0o.3b.2a.317.29.3e.2h.36.4z.73.44.37.2g.3e.2a.317.29.3c.0o.3b.2a.317.29.3e.2h.36.4z.74.43.37.2g.3e.2a.317.29.3c.0o.3b.2a.317.29.3e.2h.36.416.37.2g.3e.2a.317.29.3c.0o.3b.2a.317.29.3e.2h.36.416.37.2g.3e.2a.317.29.3c.0o.3b.2a.317.29.3e.2h.36.416.37.2g.3e.2a.317.29.3c.0o.3b.2a.317.29.3e.2h.36.416.37.2g.3e.2a.317.29.3c.0o.3b.21q.3e.2h.36.416.37.2g.3e.21q.3c.0o.3b.21q.3e.2h.36.416.37.2g.3e.21q.3c.0o.3b.21q.3e.2h.36.416.37.2g.3e.21q.3c.0o.3b.21q.3e.2h.36.416.37.2g.3e.21q.3c.0o.3b.21q.3e.2h.36.416.37.2g.3e.21q.3c.0o.3b.21q.3e.2h.36.416.37.2g.3e.21q.3c.0o.3b.21q.3e.2h.36.416.37.2g.3e.21q.3c.0o.3b.21q.3e.2h.36.416.37.2g.3e.21q.3c.0o.3b.21q.3e.2h.36.416.37.2g.3e.21q.3c.0o.3b.21q.3e.2h.36.416.37.2g.3e.21q.3c.0o.3b.21q.3e.2h.36.416.37.2g.3e.21q.3c.0o.3b.21q.3e.2h.36.416.37.2g.3e.21q.3c.0o.3b.21q.3e.2h.36.416.37.2g.3e.21q.3c.0o.3b.21q.3e.2h.36.416.37.2g.3e.21q.3c.0o.3b.21q.3e.2h.36.416.37.2g.3e.21q.3c.0m.61.3c.21q.3e.2h.36.416.37.2g.3e.21q.3d.0l.61.3c.21q.3e.2h.36.416.37.2g.3e.21q.3d.0l.61.3c.21q.3e.2h.36.416.37.2g.3e.21q.3d.0l.61.3c.21q.3e.2h.36.416.37.2g.3e.21q.3d.0j.63.3c.61q.3e.6h.37.615.37.6g.3e.61q.3c.63.0h.64.3b.61q.3e.6h.37.615.37.6g.3e.61q.3b.64.0h.65.38.61s.3e.6j.32.61e.31.6g.3e.61s.38.65.0h.65.38.61s.3e.62g.3e.61s.38.65.0h.625.3e.62g.3e.625.0h.625.3e.62g.3e.625.0h.627.3b.62h.3c.627.0h.627.3b.62h.3c.627.0h.627.3c.62g.3c.627.0h.627.3c.62h.3b.627.0h.627.3c.62h.3b.627.0h.627.3c.62h.3b.627.0h.627.3a.62k.3a.627.0h.627.3a.62k.3a.627.0h.629.38.62l.37.629.0h.67i.0h.67i.0h.67i.0h.67i.0h.67i.0h.67i.0i.67g.0k.67e.02k.63g.04j.63g.04j.63g.04j.63g.04j.63g.04j.63g.04j.63g.04j.63g.04j.63g.04j.63g.04j.63g.04j.63g.04l.63c.04n.63c.05c.61y.061.61y.061.61y.061.61y.061.61y.062.61x.063.61u.066.61t.0j1";
    // v0.181: the material layers (each = the house picture of a Gemini variant, only inside its part's zone)
    const EXT_LAYER_B64 = {
      roof_slate: "@16:6",
      roof_shingles: "@16:7",
      roof_thatch: "@16:8",
      walls_walnut: "@16:9",
      walls_white: "@16:10",
      walls_fieldstone: "@16:11",
      walls_brick: "@16:12",
      door_sage: "@16:13",
      door_navy: "@16:14",
      door_oak: "@16:15",
      door_red: "@16:16",
    };
    // ---- v0.180/v0.181: the house OUTSIDE (his wish: "customise anything in it, professionally, so we change the house as we want, and beat
    // Stardew by far"). v0.180 recoloured each part by code - he refused it: "no robotic random colours, a change that looks NATURAL".
    // v0.181: each part has MATERIALS, each one DRAWN by Gemini (the same house_src.jpg with only that part changed, cut on the exact grid
    // of the house by tools/house_material_cut.py, and its part kept by tools/house_roof_layers.py). The part map (house_parts.png, red
    // = part x 30: 1 roof, 2 walls, 3 trim, 4 door, 5 chimney, 6 foundation, 7 never changed, 8 the air around the roof that a thick
    // roof may fill) says where each part is; a material = a layer drawn over the house after its part's zone is cleared.
    // A new material = its layer picture + one line in EXT_MATS. Parts with one material only do not show yet.
    const EXT_PARTS = [
      { id: 'roof', zone: [1, 8], name: 'ROOF', y0: 0, y1: 126 },
      { id: 'walls', zone: [2], name: 'WALLS', y0: 40, y1: 205 },
      { id: 'trim', zone: [3], name: 'TRIM', y0: 110, y1: 215 },
      { id: 'door', zone: [4], name: 'DOOR', y0: 125, y1: 205 },
      { id: 'chimney', zone: [5], name: 'CHIMNEY', y0: 0, y1: 70 },
      { id: 'base', zone: [6], name: 'FOUNDATION', y0: 185, y1: 244 }];
    const EXT_MATS = {
      roof: [{ id: 'orig', name: 'RED CLAY TILES', desc: 'THE ORIGINAL ROOF: WARM RED CLAY TILES.' },
        { id: 'slate', name: 'GREY SLATE', desc: 'COOL BLUE-GREY SLATE. SOLID AND CLASSIC.' },
        { id: 'shingles', name: 'CEDAR SHINGLES', desc: 'WOODEN SHINGLES, SILVERED BY THE SUN AND THE RAIN.' },
        { id: 'thatch', name: 'STRAW THATCH', desc: 'THICK GOLDEN STRAW, LIKE AN OLD COUNTRY COTTAGE.' }],
      walls: [{ id: 'orig', name: 'PINE BOARDS', desc: 'THE ORIGINAL WALLS: WARM BROWN WOODEN BOARDS.' },   // v0.182
        { id: 'walnut', name: 'DARK WALNUT', desc: 'DEEP DARK WOODEN BOARDS WITH A RICH GRAIN.' },
        { id: 'white', name: 'WHITE PAINTED BOARDS', desc: 'OLD WHITE PAINT, SOFTLY WORN BY THE YEARS.' },
        { id: 'fieldstone', name: 'FIELDSTONE', desc: 'ROUNDED COUNTRY STONES SET IN MORTAR.' },
        { id: 'brick', name: 'RED BRICK', desc: 'OLD RED BRICKS WITH LIGHT MORTAR LINES.' }],
      door: [{ id: 'orig', name: 'RUSTIC BROWN', desc: 'THE ORIGINAL DOOR: DARK BROWN WOODEN PLANKS.' },   // v0.184
        { id: 'sage', name: 'SAGE GREEN', desc: 'SOFT GREEN PAINT, A LITTLE WORN AT THE EDGES.' },
        { id: 'navy', name: 'NAVY BLUE', desc: 'DEEP DARK BLUE PAINT ON OLD PLANKS.' },
        { id: 'oak', name: 'LIGHT OAK', desc: 'NATURAL HONEY OAK WITH ITS GRAIN SHOWING.' },
        { id: 'red', name: 'BARN RED', desc: 'WARM DARK RED, LIKE AN OLD BARN DOOR.' }] };
    // v0.186: he removed the outside styling from the game ("I didn't understand anything; remove it until I think of something
    // professional; keep the inside as it is"). OFF = no STYLE HOUSE button and the house always shows its original look; the code,
    // the layers and the saves are kept for the day he decides (true = back as v0.185).
    const EXT_ENABLED = false;
    const EXT_STYLES = [];   // whole looks (a material for every part), when more parts have materials
    const extParts = () => EXT_PARTS.filter((p) => (EXT_MATS[p.id] || []).length > 1);   // (in the panel: extMats, the loaded ones)
    let extCur = {}, extDraft = null, extSlots = [null, null, null, null], extSec = 'parts', extPart = 'roof', extSlot = 0;
    let extLab = null, extApplied = null;
    const extImgs = {};   // the material layers, loaded once
    function extLoad() {
      if (!extLab) {   // v0.185: no picture, no canvas reading: the map is decoded from its text at once
        const lab = new Uint8Array(HOUSE_PARTS_W * HOUSE_PARTS_H); let p = 0;
        for (const t of HOUSE_PARTS_RLE.split('.')) { const v = +t[0], n = parseInt(t.slice(1), 36); lab.fill(v, p, p + n); p += n; }
        extLab = { w: HOUSE_PARTS_W, h: HOUSE_PARTS_H, lab, masks: {} };
      }
      for (const k in EXT_LAYER_B64) if (!extImgs[k]) { const im = new Image(); extImgs[k] = im; im.onerror = () => { im._bad = true; }; im.src = IMG(EXT_LAYER_B64[k]); }
    }
    // v0.183: a layer that cannot load no longer blocks everything (its material is just hidden)
    const extOk = (k) => !!(extImgs[k] && extImgs[k].complete && extImgs[k].naturalWidth);
    const extReady = () => !!extLab && Object.keys(EXT_LAYER_B64).every((k) => extImgs[k] && (extImgs[k]._bad || (extImgs[k].complete && extImgs[k].naturalWidth)));
    const extMats = (pid) => (EXT_MATS[pid] || []).filter((m) => m.id === 'orig' || extOk(pid + '_' + m.id));
    function extBase() { const SP = S(); if (!SP.farmhouse_base && SP.farmhouse) SP.farmhouse_base = SP.farmhouse; return SP.farmhouse_base || null; }
    function extMask(p) {   // a canvas, opaque where the part's zone is
      if (extLab.masks[p.id]) return extLab.masks[p.id];
      const cv = document.createElement('canvas'); cv.width = extLab.w; cv.height = extLab.h;
      const g = cv.getContext('2d'), im = g.createImageData(extLab.w, extLab.h), d = im.data;
      for (let i = 0; i < extLab.lab.length; i++) if (p.zone.includes(extLab.lab[i])) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 0; d[i * 4 + 3] = 255; }
      g.putImageData(im, 0, 0); return (extLab.masks[p.id] = cv);
    }
    function extRender(design) {   // the house picture with the design's materials (null = not ready yet)
      const src = extBase(); if (!src || !extReady()) return null;
      const cv = document.createElement('canvas'); cv.width = src.width; cv.height = src.height;
      const g = cv.getContext('2d'); g.drawImage(src, 0, 0);
      const use = EXT_PARTS.filter((p) => design && design[p.id] && design[p.id] !== 'orig' && extOk(p.id + '_' + design[p.id]));
      if (!use.length) return cv;
      // v0.185: the part's zone is cut out with a MASK (drawn once from the map) instead of reading the house's pixels back,
      // because some phones block or disturb reading a canvas (getImageData)
      g.globalCompositeOperation = 'destination-out';
      for (const p of use) g.drawImage(extMask(p), 0, 0);   // the part's zone cleared...
      g.globalCompositeOperation = 'source-over';
      for (const p of use) g.drawImage(extImgs[p.id + '_' + design[p.id]], 0, 0);      // ...and its material drawn
      return cv;
    }
    function extApplyWorld() {   // the house in the world takes the saved design
      const use = EXT_ENABLED ? extCur : {};   // v0.186
      const key = JSON.stringify(use); if (extApplied === key) return true;
      if (!EXT_ENABLED) { const src = extBase(); if (!src) return false; src._ext = key; S().farmhouse = src; extApplied = key; return true; }
      extLoad(); const src = extBase(); if (!src || !extReady()) return false;
      const cv = Object.keys(use).length ? extRender(use) : src; if (!cv) return false;
      cv._ext = key; S().farmhouse = cv; extApplied = key; return true;   // (_ext: the maps redraw the house)
    }
    function extKick() { if (!extApplyWorld()) setTimeout(extKick, 300); }   // (tried again until the pictures are loaded)
    extKick();
    const extValid = (q) => { const o = {}; if (q && typeof q === 'object') for (const p of EXT_PARTS) { const m = q[p.id]; if (m && m !== 'orig' && (EXT_MATS[p.id] || []).some((x) => x.id === m)) o[p.id] = m; } return o; };
    // the STYLE HOUSE panel: PARTS (the materials of each part), READY STYLES and MY DESIGNS (when more parts have materials).
    // Everything shows at once on the house in the preview; SAVE puts it on the house, CANCEL not.
    const extOpen = () => document.getElementById('ext-panel').classList.contains('show');
    function canStyle(st0) { return EXT_ENABLED && !on && phase === 'off' && extParts().length > 0 && canEnter(st0); }
    // v0.183: on his phone the button did nothing (it returned silently while the pictures were not ready). Now it waits for them
    // (ONE MOMENT...), and any error shows its reason on screen instead of nothing.
    let extWait = 0;
    function openExt(retry) {
      if (extOpen()) return;
      extLoad();
      if (!extBase() || !extReady()) {
        if (!retry) { extWait = 0; GAME.showToast('ONE MOMENT...'); }
        if (++extWait < 40) setTimeout(() => { if (canStyle(st())) openExt(true); }, 150);
        else GAME.showToast('HOUSE STYLES COULD NOT LOAD (' + (!extBase() ? 'HOUSE' : !extLab ? 'MAP' : 'PICTURES') + ')');
        return;
      }
      try {
        extDraft = Object.assign({}, extCur); if (!extParts().some((p) => p.id === extPart)) extPart = extParts()[0].id;
        document.getElementById('ext-panel').classList.add('show'); document.body.classList.add('fp-open');
        renderExt();
        const s = st(); s.moving = false;
      } catch (e) {
        document.getElementById('ext-panel').classList.remove('show'); document.body.classList.remove('fp-open'); extDraft = null;
        GAME.showToast('STYLE ERROR: ' + String(e && e.message || e).slice(0, 70).toUpperCase());
      }
    }
    function closeExt(save) {
      if (save && extDraft) { extCur = extValid(extDraft); extApplied = null; extApplyWorld(); GAME.save(); AUDIO.playFootstep('wood', true); GAME.showToast('YOUR HOUSE HAS ITS NEW LOOK'); }
      extDraft = null; document.getElementById('ext-panel').classList.remove('show'); document.body.classList.remove('fp-open');
    }
    function extFit(src) {   // the preview: the house in the draft, as big as it fits
      const cv = document.getElementById('ex-big'), box = document.getElementById('ex-pv').getBoundingClientRect();
      if (!src) { cv.width = 1; cv.height = 1; return; }
      cv.width = src.width; cv.height = src.height; const c = cv.getContext('2d'); c.imageSmoothingEnabled = false; c.clearRect(0, 0, cv.width, cv.height); c.drawImage(src, 0, 0);
      let k = Math.min((box.width - 14) / src.width, (box.height - 14) / src.height); if (k >= 1) k = Math.floor(k);
      cv.style.width = Math.max(1, Math.round(src.width * k)) + 'px'; cv.style.height = Math.max(1, Math.round(src.height * k)) + 'px';
    }
    function renderExt() {
      const $ = (id) => document.getElementById(id);
      const mk = (tag, cls, fn) => { const b = document.createElement(tag); if (tag === 'button') b.type = 'button'; b.className = cls;
        if (fn) b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); AUDIO.unlock(); fn(); }); return b; };
      const many = extParts().length > 1, sections = [['parts', 'PARTS']].concat(EXT_STYLES.length ? [['styles', 'READY STYLES']] : []).concat(many ? [['mine', 'MY DESIGNS']] : []);
      if (!sections.some(([id]) => id === extSec)) extSec = 'parts';
      const secs = $('ex-secs'); secs.innerHTML = '';
      for (const [id, name] of sections) {
        const b = mk('button', 'fp-sec' + (id === extSec ? ' on' : ''), () => { if (extSec !== id) { extSec = id; AUDIO.playFootstep('wood', false); renderExt(); } }); b.textContent = name; secs.appendChild(b);
      }
      const rail = $('ex-rail'), main = $('ex-main'); rail.innerHTML = ''; main.innerHTML = '';
      rail.style.display = extSec === 'parts' ? '' : 'none';
      if (extSec === 'parts') {
        const P = EXT_PARTS.find((q) => q.id === extPart), mats = extMats(extPart), cur = mats.some((m) => m.id === extDraft[extPart]) ? extDraft[extPart] : 'orig';
        for (const q of extParts()) {
          const b = mk('button', 'fp-cat' + (q.id === extPart ? ' on' : ''), () => { extPart = q.id; renderExt(); });
          const t = document.createElement('span'); t.textContent = q.name; b.appendChild(t);
          const n = document.createElement('b'); n.textContent = extMats(q.id).length; b.appendChild(n); rail.appendChild(b);
        }
        const grid = mk('div', 'ex-cards'); main.appendChild(grid);
        for (const m of mats) {
          const b = mk('button', 'ex-card' + (m.id === cur ? ' sel' : ''), () => { if (m.id === 'orig') delete extDraft[extPart]; else extDraft[extPart] = m.id; renderExt(); });
          const full = extRender(Object.assign({}, extDraft, { [extPart]: m.id }));
          if (full) { const cv = document.createElement('canvas'); cv.width = full.width; cv.height = P.y1 - P.y0; cv.getContext('2d').drawImage(full, 0, -P.y0); b.appendChild(cv); }
          const t = document.createElement('span'); t.textContent = m.name; b.appendChild(t); grid.appendChild(b);
        }
        const M = mats.find((m) => m.id === cur);
        $('ex-title').textContent = 'STYLE YOUR HOUSE  ·  ' + P.name;
        $('ex-name').textContent = M.name;
        $('ex-stat').innerHTML = '<span class="fp-chip' + (cur === (extCur[extPart] || 'orig') ? ' on' : '') + '">' + (cur === (extCur[extPart] || 'orig') ? 'ON YOUR HOUSE' : 'NEW') + '</span>';
        $('ex-desc').textContent = M.desc;
      } else if (extSec === 'styles') {
        const grid = mk('div', 'ex-cards'); main.appendChild(grid);
        let same = -1;
        EXT_STYLES.forEach((q, i) => {
          const eq = JSON.stringify(extValid(q.d)) === JSON.stringify(extValid(extDraft)); if (eq) same = i;
          const b = mk('button', 'ex-card' + (eq ? ' sel' : ''), () => { extDraft = Object.assign({}, q.d); renderExt(); });
          const cv = extRender(q.d); if (cv) b.appendChild(cv);
          const t = document.createElement('span'); t.textContent = q.name; b.appendChild(t); grid.appendChild(b);
        });
        $('ex-title').textContent = 'STYLE YOUR HOUSE  ·  READY STYLES';
        $('ex-name').textContent = same >= 0 ? EXT_STYLES[same].name : 'YOUR OWN MIX';
        $('ex-stat').innerHTML = '<span class="fp-chip">' + EXT_STYLES.length + ' STYLES</span>';
        $('ex-desc').textContent = 'A WHOLE LOOK IN ONE TAP. YOU CAN STILL CHANGE ANY PART AFTER, IN PARTS.';
      } else {
        const grid = mk('div', 'ex-cards'); main.appendChild(grid);
        extSlots.forEach((q, i) => {
          const b = mk('div', 'ex-card slot' + (i === extSlot ? ' sel' : ''));
          b.addEventListener('click', () => { extSlot = i; renderExt(); });
          if (q) { const cv = extRender(q); if (cv) b.appendChild(cv); } else { const e = mk('div', 'ex-empty'); e.textContent = 'EMPTY'; b.appendChild(e); }
          const t = document.createElement('span'); t.textContent = 'DESIGN ' + (i + 1); b.appendChild(t);
          const row = mk('div', 'ex-mini');
          const keep = mk('button', 'fp-btn', () => { extSlots[i] = extValid(extDraft); extSlot = i; GAME.save(); GAME.showToast('DESIGN ' + (i + 1) + ' KEPT'); renderExt(); }); keep.textContent = 'KEEP';
          const load = mk('button', 'fp-btn', () => { if (extSlots[i]) { extDraft = Object.assign({}, extSlots[i]); extSlot = i; renderExt(); } }); load.textContent = 'USE'; load.disabled = !q;
          row.appendChild(keep); row.appendChild(load); b.appendChild(row); grid.appendChild(b);
        });
        $('ex-title').textContent = 'STYLE YOUR HOUSE  ·  MY DESIGNS';
        $('ex-name').textContent = 'DESIGN ' + (extSlot + 1);
        $('ex-stat').innerHTML = '<span class="fp-chip' + (extSlots[extSlot] ? ' on' : '') + '">' + (extSlots[extSlot] ? 'KEPT' : 'EMPTY') + '</span>';
        $('ex-desc').textContent = 'KEEP = SAVE THE LOOK YOU SEE IN THIS PLACE. USE = PUT A KEPT DESIGN BACK ON THE HOUSE.';
      }
      extFit(extRender(extDraft));
    }
    function serialize() { return { ext: extCur, exs: extSlots, inside: on && phase !== 'out', lw, ld, tv: 2, tr: trimSel, dr: doorSel, fl: floorMap.slice(), wl: wallMap.slice(), own: Object.assign({}, own), placed: placed.map((p) => Object.assign(isTop(p) ? { id: p.id, on: p.on, ox: p.ox } : { id: p.id, r: p.r || 0, x: p.x, y: p.y, u: p.u }, p.pl ? { pl: p.pl } : {})), spl: storedPl }; }   // v0.175: pl = the plant of a pot, spl = the plants of pots put away
    function restore(d) {
      if (!d) return;
      extCur = extValid(d.ext); extSlots = [0, 1, 2, 3].map((i) => Array.isArray(d.exs) && d.exs[i] ? extValid(d.exs[i]) : null); extApplied = null; extKick();   // v0.180
      // v0.170: the room size first (the maps and the furniture belong to it). v0.171: a v0.170 room (lv) grew to the LEFT only; it is
      // turned into the same width and depth with its old part moved back to the middle (conv = how many steps)
      const conv = !d.lw && d.lv > 1 ? Math.min(WMAX, d.lv) - 1 : 0, W = d.lw || d.lv || 1, D = d.ld || d.lv || 1;
      if (W !== lw || D !== ld) setSize(W, D, false);
      trimSel = TRIMS[d.tr] ? d.tr : 'auto';   // v0.162
      doorSel = DOORS[d.dr] ? d.dr : 'auto';   // v0.168
      const old = d.tv !== 2;   // v0.160: before ORIGINAL existed, 'wood' was the untouched default
      if (Array.isArray(d.fl) && d.fl.length === floorMap.length) floorMap = d.fl.map((t) => (old && t === 'wood') || !FLOORS[t] ? 'orig' : t);   // v0.157
      if (Array.isArray(d.wl) && d.wl.length === wallMap.length) wallMap = d.wl.map((t) => (old && t === 'wood') || !WALLS[t] ? 'orig' : t);
      roomDirty = true;
      if (d.own && typeof d.own === 'object') { own = Object.assign({}, OWN0); for (const id of IDS) if (isFinite(d.own[id])) own[id] = Math.max(0, Math.floor(d.own[id])); }   // v0.154: new pieces keep their start count
      if (Array.isArray(d.placed)) {
        const fl = d.placed.filter((p) => p && CATALOG[p.id] && !CATALOG[p.id].top && p.on == null && isFinite(p.x) && isFinite(p.y)).map((p) => Object.assign({ id: p.id, r: (p.r | 0) || 0, x: p.x, y: p.y, u: p.u | 0 }, validPl(p.pl) ? { pl: validPl(p.pl) } : {}));
        U = 1; for (const p of fl) U = Math.max(U, p.u + 1); for (const p of fl) if (!p.u) p.u = U++;
        const tp = d.placed.filter((p) => p && CATALOG[p.id] && (CATALOG[p.id].top || CATALOG[p.id].both) && p.on != null && isFinite(p.on) && isFinite(p.ox)).map((p) => Object.assign({ id: p.id, on: p.on, ox: p.ox }, validPl(p.pl) ? { pl: validPl(p.pl) } : {}));
        placed = fl.concat(tp);
      }
      storedPl = {}; if (d.spl && typeof d.spl === 'object') for (const id in d.spl) if (CATALOG[id] && Array.isArray(d.spl[id])) storedPl[id] = d.spl[id].map(validPl).filter(Boolean);   // v0.175
      growAll();
      if (conv) { const k = -3 * conv; floorMap = shiftCols(floorMap, FC, FC, FR, k); wallMap = shiftCols(wallMap, WC, WC, 1, k); for (const p of placed) if (!isTop(p)) p.x -= WSTEP * conv; roomDirty = true; }
      placed = placed.filter((p, i) => {   // v0.149: a piece saved where it no longer fits (older picture) goes back to the store
        if (isTop(p)) return true;
        const f = foot(p);
        if (f.y < WALL || f.y + f.h > FRONT || f.x < sideL() || f.x + f.w > sideR() || hit(f, HEARTH) || (!isFlat(p) && (hit(f, DOORWAY) || hit(f, BACKDOOR)))) return false;
        for (let j = 0; j < i; j++) if (!isTop(placed[j]) && sameLayer(p, placed[j]) && hit(f, foot(placed[j]))) return false;
        return true;
      });
      placed = placed.filter((p, i) => !isTop(p) || (tableOf(p.on) && view(tableOf(p.on)).surf && topFits(Object.assign({ from: i }, p))));   // v0.154
      if (d.inside) { const s = st(), o = doorOut(); s.x = o.x; s.y = o.y; enter(false); }
      if (on && !free(rx, ry)) { rx = DOOR_X; ry = 146; }   // v0.147
    }
    return { init, toggle, canEnter, enter, update, draw, openPanel, panelOpen, sleep, canSleep, serialize, restore, rotate,
      tendKind, tend, canStyle, openExt, extOpen, visible: () => on, active: () => phase !== 'off', phase: () => phase, worldFade: () => wfade, worldPos: () => doorOut() };
  })();

  /* v0.40: HAYSTACKS - loose traditional straw piles the player places anywhere on free grass. A pile grows through 6
     drawn stages as straw is added (no scaling of the pixel art) and shrinks back when straw is taken (the horse, later).
     Stage limits by amount (cap 100): 1-9 / 10-19 / 20-34 / 35-44 / 45-64 / 65-100 (stage 3 has the narrowest band because
     its picture is only a little bigger than stage 2). Stages 0-1 lie flat (walkable), from stage 2 the pile blocks.
     Straw comes from threshing later; until then the HAY+ button / H key is a TEST ONLY source (+5). */
  const HAY = (() => {
    const CAP = 100, LIMITS = [1, 10, 20, 35, 45, 65];
    const stacks = [];   // { x, y (ground at the pile base), amt, stage, bump, col }
    const stageOf = (amt) => { let k = -1; for (let i = 0; i < LIMITS.length; i++) if (amt >= LIMITS[i]) k = i; return k; };
    const spr = (k) => (PIXEL_ATLAS.sprites.hay || [])[k];
    const BW = [32, 19, 26, 33, 38, 52];   // body width at the base row, per stage (same as HAY_ANCH)
    const REACH = 30;

    function setCollider(s) {
      const k = s.stage, w = k >= 2 ? Math.round(BW[k] * 0.72) : 0;
      s.col.x = s.x - w / 2; s.col.y = s.y - 5; s.col.w = w; s.col.h = w ? 6 : 0;
    }
    function make(x, y, amt) {
      const s = { x, y, amt: 0, stage: -1, bump: 0, col: { x: 0, y: 0, w: 0, h: 0 } };
      WORLD_GEN.addCollider(s.col);
      stacks.push(s); setAmt(s, amt, true); return s;
    }
    function setAmt(s, amt, quiet) {
      s.amt = Math.max(0, Math.min(CAP, Math.round(amt)));
      const k = stageOf(s.amt), grew = k > s.stage;
      if (k !== s.stage) { s.stage = k; setCollider(s); }
      if (!quiet) { s.bump = 0.32; puff(s, grew ? 16 : 8); }
      if (s.amt <= 0) { s.col.w = s.col.h = 0; stacks.splice(stacks.indexOf(s), 1); }
    }
    function puff(s, n) {
      const sp = spr(Math.max(0, s.stage)), h = sp ? sp._ay : 8, w = sp ? sp._bw : 20;
      for (let i = 0; i < n / 4; i++) PARTICLES.spawnChaff(s.x + (Math.random() - 0.5) * w * 0.8, s.y - Math.random() * h * 0.9);
    }
    // a new pile goes on the ground in front of the farmer; its spot must hold the FULL pile later (52 x 12 base)
    function spotOk(x, y) {
      if (WORLD_GEN.isBlocked(x - 28, y - 9, 56, 12)) return false;
      for (const [dx, dy] of [[0, 0], [-26, -6], [26, -6], [-26, 2], [26, 2], [0, -8]]) {
        const sf = WORLD_GEN.getSurfaceType(x + dx, y + dy);
        if (sf !== CONFIG.SURF.GRASS && sf !== CONFIG.SURF.YARD) return false;   // v0.51: hay also goes on the yard earth
        if (FARMLAND.isOn(Math.floor((x + dx) / FARMLAND.CW), Math.floor((y + dy) / FARMLAND.CH))) return false;
        if (WHEAT.plotAt(x + dx, y + dy)) return false;
      }
      if (x > PEN.x0 - 30 && x < PEN.x1 + 30 && y > PEN.yBack - 10 && y < PEN.yFront + 16) return false;
      if (FARMHOUSE && Math.abs(x - FARMHOUSE.x) < 160 && y > FARMHOUSE.y - 80 && y < FARMHOUSE.y + 40) return false;   // keep the door yard free
      for (const o of stacks) if (Math.abs(o.x - x) < 60 && Math.abs(o.y - y) < 30) return false;
      const p = PLAYER.state;
      if (Math.abs(p.x - x) < 25 && Math.abs(p.y - y) < 10) return false;   // the full pile's collider must not land on the farmer
      return true;
    }
    function near() {
      const p = PLAYER.state; let best = null, bd = 1e9;
      for (const s of stacks) {
        const sp = spr(Math.max(0, s.stage)), hw = (sp ? sp._bw : 20) / 2;
        const dx = Math.max(0, Math.abs(p.x - s.x) - hw), dy = p.y - s.y, d = Math.hypot(dx, dy * 1.2);
        if (d < REACH && d < bd) { bd = d; best = s; }
      }
      return best;
    }
    // the farmer puts n straw down: on the pile he stands at, or a new pile in front of him
    function add(n) {
      const p = PLAYER.state;
      if (p.mounted) { GAME.showToast('GET OFF THE HORSE FIRST'); return false; }
      let s = near();
      if (s) {
        if (s.amt >= CAP) { GAME.showToast('THIS HAYSTACK IS FULL - START A NEW ONE'); return false; }
        const before = s.amt; setAmt(s, s.amt + n);
        AUDIO.playGrassRustle();
        GAME.showToast('HAYSTACK ' + s.amt + ' / ' + CAP + (s.amt - before < n ? ' (FULL)' : ''));
        return true;
      }
      const off = { right: [34, 0], left: [-34, 0], down: [0, 22], up: [0, -14] }[p.dir] || [0, 22];
      const x = Math.round(p.x + off[0]), y = Math.round(p.y + off[1]);
      if (!spotOk(x, y)) { GAME.showToast('NO ROOM FOR A HAYSTACK HERE'); return false; }
      s = make(x, y, Math.min(CAP, n)); s.bump = 0.32; puff(s, 16);
      AUDIO.playGrassRustle();
      GAME.showToast('NEW HAYSTACK ' + s.amt + ' / ' + CAP);
      return true;
    }
    // straw taken from a pile (the horse eating, later); returns how much was really taken
    function take(s, n) { const t = Math.min(n, s.amt); setAmt(s, s.amt - t); return t; }

    function update(dt) { for (const s of stacks) if (s.bump > 0) s.bump = Math.max(0, s.bump - dt); }
    function pushDraw(list, cx, cy, viewW, viewH) {
      for (const s of stacks) {
        if (s.x + 40 < cx || s.x - 40 > cx + viewW || s.y + 10 < cy || s.y - 70 > cy + viewH) continue;
        list.push({ type: 'hay', s, sortY: s.y });
      }
    }
    function draw(ctx, s, cx, cy, time) {
      const sp = spr(s.stage); if (!sp) return;
      const bump = s.bump > 0.16 ? -1 : 0;   // a 1 px hop when straw lands on it
      const x0 = Math.round(s.x - cx - sp._ax), y0 = Math.round(s.y - cy - sp._ay) + bump;
      // soft contact shadow under the body
      if (s.stage >= 1) {
        ctx.fillStyle = 'rgba(20, 30, 10, 0.22)';
        const w = sp._bw + 4, sx = Math.round(s.x - cx - w / 2), sy = Math.round(s.y - cy);
        ctx.fillRect(sx + 2, sy - 1, w - 4, 1); ctx.fillRect(sx, sy, w, 2); ctx.fillRect(sx + 3, sy + 2, w - 6, 1);
      }
      const p = PLAYER.state;
      const behind = s.stage >= 3 && p.y < s.y - 3 && p.y > s.y - sp._ay + 10 && Math.abs(p.x - s.x) < sp._bw / 2 + 4;
      if (behind) ctx.globalAlpha = 0.6;
      ctx.drawImage(sp, x0, y0);
      // straws on the crown swaying in the wind
      if (s.stage >= 1 && sp._tips) {
        ctx.fillStyle = '#e9c45c';
        sp._tips.forEach((t, i) => {
          const sw = Math.sin(time * 1.6 + i * 1.9 + s.x * 0.05);
          if (sw > 0.25) ctx.fillRect(x0 + t[0] + (sw > 0.7 ? 1 : 0), y0 + t[1] - 1, 1, 1);
        });
      }
      if (behind) ctx.globalAlpha = 1.0;
    }
    function serialize() { return stacks.map(s => [Math.round(s.x), Math.round(s.y), s.amt]); }
    function restore(arr) {
      if (!Array.isArray(arr)) return;
      for (const v of arr) {
        if (!Array.isArray(v) || !isFinite(v[0]) || !isFinite(v[1]) || !(v[2] > 0)) continue;
        if (WORLD_GEN.isBlocked(v[0] - 28, v[1] - 9, 56, 12)) continue;   // something was built there since
        make(v[0], v[1], Math.min(CAP, v[2]));
      }
    }
    // v0.42: the pile whose picture covers a point (ERASE tool), and removing a whole pile
    function at(x, y) {
      for (let k = stacks.length - 1; k >= 0; k--) {
        const s = stacks[k], sp = spr(Math.max(0, s.stage)); if (!sp) continue;
        if (x > s.x - sp._ax - 2 && x < s.x - sp._ax + sp.width + 2 && y > s.y - sp._ay - 2 && y < s.y - sp._ay + sp.height + 2) return s;
      }
      return null;
    }
    function remove(s) { s.col.w = s.col.h = 0; const k = stacks.indexOf(s); if (k >= 0) stacks.splice(k, 1); }
    return { add, take, near, at, remove, update, pushDraw, draw, serialize, restore, stacks, CAP, stageOf };
  })();

  const PLAYER = (() => {
    const state = {
      x: CONFIG.YARD.cx,
      y: CONFIG.YARD.cy,
      footW: 12,
      footH: 6,
      dir: 'down',
      moving: false,
      running: false,
      animTimer: 0,
      stepTimer: 0,
      dustTimer: 0,
      blinkCooldown: 3.4,
      blinkTimer: 0,
      // v0.14: riding
      mounted: false,
      mountPhase: 'none',   // 'none' | 'mounting' | 'dismounting'
      mountT: 0,
      jumpFromX: 0, jumpFromY: 0, jumpToX: 0, jumpToY: 0
    };

    // v0.61: 8-way facing. state.dir keeps its 4 values (doors, horse, hay, saving); state.diag is the diagonal picture on top of it.
    // Anything that sets state.dir directly (gate, coop, mounting...) drops the diagonal by itself.
    let _dir = state.dir;
    state.diag = null;
    Object.defineProperty(state, 'dir', { enumerable: true, get: () => _dir, set: (v) => { _dir = v; state.diag = null; } });
    const WAY8 = ['right', 'up_right', 'up', 'up_left', 'left', 'down_left', 'down', 'down_right'];
    let offDiagT = 0;
    function face(vx, vy, dt) {
      const straight = Math.abs(vx) > Math.abs(vy) * 1.05 ? (vx > 0 ? 'right' : 'left') : (vy > 0 ? 'down' : 'up');
      if (state.mounted) { state.dir = straight; return; }
      const a = (Math.atan2(-vy, vx) * 180 / Math.PI + 360) % 360;
      const cur = WAY8.indexOf(state.diag || state.dir);
      const off = Math.abs(((a - cur * 45) % 360 + 540) % 360 - 180);
      let w = WAY8[off <= 28.5 ? cur : Math.round(a / 45) % 8];      // 6 degrees of hold past the sector's edge: no flicker
      // the two keys of a diagonal are never let go on the same frame: hold it a moment so he stops facing the diagonal
      if (state.diag && w !== state.diag && state.diag.includes(w)) { offDiagT += dt; if (offDiagT < 0.07) w = state.diag; }
      else offDiagT = 0;
      if (w.includes('_') && PIXEL_ATLAS.sprites[`farmer_${w}_walk8`]) { state.dir = w.split('_')[0]; state.diag = w; }
      else state.dir = w.includes('_') ? straight : w;
    }

    function trySlideMove(dx, dy) {
      const hw = state.footW * 0.5;
      const hh = state.footH * 0.5;
      const lim = WADE.LIM[state.mounted ? 'horse' : 'farmer'];   // v0.46: shallow water is walkable

      if (!WORLD_GEN.isBlocked(state.x + dx - hw, state.y + dy - hh, state.footW, state.footH, lim)) {
        state.x += dx;
        state.y += dy;
        return;
      }

      let moved = false;
      if (Math.abs(dx) > 0.001 && !WORLD_GEN.isBlocked(state.x + dx - hw, state.y - hh, state.footW, state.footH, lim)) {
        state.x += dx;
        moved = true;
      }
      if (Math.abs(dy) > 0.001 && !WORLD_GEN.isBlocked(state.x - hw, state.y + dy - hh, state.footW, state.footH, lim)) {
        state.y += dy;
        moved = true;
      }
      if (moved) return;

      // Curved riverbank tangent glide assist
      const step = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      const offsets = [0.55, -0.55, 1.05, -1.05];
      for (let i = 0; i < offsets.length; i++) {
        const a = ang + offsets[i];
        const nx = state.x + Math.cos(a) * step * 0.75;
        const ny = state.y + Math.sin(a) * step * 0.75;
        if (!WORLD_GEN.isBlocked(nx - hw, ny - hh, state.footW, state.footH, lim)) {
          state.x = nx;
          state.y = ny;
          return;
        }
      }
    }

    function updateBlink(dt) {
      if (state.blinkTimer > 0) {
        state.blinkTimer -= dt;
      } else {
        state.blinkCooldown -= dt;
        if (state.blinkCooldown <= 0) {
          state.blinkTimer = 0.14;
          state.blinkCooldown = 2.6 + Math.random() * 3.4;
        }
      }
    }

    // v0.139: a real horse never snaps round: its heading turns at a limited rate (it walks an arc, a wider one at a gallop), it
    // slows down in a sharp turn and picks up speed over its first steps; the picture = the nearest of its drawn views (held a
    // little past the middle, so it never flickers). Turning through the diagonals is the turning animation.
    const VIEW_ANG = { right: 0, down_right: -45, down: -90, down_left: -135, left: 180, up: 90 };
    const angDist = (a, b) => Math.abs(((a - b) % 360 + 540) % 360 - 180);
    function horseView() { return (HORSE.view && HORSE.viewOf === HORSE.facing) ? HORSE.view : HORSE.facing; }
    function horseViews() {
      const S = PIXEL_ATLAS.sprites, v = ['right', 'left'];
      if ((S.horse_front_idle12 && S.rider_front_idle12) || (S.horse_fr_walk14 && S.seat_farmer_front)) v.push('down');
      if (S.horse_back_idle12 && S.rider_back_idle12) v.push('up');
      if ((S.rider_dr_walk28 && S.horse_dr_idle12) || (S.horse_fdr_walk14 && S.seat_farmer_fdiag)) v.push('down_right');   // v0.141: two layers
      if ((S.rider_dl_walk28 && S.horse_dl_idle12) || (S.horse_fdl_walk14 && S.seat_farmer_fdiag)) v.push('down_left');
      return v;
    }
    function steerHorse(vx, vy, dt) {
      const want = Math.atan2(-vy, vx) * 180 / Math.PI, now = horseView();
      if (HORSE.head == null || HORSE.headOf !== now) HORSE.head = VIEW_ANG[now] ?? 0;
      const d = ((want - HORSE.head) % 360 + 540) % 360 - 180;
      const rate = (state.running ? 170 : 240) * (HORSE.acc < 0.5 ? 1.5 : 1);   // deg/s; from a stop it turns round faster
      HORSE.head = (((HORSE.head + Math.max(-rate * dt, Math.min(rate * dt, d))) % 360) + 540) % 360 - 180;
      const views = horseViews(); let best = views[0], bd = 999;
      for (const v of views) { const dd = angDist(HORSE.head, VIEW_ANG[v]); if (dd < bd) { bd = dd; best = v; } }
      if (views.includes(now) && angDist(HORSE.head, VIEW_ANG[now]) < bd + 12) best = now;
      const facing = best === 'down_right' ? 'right' : (best === 'down_left' ? 'left' : best);
      HORSE.facing = facing; if (facing === 'right' || facing === 'left') HORSE.side = facing;
      HORSE.view = best; HORSE.viewOf = facing; HORSE.headOf = best;
      state.dir = facing;
      HORSE.acc = Math.min(1, HORSE.acc + dt / 0.45);
      const turnSlow = Math.max(0.4, Math.cos(Math.min(Math.abs(d), 180) * Math.PI / 360));
      const r = HORSE.head * Math.PI / 180;
      return { mx: Math.cos(r), my: -Math.sin(r), k: (0.5 + 0.5 * HORSE.acc) * turnSlow };
    }

    function update(dt) {
      updateBlink(dt);

      // v0.14: mount / dismount jump is driven by RIDE.update - no free movement meanwhile
      if (state.mountPhase !== 'none') { state.moving = false; state.running = false; return; }

      // v0.46: never stay stuck (e.g. left in deep water or inside a collider) - step to the nearest free spot
      {
        const w = WADE.LIM[state.mounted ? 'horse' : 'farmer'];
        if (WORLD_GEN.isBlocked(state.x - state.footW / 2, state.y - state.footH / 2, state.footW, state.footH, w)) {
          const r = WADE.rescue(state.x, state.y, state.footW, state.footH, w);
          if (r) { state.x = r[0]; state.y = r[1]; PARTICLES.spawnDust(state.x, state.y + 1, WORLD_GEN.getSurfaceAudioName(state.x, state.y)); }
        }
      }

      const { vx, vy, sprint } = INPUT.getMoveVector();
      const mag = Math.hypot(vx, vy);
      state.moving = mag > 0.05;
      state.running = state.moving && sprint && (state.mounted || !BASKET.inHand());   // v0.89: nobody runs with eggs

      if (state.moving) {
        face(vx, vy, dt);

        let mvx = vx, mvy = vy, hk = 1;
        if (state.mounted) { const sh = steerHorse(vx, vy, dt); mvx = sh.mx; mvy = sh.my; hk = sh.k; }   // v0.139: it walks along its own heading
        if (state.mounted) HORSE.gaitT += dt;
        const wslow = WADE.slow(state.x, state.y, state.mounted ? 'horse' : 'farmer');   // v0.46: water makes every step heavier
        const speed = (state.mounted
          ? (state.running ? HORSE_SPEED.run : HORSE_SPEED.walk)
          : (state.running ? CONFIG.PLAYER_RUN_SPEED : CONFIG.PLAYER_WALK_SPEED)) * wslow * hk;
        trySlideMove(mvx * speed * dt, mvy * speed * dt);

        state.animTimer += dt * (state.running ? 11.2 : 7.2) * wslow;
        if (state.mounted && wslow < 1) HORSE.gaitT -= dt * (1 - wslow);

        // Surface-aware footsteps
        state.stepTimer -= dt * wslow;
        if (state.stepTimer <= 0) {
          const surface = WORLD_GEN.getSurfaceAudioName(state.x, state.y);
          AUDIO.playFootstep(surface, state.running);
          if (surface === 'water') PARTICLES.spawnDust(state.x, state.y, 'water');
          state.stepTimer = state.mounted ? (state.running ? 0.17 : 0.30) : (state.running ? 0.24 : 0.36);
        }

        // Puffing boot dust particles when running
        if (state.running) {
          state.dustTimer -= dt;
          if (state.dustTimer <= 0) {
            const surface = WORLD_GEN.getSurfaceAudioName(state.x, state.y);
            PARTICLES.spawnDust(state.x - vx * 5, state.y + 1, surface);
            state.dustTimer = 0.12;
          }
        }
      } else {
        HORSE.gaitT = 0; HORSE.acc = 0;
        state.animTimer += dt * 1.85;
        state.stepTimer = 0.08;
      }

      // v0.14: while riding, the horse is exactly where the farmer is
      if (state.mounted) { HORSE.x = state.x; HORSE.y = state.y; }

      // Interactive swaying & rustling tall grass
      const props = WORLD_GEN.getProps();
      for (let i = 0; i < props.length; i++) {
        const p = props[i];
        if (p.type !== 'tallgrass') continue;
        if (p.rustleCooldown > 0) p.rustleCooldown -= dt;

        const dist = Math.hypot(state.x - p.cx, state.y - p.cy);
        if (dist < 12 && state.moving) {
          const pushDir = (state.x < p.cx) ? 1 : -1;
          p.bendVel += pushDir * 28 * dt;
          if (p.rustleCooldown <= 0) {
            p.rustleCooldown = 0.45;
            AUDIO.playGrassRustle();
            PARTICLES.spawnLeafRustle(p.cx, p.cy);
          }
        }
        p.bendVel += (-p.bend * 42 - p.bendVel * 7.5) * dt;
        p.bend = clamp(p.bend + p.bendVel * dt, -3.5, 3.5);
      }
    }

    const NOBODY = document.createElement('canvas'); NOBODY.width = NOBODY.height = 1;   // until his pictures are decoded (a blink at the start)
    function getSprite() {
      const S = PIXEL_ATLAS.sprites, way = state.diag || state.dir;   // v0.61: the diagonal picture when he faces one
      if (COOPDOOR.switching() >= 0 && S.carry_switch) return BASKET.switchSprite(COOPDOOR.switching());   // v0.91
      if (BASKET.inHand() && S.carry_down_idle6) return BASKET.carry(way, state.moving ? Math.floor(state.animTimer * 2) % 8 : -1);   // v0.89
      const walk8 = S[`farmer_${way}_walk8`] || S[`farmer_${state.dir}_walk8`], idle6 = S[`farmer_${way}_idle6`] || S[`farmer_${state.dir}_idle6`];
      if (state.moving && walk8) return walk8[Math.floor(state.animTimer * 2) % 8];
      if (idle6) return idle6[Math.floor(performance.now() / (idle6.ms || 312)) % idle6.length];  // v0.7/v0.8: real idle (breathing)
      if (walk8) return walk8[(way === 'right' || way === 'left') ? 3 : 0];
      return S.farmer_down_idle6 ? S.farmer_down_idle6[0] : NOBODY;
    }

    function isBlinking() {
      return state.blinkTimer > 0;
    }

    return { state, update, updateBlink, getSprite, isBlinking, face, horseView };
  })();

  /* v0.89: BASKET - the farmer collects the eggs. His basket waits on the ground beside the steps of the house (TAKE BASKET); he carries it in
     his LEFT hand, walking only. In the coop, at a box of the nest shelf with eggs and no hen in it: COLLECT - he takes them one by one
     (Gemini, 2 videos) until the box is empty or the basket full; moving the stick stops him after the egg in his hand. At home PUT DOWN
     brings the eggs in (the EGGS counter). At the pen gate he needs both hands: the basket stands beside him during the clip; at the
     coop door (v0.91) it goes over to his right hand first, for the left one opens the door; coming out it is in the left. The crates, the tire and the floor nests still need their own movement. */
  const BASKET = (() => {
    const MAX = 12, HOME = { x: 512, y: 566 }, SHELF = [0, 1, 2, 3, 4], DX = 17, STAND_Y = 99;
    const MS = [60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 140, 75, 75, 75, 75, 70, 70, 70, 70, 70, 65, 65, 65, 65, 65, 65, 65, 65, 65, 65, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60], GRAB = 11, LAID = 30;                    // taking: ms of each frame; frame at which the egg is in his hand / in the basket
    const ART = ['....xxxxx....', '...xAaaAAx...', '..xAxxxxxAx..', '.xAx.....xAx.', '.xAxoooooxAx.', 'oAytyyytyytAo', 'otyuytyuytyuo', 'owtwuwtwwuwdo', 'owwvwwvwwvwdo', '.owvwwvwwvdo.', '.ovwvvwvvwdo.', '..oddvddvdo..', '...ooooooo...'];
    const INK = { o: '#19110d', x: '#19110d', A: '#a2632f', a: '#c98a48', y: '#f2c060', t: '#d99c42', u: '#b47c34', w: '#b06e38', v: '#94582c', d: '#744224' };
    const WAYS = ['down', 'up', 'right', 'left', 'up_right', 'up_left', 'down_right', 'down_left'];
    let hand = false, eggs = [], total = 0;                 // eggs = tone (0 light, 1 brown) of each egg in the basket
    let spot = -1, k = 0, t = 0, held = -1, again = false, let_go = false, at = null;   // the work at a nest
    const st = () => PLAYER.state;

    // ---- pictures ----
    const layers = {};
    function layer(key, tones, inHand) {                    // the key picture in the colours of these eggs
      const src = PIXEL_ATLAS.sprites[key]; if (!src) return null;
      const id = key + tones.join('') + '|' + inHand;
      if (!layers[id]) {
        const c = document.createElement('canvas'); c.width = src.width; c.height = src.height; const g = c.getContext('2d'); g.drawImage(src, 0, 0);
        const im = g.getImageData(0, 0, c.width, c.height), d = im.data, shade = ['o', 'h', 'm', 's'];
        for (let i = 0; i < d.length; i += 4) {
          if (!d[i + 3]) continue;
          const n = Math.floor(d[i] / 60), tone = n === 3 ? inHand : tones[n];
          if (tone === undefined || tone < 0) { d[i + 3] = 0; continue; }
          const v = parseInt(NESTS.TONE[tone][shade[Math.floor(d[i + 1] / 60)]].slice(1), 16), l = d[i + 2] ? d[i + 2] / 255 : 1;   // v0.91: B = the light on it (0 = full)
          d[i] = (v >> 16) * l; d[i + 1] = ((v >> 8) & 255) * l; d[i + 2] = (v & 255) * l;
        }
        g.putImageData(im, 0, 0); layers[id] = c;
      }
      return layers[id];
    }
    const scratch = [document.createElement('canvas'), document.createElement('canvas')];
    function dress(base, key, cx, cy, inHand, n) {          // a frame of him + the eggs to be seen in it
      const w = base.width, h = base.height, c = scratch[w === 64 ? 1 : 0], g = c.getContext('2d');
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } else g.clearRect(0, 0, w, h);
      c._ax = base._ax; c._ay = base._ay; g.drawImage(base, 0, 0);
      const shown = eggs.slice(0, n).slice(0, 3), l = (shown.length || inHand >= 0) && layer(key, shown, inHand);
      if (l) g.drawImage(l, cx, cy, w, h, 0, 0, w, h);
      return c;
    }
    function carry(way, step) {                             // step -1 = standing
      const S = PIXEL_ATLAS.sprites, r = Math.max(0, WAYS.indexOf(way)), w = WAYS[r], own = S['farmer_' + w + '_idle6'];
      const i = step >= 0 ? step : Math.floor(performance.now() / ((own && own.ms) || 312)) % 6;
      return dress(S['carry_' + w + (step >= 0 ? '_walk8' : '_idle6')][i], 'carry_eggs', (step >= 0 ? 0 : 384) + i * 48, r * 60, -1, eggs.length);
    }
    // v0.91: at the coop door: from the left hand to the right one in front of him, then over the pictures of the clips
    const SW_MS = [110, 90, 110, 100, 170], SWITCH = SW_MS.reduce((a, b) => a + b, 0) / 1000;
    function switchSprite(sec) {
      let i = 0, ms = sec * 1000; while (i < SW_MS.length - 1 && ms >= SW_MS[i]) { ms -= SW_MS[i]; i++; }
      return dress(PIXEL_ATLAS.sprites.carry_switch[i], 'carry_eggs', i * 48, 480, -1, eggs.length);
    }
    function drawDoor(g, c, x, y) {                         // c = COOPDOOR.clipFrame(), x, y = where its picture is on the screen
      const S = PIXEL_ATLAS.sprites; if (!hand || !S.door_basket || (c.k + 1) * 48 > S.door_basket.width) return;
      const draw = (p) => p && g.drawImage(p, c.k * 48, c.row * 77, 48, 77, x + 40, y, 48, 77);
      draw(S.door_basket); if (eggs.length) draw(layer('door_eggs', eggs.slice(0, 3), -1));
    }
    let art = null;
    function picture() {
      if (!art) {
        art = document.createElement('canvas'); art.width = art.height = 13; const g = art.getContext('2d');
        ART.forEach((row, y) => { for (let x = 0; x < 13; x++) if (row[x] !== '.') { g.fillStyle = INK[row[x]]; g.fillRect(x, y, 1, 1); } });
      }
      return art;
    }
    function drawGround(g, x, y) {                          // standing on the ground (x, y = the middle of its bottom)
      g.fillStyle = 'rgba(20, 30, 15, 0.22)'; g.fillRect(x - 6, y - 1, 13, 2);
      g.drawImage(picture(), x - 6, y - 13);
      const cap = ['.oo.', 'ohho', 'ohmo', 'hmms'];
      [2, 1, 0].forEach((n) => { if (eggs[n] === undefined) return; const T = NESTS.TONE[eggs[n]];
        cap.forEach((row, j) => { for (let i = 0; i < 4; i++) if (row[i] !== '.') { g.fillStyle = T[row[i]]; g.fillRect(x - 6 + [3, 6, 4][n] + i, y - 13 + [3, 3, 1][n] + j, 1, 1); } }); });
    }
    // where it stands when it is not in his hand; during the gate clip: beside him
    const down = () => !hand ? HOME : (GATECLIP.hidesFarmer() ? { x: st().x + 17, y: st().y + (st().y > PEN.yFront ? 1 : -2) } : null);
    function pushDraw(dl) { const p = down(); if (p) dl.push({ type: 'basket', x: p.x, y: p.y, sortY: p.y }); }

    // ---- what he can do here and now ----
    function nest() {                                       // the shelf box in front of him he can take eggs from
      const p = COOPROOM.pos(); let best = -1, bd = 22;
      if (p.y > 116) return -1;
      for (const s of SHELF) { const d = Math.abs(p.x - (NESTS.SPOTS[s].x - 8)); if (d < bd && NESTS.ripe(s)) { bd = d; best = s; } }
      return best;
    }
    const atHome = () => Math.hypot(st().x - HOME.x, (st().y - HOME.y) * 1.2) < 30;
    function now() {
      if (COOPDOOR.inside()) return hand && COOPROOM.phase() === 'free' && PIXEL_ATLAS.sprites.egg_take && nest() >= 0 ? (eggs.length < MAX ? 'collect' : 'full') : null;
      if (st().mounted) return null;
      return atHome() ? (hand ? 'put' : 'take') : null;
    }
    function run(what) {
      if (what === 'take') { hand = true; AUDIO.playClothRustle(); GAME.showToast(total || eggs.length ? 'BASKET IN HAND' : 'BASKET IN HAND - THE EGGS ARE IN THE COOP'); GAME.save(); }
      else if (what === 'put') {
        const n = eggs.length; hand = false; total += n; eggs = []; AUDIO.playClothRustle();
        GAME.showToast(n ? '+' + n + (n === 1 ? ' EGG' : ' EGGS') : 'BASKET PUT DOWN'); GAME.save();
      } else if (what === 'full') GAME.showToast('THE BASKET IS FULL - TAKE IT HOME');
      else if (what === 'collect') { spot = nest(); if (spot < 0) return; at = { x: NESTS.SPOTS[spot].x - DX, y: STAND_Y }; COOPROOM.collect(); }
    }

    // ---- at the nest ----
    const stand = () => at;                                 // still walking to his place
    function arrived() { at = null; k = 0; t = 0; held = -1; again = true; let_go = false; }
    function work(dt) {                                     // true = done
      const mv = INPUT.getMoveVector(), push = Math.hypot(mv.vx, mv.vy);
      if (push < 0.2) let_go = true; else if (push > 0.4 && let_go) again = false;   // the stick may still be held when the button is tapped
      t += dt * 1000;
      while (k < MS.length && t >= MS[k]) {
        t -= MS[k]; k++;
        if (k < GRAB && !NESTS.ripe(spot)) return true;      // a hen came back first
        if (k < GRAB && !again) return true;
        if (k === GRAB) { held = NESTS.take(spot); if (held < 0) return true; eggs.push(held); AUDIO.playGrassRustle(); }
        if (k === LAID) { held = -1; AUDIO.playClothRustle(); }
      }
      if (k < MS.length) return false;
      GAME.save();
      if (again && eggs.length < MAX && NESTS.ripe(spot)) { k = 2; t = 0; return false; }
      if (eggs.length >= MAX) GAME.showToast('THE BASKET IS FULL - TAKE IT HOME');
      return true;
    }
    function workSprite() {
      const A = PIXEL_ATLAS.sprites.egg_take; if (at || !A) return null;
      const i = Math.min(k, A.length - 1);
      return dress(A[i], 'take_eggs', i * 64, 0, held, held >= 0 ? eggs.length - 1 : eggs.length);
    }

    function hud() {
      const el = document.getElementById('hud-eggs'), s = (hand || eggs.length ? 'BASKET ' + (eggs.length - (held >= 0 ? 1 : 0)) + '/' + MAX : '') + (total ? (hand || eggs.length ? ' \u00b7 ' : '') + 'EGGS ' + total : '');
      if (el.textContent !== s) { el.textContent = s; el.style.display = s ? '' : 'none'; }
    }
    const serialize = () => ({ hand, eggs: eggs.join(''), total });
    function restore(d) {
      if (!d) return;
      hand = !!d.hand; total = d.total > 0 ? Math.floor(d.total) : 0;
      eggs = String(d.eggs || '').split('').filter((c) => c === '0' || c === '1').slice(0, MAX).map(Number);
    }
    return { inHand: () => hand, carry, switchSprite, SWITCH, drawDoor, drawGround, pushDraw, now, run, stand, arrived, work, workSprite, hud, serialize, restore, HOME, MAX, state: () => ({ hand, eggs, total }) };
  })();

  /* ===========================================================================
     SECTION 8b: RIDE — MOUNT / DISMOUNT THE HORSE (v0.14)
     =========================================================================== */
  const RIDE = (() => {
    const st = PLAYER.state;
    const SHOW_R = 22, HIDE_R = 30;      // v0.66: px from the horse itself (its hooves' rectangle): close enough to touch it / too far again
    const SEAT_LIFT = 22;                // how high the farmer rises toward the saddle (px)
    const SEAT_DX = 7;                   // saddle is a little ahead of the horse's hoof centre
    const UP_SEC = 0.36, DOWN_SEC = 0.32;
    let near = false;

    const clamp01 = (v) => Math.max(0, Math.min(1, v));
    const smooth = (t) => t * t * (3 - 2 * t);
    const seatX = () => HORSE.x + (HORSE.facing === 'left' ? -SEAT_DX : ((HORSE.facing === 'down' || HORSE.facing === 'up') ? 0 : SEAT_DX));
    const horseHW = () => (HORSE.facing === 'down' || HORSE.facing === 'up') ? 15 : 24;
    const horseDist = () => Math.hypot(Math.max(0, Math.abs(st.x - HORSE.x) - horseHW()), Math.max(0, st.y - HORSE.y, HORSE.y - 8 - st.y));
    // v0.66: can he really get to it? Straight to where it stands AND straight to its nearest side, with nothing between
    function horseReach() {
      const hw = horseHW(), nx = clamp(st.x, HORSE.x - hw, HORSE.x + hw), L = WADE.LIM.horse;
      return WORLD_GEN.clearWalk(st.x, st.y, HORSE.x, HORSE.y, L, HORSE.collider) && WORLD_GEN.clearWalk(st.x, st.y, nx, HORSE.y, L, HORSE.collider);
    }
    function trackNear() {
      near = !st.mounted && st.mountPhase === 'none' && horseDist() < (near ? HIDE_R : SHOW_R) && horseReach();
    }

    // v0.34: the farmer (on foot) opens and closes the pen gate when he stands at it
    const atGate = () => !st.mounted && st.mountPhase === 'none' && PEN.nearGate(st.x, st.y);
    function toggleGate() {
      if (PEN.gateOpen) {
        const gx = PEN.gateX + 8;
        if (st.x + 6 > gx && st.x - 6 < gx + 40 && st.y > PEN.yFront - 6 && st.y - 6 < PEN.yFront + 1) { GAME.showToast('STEP OUT OF THE GATEWAY'); return; }
        if (HORSE.x + 24 > gx && HORSE.x - 24 < gx + 40 && HORSE.y > PEN.yFront - 8 && HORSE.y - 8 < PEN.yFront + 3) { GAME.showToast('THE HORSE IS IN THE GATEWAY'); return; }   // v0.66
      }
      if (GATE.busy() || GATECLIP.active()) return;   // v0.44: let the gate finish moving
      if (GATECLIP.canStart(st)) { GATECLIP.start(st); GAME.showToast('OPENING THE GATE'); return; }   // v0.45: he opens it himself
      if (GATECLIP.canClose(st)) { GATECLIP.startClose(st); GAME.showToast('CLOSING THE GATE'); return; }   // v0.49: and closes it himself
      if (GATECLIP.canStartIn(st)) { GATECLIP.startIn(st, false); GAME.showToast('OPENING THE GATE'); return; }   // v0.57: from inside
      if (GATECLIP.canCloseIn(st)) { GATECLIP.startIn(st, true); GAME.showToast('CLOSING THE GATE'); return; }
      const wasOpen = PEN.gateOpen;
      GATE.start(!wasOpen);
      GAME.showToast(wasOpen ? 'GATE CLOSED' : 'GATE OPEN - THE CHICKENS CAN GO OUT');
    }
    function toggle() {   // v0.66: only the horse (the doors have their own button)
      if (st.mountPhase !== 'none' || PLOW.active() || COOPDOOR.active() || GATECLIP.active()) return false;
      if (st.mounted) { dismount(); return true; }
      if (!near) return false;
      mount(); return true;
    }

    function mount() {
      st.moving = false; st.running = false;
      st.mountPhase = 'mounting'; st.mountT = 0;
      st.jumpFromX = st.x; st.jumpFromY = st.y;
      st.jumpToX = seatX(); st.jumpToY = HORSE.y;
      const dx = st.jumpToX - st.x;
      st.dir = Math.abs(dx) > 6 ? (dx > 0 ? 'right' : 'left') : (HORSE.y < st.y ? 'up' : 'down');
      AUDIO.playClothRustle();
      finish();   // v0.14b: instant - the farmer appears on the horse at once (no visible jump)
    }

    function dismount() {
      HORSE.setCollider(true);   // test landing spots against the horse's own hoof rectangle
      const spots = (HORSE.facing === 'down' || HORSE.facing === 'up')
        ? [[-30, 4], [30, 4], [0, 16], [-34, 18], [34, 18], [0, 30], [0, -14], [-46, 4], [46, 4], [-24, -4], [24, -4], [0, 10]]
        : [[0, 14], [-32, 4], [32, 4], [0, 28], [-34, 18], [34, 18], [0, -14], [-46, 4], [46, 4], [-32, -4], [32, -4], [0, 10]];
      let spot = null;
      for (let i = 0; i < spots.length; i++) {
        const tx = HORSE.x + spots[i][0], ty = HORSE.y + spots[i][1];
        if (!WORLD_GEN.isBlocked(tx - 6, ty - 3, 12, 6) && WORLD_GEN.clearWalk(HORSE.x, HORSE.y, tx, ty, WADE.LIM.horse, HORSE.collider)) { spot = [tx, ty]; break; }   // v0.66: never over a fence
      }
      if (!spot) {
        HORSE.setCollider(false);
        GAME.showToast('NO ROOM TO DISMOUNT HERE');
        return;
      }
      st.mounted = false; st.footW = 12; st.footH = 6;
      st.moving = false; st.running = false;
      st.mountPhase = 'dismounting'; st.mountT = 0;
      st.jumpFromX = seatX(); st.jumpFromY = HORSE.y;
      st.jumpToX = spot[0]; st.jumpToY = spot[1];
      st.dir = spot[0] < HORSE.x - 1 ? 'left' : (spot[0] > HORSE.x + 1 ? 'right' : 'down');
      st.x = st.jumpFromX; st.y = st.jumpFromY;
      AUDIO.playClothRustle();
    }

    function finish() {
      if (st.mountPhase === 'mounting') {
        st.x = HORSE.x; st.y = HORSE.y;
        st.mounted = true;
        st.footH = 6;
        HORSE.setCollider(false);   // the horse no longer blocks its own rider
        st.footW = WORLD_GEN.isBlocked(HORSE.x - 9, HORSE.y - 3, 18, 6) ? 8 : 18;
        PARTICLES.spawnDust(HORSE.x, HORSE.y + 1, WORLD_GEN.getSurfaceAudioName(HORSE.x, HORSE.y));
        GAME.showToast('RIDING - TAP GET OFF TO DISMOUNT');
      } else {
        st.x = st.jumpToX; st.y = st.jumpToY;
        st.dir = 'down';
        PARTICLES.spawnDust(st.x, st.y + 1, WORLD_GEN.getSurfaceAudioName(st.x, st.y));
      }
      st.mountPhase = 'none'; st.mountT = 0;
    }

    function update(dt) {
      if (st.mountPhase !== 'none') {
        st.mountT += dt / (st.mountPhase === 'mounting' ? UP_SEC : DOWN_SEC);
        const t = clamp01(st.mountT), e = smooth(t);
        st.x = st.jumpFromX + (st.jumpToX - st.jumpFromX) * e;
        st.y = st.jumpFromY + (st.jumpToY - st.jumpFromY) * e;
        if (t >= 1) finish();
      }
      trackNear();
    }

    // 0..1 : how visible the "farmer on horse" sprite is (cross-fades with the jumping farmer)
    function riderAlpha() {
      if (st.mountPhase === 'mounting') return clamp01((st.mountT - 0.7) / 0.3);
      if (st.mountPhase === 'dismounting') return 1 - clamp01(st.mountT / 0.3);
      return st.mounted ? 1 : 0;
    }
    function farmerAlpha() {
      if (st.mountPhase !== 'none') return 1 - riderAlpha();
      return st.mounted ? 0 : 1;
    }
    // vertical lift (px) of the jumping farmer toward / away from the saddle
    function lift() {
      if (st.mountPhase === 'mounting') {
        const t = clamp01(st.mountT);
        return smooth(t) * SEAT_LIFT + Math.sin(Math.PI * t) * 8;
      }
      if (st.mountPhase === 'dismounting') {
        const t = clamp01(st.mountT);
        return (1 - smooth(t)) * SEAT_LIFT + Math.sin(Math.PI * t) * 6;
      }
      return 0;
    }

    return { update, toggle, atGate, toggleGate, remount: () => mount(), near: () => near, trackNear, riderAlpha, farmerAlpha, lift };
  })();

  /* v0.66: ACTIONS - the buttons that appear only while they can be used, so the screen stays clean and the player sees what he can do here
     and now. Each action has a fixed place (see .act-btn) and a now() that gives its current state (a key of `labels`) or null = not on the
     screen. A new action = one more entry here + its button.
       ride : RIDE beside the horse (within reach, nothing between) / GET OFF while riding
       plow : PLOW beside the horse, on foot
       door : OPEN / CLOSE at the pen gate, ENTER anywhere in front of the coop, EXIT inside it
       basket (v0.89): TAKE BASKET / PUT DOWN at the house, COLLECT at a nest of the shelf */
  const ACTIONS = (() => {
    const st = PLAYER.state;
    const busy = () => st.mountPhase !== 'none' || PATHS.active() || PLOW.active() || GATECLIP.active() || COOPDOOR.active() || HOUSE.active();
    const list = {
      ride: {
        id: 'ride-btn', labels: { ride: ['RIDE'], off: ['GET', 'OFF'] }, calm: 'off',
        now: () => busy() ? null : (st.mounted ? 'off' : (RIDE.near() && !BASKET.inHand() ? 'ride' : null)),   // v0.89: not with the basket
        run: () => RIDE.toggle()
      },
      plow: {
        id: 'plow-btn', labels: { plow: ['PLOW'] }, calm: 'plow',
        now: () => !busy() && !st.mounted && RIDE.near() && !BASKET.inHand() ? 'plow' : null,
        run: null   // PLOW listens to its own button
      },
      door: {
        id: 'door-btn', labels: { open: ['OPEN', 'GATE'], close: ['CLOSE', 'GATE'], enter: ['ENTER', 'COOP'], house: ['ENTER', 'HOUSE'], exit: ['EXIT'] }, calm: 'exit',
        now: () => {
          if (COOPDOOR.inside()) return COOPROOM.phase() === 'free' ? 'exit' : null;
          if (HOUSE.visible()) return HOUSE.phase() === 'free' && !HOUSE.panelOpen() ? 'exit' : null;   // v0.146
          if (!busy() && !st.mounted && HOUSE.canEnter(st)) return 'house';
          if (busy() || st.mounted) return null;
          if (RIDE.atGate()) return GATE.busy() ? null : (PEN.gateOpen ? 'close' : 'open');
          return COOPDOOR.canUse(st) ? 'enter' : null;
        },
        run: (k) => { if (k === 'open' || k === 'close') RIDE.toggleGate(); else if (k === 'house' || HOUSE.visible()) HOUSE.toggle(); else COOPDOOR.toggle(st); }
      },
      basket: {   // v0.89
        id: 'basket-btn', labels: { take: ['TAKE', 'BASKET'], put: ['PUT', 'DOWN'], collect: ['COLLECT'], full: ['BASKET', 'FULL'] }, calm: 'full',
        now: () => busy() && !COOPDOOR.inside() ? null : BASKET.now(),
        run: (k) => BASKET.run(k)
      },
      furn: {   // v0.146: inside the house
        id: 'furn-btn', labels: { furn: ['FURNI-', 'TURE'] }, calm: 'furn',
        now: () => HOUSE.visible() && HOUSE.phase() === 'free' && !HOUSE.panelOpen() ? 'furn' : null,
        run: () => HOUSE.openPanel()
      },
      style: {   // v0.180: in front of the house, outside: STYLE HOUSE
        id: 'style-btn', labels: { style: ['STYLE', 'HOUSE'] }, calm: 'style',
        now: () => !busy() && !st.mounted && !HOUSE.extOpen() && HOUSE.canStyle(st) ? 'style' : null,
        run: () => HOUSE.openExt()
      },
      plant: {   // v0.175: next to a pot: PLANT (empty) / WATER (not watered today, not grown yet)
        id: 'plant-btn', labels: { plant: ['PLANT'], water: ['WATER'] }, calm: 'water',
        now: () => HOUSE.visible() && !HOUSE.panelOpen() ? HOUSE.tendKind() : null,
        run: () => HOUSE.tend()
      },
      sleep: {   // v0.146
        id: 'sleep-btn', labels: { sleep: ['SLEEP'] }, calm: 'sleep',
        now: () => HOUSE.canSleep() && !HOUSE.panelOpen() ? 'sleep' : null,
        run: () => HOUSE.sleep()
      }
    };
    function init() {
      for (const n in list) {
        const a = list[n];
        a.el = document.getElementById(a.id); a.key = null;
        if (a.run) a.el.addEventListener('pointerdown', (e) => { e.preventDefault(); AUDIO.unlock(); use(n); });
      }
    }
    function use(n) {   // true = something was done
      const a = list[n], k = a.now();
      if (!k || !a.run) return false;
      a.run(k); return true;
    }
    function update() {
      for (const n in list) {
        const a = list[n], k = a.now();
        if (k === a.key) continue;
        a.key = k;
        if (k) a.el.innerHTML = a.labels[k].map((w) => `<span>${w}</span>`).join('');
        a.el.classList.toggle('pulse', !!k && k !== a.calm);
        a.el.classList.toggle('show', !!k);
      }
    }
    return { init, use, update };
  })();

  /* ===========================================================================
     SECTION 9: RENDERER — ADAPTIVE PIXEL-PERFECT VIEWPORT, Y-SORTING & LIGHTING
     =========================================================================== */
  /* v0.82: CLOUDS - the shadows of the clouds on the land (they were plain ovals). One big seamless picture of the sky (1280 x 960,
     made by tools/build_clouds.py): irregular cumulus clouds with billowing edges and scraps that broke off. It drifts over the farm
     with the wind. The edge of a shadow is soft (the sun is not a point): 8 bands of whole pixels, so it stays pixel art. */
  const CLOUDS_B64 = "@17:0";
  const CLOUDS = (() => {
    const TW = 1280, TH = 960;
    const WIND = { x: 8.5, y: 2.2 };                       // px a second
    const sx0 = Math.random() * TW, sy0 = Math.random() * TH;
    let tile = null;
    LATER.add(() => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas'); c.width = TW; c.height = TH;
        const g = c.getContext('2d'); g.drawImage(img, 0, 0);
        const im = g.getImageData(0, 0, TW, TH), d = im.data;
        for (let k = 0; k < d.length; k += 4) { const a = Math.min(255, Math.round(d[k] / 224 * 255)); d[k] = 14; d[k + 1] = 26; d[k + 2] = 44; d[k + 3] = a; }   // the cool blue of open shade
        g.putImageData(im, 0, 0); tile = c;
      };
      img.src = IMG(CLOUDS_B64);
    });
    function draw(g, cx, cy, vw, vh, time, alpha) {
      if (!tile) return;
      const lull = 0.82 + 0.18 * Math.sin(time * 0.021 + sx0);      // the sky is not always the same: now and then the clouds are thinner
      const ox = Math.floor(sx0 + time * WIND.x) - cx, oy = Math.floor(sy0 + time * WIND.y) - cy;
      const x0 = ((ox % TW) + TW) % TW - TW, y0 = ((oy % TH) + TH) % TH - TH;
      g.globalAlpha = Math.min(0.4, alpha * 1.9 * lull);
      for (let y = y0; y < vh; y += TH) for (let x = x0; x < vw; x += TW) {
        const l = Math.max(0, -x), t = Math.max(0, -y), w = Math.min(TW, vw - x) - l, h = Math.min(TH, vh - y) - t;
        if (w > 0 && h > 0) g.drawImage(tile, l, t, w, h, x + l, y + t, w, h);
      }
      g.globalAlpha = 1;
    }
    return { draw, ready: () => !!tile, tile: () => tile };
  })();

  /* v0.85: BANKS - what lives along the water: clumps of reeds and cattails swaying in the wind (a gust walks through them), stones
     the current breaks on, stones along the shore, round lily leaves with their blossoms in the quiet water. Pictures: tools/build_banks.py;
     the stones are the forest's. Own RNG, so it is the same river every time. */
  const BANKS_B64 = "@17:1";
  const BANKS = (() => {
    const RW = 44, RH = 56, FR = 12, LEAF = [[0, 21, 14], [22, 17, 12], [40, 17, 12], [58, 13, 10], [72, 11, 9]], FLOWERS = [[84, 13, 9], [98, 13, 9]];
    let sheet = null;
    LATER.add(() => { const img = new Image(); img.onload = () => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; c.getContext('2d').drawImage(img, 0, 0); sheet = c; }; img.src = IMG(BANKS_B64); });

    function build(props, colliders, E) {
      const F = PIXEL_ATLAS.FLORA, rnd = createRNG(85085), W = E.W, H = E.H, S = E.SURF, B = CONFIG.BRIDGE;
      const surf = (x, y) => E.surfaceMap[Math.round(y) * W + Math.round(x)], wd = E.getWaterDist;
      const bridge = (x, y, r) => Math.abs(x - (B.x + B.w / 2)) < B.w / 2 + r && Math.abs(y - (B.y + B.h / 2)) < B.h / 2 + r;
      const inMap = (x, y) => x > 1240 && x < W - 14 && y > 16 && y < H - 12;
      const mid = (x, y) => { let m = 999; for (const p of E.river.pts) { const d = Math.hypot(p.x - x, p.y - y); if (d < m) m = d; } return m; };   // how far from the middle of the current
      const underBank = (x, y) => { for (let k = 1; k <= 5; k++) if (surf(x, y - k) === S.BANK) return true; return false; };
      const far = (list, x, y, d) => list.every((q) => Math.hypot(q[0] - x, q[1] - y) > d);
      const spot = () => [1240 + rnd() * (W - 1254), 16 + rnd() * (H - 28)];

      // 1. stones in the water: a big one with its small ones; the water foams round them (see WATER)
      const groups = [], stones = [], bigs = [];
      const stone = (name, x, y, cut, solid) => {
        x = Math.round(x); y = Math.round(y); const f = F[name], w = f[4], h = f[5];
        props.push({ type: 'wrock', spriteKey: 'fl_' + name, x: x - (w >> 1), y: y - (h - cut), w, h: h - cut, bx: x, by: y, hw: w / 2, arc: Math.max(1.5, w * 0.13), sortY: y });
        stones.push([x, y]); if (w > 20) bigs.push([x, y]);
        if (solid) colliders.push({ x: x - Math.round(w * 0.38), y: y - 6, w: Math.round(w * 0.76), h: 7 });
      };
      const BIG = [['rock_big4', 4], ['rock_cracked', 1], ['rock_big1', 5], ['rock_moss', 1], ['rock_big6', 3], ['rock_cracked', 1], ['rock_moss', 1], ['rock_big2', 4], ['rock_cracked', 1], ['rock_moss', 1]];
      const SMALL = ['rock_wet_dark', 'rock_round', 'rock_moss', 'rock_mossy', 'rock_wet_dark', 'rock_cracked'];
      for (let i = 0; i < 20000 && groups.length < 18; i++) {
        const [x, y] = spot(), d = wd(x, y);
        if (!inMap(x, y) || y < 50 || d > -9 || d < -25 || bridge(x, y, 56) || !far(groups, x, y, 74) || Math.hypot(x - 1629, y - 435) < 56) continue;
        const [name, cut] = BIG[groups.length % BIG.length];
        if (F[name][4] > 20 && (d > -14 || mid(x, y) > 110 || (x > 1660 && y < 440) || surf(x - 20, y) !== S.WATER || surf(x + 20, y) !== S.WATER)) continue;
        groups.push([x, y]); stone(name, x, y, cut, true);
        const wide = F[name][4] / 2;
        for (let k = 0, n = 1 + Math.floor(rnd() * 3); k < n; k++) {
          const a = rnd() * 6.28, r = wide + 5 + rnd() * 9, sx = x + Math.cos(a) * r, sy = y + Math.sin(a) * r * 0.6 + 3;
          if (surf(sx, sy) === S.WATER && wd(sx, sy) < -3 && far(stones, sx, sy, 9)) stone(SMALL[Math.floor(rnd() * SMALL.length)], sx, sy, 1, false);
        }
      }
      // 2. stones along the shore, half in the water
      let heaps = 0;
      for (let i = 0; i < 9000 && heaps < 44; i++) {
        const [x, y] = spot(), d = wd(x, y);
        if (!inMap(x, y) || d < -4 || d > 2 || underBank(x, y) || bridge(x, y, 30) || E.getRoadDist(x, y) < 20 || !far(stones, x, y, 34)) continue;
        heaps++;
        for (let k = 0, n = 1 + Math.floor(rnd() * 3.4); k < n; k++) {
          const sx = Math.round(x + (k ? (rnd() - 0.5) * 24 : 0)), sy = Math.round(y + (k ? (rnd() - 0.5) * 14 : 0)), sd = wd(sx, sy), s = surf(sx, sy);
          if (k && !far(stones, sx, sy, 7)) continue;
          const name = SMALL[Math.floor(rnd() * SMALL.length)];
          if (s === S.WATER && sd > -8) stone(name, sx, sy, 1, false);
          else if (s === S.GRASS && sd < 5) { const f = F[name]; props.push({ type: 'flora', spriteKey: 'fl_' + name, x: sx - f[1], y: sy - f[2], w: f[4], h: f[5], bx: sx, by: sy, sortY: sy }); stones.push([sx, sy]); }
        }
      }
      // 3. reeds: at the water's edge, in beds, with open shore between them
      const beds = [], reeds = [];
      const edge = (x, y) => { const d = wd(x, y), s = surf(x, y); return (s === S.WATER && (d > -6.5 || underBank(x, y))) || (s === S.GRASS && d >= 0 && d < 1.6); };
      for (let i = 0; i < 30000 && beds.length < 26; i++) {
        const [x, y] = spot();
        if (!inMap(x, y) || !edge(x, y) || bridge(x, y, 34) || E.getRoadDist(x, y) < 30 || !far(beds, x, y, 80)) continue;
        beds.push([x, y]);
        const lake = mid(x, y) > 60, n = (lake ? 4 : 2) + Math.floor(rnd() * 4.4);
        for (let k = 0, t = 0; k < n && t < 60; t++) {
          const rx = Math.round(x + (rnd() + rnd() - 1) * 30), ry = Math.round(y + (rnd() + rnd() - 1) * 24);
          if (!inMap(rx, ry) || !edge(rx, ry) || bridge(rx, ry, 26) || E.getRoadDist(rx, ry) < 24 || !far(reeds, rx, ry, 8) || !far(stones, rx, ry, 8) || !far(bigs, rx, ry, 38)) continue;
          reeds.push([rx, ry]); k++;
          props.push({ type: 'reed', x: rx - RW / 2, y: ry - RH + 3, w: RW, h: RH, v: Math.floor(rnd() * 4), wet: (surf(rx - 9, ry) === S.WATER ? 1 : 0) + (surf(rx, ry) === S.WATER ? 2 : 0) + (surf(rx + 9, ry) === S.WATER ? 4 : 0), sortY: ry });
        }
      }
      // 4. lilies: families of leaves in the lake, out of the current
      const fam = [], leaves = [];
      for (let i = 0; i < 20000 && fam.length < 11; i++) {
        const x = 1256 + rnd() * 320, y = 762 + rnd() * 210;
        if (surf(x, y) !== S.WATER || wd(x, y) > -11 || mid(x, y) < 46 || !far(fam, x, y, 42)) continue;
        fam.push([x, y]);
        for (let k = 0, t = 0, n = 3 + Math.floor(rnd() * 4); k < n && t < 40; t++) {
          const lx = Math.round(x + (k ? (rnd() - 0.5) * 52 : 0)), ly = Math.round(y + (k ? (rnd() - 0.5) * 32 : 0)), sz = k === 0 ? 0 : 1 + Math.floor(rnd() * 4);
          if (surf(lx - 10, ly) !== S.WATER || surf(lx + 10, ly) !== S.WATER || surf(lx, ly - 9) !== S.WATER || mid(lx, ly) < 40) continue;
          if (!leaves.every((q) => Math.abs(q[0] - lx) > 15 || Math.abs(q[1] - ly) > 9) || !far(stones, lx, ly, 20)) continue;
          leaves.push([lx, ly]); k++;
          const [, w, h] = LEAF[sz];
          props.push({ type: 'lily', leaf: sz, flower: (sz < 3 && rnd() < 0.42) ? (rnd() < 0.62 ? 0 : 1) : -1, x: lx - (w >> 1), y: ly - (h >> 1), w, h, sortY: ly - 14, phase: rnd() * 6.28 });
        }
      }
    }

    /* v0.104: the shores of the forest lake: reed beds (thick in the swamp and the bays), lilies, stones in the shallows */
    function south(props, colliders, E) {
      const F = PIXEL_ATLAS.FLORA, rnd = createRNG(10485), W = E.W, S = E.SURF, L = FOREST_LAKE, J = L.JETTY, wd = E.getWaterDist;
      const surf = (x, y) => E.surfaceMap[Math.round(y) * W + Math.round(x)], far = (list, x, y, d) => list.every((q) => Math.hypot(q[0] - x, q[1] - y) > d);
      const underBank = (x, y) => { for (let k = 1; k <= 5; k++) if (surf(x, y - k) === S.BANK) return true; return false; };
      const jet = (x, y, r) => Math.abs(x - J.x) < J.dw + r && y > 1300 && y < J.y1 + J.dh + r + 10;
      const spot = () => [430 + rnd() * 1270, 1150 + rnd() * 730];
      const SMALL = ['rock_wet_dark', 'rock_round', 'rock_moss', 'rock_mossy', 'rock_wet_dark', 'rock_cracked'], BIGS = [['rock_big4', 4], ['rock_big1', 5], ['rock_big6', 3], ['rock_big2', 4]];
      const stones = [], beds = [], reeds = [], leaves = [], fam = [];
      const stone = (name, x, y, cut, solid) => { x = Math.round(x); y = Math.round(y); const f = F[name], w = f[4], h = f[5]; stones.push([x, y]);
        props.push({ type: 'wrock', spriteKey: 'fl_' + name, x: x - (w >> 1), y: y - (h - cut), w, h: h - cut, bx: x, by: y, hw: w / 2, arc: Math.max(1.5, w * 0.13), sortY: y });
        if (solid) colliders.push({ x: x - Math.round(w * 0.38), y: y - 6, w: Math.round(w * 0.76), h: 7 }); };
      for (let i = 0, n = 0; i < 9000 && n < 15; i++) {
        const [x, y] = spot(), d = wd(x, y); if (surf(x, y) !== S.WATER || d > -10 || d < -26 || jet(x, y, 40) || !far(stones, x, y, 90) || surf(x - 18, y) !== S.WATER || surf(x + 18, y) !== S.WATER || surf(x, y - 26) !== S.WATER) continue;
        const [nm, cut] = BIGS[n % 4]; n++; stone(nm, x, y, cut, true);
        for (let k = 0; k < 3; k++) { const a = rnd() * 6.28, r = F[nm][4] / 2 + 5 + rnd() * 10, sx = x + Math.cos(a) * r, sy = y + Math.sin(a) * r * 0.6 + 3; if (surf(sx, sy) === S.WATER && wd(sx, sy) < -3 && far(stones, sx, sy, 9)) stone(SMALL[Math.floor(rnd() * 6)], sx, sy, 1, false); }
      }
      for (let i = 0, n = 0; i < 12000 && n < 70; i++) {
        const [x, y] = spot(), d = wd(x, y); if (d < -5 || d > 2 || underBank(x, y) || jet(x, y, 16) || !far(stones, x, y, 26)) continue; n++;
        for (let k = 0, m = 1 + Math.floor(rnd() * 3); k < m; k++) { const sx = Math.round(x + (k ? (rnd() - 0.5) * 24 : 0)), sy = Math.round(y + (k ? (rnd() - 0.5) * 14 : 0)), sf = surf(sx, sy), nm = SMALL[Math.floor(rnd() * 6)]; if (k && !far(stones, sx, sy, 7)) continue;
          if (sf === S.WATER && wd(sx, sy) > -8) stone(nm, sx, sy, 1, false); else if (sf === S.GRASS && wd(sx, sy) < 5) { const f = F[nm]; props.push({ type: 'flora', spriteKey: 'fl_' + nm, x: sx - f[1], y: sy - f[2], w: f[4], h: f[5], bx: sx, by: sy, sortY: sy }); stones.push([sx, sy]); } }
      }
      const edge = (x, y) => { const d = wd(x, y), s = surf(x, y); return (s === S.WATER && (d > -7 || underBank(x, y))) || (s === S.GRASS && d >= 0 && d < 1.6); };
      for (let i = 0; i < 60000 && beds.length < 62; i++) {
        const [x, y] = spot(), mire = L.swamp(x, y); if (!edge(x, y) || jet(x, y, 14) || E.getRoadDist(x, y) < 26 || !far(beds, x, y, mire > 0.4 ? 34 : 66) || L.beach(x, y) > 4) continue; beds.push([x, y]);
        const n = mire > 0.4 ? 6 + Math.floor(rnd() * 5) : 3 + Math.floor(rnd() * 5);
        for (let k = 0, t = 0; k < n && t < 70; t++) { const rx = Math.round(x + (rnd() + rnd() - 1) * 34), ry = Math.round(y + (rnd() + rnd() - 1) * 26); if (!edge(rx, ry) || jet(rx, ry, 10) || E.getRoadDist(rx, ry) < 22 || !far(reeds, rx, ry, 8) || !far(stones, rx, ry, 9)) continue;
          reeds.push([rx, ry]); k++; props.push({ type: 'reed', x: rx - RW / 2, y: ry - RH + 3, w: RW, h: RH, v: Math.floor(rnd() * 4), wet: (surf(rx - 9, ry) === S.WATER ? 1 : 0) + (surf(rx, ry) === S.WATER ? 2 : 0) + (surf(rx + 9, ry) === S.WATER ? 4 : 0), sortY: ry }); }
      }
      for (let i = 0; i < 40000 && fam.length < 34; i++) {
        const [x, y] = spot(), d = wd(x, y), mire = L.swamp(x, y); if (surf(x, y) !== S.WATER || x > 1440 || y < 1340 || d > -10 || d < (mire > 0.4 ? -60 : -30) || jet(x, y, 30) || !far(fam, x, y, mire > 0.4 ? 34 : 64)) continue; fam.push([x, y]);
        for (let k = 0, t = 0, n = 3 + Math.floor(rnd() * 5); k < n && t < 40; t++) { const lx = Math.round(x + (k ? (rnd() - 0.5) * 56 : 0)), ly = Math.round(y + (k ? (rnd() - 0.5) * 34 : 0)), sz = k === 0 ? 0 : 1 + Math.floor(rnd() * 4);
          if (surf(lx - 10, ly) !== S.WATER || surf(lx + 10, ly) !== S.WATER || surf(lx, ly - 9) !== S.WATER || !leaves.every((q) => Math.abs(q[0] - lx) > 15 || Math.abs(q[1] - ly) > 9) || !far(stones, lx, ly, 20)) continue;
          leaves.push([lx, ly]); k++; const [, w, h] = LEAF[sz]; props.push({ type: 'lily', leaf: sz, flower: (sz < 3 && rnd() < 0.4) ? (rnd() < 0.6 ? 0 : 1) : -1, x: lx - (w >> 1), y: ly - (h >> 1), w, h, sortY: ly - 14, phase: rnd() * 6.28 }); }
      }
    }

    function drawReed(g, p, cx, cy, time) {
      if (!sheet) return;
      const wind = time * 0.36 - (p.x + p.y * 0.4) * 0.0045, f = Math.floor((wind - Math.floor(wind)) * FR);
      const x = Math.round(p.x - cx), y = Math.round(p.y - cy);
      if (p.wet) {                                        // the little ring where the stems leave the water
        const r = Math.sin(time * 2.1 + p.x) > 0 ? 1 : 0;
        if (p.wet & 2) { g.fillStyle = 'rgba(16, 52, 84, 0.45)'; g.fillRect(x + 15, y + RH - 4, 14, 3); }
        g.fillStyle = 'rgba(200, 240, 240, 0.75)';
        if (p.wet & 1) g.fillRect(x + 12 - r, y + RH - 3, 5, 1);
        if (p.wet & 4) g.fillRect(x + 27 + r, y + RH - 3, 5, 1);
        if (p.wet & 2) g.fillRect(x + 17, y + RH - 2, 10, 1);
      }
      g.drawImage(sheet, f * RW, p.v * RH, RW, RH, x, y, RW, RH);
    }
    function drawLily(g, p, cx, cy, time) {
      if (!sheet) return;
      const L = LEAF[p.leaf], x = Math.round(p.x - cx + Math.sin(time * 0.5 + p.phase * 2) * 1.2), y = Math.round(p.y - cy + Math.sin(time * 1.1 + p.phase) * 0.7);
      g.drawImage(sheet, L[0], RH * 4, L[1], L[2], x, y, L[1], L[2]);
      if (p.flower >= 0) { const q = FLOWERS[p.flower]; g.drawImage(sheet, q[0], RH * 4, q[1], q[2], x + ((L[1] - q[1]) >> 1) - 1, y - 4, q[1], q[2]); }
    }
    // a stone standing in water: the waterline cuts it in a curve, not straight across; its foot is wet and dark
    const cuts = {};
    function drawStone(g, p, cx, cy) {
      const key = p.spriteKey + p.h; let c = cuts[key];
      if (!c) {
        const s = PIXEL_ATLAS.sprites[p.spriteKey]; if (!s) return;
        c = cuts[key] = document.createElement('canvas'); c.width = p.w; c.height = p.h;
        const q = c.getContext('2d'); q.drawImage(s, 0, 0);
        for (let x = 0; x < p.w; x++) {
          const u = (x + 0.5 - p.hw) / p.hw, end = Math.round(p.h - p.arc * (1 - Math.sqrt(Math.max(0, 1 - u * u))));
          q.clearRect(x, end, 1, p.h);
          q.globalCompositeOperation = 'source-atop'; q.fillStyle = 'rgba(14, 34, 52, 0.42)'; q.fillRect(x, end - (p.w > 20 ? 3 : 2), 1, 4); q.globalCompositeOperation = 'source-over';
        }
      }
      g.drawImage(c, Math.round(p.x - cx), Math.round(p.y - cy));
    }
    return { build, south, drawReed, drawLily, drawStone, ready: () => !!sheet };
  })();

  /* v0.105b: WIND - the trees move like real trees, by code (no videos): the trunk and the branches stay where they are; only the leaves move,
     and not all together: a wave runs through the crown, so each clump of leaves shifts its own whole pixel at its own moment (as if the wind
     ruffled it). Leaf pixels are found by their colour once per picture (green / teal / yellow-green; berries and the dark outline inside the
     crown go with the leaves), then 6 frames are made for each of 3 strengths of wind and kept (pictures not drawn for a while are freed).
     Each kind moves its own way: willow fronds swing slowly at their tips, birches flutter, pines barely stir. Every 8-16 s a gust crosses
     the world from west to east: the crowns it reaches rustle harder, lean their leaves east and lose a few. */
  const WIND = (() => {
    // per kind: frames per second, leaf push for calm / breeze / gust (px), lean east in a gust (px), vertical share
    const K = { pine: [4.5, [0.7, 1.05, 1.6], 1.0, 0.3], oak: [5, [0.8, 1.2, 1.7], 1.1, 0.45], maple: [5, [0.8, 1.2, 1.7], 1.1, 0.45], birch: [7, [0.95, 1.4, 1.9], 1.2, 0.5], willow: [3.6, [1.1, 1.6, 2.3], 1.5, 0.3], dead: [3, [0.6, 0.9, 1.2], 0.5, 0.6] };
    const NF = 6, PAD = 3;
    let front = -1e5, speed = 0, power = 0, next = 4, last = -1, leaves = [], trees = null, spawnT = 0, budget = 0, sweepT = 0;
    const kind = (it) => it._k || (it._k = (/(pine|oak|maple|birch|willow|dead)/.exec(it.spriteKey || '') || [0, 'oak'])[1]);
    const gust = (x, y) => { const d = x + y * 0.35 - front; return power * Math.exp(-d * d / 52000); };
    function update(time) {
      const dt = last < 0 ? 0 : clamp(time - last, 0, 0.1); last = time;
      if (speed) { front += speed * dt; if (front > CONFIG.WORLD_W + CONFIG.WORLD_H * 0.35 + 600) speed = 0; }
      else if ((next -= dt) < 0) { next = 8 + Math.random() * 8; front = -600; speed = 150 + Math.random() * 90; power = 0.6 + Math.random() * 0.4; }
      return dt;
    }
    // which pixels are leaves
    function leafMask(s) {
      const w = s.width, h = s.height, d = s.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data, L = new Uint8Array(w * h), op = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i++) {
        const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2]; if (d[i * 4 + 3] < 128) continue; op[i] = 1;
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b); if (mx < 34) { op[i] = 2; continue; }          // dark outline: decided below
        if (s._leafL) { if (s._leafL[i]) L[i] = 1; continue; }                                               // v0.123: a recoloured (autumn) crown says itself which pixels are leaves
        if (mx - mn < 14 || (mx > 140 && (mx - mn) / mx < 0.36)) continue;                                   // white, cream or grey bark (birch): never a leaf
        let hu = mx === r ? ((g - b) / (mx - mn)) * 60 : mx === g ? (2 + (b - r) / (mx - mn)) * 60 : (4 + (r - g) / (mx - mn)) * 60; if (hu < 0) hu += 360;
        if (hu > 46 && hu < 200) L[i] = 1; else if ((hu < 14 || hu > 330) && mx > 120 && (mx - mn) / mx > 0.45) op[i] = 3;   // red berries: decided below
      }
      // v0.105d: the trunk is every bark pixel joined to the foot of the tree (8 neighbours, through bark only): it never moves, however thin.
      // Bark not joined to it (pale specks, bits of branch seen between leaves) goes with the leaves. Dark outline next to the trunk stays;
      // the rest of the outline, and berries, go with what is around them.
      const T = new Uint8Array(w * h), st = [];
      for (let y = Math.floor(h * 0.85); y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (op[i] === 1 && !L[i]) { T[i] = 1; st.push(i); } }
      while (st.length) { const i = st.pop(), x = i % w, y = (i / w) | 0;
        for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const X = x + u, Y = y + v; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const k = Y * w + X; if (!T[k] && op[k] === 1 && !L[k]) { T[k] = 1; st.push(k); } } }
      // v0.105e: ...and up into the crown: a pixel touching the trunk whose colour is nearer the bark's than the leaves' (the thin top of a
      // birch, where bark and leaves blend) is trunk too
      { let bn = 0, ln = 0; const B = [0, 0, 0], G = [0, 0, 0];
        for (let i = 0; i < w * h; i++) { const t = T[i] ? B : (L[i] ? G : null); if (!t) continue; t[0] += d[i * 4]; t[1] += d[i * 4 + 1]; t[2] += d[i * 4 + 2]; if (T[i]) bn++; else ln++; }
        if (bn && ln) { for (let c = 0; c < 3; c++) { B[c] /= bn; G[c] /= ln; } }
        if (bn && ln && B[0] + B[1] + B[2] > 420) {     // pale bark only (birch): dark bark grows into dark willow fronds
          const dd = (i, C) => (d[i * 4] - C[0]) ** 2 + (d[i * 4 + 1] - C[1]) ** 2 + (d[i * 4 + 2] - C[2]) ** 2;
          for (let i = 0; i < w * h; i++) if (T[i]) st.push(i);
          while (st.length) { const i = st.pop(), x = i % w, y = (i / w) | 0;
            for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const X = x + u, Y = y + v; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const k = Y * w + X;
              if (!T[k] && op[k] === 1 && dd(k, B) < dd(k, G) * 0.8) { T[k] = 1; st.push(k); } } } } }
      const out = L.slice();
      for (let i = 0; i < w * h; i++) if (T[i]) out[i] = 0; else if (op[i] === 1 && !L[i]) out[i] = 1;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x; if (op[i] < 2) continue;
        if (op[i] === 2 && ((x > 0 && T[i - 1]) || (x < w - 1 && T[i + 1]) || (y > 0 && T[i - w]) || (y < h - 1 && T[i + w]))) continue;
        let n = 0, l = 0;
        for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) { const X = x + u, Y = y + v; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const k = Y * w + X; if (op[k] === 1 && k !== i) { n++; l += out[k]; } }
        if (n && l / n > 0.5) out[i] = 1;
      }
      // how far each pixel is from the trunk (0..3): leaves right against it barely move, so nothing tears where wood meets leaves
      const D = new Uint8Array(w * h).fill(3); for (let i = 0; i < w * h; i++) if (T[i]) D[i] = 0;
      for (let r = 1; r < 3; r++) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (D[i] <= r) continue; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const X = x + u, Y = y + v; if (X >= 0 && Y >= 0 && X < w && Y < h && D[Y * w + X] === r - 1) D[i] = r; } }
      return { d, L: out, D, w, h };
    }
    // a picture's 18 frames are made a few at a time (never a stall when one walks into the woods); until then it is drawn still
    const cache = new Map();
    function start(it, s) {
      const k = K[kind(it)], M = leafMask(s), w = M.w, h = M.h, W = w + PAD * 2, H = h + PAD * 2, wil = kind(it) === 'willow', mid = w / 2, n = W * H;
      const base = new Uint8ClampedArray(n * 4), wg = new Float32Array(n), s1 = new Float32Array(n), c1 = new Float32Array(n), s2 = new Float32Array(n), c2 = new Float32Array(n), s3 = new Float32Array(n), c3 = new Float32Array(n);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (M.d[i * 4 + 3] >= 128 && !M.L[i]) base.set(M.d.subarray(i * 4, i * 4 + 4), ((y + PAD) * W + x + PAD) * 4); }
      for (let y = 0, q = 0; y < H; y++) for (let x = 0; x < W; x++, q++) {
        const sx = x - PAD, sy = y - PAD, up = clamp(1 - sy / h, 0, 1), a = sx * 0.33 + sy * 0.21, b = sx * 0.17 - sy * 0.29;
        wg[q] = (wil ? 0.45 + 0.55 * clamp(Math.abs(sx - mid) / mid, 0, 1) * (0.6 + 0.4 * (1 - up)) : 0.35 + 0.65 * up) * (sx < 0 || sy < 0 || sx >= w || sy >= h ? 1 : [0, 0.4, 0.75, 1][M.D[sy * w + sx]]);
        s1[q] = Math.sin(a); c1[q] = Math.cos(a); s2[q] = Math.sin(b + 1.1); c2[q] = Math.cos(b + 1.1); s3[q] = Math.sin(b + 2.2); c3[q] = Math.cos(b + 2.2);
      }
      return { k, M, w, h, W, H, base, wg, s1, c1, s2, c2, s3, c3, set: [], used: 0 };
    }
    function frame(e) {
      const n = e.set.length, lv = Math.floor(n / NF), f = n % NF, k = e.k, M = e.M, w = e.w, h = e.h, W = e.W, H = e.H;
      const im = new ImageData(new Uint8ClampedArray(e.base), W, H), q = im.data, A = k[1][lv], bias = lv ? k[2] * (lv === 1 ? 0.45 : 1) : 0, t = f / NF * 6.2832;
      const st = Math.sin(t), ct = Math.cos(t), s2t = Math.sin(2 * t), c2t = Math.cos(2 * t), V = k[3];
      for (let y = 0, p = 0; y < H; y++) for (let x = 0; x < W; x++, p++) {
        const g = e.wg[p];
        const dx = Math.round(g * (A * (0.65 * (st * e.c1[p] + ct * e.s1[p]) + 0.35 * (s2t * e.c2[p] + c2t * e.s2[p])) + bias));
        const dy = Math.round(g * A * V * (st * e.c3[p] + ct * e.s3[p]));
        const X = x - PAD - dx, Y = y - PAD - dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        const i = Y * w + X; if (!M.L[i]) continue;
        const o = p * 4; q[o] = M.d[i * 4]; q[o + 1] = M.d[i * 4 + 1]; q[o + 2] = M.d[i * 4 + 2]; q[o + 3] = 255;
      }
      const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').putImageData(im, 0, 0); e.set.push(c);
      if (e.set.length === NF * 3) { e.base = e.wg = e.s1 = e.c1 = e.s2 = e.c2 = e.s3 = e.c3 = e.M = null; }
    }
    function drawTree(g, s, x, y, it, time) {
      let e = cache.get(it.spriteKey);
      if (!e) { if (budget < 3) { g.drawImage(s, x, y); return; } budget -= 3; e = start(it, s); cache.set(it.spriteKey, e); }
      e.used = time;
      while (e.set.length < NF * 3 && budget > 0) { budget--; frame(e); }
      if (e.set.length < NF * 3) { g.drawImage(s, x, y); return; }
      const k = e.k, ph = it._ph !== undefined ? it._ph : (it._ph = hash2D(it.cx | 0, it.cy | 0) / 255 * NF), gs = gust(it.cx, it.cy);
      const lv = gs > 0.55 ? 2 : (gs > 0.2 ? 1 : 0), f = Math.floor(time * k[0] * (1 + lv * 0.35) + ph) % NF;
      g.drawImage(e.set[lv * NF + f], x - PAD, y - PAD);
    }
    // once a frame: one new picture may be prepared; pictures unused for 40 s are freed
    function tick(time) {
      budget = 3;
      if (time - sweepT > 10) { sweepT = time; for (const [key, e] of cache) if (time - e.used > 40) cache.delete(key); }
    }
    // leaves torn off by a gust, falling and drifting east, then lying a moment on the ground
    function air(g, cx, cy, vw, vh, time) {
      const dt = update(time); tick(time); if (SNAP_OK()) return;
      if (!trees) trees = WORLD_GEN.getProps().filter((p) => p.type === 'tree' && kind(p) !== 'pine');
      if (power > 0.05 && speed && (spawnT -= dt) < 0 && leaves.length < 14) {
        spawnT = 0.12;
        for (let i = 0; i < 5; i++) {
          const t = trees[Math.floor(Math.random() * trees.length)];
          if (t.cx < cx - 40 || t.cx > cx + vw + 40 || t.cy < cy || t.y > cy + vh || gust(t.cx, t.cy) < 0.4) continue;
          leaves.push({ x: t.cx + (Math.random() - 0.5) * t.w * 0.6, y: t.y + t.h * (0.15 + Math.random() * 0.35), gy: t.cy + Math.random() * 22, vx: 16 + Math.random() * 18, ph: Math.random() * 6.3, c: [2, 2, 0, 1][Math.floor(Math.random() * 4)], age: 0 });
          break;
        }
      }
      const SP = PIXEL_ATLAS.sprites;
      for (const l of leaves) {
        l.age += dt;
        if (l.y < l.gy) { l.x += (l.vx + 30 * gust(l.x, l.y)) * dt; l.y += (9 + 4 * Math.sin(time * 3 + l.ph)) * dt; if (l.y >= l.gy) l.land = l.age; }
        const s = SP['lk_leaf' + l.c + (l.land ? 0 : Math.floor(time * 4 + l.ph) % 3)]; if (!s) continue;
        const x = Math.round(l.x + (l.land ? 0 : Math.sin(time * 2.4 + l.ph) * 4) - cx), y = Math.round(l.y - cy);
        if (x < -4 || y < -4 || x > vw + 4 || y > vh + 4) continue;
        if (l.land) g.globalAlpha = clamp(1 - (l.age - l.land - 3) / 2, 0, 1);
        g.drawImage(s, x - 1, y - 1); g.globalAlpha = 1;
      }
      leaves = leaves.filter((l) => l.age < 40 && (!l.land || l.age - l.land < 5));
    }
    let SNAP_OK = () => false;
    return { leafMask, drawTree, air, tick, gustAt: gust, size: () => cache.size, setSnap: (f) => { SNAP_OK = f; }, _gust: () => { if (!speed) next = 0; return leaves.length; } };
  })();

  const TROUT_B64 = "@17:2";   // v0.125: assets/lake/leap/trout_leap_sheet.png
  const LAKE_B64 = "@17:3";
  const LAKE_CELLS = {"dead1":[0,0,66,93,55,85],"dead2":[67,0,53,77,20,71],"dead3":[121,0,46,60,8,55],"post_lamp":[168,0,18,37,4,35],"boat":[77,94,63,22,31,20],"post":[210,94,9,18,4,16],"frog1":[103,119,11,8,5,6],"frog2":[115,119,11,8,5,6],"frog3":[127,119,15,7,7,5],"leaf00":[143,119,3,3,1,1],"leaf01":[147,119,4,3,1,1],"leaf02":[152,119,3,3,1,1],"leaf10":[156,119,3,3,1,1],"leaf11":[160,119,4,3,1,1],"leaf12":[165,119,3,3,1,1],"leaf20":[169,119,3,3,1,1],"leaf21":[173,119,4,3,1,1],"leaf22":[178,119,3,3,1,1],"leaf30":[182,119,3,3,1,1],"leaf31":[186,119,4,3,1,1],"leaf32":[191,119,3,3,1,1]};   // tools/build_lake.py: x, y, w, h, anchor
  /* v0.104: LAKELIFE - the forest lake's own things (dead trees, the jetty's posts and lantern, the boat) and all that moves there */
  const LAKELIFE = (() => {
    LATER.add(() => { const img = new Image(); img.onload = () => {
        const SP = PIXEL_ATLAS.sprites, cut = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
        for (const k in LAKE_CELLS) { const [x, y, w, h, ax, ay] = LAKE_CELLS[k], c = cut(w, h); c.getContext('2d').drawImage(img, x, y, w, h, 0, 0, w, h); c._ax = ax; c._ay = ay; SP['lk_' + k] = c; }
        // the swamp's willows: the same trees, murkier
        const murky = () => { let left = 0; for (const n of ['willow1', 'willow2', 'willow3']) { const s = SP['fl_' + n]; if (!s) { left++; continue; } if (SP['lk_' + n]) continue;
            const c = cut(s.width, s.height), q = c.getContext('2d', { willReadFrequently: true }); q.drawImage(s, 0, 0); const im = q.getImageData(0, 0, c.width, c.height), d = im.data;
            for (let i = 0; i < d.length; i += 4) if (d[i + 3] && d[i + 1] > d[i + 2] + 18 && d[i + 1] >= d[i] - 6) { d[i] = d[i] * 0.60 + 8; d[i + 1] = d[i + 1] * 0.66; d[i + 2] = d[i + 2] * 0.72 + 10; } else if (d[i + 3]) { d[i] *= 0.78; d[i + 1] *= 0.80; d[i + 2] *= 0.84; }
            q.putImageData(im, 0, 0); SP['lk_' + n] = c; }
          if (left) setTimeout(murky, 300); };
        murky();
      }; img.src = IMG(LAKE_B64); });
    const thing = (props, k, x, y, o) => { const c = LAKE_CELLS[k]; props.push(Object.assign({ type: 'flora', spriteKey: 'lk_' + k, x: x - c[4], y: y - c[5], w: c[2], h: c[3], bx: x, by: y, sortY: y }, o)); };
    function dead(props, colliders, x, y, v) {
      const k = 'dead' + (v + 1), c = LAKE_CELLS[k];
      props.push({ type: 'tree', spriteKey: 'lk_' + k, x: x - c[4], y: y - c[5], w: c[2], h: c[3], cx: x, cy: y, canopyW: c[2] * 0.7, canopyH: c[3] * 0.8, sortY: y, foot: 1 });
      colliders.push({ x: x - 6, y: y - 6, w: 12, h: 7 });
    }
    function place(props, colliders, E) {
      const J = FOREST_LAKE.JETTY, yd = J.y1 + J.dh, rnd = createRNG(10477), surf = (x, y) => E.surfaceMap[Math.round(y) * E.W + Math.round(x)];
      // the jetty: posts along the walkway, on the deck's corners, the lantern at its end, the boat beside it
      // v0.133: the posts and the lantern are in the jetty's picture now (JETTY_PIC; the lantern later); the boat is moored at the deck's right side
      // v0.135: the new rowboat floats alongside the deck's right side, its bow tied to the front-right bollard (to step into it from the deck, later)
      { const B = BOAT_PIC, x = B.at[0] - B.ring[0], y = B.at[1] - B.ring[1]; props.push({ type: 'boat', spriteKey: 'boat_img', x, y, w: B.w, h: B.h, bx: x + B.w / 2, by: y + B.keel, sortY: y + B.h, wet: 1 }); }
      // the swamp's drowned trees
      const at = [];
      for (let i = 0; i < 6000 && at.length < 11; i++) {
        const x = Math.round(440 + rnd() * 320), y = Math.round(1430 + rnd() * 350), d = E.getWaterDist(x, y);
        if (surf(x, y) !== E.SURF.WATER || d > -9 || d < -46 || FOREST_LAKE.swamp(x, y) < 0.5 || at.some((q) => Math.hypot(q[0] - x, q[1] - y) < 50)) continue;
        at.push([x, y]); dead(props, colliders, x, y, at.length % 3);
      }
    }

    /* ---------------- what moves ---------------- */
    const SURF = CONFIG.SURF, wetAt = (x, y) => WORLD_GEN.getSurfaceType(x, y) === SURF.WATER, wd = (x, y) => WORLD_GEN.getWaterDist(x, y);
    let last = -1, dt = 0, made = false; const rnd = createRNG(90210);
    let shoal = [], drift = [], falling = [], rings = [], flies = [], frogs = [], fallIn = 1, croakIn = 4;   // v0.125: the leaps are TROUT's now
    const ring = (x, y, r, w) => { if (rings.length < 24) rings.push({ x, y, r: r || 10, age: -(w || 0) }); };
    function make() {
      made = true;
      const spot = (a, b, f) => { for (let i = 0; i < 400; i++) { const x = 450 + rnd() * 1040, y = 1340 + rnd() * 460, d = wd(x, y); if (wetAt(x, y) && d <= a && d >= b && (!f || f(x, y))) return [x, y]; } return null; };
      for (let i = 0; i < 14; i++) { const p = spot(-20, -60); if (p) shoal.push({ x: p[0], y: p[1], a: rnd() * 6.28, len: i < 4 ? 15 : 8 + Math.floor(rnd() * 5), v: 7 + rnd() * 6, ph: rnd() * 6, turn: 0, rise: 4 + rnd() * 20, dash: 0 }); }
      for (let i = 0; i < 54; i++) { const p = i < 34 ? spot(-3.5, -13) : spot(-16, -60); if (p) drift.push({ x: p[0], y: p[1], c: Math.floor(rnd() * 4), j: Math.floor(rnd() * 3), ph: rnd() * 6.28, amp: i < 34 ? 2 : 9 }); }
      for (let i = 0; i < 9; i++) { const p = spot(-4, -24); if (p) flies.push({ x: p[0], y: p[1], hx: p[0], hy: p[1], tx: p[0], ty: p[1], wait: rnd() * 2, c: i % 3, a: 0 }); }
      const pads = WORLD_GEN.getProps().filter((p) => p.type === 'lily' && p.leaf < 3 && p.flower < 0 && p.y > 1300);
      for (let i = 0; i < 12 && pads.length; i++) { const p = pads.splice(Math.floor(rnd() * pads.length), 1)[0]; frogs.push({ p, x: p.x + p.w / 2, y: p.y + p.h / 2, flip: rnd() < 0.5, ph: rnd() * 6, gone: 0, hop: -1 }); }
    }
    const near = (cx, cy, vw, vh) => cy + vh > 1300 && cx < 1580 && cx + vw > 400;

    function step(cx, cy, vw, vh, time, tod) {
      dt = last < 0 ? 0 : clamp(time - last, 0, 0.1); last = time;
      const P = PLAYER.state, seen = (x, y, m) => x > cx - m && x < cx + vw + m && y > cy - m && y < cy + vh + m, loud = (x, y) => clamp(1 - Math.hypot(x - P.x, y - P.y) / 260, 0, 1);
      // fish under the surface
      for (const f of shoal) {
        f.turn += (rnd() - 0.5) * dt * 5; f.turn *= 1 - dt * 0.6; f.dash = Math.max(0, f.dash - dt);
        const hx = f.x + Math.cos(f.a) * 30, hy = f.y + Math.sin(f.a) * 22;
        if (!wetAt(hx, hy) || wd(hx, hy) > -13 || hx > 1470 || hx < 700) { const c = Math.atan2(1580 - f.y, 1120 - f.x); f.turn = Math.sin(c - f.a) >= 0 ? 1.7 : -1.7; }
        const pd = Math.hypot(P.x - f.x, P.y - f.y); if (pd < 54 && f.dash <= 0 && pd > 1) { f.a = Math.atan2(f.y - P.y, f.x - P.x); f.dash = 0.9; }
        f.a += f.turn * dt; const sp = f.v * (f.dash > 0 ? 4 : 1), nx = f.x + Math.cos(f.a) * sp * dt, ny = f.y + Math.sin(f.a) * sp * 0.75 * dt;
        if (wetAt(nx, ny) && wd(nx, ny) < -8) { f.x = nx; f.y = ny; } else f.a += 2.4 * dt;
        f.ph += dt * (f.dash > 0 ? 18 : 6.5);
        if ((f.rise -= dt) < 0) { f.rise = 7 + rnd() * 22; if (seen(f.x, f.y, 0)) { ring(f.x, f.y, 8); ring(f.x, f.y, 5, 0.3); } }
      }
      // leaves come down
      if ((fallIn -= dt) < 0 && falling.length < 9) {
        fallIn = 1.1 + rnd() * 2.2;
        for (let i = 0; i < 12; i++) { const x = cx + rnd() * vw, y = cy + rnd() * vh; if (wetAt(x, y) && wd(x, y) > -54) { falling.push({ x, y, z: 70 + rnd() * 40, c: Math.floor(rnd() * 4), ph: rnd() * 6, age: 0 }); break; } }
      }
      for (const l of falling) { if (l.z > 0) { l.z -= 17 * dt; if (l.z <= 0) { l.z = 0; l.x += Math.sin(l.ph + time * 1.9) * 8; if (wetAt(l.x, l.y)) ring(l.x, l.y, 6); else l.age = 99; } } else { l.age += dt; l.x += 2.2 * dt; l.y += Math.sin(time * 0.5 + l.ph) * 0.8 * dt; } }
      falling = falling.filter((l) => l.age < 16);
      for (const r of rings) r.age += dt; rings = rings.filter((r) => r.age < 1.5);
      // dragonflies
      for (const d of flies) {
        if ((d.wait -= dt) < 0) { d.wait = 0.7 + rnd() * 1.8; for (let i = 0; i < 6; i++) { const x = d.hx + (rnd() - 0.5) * 90, y = d.hy + (rnd() - 0.5) * 60; if (wetAt(x, y)) { d.tx = x; d.ty = y; break; } } d.a = Math.atan2(d.ty - d.y, d.tx - d.x); }
        const k = 1 - Math.exp(-dt * 5.5); d.x += (d.tx - d.x) * k; d.y += (d.ty - d.y) * k;
      }
      // frogs
      for (const f of frogs) {
        const pd = Math.hypot(P.x - f.x, P.y - f.y);
        if (f.hop >= 0) { f.hop += dt / 0.42; if (f.hop >= 1) { f.hop = -1; f.gone = 18 + rnd() * 14; ring(f.x + f.hx, f.y + f.hy, 11); ring(f.x + f.hx, f.y + f.hy, 7, 0.2); for (let n = 0; n < 6; n++) splash(f.x + f.hx, f.y + f.hy); AUDIO.playPlop(0.2 * loud(f.x, f.y)); } }
        else if (f.gone > 0) { f.gone -= dt; if (f.gone <= 0 && pd < 110) f.gone = 3; }
        else if (pd < 50 && seen(f.x, f.y, 20)) { const a = Math.atan2(f.y - P.y, f.x - P.x); f.hx = Math.cos(a) * 22; f.hy = Math.sin(a) * 14; if (!wetAt(f.x + f.hx, f.y + f.hy)) { f.hx = -f.hx; f.hy = -f.hy; } f.flip = f.hx > 0; f.hop = 0; }
      }
      const dusk = Math.max(tod.darkAlpha, tod.fireflies || 0);
      if ((croakIn -= dt) < 0) { croakIn = (dusk > 0.3 ? 1.2 : 5) + rnd() * (dusk > 0.3 ? 3 : 9); const f = frogs[Math.floor(rnd() * frogs.length)]; if (f && f.gone <= 0 && f.hop < 0) { const v = loud(f.x, f.y); if (v > 0.05) { const n = rnd() < 0.3 ? 2 : 1; if (AMBIENCE.has('frog')) AMBIENCE.croak(f.x, f.y, f.rate || (f.rate = 0.85 + rnd() * 0.3), dusk > 0.3 ? 0.5 : 0.28, n); else AUDIO.playCroak(v * (dusk > 0.3 ? 0.11 : 0.06)); f.puff = 0.5 * n; } } }   // v0.114: the recorded croak, from where the frog sits, its own voice
      for (const f of frogs) if (f.puff > 0) f.puff -= dt;
    }
    function splash(x, y) { PARTICLES.bursts.push({ x: x + (rnd() - 0.5) * 7, y: y - 1, vx: (rnd() - 0.5) * 34, vy: -18 - rnd() * 24, gravity: 84, life: 0.35 + rnd() * 0.25, maxLife: 0.6, size: 1, color: ['#eef9ff', '#c4e7f7', '#94cde8'][Math.floor(rnd() * 3)] }); }

    // on the water, under everything else: fish, rings, leaves, the lantern's light
    function drawWater(g, cx, cy, vw, vh, time, tod) {
      const main = WATER.main();
      if (!near(cx, cy, vw, vh)) { last = -1; if (main && cx + vw > 1200) riverLeaves(g, main, cx, cy, vw, vh, time); return; }
      if (!WATER.ready()) return;
      if (!made) make();
      step(cx, cy, vw, vh, time, tod);
      for (const f of shoal) {
        if (f.x < cx - 30 || f.x > cx + vw + 30 || f.y < cy - 20 || f.y > cy + vh + 20) continue;
        const c = Math.cos(f.a), s = Math.sin(f.a) * 0.8, L = f.len, W = L * 0.17; g.fillStyle = 'rgba(8, 30, 58, 0.36)';
        const cells = new Set();
        for (let k = 0; k <= L; k += 0.5) {
          const u = k / L, wag = Math.sin(f.ph - u * 4.2) * u * u * L * 0.2, w = u < 0.78 ? W * Math.sin(Math.PI * Math.min(1, u * 0.95 + 0.14)) + 0.4 : (u - 0.78) / 0.22 * W * 0.9 + 0.3;
          const X = f.x - c * k - s * wag - cx, Y = f.y - s * k + c * wag - cy;
          for (let q = -w; q <= w; q += 0.7) { const x = Math.round(X - s * q), y = Math.round(Y + c * q * 0.85); cells.add(x * 4096 + y); }
        }
        for (const v of cells) { const x = Math.floor(v / 4096), y = v - x * 4096; if (y >= 0 && wetAt(x + cx, y + cy)) g.fillRect(x, y, 1, 1); }
      }
      // the lantern on the water
      for (const l of lights(tod)) {
        const x0 = l.x - cx, y0 = FOREST_LAKE.JETTY.y1 + FOREST_LAKE.JETTY.dh + 9 - cy; if (x0 < -20 || x0 > vw + 20) continue;
        for (let k = 0; k < 34; k += 2) { const w = 3 + k * 0.12 + Math.sin(time * 3.1 + k * 0.9) * 2, a = l.a * (1 - k / 34) * 0.5; if (Math.sin(time * 2.3 + k * 1.7) < -0.55) continue; g.fillStyle = `rgba(255, 206, 110, ${a.toFixed(2)})`; g.fillRect(Math.round(x0 - w / 2 + Math.sin(time * 1.7 + k * 0.5) * 1.6), Math.round(y0 + k), Math.round(w), 1); }
      }
      for (const r of rings) {
        if (r.age < 0) continue; const t = r.age / 1.5, rx = 2 + t * r.r, ry = rx * 0.42; g.fillStyle = `rgba(226, 248, 250, ${((1 - t) * 0.7).toFixed(2)})`;
        const n = Math.max(10, Math.round(rx * 4)); let px = null; for (let i = 0; i < n; i++) { const a = i / n * 6.283, x = Math.round(r.x - cx + Math.cos(a) * rx), y = Math.round(r.y - cy + Math.sin(a) * ry); if (px === x * 999 + y) continue; px = x * 999 + y; if (wetAt(x + cx, y + cy)) g.fillRect(x, y, 1, 1); }
      }
      if (main) riverLeaves(g, main, cx, cy, vw, vh, time);
      for (const l of drift) leaf(g, l.c, (l.j + Math.floor(time * 0.1 + l.ph)) % 3, l.x + Math.sin(time * 0.13 + l.ph) * l.amp - cx, l.y + Math.cos(time * 0.10 + l.ph * 2) * l.amp * 0.5 - cy, vw, vh);
      for (const l of falling) if (l.z <= 0) { g.globalAlpha = clamp((16 - l.age) / 3, 0, 1); leaf(g, l.c, Math.floor(l.ph) % 3, l.x - cx, l.y - cy, vw, vh); g.globalAlpha = 1; } else { g.fillStyle = 'rgba(10, 34, 60, 0.28)'; g.fillRect(Math.round(l.x - cx + Math.sin(l.ph + time * 1.9) * 8), Math.round(l.y - cy), 2, 1); }
    }
    function leaf(g, c, j, x, y, vw, vh) {
      if (x < -4 || y < -4 || x > vw + 4 || y > vh + 4) return; const s = PIXEL_ATLAS.sprites['lk_leaf' + c + j]; if (!s) return; x = Math.round(x); y = Math.round(y);
      g.fillStyle = 'rgba(10, 40, 70, 0.3)'; g.fillRect(x - 1, y + 2, 3, 1); g.drawImage(s, x - 1, y - 1);
    }
    // leaves carried by the river, all the way to the lake
    function riverLeaves(g, P, cx, cy, vw, vh, time) {
      const n = 34;
      for (let i = 0; i < n; i++) {
        const u = (i / n + hash2D(i, 3) / 2550 + time * 18 / P.length) % 1, k = Math.floor(u * (P.length - 1)), p = P[k], v = (hash2D(i, 77) / 127.5 - 1) * p[4] * 0.6 + Math.sin(time * 0.5 + i) * 3, x = p[0] + p[2] * v, y = p[1] + p[3] * v;
        if (x < cx - 4 || y < cy - 4 || x > cx + vw + 4 || y > cy + vh + 4 || !wetAt(x, y) || !wetAt(x, y - 3)) continue;
        if (u > 0.97) g.globalAlpha = (1 - u) / 0.03; leaf(g, i % 4, Math.floor(time * 0.5 + i) % 3, x - cx, y - cy, vw, vh); g.globalAlpha = 1;
      }
    }

    // above it: leaves in the air, frogs, dragonflies, the mist
    let mistTile = null, mistMask = null, mc = null;
    function drawAir(g, cx, cy, vw, vh, time, tod) {
      if (!made || !near(cx, cy, vw, vh)) return;
      const SP = PIXEL_ATLAS.sprites;
      for (const f of frogs) {
        if (f.gone > 0 && f.hop < 0) continue; const t = Math.max(0, f.hop), s = SP[f.hop >= 0 ? 'lk_frog3' : (f.puff > 0 || Math.sin(time * 2.2 + f.ph) > 0.93 ? 'lk_frog2' : 'lk_frog1')]; if (!s) continue;
        const bob = f.hop < 0 ? Math.sin(time * 1.1 + f.p.phase) * 0.7 : 0, sx = f.hop < 0 ? Math.sin(time * 0.5 + f.p.phase * 2) * 1.2 : 0;
        const x = Math.round(f.x + sx + (f.hx || 0) * t - cx), y = Math.round(f.y - 1 + bob + (f.hy || 0) * t - Math.sin(Math.PI * t) * 12 - cy); if (x < -12 || y < -12 || x > vw + 12 || y > vh + 12) continue;
        if (f.flip) { g.save(); g.translate(x, y); g.scale(-1, 1); g.drawImage(s, -s._ax, -s._ay); g.restore(); } else g.drawImage(s, x - s._ax, y - s._ay);
      }
      for (const l of falling) if (l.z > 0) leafAir(g, l, cx, cy, vw, vh, time);
      if (tod.darkAlpha < 0.35) for (const d of flies) {
        const x = Math.round(d.x - cx), y = Math.round(d.y - cy - 9 + Math.sin(time * 3 + d.c) * 1.3); if (x < -6 || y < -6 || x > vw + 6 || y > vh + 8) continue;
        g.fillStyle = 'rgba(10, 34, 60, 0.22)'; g.fillRect(x - 2, y + 10, 4, 1);
        const l = Math.cos(d.a) < 0 ? -1 : 1, C = [['#1f5f86', '#4cc3dc'], ['#8a2f2a', '#e0603c'], ['#2f6a34', '#86c84a']][d.c];
        g.fillStyle = Math.floor(time * 22 + d.c) & 1 ? 'rgba(240, 252, 255, 0.8)' : 'rgba(220, 244, 252, 0.45)'; if (Math.floor(time * 22 + d.c) & 1) { g.fillRect(x - 1, y - 3, 1, 3); g.fillRect(x + 1, y - 3, 1, 3); } else { g.fillRect(x - 2, y - 1, 2, 1); g.fillRect(x + 1, y + 1, 2, 1); g.fillRect(x - 1, y - 2, 1, 1); }
        g.fillStyle = C[0]; g.fillRect(x - l * 4 - (l < 0 ? 0 : 0), y, 1, 1); g.fillRect(Math.min(x, x - l * 3), y, 4, 1); g.fillStyle = C[1]; g.fillRect(x, y, 1, 1); g.fillRect(x + l, y, 1, 1);
      }
      mist(g, cx, cy, vw, vh, time, tod);
    }
    function leafAir(g, l, cx, cy, vw, vh, time) { const s = PIXEL_ATLAS.sprites['lk_leaf' + l.c + (Math.floor(time * 3 + l.ph) % 3)]; if (s) g.drawImage(s, Math.round(l.x + Math.sin(l.ph + time * 1.9) * 8 - cx), Math.round(l.y - l.z - cy + Math.abs(Math.sin(l.ph + time * 1.9)) * -3)); }

    // mist: low soft banks over the swamp by night and at dawn, thin over the lake at dawn; whole pixels, four strengths
    function mistMake() {
      const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'), im = g.createImageData(256, 128), h = (x, y, sx, sy) => { const n = (i, j) => hash2D(((i % sx) + sx) % sx * 7 + 3, ((j % sy) + sy) % sy * 13 + 5) / 255, fx = x / 256 * sx, fy = y / 128 * sy, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (n(i, j) * (1 - a) + n(i + 1, j) * a) * (1 - b) + (n(i, j + 1) * (1 - a) + n(i + 1, j + 1) * a) * b; };
      for (let y = 0; y < 128; y++) for (let x = 0; x < 256; x++) { const v = h(x, y, 4, 6) * 0.55 + h(x, y, 9, 14) * 0.3 + h(x, y, 22, 30) * 0.15, q = clamp((v - 0.42) * 3.4, 0, 1), o = (y * 256 + x) * 4; im.data[o] = 214; im.data[o + 1] = 228; im.data[o + 2] = 226; im.data[o + 3] = Math.round(q * 9) / 9 * 150; }
      g.putImageData(im, 0, 0); mistTile = c;
      const L = FOREST_LAKE, K = 6, w = Math.ceil((L.X1 - L.X0) / K), hh = Math.ceil((L.Y1 - L.Y0) / K);
      mistMask = [0, 1].map((k) => { const m = document.createElement('canvas'); m.width = w; m.height = hh; const q = m.getContext('2d'), d = q.createImageData(w, hh);
        for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) { const X = L.X0 + x * K, Y = L.Y0 + y * K, e = clamp((34 - wd(X, Y)) / 46, 0, 1) * clamp((X - L.X0) / 60, 0, 1) * clamp((L.X1 - X) / 60, 0, 1) * clamp((Y - 1310) / 40, 0, 1), sw = clamp((760 - X) / 120, 0, 1); d.data[(y * w + x) * 4 + 3] = 255 * e * (k ? 1 : sw); }
        q.putImageData(d, 0, 0); return m; });
    }
    function mist(g, cx, cy, vw, vh, time, tod) {
      const h = CLOCK.minuteOfDay() / 60, dawn = clamp((h - 4) / 1.2, 0, 1) * clamp((8.2 - h) / 1.6, 0, 1), night = h > 12 ? clamp((h - 20.6) / 1.4, 0, 1) : clamp((5.5 - h) / 1, 0, 1);
      const a = [0.55 * Math.max(dawn, night), 0.45 * dawn];
      if (Math.max(a[0], a[1]) < 0.03 || (a[1] < 0.03 && cx > 800)) return;
      if (!mistTile) mistMake();
      // painted at a third of the size, eight times a second (a phone must not pay for it every frame)
      const L = FOREST_LAKE, K = 3, w = Math.ceil(vw / K) + 2, hh = Math.ceil(vh / K) + 2, ox = Math.floor(cx / K), oy = Math.floor(cy / K), tk = Math.floor(time * 8);
      if (!mc) mc = [0, 1].map(() => document.createElement('canvas'));
      for (let k = 0; k < 2; k++) {
        if (a[k] < 0.03 || (k === 0 && cx > 800)) continue;
        const c = mc[k];
        if (c.width !== w || c.height !== hh) { c.width = w; c.height = hh; c._k = ''; }
        const key = ox + '|' + oy + '|' + tk;
        if (c._k !== key) {
          c._k = key; const q = c.getContext('2d'); q.globalCompositeOperation = 'source-over'; q.globalAlpha = 1; q.clearRect(0, 0, w, hh);
          for (const [sp, dy, al] of [[1.8, 0, 1], [-1.1, 47, 0.7]]) { const x0 = -((Math.floor(ox + tk / 8 * sp) % 256) + 256) % 256, y0 = -(((oy + dy) % 128) + 128) % 128; q.globalAlpha = al; for (let y = y0; y < hh; y += 128) for (let x = x0; x < w; x += 256) q.drawImage(mistTile, x, y); }
          q.globalAlpha = 1; q.globalCompositeOperation = 'destination-in'; q.imageSmoothingEnabled = true; q.drawImage(mistMask[k], Math.round(L.X0 / K) - ox, Math.round(L.Y0 / K) - oy, mistMask[k].width * 2, mistMask[k].height * 2);
        }
        g.globalAlpha = a[k]; g.imageSmoothingEnabled = false; g.drawImage(c, ox * K - cx, oy * K - cy, w * K, hh * K); g.globalAlpha = 1;
      }
    }
    const LAMP = { x: FOREST_LAKE.JETTY.x + FOREST_LAKE.JETTY.dw + 6, y: FOREST_LAKE.JETTY.y1 + FOREST_LAKE.JETTY.dh - 24 };
    function lights(tod) { if (!LANTERN_ON) return []; const a = clamp((tod.darkAlpha - 0.08) / 0.3, 0, 1); return a > 0.03 ? [{ x: LAMP.x, y: LAMP.y, r: 92, a }] : []; }
    return { place, dead, drawWater, drawAir, lights, _t: () => ({ shoal, frogs, leapNow: () => TROUT.leapNow(), mist: () => !!mistTile }) };
  })();

  /* v0.125: TROUT - one real rainbow trout leap, from a Gemini green-screen video (tools/build_trout_leap.py). The video gives only
     the POSE (61 frames: the body turning and flexing from take-off to dive, head to the left); the code throws it on a real
     parabola, so it rises out of the water and goes back in by itself (what is below the water line is not drawn). The water
     answers: a swirl just before, a splash and rings where it breaks out, drops off its tail that ring where they fall, its
     shadow on the water under it, then a crown of spray, foam and wide rings where it dives.
     The farm pond: two trout swim in it as shadows; one dashes, leaps from where it is, and swims on from where it dived.
     The lake: a trout leaps now and then where one looks (not in the swamp). Size: 22 px long (half the farmer's height). */
  const TROUT = (() => {
    const C = 28, N = 61, PEAK = 35, frames = [];
    LATER.add(() => { const img = new Image(); img.onload = () => { for (let i = 0; i < N; i++) { const c = document.createElement('canvas'); c.width = C; c.height = C; c.getContext('2d').drawImage(img, i * C, 0, C, C, 0, 0, C, C); frames.push(c); } }; img.src = IMG(TROUT_B64); });
    const SURF = CONFIG.SURF, wetAt = (x, y) => WORLD_GEN.getSurfaceType(x, y) === SURF.WATER, wd = (x, y) => WORLD_GEN.getWaterDist(x, y);
    const rnd = createRNG(4711), PA = { cx: 1376, cy: 852, rx: 108, ry: 74 }, PB = { cx: 1476, cy: 878, rx: 86, ry: 66 }, P0 = { cx: 1420, cy: 862, rx: 150, ry: 82 };   // the farm pond = WORLD_GEN's POND_A + POND_B
    const inPond = (x, y, k) => Math.min(((x - PA.cx) / PA.rx) ** 2 + ((y - PA.cy) / PA.ry) ** 2, ((x - PB.cx) / PB.rx) ** 2 + ((y - PB.cy) / PB.ry) ** 2) < (k || 0.62) && wetAt(x, y) && wd(x, y) < -12;
    const inLake = (x, y) => y > 1330 && x > 440 && x < 1480 && wetAt(x, y) && wd(x, y) < -20 && FOREST_LAKE.swamp(x, y) < 0.25;
    let last = -1, leap = null, pondIn = 5, lakeIn = 8, rings = [], drops = [], foam = [], fish = null, pads = null;
    const ring = (x, y, r, w, life) => { if (rings.length < 30) rings.push({ x, y, r, age: -(w || 0), life: life || 1.5 }); };
    const spray = (x, y, n, up, wide) => { for (let i = 0; i < n; i++) PARTICLES.bursts.push({ x: x + (rnd() - 0.5) * wide, y: y - 1, vx: (rnd() - 0.5) * wide * 6, vy: -up * (0.55 + rnd() * 0.6), gravity: 110, life: 0.3 + rnd() * 0.3, maxLife: 0.6, size: 1, color: ['#f4fbff', '#d2edf8', '#a4d6ec'][Math.floor(rnd() * 3)] }); };
    // the arc: z(u) = 4h u(1-u) is the height of the fish's middle above the water; it starts and ends fully under water
    const z = (L, u) => 4 * L.h * u * (1 - u), u0 = (h) => (4 * h - Math.sqrt(16 * h * h + 4 * 4 * h * (C / 2))) / (8 * h);
    function start(x, y, dir, from) {
      const h = 14 + rnd() * 8, dx = dir * (24 + rnd() * 10), a = u0(h);
      for (let k = 0; k <= 4; k++) { const px = x + dx * k / 4; if (!(from === 'pond' ? inPond(px, y, 0.8) : inLake(px, y))) return false; }
      if (!pads) pads = WORLD_GEN.getProps().filter((p) => p.type === 'lily').map((p) => [p.x + p.w / 2, p.y + p.h / 2]);
      for (const q of pads) for (const X of [x, x + dx]) if (Math.abs(q[0] - X) < 11 && Math.abs(q[1] - y) < 8) return false;   // not out of, nor into, a lily pad
      leap = { x, y, dx, h, T: 0.62 + h * 0.012, u: a, a, b: 1 - a, from, out: false, in: false, dripIn: 0 };
      ring(x, y, 7, 0, 0.9); ring(x, y, 4, 0.15, 0.8);   // the swirl just before it breaks out
      return true;
    }
    function pondFish() {
      if (fish) return; fish = [];
      for (let i = 0; i < 2; i++) for (let n = 0; n < 200; n++) { const x = P0.cx + (rnd() - 0.5) * P0.rx * 1.6, y = P0.cy + (rnd() - 0.5) * P0.ry * 1.6; if (inPond(x, y, 0.55)) { fish.push({ x, y, a: rnd() * 6.28, v: 6 + rnd() * 4, ph: rnd() * 6, turn: 0, dash: 0, hide: 0, fade: 1 }); break; } }
    }
    function step(dt, cx, cy, vw, vh, tod) {
      const P = PLAYER.state, loud = (x, y) => clamp(1 - Math.hypot(x - P.x, y - P.y) / 260, 0, 1), seen = (x, y, m) => x > cx + m && x < cx + vw - m && y > cy + m && y < cy + vh - m;
      const keen = tod.darkAlpha > 0.15 && tod.darkAlpha < 0.6 ? 0.55 : 1;   // trout rise most at dusk and dawn
      const pondNear = cx < P0.cx + P0.rx + 40 && cx + vw > P0.cx - P0.rx - 40 && cy < P0.cy + P0.ry + 40 && cy + vh > P0.cy - P0.ry - 40;
      if (pondNear) pondFish();
      if (fish && pondNear) for (const f of fish) {
        if (f.hide > 0) continue; f.fade = Math.min(1, f.fade + dt * 0.5);
        f.turn += (rnd() - 0.5) * dt * 4; f.turn *= 1 - dt * 0.7; f.dash = Math.max(0, f.dash - dt);
        const hx = f.x + Math.cos(f.a) * 24, hy = f.y + Math.sin(f.a) * 17;
        if (!inPond(hx, hy, 0.6)) { const c = Math.atan2(P0.cy - f.y, P0.cx - f.x); f.turn = Math.sin(c - f.a) >= 0 ? 1.8 : -1.8; }
        const pd = Math.hypot(P.x - f.x, P.y - f.y); if (pd < 50 && f.dash <= 0 && pd > 1 && !f.go) { f.a = Math.atan2(f.y - P.y, f.x - P.x); f.dash = 0.8; }
        f.a += f.turn * dt; const sp = f.v * (f.dash > 0 || f.go ? 4.5 : 1), nx = f.x + Math.cos(f.a) * sp * dt, ny = f.y + Math.sin(f.a) * sp * 0.75 * dt;
        if (inPond(nx, ny, 0.66)) { f.x = nx; f.y = ny; } else f.a += 2.4 * dt;
        f.ph += dt * (f.dash > 0 || f.go ? 18 : 6.5);
        if (f.go && (f.go -= dt) <= 0) { f.go = 0; if (start(f.x, f.y, Math.cos(f.a) < 0 ? -1 : 1, 'pond')) { f.hide = 1; leap.fish = f; AUDIO.playPlop(0.05 * loud(f.x, f.y)); } }
      }
      if (leap) {
        const L = leap, was = L.u; L.u += dt / L.T;
        const x = L.x + L.dx * Math.max(0, Math.min(1, L.u)), zz = z(L, L.u), P2 = PLAYER.state;
        if (!L.out && was < 0 && L.u >= 0) { L.out = true; ring(L.x, L.y, 12); ring(L.x, L.y, 7, 0.18); spray(L.x, L.y, 9, 40, 6); AUDIO.playPlop(0.13 * loud(L.x, L.y)); }
        if (L.out && L.u < 0.45 && (L.dripIn -= dt) < 0) { L.dripIn = 0.04 + rnd() * 0.06; const tail = x - Math.sign(L.dx) * 8; drops.push({ x: tail + (rnd() - 0.5) * 3, y: L.y, z: Math.max(1, zz - 4), vx: -L.dx / L.T * 0.2 + (rnd() - 0.5) * 8, vz: 6 + rnd() * 10 }); }
        if (!L.in && was < 1 && L.u >= 1) { L.in = true; const xd = L.x + L.dx; ring(xd, L.y, 16); ring(xd, L.y, 10, 0.2); ring(xd, L.y, 22, 0.45, 2.1); spray(xd, L.y, 15, 58, 8); foam.push({ x: xd, y: L.y, age: 0 }); AUDIO.playPlop(0.26 * loud(xd, L.y)); }
        if (L.u >= L.b) { if (L.fish) { const f = L.fish; f.x = L.x + L.dx; f.y = L.y; f.hide = 0; f.fade = 0.2; f.a = L.dx < 0 ? Math.PI + (rnd() - 0.5) * 0.8 : (rnd() - 0.5) * 0.8; } leap = null; }
      } else {
        if (fish && pondNear && (pondIn -= dt * (P.y > P0.cy - 200 && P.y < P0.cy + 200 ? 1 : 0.6) / keen) < 0) {
          pondIn = 8 + rnd() * 14; const f = fish[Math.floor(rnd() * fish.length)];
          if (f && !f.hide && seen(f.x, f.y, 30) && Math.hypot(f.x - P.x, f.y - P.y) > 46) f.go = 0.45;   // it dashes, then leaps
        }
        if (cy + vh > 1330 && cx < 1500 && (lakeIn -= dt / keen) < 0) {
          lakeIn = 9 + rnd() * 16;
          for (let i = 0; i < 24; i++) { const x = cx + 40 + rnd() * (vw - 80), y = cy + 40 + rnd() * (vh - 60); if (inLake(x, y) && Math.hypot(x - P.x, y - P.y) > 46 && start(x, y, rnd() < 0.5 ? -1 : 1, 'lake')) break; }
        }
      }
      for (const d of drops) { d.vz -= 120 * dt; d.z += d.vz * dt; d.x += d.vx * dt; if (d.z <= 0) { d.dead = true; if (wetAt(d.x, d.y)) ring(d.x, d.y, 3, 0, 0.7); } }
      drops = drops.filter((d) => !d.dead);
      for (const r of rings) r.age += dt; rings = rings.filter((r) => r.age < r.life);
      for (const f of foam) f.age += dt; foam = foam.filter((f) => f.age < 0.9);
    }
    // on the water: the pond trout's shadows, the rings, the foam, the leaping fish's shadow
    function drawWater(g, cx, cy, vw, vh, time, tod) {
      const dt = last < 0 ? 0 : clamp(time - last, 0, 0.1); last = time;
      if (!WATER.ready()) return;
      step(dt, cx, cy, vw, vh, tod);
      if (fish) for (const f of fish) {
        if (f.hide > 0 || f.x < cx - 30 || f.x > cx + vw + 30 || f.y < cy - 20 || f.y > cy + vh + 20) continue;
        const c = Math.cos(f.a), s = Math.sin(f.a) * 0.8, L = 15, W = L * 0.17; g.fillStyle = `rgba(8, 30, 58, ${(0.34 * f.fade).toFixed(2)})`;
        const cells = new Set();
        for (let k = 0; k <= L; k += 0.5) {
          const u = k / L, wag = Math.sin(f.ph - u * 4.2) * u * u * L * 0.2, w = u < 0.78 ? W * Math.sin(Math.PI * Math.min(1, u * 0.95 + 0.14)) + 0.4 : (u - 0.78) / 0.22 * W * 0.9 + 0.3;
          const X = f.x - c * k - s * wag - cx, Y = f.y - s * k + c * wag - cy;
          for (let q = -w; q <= w; q += 0.7) cells.add(Math.round(X - s * q) * 4096 + Math.round(Y + c * q * 0.85));
        }
        for (const v of cells) { const x = Math.floor(v / 4096), y = v - x * 4096; if (y >= 0 && wetAt(x + cx, y + cy)) g.fillRect(x, y, 1, 1); }
      }
      if (leap && leap.u > 0 && leap.u < 1) {   // its shadow on the water, smaller and paler the higher it is
        const L = leap, x = Math.round(L.x + L.dx * L.u - cx), y = Math.round(L.y - cy), zz = z(L, L.u), w = Math.max(4, Math.round(12 - zz * 0.25));
        g.fillStyle = `rgba(10, 34, 60, ${(0.3 - zz * 0.006).toFixed(2)})`; g.fillRect(x - (w >> 1), y, w, 1); g.fillRect(x - (w >> 1) + 2, y + 1, Math.max(1, w - 4), 1);
      }
      for (const r of rings) {
        if (r.age < 0) continue; const t = r.age / r.life, rx = 1.5 + t * r.r, ry = rx * 0.42; g.fillStyle = `rgba(226, 248, 250, ${((1 - t) * 0.75).toFixed(2)})`;
        const n = Math.max(8, Math.round(rx * 4)); let px = null;
        for (let i = 0; i < n; i++) { const a = i / n * 6.283, x = Math.round(r.x - cx + Math.cos(a) * rx), y = Math.round(r.y - cy + Math.sin(a) * ry); if (px === x * 999 + y) continue; px = x * 999 + y; if (wetAt(x + cx, y + cy)) g.fillRect(x, y, 1, 1); }
      }
      for (const f of foam) {   // white water where it went in, breaking up
        const k = 1 - f.age / 0.9, x0 = Math.round(f.x - cx), y0 = Math.round(f.y - cy);
        for (let i = 0; i < 14; i++) { const a = hash2D(i, 5) / 40.6, r = 1 + (hash2D(i, 9) / 255) * (2 + f.age * 6); if (hash2D(i, 13) / 255 > k + 0.1) continue; g.fillStyle = i & 1 ? `rgba(244, 251, 255, ${(k * 0.85).toFixed(2)})` : `rgba(200, 232, 244, ${(k * 0.7).toFixed(2)})`; g.fillRect(x0 + Math.round(Math.cos(a) * r), y0 + Math.round(Math.sin(a) * r * 0.45), 1, 1); }
      }
    }
    // above everything: the fish in the air and the drops off its tail
    function drawAir(g, cx, cy, vw, vh, time, tod) {
      for (const d of drops) { const x = Math.round(d.x - cx), y = Math.round(d.y - d.z - cy); if (x < 0 || y < 0 || x >= vw || y >= vh) continue; g.fillStyle = '#dff3fb'; g.fillRect(x, y, 1, 1); }
      if (!leap || !frames.length) return;
      const L = leap, u = Math.max(0, Math.min(1, L.u)), k = Math.round(u < 0.5 ? u / 0.5 * PEAK : PEAK + (u - 0.5) / 0.5 * (N - 1 - PEAK)), s = frames[Math.min(N - 1, k)];
      const X = Math.round(L.x + L.dx * u - cx), W = Math.round(L.y - cy), top = Math.round(L.y - z(L, L.u) - cy) - C / 2, h = Math.min(C, W - top);   // the water hides what is still in it
      if (h <= 0 || X < -C || X > vw + C) return;
      g.save(); g.translate(X, top); if (L.dx > 0) g.scale(-1, 1); g.drawImage(s, 0, 0, C, h, -C / 2, 0, C, h); g.restore();
    }
    return { drawWater, drawAir, leapNow: () => { pondIn = 0; lakeIn = 0; }, _t: () => ({ leap, fish, rings: rings.length, go: (i) => { pondFish(); if (fish[i || 0]) fish[i || 0].go = 0.3; } }) };
  })();

  /* v0.126: CHIMNEY - smoke from the farmhouse chimney, in pixel art. Every puff is a small cloud of real pixels (lit from the
     top-left, shaded below, a ragged edge), drawn from ready-made pictures (8 sizes x 5 stages of fading by dithering, no blur).
     A puff leaves the chimney small, dense and quick, slows down as it rises, swells, leans east with the breeze (more in a gust,
     WIND.gustAt), wobbles, and breaks up into scattered pixels before it is gone. More smoke at breakfast and in the evening,
     embers only at night, a thin thread at midday; in the rain it stays low and is blown sideways. */
  /* v0.135: BOAT - the rowboat moored at the jetty. It floats: rises and sinks a pixel on the swell, a soft shade under it in the water,
     the water lapping in light flecks along its hull, and the rope from its bow ring to the bollard follows it, with a little slack */
  const BOAT = (() => {
    let shade = null, keel = null;
    function prep(sp) {
      const c = document.createElement('canvas'); c.width = sp.width; c.height = sp.height; const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(sp, 0, 0); const im = g.getImageData(0, 0, c.width, c.height), d = im.data; keel = [];
      for (let x = 0; x < c.width; x++) { let b = -1; for (let y = 0; y < c.height; y++) if (d[(y * c.width + x) * 4 + 3]) b = y; keel.push(b); }
      for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { d[i] = 12; d[i + 1] = 34; d[i + 2] = 44; d[i + 3] = 80; }
      g.putImageData(im, 0, 0); shade = c;
    }
    function draw(ctx, item, cx, cy, time, SNAP) {
      const sp = PIXEL_ATLAS.sprites[item.spriteKey]; if (!sp) return;
      if (!shade) prep(sp);
      const x = Math.round(item.x - cx), y = Math.round(item.y - cy), dy = SNAP ? 0 : Math.round(Math.sin(time * 1.1) * 0.9);
      ctx.drawImage(shade, x + 1, y + 2);
      ctx.drawImage(sp, x, y + dy);
      if (!SNAP) for (let i = 0; i < keel.length; i++) {          // the water laps along the hull
        if (keel[i] < 0) continue; const a = Math.sin(time * 2.2 - i * 0.45) + Math.sin(time * 1.3 + i * 0.9) * 0.5;
        if (a < 0.45) continue; ctx.fillStyle = a > 1.1 ? 'rgba(214,236,238,0.55)' : 'rgba(190,222,228,0.32)'; ctx.fillRect(x + i, y + keel[i] + 1 + (dy > 0 ? 1 : 0), 1, 1);
      }
      // the rope: from the bollard to the bow ring, a little slack that hangs down (more when the boat rises toward it)
      const B = BOAT_PIC, x0 = B.tie[0] - cx, y0 = B.tie[1] - cy, x1 = B.at[0] - cx, y1 = B.at[1] - cy + dy, n = Math.ceil(Math.hypot(x1 - x0, y1 - y0)) + 2;
      for (let k = 0; k <= n; k++) {
        const t = k / n, px = Math.round(x0 + (x1 - x0) * t), py = Math.round(y0 + (y1 - y0) * t + Math.sin(Math.PI * t) * (2.4 - dy * 0.6));
        ctx.fillStyle = '#5a3a1e'; ctx.fillRect(px + 1, py, 1, 1); ctx.fillStyle = (k & 3) === 1 ? '#b8935a' : '#dcbd82'; ctx.fillRect(px, py, 1, 1);
      }
    }
    return { draw };
  })();

  const CHIMNEY = (() => {
    const MX = FARMHOUSE.x - FARMHOUSE.ax + 234, MY = FARMHOUSE.y - FARMHOUSE.ay + 15;   // the slot on top of the chimney
    const R = 11, ST = 2, pics = [], B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    function make() {
      for (let r = 1; r <= R; r++) for (let st = 0; st < ST; st++) {
        const n = 2 * r + 3, c = document.createElement('canvas'); c.width = n; c.height = n; const g = c.getContext('2d'), o = r + 1;
        for (let y = -r - 1; y <= r + 1; y++) for (let x = -r - 1; x <= r + 1; x++) {
          const ry = r * 0.88, e = Math.hypot(x / r, y / ry), rag = (hash2D(x + 40 * r, y + 17) / 255 - 0.5) * (r > 2 ? 0.34 : 0.15);
          if (e > 1 + rag) continue;
          const keep = st === 0 ? 16 : e > 0.6 ? 6 : 10;   // the last moments: it breaks up, the edge first
          if (B4[(y & 3) * 4 + (x & 3)] >= keep) continue;
          const l = (-x * 0.6 - y * 0.8) / Math.max(1, r);
          g.fillStyle = l > 0.32 ? '#f2f1ec' : l < -0.38 ? '#a7a9b0' : l < -0.05 ? '#c3c4c5' : '#dcdcd8';
          g.fillRect(x + o, y + o, 1, 1);
        }
        pics.push(c);
      }
    }
    const pic = (r, st) => pics[(Math.max(1, Math.min(R, Math.round(r))) - 1) * ST + Math.max(0, Math.min(ST - 1, st))];
    let puffs = [], last = -1, spawn = 0, idle = 99;
    const rnd = createRNG(30303);
    function amount() {   // how much is burning, by the hour
      const h = CLOCK.minuteOfDay() / 60, bump = (a, b, c, d) => h < a || h > d ? 0 : h < b ? (h - a) / (b - a) : h <= c ? 1 : (d - h) / (d - c);
      return Math.max(0.28 + 0.27 * (h < 5 || h > 22.5 ? 1 : 0), bump(5, 6.2, 8.5, 10.5), bump(16.5, 18.5, 21.5, 23));
    }
    function add() { puffs.push({ x: MX + (rnd() - 0.5) * 2, y: MY, age: 0, life: 5 + rnd() * 1.8, r0: 2 + rnd() * 0.8, grow: 5.5 + rnd() * 3.5, vy: 15 + rnd() * 5, ph: rnd() * 6.28, dx: 0, dy: 0 }); }
    function step(dt) {
      const a = amount(), wet = WEATHER.state().rain, g = WIND.gustAt(MX, MY), breeze = 1.8 + g * 16 + wet * 9;
      if ((spawn -= dt) < 0) { spawn = (0.42 + rnd() * 0.3) / (0.35 + a * 0.65); add(); }   // one puff at a time: the fire breathes
      for (const p of puffs) {
        p.age += dt; const u = p.age / p.life, lift = (1 - wet * 0.45) * (p.vy * Math.exp(-p.age * 0.45) + 4);
        p.dy -= lift * dt; p.dx += (breeze * Math.min(1, 0.15 + u * 1.2) + Math.sin(p.age * 1.3 + p.ph) * 1.6) * dt;
      }
      puffs = puffs.filter((p) => p.age < p.life);
    }
    function draw(g, cx, cy, vw, vh, time, tod) {
      if (!pics.length) make();
      const dt = last < 0 ? 0 : clamp(time - last, 0, 0.1); last = time;
      const on = MX > cx - 80 && MX < cx + vw + 140 && MY > cy - 40 && MY < cy + vh + 160;
      if (!on) { idle += dt; return; }
      if (idle > 3) { puffs = []; for (let i = 0; i < 70; i++) step(0.1); }   // arriving: the plume is already there
      idle = 0; step(dt);
      const night = clamp(tod.darkAlpha / 0.5, 0, 1);
      const base = (0.8 - night * 0.2) * (0.55 + 0.45 * amount());
      for (const p of puffs) {
        const u = p.age / p.life, r = p.r0 + p.grow * Math.sqrt(u), st = u > 0.8 ? 1 : 0;
        g.globalAlpha = base * Math.min(1, p.age / 0.15) * (u < 0.35 ? 1 : 1 - (u - 0.35) / 0.65 * 0.8);   // it thins out as it goes
        const s = pic(r, st), x = Math.round(p.x + p.dx + Math.sin(p.age * 0.9 + p.ph) * 0.7 - cx - s.width / 2), y = Math.round(p.y + p.dy - cy - s.height / 2);
        if (x < -20 || y < -20 || x > vw + 20 || y > vh + 20) continue;
        g.drawImage(s, x, y);
      }
      g.globalAlpha = 1;
    }
    return { draw, _t: () => ({ n: puffs.length, amount: amount() }) };
  })();

  /* v0.84: WATER - the river, its stream and the lake as living pixel-art water (they were flat blue stripes with a few dashes).
     Every water pixel knows its depth (organic: warped by noise, shallow on the inside of a bend, pebbles on the bed near the banks)
     and its place in the current (distance along the river, distance across it). Two seamless wave patterns run over those at
     different speeds, so the pattern never repeats to the eye: it follows every bend, and only stirs gently in the lake. Depth and wave
     choose one colour out of a small palette: whole pixels, no transparency. On top: hand-shaped wavelets carried by the current and
     sun glints. Drawn FPS times a second into one picture a little larger than the view. */
  const WATER = (() => {
    const W = CONFIG.WORLD_W, H = CONFIG.WORLD_H, SURF = CONFIG.SURF;
    const FPS = 20, M = 10;                       // M = spare pixels around the view, so that walking does not repaint it every frame
    const TU = 256, TV = 128;                     // the wave patterns: along x across, seamless both ways
    let ready = false, started = false, waited = 0;
    let spans = null;                             // spans[y] = [x0, x1, first pixel's number, ...]
    let uvA, uvB, mix, dep, shade, kind;          // one value per water pixel
    let plain = null, zone = null, weed = null, lutM = null;    // v0.104: 0 = clear ... 4 = swamp water; duckweed (thickness << 2 | shade); the swamp's colours, one table for each strength
    let T1, T2, L1, L2, lut, lutS;
    let glyphs = null, pool = [], lakePool = [], bigPool = [];
    let buf = null, bctx = null, img = null, px = null, bx = 0, by = 0, tick = -1, any = false, wx0 = 0, wx1 = 0, wy0 = 0, wy1 = 0, cost = 0;

    const rgb = (c) => (255 << 24) | (c[2] << 16) | (c[1] << 8) | c[0];
    let FOOT0 = 0, FOOT1 = 0;                      // the waterline under a standing bank
    let WEED = null;
    let G0 = 0, G1 = 0, GC = null;                 // the colours of glints and wavelets
    const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

    /* seamless cell pattern (distance between the two nearest of scattered points): bright, thin, broken lines = crests */
    function cells(cu, cv, seed, sharp) {
      const nu = TU / cu, nv = TV / cv, pts = [], out = new Uint8Array(TU * TV);
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) pts.push([(i + 0.12 + 0.76 * hash2D(i + seed, j * 3 + 1) / 255) * cu, (j + 0.12 + 0.76 * hash2D(i * 5 + seed, j + 77) / 255) * cv]);
      for (let v = 0; v < TV; v++) for (let u = 0; u < TU; u++) {
        const gi = Math.floor(u / cu), gj = Math.floor(v / cv); let a = 9, b = 9;
        for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
          const i = gi + di, j = gj + dj, p = pts[((j % nv + nv) % nv) * nu + (i % nu + nu) % nu];
          const du = (u - (p[0] + Math.floor(i / nu) * TU)) / cu, dv = (v - (p[1] + Math.floor(j / nv) * TV)) / cv, d = Math.sqrt(du * du + dv * dv);
          if (d < a) { b = a; a = d; } else if (d < b) b = d;
        }
        out[v * TU + u] = Math.round(31 * Math.pow(1 - Math.min(1, (b - a) / sharp), 1.5));
      }
      return out;
    }

    function ramp(d) {                            // depth in px -> palette step
      const T = [0, 3.2, 5.6, 8.8, 12.8, 17.6, 23.2, 30]; let k = 0;
      while (k < T.length && d >= T[k]) k++;
      return k;
    }
    /* v0.86: the water takes its colours from the sky: [day], gold and violet at sunset, rose at dawn, moonlit blue at night */
    const SKY = {
      // the evening and morning tints are warm, and warm over blue turns grey: the water under them must be a purer, deeper blue to stay water
      sunset: [[236, 246, 255], [124, 212, 242], [90, 186, 238], [66, 160, 230], [50, 136, 218], [42, 114, 204], [38, 96, 190], [36, 82, 174], [34, 70, 158], [32, 62, 144]],
      dawn:   [[240, 246, 255], [128, 212, 232], [94, 190, 228], [70, 166, 220], [54, 144, 210], [46, 124, 198], [40, 106, 184], [36, 92, 168], [32, 80, 152], [30, 70, 138]],
      night:  [[206, 230, 255], [140, 190, 238], [100, 158, 220], [72, 132, 202], [54, 110, 184], [42, 92, 166], [34, 77, 148], [28, 65, 132], [24, 56, 118], [21, 49, 106]]
    };
    const sky = { sunset: 0, dawn: 0, night: 0, key: '', h: 12 };
    function readSky() {
      const h = CLOCK.minuteOfDay() / 60; sky.h = h;
      sky.sunset = smooth(18.7, 20.1, h) * (1 - smooth(20.9, 22, h)); sky.dawn = smooth(4.6, 5.6, h) * (1 - smooth(6.1, 7.2, h));
      sky.night = h > 12 ? smooth(20.9, 22.3, h) : 1 - smooth(4.2, 5.5, h);
      return Math.round(sky.sunset * 20) + '|' + Math.round(sky.dawn * 20) + '|' + Math.round(sky.night * 20);
    }
    let steps = null;                             // depth and wave -> palette step (bit 7: the dark strip under the bank)
    function makeSteps() {
      const n = WATER_PAL.length; steps = new Uint8Array(64 * 64); lut = new Uint32Array(64 * 64); lutS = new Uint32Array(64 * 64);
      for (let d = 0; d < 64; d++) for (let w = 0; w < 64; w++) {
        const dd = d * 0.75;
        let k = ramp(dd - (w - 20) * 0.085 * Math.min(1, dd / 7));
        if (dd > 3) { if (w >= 47) k -= 2; else if (w >= 38) k -= 1; else if (w <= 5) k += 1; }
        k = clamp(k, 1, n - 1);
        if (dd < (w > 34 ? 2.9 : w > 18 ? 2.1 : 1.4)) k = 0;          // the edge laps: the foam is wider where a crest reaches the bank
        else if (dd < (w > 30 ? 3.8 : 2.9)) k = Math.min(k, 2);
        steps[d * 64 + w] = k;
      }
    }
    function makeLut() {
      if (!steps) makeSteps();
      const P = WATER_PAL.map((c, i) => { let q = c; for (const [nm, f] of [['dawn', 0.7], ['sunset', 0.9], ['night', 0.85]]) { const w = sky[nm] * f; if (w > 0) q = q.map((v, j) => v + (SKY[nm][i][j] - v) * w); } return q.map(Math.round); });
      const n = P.length, A = P.map(rgb), S = P.map((c, k) => { const q = P[Math.min(n - 1, k + 3)]; return rgb([Math.round(q[0] * 0.8), Math.round(q[1] * 0.88), Math.round(q[2] * 0.8)]); });
      // v0.87: in the evening the crests catch the light - gold at sunset, rose at dawn, silver at night: three soft tones, strongest over the
      // deep middle of the river, nothing at its edges. They are the waves themselves, so they run with the current
      const LIGHT = [['sunset', [255, 232, 176], 0.62], ['dawn', [255, 226, 216], 0.85], ['night', [190, 218, 255], 0.85]];
      for (let i = 0; i < 4096; i++) {
        const w = i & 63, dd = (i >> 6) * 0.75, lv = dd < 5 ? 0 : w >= 52 ? 3 : w >= 47 ? 2 : w >= 41 ? 1 : 0;
        lutS[i] = S[steps[i]];
        if (!lv) { lut[i] = A[steps[i]]; continue; }
        let q = P[steps[i]]; const deep = clamp((dd - 4) / 10, 0.25, 1);
        for (const [nm, c, f] of LIGHT) { const a = sky[nm] * f * deep * [0, 0.1, 0.34, 0.76][lv]; if (a > 0) q = q.map((v, j) => v + (c[j] - v) * a); }
        lut[i] = rgb(q.map(Math.round));
      }
      FOOT0 = A[5]; FOOT1 = A[2];
      // v0.104: the swamp takes a third of the sky's colour; its crests are dull
      const MIRE = [[150, 168, 112], [126, 150, 94], [108, 136, 86], [92, 122, 80], [78, 109, 75], [67, 97, 70], [58, 87, 66], [51, 78, 61], [45, 70, 57], [41, 64, 54]];
      const MC = MIRE.map((c, i) => { let q = c; for (const [nm, f] of [['dawn', 0.3], ['sunset', 0.4], ['night', 0.42]]) { const w = sky[nm] * f; if (w > 0) q = q.map((v, j) => v + (SKY[nm][i][j] * 0.8 - v) * w); } return rgb(q.map(Math.round)); });
      lutM = [null]; const mixc = (a, b, t) => { const f = (k) => Math.round(((a >>> k) & 255) * (1 - t) + ((b >>> k) & 255) * t); return ((255 << 24) | (f(16) << 16) | (f(8) << 8) | f(0)) >>> 0; };
      for (let z = 1; z < 5; z++) { const T = new Uint32Array(4096); for (let i = 0; i < 4096; i++) T[i] = mixc(lut[i], MC[steps[i]], z / 4); lutM.push(T); }
      const dk = 1 - sky.night * 0.25, gd = sky.sunset * 0.25; WEED = [[104, 144, 50], [112, 152, 56], [92, 132, 46], [76, 112, 44]].map((c) => rgb([c[0] * dk + gd * 60, c[1] * dk, c[2] * dk].map(Math.round)));
      const warm = Math.max(sky.sunset, sky.dawn * 0.8) * 0.9, mx = (a, b, c) => rgb([a, b, c].map((v, i) => Math.round(v + ([255, 224, 196][i] - v) * warm)));
      GC = [0, mx(233, 251, 250), mx(165, 223, 228), mx(116, 195, 212), A[7]]; G0 = mx(250, 255, 255); G1 = mx(190, 234, 238);
    }

    // points 1 px apart along a spline: x, y, left normal, bend (1 / radius)
    function walk(sp) {
      const S = sp.segments, out = []; let carry = 0;
      for (const s of S) { const L = Math.sqrt(s.lenSq); for (let t = carry; t < L; t += 0.5) out.push([s.ax + s.tx * t, s.ay + s.ty * t, s.nx, s.ny, s.ar + (s.br - s.ar) * t / L, s.tx, s.ty]); carry = 0.5 - ((L - carry) % 0.5); if (carry >= 0.5) carry = 0; }
      const n = out.length, R = 24;               // smooth the direction, so that the current does not kink where two segments meet
      const ax = new Float64Array(n + 1), ay = new Float64Array(n + 1);
      for (let i = 0; i < n; i++) { ax[i + 1] = ax[i] + out[i][5]; ay[i + 1] = ay[i] + out[i][6]; }
      for (let i = 0; i < n; i++) { const a = Math.max(0, i - R), b = Math.min(n, i + R + 1); let tx = ax[b] - ax[a], ty = ay[b] - ay[a]; const l = Math.hypot(tx, ty); tx /= l; ty /= l; out[i][5] = tx; out[i][6] = ty; out[i][2] = -ty; out[i][3] = tx; }
      for (let i = 0; i < n; i++) { const p = out[Math.max(0, i - 40)], q = out[Math.min(n - 1, i + 40)]; out[i][7] = (p[5] * q[6] - p[6] * q[5]) / ((Math.min(n - 1, i + 40) - Math.max(0, i - 40)) * 0.5); }
      return out;
    }

    function* build() {
      const X0 = 420, BW = W - X0;                // v0.104: (was 1200) the forest lake lies further west
      const B = CONFIG.BRIDGE, solid = bridgeSolid;   // v0.127: the stone bridge
      const wetPx = (x, y) => { const s = WORLD_GEN.getSurfaceType(x, y); return s === SURF.WATER || (s === SURF.BRIDGE && bridgeHole(x, y) && WORLD_GEN.getWaterDist(x, y) < 0); };   // v0.129: the river goes on under the arch
      // 1. which pixels are water
      const num = new Int32Array(BW * H).fill(-1); spans = []; let n = 0;
      for (let y = 0; y < H; y++) {
        const r = []; let x = X0;
        while (x < W) {
          while (x < W && !(wetPx(x, y) && !solid(x, y))) x++;
          if (x >= W) break;
          const a = x; while (x < W && wetPx(x, y) && !solid(x, y)) x++;
          r.push(a, x, n); for (let k = a; k < x; k++) num[y * BW + k - X0] = n++;
        }
        spans.push(r); if ((y & 127) === 127) yield;
      }
      // 2. the current: every pixel's place along / across the river and the stream
      const main = walk(WORLD_GEN.getSplines()[0]), strm = walk(WORLD_GEN.getSplines()[1]);
      const mU = new Float32Array(n), mV = new Float32Array(n).fill(99), mK = new Float32Array(n), sU = new Float32Array(n), sV = new Float32Array(n).fill(99);
      const lay = function* (P, U, V, K, rad) {
        for (let i = 0; i < P.length; i++) {
          const p = P[i];
          for (let v = -rad; v <= rad; v += 0.5) {
            const x = Math.round(p[0] + p[2] * v) - X0, y = Math.round(p[1] + p[3] * v);
            if (x < 0 || x >= BW || y < 0 || y >= H) continue;
            const q = num[y * BW + x]; if (q < 0) continue;
            if (Math.abs(v) < Math.abs(V[q])) { V[q] = v; U[q] = i * 0.5; if (K) K[q] = p[7]; }
          }
          if ((i & 511) === 511) yield;
        }
      };
      yield* lay(main, mU, mV, mK, 56); yield* lay(strm, sU, sV, null, 34);
      // 3. depth, shade of the bank, and the two currents that mix at the junction and around the lake
      uvA = new Uint16Array(n); uvB = new Uint16Array(n); mix = new Uint8Array(n); dep = new Uint8Array(n); shade = new Uint8Array(n); kind = new Uint8Array(n); zone = new Uint8Array(n); weed = new Uint8Array(n);
      const ME = main.length * 0.5, J = FOREST_LAKE.JETTY, JY = J.y1 + J.dh;
      for (let y = 0; y < H; y++) {
        const r = spans[y];
        for (let s = 0; s < r.length; s += 3) for (let x = r[s], q = r[s + 2]; x < r[s + 1]; x++, q++) {
          const d = -WORLD_GEN.getWaterDist(x, y), v = mV[q], far = Math.abs(v) > 90;
          const bend = far ? 0 : clamp(mK[q] * v * 26, -0.3, 0.42) * (1 - smooth(34, 52, Math.abs(v)));
          dep[q] = clamp(Math.round(waterDepth(x, y, d) * (1 - bend * clamp((d - 4) / 8, 0, 1)) / 0.75), 0, 63);
          const sand = d < 16 ? beachWidth(x, y) * (1 - d / 16) : 0; if (sand > 1 && d > 2.2) dep[q] = Math.max(4, Math.round(dep[q] - sand * 0.9));   // the sand goes on under water
          const onMain = (1 - smooth(30, 46, Math.abs(v))) * (far ? 1 : 1 - smooth(ME - 300, ME - 60, mU[q])), isS = Math.abs(sV[q]) < 90 && y < 560;
          const wp = (vnoise(x, y, 40) - 0.5) * 10;   // the current itself is never ruler-straight
          const A = (((v + 64 + wp) & (TV - 1)) << 8) | (Math.round(mU[q]) & 255);
          if (isS) uvB[q] = (((Math.round(sV[q] * 1.0) + 64) & (TV - 1)) << 8) | (Math.round(sU[q]) & 255); else uvB[q] = ((y & (TV - 1)) << 8) | (x & 255);
          kind[q] = isS ? 0 : 1; uvA[q] = A; mix[q] = Math.round(onMain * 16);
          if (y > 1380 && x < 860) {                // v0.104: the swamp: murky water, rafts of duckweed
            const m = FOREST_LAKE.swamp(x, y);
            if (m > 0.02) {
              zone[q] = clamp(Math.round(m * 4.4 + (bayer2(x, y) - 1.5) * 0.16), 0, 4); if (zone[q] > 1) dep[q] = Math.min(dep[q], 46 - zone[q] * 4);
              const X = x + (vnoise(x + 5, y + 40, 22) - 0.5) * 30, Y = (y + (vnoise(x + 80, y + 4, 22) - 0.5) * 22) * 1.5;
              const w = vnoise(X + 900, Y + 30, 37) * 0.55 + vnoise(X + 31, Y + 77, 16) * 0.3 + vnoise(x + 3, y + 9, 5) * 0.15 + (d < 12 ? (12 - d) * 0.010 : 0) - (1 - m) * 0.5;
              if (w > 0.575) weed[q] = (clamp(Math.round((w - 0.575) * 420), 1, 60) << 2) | (vnoise(x + 60, y + 20, 6) > 0.5 ? 0 : 2) | (hash2D(x, y) & 1);
            }
          }
          // the dark strip under a bank that stands above the water, and the shadow of the bridge
          let up = 0; while (up < 9 && y - up > 0 && num[(y - up) * BW + x - X0] >= 0) up++;
          if (up < 8 && WORLD_GEN.getSurfaceType(x, y - up) === SURF.BANK) shade[q] = up === 1 ? 12 : 9 - up;
          { const SB = STONE_BRIDGE, i = x - SB.x; if (i >= 0 && i < SB.w && shade[q] !== 12) { const d = SB.hole[i] >= 0 ? y - SB.hole[i] : y - SB.water; if (d >= -1 && d < 9) shade[q] = Math.max(shade[q], SB.hole[i] >= 0 ? 9 : Math.min(9, 9 - d)); } }   // v0.127: under the arch, and its shadow on the water
          { const P = JETTY_PIC, wl = P.y + P.water, dk = P.y + P.deck[2];   // v0.133: the jetty's shadow on the water, south and east of its planks
            if (y >= wl - 2 && y < wl + 16 && x >= P.x + P.deck[0] && x < P.x + P.deck[1] + 3) shade[q] = Math.max(shade[q], Math.min(9, wl + 16 - y));
            else if ((y >= P.y && y < dk && x >= P.x + P.walk[1] + 4 && x < P.x + P.walk[1] + 12) || (y >= dk && y < wl && x >= P.x + P.deck[1] + 1 && x < P.x + P.deck[1] + 7)) shade[q] = Math.max(shade[q], 6);
          }
        }
        if ((y & 31) === 31) yield;
      }
      // v0.85: the water breaks on the stones: foam round each, and two lines of it trailing downstream
      for (const p of WORLD_GEN.getProps()) {
        if (p.type !== 'wrock') continue;
        const at = (x, y) => (x >= X0 && x < W && y >= 0 && y < H) ? num[Math.round(y) * BW + Math.round(x) - X0] : -1;
        // foam along the curved waterline (its front and sides), then clear shallow water, 1-3 px wide
        const ey = p.by - p.arc;
        for (let y = Math.floor(ey - 2); y <= p.by + 5; y++) for (let x = Math.floor(p.bx - p.hw - 4); x <= p.bx + p.hw + 4; x++) {
          const q = at(x, y); if (q < 0) continue;
          const u = Math.min(1, Math.abs(x + 0.5 - p.bx) / p.hw), line = ey + p.arc * Math.sqrt(1 - u * u);
          const o = y < line ? (Math.abs(x + 0.5 - p.bx) > p.hw ? Math.abs(x + 0.5 - p.bx) - p.hw + (ey - y > 0 ? ey - y : 0) : 0) : Math.hypot(y - line, Math.max(0, Math.abs(x + 0.5 - p.bx) - p.hw));
          if (o < 1.3) dep[q] = 2; else if (o < 2.6) dep[q] = Math.min(dep[q], 4); else if (o < 4) dep[q] = Math.min(dep[q], 8);
        }
        const q0 = at(p.bx, p.by); if (q0 < 0 || Math.abs(mV[q0]) > 42) continue;
        const f = main[Math.min(main.length - 1, Math.round(mU[q0] * 2))], len = 5 + p.hw * 1.3;
        for (let k = 1; k < len; k += 0.5) for (const sd of [-1, 1]) {
          const o = p.hw * (0.8 - 0.25 * (k / len) ** 2) + k * 0.16 + Math.sin(k * 0.8 + p.bx) * 0.8, X = p.bx + f[5] * k + f[2] * sd * o, Y = ey + f[6] * k + f[3] * sd * o * 0.6;
          for (const [ox, oy] of [[0, 0], [1, 0]]) { const q = at(X + ox, Y + oy); if (q >= 0) dep[q] = Math.min(dep[q], k < len * 0.4 ? 3 : (ox ? 14 : 6)); }
        }
      }
      for (const p of WORLD_GEN.getProps()) if (p.foot) for (let y = p.cy - 3; y <= p.cy + 5; y++) for (let x = p.cx - 14; x <= p.cx + 14; x++) {
        const q = num[y * BW + x - X0], e = Math.hypot((x - p.cx) / 13, (y - p.cy + 1) / 4.6); if (q < 0 || e > 1.15) continue;
        dep[q] = e > 0.86 && e < 1.04 ? 3 : Math.min(dep[q], 8); weed[q] = 0;
      }
      yield;
      // 4. pebbles on the bed, only where one can see it
      const rnd = createRNG(8401);
      for (let i = 0; i < 15000; i++) {
        const x = 1200 + Math.floor(rnd() * (W - 1200)), y = 3 + Math.floor(rnd() * (CONFIG.OLD_H - 6)), q = num[y * BW + x - X0], big = rnd() < 0.5;
        if (q < 0) continue;
        const d = dep[q] * 0.75; if (d < 2.2 || d > 11 || vnoise(x + 40, y + 9, 22) < 0.5) continue;
        const put = (dx, dy, k) => { const o = (y + dy) * BW + x + dx - X0, w = num[o]; if (w >= 0 && x + dx < W) dep[w] = clamp(dep[w] + k, 3, 60); };
        if (big) { for (const [a, b] of [[0, 0], [1, 0], [2, 0], [-1, 1], [0, 1], [1, 1], [2, 1], [3, 1], [0, 2], [1, 2], [2, 2]]) put(a, b, b === 2 ? 13 : 6); put(0, 0, -11); put(1, 0, -11); }
        else { put(0, 0, -6); put(1, 0, 3); put(0, 1, 8); put(1, 1, 8); }
      }
      yield;
      for (let i = 0; i < 14000; i++) {           // v0.104: and on the bed of the lake and the new river
        const x = 440 + Math.floor(rnd() * 1260), y = 1154 + Math.floor(rnd() * 690), q = num[y * BW + x - X0], k = rnd();
        if (q < 0 || zone[q]) continue; const d = dep[q] * 0.75; if (d < 2.2 || d > 11 || vnoise(x + 40, y + 9, 22) < 0.5) continue;
        for (const [a, b, v] of k < 0.5 ? [[0, 0, -6], [1, 0, 3], [0, 1, 8], [1, 1, 8]] : [[0, 0, -8], [1, 0, -5], [2, 0, 6], [-1, 1, 6], [0, 1, 6], [1, 1, 6], [2, 1, 9], [0, 2, 12], [1, 2, 12]]) { const w = num[(y + b) * BW + x + a - X0]; if (w >= 0) dep[w] = clamp(dep[w] + v, 3, 60); }
      }
      yield;
      T1 = cells(32, 16, 11, 0.62); yield; T2 = cells(64 / 3 * 1.5, 12.8, 57, 0.7); yield;
      L1 = cells(32, 16, 301, 0.6); yield; L2 = cells(25.6, 12.8, 811, 0.66); yield;
      makeLut();
      // 5. wavelets: where the current can carry one
      pool = []; for (const [P, rr] of [[main, 0.74], [strm, 0.66]]) pool.push({ P, rr });
      for (let y = 760; y < 960; y += 2) { const r = spans[y]; for (let s = 0; s < r.length; s += 3) for (let x = r[s]; x < r[s + 1]; x += 2) { const q = r[s + 2] + x - r[s]; if (kind[q] === 1 && mix[q] < 8 && dep[q] > 12) lakePool.push([x, y]); } }
      for (let y = 1344; y < 1810; y += 4) { const r = spans[y]; for (let s = 0; s < r.length; s += 3) for (let x = r[s]; x < r[s + 1]; x += 5) { const q = r[s + 2] + x - r[s]; if (mix[q] < 8 && dep[q] > 12 && !zone[q]) bigPool.push([x, y]); } }
      plain = new Uint8Array(n); for (let y = 1301; y < H; y++) { const r = spans[y]; for (let s = 0; s < r.length; s += 3) for (let q = r[s + 2], e = q + r[s + 1] - r[s]; q < e; q++) plain[q] = mix[q] === 0 && kind[q] === 1 && shade[q] === 0 && zone[q] === 0 && dep[q] > 3 ? 1 : 0; }
      glyphs = makeGlyphs(); ready = true; tick = -1;
      yield* reflections(num, X0, BW, n);
    }

    /* v0.86: REFLECTIONS of what does not move (trees, bushes, reeds, stones, the bridge): every picture is turned upside down at its foot,
       paler the higher it stood; each water pixel keeps the colour it mirrors. paint() reads it a little to the left or right, as the waves
       push, and lets the crests break it */
    function* reflections(num, X0, BW, n) {
      const c = document.createElement('canvas'); c.width = BW; c.height = H;
      const g = c.getContext('2d', { willReadFrequently: true }), t = document.createElement('canvas'), tg = t.getContext('2d'), u = document.createElement('canvas'), ug = u.getContext('2d');
      const wet = (x0, x1, y0, y1) => { for (let y = Math.max(0, y0 | 0); y < Math.min(H, y1); y += 5) for (let x = Math.max(X0, x0 | 0); x < Math.min(W, x1); x += 5) if (num[y * BW + x - X0] >= 0) return true; return false; };
      const list = WORLD_GEN.getProps().filter((p) => (p.type === 'tree' || p.type === 'flora' || p.type === 'reed' || p.type === 'wrock' || p.type === 'boat' || (p.type === 'sbridge' && !p.ground)) && p.x + p.w > X0).sort((p, q) => p.sortY - q.sortY);
      let done = 0;
      for (let k = 0; k < 900 && !(Object.keys(STONE_BRIDGE_B64).every((q) => PIXEL_ATLAS.sprites['sbridge_' + q]) && PIXEL_ATLAS.sprites.boat_img); k++) yield;   // v0.135: and the boat's   // v0.127: the stone bridge's pictures load a moment later
      for (const p of list) {
        const foot = p.type === 'tree' ? p.cy : (p.by !== undefined ? p.by : p.sortY), tall = Math.round(foot - p.y), off = p.type === 'wrock' || p.wet ? -1 : 3;
        if (!wet(p.x, p.x + p.w, foot, foot + tall + 4)) continue;
        t.width = p.w; t.height = p.h;            // (clears it)
        if (p.type === 'reed') BANKS.drawReed(tg, { x: 0, y: 0, v: p.v, wet: 0 }, 0, 0, 0);
        else if (p.type === 'wrock') BANKS.drawStone(tg, Object.assign({}, p, { x: 0, y: 0 }), 0, 0);
        else { const sp = PIXEL_ATLAS.sprites[p.spriteKey]; if (!sp) continue; tg.drawImage(sp, 0, 0); }
        // seen in moving water a thing keeps its masses and colours, not its outlines: shrink it softly, then draw it large again
        u.width = Math.max(2, Math.ceil(p.w / 2.5)); u.height = Math.max(2, Math.ceil(p.h / 2.5)); ug.imageSmoothingEnabled = true; ug.imageSmoothingQuality = 'high';
        ug.drawImage(t, 0, 0, p.w, p.h, 0, 0, u.width, u.height);
        tg.clearRect(0, 0, p.w, p.h); tg.imageSmoothingEnabled = true; tg.drawImage(u, 0, 0, u.width, u.height, 0, 0, p.w, p.h);
        const gr = tg.createLinearGradient(0, tall, 0, 0); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.45, 'rgba(0,0,0,0.85)'); gr.addColorStop(1, 'rgba(0,0,0,0.25)');
        tg.globalCompositeOperation = 'destination-in'; tg.fillStyle = gr; tg.fillRect(0, 0, p.w, p.h);
        g.setTransform(1, 0, 0, -1, -X0, 2 * foot + off); g.globalAlpha = p.type === 'tree' ? 0.8 : 1; g.drawImage(t, Math.round(p.x), Math.round(p.y)); g.globalAlpha = 1;
        if ((++done & 3) === 0) yield;
      }
      // v0.127: the stone bridge is in the list above (both its pictures, mirrored at the wall's foot in the river)
      g.setTransform(1, 0, 0, 1, -X0, 0);
      { const P = JETTY_PIC, yj = P.y + P.water, jb = (y, h, c) => { g.fillStyle = c; g.fillRect(P.x + P.deck[0] + 1, yj + y, P.deck[1] - P.deck[0] - 2, h); };   // v0.133: the jetty's reflection: its posts, the ladder and the deck's edge, upside down
        for (const c of [5, 37, 98, 135]) { g.fillStyle = '#5d3a20'; g.fillRect(P.x + c, yj, 9, 10); }
        for (const c of [62, 82]) { g.fillStyle = '#6e4526'; g.fillRect(P.x + c, yj, 3, 18); }
        jb(10, 3, '#2a1a10'); jb(13, 4, '#6e4526'); jb(17, 2, '#9c673a'); }
      yield;
      const R = new Uint32Array(n);
      for (let y = 0; y < H; y += 48) {            // read in bands, so that no moment is long
        const h = Math.min(48, H - y), d = g.getImageData(0, y, BW, h).data;
        for (let yy = 0; yy < h; yy++) {
          const r = spans[y + yy];
          for (let s = 0; s < r.length; s += 3) for (let x = r[s], q = r[s + 2]; x < r[s + 1]; x++, q++) {
            const o = (yy * BW + x - X0) * 4, a0 = d[o + 3]; if (!a0 || dep[q] < 4) continue;
            const al = a0 === 255 ? 255 : a0 + (vnoise(x, y + yy, 8) - 0.5) * 110 + (vnoise(x + 70, y + yy + 30, 3) - 0.5) * 50;   // it thins out raggedly, not along a line
            if (al < 66) continue;
            const l = (d[o] * 2 + d[o + 1] * 5 + d[o + 2]) / 8, z = l < 44 ? 1 : 0.82, lv = (v) => Math.round((v * z + 12) / 20) * 20;   // few tones, no black
            if (al === 255 && d[o] > d[o + 1] * 1.2) R[q] = ((255 << 24) | (d[o + 2] * 0.4 + 22 << 16) | (d[o + 1] * 0.5 + 6 << 8) | d[o] * 0.72) >>> 0;   // the warm wood of the bridge
            else R[q] = (((al > 182 ? 255 : al > 124 ? 120 : 60) << 24) | (Math.min(255, lv(d[o + 2]) * 0.7 + 66) << 16) | (Math.min(255, lv(d[o + 1]) * 0.92 + 34) << 8) | Math.min(255, lv(d[o]) * 0.6)) >>> 0;
          }
        }
        yield;
      }
      refl = R; tick = -1;
    }
    let refl = null;

    /* one wavelet: a small crest that swells, curls and breaks up. 6 pictures, 3 sizes. L = light, w = white, d = the dark hollow under it */
    function makeGlyphs() {
      const COL = { w: 1, L: 2, l: 3, d: 4 };
      const mk = (rows) => { const p = [], hw = rows[0].length >> 1; rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (COL[r[x]]) p.push(x - hw, y - 1, COL[r[x]]); }); p.hw = hw; return p; };
      const big = [
        ['.............', '.....lll.....', '.............'],
        ['.............', '....lLLLl....', '..ll.....l...'],
        ['....lLLLl....', '..LL....LLl..', 'l....ddd...l.'],
        ['...lLwwwLl...', '.lL......LLl.', 'l...ddddd...l'],
        ['...lLL.LLl...', '.lL.......Ll.', 'l....dd......'],
        ['....ll..l....', '.l.........l.', '.............'],
      ], mid = [
        ['........', '...ll...', '........'],
        ['........', '..lLl...', '.....l..'],
        ['..lLLl..', 'lL...Ll.', '...dd...'],
        ['..LwwL..', 'lL...LLl', '..ddd...'],
        ['..lL.L..', 'l.....l.', '........'],
        ['...l.l..', '........', '........'],
      ];
      return [big.map(mk), mid.map(mk)];
    }

    function paint() {
      const t = tick / FPS, w = img.width, h = img.height; any = false;
      wx0 = w; wx1 = 0; wy0 = h; wy1 = 0;        // only the box that holds water is painted and copied
      for (let sy = Math.max(0, -by); sy < h && by + sy < H; sy++) {
        const r = spans[by + sy];
        for (let s = 0; s < r.length; s += 3) { const a = Math.max(r[s] - bx, 0), b = Math.min(r[s + 1] - bx, w); if (a >= b) continue; if (a < wx0) wx0 = a; if (b > wx1) wx1 = b; if (sy < wy0) wy0 = sy; wy1 = sy + 1; }
      }
      if (wx1 <= wx0) return;
      any = true; px.fill(0, wy0 * w, wy1 * w);
      const r1 = tick, r2 = tick >> 1;             // whole pixels at an even pace: 20 and 10 px a second
      const q1 = Math.floor(t * 3.1), q2 = Math.floor(t * -2.3), q3 = Math.floor(t * 1.4), vv = Math.floor(Math.sin(t * 0.5) * 3);
      const key = readSky(); if (key !== sky.key) { sky.key = key; makeLut(); }
      const R = refl, s1 = (256 - (r1 & 255)) & 255, s2 = (256 - (r2 & 255)) & 255, l1 = q1 & 255, l2 = q2 & 255;
      for (let sy = wy0; sy < wy1; sy++) {
        const y = by + sy, rdx = Math.round(Math.sin(y * 0.55 + t * 2.3) * 1.3);
        const r = spans[y];
        for (let s = 0; s < r.length; s += 3) {
          const a = Math.max(r[s], bx), b = Math.min(r[s + 1], bx + w); if (a >= b) continue;
          let q = r[s + 2] + a - r[s], o = sy * w + a - bx;
          const qa = r[s + 2], qb = qa + r[s + 1] - r[s] - 1;
          const yA = ((y + q3) & 127) << 8, yB = ((y - q3) & 127) << 8;
          for (let x = a; x < b; x++, q++, o++) {
            if (plain[q]) {                       // v0.104: open lake: no current, no shade, no swamp - the short way (same colours)
              const k = ((L1[yA | ((x + l1) & 255)] + L2[yB | ((x + l2) & 255)]) * 13) >> 4; let c = lut[(dep[q] << 6) | k];
              if (R && k < 44) {
                let m2 = q + rdx + (k >> 5); if (m2 < qa) m2 = qa; else if (m2 > qb) m2 = qb;
                const v = R[m2]; if (v) { const w0 = (c & 0xfefefe) >>> 1; c = ((v & 0xfefefe) >>> 1) + w0; if (v < 0xC8000000) { c = ((c & 0xfefefe) >>> 1) + w0; if (v < 0x50000000) c = ((c & 0xfefefe) >>> 1) + w0; } c |= 0xff000000; }
              }
              px[o] = c; continue;
            }
            const m = mix[q]; let k;
            const A = uvA[q], B = uvB[q];
            if (m > 0) k = T1[(A & 0x7F00) | ((A + s1) & 255)] + T2[((A + 0x2500 + (vv << 8)) & 0x7F00) | ((A + s2) & 255)];
            if (m < 16) {
              const k2 = kind[q] ? L1[((B + (q3 << 8)) & 0x7F00) | ((B + l1) & 255)] + L2[((B - (q3 << 8)) & 0x7F00) | ((B + l2) & 255)]
                                 : T1[(B & 0x7F00) | ((B + s1) & 255)] + T2[((B + 0x2500) & 0x7F00) | ((B + s2) & 255)];
              k = m > 0 ? (k * m + k2 * (16 - m)) >> 4 : (y > 1300 ? (k2 * 13) >> 4 : k2);   // (v0.104: the big lake is calmer)
            }
            const e = shade[q];
            let c = e === 0 ? lut[(dep[q] << 6) | k] : (e === 12 ? (k > 17 ? FOOT1 : FOOT0) : (e > 2 + (k >> 3) ? lutS[(dep[q] << 6) | k] : lut[(dep[q] << 6) | k]));
            const zn = zone[q];
            if (zn) {                             // v0.104: the swamp; a raft of duckweed opens where a wave lifts it, its edge breathes
              const we = weed[q] >> 2; if (we && we > (k >> 3)) { px[o] = we < 3 + (k >> 4) ? WEED[3] : WEED[weed[q] & 3]; continue; }
              c = lutM[zn][((e > 3 ? Math.min(63, dep[q] + 14) : dep[q]) << 6) | k];
            }
            if (R && k < 44) {                    // v0.86: what this pixel mirrors, pushed sideways by the wave; half of it, or a quarter
              let m2 = q + rdx + (k >> 5); if (m2 < qa) m2 = qa; else if (m2 > qb) m2 = qb;
              const v = R[m2];
              if (v && dep[q] > 3) { const w0 = (c & 0xfefefe) >>> 1; c = ((v & 0xfefefe) >>> 1) + w0; if (v < 0xC8000000) { c = ((c & 0xfefefe) >>> 1) + w0; if (v < 0x50000000) c = ((c & 0xfefefe) >>> 1) + w0; } c |= 0xff000000; }
            }
            px[o] = c;
          }
        }
      }
      moonlight(t); wavelets(t); glints(t);
      bctx.putImageData(img, 0, 0, wx0, wy0, wx1 - wx0, wy1 - wy0);
    }

    function isWater(x, y) { if (y < 0 || y >= H) return false; const r = spans[y]; for (let s = 0; s < r.length; s += 3) if (x >= r[s] && x < r[s + 1]) { const q = r[s + 2] + x - r[s]; return dep[q] > 12 && shade[q] < 3 && !zone[q]; } return false; }

    const dot = (x, y, c) => { if (x >= 0 && y >= 0 && x < img.width && y < img.height && px[y * img.width + x]) px[y * img.width + x] = c; };   // only ever on water

    // wavelets: each one lives LIFE seconds at a place drawn from its number and its turn - nothing to store, nothing to update
    function wavelets(t) {
      const w = img.width, h = img.height;
      const one = (x, y, age, size) => {
        x = Math.round(x) - bx; y = Math.round(y) - by;
        if (x < -10 || y < -4 || x > w + 10 || y > h + 4) return;
        const gl = glyphs[size][Math.min(5, Math.floor(age * 6))], hw = gl.hw;
        if (!isWater(x + bx - hw, y + by) || !isWater(x + bx + hw, y + by) || !isWater(x + bx, y + by - 3) || !isWater(x + bx, y + by + 3)) return;
        for (let i = 0; i < gl.length; i += 3) dot(x + gl[i], y + gl[i + 1], GC[gl[i + 2]]);
      };
      for (let k = 0; k < pool.length; k++) {
        const { P, rr } = pool[k], n = Math.round(P.length / (k ? 34 : 20));
        for (let i = 0; i < n; i++) {
          const life = 1.5 + hash2D(i, 5 + k) / 255 * 1.1, tt = t / life + hash2D(i, 91 + k) / 255, turn = Math.floor(tt), age = tt - turn;
          const j = Math.floor((i + hash2D(i * 7 + turn, 13 + k) / 255) / n * P.length) + Math.floor(age * life * FPS + 0.01) * 2, p = P[Math.min(P.length - 1, j)];
          if (p[1] < by - 60 || p[1] > by + h + 60 || p[0] < bx - 60 || p[0] > bx + w + 60) continue;
          const v = (hash2D(i + turn, 47 + k) / 127.5 - 1) * p[4] * rr;
          one(p[0] + p[2] * v, p[1] + p[3] * v, age, hash2D(i, turn + 3) < 120 && !k ? 0 : 1);
        }
      }
      for (let i = 0; i < 40 && lakePool.length; i++) {
        const life = 2.2 + hash2D(i, 205) / 255 * 1.6, tt = t / life + hash2D(i, 191) / 255, turn = Math.floor(tt), age = tt - turn;
        const p = lakePool[(hash2D(i * 3 + turn, 213) * 256 + hash2D(i + turn, 229)) % lakePool.length];
        one(p[0] + age * 4, p[1], age, hash2D(i, turn + 9) < 90 ? 0 : 1);
      }
      if (by + h > 1330) for (let i = 0; i < 260 && bigPool.length; i++) {   // v0.104: the forest lake
        const life = 2.4 + hash2D(i, 305) / 255 * 1.8, tt = t / life + hash2D(i, 291) / 255, turn = Math.floor(tt), age = tt - turn;
        const p = bigPool[(hash2D(i * 3 + turn, 313) * 256 + hash2D(i + turn, 329)) % bigPool.length];
        if (p[0] < bx - 12 || p[0] > bx + w + 12 || p[1] < by - 6 || p[1] > by + h + 6) continue;
        one(p[0] + age * 4, p[1], age, hash2D(i, turn + 9) < 90 ? 0 : 1);
      }
    }

    // sun glints: a point of light that flares for a third of a second
    function glints(t) {
      const w = img.width, h = img.height, GX = 34, GY = 22;
      for (let j = Math.floor(by / GY); j * GY < by + h; j++) for (let i = Math.floor(bx / GX); i * GX < bx + w; i++) {
        const per = 2.4 + hash2D(i, j) / 255 * 3, tt = t / per + hash2D(i + 9, j) / 255, turn = Math.floor(tt), age = (tt - turn) * per;
        if (age > 0.4) continue;
        const x = i * GX + hash2D(i * 3 + turn, j) % GX, y = j * GY + hash2D(i, j * 3 + turn) % GY;
        if (!isWater(x - 2, y) || !isWater(x + 2, y) || !isWater(x, y - 2) || !isWater(x, y + 2)) continue;
        const X = x - bx, Y = y - by;
        if (age > 0.12 && age < 0.28) { dot(X - 1, Y, G1); dot(X + 1, Y, G1); dot(X, Y - 1, G1); dot(X, Y + 1, G1); }
        dot(X, Y, G0);
      }
    }

    function start() {
      if (started) return;
      if (!BANKS.ready() && waited++ < 60) { setTimeout(start, 100); return; }   // the reeds are mirrored too
      started = true;
      const it = build(), step = () => { const t0 = performance.now(); let d; do { d = it.next(); } while (!d.done && performance.now() - t0 < 6); if (!d.done) setTimeout(step, 0); };
      step();
    }

    function draw(g, cx, cy, vw, vh, time) {
      if (!ready) return false;
      let tk = Math.floor(time * FPS); if (cost > 7) tk &= ~1;   // a slow phone: every second picture
      const nw = vw + 2 * M, nh = vh + 2 * M;
      if (!buf || buf.width !== nw || buf.height !== nh) {
        buf = document.createElement('canvas'); buf.width = nw; buf.height = nh; bctx = buf.getContext('2d'); img = bctx.createImageData(nw, nh); px = new Uint32Array(img.data.buffer); tick = -1;
      }
      const out = cx < bx || cy < by || cx + vw > bx + nw || cy + vh > by + nh;
      if (tk !== tick || out) { tick = tk; bx = cx - M; by = cy - M; const t0 = performance.now(); paint(); cost += (performance.now() - t0 - cost) * 0.05; }
      if (any) {
        g.drawImage(buf, wx0, wy0, wx1 - wx0, wy1 - wy0, bx - cx + wx0, by - cy + wy0, wx1 - wx0, wy1 - wy0);
        for (const m of seen) mirror(g, m, cx, cy, time);
      }
      seen.length = 0;
      return any;
    }

    // v0.86: the renderer tells what it drew (who, where, how deep in the water); the next picture of the water mirrors it
    const seen = [];
    let mc = null, mg = null;
    function saw(spr, x, y, sink, flip, alpha) { if (ready && spr && spr._ax && (x > 1180 || y > 1240)) seen.push({ spr, x, y, sink, flip, alpha }); }
    function mirror(g, m, cx, cy, time) {
      const x = Math.round(m.x), y = Math.round(m.y) + (m.sink > 0 ? 0 : 3), spr = m.spr, w = spr.width, tall = Math.min(spr._ay, spr.height) - m.sink;
      if (WORLD_GEN.getSurfaceType(m.x, m.y) === SURF.BRIDGE) return;
      let near = false; for (let k = 2; k < tall && !near; k += 6) near = WORLD_GEN.getSurfaceType(x - 8, y + k) === SURF.WATER || WORLD_GEN.getSurfaceType(x + 8, y + k) === SURF.WATER;
      if (!near) return;
      const cw = w + 8, left = x - (m.flip ? w - spr._ax : spr._ax) - 4;
      const bx0 = Math.max(left, bx + wx0), by0 = Math.max(y, by + wy0), bx1 = Math.min(left + cw, bx + wx1), by1 = Math.min(y + tall, by + wy1);   // only where the picture of the water is fresh
      if (bx1 <= bx0 || by1 <= by0) return;
      if (!mc) { mc = document.createElement('canvas'); mg = mc.getContext('2d'); }
      if (mc.width < cw || mc.height < tall) { mc.width = Math.max(mc.width, cw); mc.height = Math.max(mc.height, tall); }
      mg.setTransform(1, 0, 0, 1, 0, 0); mg.globalCompositeOperation = 'source-over'; mg.globalAlpha = 1; mg.clearRect(0, 0, mc.width, mc.height); mg.imageSmoothingEnabled = false;
      const ts = Math.floor(time * FPS) / FPS;
      for (let j = 0; j < tall; j += 2) {
        const dx = Math.round(Math.sin((y + j) * 0.6 + ts * 2.3) * 1.1 + Math.sin((y + j) * 0.23 - ts * 3.1) * 0.5);
        mg.globalAlpha = 1 - 0.5 * j / tall;
        const sy = Math.max(0, tall - 2 - j), sh = tall - j - sy;                        // two rows at a time, upside down
        mg.setTransform(m.flip ? -1 : 1, 0, 0, -1, m.flip ? w + 4 + dx : 4 + dx, j + sh);
        mg.drawImage(spr, 0, sy, w, sh, 0, 0, w, sh);
      }
      mg.setTransform(1, 0, 0, 1, 0, 0); mg.globalAlpha = 1;
      mg.globalCompositeOperation = 'source-atop'; mg.fillStyle = 'rgba(22, 62, 112, 0.26)'; mg.fillRect(0, 0, cw, tall);
      mg.globalCompositeOperation = 'destination-in'; mg.drawImage(buf, bx0 - bx, by0 - by, bx1 - bx0, by1 - by0, bx0 - left, by0 - y, bx1 - bx0, by1 - by0);   // on the water only
      g.globalAlpha = 0.6 * m.alpha; g.drawImage(mc, 0, 0, cw, tall, left - cx, y - cy, cw, tall); g.globalAlpha = 1;
    }

    /* v0.87: the moon in the lake. It lies in one place, under the lilies, round and quiet: its lower half trembles, a pale ring around it.
       (v0.86 drew a path of white dashes and a moon that followed the screen: the user rightly saw them as a fault of the game) */
    const MOONS = [{ x: 1424, y: 868, r: 10 }, { x: 1200, y: 1560, r: 14 }];   // v0.104: and one in the forest lake
    const blend = (o, r, g, b, a) => { const c = px[o]; if (!c) return; const f = (v, w) => Math.round(v + (w - v) * a); px[o] = ((255 << 24) | (f((c >> 16) & 255, b) << 16) | (f((c >> 8) & 255, g) << 8) | f(c & 255, r)) >>> 0; };
    function moonlight(t) {
      const power = sky.night; if (power < 0.04) return;
      for (const MOON of MOONS) moonIn(MOON, t, power);
    }
    function moonIn(MOON, t, power) {
      const w = img.width, h = img.height, R = MOON.r, mx = MOON.x - bx, my = MOON.y - by, ts = Math.floor(t * 10) / 10;
      if (mx < -20 || my < -20 || mx > w + 20 || my > h + 20) return;
      for (let j = -R - 5; j <= R + 5; j++) {
        const y = my + j; if (y < 0 || y >= h) continue;
        const low = Math.max(0, j + 2) / R, dx = Math.round(Math.sin(y * 0.0 + (MOON.y + j) * 0.75 + ts * 1.6) * (0.3 + low * 1.1));
        const thin = low > 0.35 && Math.sin((MOON.y + j) * 1.9 - ts * 1.3) > 0.45 ? 0.45 : 1;       // a ripple passes over it
        for (let i = -R - 5; i <= R + 5; i++) {
          const x = mx + i + dx; if (x < 0 || x >= w) continue;
          const e = Math.sqrt(i * i + j * j);
          if (e <= R + 0.3) {
            const sea = (i + 3) * (i + 3) + (j + 3) * (j + 3) < 8 || (i - 3) * (i - 3) + (j - 1) * (j - 1) < 5 || (i + 1) * (i + 1) + (j - 5) * (j - 5) < 3;
            if (e > R - 1.3) blend(y * w + x, 206, 224, 250, 0.85 * power * thin); else if (sea) blend(y * w + x, 222, 232, 248, 0.94 * power * thin); else blend(y * w + x, 250, 252, 255, 0.96 * power * thin);
          } else if (e < R + 2.4) blend(y * w + x, 150, 190, 240, 0.34 * power); else if (e < R + 4.8) blend(y * w + x, 130, 176, 232, 0.16 * power);
        }
      }
    }
    // for the lighting: the night is a little less dark around it (null = not now)
    const moons = () => ready && sky.night > 0.04 ? MOONS.map((m) => ({ x: m.x, y: m.y, power: sky.night })) : [];

    return { saw, moons, main: () => pool.length ? pool[0].P : null, start, draw, ready: () => ready, size: () => dep && dep.length };
  })();

  /* v0.124: WEATHER - rain, in pixel art (the user: "very professional, and the lake and the river react to it").
     Some days it rains, at an hour of its own, for 1-3 game hours: first the clouds gather (the light dims and cools, the cloud shadows
     thicken, no butterflies), then the rain comes in, swells and eases with gusts, and clears; the ground stays wet a while and dries.
     - drops: slanted 1-px streaks in two layers (near: longer, brighter, faster; far: short and faint), the slant follows the wind;
     - every near drop lands: a tiny splash on the ground, a ring on the water;
     - the river and the lake: rings all over the surface, opening and fading, more as it rains harder;
     - puddles: on the farm's earth (yard, roads) they grow while it rains (pixel blobs that spread), catch rings, and dry slowly after;
     - sound: AMBIENCE 'rain' when its file is there; until then a soft rain made by code (muffled inside the coop).
     The rain of a day is decided by its day number (the same after a reload). The RAIN button in SETTINGS forces it (test). */
  const WEATHER = (() => {
    const SURF = CONFIG.SURF;
    let rain = 0, cloud = 0, wet = 0, force = 0, t = 0, slant = 0.25;
    const frac = (v) => v - Math.floor(v), hash = (n) => frac(Math.sin(n * 12.9898 + 4.1) * 43758.5453);
    const sm = (a, b, x) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
    // the day's rain: 40% of the days, starting 06:00-22:00, 60-180 game minutes, its own strength
    function episode(day) {
      if (hash(day) > 0.4) return null;
      const start = day * CLOCK.DAY + 360 + hash(day + 0.31) * 960, dur = 60 + hash(day + 0.57) * 120;
      return { start, end: start + dur, peak: 0.45 + hash(day + 0.83) * 0.55 };
    }
    function wanted() {   // [clouds 0..1, rain 0..1] for this moment
      if (force) return [1, 0.85];
      const m = CLOCK.now(), d = Math.floor(m / CLOCK.DAY);
      for (const e of [episode(d), episode(d - 1)]) {
        if (!e) continue;
        const c = sm(e.start - 25, e.start, m) * (1 - sm(e.end + 10, e.end + 45, m));   // clouds come 25 min before, leave 45 min after
        const r = sm(e.start, e.start + 12, m) * (1 - sm(e.end - 15, e.end, m));        // the rain swells in, eases out
        if (c > 0) return [c, r * e.peak];
      }
      return [0, 0];
    }
    function update(dt) {
      t += dt;
      const [wc, wr] = wanted();
      const swell = 0.78 + 0.22 * Math.sin(t * 0.11) * Math.sin(t * 0.047 + 1.3);         // gusts: the rain swells and eases
      cloud += (wc - cloud) * Math.min(1, dt / 6);
      const want = cloud > 0.55 ? wr * swell : 0;
      rain += (want - rain) * Math.min(1, dt / (want > rain ? 7 : 5));
      if (rain < 0.002 && want === 0) rain = 0;
      wet = Math.max(0, Math.min(1, wet + (rain > 0.05 ? dt * rain / 70 : -dt / 240)));   // soaks in ~1-2 min, dries in ~4 min
      slant = 0.34 + 0.1 * Math.sin(t * 0.06) + 0.1 * rain;   // the wind drives it slanting
      AMBIENCE.setRain(rain);
      AUDIO.setRainSynth(SND_LIB.rain ? 0 : rain);
    }
    // the light: darker and cooler under the clouds; no sunset glow, no butterflies, fireflies hide from the rain
    function adjust(tod) {
      if (cloud < 0.005) return tod;
      tod.cloudAlpha = Math.max(tod.cloudAlpha, 0.1) + 0.2 * cloud;
      tod.tintAlpha *= 1 - 0.7 * cloud;
      tod.darkAlpha = Math.min(0.92, tod.darkAlpha + 0.1 * cloud);
      tod.butterflies *= 1 - cloud;
      tod.fireflies *= 1 - Math.min(1, rain * 2);
      tod._wet = cloud;
      return tod;
    }

    // ---- the drops (screen pixels) ----
    const STREAK = {};
    function streak(len, near, sl) {   // a pre-drawn 1-px slanted line, brighter at its head
      const key = len + '_' + near + '_' + Math.round(sl * 20);
      if (STREAK[key]) return STREAK[key];
      const w = Math.ceil(len * sl) + 2, c = document.createElement('canvas'); c.width = w; c.height = len;
      const g = c.getContext('2d');
      for (let i = 0; i < len; i++) {   // i = 0 tail (top) .. len-1 head (bottom)
        const a = (near ? 0.3 : 0.16) + (i / (len - 1)) * (near ? 0.55 : 0.3);
        g.fillStyle = near ? (i === len - 1 ? 'rgba(236, 244, 252, 0.95)' : `rgba(206, 222, 240, ${a.toFixed(3)})`) : `rgba(182, 198, 220, ${a.toFixed(3)})`;
        g.fillRect(Math.round(i * sl), i, 1, 1);
      }
      return (STREAK[key] = c);
    }
    const drops = [], rings = [], splashes = [];
    function spawn(d, vw, vh, top) {
      d.near = Math.random() < 0.42;
      d.vy = d.near ? 260 + Math.random() * 70 : 170 + Math.random() * 40;
      d.len = d.near ? 8 + Math.floor(Math.random() * 4) : 4 + Math.floor(Math.random() * 2);
      d.y = top ? -d.len - Math.random() * 40 : Math.random() * vh;
      d.x = -30 + Math.random() * (vw + 60);
      d.end = Math.max(d.y + 12, Math.random() * (vh + 8));
    }
    let lastCam = null;
    function step(dt, cx, cy, vw, vh) {
      const n = Math.round(rain * 330 * (vw * vh) / (432 * 240));
      while (drops.length < n) { const d = {}; spawn(d, vw, vh, drops.length > 0 && rain > 0.1); drops.push(d); }
      if (drops.length > n) drops.length = n;
      if (lastCam) { const mx = cx - lastCam[0], my = cy - lastCam[1]; if (Math.abs(mx) < 40 && Math.abs(my) < 40) for (const d of drops) { d.x -= mx; d.y -= my; d.end -= my; } }   // the drops are in the world, the view moves over them
      lastCam = [cx, cy];
      for (const d of drops) {
        d.y += d.vy * dt; d.x += d.vy * slant * dt;
        if (d.y >= d.end) {
          if (d.near || Math.random() < 0.25) land(d.x + cx, d.end + cy, d.near);
          spawn(d, vw, vh, true);
        }
      }
      // more rings on the water in view than the drops we draw (the rain falls everywhere)
      let k = rain * 120 * dt;
      while (k > 0) {
        if (Math.random() < k) { const x = cx + Math.random() * vw, y = cy + Math.random() * vh; if (WORLD_GEN.getSurfaceType(x, y) === SURF.WATER) ring(x, y, Math.random() < 0.3); }
        k -= 1;
      }
      if (wet > 0.15) { let q = rain * 30 * dt; for (const p of puddles()) { if (p.x < cx || p.x > cx + vw || p.y < cy || p.y > cy + vh) continue;   // rings in the puddles too
        if (Math.random() < q * p.W / 60) { const a = Math.random() * 6.28, r = Math.random() * 0.6; const x = p.x + Math.cos(a) * r * p.W / 2, y = p.y + Math.sin(a) * r * p.H / 2; if (inPuddle(x, y)) ring(x, y, false, true); } } }
      for (let i = rings.length - 1; i >= 0; i--) if ((rings[i].a += dt / rings[i].life) >= 1) rings.splice(i, 1);
      for (let i = splashes.length - 1; i >= 0; i--) if ((splashes[i].a += dt / 0.2) >= 1) splashes.splice(i, 1);
    }
    function ring(x, y, big, small) { if (rings.length < 300) rings.push({ x: Math.round(x), y: Math.round(y), a: 0, life: big ? 0.8 : small ? 0.45 : 0.6, r: big ? 6 : small ? 2.6 : 4.2, dim: small ? 0.55 : 1 }); }
    function land(x, y, near) {
      if (WORLD_GEN.getSurfaceType(x, y) === SURF.WATER) return ring(x, y, near && Math.random() < 0.4);
      const p = inPuddle(x, y); if (p) return ring(x, y, false, true);
      if (splashes.length < 200) splashes.push({ x: Math.round(x), y: Math.round(y), a: 0, big: near });
    }

    // ---- puddles on the farm's earth ----
    let PUD = null;
    function puddles() {
      if (PUD) return PUD; PUD = [];
      let s = 91; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
      const dirt = (x, y) => { const v = WORLD_GEN.getSurfaceType(x, y); return v === SURF.DIRT || v === SURF.YARD; };
      for (let k = 0; k < 3000 && PUD.length < 46; k++) {
        const x = 180 + rnd() * 1560, y = 200 + rnd() * 980, rx = 7 + Math.floor(rnd() * 11), ry = Math.max(3, Math.round(rx * (0.4 + rnd() * 0.16)));
        let ok = true;
        for (const [u, v] of [[0, 0], [-rx - 2, 0], [rx + 2, 0], [0, -ry - 2], [0, ry + 2], [-rx, -ry], [rx, ry], [-rx, ry], [rx, -ry]]) if (!dirt(x + u, y + v)) { ok = false; break; }
        if (!ok || WORLD_GEN.isBlocked(x - rx - 2, y - ry - 2, rx * 2 + 4, ry * 2 + 4) || PUD.some(p => Math.hypot(p.x - x, p.y - y) < 54)) continue;
        // the blob: every pixel gets a level at which the water reaches it (organic edge from noise); it spreads as the ground soaks
        const W = rx * 2 + 3, H = ry * 2 + 3, v = new Float32Array(W * H), ph = rnd() * 6.28, ph2 = rnd() * 6.28;
        for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
          const dx = (i - W / 2 + 0.5) / rx, dy = (j - H / 2 + 0.5) / ry, a = Math.atan2(dy, dx);
          v[j * W + i] = Math.hypot(dx, dy) * (1 + 0.16 * Math.sin(a * 3 + ph) + 0.1 * Math.sin(a * 5 + ph2));
        }
        PUD.push({ x: Math.round(x), y: Math.round(y), W, H, v, size: 0.75 + rnd() * 0.35, cache: {} });
      }
      return PUD;
    }
    const level = (p) => Math.min(1.05, wet * 1.6 * p.size) - 0.1;
    function inPuddle(x, y) {
      if (wet < 0.1) return null;
      for (const p of puddles()) {
        const i = Math.round(x - p.x + p.W / 2), j = Math.round(y - p.y + p.H / 2);
        if (i >= 0 && j >= 0 && i < p.W && j < p.H && p.v[j * p.W + i] < level(p)) return p;
      }
      return null;
    }
    function puddleCanvas(p, L) {
      const q = Math.round(L * 20); if (p.cache[q]) return p.cache[q];
      const c = document.createElement('canvas'); c.width = p.W; c.height = p.H; const g = c.getContext('2d'), lv = q / 20;
      for (let j = 0; j < p.H; j++) for (let i = 0; i < p.W; i++) {
        const v = p.v[j * p.W + i]; if (v >= lv + 0.16) continue;
        let col;
        if (v >= lv) col = 'rgba(52, 36, 24, 0.4)';                                          // the soaked mud round it
        else if (v >= lv - 0.12) col = 'rgba(64, 50, 38, 0.85)';                             // its shallow edge: muddy water, no outline
        else {
          const up = 1 - j / p.H;                                                             // the grey sky in it, lighter at the far (upper) side
          col = up > 0.62 ? 'rgb(96, 110, 126)' : up > 0.35 ? 'rgb(82, 96, 112)' : 'rgb(70, 82, 98)';
          if (up > 0.45 && j % 2 === 0 && v < lv - 0.28 && ((i * 5 + j * 3 + (p.x & 7)) % 9) < 4) col = 'rgb(150, 164, 180)';   // the sky's light, in short level lines
        }
        g.fillStyle = col; g.fillRect(i, j, 1, 1);
      }
      return (p.cache[q] = c);
    }

    // ---- drawing ----
    function drawGround(ctx, cx, cy, vw, vh) {   // the soaked ground, puddles, rings, splashes: under everything standing
      if (wet > 0.01) { ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = `rgba(120, 112, 108, ${(0.32 * wet).toFixed(3)})`; ctx.fillRect(0, 0, vw, vh); ctx.restore(); }
      if (wet > 0.05) for (const p of puddles()) {
        if (p.x + p.W < cx || p.x - p.W > cx + vw || p.y + p.H < cy || p.y - p.H > cy + vh) continue;
        const L = level(p); if (L <= -0.1) continue;
        ctx.drawImage(puddleCanvas(p, L), Math.round(p.x - p.W / 2 - cx), Math.round(p.y - p.H / 2 - cy));
      }
      for (const r of rings) {
        const sx = r.x - cx, sy = r.y - cy; if (sx < -6 || sy < -6 || sx > vw + 6 || sy > vh + 6) continue;
        const R = 1 + r.a * r.r, al = Math.pow(1 - r.a, 1.3) * r.dim, n = Math.max(8, Math.round(R * 6));
        if (r.a < 0.2) { ctx.fillStyle = `rgba(240, 248, 255, ${(0.9 * (1 - r.a * 4)).toFixed(3)})`; ctx.fillRect(sx, sy - 1 - Math.round(r.a * 10), 1, 1); ctx.fillRect(sx, sy, 1, 1); }   // the drop hits and jumps back up
        if (R > 2) { ctx.fillStyle = `rgba(20, 50, 80, ${(0.28 * al).toFixed(3)})`; const Ri = R - 1;   // the trough inside the crest
          for (let k = 0; k < n; k += 2) { const a = k / n * Math.PI * 2; ctx.fillRect(Math.round(sx + Math.cos(a) * Ri), Math.round(sy + Math.sin(a) * Ri * 0.5), 1, 1); } }
        ctx.fillStyle = `rgba(226, 240, 250, ${(0.85 * al).toFixed(3)})`;                   // the bright crest
        for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2; ctx.fillRect(Math.round(sx + Math.cos(a) * R), Math.round(sy + Math.sin(a) * R * 0.5), 1, 1); }
      }
      for (const s of splashes) {
        const sx = s.x - cx, sy = s.y - cy; if (sx < -3 || sy < -3 || sx > vw + 3 || sy > vh + 3) continue;
        const f = Math.floor(s.a * 3), al = s.big ? 0.85 : 0.55;
        ctx.fillStyle = `rgba(220, 232, 246, ${(al * (1 - s.a * 0.5)).toFixed(3)})`;
        if (f === 0) { ctx.fillRect(sx, sy, 1, 1); if (s.big) ctx.fillRect(sx, sy - 1, 1, 1); }                       // it hits
        else if (f === 1) { ctx.fillRect(sx - 1, sy - 1, 1, 1); ctx.fillRect(sx + 1, sy - 1, 1, 1); if (s.big) ctx.fillRect(sx, sy - 2, 1, 1); }   // a little crown
        else { ctx.fillRect(sx - 2, sy, 1, 1); ctx.fillRect(sx + 2, sy, 1, 1); if (s.big) { ctx.fillRect(sx - 1, sy - 2, 1, 1); ctx.fillRect(sx + 1, sy - 2, 1, 1); } }   // the droplets fall back
      }
    }
    function drawSky(ctx, vw, vh) {   // the grey of the clouds over the land, then the falling rain
      if (cloud > 0.005) {
        ctx.save(); ctx.globalCompositeOperation = 'multiply';
        ctx.fillStyle = `rgba(150, 160, 178, ${(0.5 * cloud).toFixed(3)})`; ctx.fillRect(0, 0, vw, vh);
        ctx.restore();
      }
      if (!drops.length) return;
      for (const d of drops) { const s = streak(d.len, d.near ? 1 : 0, slant); ctx.drawImage(s, Math.round(d.x - d.len * slant), Math.round(d.y - d.len)); }
    }
    return { update, adjust, step, drawGround, drawSky, toggle: () => (force = force ? 0 : 1), forced: () => !!force, _test: (o) => { if ('wet' in o) wet = o.wet; if ('cloud' in o) cloud = o.cloud; if ('rain' in o) rain = o.rain; }, state: () => ({ rain: +rain.toFixed(2), cloud: +cloud.toFixed(2), wet: +wet.toFixed(2), drops: drops.length, rings: rings.length, puddles: PUD ? PUD.length : 0 }), episode };
  })();

  // v0.187: THE DOG (his companion, a black and white collie; brown/white and tricolour later with the same prompts, assets/dog/PROMPTS.md).
  // Stage 1 (his choice, 15% of the week left): side view only, facing right in the sheet (left = mirrored): 8 walk frames (video
  // 1000150604, loop 202-224 of 25 frames) + 1 standing frame, 46x35, feet at (23, 33), tools/build_dog.py (scale 0.04777 = 30 px tall).
  // He follows the farmer ON THE FARMER'S OWN PATH (a trail of his steps), so he never cuts through fences, water or the house.
  const DOG_BLACK_SIDE_B64 = "@17:4";
  // v0.190 (his note: "the way it follows the farmer is not professional; that calm walk is how a dog walks ALONE"): a real dog keeps up
  // with a walking man at a TROT (mouth open, panting), runs when he runs (the run sheet comes next), and only WALKS calmly when he is
  // rested and just adjusting his place. Trot: video 1000150610 (loop 159-180 of 24 frames, frame 0 = standing and panting), 48x35, feet (24, 33).
  const DOG_BLACK_TROT_B64 = "@17:5";
  // v0.191: the RUN (gallop), video 1000150611 (loop 217-233 of 18 frames), 54x35, feet (27, 33), same scale 0.04777
  const DOG_BLACK_RUN_B64 = "@17:6";
  // v0.193 SITTING: 6 frames sitting down + 8 frames sitting (loop). Panting: video 1000150616 (down 26-51, loop 96-118 of 25 frames),
  // 48x36 feet (24, 34); mouth closed (rested): video 1000150605 (down 28-53, loop 81-99 of 21; that video's dog is 5% smaller, so scale
  // 0.05016), 48x35 feet (24, 33). Both placed on the trot's anchor (tools/dog_clip.py), so standing -> sitting never jumps.
  const DOG_BLACK_SITPANT_B64 = "@17:7";
  const DOG_BLACK_SIT_B64 = "@17:8";
  // v0.193 THE DOG'S BRAIN (his order: "behaviour must be realistic, no boring repetition; he is not a machine following at the same
  // distance"). Three moods: FOLLOW (on the farmer's trail, never through fences or water), REST (stands, looks at him, sits down, pants,
  // closes his mouth once rested) and WANDER (when the farmer stays still a long time: calm walks to spots near him, pauses, comes back).
  // Nothing is fixed: the distance he keeps changes every few seconds, his pace wobbles, on long walks he stops now and then (to sniff)
  // and runs to catch up, every wait is a random length.
  const DOG = (() => {
    const G = { walk: { b64: DOG_BLACK_SIDE_B64, FW: 46, FH: 35, AX: 23, AY: 33, stride: 26 },
                trot: { b64: DOG_BLACK_TROT_B64, FW: 48, FH: 35, AX: 24, AY: 33, stride: 40 },
                run: { b64: DOG_BLACK_RUN_B64, FW: 54, FH: 35, AX: 27, AY: 33, stride: 66 },
                sitp: { b64: DOG_BLACK_SITPANT_B64, FW: 48, FH: 36, AX: 24, AY: 34, ms: 130 },
                sit: { b64: DOG_BLACK_SIT_B64, FW: 48, FH: 35, AX: 24, AY: 33, ms: 110 } };
    const NW = 8, NT = 6, CLOSE = 24, PANT_S = 20, DOWN_S = 0.6;
    const rnd = (a, b) => a + Math.random() * (b - a);
    let trail = [], dc = 0, fx = 0, fv = 0, px0 = 0, py0 = 0, clock = 0, wob = Math.random() * 9;
    const d = { x: 0, y: 0, face: 'right', v: 0, anim: 0, gait: 'stand', moving: false, pant: 0, placed: false,
                mood: 'follow', pose: 'stand', poseT: 0, gap: 44, gapT: 0, stopT: 0, nextSniff: rnd(10, 22), walkT: 0,
                restT: 0, sitAt: 2, wanderAt: 15, wt: null, pauseT: 0, sitT: 0 };
    for (const k in G) LATER.add(() => { let u = null; try { u = IMG(G[k].b64); } catch (e) { console.error(e); return; }
      const im = new Image(); im.onload = () => { G[k].img = im; }; im.src = u; });
    function restart() { const p = PLAYER.state; trail = [{ x: d.x, y: d.y, c: 0 }, { x: p.x, y: p.y, c: Math.max(0.01, Math.hypot(p.x - d.x, p.y - d.y)) }]; dc = 0; }
    function place() { const p = PLAYER.state; d.x = p.x - 36; d.y = p.y + 2; d.placed = true; px0 = p.x; py0 = p.y; restart(); }
    const free = (x, y) => !WORLD_GEN.isBlocked(x - 10, y - 4, 20, 6);
    function lineFree(x0, y0, x1, y1) { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 6); for (let k = 1; k <= n; k++) if (!free(x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n)) return false; return true; }
    function pickSpot() {   // a calm spot near the farmer he can walk to in a straight line
      const p = PLAYER.state;
      for (let k = 0; k < 12; k++) { const a = rnd(0, Math.PI * 2), r = rnd(30, 95), x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r * 0.7;
        if (Math.hypot(x - d.x, y - d.y) > 18 && free(x, y) && lineFree(d.x, d.y, x, y)) return { x, y }; }
      return null;
    }
    // sitting down / getting up take DOWN_S; he must be standing before he moves
    function stand() { if (d.pose === 'sitting' || d.pose === 'down') { d.poseT = d.pose === 'down' ? DOWN_S - d.poseT : 0; d.pose = 'up'; } return d.pose === 'stand'; }
    function rest() { d.mood = 'rest'; d.restT = 0; d.sitAt = rnd(0.8, 4.5); d.wanderAt = rnd(12, 26); }
    function look(px) { if (Math.abs(px - d.x) > 14 && d.pose === 'stand') d.face = px > d.x ? 'right' : 'left'; }
    function update(dt) {
      if (!d.placed) place();
      clock += dt;
      if (d.pose === 'down' || d.pose === 'up') { d.poseT += dt; if (d.poseT >= DOWN_S) { d.pose = d.pose === 'down' ? 'sitting' : 'stand'; d.poseT = 0; } }
      if (d.pose === 'sitting') d.sitT += dt;
      if (HOUSE.active()) { d.v = 0; d.moving = false; d.gait = 'stand'; d.pant = Math.max(0, d.pant - dt); return; }   // he waits outside
      const p = PLAYER.state, last = trail[trail.length - 1], step = Math.hypot(p.x - last.x, p.y - last.y);
      const mv = Math.hypot(p.x - px0, p.y - py0); px0 = p.x; py0 = p.y;
      if (dt > 0) fv += ((mv < 90 ? mv : 0) / dt - fv) * Math.min(1, dt * 3);   // how fast the farmer goes (smoothed)
      if (step > 90) restart();   // the farmer jumped (out of the house, a new game...)
      else if (step >= 2) trail.push({ x: p.x, y: p.y, c: last.c + step });
      const going = fv > 10, straight = Math.hypot(p.x - d.x, p.y - d.y);
      if ((d.gapT -= dt) <= 0) { d.gap = rnd(32, 74); d.gapT = rnd(4, 11); }   // the distance he likes changes all the time
      // ---- WANDER: calm walks near the farmer while he stays still
      if (d.mood === 'wander') {
        if (going || straight > 150) { d.mood = 'follow'; restart(); }
        else {
          let vt = 0;
          if (d.pauseT > 0) { d.pauseT -= dt; if (d.pauseT <= 0) { d.wt = Math.random() < 0.65 ? pickSpot() : null; if (!d.wt) rest(); } }
          else if (d.wt && stand()) {
            const dx = d.wt.x - d.x, dy = d.wt.y - d.y, L = Math.hypot(dx, dy);
            if (L < 3) { d.wt = null; d.pauseT = rnd(2, 6); if (Math.random() < 0.3) { d.pose = 'down'; d.poseT = 0; } }
            else vt = Math.min(rnd(26, 30), L * 3);
          }
          d.v += (vt - d.v) * Math.min(1, dt * 5); if (vt === 0 && d.v < 3) d.v = 0;
          if (d.v > 0 && d.wt) { const dx = d.wt.x - d.x, dy = d.wt.y - d.y, L = Math.hypot(dx, dy) || 1, st = Math.min(L, d.v * dt);
            if (free(d.x + dx / L * st, d.y + dy / L * st)) { d.x += dx / L * st; d.y += dy / L * st; if (Math.abs(dx) > 2) d.face = dx > 0 ? 'right' : 'left'; }
            else { d.wt = null; d.pauseT = rnd(1, 3); } }
          if (!d.wt && d.pauseT <= 0) d.mood = 'rest';
          if (!d.moving && d.pose === 'stand' && d.pauseT > 0) look(p.x);
          return finish(dt, false);
        }
      }
      // ---- REST: he stays near, looks at the farmer, sits down, pants until rested; after a long wait he goes wandering
      if (d.mood === 'rest') {
        const end = trail[trail.length - 1].c;
        if (going && (end - dc > d.gap + 8 || straight > d.gap + 14)) { d.mood = 'follow'; d.walkT = 0; }
        else {
          d.restT += dt; d.v = 0;
          if (d.pose === 'stand' && d.restT > d.sitAt && d.restT < d.wanderAt) { d.pose = 'down'; d.poseT = 0; d.sitT = 0; }
          if (d.restT > d.wanderAt && d.pant <= 0 && stand()) { d.mood = 'wander'; d.wt = pickSpot(); d.pauseT = d.wt ? 0 : rnd(3, 8); }
          look(p.x);
          return finish(dt, false);
        }
      }
      // ---- FOLLOW: on his trail, at the distance he likes now, at the farmer's pace (with a little wobble)
      if (!stand()) { d.v = 0; return finish(dt, false); }
      for (let k = trail.length - 1, n = 0; k > 0 && n < 240; k--, n++) if (trail[k].c > dc + 20 && Math.hypot(trail[k].x - d.x, trail[k].y - d.y) < 14) { dc = trail[k].c; break; }
      const end = trail[trail.length - 1].c, lag = end - dc;
      if (lag > 340) dc = end - 220;   // left far behind (the farmer on horseback)
      if (going) { d.walkT += dt; if ((d.nextSniff -= dt) <= 0 && d.walkT > 5 && lag < 110) { d.stopT = rnd(1.2, 3.2); d.nextSniff = rnd(12, 30); } }
      let vt = 0;
      if (d.stopT > 0) d.stopT -= dt;   // he stopped to sniff something: the farmer goes on, then he runs to catch up
      else if (straight > CLOSE) vt = Math.max(0, Math.min(230, (going ? fv : 0) + (lag - d.gap) * 2.4)) * (1 + 0.07 * Math.sin(clock * 0.9 + wob));
      if (vt > 0 && vt < 18 && !going) vt = lag - d.gap > 3 ? 18 : 0;
      d.v += (vt - d.v) * Math.min(1, dt * (vt < d.v ? 8 : 4)); if (vt === 0 && d.v < 4) d.v = 0;
      dc = Math.max(dc, Math.min(dc + d.v * dt, end - CLOSE));
      while (trail.length > 2 && trail[1].c <= dc) trail.shift();
      const a = trail[0], b = trail[1] || a, t = b.c > a.c ? Math.max(0, Math.min(1, (dc - a.c) / (b.c - a.c))) : 1;
      const nx = a.x + (b.x - a.x) * t, ny = a.y + (b.y - a.y) * t;
      if (dt > 0) fx += ((nx - d.x) / dt - fx) * Math.min(1, dt * 8);
      d.x = nx; d.y = ny;
      if (d.v === 0 && !going && d.stopT <= 0) rest();
      return finish(dt, true);
    }
    function finish(dt, onTrail) {
      d.moving = d.v > 3;
      if (!d.moving) d.gait = 'stand';
      else if (G.run.img && (d.gait === 'run' ? d.v > 92 : d.v > 112)) d.gait = 'run';
      else if (d.gait === 'trot' ? (d.v < 38 && d.pant <= 0) : (d.v < 50 && d.pant <= 0)) d.gait = 'walk';
      else d.gait = 'trot';
      if (d.gait === 'trot' || d.gait === 'run') d.pant = PANT_S; else d.pant = Math.max(0, d.pant - dt);   // he pants ~20 s after the effort
      if (d.moving) { d.anim += d.v * dt / (G[d.gait].stride / NW); if (onTrail) { if (fx > 12) d.face = 'right'; else if (fx < -12) d.face = 'left'; } }
    }
    // the picture now
    function frame() {
      const S2 = d.pant > 0 && G.sitp.img ? G.sitp : G.sit;
      if (d.moving) return [G[d.gait], Math.floor(d.anim) % NW];
      if ((d.pose === 'down' || d.pose === 'up') && S2.img) { const k = Math.min(NT - 1, Math.floor(d.poseT / DOWN_S * NT)); return [S2, d.pose === 'down' ? k : NT - 1 - k]; }
      if (d.pose === 'sitting' && S2.img) return [S2, NT + Math.floor(d.sitT * 1000 / S2.ms) % NW];
      return [d.pant > 0 && G.trot.img ? G.trot : G.walk, NW];
    }
    function pushDraw(dl, cx, cy, vw, vh) { if (G.walk.img && d.placed && d.x + 30 > cx && d.x - 30 < cx + vw && d.y + 6 > cy && d.y - 40 < cy + vh) dl.push({ type: 'dog', sortY: d.y }); }
    function draw(g, cx, cy, lift) {
      let [S, k] = frame(); if (!S.img) { S = G.walk; k = NW; }
      const x = Math.round(d.x - cx), y = Math.round(d.y - cy) - lift;
      g.fillStyle = 'rgba(20, 30, 15, 0.22)'; g.fillRect(x - 12, y - 1, 24, 2); g.fillRect(x - 9, y - 2, 18, 4);
      if (d.face === 'right') { g.drawImage(S.img, k * S.FW, 0, S.FW, S.FH, x - S.AX, y - S.AY, S.FW, S.FH); return; }
      g.save(); g.translate(x, y); g.scale(-1, 1); g.drawImage(S.img, k * S.FW, 0, S.FW, S.FH, -S.AX, -S.AY, S.FW, S.FH); g.restore();
    }
    function serialize() { return d.placed ? { x: Math.round(d.x * 10) / 10, y: Math.round(d.y * 10) / 10, face: d.face } : null; }
    function restore(o) { if (!o || !isFinite(o.x) || !isFinite(o.y)) return; d.x = o.x; d.y = o.y; d.face = o.face === 'left' ? 'left' : 'right'; d.placed = true; px0 = PLAYER.state.x; py0 = PLAYER.state.y; restart(); }
    return { update, pushDraw, draw, serialize, restore, state: d };
  })();

  /* v0.195: MEADOW - what stands on the painted ground (his order 2026-12-22): 1. clumps of grass in the ground's own colours, thick where
     the grass is thick (WORLD_GEN.grassAt), none where it is trodden; they sway, lean over when a gust (WIND) passes and are pushed aside by
     the farmer, the horse, the dog and the chickens, then stand up again. 2. shadows where things touch the ground: under the crowns
     of the trees and along the foot of houses, fences, bushes and stones. All shadows go on ONE layer, laid on the ground once, so they never add
     up to black in the woods. Nothing here is saved or baked: the places come from the map itself, the same every time. */
  const MEADOW = (() => {
    const LEAF = [   // the clumps: darker at the root and lighter at the tip than the ground, so that one sees them stand
      [[42, 68, 33], [48, 78, 35], [84, 126, 46], [118, 162, 58], [156, 194, 80]],
      [[50, 74, 34], [58, 86, 36], [100, 136, 46], [138, 170, 60], [176, 200, 86]],
      [[62, 80, 35], [74, 92, 38], [124, 144, 50], [162, 176, 70], [196, 204, 102]],
      [[84, 82, 40], [102, 98, 46], [146, 136, 62], [178, 164, 82], [206, 192, 112]]];
    const CLUMPS = false;   // v0.196: he did not like the big clumps (2026-12-22): off, kept here; only the shadows stay
    const CELL = 64, KINDS = 7, TONES = 4, BENDS = 7, cells = new Map(); let ready = false, pics = null, last = -1;
    function make() {
      const rnd = createRNG(19577); pics = [];
      for (let k = 0; k < KINDS; k++) {
        const tall = [8, 9, 11, 12, 13, 15, 17][k], wide = [5, 7, 8, 9, 11, 13, 15][k], blades = [];
        for (let i = 0, n = 7 + Math.round(k * 2); i < n; i++) {
          const u = n > 1 ? i / (n - 1) * 2 - 1 : 0, back = i % 2 === 0;
          blades.push({ x: u * wide * 0.5 + (rnd() - 0.5), h: Math.max(3, tall * (1 - Math.abs(u) * 0.36) * (0.72 + rnd() * 0.34)), l: u * (1.6 + tall * 0.2) + (rnd() - 0.5) * 1.2, c: back ? 0 : 1, hi: rnd() < 0.3 });
        }
        blades.sort((a, b) => a.c - b.c);
        const tones = [];
        for (let t = 0; t < TONES; t++) {
          const G = LEAF[t], fr = [];
          for (let b = 0; b < BENDS; b++) {
            const W = 33, H = 20, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'), push = (b - 3) * 1.5 * (0.6 + tall / 14);
            for (const q of blades) {
              const h = q.h * (1 - Math.abs(b - 3) * 0.06);
              for (let j = 0; j < h; j++) {
                const v = j / h, x = Math.round(16 + q.x + q.l * v * v + push * v * v), c = G[clamp((v < 0.1 ? 0 : (v < 0.36 ? 1 : (v < 0.74 ? 2 : 3))) + (v > 0.3 ? q.c : 0) + (q.hi && v > 0.82 ? 1 : 0), 0, 4)];
                g.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`; g.fillRect(x, H - 2 - j, 1, 1);
              }
            }
            fr.push(cv);
          }
          tones.push(fr);
        }
        pics.push(tones);
      }
    }
    function place() {
      ready = true; make(); const rnd = createRNG(19578), W = CONFIG.WORLD_W, H = CONFIG.WORLD_H, S = CONFIG.SURF, A = WHEAT.AREA, step = 17;
      for (let gy = 1; gy < H / step - 1; gy++) for (let gx = 1; gx < W / step - 1; gx++) {
        const x = Math.floor((gx + rnd()) * step), y = Math.floor((gy + rnd()) * step), r = rnd(), size = rnd(), ph = rnd() * 6.283;
        const sf = WORLD_GEN.getSurfaceType(x, y); if (sf !== S.GRASS && sf !== S.YARD) continue;
        if (WORLD_GEN.getWaterDist(x, y) < 5 || WORLD_GEN.getRoadDist(x, y) < 4) continue;
        if (x > A.x0 - 8 && x < A.x1 + 8 && y > A.y0 - 6 && y < A.y1 + 12) continue;
        const d = WORLD_GEN.grassAt(x, y), clump = vnoise(x + 907, y + 119, 44) * 0.65 + vnoise(x + 31, y + 401, 15) * 0.35;      // they grow in company
        if (r > clamp((d - 0.42) * 1.5, 0, 0.75) * clamp((clump - 0.42) * 4.2, 0.05, 1)) continue;
        if (WORLD_GEN.hitsStatic(x - 5, y - 4, 10, 6)) continue;
        const k = clamp(Math.floor(size * size * 6 + (clump - 0.45) * 5 + (d - 0.6) * 2), 0, KINDS - 1), tone = clamp(Math.floor((1 - d) * 3.4 + (vnoise(x + 131, y + 977, 58) - 0.5) * 3.2 + 0.7), 0, TONES - 1);
        const key = (y / CELL | 0) * 1000 + (x / CELL | 0); if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push({ type: 'tuft', x, y, k, tone, ph, b: 0, sortY: y });
      }
    }
    function pushDraw(list, cx, cy, vw, vh, time, still) {
      if (!CLUMPS) return;
      if (!ready) place();
      const dt = last < 0 ? 0 : clamp(time - last, 0, 0.1); if (!still) last = time;
      seen = [];
      const who = [];                                             // whoever walks through: x, y, reach
      if (!still) {
        if (HORSE.x > cx - 60 && HORSE.x < cx + vw + 60) { who.push([HORSE.x - 14, HORSE.y, 15], [HORSE.x + 14, HORSE.y, 15]); }
        if (!PLAYER.state.mounted) who.push([PLAYER.state.x, PLAYER.state.y, 12]);
        who.push([DOG.state.x, DOG.state.y, 11]);
        for (const c of CHICKENS.list) if (c.x > cx - 20 && c.x < cx + vw + 20 && c.y > cy - 20 && c.y < cy + vh + 20) who.push([c.x, c.y, 8]);
      }
      for (let j = Math.floor((cy - 2) / CELL); j <= Math.floor((cy + vh + 14) / CELL); j++) for (let i = Math.floor((cx - 13) / CELL); i <= Math.floor((cx + vw + 13) / CELL); i++) {
        const c = cells.get(j * 1000 + i); if (!c) continue;
        for (const q of c) {
          if (q.x < cx - 13 || q.x > cx + vw + 13 || q.y < cy - 2 || q.y > cy + vh + 14 || FARMLAND.isOn(Math.floor(q.x / FARMLAND.CW), Math.floor(q.y / FARMLAND.CH))) continue;
          if (!still) {
            const gs = WIND.gustAt(q.x, q.y); let to = Math.sin(time * 1.5 + q.ph + q.x * 0.03) * (0.62 + gs * 0.5) + gs * 1.9;
            for (const w of who) { const dx = q.x - w[0], dy = (q.y - w[1]) * 1.6, e = Math.hypot(dx, dy); if (e < w[2]) to += (dx >= 0 ? 3.4 : -3.4) * (1 - e / w[2] * 0.6); }
            q.b += (clamp(to, -3, 3) - q.b) * Math.min(1, dt * (Math.abs(to) > Math.abs(q.b) ? 11 : 4.5));      // pushed fast, up again slowly
          }
          list.push(q); seen.push(q);
        }
      }
    }
    function draw(g, q, cx, cy) { g.drawImage(pics[q.k][q.tone][clamp(Math.round(q.b) + 3, 0, BENDS - 1)], q.x - cx - 16, q.y - cy - 18); }

    // ---- the shadows
    const layer = document.createElement('canvas'), L = layer.getContext('2d'), foot = new Map(), crown = new Map();
    function footOf(key) {                                         // the picture's own foot line, a few pixels lower
      const s = PIXEL_ATLAS.sprites[key]; if (!s || !s.width || !s.getContext) return null;
      const old = foot.get(key); if (old && old.src === s) return old.cv;
      const w = s.width, h = s.height, d = s.getContext('2d').getImageData(0, 0, w, h).data, cv = document.createElement('canvas'), low = new Int16Array(w).fill(-1); let base = 0;
      for (let x = 0; x < w; x++) for (let y = h - 1; y >= 0; y--) if (d[(y * w + x) * 4 + 3] > 120) { low[x] = y; if (y > base) base = y; break; }
      cv.width = w + 6; cv.height = h + 8; const g = cv.getContext('2d'); g.fillStyle = '#000'; const deep = w > 90 ? 5 : (w > 24 ? 3 : 2);
      for (let x = 0; x < w; x++) {
        if (low[x] < 0 || low[x] < base - Math.max(6, h * 0.24)) continue;                  // eaves, hanging twigs: not on the ground
        g.fillRect(x, low[x] - 1, 3, deep + 1); if ((x & 1) === 0) g.fillRect(x + 1, low[x] + deep, 2, 1);
      }
      foot.set(key, { src: s, cv }); return cv;
    }
    function crownOf(w) {                                          // the shade under a tree: an uneven, leafy pool
      w = Math.max(14, Math.round(w / 6) * 6); if (crown.has(w)) return crown.get(w);
      const h = Math.max(7, Math.round(w * 0.36)), cv = document.createElement('canvas'); cv.width = w + 8; cv.height = h + 8; const g = cv.getContext('2d'); g.fillStyle = '#000';
      for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) {
        const e = Math.hypot((x - cv.width / 2) / (w / 2), (y - cv.height / 2) / (h / 2)) + (vnoise(x + w * 7, y * 1.6 + 50, 5) - 0.5) * 0.42;
        if (e < 0.84 || (e < 1 && ((x + y) & 1) === 0)) g.fillRect(x, y, 1, 1);
      }
      crown.set(w, cv); return cv;
    }
    let seen = [];
    function shadows(g, props, cx, cy, vw, vh, tod) {
      if (layer.width !== vw || layer.height !== vh) { layer.width = vw; layer.height = vh; } else L.clearRect(0, 0, vw, vh);
      for (const p of props) {
        if (p.x + (p.w || 40) < cx - 8 || p.x > cx + vw + 8 || p.y + (p.h || 40) < cy - 30 || p.y > cy + vh + 30) continue;
        if (p.type === 'tree') { const c = crownOf((p.canopyW || p.w) * 0.74); L.drawImage(c, Math.round(p.cx - cx + 2 - c.width / 2), Math.round(p.cy - cy - c.height / 2)); }
        else if (p.type === 'house' || p.type === 'coop' || p.type === 'fence' || p.type === 'penpiece' || (p.type === 'flora' && p.w >= 12) || p.type === 'stone' || p.type === 'boulder') {
          if (p.type === 'flora' && (PATHS.hides(p.bx, p.by) || FARMLAND.isOn(Math.floor(p.bx / FARMLAND.CW), Math.floor(p.by / FARMLAND.CH)))) continue;
          const f = footOf(p.spriteKey); if (f) L.drawImage(f, Math.round(p.x - cx), Math.round(p.y - cy));
        }
      }
      L.fillStyle = '#000'; for (const q of seen) { const w = 4 + q.k, x = q.x - cx - (w >> 1) + 1, y = q.y - cy; L.fillRect(x, y, w, 1); for (let u = 1; u < w - 1; u += 2) L.fillRect(x + u, y + 1, 1, 1); }
      g.globalAlpha = 0.27 * (1 - (tod && tod.darkAlpha || 0) * 0.75) * (tod && tod._wet ? 0.65 : 1); g.drawImage(layer, 0, 0); g.globalAlpha = 1;
    }
    return { pushDraw, draw, shadows, count: () => { let n = 0; for (const c of cells.values()) n += c.length; return n; } };
  })();

  const RENDERER = (() => {
    // v0.144 (his order 2026-12-15: «ارجعها»): the front view goes back to the old v0.15 horse + rider that worked; the
    // two-layer front (v0.142-v0.143b) stays in the file, switched off here
    const FRONT_V2 = false;
    // v0.145 (his idea 2026-12-15: «نزيد حجم الفلاح والحصان معًا بنفس النسبة»): the old front horse + rider looked ~18% smaller
    // than the side view on his phone -> both drawn x1.2 (same anchor between the hooves), so they keep their relation
    const FRONT_OLD_K = 1.2;
    const stageEl = document.getElementById('stage');
    const canvas = document.getElementById('game-canvas');
    let ctx = canvas.getContext('2d');   // v0.55: 'let' - the map snapshot renders the whole world through the same code
    ctx.imageSmoothingEnabled = false;
    let SNAP = false;                    // v0.55: true while rendering the map snapshot (no actors, no effects, no HUD)

    const mmCanvas = document.getElementById('minimap-canvas');
    const mmCtx = mmCanvas.getContext('2d');
    mmCtx.imageSmoothingEnabled = false;

    const hudPortraitCanvas = document.getElementById('portrait-canvas');
    const hudPortraitCtx = hudPortraitCanvas.getContext('2d');
    hudPortraitCtx.imageSmoothingEnabled = false;

    const titlePortraitCanvas = document.getElementById('title-portrait-canvas');
    const titlePortraitCtx = titlePortraitCanvas.getContext('2d');
    titlePortraitCtx.imageSmoothingEnabled = false;

    const lightCanvas = document.createElement('canvas');
    const lCtx = lightCanvas.getContext('2d');

    let zoomIndex = 1; // Starts at 1.5x (Classic) so custom farmer is sharp & heroic!
    let viewW = 432;
    let viewH = 240;
    let camX = PLAYER.state.x - viewW * 0.5;
    let camY = PLAYER.state.y - viewH * 0.5;
    let lastPortraitBlink = null;

    function resize() {
      const rect = stageEl.getBoundingClientRect();
      const cw = Math.max(240, rect.width);
      const ch = Math.max(200, rect.height);
      const baseShort = CONFIG.ZOOMS[zoomIndex].baseShort;

      // Scale based on shortest screen dimension so pixel size stays crisp in BOTH landscape & portrait!
      const scale = Math.min(cw, ch) / baseShort;
      viewW = clamp(Math.round(cw / scale), 160, CONFIG.WORLD_W);
      viewH = clamp(Math.round(ch / scale), 150, CONFIG.WORLD_H);

      canvas.width = viewW;
      canvas.height = viewH;
      ctx.imageSmoothingEnabled = false;

      lightCanvas.width = viewW;
      lightCanvas.height = viewH;

      camX = clamp(camX, 0, Math.max(0, CONFIG.WORLD_W - viewW));
      camY = clamp(camY, 0, Math.max(0, CONFIG.WORLD_H - viewH));
    }

    function setZoomIndex(idx) {
      zoomIndex = idx % CONFIG.ZOOMS.length;
      resize();
      // Recenter smoothly right away so zoom feels anchored on the farmer
      camX = clamp(PLAYER.state.x - viewW * 0.5, 0, Math.max(0, CONFIG.WORLD_W - viewW));
      camY = clamp(PLAYER.state.y - viewH * 0.5, 0, Math.max(0, CONFIG.WORLD_H - viewH));
    }

    // v0.39: a finger / mouse position on the screen -> world pixels (used to mark the land to plow)
    function screenToWorld(clientX, clientY) {
      const r = canvas.getBoundingClientRect();
      return { x: camX + (clientX - r.left) / r.width * viewW, y: camY + (clientY - r.top) / r.height * viewH };
    }

    document.addEventListener('visibilitychange', () => { if (!document.hidden) lastPortraitBlink = null; });   // v0.155: back from another app = draw the portrait again
    let portraitT = 0;
    function updatePortraits() {
      const blink = PLAYER.isBlinking(), key = blink + ':' + (PIXEL_ATLAS.sprites.portrait_ver || 0), now = performance.now();
      if (key === lastPortraitBlink && now - portraitT < 1000) return;   // v0.166: redrawn at least every second (the portrait was found empty)
      portraitT = now;
      if (!PIXEL_ATLAS.sprites.portrait_ver && !LATER.ready()) {   // v0.153 (his note): the old face no longer flashes first
        if (lastPortraitBlink !== 'wait') for (const [cv, cx2] of [[hudPortraitCanvas, hudPortraitCtx], [titlePortraitCanvas, titlePortraitCtx]]) { cx2.fillStyle = '#6fa3a0'; cx2.fillRect(0, 0, cv.width, cv.height); }
        lastPortraitBlink = 'wait'; return;
      }
      lastPortraitBlink = key;
      const spr = blink ? PIXEL_ATLAS.sprites.portrait_blink : PIXEL_ATLAS.sprites.portrait_open;
      for (const [cv, cx2] of [[hudPortraitCanvas, hudPortraitCtx], [titlePortraitCanvas, titlePortraitCtx]]) {   // v0.132: the canvas takes the picture's size (51 px)
        if (cv.width !== spr.width) { cv.width = spr.width; cv.height = spr.height; cx2.imageSmoothingEnabled = false; }
        const im = PIXEL_ATLAS.sprites.portrait_img && PIXEL_ATLAS.sprites.portrait_img[blink ? 'blink' : 'open'];
        if (im) { cx2.fillStyle = '#6fa3a0'; cx2.fillRect(0, 0, cv.width, cv.height); cx2.drawImage(im, 0, 0); }
        else { cx2.clearRect(0, 0, cv.width, cv.height); cx2.drawImage(spr, 0, 0); }
      }
    }

    function updateCamera(dt, isTitleMode, time) {
      let targetX, targetY;
      if (isTitleMode) {
        // Gentle scenic pan between the Farmer in the clearing and the Winding River Bridge!
        targetX = (850 + Math.sin(time * 0.24) * 195) - viewW * 0.5;
        targetY = (565 + Math.cos(time * 0.17) * 65) - viewH * 0.5;
      } else {
        const pv = PATHS.view();   // v0.197: drawing paths: the view goes where he looks (the panel covers the bottom)
        targetX = (pv ? pv.x : PLAYER.state.x) - viewW * 0.5;
        targetY = (pv ? pv.y + 34 : PLAYER.state.y - 12) - viewH * 0.5;
      }

      targetX = clamp(targetX, 0, Math.max(0, CONFIG.WORLD_W - viewW));
      targetY = clamp(targetY, 0, Math.max(0, CONFIG.WORLD_H - viewH));

      const t = 1 - Math.exp(-CONFIG.CAMERA_LERP * dt);
      camX += (targetX - camX) * t;
      camY += (targetY - camY) * t;
    }

    function renderAnimatedWater(cx, cy, time) {
      if (SNAP) return;
      if (WATER.draw(ctx, cx, cy, viewW, viewH, time)) { bridgeRipples(cx, cy, time); return; }
      if (WATER.ready()) return;
      const SURF = CONFIG.SURF;

      // Pulsing pixel shoreline foam along smooth banks
      const foam = WORLD_GEN.getFoamPoints();
      ctx.fillStyle = 'rgba(222, 250, 255, 0.72)';
      for (let i = 0; i < foam.length; i++) {
        const fp = foam[i];
        const sx = fp.x - cx;
        const sy = fp.y - cy;
        if (sx < -4 || sx > viewW + 4 || sy < -4 || sy > viewH + 4) continue;
        const pulse = Math.sin(time * 2.5 + fp.phase);
        if (pulse > 0.12) {
          ctx.fillRect(sx, sy, pulse > 0.65 ? 2 : 1, 1);
        }
      }

      // Flowing river current streaks following spline tangents
      const streams = WORLD_GEN.getCurrentStreams();
      for (let i = 0; i < streams.length; i++) {
        const st = streams[i];
        const segIdx = Math.floor(st.segFloat);
        const frac = st.segFloat - segIdx;
        const seg = st.spline.segments[segIdx];
        if (!seg) continue;

        const rad = seg.ar + (seg.br - seg.ar) * frac;
        const wx = seg.ax + seg.dx * frac + seg.nx * (st.lateral * rad);
        const wy = seg.ay + seg.dy * frac + seg.ny * (st.lateral * rad);

        const sx = wx - cx;
        const sy = wy - cy;
        if (sx < -10 || sx > viewW + 10 || sy < -10 || sy > viewH + 10) continue;
        if (WORLD_GEN.getSurfaceType(wx, wy) !== SURF.WATER) continue;

        const alpha = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(time * 3.0 + st.phase));
        ctx.fillStyle = `rgba(196, 245, 252, ${alpha.toFixed(2)})`;
        for (let k = 0; k < st.len; k++) {
          ctx.fillRect(Math.round(sx + seg.tx * k), Math.round(sy + seg.ty * k), 1, 1);
        }
      }

      // Calm lake shimmer ripples
      const pondRips = WORLD_GEN.getPondRipples();
      for (let i = 0; i < pondRips.length; i++) {
        const pr = pondRips[i];
        const sx = Math.round(pr.x - cx);
        const sy = Math.round(pr.y - cy);
        if (sx < -8 || sx > viewW + 8 || sy < -4 || sy > viewH + 4) continue;
        const wave = Math.sin(time * 2.0 + pr.phase);
        if (wave > 0.2) {
          ctx.fillStyle = `rgba(194, 244, 252, ${(wave * 0.55).toFixed(2)})`;
          ctx.fillRect(sx + Math.round(Math.sin(time + pr.phase)), sy, pr.w, 1);
        }
      }

      bridgeRipples(cx, cy, time);
    }

    // Water ripples around bridge pilings
    function bridgeRipples(cx, cy, time) {   // v0.127: where the stone bridge's feet stand in the river
      const SB = STONE_BRIDGE, rip = Math.sin(time * 3.4) > 0 ? 1 : 0, ry = SB.water + 1 - cy;
      if (ry < -8 || ry > viewH + 8) return;
      ctx.fillStyle = 'rgba(210, 248, 255, 0.55)';
      for (const [x, w] of [[SB.arch[0] - 6, 9], [SB.arch[1] - 3, 9]]) { const rx = x - cx; if (rx < -12 || rx > viewW + 12) continue; ctx.fillRect(rx - rip, ry, w + rip * 2, 1); }
    }

    function drawTallGrass(g, p, cx, cy, time) {
      const sx = Math.round(p.x - cx);
      const sy = Math.round(p.y - cy);
      const sway = Math.sin(time * 2.1 + p.phase) * 0.9 + p.bend;
      const tipShift = Math.round(sway);
      const midShift = Math.round(sway * 0.5);

      const blades = [
        [2, 13, 6, '#3d5e2a', '#7a9440'],
        [5, 14, 8, '#334f25', '#93a84c'],
        [8, 13, 7, '#3d5e2a', '#80993f'],
        [11, 14, 6, '#334f25', '#8da045'],
        [4, 15, 5, '#48692e', '#a3b558'],
        [9, 15, 6, '#48692e', '#98ab4e']
      ];
      for (const [bx, by, h, darkCol, hiCol] of blades) {
        const half = Math.floor(h * 0.5);
        g.fillStyle = darkCol;
        g.fillRect(sx + bx, sy + by - half, 2, half);
        g.fillStyle = hiCol;
        g.fillRect(sx + bx + midShift, sy + by - h + 2, 1, half - 1);
        g.fillRect(sx + bx + tipShift, sy + by - h, 1, 2);
      }
    }

    // v0.14: draw a horse sprite, mirrored horizontally when the horse faces left
    // v0.139: now and then the standing horse shifts its weight (lifts a leg and sets it down): the Gemini clip backwards then
    // forwards, so it starts and ends on the stance of the breathing loop. Not while it walks.
    let shiftAt = -1, shiftNext = 6;
    function diagIdle(set, shift, ms, time) {
      if (PLAYER.state.mounted && PLAYER.state.moving) { shiftAt = -1; shiftNext = Math.max(shiftNext, time + 4); }
      else {
        if (shiftAt < 0 && shift && time > shiftNext) shiftAt = time;
        if (shiftAt >= 0) {
          const n = shift.length, k = Math.floor((time - shiftAt) * 12);
          if (k < 2 * n) return k < n ? shift[n - 1 - k] : shift[k - n];
          shiftAt = -1; shiftNext = time + 7 + Math.random() * 9;
        }
      }
      return set[Math.floor(time * 1000 / ms) % set.length];
    }
    // v0.141c: the front-diagonal standing horse: calm breathing with the head up (23 frames forward then back, 3.7s, no
    // seam), and every 8-15s ONE of its two moments, chosen at random: the head goes down and comes back up, or the weight
    // shift. Both start right after the loop's turning frame (video frame 44) and hand back to the loop where they end
    // (SEAT.fdiag.clips resume), so nothing jumps. Stepped tick by tick (12/s) from where it was.
    let fdTick = -1, fdPos = 0, fdClip = null, fdK = 0, fdNext = 8, fdCur = ['base23', 0];
    function fdStep(time) {
      const FD = SEAT.fdiag;
      if (fdClip) {
        if (++fdK < PIXEL_ATLAS.sprites['horse_fdl_' + fdClip].length) { fdCur = [fdClip, fdK]; return; }
        fdPos = FD.clips[fdClip].resume; fdClip = null; fdNext = time + 8 + Math.random() * 7;
      } else if (fdPos === 22 && time > fdNext) {
        fdClip = Math.random() < 0.5 ? 'head29' : 'leg30'; fdK = 0; fdCur = [fdClip, 0]; return;
      } else fdPos = (fdPos + 1) % 44;
      fdCur = ['base23', fdPos <= 22 ? fdPos : 44 - fdPos];
    }
    function fdIdle(time) {
      const t = Math.floor(time * SEAT.fdiag.idleFps);
      if (fdTick < 0 || t - fdTick > 24 || t < fdTick) fdTick = t - 1;   // first call, or not drawn for a while: go on from here
      while (fdTick < t) { fdTick++; fdStep(time); }
      return fdCur;
    }
    // v0.140b: the reins: a pixel line along a curve with a fixed 3px of slack at the middle, each step joined to the last
    function drawReins(g, x0, y0, x1, y1) {
      g.fillStyle = '#4a2c18';
      const n = Math.max(4, Math.ceil(Math.abs(x1 - x0)) * 2);
      let px = Math.round(x0), py = Math.round(y0);
      g.fillRect(px, py, 1, 1);
      for (let i = 1; i <= n; i++) {
        const t = i / n;
        const qx = Math.round(x0 + (x1 - x0) * t), qy = Math.round(y0 + (y1 - y0) * t + 3 * 4 * t * (1 - t));
        while (px !== qx || py !== qy) { px += Math.sign(qx - px); py += Math.sign(qy - py); g.fillRect(px, py, 1, 1); }
      }
    }
    function blitHorse(g, spr, hx, hy, flip, k = 1) {
      if (k !== 1) {   // v0.145: drawn bigger about its anchor (the old front view)
        g.save(); g.translate(hx, hy); if (flip) g.scale(-1, 1);
        g.drawImage(spr, -spr._ax * k, -spr._ay * k, spr.width * k, spr.height * k); g.restore(); return;
      }
      if (!flip) { g.drawImage(spr, hx - spr._ax, hy - spr._ay); return; }
      g.save();
      g.translate(hx, hy);
      g.scale(-1, 1);
      g.drawImage(spr, -spr._ax, -spr._ay);
      g.restore();
    }

    /* v0.55: MAP - the user wanted "a very professional map where we see the farmer move; tap it to see the whole area;
       the animals and things shown professionally - a real step up". The world is rendered ONCE through render() itself
       (SNAP: terrain, water, plowed land, wheat, buildings, fences, trees, hay - no actors, no light) and scaled to half
       size with high-quality smoothing: a painted aerial picture of the actual game. It is re-taken (at most every 4 s)
       when the land changes (plowing, wheat stages, hay, the gate). On top, every frame: live markers (the farmer as a
       gold arrow facing where he walks, chickens, the rooster, the horse), the time-of-day tint, a compass. The HUD map
       follows the farmer; tapping it opens the full map (labels, legend, the camera's view). */
    const MAP = (() => {
      const S = 0.5;
      let base = null, sig = '', snapT = -1e9, open = false;
      const big = document.getElementById('bigmap'), bigC = document.getElementById('bigmap-canvas');
      const bg = bigC.getContext('2d');
      const signature = () => FARMLAND.count() + '|' + PATHS.version() + '|' + WHEAT.plots.map(p => p.stage).join('') + '|' +
        HAY.stacks.map(h => Math.round(h.x) + ':' + h.amt).join(',') + '|' + PEN.gateOpen + '|' + ((PIXEL_ATLAS.sprites.farmhouse || {})._ext || '');   // v0.180: + the house's look
      function snapshot(tod) {
        const W = CONFIG.WORLD_W, H = CONFIG.WORLD_H;
        const off = document.createElement('canvas'); off.width = W; off.height = H;
        const g = off.getContext('2d'); g.imageSmoothingEnabled = false;
        const sv = [ctx, viewW, viewH, camX, camY];
        ctx = g; viewW = W; viewH = H; camX = 0; camY = 0; SNAP = true;
        try { render(0.6, tod, false); } finally { [ctx, viewW, viewH, camX, camY] = sv; SNAP = false; }
        const h = document.createElement('canvas'); h.width = W * S; h.height = H * S;
        const hg = h.getContext('2d'); hg.imageSmoothingEnabled = true; hg.imageSmoothingQuality = 'high';
        hg.drawImage(off, 0, 0, W * S, H * S);
        base = h;
      }
      function ensure(tod) {
        const now = performance.now(), sg = signature();
        if (!base || (sg !== sig && now - snapT > 4000)) { snapshot(tod); sig = sg; snapT = now; }
      }
      // --- markers (pixel shapes with a dark outline, so they read on any ground) ---
      function box(g, x, y, w, h, c) { g.fillStyle = '#1c120a'; g.fillRect(x - 1, y - 1, w + 2, h + 2); g.fillStyle = c; g.fillRect(x, y, w, h); }
      function chicken(g, x, y, k, rooster) {
        x = Math.round(x); y = Math.round(y);
        box(g, x - k, y - k, 2 * k + 1, 2 * k, rooster ? '#c0482a' : '#f3e6c8');
        g.fillStyle = '#d23b26'; g.fillRect(x - k + (rooster ? 0 : 1), y - k - 1, Math.max(1, k), 1);   // comb
      }
      function horse(g, x, y, k) {
        x = Math.round(x); y = Math.round(y);
        box(g, x - 3 * k, y - 2 * k, 6 * k, 2 * k, '#8a5530'); box(g, x + 2 * k, y - 4 * k, 2 * k, 2 * k, '#8a5530');
        g.fillStyle = '#3b2414'; g.fillRect(x + 2 * k, y - 4 * k, k, k);
      }
      function farmer(g, x, y, dir, k, time) {
        const a = { up: -Math.PI / 2, down: Math.PI / 2, left: Math.PI, right: 0 }[dir] ?? Math.PI / 2;
        const r = (3.4 + Math.sin(time * 4) * 0.8) * k;
        g.strokeStyle = 'rgba(255, 240, 168, 0.75)'; g.lineWidth = k; g.beginPath(); g.arc(x, y, r + 2.5 * k, 0, Math.PI * 2); g.stroke();
        g.save(); g.translate(x, y); g.rotate(a);
        g.beginPath(); g.moveTo(4.6 * k, 0); g.lineTo(-3.2 * k, -3.4 * k); g.lineTo(-1.6 * k, 0); g.lineTo(-3.2 * k, 3.4 * k); g.closePath();
        g.fillStyle = '#f5c84c'; g.fill(); g.lineWidth = Math.max(1, 0.9 * k); g.strokeStyle = '#24140b'; g.stroke();
        g.restore();
      }
      // v0.56 (user: "the horse does not look professional on the map"): the horse and the chickens are drawn with
      // their real, current game pictures at the map's own scale (as in the aerial picture), with a soft ground shadow
      function real(g, spr, x, y, flip, shadowW) {
        if (!spr) return false;
        g.fillStyle = 'rgba(20, 14, 6, 0.28)'; g.beginPath(); g.ellipse(x, y, shadowW * S, shadowW * S * 0.32, 0, 0, Math.PI * 2); g.fill();
        g.save(); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
        g.translate(x, y); if (flip) g.scale(-1, 1);
        g.drawImage(spr, -spr._ax * S, -spr._ay * S, spr.width * S, spr.height * S);
        g.restore(); return true;
      }
      function horseSprite(time) {
        const SP = PIXEL_ATLAS.sprites, f = HORSE.facing, hv = PLAYER.horseView();
        if (FRONT_V2 && f === 'down' && SP.horse_fr_stand) return SP.horse_fr_stand[0];   // v0.142
        if ((hv === 'down_right' || hv === 'down_left') && SP.horse_fdl_base23) return SP['horse_fd' + (hv === 'down_right' ? 'r' : 'l') + '_base23'][Math.floor(time * 12) % 23];   // v0.141
        const set = (hv === 'down_right' && SP.horse_dr_idle12) ? SP.horse_dr_idle12 : (hv === 'down_left' && SP.horse_dl_idle12) ? SP.horse_dl_idle12 : (f === 'down' && SP.horse_front_idle12) ? SP.horse_front_idle12 : (f === 'up' && SP.horse_back_idle12) ? SP.horse_back_idle12 : (f === 'left' && SP.horse_idle12_L) ? SP.horse_idle12_L : SP.horse_idle12;   // v0.138
        return set ? set[Math.floor(time * 1000 / HORSE.frameMs) % set.length] : null;
      }
      function actors(g, ox, oy, k, time) {
        const pS = PLAYER.state, mounted = pS.mounted || PLOW.teamOn();
        if (!mounted) {
          const hs = horseSprite(time);
          if (!real(g, hs, HORSE.x * S - ox, HORSE.y * S - oy, HORSE.facing === 'left' && !(hs && hs._L), 22)) horse(g, HORSE.x * S - ox, HORSE.y * S - oy, k);
        }
        for (const ck of CHICKENS.list) {
          const sp = CHICKENS.sprite(ck);
          if (!real(g, sp, ck.x * S - ox, ck.y * S - oy, sp && ck.face === 'right' && !sp._noFlip, 6)) chicken(g, ck.x * S - ox, ck.y * S - oy - k, k, ck.kind === 'rooster');
        }
        farmer(g, pS.x * S - ox, (pS.y - 10) * S - oy, pS.dir, k, time);
      }
      function tint(g, w, h, tod) {
        if (tod.darkAlpha > 0.01) { g.fillStyle = `rgba(12, 20, 48, ${(tod.darkAlpha * 0.55).toFixed(3)})`; g.fillRect(0, 0, w, h); }
        if (tod.tintAlpha > 0.01) { const [r, gg, b] = tod.tint; g.fillStyle = `rgba(${r}, ${gg}, ${b}, ${(tod.tintAlpha * 0.6).toFixed(3)})`; g.fillRect(0, 0, w, h); }
      }
      function compass(g, x, y) {
        g.font = '7px "Press Start 2P", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillStyle = 'rgba(36, 20, 11, 0.78)'; g.beginPath(); g.arc(x, y, 8, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#d4a36a'; g.lineWidth = 1; g.stroke();
        g.fillStyle = '#f5c84c'; g.beginPath(); g.moveTo(x, y - 6); g.lineTo(x + 2.5, y - 1); g.lineTo(x - 2.5, y - 1); g.closePath(); g.fill();
        g.fillStyle = '#f7eed6'; g.fillText('N', x, y + 3);
      }
      function drawMini(time, tod) {
        ensure(tod);
        const mw = mmCanvas.width, mh = mmCanvas.height, pS = PLAYER.state;
        const ox = clamp(pS.x * S - mw / 2, 0, base.width - mw), oy = clamp(pS.y * S - mh / 2, 0, base.height - mh);
        mmCtx.imageSmoothingEnabled = false;
        mmCtx.drawImage(base, ox, oy, mw, mh, 0, 0, mw, mh);
        tint(mmCtx, mw, mh, tod);
        actors(mmCtx, ox, oy, 1.4, time);
        const vg = mmCtx.createRadialGradient(mw / 2, mh / 2, mh * 0.42, mw / 2, mh / 2, mw * 0.62);
        vg.addColorStop(0, 'rgba(20, 10, 4, 0)'); vg.addColorStop(1, 'rgba(20, 10, 4, 0.45)');
        mmCtx.fillStyle = vg; mmCtx.fillRect(0, 0, mw, mh);
        compass(mmCtx, 12, 12);
      }
      const LABELS = [
        ['FARMHOUSE', () => [FARMHOUSE.x, FARMHOUSE.y - FARMHOUSE.ay - 6]],
        ['CHICKEN PEN', () => [(PEN.x0 + PEN.x1) / 2, PEN.yBack - 82]],
        ['WHEAT FIELD', () => [(WHEAT.AREA.x0 + WHEAT.AREA.x1) / 2, WHEAT.AREA.y1 + 18]],
        ['OLD BRIDGE', () => [CONFIG.BRIDGE.x + 60, CONFIG.BRIDGE.y - 26]],
        ['POND', () => [1426, 930]],
        ['FOREST LAKE', () => [1190, 1610]],
        ['OLD SWAMP', () => [600, 1600]],
        ['NORTH ROAD', () => [660, 70]]
      ];
      function drawBig(time, tod) {
        ensure(tod);
        const g = bg, W = bigC.width, H = bigC.height;
        g.imageSmoothingEnabled = false;
        g.drawImage(base, 0, 0);
        tint(g, W, H, tod);
        // what the screen shows right now
        g.strokeStyle = 'rgba(255, 246, 210, 0.7)'; g.lineWidth = 1; g.setLineDash([3, 2]);
        g.strokeRect(Math.round(camX * S) + 0.5, Math.round(camY * S) + 0.5, Math.round(viewW * S), Math.round(viewH * S));
        g.setLineDash([]);
        const k = clamp(W / (bigC.clientWidth || W), 1, 3.4);   // v0.104: the names stay readable when a phone shows the map small
        g.font = Math.round(6 + 3.6 * k) + 'px "Press Start 2P", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
        for (const [t, f] of LABELS) {
          const [x, y] = f(); g.lineWidth = 2.5 + 1.5 * k; g.strokeStyle = 'rgba(36, 20, 11, 0.92)';
          g.strokeText(t, Math.round(x * S), Math.round(y * S)); g.fillStyle = '#fff0a8'; g.fillText(t, Math.round(x * S), Math.round(y * S));
        }
        actors(g, 0, 0, 2.2 * clamp(k / 1.5, 1, 2), time);
        compass(g, W - 16, 16);
      }
      function legendIcons() {   // v0.56: the legend shows the real animals, like the map
        const SP = PIXEL_ATLAS.sprites;
        for (const c of document.querySelectorAll('#bigmap .lgc')) {
          const k = c.dataset.k, set = k === 'horse' ? SP.horse_idle12 : SP[k + '_walk8'];
          const spr = set && set[0]; if (!spr) continue;
          const g = c.getContext('2d'), sc = Math.min(c.width / spr.width, c.height / spr.height);
          g.clearRect(0, 0, c.width, c.height); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
          g.drawImage(spr, (c.width - spr.width * sc) / 2, (c.height - spr.height * sc) / 2, spr.width * sc, spr.height * sc);
        }
      }
      function setOpen(v) {
        open = !!v; big.classList.toggle('open', open);
        if (open) legendIcons();
        if (open) bigC.focus?.();
      }
      document.getElementById('minimap-wrap').addEventListener('click', () => setOpen(true));
      document.getElementById('bm-close').addEventListener('click', (e) => { e.stopPropagation(); setOpen(false); });
      big.addEventListener('click', (e) => { if (e.target === big) setOpen(false); });
      return { drawMini, drawBig, isOpen: () => open, setOpen, snapshot: (tod) => { snapshot(tod); sig = signature(); snapT = performance.now(); } };
    })();

    function render(time, tod, minimapOpen) {
      const cx = Math.round(camX);
      const cy = Math.round(camY);
      if (!SNAP && COOPROOM.visible()) { COOPROOM.draw(ctx, viewW, viewH, time, tod); return; }   // v0.60: inside the coop
      if (!SNAP && HOUSE.visible()) { HOUSE.draw(ctx, viewW, viewH, time, tod); return; }   // v0.146: inside the house

      if (!SNAP) updatePortraits();

      // 1. Pre-baked Smooth Pixel-Art Terrain Canvas
      ctx.drawImage(WORLD_GEN.getTerrainCanvas(), cx, cy, viewW, viewH, 0, 0, viewW, viewH);

      // 2. Dynamic Animated Curved Water Foam & River Currents
      renderAnimatedWater(cx, cy, time);
      if (!SNAP) LAKELIFE.drawWater(ctx, cx, cy, viewW, viewH, time, tod);   // v0.104
      if (!SNAP) TROUT.drawWater(ctx, cx, cy, viewW, viewH, time, tod);      // v0.125

      PATHS.draw(ctx, cx, cy, viewW, viewH);   // v0.197: the player's roads and paths

      // 3. Swaying Meadow Wildflowers
      const flowers = WORLD_GEN.getFlowers();
      for (let i = 0; i < flowers.length; i++) {
        const fl = flowers[i];
        const fx = fl.x - cx;
        const fy = fl.y - cy;
        if (fx < -16 || fx > viewW || fy < -16 || fy > viewH || PATHS.hides(fl.x + 8, fl.y + 11)) continue;
        const frame = Math.sin(time * 2.2 + fl.phase) > 0.2 ? 1 : 0;
        ctx.drawImage(PIXEL_ATLAS.sprites[`flower_${fl.kind}_${frame}`], fx, fy);
      }

      FARMLAND.draw(ctx, cx, cy, viewW, viewH);     // v0.39: plowed ground (under everything, flowers included)
      WHEAT.drawSoil(ctx, cx, cy, viewW, viewH);   // v0.38: plowed soil of the wheat plots
      if (!SNAP) { PLOW.drawMark(ctx, cx, cy); ERASE.drawMark(ctx, cx, cy); PATHS.drawMark(ctx, cx, cy, viewW, viewH); }   // v0.39 / v0.42: marks being dragged
      if (!SNAP) { WEATHER.step(Math.min(0.05, time - (render._t || time)), cx, cy, viewW, viewH); render._t = time; WEATHER.drawGround(ctx, cx, cy, viewW, viewH); }   // v0.124: puddles, rings on the water, splashes

      // 4. Y-Sorted Props & Our High-Detail 32x42 Custom Farmer!
      const drawList = [];
      const props = WORLD_GEN.getProps();
      for (let i = 0; i < props.length; i++) {
        const p = props[i];
        if (p.x + (p.w || 124) < cx || p.x - 16 > cx + viewW || p.y + (p.h || 62) < cy || p.y - 24 > cy + viewH) continue;   // v0.23: tall trees use their own height
        if ((p.type === 'flora' && PATHS.hides(p.bx, p.by)) || (p.type === 'tallgrass' && PATHS.hides(p.x + 8, p.y + 13))) continue;   // v0.197
        drawList.push(p);
      }
      MEADOW.pushDraw(drawList, cx, cy, viewW, viewH, time, SNAP);   // v0.195: clumps of grass
      MEADOW.shadows(ctx, props, cx, cy, viewW, viewH, tod);   // v0.195: under everything that stands
      const plowing = PLOW.teamOn();   // v0.39: the farmer and the horse are drawn as the plowing team
      if (SNAP) { /* v0.55: the map snapshot holds the world only; the farmer, horse and chickens are live map markers */ }
      else if (plowing) drawList.push({ type: 'plowteam', sortY: PLOW.sortY() });
      else if (COOPDOOR.hidesFarmer()) { if (COOPDOOR.clipOn()) drawList.push({ type: 'coopclip', sortY: COOPDOOR.sortY() }); }   // v0.59: in the clip / inside the coop
      else if (!GATECLIP.hidesFarmer()) drawList.push({ type: 'player', sortY: PLAYER.state.y + (PLAYER.state.mountPhase !== 'none' ? 1 : 0) });
      else drawList.push({ type: 'gateclip', sortY: GATECLIP.sortY() });   // v0.45: the farmer is inside the clip picture
      if (!SNAP && !plowing && PIXEL_ATLAS.sprites.horse_idle12 && HORSE.x + 60 > cx && HORSE.x - 60 < cx + viewW && HORSE.y + 8 > cy && HORSE.y - 90 < cy + viewH) {
        drawList.push({ type: 'horse', sortY: HORSE.y });
      }
      HAY.pushDraw(drawList, cx, cy, viewW, viewH);   // v0.40: haystacks
      // v0.25: chickens (Y-sorted by their feet)
      for (let i = 0; !SNAP && i < CHICKENS.list.length; i++) {
        const ck = CHICKENS.list[i];
        if (ck.x + 20 > cx && ck.x - 20 < cx + viewW && ck.y + 6 > cy && ck.y - 30 < cy + viewH) drawList.push({ type: 'chicken', ck, sortY: ck.y });
      }
      if (!SNAP) NESTS.pushDraw(drawList);   // v0.79: a hen on the coop's little ramp
      if (!SNAP) BASKET.pushDraw(drawList);   // v0.89
      if (!SNAP) DOG.pushDraw(drawList, cx, cy, viewW, viewH);   // v0.187
      drawList.sort((a, b) => a.sortY - b.sortY);

      const pState = PLAYER.state;
      for (let i = 0; i < drawList.length; i++) {
        const item = drawList[i];
        if (item.type === 'player') {
          const px = Math.round(pState.x - cx);
          const py = Math.round(pState.y - cy) - bridgeLift(pState.x, pState.y);   // v0.127: up the stone bridge
          // Drawn 1:1 pixel-perfect (32x42) with ZERO mixels or blur!
          // v0.14: hidden while riding (the rider sprite is part of the horse), lifted during the mount jump
          const fAlpha = RIDE.farmerAlpha();
          if (fAlpha > 0) {
            const lift = RIDE.lift();
            const farmerSpr = (BASKET.inHand() ? null : GATECLIP.holdSprite()) || PLAYER.getSprite();   // v0.48: no change at the hand-over from the gate clip
            if (fAlpha < 1) ctx.globalAlpha = fAlpha;
            // v0.46: in shallow water he sinks a little and the waterline cuts his legs
            const fs = (lift > 0 || pState.mounted) ? 0 : WADE.sinkOf('farmer');
            if (!lift) WATER.saw(farmerSpr, pState.x, pState.y, fs, false, fAlpha);   // v0.86: his reflection
            WADE.drawSunk(ctx, fs, py, -4000, 8000, (dy) => ctx.drawImage(farmerSpr, px - (farmerSpr._ax || 16), py - (farmerSpr._ay || 39) - lift + dy), px, 7, time, pState.moving);
            ctx.globalAlpha = 1;
          }
        } else if (item.type === 'dog') {
          DOG.draw(ctx, cx, cy, bridgeLift(DOG.state.x, DOG.state.y));   // v0.187
        } else if (item.type === 'basket') {
          BASKET.drawGround(ctx, Math.round(item.x - cx), Math.round(item.y - cy));
        } else if (item.type === 'nesthen') {
          NESTS.drawRamp(ctx, item.c, cx, cy);
        } else if (item.type === 'chicken') {
          const ck = item.ck, spr = CHICKENS.sprite(ck);
          if (spr) {
            const kx = Math.round(ck.x - cx), ky = Math.round(ck.y - cy) - bridgeLift(ck.x, ck.y);
            ctx.fillStyle = 'rgba(20, 30, 15, 0.22)';
            const sw = ck.kind === 'rooster' ? 7 : 6;
            ctx.fillRect(kx - sw, ky - 1, sw * 2, 2);
            ctx.fillRect(kx - sw + 2, ky - 2, sw * 2 - 4, 4);
            blitHorse(ctx, spr, kx, ky, ck.face === 'right' && !spr._noFlip);   // side sheets face left (right = mirrored); back view never mirrored
          }
        } else if (item.type === 'horse') {
          const SP = PIXEL_ATLAS.sprites;
          // v0.15: front view (facing the camera) when the horse faces 'down' and the front sheets are loaded
          // v0.139: the diagonal views, drawn as they are (bottom-left has its own frames: right-side socks)
          const hv = PLAYER.horseView();
          // v0.141: the front diagonal in two layers ('l' bottom-left = the frames as made, 'r' bottom-right = mirrored + socks)
          const fd = ((hv === 'down_right' || hv === 'down_left') && SP.horse_fdl_walk14 && SP.horse_fdr_walk14 && SP.seat_farmer_fdiag) ? (hv === 'down_right' ? 'r' : 'l') : null;
          // v0.142: the front view in two layers
          const frn = FRONT_V2 && !fd && HORSE.facing === 'down' && !!(SP.horse_fr_walk14 && SP.horse_fr_stand && SP.seat_farmer_front);
          const dg = (fd || frn) ? null : (hv === 'down_right' && SP.rider_dr_walk28 && SP.horse_dr_idle12) ? 'dr' : ((hv === 'down_left' && SP.rider_dl_walk28 && SP.horse_dl_idle12) ? 'dl' : null);
          const frontOK = !dg && !fd && !frn && HORSE.facing === 'down' && SP.horse_front_idle12 && SP.rider_front_idle12;
          // v0.19: back view (tail toward the camera) when the horse faces 'up' and both back sheets are loaded
          const backOK = !frontOK && HORSE.facing === 'up' && SP.horse_back_idle12 && SP.rider_back_idle12;
          const narrow = frontOK || backOK;
          // v0.138: facing left = the left frames (his right side, socks on the right legs), drawn without flipping
          const faceL = !narrow && !dg && !fd && !frn && (HORSE.facing === 'left' || (HORSE.facing === 'down' && HORSE.side === 'left'));
          const useL = faceL && !!(SP.horse_idle12_L && SP.rider_idle12_L && SP.rider_walk14_L);
          // v0.140: side view riding in two layers (the horse alone + the rider's seat) when its sheets are loaded
          const seat = (!narrow && !dg && !fd && !frn && SP.horse_walk18 && SP.horse_walk18_L && SP.seat_farmer_side) ? SP.seat_farmer_side : null;
          const hf = dg ? SP['horse_' + dg + '_idle12'] : frontOK ? SP.horse_front_idle12 : (backOK ? SP.horse_back_idle12 : (useL ? SP.horse_idle12_L : SP.horse_idle12));
          const rf = dg ? SP['rider_' + dg + '_idle12'] : frontOK ? SP.rider_front_idle12 : (backOK ? SP.rider_back_idle12 : (useL ? SP.rider_idle12_L : SP.rider_idle12));
          const hx = Math.round(HORSE.x - cx);
          const hy = Math.round(HORSE.y - cy) - bridgeLift(HORSE.x, HORSE.y);   // v0.127
          const flip = faceL && !useL;
          const rAlpha = rf ? RIDE.riderAlpha() : 0;
          const ridingMove = pState.mounted && pState.moving;
          const hs = WADE.sinkOf('horse');   // v0.46: wading
          // soft pixel ground shadow (stacked rects, no blur); narrower seen from the front - none on the water
          ctx.fillStyle = 'rgba(20, 30, 15, 0.22)';
          if (hs > 0) { /* no shadow on water */ }
          else if (dg || fd) {
            ctx.fillRect(hx - 24, hy - 2, 48, 4);
            ctx.fillRect(hx - 19, hy - 4, 38, 8);
          } else if (narrow || frn) {
            ctx.fillRect(hx - 18, hy - 2, 36, 4);
            ctx.fillRect(hx - 14, hy - 4, 28, 8);
          } else {
            ctx.fillRect(hx - 30, hy - 2, 60, 4);
            ctx.fillRect(hx - 24, hy - 4, 48, 8);
          }
          let hSpr = null, rSpr = null, bob = 0, sBob = 0, nose = null;
          const FD = SEAT.fdiag, FR = SEAT.front;
          let frHead = [0, 0];
          if (frn) {   // v0.142: the front view: the horse alone walking in step with the side view, or standing
            if (ridingMove) {
              const k = Math.floor(HORSE.gaitT * 1000 / (pState.running ? FR.runMs : FR.walkMs)) % 14;
              hSpr = SP.horse_fr_walk14[k]; frHead = FR.walkHead[k];
              sBob = FR.walkBob[k] + (pState.running ? -Math.round(Math.abs(Math.sin(time * 17))) : 0);
            } else hSpr = SP.horse_fr_stand[0];
          } else if (fd) {   // v0.141: the horse alone (walk in step with the side view, or standing with the occasional weight shift)
            if (ridingMove) {
              const k = (FD.walkOff + Math.floor(HORSE.gaitT * 1000 / (pState.running ? FD.runMs : FD.walkMs))) % 14;
              hSpr = SP['horse_fd' + fd + '_walk14'][k];
              sBob = FD.walkBob[k] + (pState.running ? -Math.round(Math.abs(Math.sin(time * 17))) : 0); nose = FD.walkNose[k];
            } else {
              const [set, k] = fdIdle(time);
              hSpr = SP['horse_fd' + fd + '_' + set][k];
              sBob = FD.bob[set][k]; nose = FD.nose[set][k];
            }
          } else if (seat) {
            if (ridingMove) {
              const k = Math.floor(HORSE.gaitT * 1000 / (pState.running ? SEAT.runMs : SEAT.walkMs)) % 18;
              hSpr = (faceL ? SP.horse_walk18_L : SP.horse_walk18)[k];
              sBob = SEAT.walkBob[k] + (pState.running ? -Math.round(Math.abs(Math.sin(time * 17))) : 0); nose = SEAT.walkNose[k];
            } else {
              const k = Math.floor(time * 1000 / HORSE.frameMs) % hf.length;
              hSpr = hf[k]; nose = SEAT.idleNose[k % 12];
            }
          } else if (rAlpha < 1) {
            hSpr = dg ? diagIdle(hf, SP['horse_' + dg + '_shift14'], 236, time) : hf[Math.floor(time * 1000 / (frontOK ? HORSE.frontMs : (backOK ? HORSE.backMs : HORSE.frameMs))) % hf.length];
          }
          if (rAlpha > 0 && !seat && !fd && !frn) {
            // v0.14: real side walk cycle while moving (the same cycle, faster, when galloping); standing breathing otherwise
            // v0.16: real FRONT walk cycle (rider_front_walk28); if that sheet is not loaded yet, the front standing rider glides with a small hoof-beat bob instead
            // v0.20: real BACK walk cycle (rider_back_walk26); if that sheet is not loaded yet, the standing back rider glides with a small hoof-beat bob instead (as in v0.19)
            const wf = dg ? SP['rider_' + dg + '_walk28'] : frontOK ? SP.rider_front_walk28 : (backOK ? SP.rider_back_walk26 : (useL ? SP.rider_walk14_L : SP.rider_walk14));
            if (ridingMove && wf) {
              const ms = dg ? (pState.running ? 23 : 36) : frontOK ? (pState.running ? HORSE.frontRunMs : HORSE.frontWalkMs)
                                 : (backOK ? (pState.running ? HORSE.backRunMs : HORSE.backWalkMs)
                                           : (pState.running ? HORSE.runMs : HORSE.walkMs));
              const w0 = dg ? 0 : frontOK ? HORSE.frontWalkStart : (backOK ? HORSE.backWalkStart : HORSE.walkStart);
              rSpr = wf[(w0 + Math.floor(HORSE.gaitT * 1000 / ms)) % wf.length];
              if (pState.running) bob = -Math.round(Math.abs(Math.sin(time * 17)));   // 1px extra hoof-beat bounce at a gallop
            } else {
              rSpr = dg ? diagIdle(rf, SP['rider_' + dg + '_shift15'], 170, time) : rf[Math.floor(time * 1000 / (frontOK ? HORSE.riderFrontMs : (backOK ? HORSE.riderBackMs : HORSE.riderFrameMs))) % rf.length];
              if (ridingMove && narrow) bob = -Math.round(Math.abs(Math.sin(HORSE.gaitT * (pState.running ? 17 : 11))));
            }
          }
          const hfn = (dy) => {
            if (hSpr) blitHorse(ctx, hSpr, hx, hy + dy, hSpr._L ? false : flip, frontOK ? FRONT_OLD_K : 1);   // v0.140: the left frames are already mirrored; v0.145 old front x1.2
            if (frn && rAlpha > 0) {   // v0.142: the front seat over the horse, then one rein from each hand to its halter ring
              const a0 = ctx.globalAlpha;
              ctx.globalAlpha = a0 * rAlpha;
              blitHorse(ctx, SP.seat_farmer_front, hx, hy + sBob + dy, false);
              // v0.143: the horse's head is in front of him: its rows above the chest drawn again over the rider (moves with the nod)
              const cut = FR.headCut + frHead[1];
              if (hSpr && cut > 0) { ctx.globalAlpha = a0; ctx.drawImage(hSpr, 0, 0, 90, cut, hx - 45, hy - 70 + dy, 90, cut); ctx.globalAlpha = a0 * rAlpha; }
              for (let r = 0; r < 2; r++) drawReins(ctx, hx - 45 + FR.hands[r][0], hy - 70 + FR.hands[r][1] + sBob + dy, hx - 45 + FR.rings[r][0] + frHead[0], hy - 70 + FR.rings[r][1] + frHead[1] + dy);
              ctx.globalAlpha = a0;
            } else if (fd && rAlpha > 0) {   // v0.141: the seat on its back (mirrored for bottom-right), the reins to the halter ring
              const a0 = ctx.globalAlpha, mr = fd === 'r';
              ctx.globalAlpha = a0 * rAlpha;
              blitHorse(ctx, SP.seat_farmer_fdiag, hx, hy + sBob + dy, mr);
              const fx = (x) => mr ? hx + 45 - x - 1 : hx - 45 + x;
              drawReins(ctx, fx(FD.hand[0]), hy - 70 + FD.hand[1] + sBob + dy, fx(nose[0] + FD.ring[0]), hy - 70 + nose[1] + FD.ring[1] + dy);
              ctx.globalAlpha = a0;
            } else if (seat && rAlpha > 0) {   // v0.140: the rider on its back, then the reins from the hand to the halter ring
              const a0 = ctx.globalAlpha;
              ctx.globalAlpha = a0 * rAlpha;
              blitHorse(ctx, seat, hx, hy + sBob + dy, faceL);
              const fx = (x) => faceL ? hx + 45 - x - 1 : hx - 45 + x;   // frame x -> screen (mirrored when facing left)
              const x0 = fx(SEAT.hand[0]), y0 = hy - 70 + SEAT.hand[1] + sBob + dy;
              const x1 = fx(nose[0] - 7), y1 = hy - 70 + nose[1] + 1 + dy;
              drawReins(ctx, x0, y0, x1, y1);   // v0.140b: always the same soft curve (see drawReins)
              ctx.globalAlpha = a0;
            } else if (rSpr) {
              const a0 = ctx.globalAlpha;
              if (rAlpha < 1) ctx.globalAlpha = a0 * rAlpha;
              blitHorse(ctx, rSpr, hx, hy + bob + dy, flip, frontOK ? FRONT_OLD_K : 1);
              ctx.globalAlpha = a0;
            }
          };
          const hsF = WADE.sinkOf('horseF'), hsB = WADE.sinkOf('horseB');
          WATER.saw(rSpr || hSpr, HORSE.x, HORSE.y, hs, flip, 1);
          if (narrow || dg || fd || frn || hsF === hsB) WADE.drawSunk(ctx, (narrow || dg || fd || frn) ? hs : hsF, hy, -4000, 8000, hfn, hx, (narrow || frn) ? 12 : ((dg || fd) ? 20 : 26), time, ridingMove);
          else {   // front legs in the water, hind legs still on the bank (or the other way): the body tilts
            const fwd = faceL ? -1 : 1;
            WADE.drawSunk(ctx, { a: hsB, b: hsF, xa: hx - fwd * 26, xb: hx + fwd * 14 }, hy, hx - 60, hx + 60, hfn, 0, 0, time, ridingMove);
            if (hsF) WADE.ripple(ctx, hx + fwd * 14, hy, 11, time, ridingMove);
            if (hsB) WADE.ripple(ctx, hx - fwd * 26, hy, 9, time, ridingMove);
          }
        } else if (item.type === 'tree') {
          const behindTree =
            pState.y < item.cy &&
            pState.y > item.cy - item.canopyH - 8 &&
            Math.abs(pState.x - item.cx) < item.canopyW * 0.48;
          const ts = PIXEL_ATLAS.sprites[item.spriteKey];   // v0.41: the forest sprites load asynchronously
          if (!ts) continue;
          if (behindTree) ctx.globalAlpha = 0.72;
          if (SNAP) ctx.drawImage(ts, Math.round(item.x - cx), Math.round(item.y - cy));
          else WIND.drawTree(ctx, ts, Math.round(item.x - cx), Math.round(item.y - cy), item, time);   // v0.105: the trees sway
          if (behindTree) ctx.globalAlpha = 1.0;
        } else if (item.type === 'house') {
          const hs = PIXEL_ATLAS.sprites.farmhouse;
          if (hs) {
            const behind = pState.y < FARMHOUSE.y - FARMHOUSE.depth + 4 && pState.y > item.y + 6 &&
              pState.x > item.x + FARMHOUSE.wallL - 12 && pState.x < item.x + FARMHOUSE.wallR + 12;
            if (behind) ctx.globalAlpha = 0.6;
            ctx.drawImage(hs, Math.round(item.x - cx), Math.round(item.y - cy));
            if (behind) ctx.globalAlpha = 1.0;
          }
        } else if (item.type === 'penpiece') {
          const ps = PIXEL_ATLAS.sprites[item.spriteKey];
          if (ps && item.cw) ctx.drawImage(ps, 0, 0, item.cw, ps.height, Math.round(item.x - cx), Math.round(item.y - cy), item.cw, ps.height);
          else if (ps) ctx.drawImage(ps, Math.round(item.x - cx), Math.round(item.y - cy));
        } else if (item.type === 'penside') {
          const bs = PIXEL_ATLAS.sprites[item.spriteKey];
          if (bs) {
            const bx = Math.round(item.x - cx);
            for (let yy = item.y0; yy < item.y1; yy += bs.height) {
              const hh = Math.min(bs.height, item.y1 - yy);
              ctx.drawImage(bs, 0, 0, bs.width, hh, bx, Math.round(yy - cy), bs.width, hh);
            }
          }
        } else if (item.type === 'pengate') {
          // v0.36: the whole front fence row; open = the same row without the gate leaf (until the gate video)
          const gk = GATE.frame(), ga = PIXEL_ATLAS.sprites.gate_anim;   // v0.44: animated gate leaf over the row without its leaf
          const fs = PIXEL_ATLAS.sprites[(gk !== null && ga) || PEN.gateOpen || GATECLIP.hidesFarmer() ? 'fence_frontOpen' : 'fence_front'];
          if (fs) ctx.drawImage(fs, Math.round(item.x - cx), Math.round(item.y - cy));
          const flat = PIXEL_ATLAS.sprites.gate_open_flat;
          if (GATECLIP.hidesFarmer()) { /* the clip (drawn with the farmer, Y-sorted) holds the gate */ }
          else if (gk === 12 && flat) ctx.drawImage(flat, Math.round(item.x + GATECLIP.OX - cx), Math.round(item.y + GATECLIP.OY - cy));   // v0.45: open = folded flat, as the farmer leaves it
          else if (gk !== null && ga && ga[gk]) ctx.drawImage(ga[gk], Math.round(item.x + 135 - cx), Math.round(item.y + 2 - cy));   // aligned on the row's gate (tools/build_gate.py)
        } else if (item.type === 'coop') {
          const cs = PIXEL_ATLAS.sprites.coop;
          if (cs) {
            const behind = pState.y < COOP.y - COOP.depth + 4 && pState.y > item.y + 6 &&
              pState.x > item.x + COOP.wallL - 12 && pState.x < item.x + COOP.wallR + 12;
            if (behind) ctx.globalAlpha = 0.6;
            ctx.drawImage(cs, Math.round(item.x - cx), Math.round(item.y - cy));
            if (behind) ctx.globalAlpha = 1.0;
          }
        } else if (item.type === 'lily') {
          BANKS.drawLily(ctx, item, cx, cy, time);
        } else if (item.type === 'flora') {
          // v0.41: undergrowth / rocks (not drawn once the ground under them is plowed)
          const fs = PIXEL_ATLAS.sprites[item.spriteKey];
          if (fs && !FARMLAND.isOn(Math.floor(item.bx / FARMLAND.CW), Math.floor(item.by / FARMLAND.CH))) ctx.drawImage(fs, Math.round(item.x - cx), Math.round(item.y - cy));
        } else if (item.type === 'coopclip') {
          const cf = COOPDOOR.clipFrame();   // v0.59: drawn over the coop (its unchanged pixels are transparent)
          if (cf && cf.spr) { ctx.drawImage(cf.spr, Math.round(cf.x - cx), Math.round(cf.y - cy)); BASKET.drawDoor(ctx, cf, Math.round(cf.x - cx), Math.round(cf.y - cy)); }
        } else if (item.type === 'gateclip') {
          const cf = GATECLIP.clipFrame();
          if (cf && cf.spr) ctx.drawImage(cf.spr, Math.round(cf.x - cx), Math.round(cf.y - cy));
        } else if (item.type === 'hay') {
          HAY.draw(ctx, item.s, cx, cy, time);   // v0.40
        } else if (item.type === 'plowteam') {
          PLOW.draw(ctx, cx, cy, time);
        } else if (item.type === 'wheatrow') {
          WHEAT.drawRow(ctx, item, cx, cy);
        } else if (item.type === 'tuft') {
          MEADOW.draw(ctx, item, cx, cy);   // v0.195
        } else if (item.type === 'tallgrass') {
          drawTallGrass(ctx, item, cx, cy, time);
        } else if (item.type === 'reed') {
          BANKS.drawReed(ctx, item, cx, cy, time);
        } else if (item.type === 'boat') {
          BOAT.draw(ctx, item, cx, cy, time, SNAP);   // v0.135
        } else if (item.type === 'wrock') {
          BANKS.drawStone(ctx, item, cx, cy);
        } else if (item.type === 'sbridge') {
          const bs = PIXEL_ATLAS.sprites[item.spriteKey]; if (bs) ctx.drawImage(bs, Math.round(item.x - cx), Math.round(item.y - cy));
        } else {
          ctx.drawImage(PIXEL_ATLAS.sprites[item.spriteKey], Math.round(item.x - cx), Math.round(item.y - cy));
        }
      }

      if (SNAP) return;   // v0.55: the map snapshot ends here

      LAKELIFE.drawAir(ctx, cx, cy, viewW, viewH, time, tod);   // v0.104
      TROUT.drawAir(ctx, cx, cy, viewW, viewH, time, tod);      // v0.125: the trout in the air
      CHIMNEY.draw(ctx, cx, cy, viewW, viewH, time, tod);      // v0.126: smoke from the farmhouse chimney
      if (!SNAP) WIND.air(ctx, cx, cy, viewW, viewH, time);     // v0.105: leaves torn off by the gusts

      // 5. Dust Puffs, Leaf Rustles
      for (const b of PARTICLES.bursts) {
        const sx = Math.round(b.x - cx);
        const sy = Math.round(b.y - cy);
        if (sx < -4 || sx > viewW + 4 || sy < -4 || sy > viewH + 4) continue;
        ctx.globalAlpha = clamp(b.life / (b.maxLife * 0.75), 0, 1);
        ctx.fillStyle = b.color;
        ctx.fillRect(sx, sy, b.size, b.size);
      }
      ctx.globalAlpha = 1;

      // 6. Floating Sunlit Pollen Motes
      if (tod.darkAlpha < 0.5 && !tod._wet) {
        for (const m of PARTICLES.pollen) {
          const sx = Math.round(m.x - cx);
          const sy = Math.round(m.y - cy);
          if (sx < 0 || sx > viewW || sy < 0 || sy > viewH) continue;
          ctx.fillStyle = `rgba(255, 245, 190, ${(0.25 + 0.3 * Math.sin(time * 2 + m.phase)).toFixed(2)})`;
          ctx.fillRect(sx, sy, 1, 1);
        }
      }

      // 7. Fluttering Butterflies
      if (tod.butterflies > 0.05) {
        ctx.globalAlpha = tod.butterflies;
        for (const bf of PARTICLES.butterflies) {
          const sx = Math.round(bf.x - cx);
          const sy = Math.round(bf.y - cy);
          if (sx < -6 || sx > viewW + 6 || sy < -6 || sy > viewH + 6) continue;
          const flap = Math.sin(time * 16 + bf.wingPhase) > 0;
          ctx.fillStyle = bf.color;
          if (flap) {
            ctx.fillRect(sx - 2, sy - 1, 2, 2);
            ctx.fillRect(sx + 1, sy - 1, 2, 2);
          } else {
            ctx.fillRect(sx - 1, sy, 3, 1);
          }
          ctx.fillStyle = '#2e221a';
          ctx.fillRect(sx, sy, 1, 2);
        }
        ctx.globalAlpha = 1;
      }

      // 8. Drifting cloud shadows (v0.82: real cloud shapes)
      if (tod.cloudAlpha > 0.01) CLOUDS.draw(ctx, cx, cy, viewW, viewH, time, tod.cloudAlpha);
      if (!SNAP) WEATHER.drawSky(ctx, viewW, viewH);   // v0.124: the grey of the rain clouds, the falling rain

      // 9. Atmospheric Time-of-Day Color Grading & Lantern Lighting
      renderLighting(cx, cy, time, tod);

      // 10. Warm Glowing Dusk/Night Fireflies
      if (tod.fireflies > 0.05) {
        for (const ff of PARTICLES.fireflies) {
          const sx = Math.round(ff.x - cx);
          const sy = Math.round(ff.y - cy);
          if (sx < -4 || sx > viewW + 4 || sy < -4 || sy > viewH + 4) continue;
          const glow = (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * 2.8 + ff.phase))) * tod.fireflies;
          ctx.fillStyle = `rgba(255, 232, 115, ${(glow * 0.35).toFixed(2)})`;
          ctx.fillRect(sx - 1, sy - 1, 3, 3);
          ctx.fillStyle = `rgba(255, 250, 190, ${glow.toFixed(2)})`;
          ctx.fillRect(sx, sy, 1, 1);
        }
      }

      // v0.60: going into / coming out of the coop - the farm fades to / from black (ordered dither)
      COOPROOM.dither(ctx, viewW, viewH, COOPROOM.ease(Math.max(COOPDOOR.worldFade(), HOUSE.worldFade())));   // v0.146: + the house

      // 11. v0.55: the live minimap (a painted aerial picture of the real world + live markers)
      if (minimapOpen) MAP.drawMini(time, tod);
      if (MAP.isOpen()) MAP.drawBig(time, tod);
    }

    function renderLighting(cx, cy, time, tod) {
      if (tod.tintAlpha > 0.005) {
        const [r, g, b] = tod.tint;
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${tod.tintAlpha})`;
        ctx.fillRect(0, 0, viewW, viewH);
      }

      if (tod.darkAlpha > 0.01) {
        lCtx.clearRect(0, 0, viewW, viewH);
        lCtx.globalCompositeOperation = 'source-over';
        lCtx.fillStyle = `rgba(12, 20, 48, ${tod.darkAlpha})`;
        lCtx.fillRect(0, 0, viewW, viewH);

        const lx = Math.round(PLAYER.state.x - cx);
        const ly = Math.round(PLAYER.state.y - cy - 16);
        const flick = Math.sin(time * 11) * 2.2 + Math.cos(time * 17.3) * 1.1;

        if (tod.lantern > 0.05) {
          const rad = (58 + tod.lantern * 48) + flick;
          lCtx.globalCompositeOperation = 'destination-out';
          const hole = lCtx.createRadialGradient(lx, ly, 8, lx, ly, rad);
          hole.addColorStop(0, `rgba(0, 0, 0, ${clamp(tod.lantern * 0.96, 0, 1)})`);
          hole.addColorStop(0.55, `rgba(0, 0, 0, ${clamp(tod.lantern * 0.55, 0, 1)})`);
          hole.addColorStop(1, 'rgba(0, 0, 0, 0)');
          lCtx.fillStyle = hole;
          lCtx.beginPath();
          lCtx.arc(lx, ly, rad, 0, Math.PI * 2);
          lCtx.fill();
        }

        for (const mn of WATER.moons()) {         // v0.87: moonlight on the lake
          const ux = mn.x - cx, uy = mn.y - cy, ur = 84;
          if (ux > -ur && uy > -ur && ux < viewW + ur && uy < viewH + ur) {
            lCtx.globalCompositeOperation = 'destination-out';
            const gl = lCtx.createRadialGradient(ux, uy, 6, ux, uy, ur), pw = mn.power * Math.min(1, tod.darkAlpha / 0.6);
            gl.addColorStop(0, `rgba(0, 0, 0, ${(0.86 * pw).toFixed(3)})`); gl.addColorStop(0.15, `rgba(0, 0, 0, ${(0.6 * pw).toFixed(3)})`); gl.addColorStop(0.45, `rgba(0, 0, 0, ${(0.22 * pw).toFixed(3)})`); gl.addColorStop(1, 'rgba(0, 0, 0, 0)');
            lCtx.fillStyle = gl; lCtx.fillRect(ux - ur, uy - ur, ur * 2, ur * 2);
          }
        }

        for (const l of LAKELIFE.lights(tod)) {   // v0.104: the jetty's lantern
          const ux = l.x - cx, uy = l.y - cy, ur = l.r + flick;
          if (ux < -ur || uy < -ur || ux > viewW + ur || uy > viewH + ur) continue;
          lCtx.globalCompositeOperation = 'destination-out';
          const gl = lCtx.createRadialGradient(ux, uy, 4, ux, uy, ur); gl.addColorStop(0, `rgba(0, 0, 0, ${0.92 * l.a})`); gl.addColorStop(0.5, `rgba(0, 0, 0, ${0.42 * l.a})`); gl.addColorStop(1, 'rgba(0, 0, 0, 0)');
          lCtx.fillStyle = gl; lCtx.fillRect(ux - ur, uy - ur, ur * 2, ur * 2);
        }

        ctx.drawImage(lightCanvas, 0, 0);

        for (const l of LAKELIFE.lights(tod)) {
          const ux = l.x - cx, uy = l.y - cy, ur = l.r * 0.8; if (ux < -ur || uy < -ur || ux > viewW + ur || uy > viewH + ur) continue;
          ctx.save(); ctx.globalCompositeOperation = 'lighter';
          const wg = ctx.createRadialGradient(ux, uy, 1, ux, uy, ur); wg.addColorStop(0, `rgba(255, 204, 102, ${0.42 * l.a})`); wg.addColorStop(0.4, `rgba(235, 132, 46, ${0.13 * l.a})`); wg.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = wg; ctx.fillRect(ux - ur, uy - ur, ur * 2, ur * 2); ctx.restore();
        }

        if (tod.lantern > 0.1) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          const glowR = 50 + tod.lantern * 30 + flick;
          const warm = ctx.createRadialGradient(lx, ly, 2, lx, ly, glowR);
          warm.addColorStop(0, `rgba(255, 204, 102, ${(0.28 * tod.lantern).toFixed(3)})`);
          warm.addColorStop(0.5, `rgba(235, 132, 46, ${(0.12 * tod.lantern).toFixed(3)})`);
          warm.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = warm;
          ctx.fillRect(lx - glowR, ly - glowR, glowR * 2, glowR * 2);
          ctx.restore();
        }
      }
    }

    return { zoom: () => zoomIndex, pixel: () => canvas.getBoundingClientRect().width / viewW, resize, setZoomIndex, updateCamera, render, screenToWorld, MAP };
  })();

  /* ===========================================================================
     v0.29: CLOCK - the farm's own continuous time (ROOTS decision, 2026-12-02)
       1 real second = 1 game minute  ->  day = 24 real min (day 06:00-22:00 = 16 min, night 22:00-06:00 = 8 min)
       week = 2h48, month (30 days) = 12h, year (365 days) = 6 days 2h of real time.
     Time is anchored to the real clock (Date.now), so it keeps running while the tab is hidden or the
     game is closed - nothing runs in the background; on return the clock is simply computed.
     All animals (later phases) read their time from here.
     =========================================================================== */
  const CLOCK = (() => {
    const MIN_PER_SEC = 1;
    const DAY = 1440, DAY_START = 6 * 60, NIGHT_START = 22 * 60;
    const START_MIN = 7 * 60;                 // a new farm starts on day 1 at 07:00
    let anchorMin = START_MIN, anchorReal = Date.now();

    const now = () => anchorMin + (Date.now() - anchorReal) / 1000 * MIN_PER_SEC;   // total game minutes since day 1 00:00
    const minuteOfDay = (m = now()) => ((m % DAY) + DAY) % DAY;
    const dayNumber = (m = now()) => Math.floor(m / DAY) + 1;
    const isNight = (m = now()) => { const d = minuteOfDay(m); return d >= NIGHT_START || d < DAY_START; };
    function timeLabel(m = now()) {
      const d = Math.floor(minuteOfDay(m)), h = Math.floor(d / 60), mm = d % 60;
      return (h < 10 ? '0' : '') + h + ':' + (mm < 10 ? '0' : '') + mm;
    }
    // jump forward (test button now; sleeping later) - keeps the real-time anchor
    function advance(minutes) { anchorMin += minutes; }

    // ---- lighting: blend the four hand-made presets by the hour (no more hard switches) ----
    const P = (id) => CONFIG.TIMES.find(t => t.id === id);
    const KEYS = [[0, 'night'], [4.5, 'night'], [5.5, 'dawn'], [7, 'day'], [19, 'day'], [20.5, 'sunset'], [22, 'night'], [24, 'night']];
    const NUM = ['tintAlpha', 'darkAlpha', 'lantern', 'fireflies', 'butterflies', 'cloudAlpha'];
    const out = { id: 'day', label: 'DAY', dotColor: '#f5c84c', tint: [0, 0, 0] };
    function lighting(m = now()) {
      const h = minuteOfDay(m) / 60;
      let k = 0;
      while (k < KEYS.length - 2 && h >= KEYS[k + 1][0]) k++;
      const [h0, a] = KEYS[k], [h1, b] = KEYS[k + 1];
      const t = h1 > h0 ? (h - h0) / (h1 - h0) : 0;
      const A = P(a), B = P(b);
      for (let i = 0; i < NUM.length; i++) out[NUM[i]] = A[NUM[i]] + (B[NUM[i]] - A[NUM[i]]) * t;
      // tint colour: blend only where it is visible (night's tint has alpha 0)
      const wa = A.tintAlpha, wb = B.tintAlpha, w = (wa * (1 - t) + wb * t) || 1;
      for (let c = 0; c < 3; c++) out.tint[c] = Math.round((A.tint[c] * wa * (1 - t) + B.tint[c] * wb * t) / w);
      const near = t < 0.5 ? A : B;
      out.id = near.id; out.label = near.label; out.dotColor = near.dotColor;
      return out;
    }

    function serialize() { return { min: now(), real: Date.now() }; }
    // restore: the clock continues from the saved moment by the real time that passed since then
    function restore(c) {
      if (!c || !isFinite(c.min) || !isFinite(c.real)) return 0;
      const away = Math.max(0, Date.now() - c.real);
      anchorMin = c.min; anchorReal = c.real;
      return away;
    }

    return { now, minuteOfDay, dayNumber, isNight, timeLabel, advance, lighting, serialize, restore, DAY, DAY_START, NIGHT_START, MIN_PER_SEC };
  })();

  /* ===========================================================================
     SECTION 10: GAME — LIFECYCLE, ZONE TOASTS, HUD & MAIN 60FPS LOOP
     =========================================================================== */
  /* v0.110: AMBIENCE - the sounds of the world, each heard from where it is (recorded loops and calls from ElevenLabs, never music).
     The ear is the farmer (inside the coop: the coop itself). Kinds of sound:
       everywhere   - the crickets, the day's birds, the wind, the rain: no place, only the hour (and the weather);
       line / area  - the river (the nearest point of flowing water), the lake and the ponds (the nearest point of still water);
       point        - the horse, the coop, an owl or a dog far off (a place chosen at random around the farmer: it comes from one side).
     Distance: full volume up to `near`, then softer down to silence at `far` ((1 - t)^2), duller the farther it is (a low-pass
     from 16 kHz down to 1.2 kHz), and more in the left or the right ear by its side. Inside the coop the whole outside is muffled.
     The recordings are in SND_LIB (key -> base64 MP3); a sound whose file is not there yet is silent (the old synthesized wind and
     water play until their files come). */
  const SND_LIB = {};
  // v0.111: night - Pixabay (Pixabay Content License): schorsch1964 #374652 (40 s loop) / blender_abstract #395138 (one cricket, 9 chirp cycles)
  SND_LIB.night_crickets = "@17:9";
  // v0.114: frog - Pixabay gargamel10 #380312 (one croak, 1.48 s, hum filtered out)
  SND_LIB.frog = "@18:0";
  // v0.115: water - Pixabay 26327991 #108384 (a soft, even stream: the river) / soundreality #525009 (livelier water: where it pours into the lake)
  SND_LIB.river = "@18:1";
  SND_LIB.river_mouth = "@19:0";
  // v0.119: the lake - Pixabay (freesound_community #59256, gentle lapping close to the bank), one natural 45 s loop (v0.120: 69-114 s, the calm part without the low knocks)
  SND_LIB.lake = "@20:0";
  SND_LIB.trees = "@21:0";   // v0.131: Pixabay - SoundsForYou #117477 "Wind In Trees" (148 s): 12-72 s, mono
  // v0.136: rain - Pixabay boons_freak #188158 (steady heavy rain outdoors, 4-44 s; the few sharp ticks lowered) / freesound_community #29298
  // (rain on a window, heard from inside: the rain on the coop roof, 5-27 s; its 60 Hz hum and low rumble filtered out)
  SND_LIB.rain = "@22:0";
  SND_LIB.rain_on_coop_roof = "@23:0";
  // v0.119: lake_lap removed (the user: bad, not in harmony with the game - 20 single laps at random sounded broken)
  // v0.112: cricket_near removed (the user: mechanical, repeats and stops - not beautiful); its 3 points stay silent without the file
  const AMBIENCE = (() => {
    const rnd = (a, b) => a + Math.random() * (b - a);
    const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    function nightW() { const h = CLOCK.minuteOfDay() / 60; return h >= 12 ? sm(19.8, 21.4, h) : 1 - sm(4.6, 6.1, h); }   // 0 by day, 1 at night, gradual at dusk and dawn
    const dayW = () => 1 - nightW();
    let RAIN = 0, gust = 0.5, gT = 0, acc = 0, playing = 0;   // RAIN 0..1: set by the weather (when it comes)
    const STEP = 0.1, MIX = 1;
    // continuous sounds (looped files, 30 s, made seamless in ElevenLabs)
    const LOOPS = [
      { key: 'day_meadow',     vol: 0.42, w: () => dayW() * (1 - 0.8 * RAIN) },
      { key: 'wind',           vol: 0.32, w: () => (0.55 + 0.45 * gust + 0.5 * RAIN) * (1 - 0.65 * forestD) },   // v0.131: in the woods the trees' rustle is the wind
      { key: 'river',          vol: 0.8,  place: 'river', near: 30, far: 480, p: 0.5, w: () => 1 },   // v0.116: a long source: heard far, louder step by step
      { key: 'river_mouth',    vol: 0.75, pt: [1480, 1400], near: 30, far: 320, p: 0.7, w: () => 1 },   // v0.115: where the river pours into the lake
      { key: 'lake',           vol: 0.5,  place: 'still', near: 18, far: 240, p: 0.8, bright: 9000, w: () => (0.6 + 0.4 * gust) * (1 - 0.25 * nightW()) + 0.3 * RAIN },   // v0.121: a calm lake: softer, mostly heard close to the bank, the waves come with the wind and are calmer at night
      { key: 'lake_frogs',     vol: 0.6,  place: 'still', near: 30, far: 380, p: 0.6, w: () => 0.1 + 0.9 * nightW() }
      // v0.192: the dog's sounds removed at his request ("annoying: the steps, and the walk panting repeats"); the files stay in
      // assets/dog/ (dog_pant_fast_loop_8s.mp3 kept for later); a loop can follow a moving point with `at: () => [x, y]`
    ];
    // single calls, now and then (every = seconds between two tries; w = how likely at this hour)
    const CALLS = [
      { key: 'owl',         vol: 0.5,  every: [35, 110],  w: () => nightW(), dist: [260, 480] },
      { key: 'nightingale', vol: 0.4,  every: [45, 130],  w: () => nightW() * (1 - RAIN), dist: [140, 320] },
      { key: 'dog_far',     vol: 0.34, every: [100, 260], w: () => 0.3 + 0.7 * nightW(), dist: [420, 620] },
      { key: 'tree_breeze', vol: 0.42, every: [18, 55],   w: () => 0.6 + 0.4 * gust, dist: [60, 200] },
      { key: 'horse_snort', vol: 0.75, every: [12, 38],   w: () => (PLAYER.state.mounted && PLAYER.state.moving ? 0 : 1), at: () => HORSE, near: 20, far: 240 }
    ];

    // ---- where the water is: for every 16 px cell, the nearest cell of flowing / still water (made once) ----
    let WM = null;
    function waterMap() {
      if (WM) return WM;
      const C = CONFIG.COLS, R = CONFIG.ROWS, N = C * R, SURF = CONFIG.SURF;
      const near = { river: new Int32Array(N).fill(-1), still: new Int32Array(N).fill(-1) }, q = { river: [], still: [] };
      for (let ty = 0; ty < R; ty++) for (let tx = 0; tx < C; tx++) {
        const x = tx * 16 + 8, y = ty * 16 + 8;
        if (!(WORLD_GEN.getWaterDist(x, y) < 0 || WORLD_GEN.getSurfaceType(x, y) === SURF.WATER)) continue;
        const m = FOREST_LAKE.still(x, y) > 0.05 || Math.hypot((x - 1376) / 108, (y - 852) / 74) < 1.2 ? 'still' : 'river', k = ty * C + tx;   // v0.115: the pond on the river is still too
        near[m][k] = k; q[m].push(k);
      }
      // v0.115: a little piece of "flowing" water cut off from the river (a bay of the lake above its still line) is still water
      { const seen = new Uint8Array(N);
        for (const k0 of q.river) { if (seen[k0]) continue; const comp = [k0]; seen[k0] = 1;
          for (let h = 0; h < comp.length; h++) { const k = comp[h], tx = k % C, ty = (k - tx) / C;
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = tx + dx, ny = ty + dy; if (nx < 0 || ny < 0 || nx >= C || ny >= R) continue; const n = ny * C + nx; if (!seen[n] && near.river[n] === n) { seen[n] = 1; comp.push(n); } } }
          if (comp.length < 15) for (const k of comp) { near.river[k] = -1; near.still[k] = k; q.still.push(k); } }
        q.river = q.river.filter(k => near.river[k] === k); }
      for (const m of ['river', 'still']) {
        const A = near[m], Q = q[m];
        for (let h = 0; h < Q.length; h++) {
          const k = Q[h], tx = k % C, ty = (k - tx) / C;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = tx + dx, ny = ty + dy; if (nx < 0 || ny < 0 || nx >= C || ny >= R) continue;
            const n = ny * C + nx; if (A[n] < 0) { A[n] = A[k]; Q.push(n); }
          }
        }
      }
      return (WM = { C, R, near });
    }
    function nearestWater(m, x, y) {
      const W = waterMap(), tx = Math.max(0, Math.min(W.C - 1, Math.floor(x / 16))), ty = Math.max(0, Math.min(W.R - 1, Math.floor(y / 16)));
      const s = W.near[m][ty * W.C + tx]; if (s < 0) return null;
      return { x: (s % W.C) * 16 + 8, y: Math.floor(s / W.C) * 16 + 8 };
    }
    // how a sound at (x, y) reaches the ear: k = volume 0..1, pan = -1 left .. 1 right, t = 0 near .. 1 far (how dull)
    // v0.116: the real law of distance: full up to `near`, then (near / d)^p - p = 1 for a sound from one point (6 dB softer each time
    // the distance doubles), p = 0.5 for a long source like the river (only 3 dB) - and a soft fade to silence over the last 40% of `far`
    function spot(x, y, near, far, L, pad, p) {
      const dx = x - L.x, dy = y - L.y, d = Math.max(0, Math.hypot(dx, dy) - (pad || 0));
      const r = d <= near ? 1 : Math.pow(near / d, p || 1);
      const u = Math.max(0, Math.min(1, (d - 0.6 * far) / (0.4 * far))), fade = 1 - u * u * (3 - 2 * u);
      return { k: r * fade, pan: Math.max(-0.85, Math.min(0.85, dx / 140)) * Math.min(1, d / 40), t: Math.max(0, Math.min(1, d / far)) };
    }
    const cutoff = (t) => 1500 * Math.pow(16000 / 1500, 1 - t * t);   // far = duller, gently
    function chain(ac, bus) {                // file -> volume -> low-pass -> left / right -> the outside bus (v0.136: or another)
      const g = ac.createGain(), lp = ac.createBiquadFilter(), pan = ac.createStereoPanner ? ac.createStereoPanner() : null;
      g.gain.value = 0; lp.type = 'lowpass'; lp.frequency.value = 16000; lp.Q.value = 0.5;
      const to = bus || AUDIO.outBus(); g.connect(lp); if (pan) { lp.connect(pan); pan.connect(to); } else lp.connect(to);
      return { g, lp, pan };
    }
    const used = {}, keyOf = new WeakMap(); let gcT = 0;
    const buf = (key) => { if (!SND_LIB[key]) return null; used[key] = gT; const b = AUDIO.sampleBuf('amb_' + key, SND_LIB[key]); if (b) keyOf.set(b, key); return b; };
    const BIG = ['night_crickets', 'day_meadow', 'wind', 'rain', 'river', 'river_mouth', 'lake', 'trees', 'rain_on_coop_roof'];   // v0.118: 40 s loops (15 MB each, decoded): freed after 40 s unheard

    const live = {};
    // v0.121: how much the still water moves where the ear is: the open lake 1, the pond 0.6, the swamp among the reeds 0.35
    function waterMood(L) { const p = nearestWater('still', L.x, L.y); if (!p) return 1; if (FOREST_LAKE.swamp(p.x, p.y) > 0.5) return 0.35; return Math.hypot((p.x - 1376) / 108, (p.y - 852) / 74) < 1.6 ? 0.6 : 1; }
    function loopTick(e, L, ac, now) {
      const ept = e.at ? e.at() : e.pt;   // v0.187: a loop that moves (the dog)
      const pl = ept ? spot(ept[0], ept[1], e.near, e.far, L, 0, e.p) : !e.place ? { k: 1, pan: 0, t: 0 } : (() => { const p = nearestWater(e.place, L.x, L.y); return p ? spot(p.x, p.y, e.near, e.far, L, 8, e.p) : { k: 0, pan: 0, t: 1 }; })();
      const want = e.vol * Math.max(0, e.w()) * pl.k * (e.key === 'lake' ? waterMood(L) : 1) * MIX, b = want > 0.002 ? buf(e.key) : null;   // v0.118: the file is only needed when heard
      if (e.bright && live[e.key]) live[e.key].bright = e.bright;
      drive(e.key, b, b ? want : 0, pl, ac, now, 1, 0.5);
    }
    // one looping file at its volume / side / dullness; silent: fade out, and after 4 s stop the file (nothing plays for nothing)
    function drive(id, b, vol, pl, ac, now, rate, tau, off, bus) {
      let o = live[id];
      if (vol < 0.002) {
        if (o) o.vol = 0;
        if (o && o.src) { o.g.gain.setTargetAtTime(0, now, tau * 0.5); if ((o.quiet += STEP) > 4) { try { o.src.stop(); } catch (_) {} o.src = null; } }
        return;
      }
      if (!o) o = live[id] = chain(ac, bus);
      o.quiet = 0;
      if (!o.src) { o.key = keyOf.get(b); o.src = ac.createBufferSource(); o.src.buffer = b; o.src.loop = true; o.src.playbackRate.value = rate; o.src.connect(o.g); o.src.start(now, off === undefined ? Math.random() * b.duration : off % b.duration); }
      o.g.gain.setTargetAtTime(vol, now, tau);
      o.lp.frequency.setTargetAtTime(Math.min(cutoff(pl.t), o.bright || 20000), now, 0.5);
      if (o.pan) o.pan.pan.setTargetAtTime(pl.pan, now, 0.3);
      o.vol = vol; o.p = pl.pan;
    }
    // v0.113: the crickets' chorus from the grass on each side (two copies of the loop, 20 s apart, left and right): each side as loud
    // as there is grass on that side within 100 px (a road or the yard on the right: the crickets are on the left). Like real
    // crickets, the near ones go quiet when the farmer moves (walking a little, running more, a galloping horse most) and start
    // again little by little once he stands still.
    const SIDE = [{ id: 'crickets_L', s: -1, off: 0 }, { id: 'crickets_R', s: 1, off: 20 }];
    const grassAt = (x, y) => WORLD_GEN.getSurfaceAudioName(x, y) === 'grass' && WORLD_GEN.getWaterDist(x, y) > 6;
    let calm = 1;
    // v0.131: the trees: their rustle comes from the side where they are (two copies of the loop, 30 s apart, left and right), as loud as
    // there are trees on that side within ~120 px, and it swells when a gust crosses (WIND.gustAt: the same gust that moves the leaves).
    // Deep in the woods it is all around; beside one tree in a meadow, a faint whisper from its side. forestD (0..1) also lowers the open wind.
    const TSIDE = [{ id: 'trees_L', s: -1, off: 0 }, { id: 'trees_R', s: 1, off: 30 }];
    let TG = null, forestD = 0, tGust = 0;
    function treeGrid() {
      if (TG) return TG;
      const C = Math.ceil(CONFIG.WORLD_W / 32), R = Math.ceil(CONFIG.WORLD_H / 32); TG = { C, R, n: new Uint8Array(C * R) };
      for (const p of WORLD_GEN.getProps()) if (p.type === 'tree') { const x = Math.floor((p.x + p.w / 2) / 32), y = Math.floor((p.sortY !== undefined ? p.sortY : p.y + p.h) / 32); if (x >= 0 && y >= 0 && x < C && y < R) TG.n[y * C + x] = Math.min(255, TG.n[y * C + x] + 1); }
      return TG;
    }
    function treeSide(L, sd) {
      const G = treeGrid(); let s = 0, n = 0;
      for (const r of [24, 60, 110]) for (const a of [-1.2, -0.6, 0, 0.6, 1.2]) {
        n++; const x = Math.floor((L.x + sd * Math.cos(a) * r) / 32), y = Math.floor((L.y + Math.sin(a) * r * 0.8) / 32);
        if (x >= 0 && y >= 0 && x < G.C && y < G.R) s += Math.min(1, G.n[y * G.C + x] / 1.5);
      }
      return s / n;
    }
    function trees(L, ac, now, inside) {
      const b = buf('trees'); tGust += ((typeof WIND !== 'undefined' ? Math.min(1, WIND.gustAt(L.x, L.y)) : 0) - tGust) * 0.15;
      const night = 1 - 0.3 * nightW(), wind = (0.5 + 0.5 * tGust) * night * (1 + 0.25 * RAIN);
      let sum = 0;
      TSIDE.forEach(sd => {
        const dens = treeSide(L, sd.s); sum += dens;
        const vol = b ? 0.5 * Math.pow(dens, 0.8) * wind * MIX : 0;
        if (live[sd.id]) live[sd.id].bright = 12000;
        drive(sd.id, b, vol, { k: 1, pan: 0.6 * sd.s, t: 0.1 + 0.25 * (1 - dens) }, ac, now, 1, 0.8, sd.off);   // a few trees: farther, duller
      });
      forestD = Math.min(1, sum / 2 * 1.4);
    }
    // v0.136: the rain (WEATHER: RAIN 0..1, it swells and eases with the gusts). One recording of a heavy rain: a light rain is the same
    // rain softer and duller (its sharp top drops away), the downpour the full sound. Inside the coop the outside rain is muffled (the
    // outside bus) and lower, and the rain on the coop's own roof is heard instead, close and clear (not muffled: it is in the room).
    function rain(ac, now, inside) {
      const r = RAIN, b = r > 0.002 ? buf('rain') : null;
      if (live.rain) live.rain.bright = 5000 + 15000 * r;
      drive('rain', b, b ? 0.75 * Math.pow(r, 0.8) * (inside ? 0.55 : 1) * MIX : 0, { k: 1, pan: 0, t: 0 }, ac, now, 1, 0.8);
      const rb = inside && r > 0.002 ? buf('rain_on_coop_roof') : null;
      drive('rain_roof', rb, rb ? 0.8 * Math.pow(r, 0.7) * MIX : 0, { k: 1, pan: 0, t: 0 }, ac, now, 1, 0.45, undefined, AUDIO.roomBus());
    }
    function grassSide(L, sd) {
      let g = 0, n = 0;
      for (const r of [22, 54, 96]) for (const a of [-1.2, -0.6, 0, 0.6, 1.2]) { n++; if (grassAt(L.x + sd * Math.cos(a) * r, L.y + Math.sin(a) * r * 0.8)) g++; }
      return g / n;
    }
    function crickets(L, ac, now, inside) {
      const nw = nightW() * (1 - 0.6 * RAIN), b = nw > 0.001 ? buf('night_crickets') : null, P = PLAYER.state;
      const hr = CLOCK.minuteOfDay() / 60, late = hr < 12 ? 1 - 0.3 * sm(1, 3.5, hr) : 1;   // v0.122: like real crickets, loudest in the evening, calmer after 01:00 (the night cools)
      const want = inside || !P.moving ? 1 : P.mounted ? (P.running ? 0.4 : 0.6) : P.running ? 0.55 : 0.75;
      calm += (want - calm) * (want < calm ? 0.25 : 0.02);   // quiet fast (~0.4 s), back slowly (~5 s)
      SIDE.forEach(sd => {
        const dens = inside ? 0.8 : grassSide(L, sd.s);
        const vol = b ? 0.17 * nw * late * (0.3 + 0.7 * dens) * calm * MIX : 0;   // v0.114: 0.4 -> 0.26, v0.122: 0.17 (the user: they dominate)
        if (live[sd.id]) live[sd.id].bright = 11000;   // v0.122: their sharpest top a little softer: there, not piercing
        drive(sd.id, b, vol, { k: 1, pan: 0.55 * sd.s, t: 0.18 * (1 - calm) }, ac, now, 1, 0.6, sd.off);
      });
    }
    // one call (a file played once) at a place, or from a side at a distance
    function shoot(key, vol, pl, ac, rate, seg) {
      const b = buf(key); if (!b || playing >= 8 || pl.k < 0.01) return false;
      const c = chain(ac), now = ac.currentTime, s = ac.createBufferSource();
      c.g.gain.value = vol * pl.k * MIX; c.lp.frequency.value = cutoff(pl.t); if (c.pan) c.pan.pan.value = pl.pan;
      s.buffer = b; s.playbackRate.value = (rate || 1) * rnd(0.97, 1.03);   // never quite the same call twice (rate: an animal's own voice)
      s.connect(c.g); if (seg) s.start(now, seg[0], seg[1]); else s.start(now); playing++; shots[key] = (shots[key] || 0) + 1;
      s.onended = () => { playing--; try { c.g.disconnect(); } catch (_) {} };
      return true;
    }
    const timers = {}, shots = {};
    function callTick(e, L, ac) {
      if (timers[e.key] === undefined) timers[e.key] = rnd(e.every[0] * 0.3, e.every[1] * 0.6);
      if ((timers[e.key] -= STEP) > 0) return;
      timers[e.key] = rnd(e.every[0], e.every[1]);
      const w = Math.max(0, e.w()); if (Math.random() > w) return;
      let pl;
      if (e.at) { const p = e.at(); pl = spot(p.x, p.y, e.near, e.far, L); }
      else { const a = rnd(0, Math.PI * 2), d = rnd(e.dist[0], e.dist[1]); pl = { k: 0.6 + 0.4 * w, pan: Math.cos(a) * 0.8, t: Math.min(1, d / 650) }; }
      shoot(e.key, e.vol, pl, ac);
    }
    // v0.114: frogs - one recorded croak, each frog with its own voice (pitch) and place: the frogs on the lily pads (FOREST_LAKE
    // calls AMBIENCE.croak when one puffs its throat) and 7 more hidden in the reeds and shallow water of the swamp. A frog croaks once
    // or 2-3 times in a row, now and then another answers: a chorus that rises and falls, mostly from dusk to dawn, rare by day.
    let SW = null, swIn = 3, warm = false; const pend = [];
    function swampFrogs() {
      if (SW) return SW; SW = [];
      for (let k = 0; k < 600 && SW.length < 7; k++) {
        const x = 260 + Math.random() * 600, y = 1340 + Math.random() * 520, d = WORLD_GEN.getWaterDist(x, y);
        if (FOREST_LAKE.swamp(x, y) > 0.55 && d > -40 && d < 8 && !SW.some(f => Math.hypot(f.x - x, f.y - y) < 45)) SW.push({ x, y, rate: rnd(0.82, 1.16) });
      }
      return SW;
    }
    function croak(x, y, rate, vol, n) {
      const ac = AUDIO.ctx(); if (!ac || pend.length > 24) return;
      for (let i = 0; i < (n || 1); i++) pend.push({ at: ac.currentTime + i * rnd(0.34, 0.6), x, y, rate, vol: vol * (i ? rnd(0.75, 1) : 1) });
    }
    function frogs(L, ac) {
      const nw = nightW(), t = ac.currentTime;
      if ((swIn -= STEP) <= 0) {
        swIn = nw > 0.3 ? rnd(1.2, 4) : rnd(8, 20);
        const F = swampFrogs();
        if (F.length && Math.random() > RAIN * 0.5) {
          const f = F[Math.floor(Math.random() * F.length)], v = nw > 0.3 ? 0.5 : 0.28;
          croak(f.x, f.y, f.rate, v, Math.random() < 0.25 ? (Math.random() < 0.6 ? 2 : 3) : 1);
          if (nw > 0.3 && Math.random() < 0.25) { const g = F[Math.floor(Math.random() * F.length)]; if (g !== f) pend.push({ at: t + rnd(0.5, 1.4), x: g.x, y: g.y, rate: g.rate, vol: v * 0.9 }); }   // another answers
        }
      }
      for (let i = pend.length - 1; i >= 0; i--) if (pend[i].at <= t) { const q = pend.splice(i, 1)[0]; shoot('frog', q.vol, spot(q.x, q.y, 16, 320, L), ac, q.rate); }
    }
    let lastL = { x: 0, y: 0 };
    // an event sound at a place in the world (a rooster crowing at dawn, ...): heard by distance and side like the rest
    function play(key, x, y, vol, near, far) {
      const ac = AUDIO.ctx(); if (!ac || ac.state !== 'running') return;
      shoot(key, vol, spot(x, y, near || 30, far || 260, lastL), ac);
    }

    function update(dt, started) {
      const ac = AUDIO.ctx(); if (!ac || ac.state !== 'running' || !started) return;
      if ((acc += dt) < STEP) return; acc = 0;
      if (!warm) { warm = true; for (const k in SND_LIB) if (!BIG.includes(k)) buf(k); }   // v0.114: the calls decoded at the start (no first call lost)
      if ((gcT += STEP) > 10) { gcT = 0; for (const k of BIG) if (used[k] !== undefined && gT - used[k] > 40 && !Object.keys(live).some(id => live[id].src && live[id].src.buffer && live[id].key === k)) { AUDIO.dropSample('amb_' + k); delete used[k]; } }
      gT += STEP; gust = 0.5 + 0.5 * Math.sin(gT * 0.07) * Math.cos(gT * 0.031);   // the wind rises and falls slowly
      const inside = COOPROOM.visible() || HOUSE.visible(), L = COOPROOM.visible() ? { x: COOP.x, y: COOP.y } : (HOUSE.visible() ? HOUSE.worldPos() : { x: PLAYER.state.x, y: PLAYER.state.y });   // v0.146: + the house
      lastL = L;
      AUDIO.setInside(inside);
      AUDIO.synth('wind', !SND_LIB.wind); AUDIO.synth('water', !SND_LIB.river);
      const now = ac.currentTime;
      for (const e of LOOPS) loopTick(e, L, ac, now);
      crickets(L, ac, now, inside);
      trees(L, ac, now, inside);   // v0.131
      rain(ac, now, inside);   // v0.136
      frogs(L, ac);
      for (const e of CALLS) callTick(e, L, ac);
    }
    function debug() { const o = { shots, calm: +calm.toFixed(2), swamp: (SW || []).map(f => [Math.round(f.x), Math.round(f.y), +f.rate.toFixed(2)]) }; for (const k in live) o[k] = { vol: +(live[k].vol || 0).toFixed(3), pan: +(live[k].p || 0).toFixed(2), on: !!live[k].src }; return o; }
    return { update, play, croak, has: (k) => !!SND_LIB[k], setRain: (v) => { RAIN = Math.max(0, Math.min(1, v)); }, debug, nearestWater, LOOPS, CALLS };
  })();

  const GAME = (() => {
    let started = false;
    let zoomIndex = 1; // Start at 1.5x Classic so the custom pixel-art farmer shines!
    let minimapOpen = true;
    let time = 0;
    let lastTs = 0;
    let hudTimer = 0;
    let lastZone = 'FARM CLEARING';
    let toastTimer = 0;

    function showZoneToast(label) {
      const el = document.getElementById('zone-toast');
      el.textContent = label;
      el.classList.add('show');
      toastTimer = 2.4;
    }

    // v0.29: the HUD shows the farm clock (day number + time); the dot follows the light
    let lastDot = '', wasNight = null;
    function applyTodUI() {
      const tod = CLOCK.lighting();
      document.getElementById('hud-tod-label').textContent = 'DAY ' + CLOCK.dayNumber() + ' \u00b7 ' + CLOCK.timeLabel();
      if (tod.dotColor !== lastDot) {
        lastDot = tod.dotColor;
        const dot = document.getElementById('tod-dot');
        dot.style.background = tod.dotColor;
        dot.style.boxShadow = `0 0 7px ${tod.dotColor}`;
      }
      BASKET.hud();   // v0.89
      const night = CLOCK.isNight();
      if (wasNight !== null && night !== wasNight && started) showZoneToast(night ? 'NIGHT FALLS' : 'GOOD MORNING - DAY ' + CLOCK.dayNumber());
      wasNight = night;
    }

    // v0.29: TIME button / T key = TEST ONLY: jump the clock 3 hours forward (time now flows by itself)
    function cycleTimeOfDay() {
      CLOCK.advance(180);
      wasNight = CLOCK.isNight();
      applyTodUI();
      showZoneToast('TEST: +3 HOURS  (' + CLOCK.timeLabel() + ')');
      saveGame();
    }

    /* ---- v0.29: SAVE / LOAD (localStorage, one JSON record; the same shape can later move to a server) ----
       autosave every 10s while playing, and whenever the page is hidden or closed. ?reset=1 in the URL starts a new farm. */
    const SAVE_KEY = 'sunvale_save_v1';
    let saveTimer = 0, loadedSave = null, lightOn = true;
    function saveGame() {
      try {
        const p = PLAYER.state;
        const data = {
          v: 1, game: 'ROOTS', savedAt: Date.now(),
          clock: CLOCK.serialize(),
          player: { x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10, dir: p.dir, mounted: !!p.mounted },
          horse: { x: Math.round(HORSE.x * 10) / 10, y: Math.round(HORSE.y * 10) / 10, facing: HORSE.facing, side: HORSE.side, view: PLAYER.horseView() },
          pen: { gateOpen: PEN.gateOpen },
          coop: { inside: COOPDOOR.inside() },   // v0.59
          house: HOUSE.serialize(),   // v0.146
          wheat: WHEAT.serialize(),
          hay: HAY.serialize(),   // v0.40: [x, y, amount] per haystack
          farm: FARMLAND.serialize(), farmGW: FARMLAND.GW,   // v0.39: plowed cells (run lengths)   // v0.38: sowing time of each plot (null = only plowed)
          chickens: CHICKENS.serialize(),
          nests: NESTS.serialize(),   // v0.79: the eggs and the hens' laying hours
          basket: BASKET.serialize(),   // v0.89
          dog: DOG.serialize(),   // v0.187
          paths: PATHS.serialize(),   // v0.197: his roads: [material, width, x, y, x, y...] each
          ui: { zoom: zoomIndex, minimap: minimapOpen, skin: SKINS.id(), light: lightOn }
        };
        localStorage.setItem(SAVE_KEY, JSON.stringify(data));
      } catch (e) { /* storage full / blocked: the game keeps running without saving */ }
    }
    function readSave() {
      try {
        if (/[?&]reset=1/.test(location.search)) { localStorage.removeItem(SAVE_KEY); return null; }
        const raw = localStorage.getItem(SAVE_KEY);
        const d = raw ? JSON.parse(raw) : null;
        return (d && d.v === 1) ? d : null;
      } catch (e) { return null; }
    }
    // everything except mounting (that needs RIDE ready) is applied right after the world is built
    function applySave(d) {
      if (!d) return;
      CLOCK.restore(d.clock);
      WHEAT.restore(d.wheat);
      HAY.restore(d.hay);   // v0.40: before the horse / farmer / chickens, so their spots are checked against the piles
      FARMLAND.restore(d.farm, d.farmGW); PATHS.restore(d.paths);   // v0.197   // v0.39   // v0.38: an old save without wheat = the demo plots, sown relative to the restored clock
      if (d.ui) {
        if (Number.isInteger(d.ui.zoom) && d.ui.zoom >= 0 && d.ui.zoom < CONFIG.ZOOMS.length) zoomIndex = d.ui.zoom;
        if (typeof d.ui.minimap === 'boolean') minimapOpen = d.ui.minimap;
        if (d.ui.skin) SKINS.set(d.ui.skin);   // v0.68
        if (typeof d.ui.light === 'boolean') lightOn = d.ui.light;   // v0.72
      }
      if (d.horse && isFinite(d.horse.x) && isFinite(d.horse.y)) {
        HORSE.setCollider(false);
        if (!WORLD_GEN.isBlocked(d.horse.x - 24, d.horse.y - 8, 48, 8, WADE.LIM.horse)) {
          HORSE.x = d.horse.x; HORSE.y = d.horse.y;
          if (['right', 'left', 'down', 'up'].includes(d.horse.facing)) HORSE.facing = d.horse.facing;
          if (d.horse.side === 'left' || d.horse.side === 'right') HORSE.side = d.horse.side;
          if (d.horse.view === 'down_right' || d.horse.view === 'down_left') { HORSE.view = d.horse.view; HORSE.viewOf = HORSE.facing; }   // v0.139
        }
        HORSE.setCollider(true);
      }
      const p = PLAYER.state;
      if (d.player && isFinite(d.player.x) && isFinite(d.player.y) && !WORLD_GEN.isBlocked(d.player.x - 6, d.player.y - 3, 12, 6, WADE.LIM.farmer)) {
        p.x = d.player.x; p.y = d.player.y;
        if (['right', 'left', 'down', 'up'].includes(d.player.dir)) p.dir = d.player.dir;
      }
      if (d.pen) PEN.gateOpen = !!d.pen.gateOpen;   // v0.34: before the birds, so their zones are right
      COOPDOOR.restore(d.coop);   // v0.59
      HOUSE.restore(d.house);   // v0.146
      CHICKENS.restore(d.chickens, !!d.pen);
      NESTS.restore(d.nests);   // v0.79: after the clock and the birds
      BASKET.restore(d.basket);   // v0.89
      DOG.restore(d.dog);   // v0.187
    }

    function cycleZoom() {
      zoomIndex = (zoomIndex + 1) % CONFIG.ZOOMS.length;
      RENDERER.setZoomIndex(zoomIndex);
      const z = CONFIG.ZOOMS[zoomIndex];
      const btn = document.getElementById('btn-zoom');
      btn.textContent = z.label;
      btn.classList.toggle('active', zoomIndex > 0);
      showZoneToast(`ZOOM: ${z.label} (${z.name.toUpperCase()})`);
    }

    function toggleMinimap() {
      minimapOpen = !minimapOpen;
      document.getElementById('minimap-wrap').classList.toggle('open', minimapOpen);
      document.getElementById('btn-map').classList.toggle('active', minimapOpen);
    }

    function toggleSound() {
      AUDIO.unlock();
      const on = AUDIO.toggle();
      const btn = document.getElementById('btn-sfx');
      btn.textContent = on ? 'SFX: ON' : 'SFX: OFF';
      btn.classList.toggle('active', on);
    }

    // v0.72: the light around the farmer at night can be switched off (some players like the night dark)
    function showLight() {
      const btn = document.getElementById('btn-light');
      btn.textContent = lightOn ? 'LIGHT: ON' : 'LIGHT: OFF';
      btn.classList.toggle('active', lightOn);
    }
    function toggleLight() { lightOn = !lightOn; showLight(); showZoneToast(lightOn ? 'LIGHT: ON' : 'LIGHT: OFF'); saveGame(); }

    let waitT = null, waitFrom = 0;
    function enterFarm() {
      if (started) return;
      // v0.153: still preparing pictures -> wait here (button shows LOADING n%), then open the farm smooth from the first second
      const b = document.getElementById('btn-enter');
      if (!LATER.ready() && !(waitFrom && performance.now() - waitFrom > 25000)) {   // never more than 25 s, whatever happens
        AUDIO.unlock(); if (!waitFrom) waitFrom = performance.now();
        if (!waitT) waitT = setInterval(() => { if (LATER.ready() || performance.now() - waitFrom > 25000) { clearInterval(waitT); waitT = null; enterFarm(); } else b.textContent = 'LOADING ' + LATER.progress() + '%'; }, 120);
        b.textContent = 'LOADING ' + LATER.progress() + '%';
        return;
      }
      started = true;
      AUDIO.unlock();
      document.getElementById('title-overlay').classList.add('hidden');
      document.getElementById('hud').classList.add('visible');
      INPUT.updateTouchVisibility(true);
      showZoneToast('WELCOME TO PIXEL FARM');
    }

    function bindUI() {
      document.getElementById('btn-enter').addEventListener('click', enterFarm);
      document.getElementById('btn-tod').addEventListener('click', () => { AUDIO.unlock(); cycleTimeOfDay(); });
      document.getElementById('btn-rain').addEventListener('click', (e) => { AUDIO.unlock(); const on = WEATHER.toggle(); e.currentTarget.textContent = on ? 'RAIN: ON' : 'RAIN: AUTO'; showZoneToast(on ? 'TEST: RAIN' : 'WEATHER OF THE DAY'); });   // v0.124
      document.getElementById('btn-hay').addEventListener('click', () => { AUDIO.unlock(); if (HAY.add(5)) saveGame(); });   // v0.40: TEST ONLY until threshing
      document.getElementById('btn-zoom').addEventListener('click', () => { AUDIO.unlock(); cycleZoom(); });
      document.getElementById('btn-map').addEventListener('click', () => { AUDIO.unlock(); toggleMinimap(); });
      document.getElementById('btn-sfx').addEventListener('click', toggleSound);
      document.getElementById('btn-light').addEventListener('click', () => { AUDIO.unlock(); toggleLight(); });
      showLight();
      {   // v0.65: the settings menu: its button opens / closes it; a tap on the farm or choosing ERASE (it needs the screen) closes it
        const sb = document.getElementById('btn-settings'), sm = document.getElementById('settings-menu');
        const kb = document.getElementById('btn-skins'), kl = document.getElementById('skins-list');   // v0.68
        const skinsOpen = (v) => { kl.classList.toggle('open', v); kb.classList.toggle('active', v); kb.setAttribute('aria-expanded', v); };
        kb.addEventListener('click', () => { AUDIO.unlock(); skinsOpen(!kl.classList.contains('open')); });
        SKINS.bind((k) => { AUDIO.unlock(); showZoneToast('SKIN: ' + k.name); saveGame(); });
        const setOpen = (v) => { sm.classList.toggle('open', v); sb.classList.toggle('active', v); sb.setAttribute('aria-expanded', v); document.getElementById('hud').classList.toggle('menu', v); if (!v) skinsOpen(false); };
        sb.addEventListener('click', () => { AUDIO.unlock(); setOpen(!sm.classList.contains('open')); });
        document.getElementById('btn-erase').addEventListener('click', () => setOpen(false));
        document.getElementById('btn-paths').addEventListener('click', () => setOpen(false));   // v0.197
        document.getElementById('btn-hen').addEventListener('click', () => { AUDIO.unlock(); setOpen(false); showZoneToast(NESTS.test()); });   // v0.80: TEST ONLY
        document.getElementById('game-canvas').addEventListener('pointerdown', () => setOpen(false));
      }

      document.getElementById('minimap-wrap').classList.toggle('open', minimapOpen);
      document.getElementById('btn-map').classList.toggle('active', minimapOpen);
      document.getElementById('btn-zoom').textContent = CONFIG.ZOOMS[zoomIndex].label;
      applyTodUI();

      window.addEventListener('resize', () => RENDERER.resize());
      window.addEventListener('orientationchange', () => setTimeout(() => RENDERER.resize(), 120));
    }

    function onKeyShortcut(code) {
      if (!started) {
        if (code === 'Enter' || code === 'Space') enterFarm();
        return;
      }
      if (code === 'KeyT') cycleTimeOfDay();
      else if (code === 'KeyM') RENDERER.MAP.setOpen(!RENDERER.MAP.isOpen());   // v0.55: M opens / closes the full map
      else if (code === 'Escape' && RENDERER.MAP.isOpen()) RENDERER.MAP.setOpen(false);
      else if (code === 'KeyZ') cycleZoom();
      else if (code === 'KeyL') toggleLight();   // v0.72
      else if (code === 'KeyE') ACTIONS.use('door');   // v0.66: E = gate / coop door, F = the horse (or the door when there is no horse)
      else if (code === 'KeyF') { if (!ACTIONS.use('ride')) ACTIONS.use('door'); }
      else if (code === 'KeyC') ACTIONS.use('basket');   // v0.89
      else if (code === 'KeyB') ACTIONS.use('furn');   // v0.146
      else if (code === 'KeyR' && HOUSE.phase() === 'place') HOUSE.rotate();   // v0.151
      else if (code === 'KeyP') { if (!BASKET.inHand()) PLOW.toggleMode(); }   // v0.39
      else if (code === 'KeyX') ERASE.toggle();      // v0.42
      else if (code === 'KeyH') { if (HAY.add(5)) saveGame(); }   // v0.40: TEST ONLY
    }

    function frame(ts) {
      if (!lastTs) lastTs = ts;
      const dt = clamp((ts - lastTs) / 1000, 0.001, 0.05);
      lastTs = ts;
      time += dt;
      SKINS.tick();   // v0.68

      if (toastTimer > 0) {
        toastTimer -= dt;
        if (toastTimer <= 0) {
          document.getElementById('zone-toast').classList.remove('show');
        }
      }

      if (started) {
        saveTimer += dt;
        if (saveTimer >= 10) { saveTimer = 0; saveGame(); }
        if (GATECLIP.active()) GATECLIP.update(dt);   // v0.45: the farmer opens the gate (no control meanwhile)
        else if (HOUSE.active()) HOUSE.update(dt);   // v0.146: going into / inside / out of the house
        else if (COOPDOOR.active()) COOPDOOR.update(dt);   // v0.59: walking to the coop door / the clip / inside the coop
        else if (PLOW.active()) PLOW.update(dt);   // v0.39: marking / plowing - the farmer does not walk by himself
        else PLAYER.update(dt);
        RIDE.update(dt);
        ACTIONS.update();   // v0.66
        HAY.update(dt);   // v0.40
        WADE.track('farmer', PLAYER.state.x, PLAYER.state.y, PLAYER.state.mounted ? 'horse' : 'farmer', dt);   // v0.46
        WADE.track('horse', HORSE.x, HORSE.y, 'horse', dt);
        { const hd = HORSE.facing === 'right' ? 1 : (HORSE.facing === 'left' ? -1 : 0);   // side view: front and hind legs sink separately
          WADE.track('horseF', HORSE.x + hd * 14, HORSE.y, 'horse', dt);
          WADE.track('horseB', HORSE.x - hd * 26, HORSE.y, 'horse', dt); }
        GATE.update(dt);  // v0.44
        CHICKENS.update(dt);
        DOG.update(dt);   // v0.187
        NESTS.update(dt);   // v0.79
        hudTimer += dt;
        if (hudTimer >= 0.14) {
          hudTimer = 0;
          applyTodUI();
          const zone = WORLD_GEN.getZoneName(PLAYER.state.x, PLAYER.state.y);
          document.getElementById('hud-zone-label').textContent = zone;
          if (zone !== lastZone) {
            lastZone = zone;
            showZoneToast(zone);
          }
        }
      } else {
        PLAYER.updateBlink(dt);
        PLAYER.state.animTimer += dt * 1.8;
      }

      {   // v0.38: everything that pushes the wheat aside (the fields also sway on the title screen)
        const ps = PLAYER.state, bodies = [];
        if (started) {
          if (ps.mounted) bodies.push({ x: HORSE.x, y: HORSE.y, r: 20, s: 8, moving: ps.moving, loud: true, fast: ps.running });
          else {
            bodies.push({ x: ps.x, y: ps.y, r: 11, s: ps.moving ? (ps.running ? 7 : 6) : 4, moving: ps.moving, loud: true, fast: ps.running });
            bodies.push({ x: HORSE.x, y: HORSE.y, r: 18, s: 6 });
          }
          for (const ck of CHICKENS.list) bodies.push({ x: ck.x, y: ck.y, r: 6, s: 3 });
          if (DOG.state.placed) bodies.push({ x: DOG.state.x, y: DOG.state.y, r: 8, s: 3 });   // v0.187: the wheat bends for the dog too
        }
        WHEAT.update(dt, time, bodies);
      }
      PARTICLES.update(dt, time);
      PATHS.update(dt);   // v0.197
      RENDERER.updateCamera(dt, !started, time);

      const waterProx = WORLD_GEN.getWaterProximity(PLAYER.state.x, PLAYER.state.y);
      AUDIO.updateAmbience(time, started ? waterProx * FOREST_LAKE.hush(PLAYER.state.x, PLAYER.state.y) : 0.32);   // v0.104: a lake does not babble like a river
      WEATHER.update(dt);             // v0.124: clouds, rain, wet ground
      AMBIENCE.update(dt, started);   // v0.110: the recorded sounds of the world, by place, hour and weather

      const tod = WEATHER.adjust(CLOCK.lighting());   // v0.29: light follows the farm clock (v0.124: and the clouds)
      RENDERER.render(time, lightOn ? tod : Object.assign({}, tod, { lantern: 0 }), started && minimapOpen);

      requestAnimationFrame(frame);
    }

    function boot() {
      PIXEL_ATLAS.init();
      WHEAT.build();     // v0.37
      WORLD_GEN.generate();
      CHICKENS.init();   // v0.25: after the world (colliders) exists
      loadedSave = readSave();
      applySave(loadedSave);   // v0.29: clock, farmer, horse, chickens, zoom
      PARTICLES.init();
      RENDERER.setZoomIndex(zoomIndex);
      INPUT.init(onKeyShortcut);
      PLOW.init();   // v0.39
      ERASE.init();  // v0.42
      PATHS.init();  // v0.197
      bindUI();
      ACTIONS.init();   // v0.66
      HOUSE.init();   // v0.146
      if (loadedSave && loadedSave.player && loadedSave.player.mounted) {
        // he was riding when the game closed: back in the saddle (the horse is where it was saved)
        PLAYER.state.x = HORSE.x; PLAYER.state.y = HORSE.y + 2;
        RIDE.remount();
      }
      document.addEventListener('visibilitychange', () => { if (document.hidden && started) saveGame(); });
      window.addEventListener('pagehide', () => { if (started) saveGame(); });
      LATER.add(() => WATER.start());
      requestAnimationFrame((ts) => { frame(ts); LATER.go(); });
      window.PF_UP = 1;
      if (window.PF_ENTER) enterFarm();   // v0.67: ENTER was tapped while the farm was still loading
    }

    return { boot, started: () => started, showToast: showZoneToast, save: saveGame };
  })();

  /* v0.123: AUTUMN TEST (temporary, the user's choice: try autumn on ONE tree before deciding whether autumn needs new pictures).
     The old oak nearest the farmhouse gets an autumn crown made by code from its own picture: only the leaf pixels change (found like
     WIND finds them: green / yellow-green), each takes an autumn colour by its own brightness (the shading and the light stay exactly as
     drawn), and the colours drift slowly across the crown between russet red, burnt orange and gold, like a real tree turning; the trunk
     and the outline are untouched. Under it the ground gets a carpet of fallen leaves. WIND still moves its leaves (s._leafL). */
  const AUTUMN_TEST = (() => {
    const RAMPS = [   // dark -> light
      [[52, 20, 20], [96, 30, 24], [146, 44, 28], [186, 66, 34], [216, 104, 52], [236, 150, 90]],      // russet red
      [[58, 28, 18], [108, 46, 20], [164, 78, 26], [208, 118, 38], [234, 162, 62], [246, 206, 118]],   // burnt orange
      [[66, 44, 18], [118, 82, 22], [172, 128, 30], [214, 170, 46], [238, 204, 84], [248, 230, 146]]   // gold
    ];
    const lerp = (a, b, t) => a + (b - a) * t;
    function ramp(R, t) { const x = Math.max(0, Math.min(0.9999, t)) * (R.length - 1), i = Math.floor(x), f = x - i; return [0, 1, 2].map(c => lerp(R[i][c], R[i + 1][c], f)); }
    function noise(seed) {   // smooth value noise 0..1
      const h = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453; return n - Math.floor(n); };
      return (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
        return lerp(lerp(h(xi, yi), h(xi + 1, yi), u), lerp(h(xi, yi + 1), h(xi + 1, yi + 1), u), v); };
    }
    function recolor(src) {
      const w = src.width, h = src.height, c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(src, 0, 0);
      const im = g.getImageData(0, 0, w, h), d = im.data, leaf = new Uint8Array(w * h), lum = new Float32Array(w * h), vs = [];
      for (let i = 0; i < w * h; i++) {
        const r = d[i * 4], gg = d[i * 4 + 1], b = d[i * 4 + 2]; if (d[i * 4 + 3] < 128) continue;
        const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b); if (mx < 34 || mx - mn < 14 || (mx > 140 && (mx - mn) / mx < 0.36)) continue;
        let hu = mx === r ? ((gg - b) / (mx - mn)) * 60 : mx === gg ? (2 + (b - r) / (mx - mn)) * 60 : (4 + (r - gg) / (mx - mn)) * 60; if (hu < 0) hu += 360;
        if (hu > 46 && hu < 200) { leaf[i] = 1; lum[i] = 0.3 * r + 0.59 * gg + 0.11 * b; vs.push(lum[i]); }
      }
      vs.sort((a, b) => a - b); const lo = vs[Math.floor(vs.length * 0.02)] || 0, hi = vs[Math.floor(vs.length * 0.98)] || 255;
      const n1 = noise(3.1), n2 = noise(8.7);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x; if (!leaf[i]) continue;
        const t = Math.pow(Math.max(0, Math.min(1, (lum[i] - lo) / Math.max(1, hi - lo))), 0.95);
        const m = Math.max(0, Math.min(1, n1(x / 26, y / 22) * 0.8 + n2(x / 9, y / 9) * 0.35 - 0.08)) * 2;   // 0 red .. 1 orange .. 2 gold
        const a = ramp(RAMPS[Math.min(1, Math.floor(m))], t), b = ramp(RAMPS[Math.min(2, Math.floor(m) + 1)], t), f = m - Math.floor(m);
        d[i * 4] = Math.round(lerp(a[0], b[0], f)); d[i * 4 + 1] = Math.round(lerp(a[1], b[1], f)); d[i * 4 + 2] = Math.round(lerp(a[2], b[2], f));
      }
      g.putImageData(im, 0, 0); c._ax = src._ax; c._ay = src._ay; c._leafL = leaf;
      return c;
    }
    function carpet(cx, cy, w) {   // fallen leaves on the ground under the crown (painted into the ground picture: always under everything)
      const T = WORLD_GEN.getTerrainCanvas(); if (!T) return;
      const g = T.getContext('2d'), rx = w * 0.44, ry = 26; let seed = 11;
      const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      const dull = (c, k) => { const m = (c[0] + c[1] + c[2]) / 3; return c.map(v => Math.round(v + (m - v) * k)); };
      const put = (x, y, col, wd, ht) => { g.fillStyle = `rgb(${col.join(',')})`; g.fillRect(Math.round(x), Math.round(y), wd, ht); };
      // leaves lie in drifts: denser near the trunk and where the crown drips, a few strays further out
      for (let k = 0; k < 46; k++) {
        const a = rnd() * Math.PI * 2, r = Math.pow(rnd(), 0.75), x0 = cx + 4 + Math.cos(a) * r * rx, y0 = cy - 4 + Math.sin(a) * r * ry;
        const n = Math.round((14 + rnd() * 16) * (1.15 - r * 0.6)), spread = 4 + rnd() * 6, R = RAMPS[Math.floor(rnd() * 3)];
        for (let j = 0; j < n; j++) {
          const x = x0 + (rnd() - 0.5) * spread * 2, y = y0 + (rnd() - 0.5) * spread;
          const col = rnd() < 0.12 ? [124, 80, 42] : dull(ramp(R, 0.45 + rnd() * 0.42).map(Math.round), 0.1);
          const f = rnd();
          if (f < 0.45) { put(x, y, col, 2, 1); }                                                  // a leaf lying flat
          else if (f < 0.7) { put(x, y, col, 1, 2); }
          else if (f < 0.9) { put(x, y, col, 2, 2); put(x + 1, y + 1, dull(col.map(v => v * 0.72 | 0), 0), 1, 1); }   // a curled one, its shaded side
          else { put(x, y, col, 1, 1); }
        }
      }
      for (let k = 0; k < 70; k++) {   // strays carried by the wind
        const a = rnd() * Math.PI * 2, r = 0.7 + rnd() * 0.6, x = cx + Math.cos(a) * r * rx, y = cy - 4 + Math.sin(a) * r * ry * 1.2;
        put(x, y, dull(ramp(RAMPS[Math.floor(rnd() * 3)], 0.5 + rnd() * 0.4).map(Math.round), 0.1), rnd() < 0.5 ? 2 : 1, 1);
      }
    }
    let done = false;
    const tick = setInterval(() => {
      if (done) return clearInterval(tick);
      const SP = PIXEL_ATLAS.sprites, src = SP.fl_oak_try1, props = WORLD_GEN.getProps && WORLD_GEN.getProps();
      if (!src || !props || !props.length || !WORLD_GEN.getTerrainCanvas()) return;
      const oaks = props.filter(p => p.type === 'tree' && p.spriteKey === 'fl_oak_try1'); if (!oaks.length) { done = true; return; }
      const t = oaks.reduce((a, b) => Math.hypot(a.cx - 470, a.cy - 430) < Math.hypot(b.cx - 470, b.cy - 430) ? a : b);
      SP.fl_oak_try1_autumn = recolor(src); t.spriteKey = 'fl_oak_try1_autumn'; carpet(t.cx, t.cy, t.w);
      done = true; window.AUTUMN_AT = [t.cx, t.cy];
    }, 400);
    return { recolor };
  })();

  /* v0.118: GUARD - on a phone the browser may throw away the game's drawn pictures (the ground, the sprites, the portrait) to free
     graphics memory, mostly while the game is in the background or memory is short; they come back blank: a flat green world, no
     farmer, only the water and the particles (drawn fresh every frame). The game cannot redraw them in place, so the guard looks at one
     pixel of the ground when the game comes back to the screen, when the canvas says it was restored, and every 20 s; if the ground is
     gone it saves and reloads the farm, straight back in (no title screen), where it was. */
  const GUARD = (() => {
    let busy = false;
    function lost() {
      const c = WORLD_GEN.getTerrainCanvas(); if (!c) return false;
      try { const g = c.getContext('2d'); if (g.isContextLost && g.isContextLost()) return true; return g.getImageData(c.width >> 1, c.height >> 1, 1, 1).data[3] === 0; }
      catch (e) { return false; }
    }
    function check() {
      if (busy || document.hidden || !GAME.started() || !lost()) return false;
      busy = true;
      try { GAME.save(); } catch (e) {}
      try { sessionStorage.setItem('pf_back', '1'); } catch (e) {}
      location.reload();
      return true;
    }
    document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(check, 400); });
    window.addEventListener('pageshow', () => setTimeout(check, 400));
    const cv = document.getElementById('game-canvas');
    if (cv) cv.addEventListener('contextrestored', () => setTimeout(check, 200));
    setInterval(check, 20000);
    return { check, lost };
  })();

  // v0.67: start as soon as the code is here (it used to wait for the page's 'load' event: every picture and the fonts)
  const startGame = () => {
    try {
      GAME.boot();
    } catch (err) {
      console.error('Pixel Farm boot error:', err);
    }
  };
  if (PF) PF.ready.then(startGame, (e) => PF.failed(e)); else startGame();
  