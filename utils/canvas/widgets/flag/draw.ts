/**
 * @file flag-draw.ts
 * @description Per-frame draw for the shared FlagRenderer: binds the wave
 * shader, uploads per-flag uniforms (time, hover, anim mode, split point),
 * draws to a grow-only shared GL canvas (avoiding per-flag backbuffer
 * reallocation) and blits into the flag's own 2D canvas. Cold SVG→GL
 * texture uploads are budgeted per frame so opening <lang-dialog> never
 * stalls the main thread.
 */

import { bindQuad } from '../../gl-program.js'
import type { FlagRenderer } from './renderer.js'
import type { FlagWebGL } from '../flag-webgl.js'

/**
 * Resolves a cached texture or performs a budgeted cold upload for `cc`.
 * Returns null if the image isn't decoded yet or this frame's upload
 * budget is exhausted (so the SVG fallback stays visible until next frame).
 */
function resolveFlagTexture(renderer: FlagRenderer, cc: string, tick: number): WebGLTexture | null {
  const cached = renderer.textures.get(cc)

  if (cached) return cached

  if (!renderer.canUpload(tick)) return null

  const tex = renderer.texture(cc)

  if (tex) renderer.noteUpload()

  return tex
}

/**
 * Renders one wave-shader frame for a flag (or its split pair for dual
 * flags like en-GB/en-US hybrids) onto the shared canvas, then blits
 * the result to the flag's own 2D canvas at time t.
 */
export function drawFlag(renderer: FlagRenderer, flag: FlagWebGL, time: number): boolean {
  const gl = renderer.gl

  const sharedCanvas = renderer.canvas

  if (!gl || !sharedCanvas || !renderer.program || !renderer.quadBuffer) return false

  const tick = Math.floor(performance.now() / 8)

  const tex1 = resolveFlagTexture(renderer, flag.lang.cc, tick)

  if (!tex1) return false

  const tex2 = flag.lang.cc2 ? resolveFlagTexture(renderer, flag.lang.cc2, tick) : null

  if (flag.lang.cc2 && !tex2) return false

  const w = flag.canvas.width

  const h = flag.canvas.height

  // Grow-only shared backbuffer — 16 flags across 8 distinct widths would
  // otherwise reallocate the WebGL drawing buffer ~16× per frame, forcing
  // GPU driver allocation stalls and losing mip/tile state.
  if (sharedCanvas.width < w || sharedCanvas.height < h) {
    sharedCanvas.width = Math.max(sharedCanvas.width, w)

    sharedCanvas.height = Math.max(sharedCanvas.height, h)
  }

  // WebGL viewport origin is bottom-left while 2D drawImage reads from
  // top-left — render into the top-left [0..w]×[H-h..H] sub-region.
  const vy = sharedCanvas.height - h

  gl.viewport(0, vy, w, h)

  gl.enable(gl.SCISSOR_TEST)

  gl.scissor(0, vy, w, h)

  gl.clearColor(0, 0, 0, 0)

  gl.clear(gl.COLOR_BUFFER_BIT)

  gl.disable(gl.SCISSOR_TEST)

  gl.useProgram(renderer.program)

  bindQuad(gl, renderer.quadBuffer, renderer.aPos)

  gl.uniform2f(renderer.uResolution, w, h)

  gl.uniform1f(renderer.uTime, time)

  gl.uniform1f(renderer.uHover, flag.hoverLevel)

  gl.uniform1f(renderer.uAnimType, flag._getAnimType())

  gl.uniform1f(renderer.uIsSplit, flag.lang.cc2 ? 1.0 : 0.0)

  gl.uniform1f(renderer.uSplitX, flag._splitPoint())

  gl.activeTexture(gl.TEXTURE0)

  gl.bindTexture(gl.TEXTURE_2D, tex1)

  gl.uniform1i(renderer.uTex1, 0)

  gl.activeTexture(gl.TEXTURE1)

  gl.bindTexture(gl.TEXTURE_2D, tex2 || tex1)

  gl.uniform1i(renderer.uTex2, 1)

  gl.drawArrays(gl.TRIANGLES, 0, 6)

  const ctx = flag.ctx

  if (!ctx) return false

  ctx.clearRect(0, 0, w, h)

  ctx.drawImage(sharedCanvas, 0, 0, w, h, 0, 0, w, h)

  return true
}
