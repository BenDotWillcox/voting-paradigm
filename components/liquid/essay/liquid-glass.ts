// A strand joins two round reservoirs. Coordinates are in the cover's
// 1000 × 700 drawing space. On a phone the drawing turns a quarter turn.
type Drop = readonly [x: number, y: number, radius: number];
type Strand = readonly [from: number, to: number, thickness: number];

export const drops: Drop[] = [
  [-40, 46, 95], [86, 161, 56], [217, 86, 32], [327, -27, 52],
  [269, 157, 10], [149, 5, 17], [21, 351, 28], [112, 472, 76],
  [-53, 565, 65], [195, 598, 33], [314, 643, 22], [385, 731, 61],
  [32, 714, 64], [186, 387, 10], [63, 588, 15],
  [608, -53, 76], [696, 82, 39], [836, 155, 81], [941, -8, 65],
  [976, 253, 35], [899, 347, 26], [1015, 448, 92], [844, 526, 43],
  [886, 711, 64], [711, 600, 25], [633, 714, 35], [961, 593, 18],
  [757, 8, 14], [786, 254, 12],
];

export const strands: Strand[] = [
  [0, 1, 21], [3, 2, 7], [2, 1, 10], [4, 2, 2], [5, 1, 3],
  [1, 6, 8], [6, 7, 12], [8, 7, 21], [9, 7, 8], [10, 9, 4],
  [11, 10, 6], [12, 9, 9], [13, 7, 2], [14, 7, 3],
  [15, 16, 8], [16, 17, 11], [18, 17, 18], [19, 17, 9], [20, 19, 4],
  [20, 21, 12], [22, 21, 15], [23, 22, 9], [24, 22, 6], [25, 24, 4],
  [26, 21, 5], [27, 17, 4], [28, 17, 3],
];

const vertex = `#version 300 es
void main() {
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(2. * corner - 1., 0., 1.);
}`;

// Each strand is a height field: the squared height of two spheres
// and a narrow cylinder. Smooth unions round their junctions like a
// meniscus. Screen derivatives give a surface normal without ray marching.
const fragment = `#version 300 es
precision highp float;
uniform vec2 size;
uniform float time;
uniform bool portrait;
uniform bool dark;
uniform vec4 pairs[${strands.length * 2}];
out vec4 color;

float joinSurface(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.) / k;
  return max(a, b) + h * h * k * .25;
}

float strand(vec2 p, vec4 a, vec4 b) {
  vec2 d = b.xy - a.xy;
  vec2 pa = p - a.xy;
  vec2 pb = p - b.xy;
  float s = clamp(dot(pa, d) / dot(d, d), 0., 1.);
  vec2 radial = pa - s * d;

  // A pulse leaves the small end, stretches and slips into its neighbour.
  float pulse = (s - a.w) * length(d);
  float r = b.w + 10. * exp(-.003 * pulse * pulse);
  float neck = r*r - dot(radial, radial);
  float ra = a.z*a.z;
  float rb = b.z*b.z;
  // Make the surface meet the slender neck tangentially. Without the
  // radius correction, multiple joins pull the larger beads into stars.
  float factor = min(5., mix(a.z, b.z, s) / r);
  float z = joinSurface(neck * factor, ra-dot(pa,pa), ra * .49);
  return joinSurface(z, rb-dot(pb,pb), rb * .49);
}

float band(float x, float offset, float width) {
  float v = (x - offset)/width;
  return exp(-v*v);
}

// Curved reflections of a softbox, dark flags and the four paper colours.
vec3 pearl(vec3 n, vec2 p) {
  vec3 ink = dark ? vec3(.020,.039,.137) : vec3(.051,.063,.267);
  vec3 ice = dark ? vec3(.220,.596,.694) : vec3(.710,.890,.929);
  vec3 sand = dark ? vec3(.580,.431,.561) : vec3(.875,.816,.765);
  vec3 haze = dark ? vec3(.467,.471,.667) : vec3(.812,.796,.843);
  vec3 sky = dark ? vec3(.149,.286,.475) : vec3(.816,.863,.945);
  vec3 ray = reflect(vec3(0.,0.,-1.), n);
  float y = ray.y + .20*sin(ray.x*3. + p.y*.009 + time*.31)
                + .17*sin(p.x*.013 - time*.25);
  float x = ray.x + .20*cos(ray.y*3. + time*.23 + p.x*.01);
  float facing = n.z;
  float edge = pow(1.-facing, 2.);
  vec3 tint = mix(ice, sand, smoothstep(-.4,.8,sin(p.x*.012 + p.y*.008)));
  vec3 surface = mix(sky, tint, smoothstep(-1.1,.22, ray.x - .2*y));
  surface = mix(surface, haze, .42*band(x,.31,.32));
  surface = mix(surface, vec3(1.), (dark ? .29 : .64)*band(y,-.24,.34));
  surface = mix(surface, ice*vec3(.52,.85,.98), .63*band(y,.5,.35));
  surface = mix(surface, ink, .76*band(y,.87,.19));
  surface = mix(surface, ink, .92*band(x,-.92,.12));
  surface = mix(surface, ink, .65*band(x,.96,.07));
  surface = mix(surface, vec3(1.), .87*band(y,.48,.059));
  surface = mix(surface, vec3(1.), .8*band(x,-.69,.035));
  surface = mix(surface, vec3(1.), (dark ? .45 : .78)*band(y,-.82,.16));
  surface += vec3(.32)*band(x,.16,.042)*band(y,-.39,.6);
  surface = mix(surface, ink, .7*edge);
  surface += band(facing,.24,.10)*vec3(.45,.59,.62);
  surface += band(facing,.47,.065)*vec3(.12,.16,.17);
  return surface;
}

void main() {
  vec2 uv = vec2(gl_FragCoord.x / size.x, 1. - gl_FragCoord.y / size.y);
  vec2 dim = size;
  if (portrait) {
    uv = vec2(uv.y, 1. - uv.x);
    dim = size.yx;
  }
  vec2 extent = dim * 1000. / dim.x;
  vec2 p = uv * extent;
  float unit = 1000./dim.x;

  // Bend the whole field continuously so the strands move with the drops.
  p += vec2(8.*sin(p.y*.019 + time*.43) + 3.*cos(p.x*.024 - time*.38),
            8.*cos(p.x*.018 - time*.33) + 3.*sin(p.y*.024 + time*.5));

  // The independent left and right branches never cross the centre.
  if (abs(uv.x-.5) < .20 && abs(uv.y-.5) < .29) discard;
  float field = -1.e5;
  const int divide = ${strands.findIndex(([a]) => drops[a][0] > 500)};
  int start = uv.x < .5 ? 0 : divide;
  int end = uv.x < .5 ? divide : ${strands.length};
  for (int i = start; i < end; i++) {
    vec4 a = pairs[i*2], b = pairs[i*2+1];
    vec2 outside = max(min(a.xy,b.xy)-p,p-max(a.xy,b.xy));
    if (max(outside.x,outside.y) > max(a.z,b.z)+24.) continue;
    float f = strand(p, a, b);
    field = joinSurface(field, f, 80.);
  }
  // Clamp the empty space before differentiating. Otherwise a skipped
  // strand can look like an edge along its bounding rectangle.
  field = max(-720.,field);
  vec2 slope = vec2(dFdx(field), dFdy(field));
  float aa = max(1.,length(slope));
  float alpha = smoothstep(-.5*aa,.5*aa,field);
  if (alpha == 0.) discard;
  vec3 normal = normalize(vec3(-slope.x, slope.y, 2.*unit*sqrt(max(.01,field))));
  vec3 rgb = pearl(normal,p);
  float grain = fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
  color = vec4(rgb + (grain-.5)*.035, alpha);
}`;

