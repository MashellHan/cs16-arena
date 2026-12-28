# CS 1.6 Arena

[English](./README.md) | 简体中文

一款受 **Counter-Strike 1.6** 启发的第一人称战术射击游戏，同时提供浏览器端与 macOS 原生客户端，包含**两套可玩的 Web 体验**（位于 `http://127.0.0.1:4174` 的 **V3 Classic GoldSrc WASM** 与位于 `http://127.0.0.1:4173` 的 **V2 Remaster Three.js**），以及基于 V3 Classic WASM 封装的原生 **Swift + WKWebView macOS 桌面应用（`CS 1.6 Arena.app`）**。

---

## V3 Classic —— 原汁原味 CS 1.6 GoldSrc WASM（`apps/web-classic`，端口 `4174`）

由 **Xash3D-FWGS（`xash.wasm` + `libref_webgl2.wasm`）**、**`cs16-client`（`client_emscripten_wasm32.wasm`）** 与 **`cs_emscripten_wasm32.wasm`（ReGameDLL + ZBot）** 驱动，直接在浏览器中运行原版 CS 1.6 `.bsp` 地图、原版 `.mdl` 角色与第一人称 V-Model 武器、原版购买菜单（`B`）、无线电指令（`Z`/`X`/`C`）以及 5v5 ZBot 战术对战，无需任何后端服务。

### V3 Classic 实机截图（`de_dust2` + WebGL2 + ZBot 5v5）

| Classic VGUI 启动器（25 张地图） | CT 出生点（`de_dust2`、USP `.45`、HUD 与雷达） |
| :---: | :---: |
| ![Classic Launcher](docs/screenshots/classic-launcher.png) | ![Classic In-Game Spawn](docs/screenshots/classic-ingame.png) |

| Classic 购买菜单（`B`） | 第一人称 V-Model（`de_dust2`） | 实战交火与击杀播报 |
| :---: | :---: | :---: |
| ![Classic Buy Menu](docs/screenshots/classic-buymenu.png) | ![Classic Viewmodel](docs/screenshots/classic-viewmodel.png) | ![Classic Combat](docs/screenshots/classic-combat.png) |

### V3 Classic 资源准备（`valve.zip`）

> Counter-Strike 1.6 / Half-Life 专有资源**绝不提交**到 git（`.gitignore` 已忽略 `game-assets/` 与 `*.zip`）。

1. **自动拉取本地原版资源**（macOS ARM64 `DepotDownloader` -> 打包至 `apps/web-classic/public/game-assets/valve.zip`）：
   ```bash
   # 匿名拉取 Valve HLDS CS 1.6 专用服务器 depot（免费，无需登录 Steam）：
   bash scripts/fetch-cs16-assets.sh --anonymous-hlds

   # 或通过自己的 Steam 账号拉取（包含客户端纹理/模型）：
   bash scripts/fetch-cs16-assets.sh --steam-user <STEAM_USERNAME>
   ```
   也可以直接将已有的 `valve.zip` 或 `cstrike` + `valve` 文件夹拖入启动器（自动持久缓存在浏览器 IndexedDB 中）。
2. **启动 V3 Classic（`http://127.0.0.1:4174`）**：
   ```bash
   # 构建并在 http://127.0.0.1:4174 启动预览服务
   bash scripts/start-web-classic.sh

   # 或运行 Vite HMR 开发服务器
   pnpm dev:classic
   ```

---

## 功能特性（V2 Three.js 重制版，端口 `4173`）

- **1:1 致敬 `de_dust2` 的战术竞技场（`de_dust_arena`）**：
  - 完整复刻经典点位：**T 出生点平台与台阶**、**中路与标志性可穿透木门（含狙击缝）**、**中路 Xbox 与小道（A Short）**、**A 大门 / A 大 / A 坑 / 汽车**、**A 包点高台与斜坡**、**B 洞**、**B 包点**、**CT 出生点**，配拱门、窗户、矮墙、棕榈树与烘焙风格阴影。
  - 程序化生成的 PBR 砂岩、砖块、混凝土、木箱、铁箱与木门材质，带法线与粗糙度细节。
