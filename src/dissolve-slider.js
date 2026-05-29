/*!
 * DissolveSlider v2.0 — Gravity Engine Powered
 *
 * gravity.js se liya gaya:
 *   ✅ WebGL2 context (WebGL1 nahi)
 *   ✅ FBO class (FrameBuffer Object — offscreen rendering)
 *   ✅ Single GL context (pehle 2 tha, ab 1)
 *   ✅ WebGL utility class (compileShader, bindTex, etc.)
 *   ✅ LINEAR_MIPMAP_LINEAR texture filtering (mipmapping)
 *   ✅ Engine class (deltaTime-based RAF loop)
 *   ✅ EXT_color_buffer_float extension
 *
 * Original dissolve-slider.js se liya gaya:
 *   ✅ fbm noise dissolve effect
 *   ✅ Sobel edge glow
 *   ✅ Sparkle effect
 *   ✅ Radial dissolve pattern
 *   ✅ ScrollHandler
 *   ✅ Same public API (next, prev, goTo, pause, resume, destroy, setProgress)
 *
 * V1 se improvements:
 *   ❌ 2 canvases → ✅ 1 canvas
 *   ❌ 2 WebGL contexts → ✅ 1 WebGL2 context
 *   ❌ 2 draw calls per frame → ✅ 1 composite draw call
 *   ❌ 2x texture memory → ✅ 1x (ek hi context)
 *   ❌ gl.LINEAR only → ✅ gl.LINEAR_MIPMAP_LINEAR (sharper textures)
 *   ❌ Dual separate shaders → ✅ Single composite shader
 *   ❌ WebGL1 → ✅ WebGL2 (future modules ke liye ready)
 *
 * Usage (same as v1):
 *   const slider = new DissolveSlider({
 *     container: '.hero',
 *     images: ['a.jpg', 'b.jpg', 'c.jpg'],
 *     autoSlider: true,
 *     slideInterval: 4000,
 *     slideDuration: 1.4,
 *     edgeIntensity: 0.5,
 *     dpr: 1,
 *     maxFps: 60,
 *     onSlideChange: (i) => console.log('Slide:', i),
 *   });
 */