export function createGlass(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2", {
    antialias: false,
    depth: false,
    premultipliedAlpha: false,
    preserveDrawingBuffer: true,
  });
  const program = gl?.createProgram();
  if (!gl || !program) return null;
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  gl.useProgram(program);
  const size = gl.getUniformLocation(program, "size");
  const time = gl.getUniformLocation(program, "time");
  const portrait = gl.getUniformLocation(program, "portrait");
  const dark = gl.getUniformLocation(program, "dark");
  const pairs = gl.getUniformLocation(program, "pairs");
  const points = new Float32Array(strands.length * 8);

  const draw = (seconds: number, darkMode: boolean) => {
    const { width, height } = canvas;
    const rotate = canvas.clientWidth <= 688;
    const aspect = rotate ? width / height : height / width;
    const scale = Math.min(1, aspect / .7);
    const narrow = canvas.clientWidth < 1024;
    const bank = rotate ? Math.min(.7, 470 / canvas.clientHeight) : 1;
    const positions = drops.map(([x, y, r], i) => {
      const phase = seconds * .43 + i * 5;
      // The two banks unfurl from the top in succession, then settle.
      const delay = Math.max(0, y / 1100 + (x > 500 ? .24 : 0));
      const t = Math.min(1, Math.max(0, (seconds - delay) / 2));
      const unfurl = (1 - t) ** 3 * Math.cos(t * Math.PI * 2);
      const dist = Math.min(x, 1000 - x) * bank;
      // Pull the middle of each bank outwards on narrower displays.
      const inset = (rotate ? 79 : narrow ? 87 : 36) *
        Math.sin(y / 700 * Math.PI) ** 2;
      const anchor = dist - inset - unfurl * (dist * .46 + 16);
      return [
        (x < 500 ? anchor : 1000 - anchor) + 9 * Math.sin(phase),
        (rotate && x > 500 ? y + (y < 350 ? -18 : 18) : y) * aspect / .7 + 8 * Math.cos(phase * .72),
        r * scale * (1 + .05 * Math.cos(phase) - .35 * unfurl),
      ];
    });
    strands.forEach(([from, to, radius], i) => {
      const phase = (seconds * (.12 + i % 4 * .02) + i * .618) % 1;
      points.set(positions[from], i * 8);
      points[i * 8 + 3] = phase * phase * (3 - 2 * phase);
      points.set(positions[to], i * 8 + 4);
      points[i * 8 + 7] = radius * scale;
    });

    gl.viewport(0, 0, width, height);
    gl.uniform2f(size, width, height);
    gl.uniform1f(time, seconds);
    gl.uniform1i(portrait, Number(rotate));
    gl.uniform1i(dark, Number(darkMode));
    gl.uniform4fv(pairs, points);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  return { draw, dispose: () => gl.deleteProgram(program) };
}
