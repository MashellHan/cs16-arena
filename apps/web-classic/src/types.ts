export type ClassicTeam = 'CT' | 'T' | 'AUTO' | 'SPEC';

export type AssetStage =
  | 'idle'
  | 'probing'
  | 'downloading'
  | 'extracting'
  | 'caching'
  | 'initializing'
  | 'mounting'
  | 'running'
  | 'error';

export interface AssetProgress {
  stage: AssetStage;
  message: string;
  loadedBytes?: number;
  totalBytes?: number;
  fileCount?: number;
}

export interface ClassicAssetMeta {
  sourceName: string;
  byteLength: number;
  fileCount: number;
  maps: string[];
  hasDust2: boolean;
  hasCstrike: boolean;
  hasValve: boolean;
  savedAt: number;
}

export interface ClassicBootConfig {
  canvas: HTMLCanvasElement;
  map?: string;
  botQuota?: number;
  botDifficulty?: 0 | 1 | 2 | 3 | 4;
  team?: 'CT' | 'T' | 'AUTO';
  soloVsBots?: boolean;
  playerName?: string;
  useYaPB?: boolean;
  renderer?: 'gles3compat' | 'gl4es' | 'soft';
  engineBaseUrl?: string;
}

export interface ClassicEnginePort {
  onLog(cb: (line: string) => void): () => void;
  onStatus(cb: (ev: AssetProgress) => void): () => void;
  getLoadedAssetsMeta(): ClassicAssetMeta | null;
  isRunning(): boolean;
  isPointerLocked(): boolean;
  probeLocalArchive(relUrl?: string, engineBaseUrl?: string): Promise<boolean>;
  loadAssetsFromCache(): Promise<ClassicAssetMeta | null>;
  loadAssetsFromUrl(relUrl?: string, engineBaseUrl?: string): Promise<ClassicAssetMeta>;
  loadAssetsFromFile(file: File): Promise<ClassicAssetMeta>;
  loadAssetsFromDirectoryFiles(fileList: FileList | File[]): Promise<ClassicAssetMeta>;
  clearCache(): Promise<void>;
  boot(opts: ClassicBootConfig): Promise<void>;
  requestPointerLock(): void;
  exitPointerLock(): void;
  requestFullscreen(): Promise<void>;
  unlockAudio(): void;
  exec(command: string): void;
  changeMap(mapName: string): void;
  setBotQuota(quota: number): void;
  setBotDifficulty(difficulty: 0 | 1 | 2 | 3 | 4): void;
  joinTeam(team: ClassicTeam): void;
  restartRound(delaySec?: number): void;
  kickAllBots(): void;
  getCurrentMap(): string;
  destroy(): void;
}
