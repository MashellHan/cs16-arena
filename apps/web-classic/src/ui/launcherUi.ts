import type { ClassicEnginePort } from '../types';

export function mountClassicApp(root: HTMLElement, _engine: ClassicEnginePort): void {
  root.innerHTML = `
    <main class="classic-scaffold">
      <h1>CS 1.6 Arena Classic (Xash3D-FWGS WASM)</h1>
      <p>V3-1 scaffold ready. Engine runtime (V3-2) and Classic VGUI Launcher (V3-3) integrating next.</p>
      <canvas id="xash-canvas" width="1280" height="800"></canvas>
    </main>
  `;
}
