/* Time Echo — Studio Quality & Reliability Layer */
(() => {
  'use strict';
  const TEP = window.TEP = window.TEP || {};
  const issues = [];
  const levels = Array.isArray(TEP.LEVELS) ? TEP.LEVELS : [];
  levels.forEach((level, index) => {
    if (!level || !Array.isArray(level.platforms) || !level.platforms.length) {
      issues.push({ level:index+1, issue:'Missing playable platforms' });
    }
    if (!Array.isArray(level?.lava) || !Array.isArray(level?.enemies)) {
      issues.push({ level:index+1, issue:'Missing entity collections' });
    }
  });

  TEP.STUDIO = {
    version: '1.0.0',
    artDirection: 'cinematic-voxel-shading',
    diagnostics: {
      levelCount: levels.length,
      issues,
      backend: 'checking'
    },
    async checkBackend() {
      if (!TEP.DB?.healthCheck) return { ok:false, reason:'Supabase client unavailable' };
      const result = await TEP.DB.healthCheck();
      this.diagnostics.backend = result.ok ? 'online' : 'unavailable';
      this.diagnostics.backendResult = result;
      document.documentElement.dataset.backendStatus = this.diagnostics.backend;
      return result;
    },
    runDiagnostics() {
      return {
        levelCount: (TEP.LEVELS || []).length,
        issues: this.diagnostics.issues.slice(),
        backend: this.diagnostics.backend,
        renderer: !!TEP.Renderer?.drawWorld,
        game: !!TEP.Game?.startLevel
      };
    }
  };

  // The canvas should stay crisp at native resolution but never be enlarged
  // with nearest-neighbour pixel-art scaling.
  const canvas = document.getElementById('game-canvas');
  if (canvas) canvas.style.imageRendering = 'auto';

  // Supabase's public anon key is intentionally client-side; never expose a
  // service-role key here. Check connectivity without blocking guest play.
  const startCheck = () => TEP.STUDIO.checkBackend().catch(error => {
    TEP.STUDIO.diagnostics.backend = 'unavailable';
    TEP.STUDIO.diagnostics.backendError = error?.message || 'Connection failed';
    return { ok:false };
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startCheck, { once:true });
  else startCheck();

  window.addEventListener('error', event => {
    TEP.STUDIO.diagnostics.lastRuntimeError = {
      message: event.message || 'Runtime error',
      source: event.filename || '',
      line: event.lineno || 0
    };
  });
})();