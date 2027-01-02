import type {
  AssetProgress,
  ClassicAssetMeta,
  ClassicBootConfig,
  ClassicEnginePort,
  ClassicTeam,
} from '../types';
import { classifyMap, groupMapsByMission, pickDefaultMap } from './mapCatalog';

interface LauncherState {
  assetsMeta: ClassicAssetMeta | null;
  localArchiveReady: boolean;
  isBusy: boolean;
  isRunning: boolean;
  selectedMap: string;
  botQuota: number;
  soloVsBots: boolean;
  botDifficulty: 0 | 1 | 2 | 3 | 4;
  team: 'CT' | 'T' | 'AUTO';
  renderer: 'gles3compat' | 'soft';
  playerName: string;
  topbarCollapsed: boolean;
  consoleOpen: boolean;
  keybindsOpen: boolean;
}

const DIFFICULTY_OPTIONS: Array<{ value: 0 | 1 | 2 | 3 | 4; label: string }> = [
  { value: 0, label: '0 简单' },
  { value: 1, label: '1 普通' },
  { value: 2, label: '2 困难' },
  { value: 3, label: '3 专家' },
  { value: 4, label: '4 神级' },
];

const BOT_PRESETS: Array<{ quota: number; soloVsBots: boolean; label: string }> = [
  { quota: 9, soloVsBots: false, label: '5v5 (9 Bot)' },
  { quota: 5, soloVsBots: false, label: '3v3 (5 Bot)' },
  { quota: 5, soloVsBots: true, label: '1v5 (5 Bot)' },
  { quota: 1, soloVsBots: false, label: '1v1 (1 Bot)' },
  { quota: 0, soloVsBots: false, label: '0 Bot' },
];

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${(bytes / 1024).toFixed(0)} KB`;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function collectDroppedFiles(dt: DataTransfer): Promise<{ zipFile: File | null; dirFiles: File[] }> {
  const files = Array.from(dt.files || []);
  const zip = files.find((f) => f.name.toLowerCase().endsWith('.zip')) ?? null;
  if (zip && files.length === 1) {
    return { zipFile: zip, dirFiles: [] };
  }

  const collected: File[] = [];
  const items = Array.from(dt.items || []);

  const readEntry = async (entry: FileSystemEntry, prefix = ''): Promise<void> => {
    if (entry.isFile) {
      const fileEntry = entry as FileSystemFileEntry;
      const file = await new Promise<File>((resolve, reject) => fileEntry.file(resolve, reject));
      if (!file.webkitRelativePath) {
        Object.defineProperty(file, 'webkitRelativePath', {
          value: prefix ? `${prefix}/${file.name}` : file.name,
          configurable: true,
        });
      }
      collected.push(file);
    } else if (entry.isDirectory) {
      const dirEntry = entry as FileSystemDirectoryEntry;
      const reader = dirEntry.createReader();
      const nextPrefix = prefix ? `${prefix}/${entry.name}` : entry.name;
      while (true) {
        const batch = await new Promise<FileSystemEntry[]>((resolve, reject) =>
          reader.readEntries(resolve, reject)
        );
        if (batch.length === 0) break;
        for (const child of batch) {
          await readEntry(child, nextPrefix);
        }
      }
    }
  };

  let usedEntries = false;
  for (const item of items) {
    const getEntry = (item as DataTransferItem & { webkitGetAsEntry?: () => FileSystemEntry | null })
      .webkitGetAsEntry;
    if (typeof getEntry === 'function') {
      const entry = getEntry.call(item);
      if (entry) {
        usedEntries = true;
        await readEntry(entry);
      }
    }
  }

  if (usedEntries && collected.length > 0) {
    const droppedZip = collected.find((f) => f.name.toLowerCase().endsWith('.zip')) ?? null;
    if (droppedZip && collected.length === 1) {
      return { zipFile: droppedZip, dirFiles: [] };
    }
    return { zipFile: null, dirFiles: collected };
  }

  return { zipFile: zip, dirFiles: files };
}

export function resolveClassicShortcutAction(
  code: string,
  targetTagName: string | null,
  ctx: { isRunning: boolean; drawerOpen: boolean }
): 'toggle_topbar' | 'close_drawer' | 'ignore' {
  const isTextInput =
    targetTagName === 'INPUT' || targetTagName === 'TEXTAREA' || targetTagName === 'SELECT';
  if (code === 'Escape' && ctx.drawerOpen) {
    return 'close_drawer';
  }
  if (isTextInput) {
    return 'ignore';
  }
  if (code === 'F8' && ctx.isRunning) {
    return 'toggle_topbar';
  }
  return 'ignore';
}

export function mountClassicApp(root: HTMLElement, engine: ClassicEnginePort): () => void {
  const state: LauncherState = {
    assetsMeta: engine.getLoadedAssetsMeta(),
    localArchiveReady: false,
    isBusy: false,
    isRunning: false,
    selectedMap: 'de_dust2',
    botQuota: 9,
    soloVsBots: false,
    botDifficulty: 1,
    team: 'CT',
    renderer: 'gles3compat',
    playerName: 'Player',
    topbarCollapsed: false,
    consoleOpen: false,
    keybindsOpen: false,
  };
  let lastErrorMessage: string | null = null;
  let disposed = false;
  let probeRequestId = 0;

  const logs: string[] = [];

  root.innerHTML = `
    <div class="classic-app">
      <!-- ==================== LAUNCHER ==================== -->
      <section class="classic-launcher" id="classic-launcher">
        <div class="launcher-grid-bg"></div>
        <div class="launcher-shell">
          <header class="launcher-header">
            <div>
              <h1 class="brand-title">COUNTER-STRIKE 1.6 CLASSIC</h1>
              <div class="brand-sub">Xash3D-FWGS + cs16-client + YaPB WASM • 原版地图 / 模型 / 买枪 / 爆破与人质任务</div>
            </div>
            <div class="vgui-inset engine-badge">
              <span class="status-dot" id="header-status-dot"></span>
              <span id="header-status-text">正在检测原版资产...</span>
            </div>
          </header>

          <div class="vgui-window">
            <div class="vgui-titlebar">
              <span>CS 1.6 CLASSIC LAUNCHER — VGUI CONTROL</span>
              <span>PORT 4174 • GOLDSRC WASM</span>
            </div>

            <div class="launcher-window-body">
              <!-- Left Column: Assets & Import -->
              <div class="panel-col">
                <div class="vgui-inset section-box">
                  <div class="section-label">
                    <span>1. 原版 CS 1.6 资产包 (cstrike + valve)</span>
                    <button class="vgui-btn sm" id="btn-reprobe">重新检测</button>
                  </div>

                  <div class="asset-status-banner" id="asset-banner">
                    <div id="asset-banner-title">正在检测 IndexedDB 缓存与本地资产包...</div>
                    <div class="asset-meta-line" id="asset-banner-meta">支持自动装载 /game-assets/valve.zip 或本地拖拽导入</div>
                  </div>

                  <div class="progress-block" id="progress-block">
                    <div class="progress-head">
                      <span id="progress-stage">准备中</span>
                      <span id="progress-pct">0%</span>
                    </div>
                    <div class="progress-track">
                      <div class="progress-fill" id="progress-fill"></div>
                    </div>
                  </div>

                  <div class="drop-zone" id="drop-zone">
                    <div class="drop-zone-title">拖拽 valve.zip 或 cstrike / valve 文件夹到此处</div>
                    <div class="drop-zone-sub">导入后自动写入 IndexedDB 持久缓存，下次秒开</div>
                    <div class="asset-actions-row">
                      <label class="vgui-btn sm" for="asset-zip-input" style="cursor:pointer;">选择 valve.zip</label>
                      <input class="hidden-file-input" id="asset-zip-input" type="file" accept=".zip,application/zip" />
                      <label class="vgui-btn sm" for="asset-dir-input" style="cursor:pointer;">选择文件夹</label>
                      <input class="hidden-file-input" id="asset-dir-input" type="file" webkitdirectory directory multiple />
                      <button class="vgui-btn sm" id="btn-preload-local" style="display:none;">提前装载并解析地图</button>
                      <button class="vgui-btn sm danger" id="btn-clear-cache" style="display:none;">清除缓存</button>
                    </div>
                  </div>

                  <div class="script-guide" id="script-guide">
                    <div><strong>本机一键拉取脚本（macOS ARM64 DepotDownloader）：</strong></div>
                    <div class="script-cmd">
                      <code>bash scripts/fetch-cs16-assets.sh --anonymous-hlds</code>
                      <button class="vgui-btn sm" data-copy="bash scripts/fetch-cs16-assets.sh --anonymous-hlds">复制</button>
                    </div>
                    <div class="script-cmd">
                      <code>bash scripts/fetch-cs16-assets.sh --steam-user &lt;账号&gt;</code>
                      <button class="vgui-btn sm" data-copy="bash scripts/fetch-cs16-assets.sh --steam-user ">复制</button>
                    </div>
                  </div>
                </div>

                <div class="vgui-inset section-box">
                  <div class="section-label"><span>2. 引擎与玩家设置</span></div>
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                    <span style="font-size:12px;color:var(--vgui-muted);">玩家代号</span>
                    <input class="vgui-input" id="player-name-input" type="text" value="Player" maxlength="20" style="width:180px;" />
                  </div>
                  <div>
                    <div style="font-size:11px;color:var(--vgui-muted);margin-bottom:5px;">渲染后端</div>
                    <div class="seg-row" id="renderer-group">
                      <button class="vgui-btn active" data-renderer="gles3compat">WebGL2 (gles3compat)</button>
                      <button class="vgui-btn" data-renderer="soft">软件光栅 (soft)</button>
                    </div>
                  </div>
                </div>
              </div>

              <!-- Right Column: Missions/Maps & YaPB Bots -->
              <div class="panel-col">
                <div class="vgui-inset section-box">
                  <div class="section-label">
                    <span>3. 任务与地图选择 (cstrike/maps/*.bsp)</span>
                    <span id="map-count-badge" style="color:var(--vgui-muted);font-weight:400;">默认 de_dust2</span>
                  </div>

                  <div class="vgui-inset selected-map-card" id="selected-map-card">
                    <div>
                      <strong id="selected-map-name" style="color:var(--vgui-amber);font-size:14px;">de_dust2</strong>
                      <div id="selected-map-mode" style="font-size:11px;color:#cdd5be;margin-top:2px;">爆破任务 (Bomb Defusal)</div>
                    </div>
                    <div id="selected-map-hint" style="font-size:11px;color:var(--vgui-muted);text-align:right;">经典沙城 II • A/B 双点爆破</div>
                  </div>

                  <div class="mission-groups" id="mission-groups"></div>
                </div>

                <div class="vgui-inset section-box">
                  <div class="section-label"><span>4. YaPB 人机对战配置</span></div>

                  <div class="config-grid">
                    <div>
                      <div style="font-size:11px;color:var(--vgui-muted);margin-bottom:5px;">对战规模预设</div>
                      <div class="seg-row" id="bot-preset-group">
                        ${BOT_PRESETS.map(
                          (p, idx) =>
                            `<button class="vgui-btn ${idx === 0 ? 'active' : ''}" data-preset-idx="${idx}" data-quota="${p.quota}">${p.label}</button>`
                        ).join('')}
                      </div>
                      <div class="bot-stepper">
                        <span style="font-size:11px;color:var(--vgui-muted);">自由人数:</span>
                        <button class="vgui-btn sm" id="bot-dec">-</button>
                        <input class="vgui-input num" id="bot-quota-input" type="number" min="0" max="31" value="9" />
                        <button class="vgui-btn sm" id="bot-inc">+</button>
                      </div>
                    </div>

                    <div>
                      <div style="font-size:11px;color:var(--vgui-muted);margin-bottom:5px;">阵营偏好</div>
                      <div class="seg-row" id="team-group">
                        <button class="vgui-btn active" data-team="CT">CT 反恐精英</button>
                        <button class="vgui-btn" data-team="T">T 恐怖分子</button>
                        <button class="vgui-btn" data-team="AUTO">自动分配</button>
                      </div>
                      <div style="font-size:11px;color:var(--vgui-muted);margin:8px 0 5px;">YaPB 难度</div>
                      <div class="seg-row" id="diff-group">
                        ${DIFFICULTY_OPTIONS.map(
                          (d) =>
                            `<button class="vgui-btn ${d.value === 1 ? 'active' : ''}" data-diff="${d.value}">${d.label}</button>`
                        ).join('')}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div class="keybinds-strip">
              <span><span class="kbd">WASD</span> 移动</span>
              <span><span class="kbd">Shift</span> 静步</span>
              <span><span class="kbd">Ctrl</span> 下蹲</span>
              <span><span class="kbd">Space</span> 跳跃</span>
              <span><span class="kbd">B</span> 买枪</span>
              <span><span class="kbd">O</span> 买装备</span>
              <span><span class="kbd">,</span>/<span class="kbd">.</span> 买子弹</span>
              <span><span class="kbd">1-5</span>/<span class="kbd">Q</span> 切枪</span>
              <span><span class="kbd">R</span> 换弹</span>
              <span><span class="kbd">E</span> 拆包/救人质</span>
              <span><span class="kbd">Tab</span> 计分板</span>
              <span><span class="kbd">Z/X/C</span> 无线电</span>
            </div>

            <footer class="launcher-footer">
              <div class="launch-summary" id="launch-summary">
                目标战局：<strong>de_dust2</strong> • 5v5 (9 YaPB Bot • 普通) • 阵营 CT
              </div>
              <div class="launch-actions">
                <button class="vgui-btn" id="btn-open-launcher-console">查看日志</button>
                <button class="vgui-btn primary" id="start-btn" disabled>立即开战</button>
              </div>
            </footer>
          </div>
        </div>
      </section>

      <!-- ==================== IN-GAME STAGE ==================== -->
      <section class="game-stage" id="game-stage">
        <div class="ingame-topbar" id="ingame-topbar">
          <div class="topbar-group">
            <span class="topbar-stat" id="ingame-map-stat">MAP: de_dust2</span>
            <span class="topbar-stat" id="lock-status-pill">点击画面锁定鼠标</span>
            <button class="vgui-btn sm" id="btn-lock-mouse">锁定鼠标</button>
            <button class="vgui-btn sm" id="btn-fullscreen">全屏</button>
            <button class="vgui-btn sm" id="btn-unlock-audio">解锁音量</button>
          </div>

          <div class="topbar-group">
            <span class="topbar-stat" id="ingame-bot-stat">Bot: 9</span>
            <button class="vgui-btn sm" id="btn-ig-bot-dec">-Bot</button>
            <button class="vgui-btn sm" id="btn-ig-bot-inc">+Bot</button>
            <select class="vgui-select" id="ig-map-select" title="切换地图"></select>
            <select class="vgui-select" id="ig-team-select" title="切换阵营">
              <option value="CT">CT</option>
              <option value="T">T</option>
              <option value="AUTO">AUTO</option>
            </select>
            <button class="vgui-btn sm" id="btn-ig-restart">重开回合</button>
            <button class="vgui-btn sm" id="btn-ig-keybinds">按键速查</button>
            <button class="vgui-btn sm" id="btn-ig-console">控制台日志</button>
            <button class="vgui-btn sm danger" id="btn-ig-clear-cache">清缓存</button>
            <button class="vgui-btn sm" id="btn-ig-collapse">收起 [F8]</button>
            <button class="vgui-btn sm danger" id="btn-ig-exit">返回大厅</button>
          </div>
        </div>

        <button class="vgui-btn sm topbar-toggle-pill" id="topbar-toggle-pill">控制条 [F8]</button>

        <div class="canvas-wrap">
          <canvas id="canvas" class="xash-canvas" width="1280" height="800" tabindex="0"></canvas>
        </div>
      </section>

      <!-- ==================== FLOATING CONSOLE DRAWER ==================== -->
      <aside class="vgui-window floating-drawer" id="console-drawer" role="dialog" aria-label="Xash3D Console Logs">
        <div class="vgui-titlebar">
          <span>XASH3D / YAPB CONSOLE LOGS</span>
          <button class="vgui-btn sm" id="btn-close-console">关闭</button>
        </div>
        <div class="drawer-body">
          <div class="vgui-inset console-log-box" id="console-log-box"></div>
          <div class="console-cmd-row">
            <input class="vgui-input" id="console-cmd-input" type="text" placeholder="输入原版控制台指令 (如 mp_startmoney 16000 / yb_quota 9)" />
            <button class="vgui-btn sm" id="btn-send-cmd">执行</button>
          </div>
        </div>
      </aside>

      <!-- ==================== FLOATING KEYBINDS DRAWER ==================== -->
      <aside class="vgui-window floating-drawer" id="keybinds-drawer" role="dialog" aria-label="CS 1.6 Keybinds">
        <div class="vgui-titlebar">
          <span>CS 1.6 经典操作速查</span>
          <button class="vgui-btn sm" id="btn-close-keybinds">关闭</button>
        </div>
        <div class="drawer-body">
          <div class="cheat-grid">
            <div class="cheat-item"><span>移动</span><span class="kbd">W A S D</span></div>
            <div class="cheat-item"><span>静步 / 下蹲 / 跳</span><span class="kbd">Shift / Ctrl / Space</span></div>
            <div class="cheat-item"><span>开火 / 特殊功能(开镜/消音)</span><span class="kbd">左键 / 右键</span></div>
            <div class="cheat-item"><span>买枪菜单 / 买装备</span><span class="kbd">B / O</span></div>
            <div class="cheat-item"><span>购买主/副武器弹药</span><span class="kbd">, / .</span></div>
            <div class="cheat-item"><span>切枪 / 上一把武器</span><span class="kbd">1-5 / Q</span></div>
            <div class="cheat-item"><span>换弹 / 拆包与救人质</span><span class="kbd">R / E</span></div>
            <div class="cheat-item"><span>计分板 / 无线电指令</span><span class="kbd">Tab / Z X C</span></div>
            <div class="cheat-item"><span>游戏内原版菜单</span><span class="kbd">Esc</span></div>
            <div class="cheat-item"><span>折叠网页控制条</span><span class="kbd">F8</span></div>
          </div>
        </div>
      </aside>
    </div>
  `;

  // Query cached DOM nodes
  const launcherEl = root.querySelector('#classic-launcher') as HTMLElement;
  const gameStageEl = root.querySelector('#game-stage') as HTMLElement;
  const canvasEl = root.querySelector('#canvas') as HTMLCanvasElement;
  const startBtn = root.querySelector('#start-btn') as HTMLButtonElement;
  const headerDot = root.querySelector('#header-status-dot') as HTMLElement;
  const headerText = root.querySelector('#header-status-text') as HTMLElement;
  const assetBanner = root.querySelector('#asset-banner') as HTMLElement;
  const assetBannerTitle = root.querySelector('#asset-banner-title') as HTMLElement;
  const assetBannerMeta = root.querySelector('#asset-banner-meta') as HTMLElement;
  const progressBlock = root.querySelector('#progress-block') as HTMLElement;
  const progressStage = root.querySelector('#progress-stage') as HTMLElement;
  const progressPct = root.querySelector('#progress-pct') as HTMLElement;
  const progressFill = root.querySelector('#progress-fill') as HTMLElement;
  const dropZone = root.querySelector('#drop-zone') as HTMLElement;
  const zipInput = root.querySelector('#asset-zip-input') as HTMLInputElement;
  const dirInput = root.querySelector('#asset-dir-input') as HTMLInputElement;
  const reprobeBtn = root.querySelector('#btn-reprobe') as HTMLButtonElement;
  const preloadBtn = root.querySelector('#btn-preload-local') as HTMLButtonElement;
  const clearCacheBtn = root.querySelector('#btn-clear-cache') as HTMLButtonElement;
  const scriptGuide = root.querySelector('#script-guide') as HTMLElement;
  const missionGroupsEl = root.querySelector('#mission-groups') as HTMLElement;
  const mapCountBadge = root.querySelector('#map-count-badge') as HTMLElement;
  const selectedMapName = root.querySelector('#selected-map-name') as HTMLElement;
  const selectedMapMode = root.querySelector('#selected-map-mode') as HTMLElement;
  const selectedMapHint = root.querySelector('#selected-map-hint') as HTMLElement;
  const botQuotaInput = root.querySelector('#bot-quota-input') as HTMLInputElement;
  const playerNameInput = root.querySelector('#player-name-input') as HTMLInputElement;
  const launchSummary = root.querySelector('#launch-summary') as HTMLElement;

  const ingameTopbar = root.querySelector('#ingame-topbar') as HTMLElement;
  const topbarTogglePill = root.querySelector('#topbar-toggle-pill') as HTMLButtonElement;
  const ingameMapStat = root.querySelector('#ingame-map-stat') as HTMLElement;
  const lockStatusPill = root.querySelector('#lock-status-pill') as HTMLElement;
  const ingameBotStat = root.querySelector('#ingame-bot-stat') as HTMLElement;
  const igMapSelect = root.querySelector('#ig-map-select') as HTMLSelectElement;
  const igTeamSelect = root.querySelector('#ig-team-select') as HTMLSelectElement;

  const consoleDrawer = root.querySelector('#console-drawer') as HTMLElement;
  const consoleLogBox = root.querySelector('#console-log-box') as HTMLElement;
  const consoleCmdInput = root.querySelector('#console-cmd-input') as HTMLInputElement;
  const keybindsDrawer = root.querySelector('#keybinds-drawer') as HTMLElement;

  function appendLog(line: string): void {
    logs.push(line);
    if (logs.length > 220) logs.shift();
    consoleLogBox.textContent = logs.join('\n');
    consoleLogBox.scrollTop = consoleLogBox.scrollHeight;
  }

  function renderSelectedMapCard(): void {
    const info = classifyMap(state.selectedMap);
    selectedMapName.textContent = info.name;
    selectedMapMode.textContent = info.modeLabel;
    selectedMapHint.textContent = info.objectiveHint;
  }

  function renderMapGroups(): void {
    const maps = state.assetsMeta?.maps ?? ['de_dust2'];
    if (state.assetsMeta && state.assetsMeta.maps.length > 0) {
      const matched = maps.find((m) => m.toLowerCase() === state.selectedMap.toLowerCase());
      state.selectedMap = matched ?? pickDefaultMap(maps);
    }

    const groups = groupMapsByMission(maps);
    mapCountBadge.textContent = state.assetsMeta
      ? `已识别 ${state.assetsMeta.maps.length} 张地图`
      : '默认预览 (等待装载资产)';

    missionGroupsEl.innerHTML = groups
      .map(
        (g) => `
      <div>
        <div class="mission-group-title">
          <span>${escapeHtml(g.title)}</span>
          <span style="color:var(--vgui-muted);font-weight:400;">${escapeHtml(g.subtitle)}</span>
        </div>
        <div class="map-chip-grid">
          ${g.maps
            .map((m) => {
              const isDust2 = m.toLowerCase() === 'de_dust2';
              const isActive = m === state.selectedMap;
              return `<button class="vgui-btn map-chip ${isDust2 ? 'dust2' : ''} ${isActive ? 'active' : ''}" data-map="${escapeHtml(m)}">${escapeHtml(m)}</button>`;
            })
            .join('')}
        </div>
      </div>`
      )
      .join('');

    missionGroupsEl.querySelectorAll('button[data-map]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const m = (btn as HTMLElement).dataset.map;
        if (!m) return;
        state.selectedMap = m;
        renderMapGroups();
        renderSelectedMapCard();
        renderSummary();
      });
    });

    // Sync in-game map selector
    igMapSelect.innerHTML = maps
      .map((m) => `<option value="${escapeHtml(m)}" ${m === state.selectedMap ? 'selected' : ''}>${escapeHtml(m)}</option>`)
      .join('');

    renderSelectedMapCard();
  }

  function renderSummary(): void {
    const diffLabel =
      DIFFICULTY_OPTIONS.find((d) => d.value === state.botDifficulty)?.label ?? '1 普通';
    const teamLabel = state.team === 'AUTO' ? '自动分配' : state.team;
    const modeTag = state.soloVsBots ? '1v5 • ' : '';
    launchSummary.innerHTML = `目标战局：<strong>${escapeHtml(state.selectedMap)}</strong> • ${modeTag}${state.botQuota} YaPB Bot (${escapeHtml(diffLabel)}) • 阵营 ${teamLabel} • ${state.renderer}`;
  }

  function renderAssetStatus(): void {
    const hasReady = Boolean(state.assetsMeta) || state.localArchiveReady;
    startBtn.disabled = state.isBusy || !hasReady;
    reprobeBtn.disabled = state.isBusy;
    preloadBtn.disabled = state.isBusy;
    clearCacheBtn.disabled = state.isBusy;
    zipInput.disabled = state.isBusy;
    dirInput.disabled = state.isBusy;

    if (lastErrorMessage && !state.isBusy) {
      headerDot.className = 'status-dot error';
      headerText.textContent = lastErrorMessage;
      assetBanner.className = 'asset-status-banner error';
      assetBannerTitle.textContent = '资产/引擎启动失败（可重试或重新导入）';
      assetBannerMeta.textContent = lastErrorMessage;
      preloadBtn.style.display = state.localArchiveReady && !state.assetsMeta ? 'inline-block' : 'none';
      clearCacheBtn.style.display = state.assetsMeta ? 'inline-block' : 'none';
      scriptGuide.style.display = hasReady ? 'none' : 'block';
      startBtn.textContent = hasReady ? '重试启动' : '请先导入资产';
      return;
    }

    if (state.assetsMeta) {
      headerDot.className = 'status-dot ready';
      headerText.textContent = `资产已就绪 (${state.assetsMeta.sourceName})`;
      assetBanner.className = 'asset-status-banner ready';
      assetBannerTitle.textContent = `已缓存原版资产：${state.assetsMeta.sourceName}`;
      assetBannerMeta.textContent = `${state.assetsMeta.fileCount} 文件 • ${formatBytes(state.assetsMeta.byteLength)} • ${state.assetsMeta.maps.length} 张地图 • ${state.assetsMeta.hasDust2 ? '含 de_dust2' : '未含 de_dust2'}`;
      preloadBtn.style.display = 'none';
      clearCacheBtn.style.display = 'inline-block';
      scriptGuide.style.display = 'none';
      startBtn.textContent = state.isBusy ? '正在启动引擎...' : '立即开战';
    } else if (state.localArchiveReady) {
      headerDot.className = 'status-dot ready';
      headerText.textContent = '检测到本地 game-assets/valve.zip';
      assetBanner.className = 'asset-status-banner ready';
      assetBannerTitle.textContent = '本地原版资产已就绪 (game-assets/valve.zip)';
      assetBannerMeta.textContent = '点击“立即开战”将自动解压装载并直进 de_dust2 5v5';
      preloadBtn.style.display = 'inline-block';
      clearCacheBtn.style.display = 'none';
      scriptGuide.style.display = 'none';
      startBtn.textContent = state.isBusy ? '正在装载并启动...' : '立即开战 (自动装载)';
    } else {
      headerDot.className = 'status-dot';
      headerText.textContent = '等待导入原版资产 (valve.zip)';
      assetBanner.className = 'asset-status-banner';
      assetBannerTitle.textContent = '未检测到 IndexedDB 缓存或本地 game-assets/valve.zip';
      assetBannerMeta.textContent = '请拖拽导入本地 valve.zip / 文件夹，或先运行下方一键拉取脚本';
      preloadBtn.style.display = 'none';
      clearCacheBtn.style.display = 'none';
      scriptGuide.style.display = 'block';
      startBtn.textContent = '请先导入资产';
    }
  }

  function renderViewState(): void {
    launcherEl.classList.toggle('hidden', state.isRunning);
    gameStageEl.classList.toggle('active', state.isRunning);
    ingameTopbar.classList.toggle('collapsed', !state.isRunning || state.topbarCollapsed);
    topbarTogglePill.classList.toggle('visible', state.isRunning && state.topbarCollapsed);
    consoleDrawer.classList.toggle('open', state.consoleOpen);
    keybindsDrawer.classList.toggle('open', state.keybindsOpen);
    ingameMapStat.textContent = `MAP: ${engine.getCurrentMap() || state.selectedMap}`;
    ingameBotStat.textContent = `Bot: ${state.botQuota}`;
    igTeamSelect.value = state.team;
  }

  function updatePointerLockUi(): void {
    const doc = document as Document & { webkitPointerLockElement?: Element | null };
    const locked =
      engine.isPointerLocked() ||
      (document.pointerLockElement ?? doc.webkitPointerLockElement) === canvasEl;
    lockStatusPill.textContent = locked ? '鼠标已锁定 (Esc 释放)' : '点击画面锁定鼠标';
    lockStatusPill.classList.toggle('locked', locked);
  }

  function handleProgress(ev: AssetProgress): void {
    const show = ev.stage !== 'idle' && ev.stage !== 'running';
    progressBlock.classList.toggle('visible', show);
    progressStage.textContent = ev.message || ev.stage;

    if (ev.totalBytes && ev.totalBytes > 0 && ev.loadedBytes !== undefined) {
      const pct = Math.min(100, Math.round((ev.loadedBytes / ev.totalBytes) * 100));
      progressPct.textContent = `${pct}% (${formatBytes(ev.loadedBytes)} / ${formatBytes(ev.totalBytes)})`;
      progressFill.style.width = `${pct}%`;
    } else if (ev.fileCount) {
      progressPct.textContent = `${ev.fileCount} files`;
      progressFill.style.width = ev.stage === 'caching' ? '85%' : '55%';
    } else {
      progressPct.textContent = ev.stage.toUpperCase();
      progressFill.style.width = ev.stage === 'error' ? '100%' : '35%';
    }

    if (ev.stage === 'error') {
      lastErrorMessage = ev.message;
      headerDot.className = 'status-dot error';
      headerText.textContent = ev.message;
      assetBanner.className = 'asset-status-banner error';
      assetBannerTitle.textContent = '资产/引擎启动失败（可重试或重新导入）';
      assetBannerMeta.textContent = ev.message;
    } else if (ev.stage === 'running') {
      lastErrorMessage = null;
    }
  }

  async function detectAssets(): Promise<void> {
    const reqId = ++probeRequestId;
    lastErrorMessage = null;
    state.isBusy = true;
    renderAssetStatus();
    try {
      const cached = await engine.loadAssetsFromCache();
      if (disposed || reqId !== probeRequestId) return;
      if (cached) {
        state.assetsMeta = cached;
        state.selectedMap = pickDefaultMap(cached.maps);
        appendLog(`[Launcher] Loaded cached assets: ${cached.sourceName} (${cached.maps.length} maps)`);
      } else {
        state.assetsMeta = null;
        const foundLocal = await engine.probeLocalArchive('game-assets/valve.zip');
        if (disposed || reqId !== probeRequestId) return;
        state.localArchiveReady = foundLocal;
        appendLog(`[Launcher] Local game-assets/valve.zip probe: ${state.localArchiveReady ? 'FOUND' : 'NOT FOUND'}`);
      }
    } catch (err) {
      if (disposed || reqId !== probeRequestId) return;
      const msg = err instanceof Error ? err.message : String(err);
      appendLog(`[Launcher] Asset probe error: ${msg}`);
    } finally {
      if (!disposed && reqId === probeRequestId) {
        state.isBusy = false;
        renderMapGroups();
        renderSummary();
        renderAssetStatus();
      }
    }
  }

  async function loadFromLocalArchive(): Promise<ClassicAssetMeta | null> {
    if (state.isBusy || disposed) return null;
    lastErrorMessage = null;
    state.isBusy = true;
    renderAssetStatus();
    try {
      const meta = await engine.loadAssetsFromUrl('game-assets/valve.zip');
      if (disposed) return null;
      state.assetsMeta = meta;
      const matched = meta.maps.find((m) => m.toLowerCase() === state.selectedMap.toLowerCase());
      state.selectedMap = matched ?? pickDefaultMap(meta.maps);
      renderMapGroups();
      renderSummary();
      return meta;
    } catch (err) {
      if (disposed) return null;
      const msg = err instanceof Error ? err.message : String(err);
      appendLog(`[Launcher] Failed loading local archive: ${msg}`);
      handleProgress({ stage: 'error', message: msg });
      return null;
    } finally {
      if (!disposed) {
        state.isBusy = false;
        renderAssetStatus();
      }
    }
  }

  async function handleStart(): Promise<void> {
    if (state.isBusy || disposed) return;
    lastErrorMessage = null;
    engine.unlockAudio();
    state.isBusy = true;
    renderAssetStatus();

    try {
      if (!state.assetsMeta && state.localArchiveReady) {
        const meta = await engine.loadAssetsFromUrl('game-assets/valve.zip');
        if (disposed) return;
        state.assetsMeta = meta;
        const matched = meta.maps.find((m) => m.toLowerCase() === state.selectedMap.toLowerCase());
        state.selectedMap = matched ?? pickDefaultMap(meta.maps);
        renderMapGroups();
      }

      // Reveal canvas stage before WASM WebGL initialization so viewport dimensions are non-zero
      state.isRunning = true;
      renderViewState();

      const cfg: ClassicBootConfig = {
        canvas: canvasEl,
        map: state.selectedMap,
        botQuota: state.botQuota,
        botDifficulty: state.botDifficulty,
        team: state.team,
        soloVsBots: state.soloVsBots,
        playerName: state.playerName.trim() || 'Player',
        useYaPB: true,
        renderer: state.renderer,
      };

      await engine.boot(cfg);
      if (disposed) {
        engine.destroy();
        return;
      }
      appendLog(`[Launcher] Engine booted on ${state.selectedMap} (bots=${state.botQuota}, diff=${state.botDifficulty}, solo=${state.soloVsBots ? '1vN' : 'balanced'})`);
      renderViewState();
      updatePointerLockUi();
    } catch (err) {
      if (disposed) return;
      const msg = err instanceof Error ? err.message : String(err);
      appendLog(`[Launcher] Boot failed: ${msg}`);
      engine.destroy();
      state.isRunning = false;
      state.consoleOpen = true;
      renderViewState();
      handleProgress({ stage: 'error', message: `启动失败: ${msg}` });
    } finally {
      if (!disposed) {
        state.isBusy = false;
        renderAssetStatus();
      }
    }
  }

  // Subscribe to engine status & logs
  const unsubStatus = engine.onStatus(handleProgress);
  const unsubLog = engine.onLog(appendLog);

  // Bind UI events
  reprobeBtn.addEventListener('click', () => {
    if (state.isBusy) return;
    void detectAssets();
  });

  preloadBtn.addEventListener('click', () => {
    if (state.isBusy) return;
    void loadFromLocalArchive();
  });

  clearCacheBtn.addEventListener('click', () => {
    if (state.isBusy) return;
    void (async () => {
      state.isBusy = true;
      renderAssetStatus();
      try {
        await engine.clearCache();
        state.assetsMeta = null;
        appendLog('[Launcher] IndexedDB asset cache cleared.');
      } finally {
        state.isBusy = false;
      }
      await detectAssets();
    })();
  });

  zipInput.addEventListener('change', () => {
    if (state.isBusy) {
      zipInput.value = '';
      return;
    }
    const file = zipInput.files?.[0];
    if (!file) return;
    void (async () => {
      lastErrorMessage = null;
      state.isBusy = true;
      renderAssetStatus();
      try {
        const meta = await engine.loadAssetsFromFile(file);
        state.assetsMeta = meta;
        state.selectedMap = pickDefaultMap(meta.maps);
        renderMapGroups();
        renderSummary();
        appendLog(`[Launcher] Imported zip: ${file.name} (${meta.maps.length} maps)`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        handleProgress({ stage: 'error', message: msg });
        appendLog(`[Launcher] Zip import error: ${msg}`);
      } finally {
        state.isBusy = false;
        zipInput.value = '';
        renderAssetStatus();
      }
    })();
  });

  dirInput.addEventListener('change', () => {
    if (state.isBusy) {
      dirInput.value = '';
      return;
    }
    const files = dirInput.files;
    if (!files || files.length === 0) return;
    void (async () => {
      lastErrorMessage = null;
      state.isBusy = true;
      renderAssetStatus();
      try {
        const meta = await engine.loadAssetsFromDirectoryFiles(files);
        state.assetsMeta = meta;
        state.selectedMap = pickDefaultMap(meta.maps);
        renderMapGroups();
        renderSummary();
        appendLog(`[Launcher] Imported directory (${files.length} files, ${meta.maps.length} maps)`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        handleProgress({ stage: 'error', message: msg });
        appendLog(`[Launcher] Folder import error: ${msg}`);
      } finally {
        state.isBusy = false;
        dirInput.value = '';
        renderAssetStatus();
      }
    })();
  });

  const onDragOver = (e: DragEvent) => {
    e.preventDefault();
    dropZone.classList.add('dragover');
  };
  const onDragLeave = () => {
    dropZone.classList.remove('dragover');
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    dropZone.classList.remove('dragover');
    if (state.isBusy || !e.dataTransfer) return;
    void (async () => {
      lastErrorMessage = null;
      state.isBusy = true;
      renderAssetStatus();
      try {
        const { zipFile, dirFiles } = await collectDroppedFiles(e.dataTransfer!);
        if (zipFile) {
          state.assetsMeta = await engine.loadAssetsFromFile(zipFile);
        } else if (dirFiles.length > 0) {
          state.assetsMeta = await engine.loadAssetsFromDirectoryFiles(dirFiles);
        } else {
          throw new Error('未在拖入内容中检测到 valve.zip 或有效的 cstrike/valve 文件夹');
        }
        if (state.assetsMeta) {
          state.selectedMap = pickDefaultMap(state.assetsMeta.maps);
          renderMapGroups();
          renderSummary();
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        handleProgress({ stage: 'error', message: msg });
        appendLog(`[Launcher] Drop import error: ${msg}`);
      } finally {
        state.isBusy = false;
        renderAssetStatus();
      }
    })();
  };
  dropZone.addEventListener('dragover', onDragOver);
  dropZone.addEventListener('dragleave', onDragLeave);
  dropZone.addEventListener('drop', onDrop);

  // Copy command buttons
  root.querySelectorAll('button[data-copy]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cmd = (btn as HTMLElement).dataset.copy ?? '';
      if (navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(cmd);
      }
      const orig = btn.textContent;
      btn.textContent = '已复制';
      setTimeout(() => {
        btn.textContent = orig;
      }, 1200);
    });
  });

  playerNameInput.addEventListener('input', () => {
    state.playerName = playerNameInput.value;
  });

  root.querySelectorAll('#renderer-group button').forEach((btn) => {
    btn.addEventListener('click', () => {
      const r = (btn as HTMLElement).dataset.renderer as 'gles3compat' | 'soft';
      state.renderer = r;
      root.querySelectorAll('#renderer-group button').forEach((b) =>
        b.classList.toggle('active', (b as HTMLElement).dataset.renderer === r)
      );
      renderSummary();
    });
  });

  function setBotQuota(q: number): void {
    const safeQ = Number.isFinite(q) ? q : 0;
    state.botQuota = Math.max(0, Math.min(31, Math.round(safeQ)));
    botQuotaInput.value = String(state.botQuota);
    if (state.isRunning) {
      engine.setBotQuota(state.botQuota);
    }
    ingameBotStat.textContent = `Bot: ${state.botQuota}`;
    renderSummary();
  }

  root.querySelectorAll('#bot-preset-group button').forEach((btn) => {
    btn.addEventListener('click', () => {
      const q = Number((btn as HTMLElement).dataset.quota);
      const idx = Number((btn as HTMLElement).dataset.presetIdx);
      state.soloVsBots = BOT_PRESETS[idx]?.soloVsBots ?? false;
      root.querySelectorAll('#bot-preset-group button').forEach((b) =>
        b.classList.toggle('active', Number((b as HTMLElement).dataset.presetIdx) === idx)
      );
      setBotQuota(q);
    });
  });

  root.querySelector('#bot-dec')?.addEventListener('click', () => {
    setBotQuota(state.botQuota - 1);
  });
  root.querySelector('#bot-inc')?.addEventListener('click', () => {
    setBotQuota(state.botQuota + 1);
  });
  botQuotaInput.addEventListener('change', () => {
    setBotQuota(Number(botQuotaInput.value) || 0);
  });

  root.querySelectorAll('#team-group button').forEach((btn) => {
    btn.addEventListener('click', () => {
      const t = (btn as HTMLElement).dataset.team as 'CT' | 'T' | 'AUTO';
      state.team = t;
      root.querySelectorAll('#team-group button').forEach((b) =>
        b.classList.toggle('active', (b as HTMLElement).dataset.team === t)
      );
      renderSummary();
    });
  });

  root.querySelectorAll('#diff-group button').forEach((btn) => {
    btn.addEventListener('click', () => {
      const d = Number((btn as HTMLElement).dataset.diff) as 0 | 1 | 2 | 3 | 4;
      state.botDifficulty = d;
      root.querySelectorAll('#diff-group button').forEach((b) =>
        b.classList.toggle('active', Number((b as HTMLElement).dataset.diff) === d)
      );
      renderSummary();
    });
  });

  startBtn.addEventListener('click', () => {
    void handleStart();
  });

  root.querySelector('#btn-open-launcher-console')?.addEventListener('click', () => {
    state.consoleOpen = !state.consoleOpen;
    renderViewState();
  });

  // In-game controls (canvas click pointer lock is handled by xashBootstrap's single bridge)
  root.querySelector('#btn-lock-mouse')?.addEventListener('click', () => {
    engine.unlockAudio();
    engine.requestPointerLock();
  });

  root.querySelector('#btn-fullscreen')?.addEventListener('click', () => {
    void engine.requestFullscreen();
  });

  root.querySelector('#btn-unlock-audio')?.addEventListener('click', () => {
    engine.unlockAudio();
    appendLog('[Launcher] AudioContext unlocked.');
  });

  root.querySelector('#btn-ig-bot-dec')?.addEventListener('click', () => {
    setBotQuota(state.botQuota - 1);
  });

  root.querySelector('#btn-ig-bot-inc')?.addEventListener('click', () => {
    setBotQuota(state.botQuota + 1);
  });

  igMapSelect.addEventListener('change', () => {
    const nextMap = igMapSelect.value;
    state.selectedMap = nextMap;
    engine.changeMap(nextMap);
    ingameMapStat.textContent = `MAP: ${nextMap}`;
  });

  igTeamSelect.addEventListener('change', () => {
    const t = igTeamSelect.value as ClassicTeam;
    if (t === 'CT' || t === 'T' || t === 'AUTO') {
      state.team = t;
    }
    engine.joinTeam(t);
  });

  root.querySelector('#btn-ig-restart')?.addEventListener('click', () => {
    engine.restartRound(1);
  });

  const closeDrawers = (): void => {
    state.consoleOpen = false;
    state.keybindsOpen = false;
    renderViewState();
    if (state.isRunning) {
      consoleCmdInput.blur();
      canvasEl.focus({ preventScroll: true });
    }
  };

  root.querySelector('#btn-ig-keybinds')?.addEventListener('click', () => {
    state.keybindsOpen = !state.keybindsOpen;
    if (state.keybindsOpen) {
      state.consoleOpen = false;
      engine.exitPointerLock();
    }
    renderViewState();
  });

  root.querySelector('#btn-ig-console')?.addEventListener('click', () => {
    state.consoleOpen = !state.consoleOpen;
    if (state.consoleOpen) {
      state.keybindsOpen = false;
      engine.exitPointerLock();
    }
    renderViewState();
    if (state.consoleOpen) {
      consoleCmdInput.focus();
    }
  });

  root.querySelector('#btn-close-console')?.addEventListener('click', closeDrawers);

  root.querySelector('#btn-close-keybinds')?.addEventListener('click', closeDrawers);

  const sendCmd = () => {
    const cmd = consoleCmdInput.value.trim();
    if (!cmd) return;
    appendLog(`] ${cmd}`);
    engine.exec(cmd);
    consoleCmdInput.value = '';
  };

  root.querySelector('#btn-send-cmd')?.addEventListener('click', sendCmd);
  consoleCmdInput.addEventListener('keydown', (e) => {
    if (e.code === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeDrawers();
      return;
    }
    // Keep console typing isolated from Emscripten/SDL2 global keyboard listeners
    e.stopPropagation();
    if (e.key === 'Enter') {
      e.preventDefault();
      sendCmd();
    }
  });
  consoleCmdInput.addEventListener('keyup', (e) => {
    e.stopPropagation();
  });
  playerNameInput.addEventListener('keydown', (e) => {
    e.stopPropagation();
  });
  playerNameInput.addEventListener('keyup', (e) => {
    e.stopPropagation();
  });

  root.querySelector('#btn-ig-clear-cache')?.addEventListener('click', () => {
    if (state.isBusy) return;
    void (async () => {
      state.isBusy = true;
      renderAssetStatus();
      try {
        await engine.clearCache();
        if (disposed) return;
        state.assetsMeta = null;
        appendLog('[Launcher] IndexedDB asset cache cleared.');
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        appendLog(`[Launcher] Clear cache failed: ${msg}`);
      } finally {
        if (!disposed) {
          state.isBusy = false;
          renderAssetStatus();
        }
      }
    })();
  });

  const toggleCollapse = () => {
    state.topbarCollapsed = !state.topbarCollapsed;
    renderViewState();
  };

  root.querySelector('#btn-ig-collapse')?.addEventListener('click', toggleCollapse);
  topbarTogglePill.addEventListener('click', toggleCollapse);

  root.querySelector('#btn-ig-exit')?.addEventListener('click', () => {
    engine.exitPointerLock();
    engine.destroy();
    state.isRunning = false;
    state.topbarCollapsed = false;
    state.consoleOpen = false;
    state.keybindsOpen = false;
    renderViewState();
    void detectAssets();
  });

  const onKeyDown = (e: KeyboardEvent) => {
    const rawTarget = e.target as unknown as { tagName?: unknown } | null;
    const targetTag =
      rawTarget && typeof rawTarget.tagName === 'string'
        ? rawTarget.tagName.toUpperCase()
        : null;
    const action = resolveClassicShortcutAction(e.code, targetTag, {
      isRunning: state.isRunning,
      drawerOpen: state.consoleOpen || state.keybindsOpen,
    });
    if (action === 'toggle_topbar') {
      e.preventDefault();
      toggleCollapse();
    } else if (action === 'close_drawer') {
      e.preventDefault();
      closeDrawers();
    }
  };
  const onPointerLockChange = () => updatePointerLockUi();
  const onFullscreenChange = () => {
    const doc = document as Document & { webkitFullscreenElement?: Element | null };
    const fsBtn = root.querySelector('#btn-fullscreen');
    if (fsBtn) {
      const active = Boolean(document.fullscreenElement ?? doc.webkitFullscreenElement);
      fsBtn.textContent = active ? '退出全屏' : '全屏';
    }
  };
  const onBeforeUnload = () => {
    if (state.isRunning) {
      engine.destroy();
    }
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('beforeunload', onBeforeUnload);
  document.addEventListener('pointerlockchange', onPointerLockChange);
  document.addEventListener('webkitpointerlockchange', onPointerLockChange);
  document.addEventListener('fullscreenchange', onFullscreenChange);
  document.addEventListener('webkitfullscreenchange', onFullscreenChange);

  // Initial render & auto-detection
  renderMapGroups();
  renderSummary();
  renderViewState();
  void detectAssets();

  return () => {
    disposed = true;
    probeRequestId++;
    if (state.isRunning) {
      engine.destroy();
      state.isRunning = false;
    }
    unsubStatus();
    unsubLog();
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('beforeunload', onBeforeUnload);
    document.removeEventListener('pointerlockchange', onPointerLockChange);
    document.removeEventListener('webkitpointerlockchange', onPointerLockChange);
    document.removeEventListener('fullscreenchange', onFullscreenChange);
    document.removeEventListener('webkitfullscreenchange', onFullscreenChange);
    dropZone.removeEventListener('dragover', onDragOver);
    dropZone.removeEventListener('dragleave', onDragLeave);
    dropZone.removeEventListener('drop', onDrop);
  };
}
