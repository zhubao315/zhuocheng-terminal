# 拙诚日课 · 设备兼容矩阵

> 版本基准：v2.1.4（版本单一真源见 `version.json`）
> 更新：2026-12-09（V2.5 PWA 多端版）
>
> 本文件**如实标注**每一项的验证方式与环境，不把"模拟器通过"当成"真机通过"。
> 验证分三级：**真机**（物理设备）／**模拟器**（无头 Chrome 设备模拟，虚机）／**未验证**。

## 一、验证等级说明

| 等级 | 含义 | 证据 |
|---|---|---|
| ✅ 真机 | 在实际物理设备上跑过完整功能 | 历史 QA 脚本 + 真机截图（`promotion/screens/phone/`） |
| 🧪 模拟器 | 在无头 Chrome + CDP 设备模拟下跑过，非物理设备 | `promotion/*-qa/report.json` + 截图 |
| ⬜ 未验证 | 本轮未跑，不声称兼容 | — |

## 二、矩阵

### 2.1 物理设备（真机）

| 设备 / 环境 | 分辨率 | 形态 | 等级 | 说明 |
|---|---|---|---|---|
| 红米 Note 2 · LineageOS 16 · PhoneBox WebView | 1920×1080 | 横屏信息屏 | ✅ 真机 | v2.1.4 历史验证：六栏目手动切换、金句 20s／伴读 40s 换新、日课点选打卡、配置面板开关均通过。截图 `promotion/screens/phone/` |
| 红米 Note 2 · 竖屏 | 1080×1920 | 竖屏 | ✅ 真机 | v2.1.3／v2.1.4 历史验证：320px 紧凑布局前的竖屏基线；V2.2 的 320px 修复为模拟器验证，**未在真机复测** |
| Redmi K70 · HyperOS | — | 手机 | ⬜ 未验证 | 历史记录仅安装失败 `-124`，未做功能验证 |

### 2.2 手机视口（模拟器／虚机）

| 视口 | 代表设备 | 等级 | 验证项 | 结果 |
|---|---|---|---|---|
| 320×691 | 窄屏安卓 | 🧪 模拟器 | 信息屏六栏目 + 完整模式七页 + 配置面板 | 90/90 通过（修复 320px 溢出后），0 JS 错误 |
| 375×810 | iPhone SE 类 | 🧪 模拟器 | 同上 | 通过 |
| 390×844 | iPhone 14 类 | 🧪 模拟器 | 同上 | 通过 |
| 430×932 | 大屏手机 | 🧪 模拟器 | 同上 | 通过 |

> 证据：`promotion/responsive-qa/report.json`、截图 `promotion/responsive-qa/*.png`

### 2.3 平板视口（模拟器／虚机）

| 视口 | 代表设备 | 等级 | 验证项 | 结果 |
|---|---|---|---|---|
| 820×1180 | iPad 竖屏 | 🧪 模拟器 | 信息屏六栏目 + 完整模式 + 配置面板 | 74/74 通过（三种平板合计），0 JS 错误 |
| 1194×834 | iPad 横屏 | 🧪 模拟器 | 同上 | 通过 |
| 768×1024 | iPad mini 竖屏 | 🧪 模拟器 | 同上 | 通过 |

> 证据：`promotion/tablet-qa/report.json`、截图 `promotion/tablet-qa/*.png`

### 2.4 PWA / 浏览器

| 环境 | 等级 | 验证项 | 结果 |
|---|---|---|---|
| Chromium（无头，模拟 GitHub Pages 子路径 `/zhuocheng-terminal/`） | 🧪 模拟器 | manifest 资源 200、图标齐全、SW 注册与 scope、13 项应用壳缓存、**真实停服后离线启动**、零外部依赖 | 32/32 通过 |
| Chrome / Edge 桌面安装 PWA | ⬜ 未验证 | beforeinstallprompt 实际安装流程、桌面快捷方式启动 | 静态接入完成，未做真实安装 |
| iOS Safari「添加到主屏幕」 | ⬜ 未验证 | standalone 启动、状态栏、safe-area 实际表现 | 已加 `apple-mobile-web-app-*` meta 与 `env(safe-area-inset-*)` 叠加（静态 QA 通过），**未在 iOS 真机验证** |
| 安卓 Chrome PWA | ⬜ 未验证 | 安装与离线启动真机流程 | 待真机验证 |

### 2.5 打包 / 分发