- **精细第一人称武器与战术手部模型**：
  - 带手套与迷彩袖口的可动双臂，手持精细 3D 武器（**AK-47** 木托与弯弹匣、**M4A1** 提把与可拆卸消音器、**AWP** 橄榄绿枪身与狙击镜、**USP .45**、**Glock 18**、**Desert Eagle**、**MP5**、**匕首**、**C4**、**手雷 / 闪光弹 / 烟雾弹**）。
  - 切枪、行走晃动、射击后坐力、枪口焰、弹壳抛壳与换弹倾斜动画。
- **骨骼化 CT/T 角色模型与多层音效**：
  - 特征鲜明的 CT（SAS 海军蓝防弹衣 + PASGT 头盔 + 护目镜）与 T（沙漠战术背心 + 红色头巾）模型，带行走、蹲伏、瞄准与倒地动画。
  - 按武器区分的多层 Web Audio 枪声、空仓咔嗒声、换弹声、脚步声、C4 滴答声与合成无线电语音。
- **经典 CS 1.6 VGUI 大厅、三栏购买菜单与琥珀色 HUD**：
  - 原味橄榄绿半透明 VGUI 大厅，支持阵营预览（`CT` / `T` / `Auto-Select`）、Bot 难度（`Easy` / `Normal` / `Hard`）与对战规模（`1v1`–`5v5`）。
  - 三栏 VGUI 购买菜单（`B` 键），支持分类树（`1-6`）、数字键快买，以及右侧武器剪影与弹道参数预览。
  - 经典琥珀色 HUD（生命值、护甲与头盔图标、拆弹器标识、回合倒计时、金钱、弹匣/备弹）、绿色圆形雷达、带武器剪影的击杀播报、`Tab` 计分板与 AWP 1x/2x 瞄准镜。
- **完整 CS 1.6 规则、经济系统与 Bot AI**：
  - 冻结时间 → 正式回合（`1:55`）→ 安装 C4（`40s` 引爆）→ 拆弹（有拆弹器 `5s` / 无拆弹器 `10s`）→ MR15（先胜 9 局）。
  - `$800` 手枪局起步、分武器击杀奖励、回合胜负/下包/拆包奖励、连败递进补偿、`$16,000` 上限，以及基于路点与视线判定的 Bot AI。
- **可选资源包 / Xash3D 扩展接口**：
  - `packages/shared/src/contracts.ts` 定义了 `AssetPackManifest` 与 `EngineAssetPackHook`（`xash3dCompatible?: boolean`），便于干净挂载用户外部纹理/音效包而无需内置专有资源。
- **双端交付**：
  - **Web 客户端**：Vite + TypeScript + Three.js（`apps/web/dist`）。
  - **macOS 原生应用**：`dist/CS 1.6 Arena.app` —— Swift + `WKWebView`，内置 `127.0.0.1` 本地回环 HTTP 服务（`Network.framework`）、原生 Pointer Lock / `CGAssociateMouseAndMouseCursorPosition` 鼠标增量桥接、自动音频解锁、`Cmd+F` 全屏切换及无系统提示音的 `Esc`/`Tab` 透传。

---

## 截图预览（V2 重制版）

### 经典 VGUI 大厅与选边界面
![VGUI Lobby](docs/screenshots/web-lobby.png)

### `de_dust2` 中门、战术手部模型与琥珀色 HUD
![Web Gameplay](docs/screenshots/web-gameplay.png)

### 第一人称武器与 AWP 开镜
| M4A1 消音（CT） | CV-47 / AK-47（T） | AWP 狙击枪 | AWP 瞄准镜（1x） |
| :---: | :---: | :---: | :---: |
| ![M4A1](docs/screenshots/web-m4a1.png) | ![AK-47](docs/screenshots/web-ak47.png) | ![AWP](docs/screenshots/web-awp.png) | ![AWP Scope](docs/screenshots/web-awp-scope.png) |

