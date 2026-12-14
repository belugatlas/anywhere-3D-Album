export const isSoftwareGl: boolean = (() => {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
})();

export function scheduleAfterDraw(
  gl: WebGL2RenderingContext | WebGLRenderingContext,
  cb: () => void
): () => void {
  let timerId = 0;
  let cancelled = false;

  const isWebGL2 =
    typeof WebGL2RenderingContext !== 'undefined' &&
    gl instanceof WebGL2RenderingContext;

  if (!isWebGL2 || typeof gl.fenceSync !== 'function') {
    timerId = window.setTimeout(() => {
      if (!cancelled) cb();
    }, 90);
    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }

  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();

  const poll = () => {
    if (cancelled) {
      if (sync) gl.deleteSync(sync);
      return;
    }
    const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
    if (state === gl.UNSIGNALED) {
      timerId = window.setTimeout(poll, 6);
    } else {
      if (sync) gl.deleteSync(sync);
      timerId = window.setTimeout(() => {
        if (!cancelled) cb();
      }, 85);
    }
  };

  timerId = window.setTimeout(poll, 6);

  return () => {
    cancelled = true;
    window.clearTimeout(timerId);
    if (sync) {
      try {
        gl.deleteSync(sync);
      } catch {
        // Ignore already-deleted sync
      }
    }
  };
}
