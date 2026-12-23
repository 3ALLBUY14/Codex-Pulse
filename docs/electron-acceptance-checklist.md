# Windows Electron 离线烟测与实机验收清单

本清单用于在不改动官方 Codex 客户端、不连接真实账号、不触碰系统剪贴板与真实 `~/.codex` 会话数据的前提下，在 Windows 原生 Electron 44 / 45 环境重复验证 Codex Pulse 挂载链路，并补充自动化无法覆盖的实机人工检查项。

---

## 一、独立 Electron 44 / 45 离线烟测（可重复执行）

### 1. 前置准备
1. 先构建最新注入包（确保 `< 900 KiB`）：
   ```powershell
   node build.cjs
   ```
2. 准备本地 `electron.exe`（Electron 44 或 45，路径通过参数或环境变量传入，脚本内零硬编码路径）。

### 2. 一键运行方式（推荐）
所有隔离数据（`userData`、`sessionData`、`logs`、`crashDumps`、`tmp`、模拟素材 `fixture` 与结果报告 `result.json`）都会落在指定的 `草稿` 子目录下，不会污染真实用户目录：

```powershell
# 方式 A：命令行参数传入 electron.exe 与隔离目录
node tests/electron_smoke.cjs `
  --electron "<你的 electron.exe 路径>" `
  --work-dir "草稿\electron-smoke-e44"

# 方式 B：通过环境变量切换 Electron 44 / 45
$env:PULSE_ELECTRON_EXE = "<你的 electron-45.exe 路径>"
node tests/electron_smoke.cjs --work-dir "草稿\electron-smoke-e45"
```

### 3. 分步运行方式（先导出素材再直接调用 Electron）
```powershell
python -B tests/export_electron_fixture.py --out-dir "草稿\electron-smoke-manual"
& "<你的 electron.exe 路径>" tests/electron_smoke.cjs --work-dir "草稿\electron-smoke-manual"
```

### 4. 自动化已覆盖的核验点（结果见 `<work-dir>\result.json`）
- **完全离线与零副作用**：`app://-/` 仅由 `protocol.handle` 提供本地模拟页面，拦截所有外网请求并拒绝所有权限；页面内已桩隔离 `navigator.clipboard` 与 `execCommand`。
- **双隐藏窗口挂载与隔离**：同时挂载宽窗（`1860×940`）与矮窗（`1366×580`），验证各自 `uiThread`、快照与纯内存待发队列互不串扰。
- **重载与非工作台路由防护**：`reload()` 后单根干净重注入并清空内存队列；跳转 `app://-/other.html` 时零挂载、零快照推送，返回 `app://-/index.html` 自动恢复挂载。
- **菜单避让与 CDP 焦点**：验证下半屏 `role="listbox"`（`top=455`）让右栏避让、正文侧 `listbox` 让轮次导轨避让，并在消失后自动恢复；验证 `webContents.debugger` CDP 焦点命令周期。
- **多缩放因子布局（`100% / 125% / 150%`）**：各缩放下原生发送按钮均可命中、无矩形重叠，`150%` 时右栏自动折叠。
- **有界卸载销毁**：`teardownAndStop()` 后双窗口均无残留 `#codex-pulse-root`，挂载标记复位为 `false`。

---

## 二、无法由自动化替代的 Windows 实机验收清单

以下场景强依赖真实操作系统、硬件 GPU、输入法或官方客户端行为，发布前请在真实 Windows 10 / 11 环境逐项手工勾选：

- [ ] **微信截图与多格式剪贴板粘贴**：用微信/系统截图工具截图后，在真实 Codex 输入框内右键点击「粘贴」，确认图片附件正常进入输入框且不重复粘贴；复制普通文本及资源管理器文件分别核对。
- [ ] **中文输入法（微软拼音 / 搜狗等）组合输入**：在输入框与快捷词库面板内进行拼音选词，按 `Enter` 确认候选词时不误触发发送或队列入队。
- [ ] **系统 DPI 缩放与多屏切换**：在 Windows `125% / 150% / 175%` 缩放及高分屏/副屏之间拖动窗口，确认右栏、轮次导轨、悬浮条与像素伙伴无裁切、不遮挡原生发送按钮与模型选择器。
- [ ] **真实硬件 WebGL2、睡眠唤醒与 GPU 驱动重置**：开启暗房动态壁纸与液态上下文仪，验证锁屏/睡眠唤醒或切换外接显示器后无黑屏、无持续报错，失焦后 GPU 占用正常下降。
- [ ] **官方 Codex 原生交互与侧聊共生**：打开官方模型下拉框、设置弹窗、右键菜单、右侧摘要抽屉与侧边对话（Side Chat），确认插件右栏与导轨自动让路、点击直达原生控件。
- [ ] **CLI 与桌面客户端并存 + 多窗口**：在独立终端运行 Codex CLI 的同时启动官方 Codex 桌面双窗口，确认启动脚本不误判阻塞、双窗口会话与 Git Diff 独立刷新。
- [ ] **特殊路径安装、托盘与开机自启**：在含空格/中文路径下执行 `install.ps1` 安装/卸载/平滑重启，核对桌面快捷方式图标、托盘菜单状态刷新不吞提醒、退出托盘后无残留孤儿守护进程。
- [ ] **大规模真实历史与长时稳定性**：面对数百～数千份历史会话、大仓库 Git 状态与持续多小时运行，确认托盘不误重启守护、内存与 CPU 保持平稳、纯本地模式（关闭社区重置预测开关）无外部联网请求。