### Bot 交火、VGUI 购买菜单、计分板与暂停菜单
| 中路 Bot 交火 | 三栏 VGUI 购买菜单（`B`） | 计分板（`Tab`） | 暂停菜单（`Esc`） |
| :---: | :---: | :---: | :---: |
| ![Bot Combat](docs/screenshots/web-combat.png) | ![Buy Menu](docs/screenshots/web-buymenu.png) | ![Scoreboard](docs/screenshots/web-scoreboard.png) | ![Pause Menu](docs/screenshots/web-pause.png) |

### macOS 原生桌面应用（`CS 1.6 Arena.app`）
![macOS App](docs/screenshots/mac-app.png)

---

## 快速开始

### 环境要求
- **Node.js** >= 20 与 **pnpm** >= 9
- **macOS** 13.0+ 及 Xcode / Swift 工具链（`swiftc`、`sips`、`iconutil`、`codesign`），用于构建 `.app` 包

### 1. 安装依赖
```bash
pnpm install
```

### 2. 运行 Web 客户端
- **生产构建与预览（V3 Classic GoldSrc WASM，`http://127.0.0.1:4174`）**：
  ```bash
  bash scripts/start-web-classic.sh
  ```
- **开发服务器（V2 Three.js 重制版，`http://127.0.0.1:5173`）**：
  ```bash
  pnpm dev
  ```
- **生产构建与预览（V2 Three.js 重制版，`http://127.0.0.1:4173`）**：
  ```bash
  bash scripts/start-web.sh
  ```

### 3. 运行或构建 macOS 原生应用
- **双击或打开**已构建好的应用包：
  ```bash
  open "dist/CS 1.6 Arena.app"
  ```
- **从源码重新构建 `.app` 应用包**：
  ```bash
  bash scripts/build-mac.sh
  ```
  生成自包含且 ad-hoc 签名的应用：`dist/CS 1.6 Arena.app`。

---

## 操作说明

| 按键 / 输入 | 操作 |
| :--- | :--- |
| `W` `A` `S` `D` | 前进 / 左平移 / 后退 / 右平移 |
| `Shift`（按住） | 静步（无脚步声） |
| `Ctrl`（按住） | 蹲伏（缩小受击判定、收紧弹道散布） |
| `Space` | 跳跃 |
| `鼠标` | 瞄准（Pointer Lock） |
| `鼠标左键` | 开火 / 投掷投掷物 / 在包点切出 `[4]` 按住下包 |
| `鼠标右键` | AWP 开镜（`0x → 1x → 2x`）、USP/M4A1 装拆消音器、Glock 三连发切换 |
| `R` | 换弹 |
| `1` `2` `3` `4` `5` | 切换主武器 / 副武器 / 匕首 / C4 / 投掷物（重复按 `5` 循环切换手雷） |
| `Q` / `鼠标滚轮` | 快速切回上一把武器 / 循环切换槽位 |
| `E`（按住） | 拆除已安放的 C4（有拆弹器 `5s`，无拆弹器 `10s`） |
| `B` | 打开 / 关闭 VGUI 购买菜单（`1-6` 选分类，`1-4` 选装备） |
| `Tab`（按住） | 查看计分板 |
| `Esc` | 关闭购买菜单 / 打开暂停菜单（切换阵营、难度、Bot 数量） |
| `Cmd + F`（macOS 应用） | 切换全屏 |

---

## 项目结构