| 产物 | 等级 | 说明 |
|---|---|---|
| `docs/offline.html`（网页单文件） | 🧪 模拟器 | 构建期注入版本、零外部依赖、语料内嵌 999+999，各视口 QA 通过 |
| APK v2.1.4（PhoneBox 承载） | ✅ 真机 | 2,456,840 字节，SHA `0e315dd5…6c446`，红米 Note 2 历史验证；**本轮 V2.5 未重打 APK** |
| PWA 缓存版本 `zc-shell-2.1.4` | 🧪 模拟器 | 真实停服离线启动通过 |
| Capacitor 原生壳（V3.0） | 🧪 模拟器 + ✅ 云端编译 | `apps/mobile/www/index.html` 与 `docs/offline.html` 字节一致、ZC/999 金句/DeviceAdapter/六栏目正常、零外部依赖（6/6）；Android 与 iOS 双端工程均由云端 runner 编译通过 |
| Capacitor Android APK/AAB | ✅ 云端构建（未真机） | Tag `v3.0.0`：`assembleRelease` / `bundleRelease` / `apksigner verify` 全 success；APK 3,296,570 B（SHA `6929ab46…ea11`）含 v2 签名块，AAB 3,151,391 B；GitHub Release 已发布 |
| iOS Xcode 工程 | ✅ 云端编译（未真机） | `macos-15` + Xcode：`cap sync ios` → SPM 解析 → `xcodebuild` 模拟器构建 success，产出未签名 simulator IPA；真机 IPA 需 Apple 开发者签名，未验证 |
| 原生常亮开关 | 🧪 模拟器验证（未真机） | `Capacitor.nativePromise('KeepAwake', 'keepAwake'\|'allowSleep')` 真正接线；配置面板开关 + 启动/保存/复位/前后台释放；QA 14/14 含 mock 原生环境断言；真机效果未验证 |

## 三、本轮（V2.5）发现并修复的真实缺陷

1. **Service Worker scope 判断错误（P0）**：`url.pathname.indexOf(self.registration.scope)` 拿路径比完整 URL，永远不匹配，导致 SW 从不 `respondWith`。在线时被网络掩盖，离线时白屏。修复为 `new URL(scope).pathname` 后比较。证据：修复前离线 3 项失败、修复后 32/32 通过。
2. **iOS 安全区未叠加**：信息屏 padding 只用用户配置的 `--safe-top`，未叠加 `env(safe-area-inset-top)`，刘海屏 standalone 模式会遮挡顶栏。已修复并在产物静态 QA 中校验。

## 三之二、V3.0 原生构建发现并修复的真实缺陷

1. **Android CI 从未产出任何 APK（P0）**：`android.yml` 在签名 Secrets 为空时直接 `exit 1`，而 `build.gradle` 仅在 `keystore.properties` 存在时才定义 release 签名，导致打 Tag 必然失败且 `app-release.apk` 不存在。修复为「有 Secrets 用正式密钥 / 无 Secrets 生成 CI 自签临时证书」双模式，两种情况都产出可安装包，并补充 artifact 上传。
2. **`setup-android@v3` 使整个 job 中止**：该 action 内部 `sdkmanager` 尝试更新已废弃的 `tools` 包失败（`Failed to find package 'tools'`），后续 14 步全部 skipped。GitHub-hosted runner 本就预装 Android SDK，移除该 action，改用 runner 自带 SDK 补齐 platform/build-tools。
3. **原生常亮实际未生效**：Capacitor 8 用 ESM `registerPlugin`，`window.Capacitor.Plugins` 全局已不存在，原检测永远不命中。修复为走 native-bridge 注入的 `Capacitor.nativePromise(plugin, method, opts)`，并保留插件缺失时回退 Web Wake Lock。
4. **iOS `Package.swift` 的 Windows 反斜杠路径**：本机在 Windows 生成工程，本地依赖路径写成 `..\..\..\node_modules\...`，SwiftPM 在 macOS 下无法解析。CI 强制重生成并规范化为 POSIX 分隔符。
5. **SPM 版本 tag 与 npm 包不同步**：`capacitor-swift-pm` 无 `8.3.8` tag（8.3.x 最高 `8.3.7`，经 GitHub API 核实），`xcodebuild -resolvePackageDependencies` 直接失败。映射为同 minor 的 `8.3.7` 后编译通过。
6. **iOS 打包路径层级错误**：`-derivedDataPath ../../../dist/derived` 从 `apps/mobile/ios/App` 只退到 `apps/`，与打包步骤的仓库根 `dist/` 不一致。改用 `$GITHUB_WORKSPACE` 绝对路径。

## 四、复现命令

```bash
# 响应式（手机视口）
node promotion/responsive_qa.mjs

# 平板视口 + iOS safe-area 静态检查
node promotion/tablet_qa.mjs

# PWA（自管服务器，真实停服离线验证）
node promotion/pwa_qa.mjs

# 逻辑回归
node promotion/logic_qa.mjs

# V3.0：DeviceAdapter + Capacitor 工程骨架
node promotion/device_adapter_qa.mjs
node promotion/capacitor_shell_qa.mjs

# 构建产物门禁（跨平台，CI 可跑）
python -X utf8 tools/build_offline_bundle.py
python -X utf8 tools/sync_capacitor_www.py
python -X utf8 -m unittest discover tests -v

# V3.0 云端原生构建（GitHub Actions）
#   Android：推送 tag v* 或 dispatch .github/workflows/android.yml
#   iOS   ：推送 tag v* 或 dispatch .github/workflows/ios.yml（macos-15 runner）
#   产物  ：Actions artifact + GitHub Release（Android）
# git 传输被代理阻断时的批量推送
python -X utf8 promotion/api_push_tree.py "提交信息"
```

> 以上浏览器 QA 依赖本机 Chrome（脚本内路径为 Windows），属**桌面 Chromium 设备模拟**，
> 不等同物理设备。真机项以历史验证记录为准，新增修复需在真机复测后再升级本表等级。
