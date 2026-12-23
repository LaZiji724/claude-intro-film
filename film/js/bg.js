// WebGL 背景：暗场是缓慢流动的暖色极光，亮场是带纤维感的纸。
// 转场（圆形开合、自下而上的擦除）也在着色器里完成，边缘带一圈陶土色的光。
import { W, H } from './core.js';

const VS = `#version 300 es
in vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }`;

const FS = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform float uScale, uTime;
uniform float uOutL, uInL;     // 形状外 / 内的明暗：0 暗场，1 亮场
uniform int uShape;            // 0 无，1 圆，2 水平分界线（擦除）
uniform vec3 uShapeP;          // 圆：(cx, cy, r)；分界线：(y, 0, 0)
uniform vec2 uEdge;            // 边缘光：(强度, 宽度 px)
uniform float uEdgeK;          // 边缘光的硬度：2 柔和，越大越像一条实色光带
uniform float uAurora;         // 极光强度
uniform vec4 uGlow;            // 光晕：(x, y, 半径, 强度)
out vec4 outColor;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = m * p; a *= 0.5; }
  return v;
}

vec3 darkLook(vec2 p) {
  vec2 uv = p / 1080.0;
  float t = uTime * 0.05;
  vec2 q = vec2(fbm(uv * 1.3 + vec2(0.0, t)), fbm(uv * 1.3 + vec2(5.2, 1.3) - t));
  vec2 r = vec2(fbm(uv * 1.3 + 3.2 * q + vec2(1.7, 9.2) + t * 1.4), fbm(uv * 1.3 + 3.2 * q + vec2(8.3, 2.8) - t));
  float f = fbm(uv * 1.3 + 2.8 * r);
  vec3 col = vec3(0.052, 0.049, 0.045);
  float horizon = smoothstep(0.1, 1.15, uv.y);
  float a = uAurora * (0.25 + 0.75 * horizon);
  col = mix(col, vec3(0.26, 0.11, 0.07), clamp(f * f * 1.9, 0.0, 1.0) * a);
  col = mix(col, vec3(0.80, 0.42, 0.29), clamp(pow(f, 3.2) * length(q) * 1.5, 0.0, 1.0) * a * 0.75);
  float d = length(p - uGlow.xy) / max(uGlow.z, 1.0);
  col += vec3(0.80, 0.38, 0.24) * uGlow.w * exp(-d * d * 1.4);
  col += vec3(1.0, 0.84, 0.72) * uGlow.w * 0.35 * exp(-d * d * 9.0);
  return col;
}

vec3 lightLook(vec2 p) {
  vec2 uv = p / 1080.0;
  vec3 col = vec3(0.957, 0.945, 0.918);
  col += (fbm(uv * vec2(22.0, 6.0)) - 0.5) * 0.014;
  col += (fbm(uv * 2.4 + 3.1) - 0.5) * 0.022;
  vec2 c = p / vec2(1920.0, 1080.0) - 0.5;
  col *= 1.0 - dot(c, c) * 0.12;
  float d = length(p - uGlow.xy) / max(uGlow.z, 1.0);
  col = mix(col, vec3(0.99, 0.87, 0.80), uGlow.w * 0.45 * exp(-d * d * 1.4));
  return col;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uScale;
  float inside = 0.0, dist = 1e6;
  if (uShape == 1) {
    float d = length(p - uShapeP.xy) - uShapeP.z;
    inside = 1.0 - smoothstep(-0.8, 0.8, d);
    dist = abs(d);
  } else if (uShape == 2) {
    float d = uShapeP.x - p.y;
    inside = 1.0 - smoothstep(-0.8, 0.8, d);
    dist = abs(d);
  }
  float L = mix(uOutL, uInL, inside);
  vec3 col = L <= 0.001 ? darkLook(p) : L >= 0.999 ? lightLook(p) : mix(darkLook(p), lightLook(p), L);
  if (uEdge.x > 0.0) {
    float e = exp(-pow(dist / uEdge.y, uEdgeK));
    col = mix(col, vec3(0.851, 0.467, 0.341), clamp(e * uEdge.x, 0.0, 1.0));
  }
  col += (hash(gl_FragCoord.xy + fract(uTime * 7.31)) - 0.5) / 255.0;
  outColor = vec4(col, 1.0);
}`;

export function createBackground(canvas, dpr) {
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false, alpha: false });
  const shader = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FS));
  gl.bindAttribLocation(prog, 0, 'p');
  gl.linkProgram(prog);
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const loc = name => gl.getUniformLocation(prog, name);
  const U = Object.fromEntries(
    ['uRes', 'uScale', 'uTime', 'uOutL', 'uInL', 'uShape', 'uShapeP', 'uEdge', 'uEdgeK', 'uAurora', 'uGlow'].map(n => [n, loc(n)]),
  );

  return {
    render(u, t) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(U.uRes, canvas.width, canvas.height);
      gl.uniform1f(U.uScale, dpr);
      gl.uniform1f(U.uTime, t);
      gl.uniform1f(U.uOutL, u.outL);
      gl.uniform1f(U.uInL, u.inL);
      gl.uniform1i(U.uShape, u.shape);
      gl.uniform3f(U.uShapeP, ...u.p);
      gl.uniform2f(U.uEdge, ...u.edge);
      gl.uniform1f(U.uEdgeK, u.edgeK);
      gl.uniform1f(U.uAurora, u.aurora);
      gl.uniform4f(U.uGlow, ...u.glow);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}

export const bgDefaults = () => ({
  outL: 0, inL: 0, shape: 0, p: [0, 0, 0], edge: [0, 1], edgeK: 2, aurora: 0, glow: [960, 540, 400, 0],
});