```text
cs16-arena/
├── packages/shared/       # 共享 TypeScript 类型、武器参数、经济规则、端口与资源包契约
├── apps/web-classic/      # V3 Classic：Xash3D-FWGS + cs16-client + CSBot WASM 运行时与 VGUI 启动器
│   ├── public/engine/     # 预构建 Xash3D-FWGS、WebGL2/Soft 渲染器、cs16-client 与 ReGameDLL/CSBot WASM
│   ├── src/engine/        # 虚拟文件系统挂载、Pointer Lock 桥接、分块 IndexedDB 资源缓存
│   └── src/ui/            # 经典 VGUI 启动器、25 张地图目录、浮动控制台与键位绑定
├── apps/web/              # V2 重制版：Vite + Three.js 引擎、玩法、AI、Web Audio、VGUI HUD 与 Vitest 测试
│   ├── src/engine/        # Dust2 建筑结构、地图装饰、AABB/受击框物理、PBR 纹理、第一人称视图模型
│   ├── src/gameplay/      # 对局状态机、伤害/散布计算、Bot AI 导航
│   ├── src/audio/         # 程序化 Web Audio 合成器（武器、C4、无线电、脚步声）
│   ├── src/ui/            # 经典 CS 1.6 VGUI 大厅、三栏购买菜单、琥珀色 HUD、SVG 图标
│   └── tests/             # Vitest 自动化单元测试
├── apps/macos/            # 原生 Swift + WKWebView 外壳与本地回环 HTTP 服务
├── scripts/
│   ├── fetch-cs16-assets.sh   # 通过 DepotDownloader 拉取并打包本地 GoldSrc valve.zip（已 gitignore）
│   ├── start-web-classic.sh   # 构建并在 http://127.0.0.1:4174 启动 V3 Classic
│   ├── verify-web-classic.mjs # 无头 Chromium WebGL2 端到端测试与 5 场景经典截图校验
│   ├── start-web.sh           # 构建并启动 V2 重制版 Web 预览服务（端口 4173）
│   ├── build-mac.sh           # 构建前端包、生成 AppIcon.icns、编译并签名 .app
│   ├── verify-mac.sh          # CS 1.6 Arena.app 签名校验与本地回环 HTTP 验证
│   └── verify-v2.mjs          # 无头 Chromium WebGL 多场景截图与零报错检查
└── docs/screenshots/      # 真实运行时验收截图（classic-*.png、web-*.png、mac-app.png）
```

---

## 验证与测试

运行完整校验套件：

```bash
pnpm typecheck && pnpm build && pnpm build:classic && pnpm test
```

最近一次实测通过项：
- `pnpm typecheck` —— `@cs16/shared`、`@cs16/web` 与 `@cs16/web-classic` TypeScript 类型检查全部通过（`tsc --noEmit`）。
- `pnpm test` —— **6 个 Vitest 测试套件，26 项测试全部通过**（武器规格、V2 视图模型与 `de_dust2` 架构、伤害/护甲/爆头计算、经济与连败递进、AABB 碰撞/射线/烟雾视线、路点连通性、C4 安放/拆除/引爆生命周期、Bot AI 视野与导航）。
- `pnpm build && pnpm build:classic` —— Vite 生产包干净输出至 `apps/web/dist` 与 `apps/web-classic/dist`。
- `node scripts/verify-web-classic.mjs` —— 基于 `apps/web-classic/dist`（隔离 QA 端口 `4189`）的无头 Chromium WebGL2 端到端验证通过：确认启动器 25 张地图、`de_dust2` + ZBot 5v5 启动、CT 出生手持 USP `.45`、购买菜单（`B`）、第一人称 V-Model 移动以及实战开火/击杀播报，全程 `0` 控制台错误、`0` 页面错误、`0` HTTP 错误。
- `bash scripts/build-mac.sh` 与 `bash scripts/verify-mac.sh` —— 完成编译与 ad-hoc 签名（`codesign --verify --deep --strict`），实测启动 `dist/CS 1.6 Arena.app` 并验证 `127.0.0.1` 回环静态资源服务零报错。
- `node scripts/verify-v2.mjs` —— 验证全部 10 个 V2 WebGL 场景，`0` 控制台错误、`0` 页面错误、`0` HTTP 错误。
