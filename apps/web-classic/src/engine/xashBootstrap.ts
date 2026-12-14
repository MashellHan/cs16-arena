import type {
  AssetProgress,
  ClassicAssetMeta,
  ClassicBootConfig,
  ClassicEnginePort,
  ClassicTeam,
} from '../types';

/**
 * V3-1 Contract Stub for Xash3D-FWGS + cs16-client + YaPB bootstrap.
 * cs-engine implements the full WebAssembly / IndexedDB / Emscripten FS / SDL_SetRelativeMouseMode logic in V3-2.
 */
export class XashClassicEngine implements ClassicEnginePort {
  private currentMap = 'de_dust2';

  onLog(_cb: (line: string) => void): () => void {
    return () => {};
  }

  onStatus(_cb: (ev: AssetProgress) => void): () => void {
    return () => {};
  }

  getLoadedAssetsMeta(): ClassicAssetMeta | null {
    return null;
  }

  isRunning(): boolean {
    return false;
  }

  isPointerLocked(): boolean {
    return false;
  }

  async probeLocalArchive(_relUrl = 'game-assets/valve.zip'): Promise<boolean> {
    return false;
  }

  async loadAssetsFromCache(): Promise<ClassicAssetMeta | null> {
    return null;
  }

  async loadAssetsFromUrl(_relUrl = 'game-assets/valve.zip'): Promise<ClassicAssetMeta> {
    throw new Error('XashClassicEngine not yet wired (waiting for V3-2 PR).');
  }

  async loadAssetsFromFile(_file: File): Promise<ClassicAssetMeta> {
    throw new Error('XashClassicEngine not yet wired (waiting for V3-2 PR).');
  }

  async loadAssetsFromDirectoryFiles(_fileList: FileList | File[]): Promise<ClassicAssetMeta> {
    throw new Error('XashClassicEngine not yet wired (waiting for V3-2 PR).');
  }

  async clearCache(): Promise<void> {}

  async boot(_opts: ClassicBootConfig): Promise<void> {
    throw new Error('XashClassicEngine boot not yet implemented (waiting for V3-2 PR).');
  }

  requestPointerLock(): void {}
  exitPointerLock(): void {}
  async requestFullscreen(): Promise<void> {}
  unlockAudio(): void {}
  exec(_command: string): void {}
  changeMap(mapName: string): void {
    this.currentMap = mapName;
  }
  setBotQuota(_quota: number): void {}
  setBotDifficulty(_difficulty: 0 | 1 | 2 | 3 | 4): void {}
  joinTeam(_team: ClassicTeam): void {}
  restartRound(_delaySec?: number): void {}
  kickAllBots(): void {}
  getCurrentMap(): string {
    return this.currentMap;
  }
  destroy(): void {}
}