(function(global) {
  'use strict';

  // ═══════════════════════════════════════════════════════════════════════════
  // WebGL Utility Class — copied from gravity.js (lines 6-108)
  // ═══════════════════════════════════════════════════════════════════════════
  class WebGL {
    static compileShader(gl, src, type) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        const msg = gl.getShaderInfoLog(s);
        gl.deleteShader(s);
        throw new Error(msg ? msg.substring(0, 300) : 'Shader compile failed');
      }
      return s;
    }

    static createProgram(gl, vert, frag) {
      const p = gl.createProgram();
      gl.attachShader(p, this.compileShader(gl, vert, gl.VERTEX_SHADER));
      gl.attachShader(p, this.compileShader(gl, frag, gl.FRAGMENT_SHADER));
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(p) || 'Link failed');
      }
      return p;
    }

    static makeQuad(gl) {
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
        -1, -1, 0,  0, 0,
         1, -1, 0,  1, 0,
        -1,  1, 0,  0, 1,
         1,  1, 0,  1, 1
      ]), gl.STATIC_DRAW);
      return b;
    }

    static bindQuad(gl, buf, prog) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      const p = gl.getAttribLocation(prog, 'aVertexPosition');
      const u = gl.getAttribLocation(prog, 'aTextureCoord');
      if (p >= 0) { gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 3, gl.FLOAT, false, 20, 0); }
      if (u >= 0) { gl.enableVertexAttribArray(u); gl.vertexAttribPointer(u, 2, gl.FLOAT, false, 20, 12); }
    }

    // gravity.js se: identity matrices se uniform set karna
    static setMats(gl, prog) {
      const ID4 = new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);
      ['uMVMatrix', 'uPMatrix', 'uTextureMatrix'].forEach(n => {
        const l = gl.getUniformLocation(prog, n);
        if (l !== null) gl.uniformMatrix4fv(l, false, ID4);
      });
    }

    // gravity.js se: null-safe uniform setters
    static u1f(gl, p, n, v) { const l = gl.getUniformLocation(p, n); if (l !== null) gl.uniform1f(l, v); }
    static u1i(gl, p, n, v) { const l = gl.getUniformLocation(p, n); if (l !== null) gl.uniform1i(l, v); }
    static u2f(gl, p, n, x, y) { const l = gl.getUniformLocation(p, n); if (l !== null) gl.uniform2f(l, x, y); }

    static bindTex(gl, prog, unit, tex, name) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      this.u1i(gl, prog, name, unit);
    }

    static draw(gl, quad, prog) {
      this.bindQuad(gl, quad, prog);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    // gravity.js se: mipmapping ke saath texture upload (IMPROVEMENT over v1)
    // V1 mein sirf gl.LINEAR tha — ye pixelation cause karta tha resize pe
    static uploadTexture(gl, img) {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      // ← gravity.js ki line 676-677 se: LINEAR_MIPMAP_LINEAR
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return tex;
    }

    // 1x1 black texture — fallback jab image load na ho
    static makeBlack(gl) {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0,0,0,255]));
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      return t;
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // FBO Class — copied from gravity.js (lines 112-143)
  // WebGL2-only: RGBA8 / RGBA16F internal format
  // ═══════════════════════════════════════════════════════════════════════════
  class FBO {
    constructor(gl, w, h, hf = false) {
      this.gl = gl; this.w = w; this.h = h; this.hf = hf;
      this.tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      // WebGL2: RGBA16F (float) ya RGBA8 (standard)
      gl.texImage2D(gl.TEXTURE_2D, 0, hf ? gl.RGBA16F : gl.RGBA8, w, h, 0,
        gl.RGBA, hf ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    resize(w, h) {
      if (this.w === w && this.h === h) return;
      this.w = w; this.h = h;
      const gl = this.gl;
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, this.hf ? gl.RGBA16F : gl.RGBA8, w, h, 0,
        gl.RGBA, this.hf ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // Engine — gravity.js se simplified (layers system hata diya, direct render)
  // RAF loop, deltaTime calculation, FPS counter — sab gravity se
  // ═══════════════════════════════════════════════════════════════════════════
  class Engine {
    constructor(canvas, options = {}) {
      this.canvas  = canvas;
      this.options = options;

      // gravity.js line 167: WebGL2 context, antialias off
      const gl = canvas.getContext('webgl2', { antialias: false });
      if (!gl) throw new Error('[DissolveSlider] WebGL2 not supported. Browser upgrade karo.');

      // gravity.js line 170-171: float texture extensions
      gl.getExtension('EXT_color_buffer_float');
      gl.getExtension('OES_texture_float_linear');
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);

      this.gl   = gl;
      this.quad = WebGL.makeQuad(gl);
      this.time = 0;
      this.raf  = null;
      this.lastFrameTs = 0;
      this._fps = { n: 0, last: 0, value: 0 };
    }

    // gravity.js Engine.run se inspired — deltaTime ke saath proper RAF
    run(updateFn) {
      if (this.raf) cancelAnimationFrame(this.raf);
      const maxFps = this.options.fps || 0;
      const interval = maxFps > 0 ? 1000 / maxFps : 0;

      const tick = (ts) => {
        this.raf = requestAnimationFrame(tick);

        // FPS cap (gravity.js style)
        if (interval > 0 && this.lastFrameTs) {
          if (ts - this.lastFrameTs < interval) return;
        }

        // gravity.js line 285-287: deltaTime clamped (first frame spike avoid)
        const deltaTime = this.lastFrameTs
          ? Math.min((ts - this.lastFrameTs) / 1000, 0.1)
          : 0.016;

        this.time = ts / 1000;

        // FPS counter (gravity.js line 292-298)
        this._fps.n++;
        if (ts - this._fps.last >= 1000) {
          this._fps.value = Math.round(this._fps.n * 1000 / (ts - this._fps.last));
          this._fps.n     = 0;
          this._fps.last  = ts;
          if (this.onFPSUpdate) this.onFPSUpdate(this._fps.value);
        }

        updateFn(this.time, deltaTime);
        this.lastFrameTs = ts;
      };
      this.raf = requestAnimationFrame(tick);
    }

    stop() {
      if (this.raf) { cancelAnimationFrame(this.raf); this.raf = null; }
    }

    // gravity.js Engine.resize se — canvas size + viewport sync
    resize(w, h) {
      this.canvas.width  = w;
      this.canvas.height = h;
      this.gl.viewport(0, 0, w, h);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // Shaders
  //
  // VERTEX: same as v1 (unchanged)
  //
  // FRAGMENT: SINGLE COMPOSITE SHADER (v1 mein 2 alag shaders the)
  //   - FRAG_DISSOLVE + FRAG_REVEAL → ab dono ek hi pass mein
  //   - uTexCurrent  = current image
  //   - uTexNext     = next image
  //   - Dono textures ek hi draw call mein blend ho jaate hain
  //   - FBO intermediate rendering ki zaroorat bhi nahi, direct to screen
  // ═══════════════════════════════════════════════════════════════════════════
  const VERT = `
    attribute vec3 aVertexPosition;
    attribute vec2 aTextureCoord;
    uniform mat4 uMVMatrix;
    uniform mat4 uPMatrix;
    uniform mat4 uTextureMatrix;
    varying vec2 vUv;
    void main() {
      vUv        = aTextureCoord;
      gl_Position = uPMatrix * uMVMatrix * vec4(aVertexPosition, 1.0);
    }
  `;

  const FRAG_COMPOSITE = `
    precision highp float;

    uniform sampler2D uTexCurrent;   // current image (dissolve out hoga)
    uniform sampler2D uTexNext;      // next image    (reveal in hoga)
    uniform vec2  uResolution;       // canvas width, height (pixels)
    uniform vec2  uCurrentRes;       // current image ka natural size
    uniform vec2  uNextRes;          // next image ka natural size
    uniform float uProgress;         // 0.0 → 1.0 transition progress
    uniform vec2  uCenter;           // dissolve center (0.5, 0.5 = center)
    uniform float uEdgeIntensity;    // edge glow strength

    varying vec2 vUv;

    // ── Cover UV: image ko container mein crop karo (object-fit: cover) ──
    // Container aur image ka aspect ratio match karne ke liye
    vec2 coverUV(vec2 uv, vec2 containerRes, vec2 imageRes) {
      float cAR = containerRes.x / containerRes.y;
      float iAR = imageRes.x / imageRes.y;
      vec2 ratio = vec2(
        min(cAR / iAR, 1.0),
        min(iAR / cAR, 1.0)
      );
      return vec2(
        uv.x * ratio.x + (1.0 - ratio.x) * 0.5,
        uv.y * ratio.y + (1.0 - ratio.y) * 0.5
      );
    }

    // ── Luminance: color → grayscale value ──
    float getLuma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

    // ── Sobel edge detection ──
    mat3 sobelX = mat3(-1.0, 0.0, 1.0, -2.0, 0.0, 2.0, -1.0, 0.0, 1.0);
    mat3 sobelY = mat3(-1.0,-2.0,-1.0,  0.0, 0.0, 0.0,  1.0, 2.0, 1.0);

    float sobelEdge(sampler2D tex, vec2 uv, vec2 ts) {
      float gx = 0.0, gy = 0.0;
      for (int i = -1; i <= 1; i++) {
        for (int j = -1; j <= 1; j++) {
          vec2  off = vec2(float(i), float(j)) * ts;
          float lum = getLuma(texture2D(tex, uv + off).rgb);
          gx += lum * sobelX[i+1][j+1];
          gy += lum * sobelY[i+1][j+1];
        }
      }
      return sqrt(gx*gx + gy*gy);
    }

    // ── Hash + Noise + FBM (fractal brownian motion) ──
    // Original dissolve-slider.js se exactly copied — visual identity preserve
    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }

    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
        f.y
      );
    }

    float fbm(vec2 p) {
      float v = 0.0, a = 0.5, fr = 1.0;
      for (int i = 0; i < 5; i++) { v += a * noise(p * fr); a *= 0.5; fr *= 2.0; }
      return v;
    }

    void main() {
      // ── Cover UVs for both images ──
      vec2 uvA = coverUV(vUv, uResolution, uCurrentRes);
      vec2 uvB = coverUV(vUv, uResolution, uNextRes);

      vec3 colorA = texture2D(uTexCurrent, uvA).rgb;
      vec3 colorB = texture2D(uTexNext,    uvB).rgb;

      // ── Radial dissolve mask (original ka exact algorithm) ──
      vec2  centered  = vUv - uCenter;
      float aspect    = uResolution.x / uResolution.y;
      centered.x     *= aspect;
      float dist      = length(centered);
      float angle     = atan(centered.y, centered.x);

      // Block + angular noise (fbm se) — dissolve ko irregular banata hai
      float noiseScale = 6.0;
      vec2  pixUv      = floor(vUv * uResolution / noiseScale) * noiseScale / uResolution;
      float bNoise     = fbm(pixUv * 100.0) * 0.15;
      float aNoise     = fbm(vec2(angle * 5.0, 0.0)) * 0.15;
      float noisyDist  = dist + bNoise + aNoise;

      float maxDist   = length(vec2(aspect * 0.5, 0.5));
      float normDist  = noisyDist / maxDist;
      float threshold = uProgress * 1.5;

      // dissolveMask: 1.0 = current image fully visible, 0.0 = dissolved
      float dissolveMask = smoothstep(threshold - 0.03, threshold, normDist);

      // ── Current image: grayscale pehle 40% mein build hota hai ──
      // Original: uGrayscale = min(1.0, p / 0.4) → pehle 40% mein gray ho jaata hai
      float grayFactor = min(1.0, uProgress / 0.4);
      colorA = mix(colorA, vec3(getLuma(colorA)), grayFactor);

      // ── Next image: dark se bright reveal (original FRAG_REVEAL ka behavior) ──
      // Original: uDarkness = 1.0 - ap, uGrayscale = 1.0 - ap, ap = min(1.0, p * 1.1)
      float revealAp = min(1.0, uProgress * 1.1);
      float grayB    = getLuma(colorB);
      colorB = mix(vec3(0.0), mix(colorB, vec3(grayB), 1.0 - revealAp), revealAp);

      // ── Sobel edge glow (current image ke edges pe) ──
      vec2  texelSize = 1.0 / uResolution;
      float edge      = sobelEdge(uTexCurrent, uvA, texelSize);
      edge = clamp(pow(edge, 0.7) * 2.0, 0.0, 1.0);

      // Edge glow brightness: progress ke saath fade out hota hai
      vec3 glow = vec3(edge * uEdgeIntensity * 2.0 * (1.0 + grayFactor * 3.0) * (1.0 - uProgress));

      // ── Sparkle effect (dissolve edge zone mein) ──
      float edgeZoneW = 0.15 * (1.0 - uProgress) + 0.02;
      float edgeZone  = smoothstep(threshold - edgeZoneW, threshold - edgeZoneW + 0.04, normDist)
                      * smoothstep(threshold + 0.02, threshold - 0.02, normDist);
      float sparkle   = hash(floor(vUv * uResolution / 4.0)) * edgeZone;
      glow += vec3(sparkle * 3.0 * (1.0 - uProgress));

      // ── Final composite — single blend ──
      // mix(next, current, mask): mask=1 → current, mask=0 → next
      vec3 finalColor = mix(colorB, colorA, dissolveMask) + glow;

      gl_FragColor = vec4(clamp(finalColor, 0.0, 1.0), 1.0);
    }
  `;

  // ═══════════════════════════════════════════════════════════════════════════
  // ScrollHandler — original se unchanged (koi issue nahi tha)
  // ═══════════════════════════════════════════════════════════════════════════
  class ScrollHandler {
    constructor(speed = 1.0, damping = 0.9) {
      this.scrollPos  = 0;
      this.velocity   = 0;
      this.speed      = speed;
      this.dampen     = damping;
      this.lastTouchY = 0;

      this._onWheel      = (e) => { this.velocity += (e.deltaY / 100) * this.speed; };
      this._onTouchStart = (e) => { this.lastTouchY = e.touches[0].clientY; };
      this._onTouchMove  = (e) => {
        const dy = this.lastTouchY - e.touches[0].clientY;
        this.velocity += (dy / 50) * this.speed;
        this.lastTouchY = e.touches[0].clientY;
      };

      window.addEventListener('wheel',      this._onWheel,      { passive: true });
      window.addEventListener('touchstart', this._onTouchStart, { passive: true });
      window.addEventListener('touchmove',  this._onTouchMove,  { passive: true });
    }

    update() {
      this.velocity  *= this.dampen;
      this.scrollPos += this.velocity;
      if (Math.abs(this.velocity) < 0.001) this.velocity = 0;
    }

    destroy() {
      window.removeEventListener('wheel',      this._onWheel);
      window.removeEventListener('touchstart', this._onTouchStart);
      window.removeEventListener('touchmove',  this._onTouchMove);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // DissolveSlider v2 — Main Class
  //
  // Public API (v1 ke saath 100% compatible, koi breaking change nahi):
  //   new DissolveSlider(options)
  //   .next()         — next slide
  //   .prev()         — previous slide
  //   .goTo(i)        — specific index pe
  //   .pause()        — auto slider rok do
  //   .resume()       — resume karo
  //   .destroy()      — cleanup
  //   .setProgress(p) — GSAP/ScrollTrigger se drive karo (0→1)
  //   .getProgress()  — current progress lo
  //   .slideIndex     — current slide (read)
  //   .transitionProgress — transition progress (read)
  // ═══════════════════════════════════════════════════════════════════════════
  class DissolveSlider {
    constructor(options = {}) {
      this.cfg = {
        container:     options.container     || 'body',
        images:        options.images        || [],
        autoSlider:    options.autoSlider    ?? true,
        slideInterval: options.slideInterval ?? 4000,
        slideDuration: options.slideDuration ?? 1.4,
        scrollBased:   options.scrollBased   ?? false,
        scrollSpeed:   options.scrollSpeed   ?? 1.0,
        pauseOnHover:  options.pauseOnHover  ?? true,
        edgeIntensity: options.edgeIntensity ?? 0.5,
        dpr:           options.dpr           ?? Math.min(window.devicePixelRatio ?? 1, 2),
        maxFps:        options.maxFps        ?? 60,
        onUpdate:      options.onUpdate      ?? null,
        onSlideChange: options.onSlideChange ?? null,
      };

      // ── Transition state ──
      this._progress      = 0;        // current transition progress (0→1)
      this._targetProg    = 0;        // lerp target
      this._curIdx        = 0;        // current image index
      this._nextIdx       = 1;        // next image index
      this._transitioning = false;
      this._paused        = false;
      this._timer         = null;
      this._isManual      = false;    // setProgress() ne control liya hai kya

      // ── Public read-only properties ──
      this.slideIndex         = 0;
      this.transitionProgress = 0;

      // ── Texture storage ──
      this._textures = [];   // WebGL texture objects
      this._texSizes = [];   // [naturalWidth, naturalHeight] per image

      this._init();
    }

    // ─────────────────────────────────────────────────────────────────────────
    _init() {
      const cfg  = this.cfg;
      const cont = typeof cfg.container === 'string'
        ? document.querySelector(cfg.container)
        : cfg.container;
      if (!cont) throw new Error('[DissolveSlider] container nahi mila: ' + cfg.container);

      this._cont = cont;
      cont.style.position = 'relative';
      cont.style.overflow = 'hidden';

      // ── Single canvas (v1 mein 2 the — ab sirf 1) ──
      const cv = document.createElement('canvas');
      cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;';
      cont.appendChild(cv);
      this._canvas = cv;

      // ── Engine init (gravity.js se) — WebGL2 context yahan banta hai ──
      const dpr = cfg.dpr;
      const W   = Math.floor((cont.clientWidth  || window.innerWidth)  * dpr);
      const H   = Math.floor((cont.clientHeight || window.innerHeight) * dpr);

      this._engine = new Engine(cv, { fps: cfg.maxFps });
      this._engine.resize(W, H);

      const gl     = this._engine.gl;
      this._gl     = gl;
      this._quad   = this._engine.quad;
      this._W      = W;
      this._H      = H;

      // ── Black fallback ──
      this._black = WebGL.makeBlack(gl);

      // ── Composite shader compile ──
      try {
        this._prog = WebGL.createProgram(gl, VERT, FRAG_COMPOSITE);
      } catch (e) {
        console.error('[DissolveSlider] Shader compile error:', e.message);
        return;
      }

      // ── Textures load karo, phir render loop shuru ──
      this._loadTextures(cfg.images, () => {
        this._engine.run((time, dt) => this._update(time, dt));
        if (cfg.autoSlider)  this._startTimer();
        if (cfg.scrollBased) this._scroller = new ScrollHandler(cfg.scrollSpeed);
      });

      // ── Resize event ──
      this._onResize = () => this._resize();
      window.addEventListener('resize', this._onResize);

      // ── Pause on hover ──
      if (cfg.pauseOnHover) {
        cont.addEventListener('mouseenter', () => { this._paused = true; });
        cont.addEventListener('mouseleave', () => { this._paused = false; });
      }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Texture loading — gravity ke WebGL.uploadTexture use karta hai
    // V1 improvement: mipmapping, aur ek hi context mein load (2x memory saving)
    // ─────────────────────────────────────────────────────────────────────────
    _loadTextures(images, onDone) {
      const gl    = this._gl;
      const total = images.length;
      let   loaded = 0;

      this._textures = new Array(total).fill(null);
      this._texSizes = images.map(() => [1, 1]);

      if (total === 0) { setTimeout(onDone, 0); return; }

      images.forEach((src, i) => {
        const img    = new Image();
        img.crossOrigin = 'anonymous';

        img.onload = () => {
          // gravity.js WebGL.uploadTexture: LINEAR_MIPMAP_LINEAR filtering
          this._textures[i] = WebGL.uploadTexture(gl, img);
          this._texSizes[i] = [img.naturalWidth, img.naturalHeight];
          if (++loaded === total) setTimeout(onDone, 50);
        };

        img.onerror = () => {
          console.warn('[DissolveSlider] Image load fail:', src);
          this._textures[i] = this._black;
          this._texSizes[i] = [1, 1];
          if (++loaded === total) setTimeout(onDone, 50);
        };

        img.src = src;
      });
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Auto-slide timer
    // ─────────────────────────────────────────────────────────────────────────
    _startTimer() {
      this._timer = setInterval(() => {
        if (!this._paused && !this._transitioning) this._triggerNext();
      }, this.cfg.slideInterval);
    }

    _triggerNext() {
      if (this._transitioning) return;
      this._transitioning = true;
      this._nextIdx       = (this._curIdx + 1) % this._textures.length;
      this._progress      = 0;
      this._targetProg    = 1;
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Scroll handler
    // ─────────────────────────────────────────────────────────────────────────
    _handleScroll() {
      if (!this._scroller) return;
      this._scroller.update();
      const vel = this._scroller.velocity;
      if (Math.abs(vel) > 0.01 && !this._transitioning) {
        this._transitioning = true;
        const count         = this._textures.length;
        this._nextIdx = vel > 0
          ? (this._curIdx + 1) % count
          : (this._curIdx - 1 + count) % count;
        this._progress   = 0;
        this._targetProg = 1;
      }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Main update — gravity.js ke deltaTime ke saath (fps-independent)
    // ─────────────────────────────────────────────────────────────────────────
    _update(time, dt) {
      if (this.cfg.scrollBased && !this._isManual) this._handleScroll();

      if (this._transitioning) {
        // gravity.js style: deltaTime-based lerp
        const speed = dt / this.cfg.slideDuration;
        this._progress += (this._targetProg - this._progress) * Math.min(speed * 6, 0.12);

        // Snap karo jab 98% pe pahunch jao
        if (this._progress > 0.98) {
          this._progress      = 0;
          this._targetProg    = 0;
          this._curIdx        = this._nextIdx;
          this.slideIndex     = this._curIdx;
          this._transitioning = false;
          this._isManual      = false;
          if (this.cfg.onSlideChange) this.cfg.onSlideChange(this._curIdx);
        }
      }

      this.transitionProgress = this._progress;
      this.slideIndex         = this._curIdx;

      if (this.cfg.onUpdate) {
        this.cfg.onUpdate(this.getProgress(), this.slideIndex, this.transitionProgress);
      }

      this._render();
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Render — SINGLE draw call (v1 mein 2 tha: canvas1 + canvas2)
    // gravity.js ke WebGL.setFBO, bindTex, draw use karta hai
    // ─────────────────────────────────────────────────────────────────────────
    _render() {
      const gl  = this._gl;
      const W   = this._W;
      const H   = this._H;
      const p   = this._progress;

      const texA = this._textures[this._curIdx]  || this._black;
      const texB = this._textures[this._nextIdx] || this._black;
      const szA  = this._texSizes[this._curIdx]  || [1, 1];
      const szB  = this._texSizes[this._nextIdx] || [1, 1];

      // gravity.js WebGL.setFBO(gl, null, W, H) — render to screen
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, W, H);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);

      gl.useProgram(this._prog);
      WebGL.setMats(gl, this._prog);

      // Dono textures ek saath bind — texture unit 0 aur 1
      WebGL.bindTex(gl, this._prog, 0, texA, 'uTexCurrent');
      WebGL.bindTex(gl, this._prog, 1, texB, 'uTexNext');

      // Uniforms
      WebGL.u2f(gl, this._prog, 'uResolution',    W,        H        );
      WebGL.u2f(gl, this._prog, 'uCurrentRes',    szA[0],   szA[1]   );
      WebGL.u2f(gl, this._prog, 'uNextRes',        szB[0],   szB[1]   );
      WebGL.u1f(gl, this._prog, 'uProgress',       p                  );
      WebGL.u2f(gl, this._prog, 'uCenter',         0.5,      0.5      );
      // Edge intensity: progress ke saath grow karta hai (0→peak→0 curve)
      WebGL.u1f(gl, this._prog, 'uEdgeIntensity',  p * this.cfg.edgeIntensity);

      // Single draw call — done!
      WebGL.draw(gl, this._quad, this._prog);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Resize — gravity.js Engine.resize style
    // ─────────────────────────────────────────────────────────────────────────
    _resize() {
      const dpr = this.cfg.dpr;
      const W   = Math.floor((this._cont.clientWidth  || window.innerWidth)  * dpr);
      const H   = Math.floor((this._cont.clientHeight || window.innerHeight) * dpr);
      this._engine.resize(W, H);
      this._W = W;
      this._H = H;
    }

    // ═══════════════════════════════════════════════════════════════════════
    // Public API — v1 ke saath 100% compatible
    // ═══════════════════════════════════════════════════════════════════════

    /** Next slide pe jao */
    next() { this._triggerNext(); }

    /** Previous slide pe jao */
    prev() {
      if (this._transitioning) return;
      this._transitioning = true;
      this._nextIdx  = (this._curIdx - 1 + this._textures.length) % this._textures.length;
      this._progress = 0;
      this._targetProg = 1;
    }

    /** Specific index pe jao (0-based) */
    goTo(i) {
      if (this._transitioning) return;
      this._transitioning = true;
      this._nextIdx  = i % this._textures.length;
      this._progress = 0;
      this._targetProg = 1;
    }

    /**
     * setProgress(p) — 0→1 poore slideshow ko map karta hai
     * GSAP ScrollTrigger ya manual drive ke liye use karo
     * p=0 → first slide, p=1 → last slide
     */
    setProgress(p) {
      const count = this._textures.length;
      if (!count) return;
      this._isManual = true;
      const frac     = Math.max(0, Math.min(1, p)) * (count - 1);
      const tIdx     = Math.round(frac);
      if (tIdx !== this._curIdx && !this._transitioning) {
        this._transitioning = true;
        this._nextIdx       = tIdx;
        this._progress      = 0;
        this._targetProg    = 1;
      }
      this.progress = frac;
    }

    /** Current normalized progress return karo (0→1) */
    getProgress() {
      const count = this._textures.length || 1;
      return (this._curIdx + this._progress) / (count - 1 || 1);
    }

    /** Auto slide pause */
    pause()  { this._paused = true; }

    /** Auto slide resume */
    resume() { this._paused = false; }

    /** Full cleanup — canvas remove, events unbind, RAF cancel */
    destroy() {
      this._engine.stop();
      if (this._timer)   clearInterval(this._timer);
      if (this._scroller) this._scroller.destroy();
      window.removeEventListener('resize', this._onResize);
      this._canvas.remove();
    }
  }

  global.DissolveSlider = DissolveSlider;

})(window);