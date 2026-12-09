# 更新日志

## v3.0.0 · V3.0 原生构建闭环（2026-12-09）· 3.0-3 / 3.0-4 / 3.0-5

**版本语义**：`v3.0.0` 是 V3.0 原生壳工程的发布里程碑标签；应用内部版本（`version.json`、`ZC_VERSION`、APK `versionName`）仍为 `2.1.4`，Web Core 单一真源未变。两者标识不同维度，不构成版本分裂。

上一轮将 3.0-3/4/5 判为「本机无法构建」并停在工程配置层；本轮重新验证约束后，改走 **GitHub Actions 云端 runner 真正编译**，把 3 项全部做出可验证产物。

- **3.0-3 Android APK/AAB 真正产出（✅ 云端构建）**：定位并修复两处阻塞——① `android.yml` 在 Secrets 为空时直接 `exit 1`，改为「有 Secrets 用正式密钥 / 无 Secrets 生成 CI 自签临时证书」，两种情况都产出可安装包；② `android-actions/setup-android@v3` 因更新已废弃的 `tools` 包失败，改用 runner 自带 SDK。Tag `v3.0.0` 触发后 `bundleRelease`/`assembleRelease`/`apksigner verify`/artifact 上传全部 success。**GitHub Release v3.0.0 已创建**，`zhuocheng-daily-v3.0.0.apk` 3,296,570 字节（SHA-256 `6929ab46…ea11`）、`.aab` 3,151,391 字节（SHA-256 `9a322538…5a9b`），含 v2 APK Signing Block。包名 `daily.zhuocheng.app`，minSdk 24 / targetSdk 36。
- **3.0-4 iOS Xcode 工程 + macOS CI（✅ 工程生成 / 云端编译）**：`npx cap add ios` 生成完整工程（`Info.plist` 显示名「拙诚日课」、bundle id `daily.zhuocheng.app`、iOS 15+、iPhone+iPad、LaunchScreen、Assets.xcassets、SPM `Package.swift` 含 KeepAwake 插件）；新增 `.github/workflows/ios.yml`，在 `macos-15` runner 上 `cap sync ios` → SPM 解析 → `xcodebuild` 模拟器构建 → 打包未签名 IPA → SHA-256 → artifact。修复两类真实缺陷：Windows 生成的 `Package.swift` 反斜杠路径在 macOS 无法解析（CI 强制重生成 + 规范化）；`capacitor-swift-pm` 的 git tag 发布滞后于 npm（`8.3.8` 不存在，8.3.x 最高 `8.3.7`，映射同 minor 版本）。
- **3.0-5 原生常亮真正接线（🧪 模拟器验证）**：修正 `web/core/device-adapter.js` —— Capacitor 8 已无 `Capacitor.Plugins` 全局，改用 native-bridge 注入的 `Capacitor.nativePromise('KeepAwake', 'keepAwake'|'allowSleep')` 真正驱动原生插件；插件缺失静默回退 Web Wake Lock。配置面板新增「保持屏幕常亮」开关（默认关），启动/保存/恢复默认/前后台切换均按配置驱动，切后台释放、不承诺后台常亮。新增 `isNative`/`keepAwakeBackend`/`keepAwakeSupported` 与 `ZC.keepAwake` 接口供验证。QA 从 9 项扩到 **14/14**，含 mock 原生环境断言方法名与后端。
- **工程工具**：新增 `promotion/api_push_tree.py`（git 传输被代理阻断时，用 Git Data API 基于 base_tree 单次 commit 批量推送，支持二进制 blob）；`promotion/git_push_with_pat.py` 保留常规路径。
- **回归**：Python 28/28 + 产物门禁 6/6；6 套虚机模拟器 QA 合计 **228 项零失败**（响应式 90、逻辑 12、PWA 32、平板 74、设备适配 14、Capacitor 壳 6）。
- **诚实边界**：Android/iOS **真机安装与常亮真机效果未验证**；CI 自签证书仅用于可安装验证，非长期发布签名；iOS 产物为模拟器未签名 IPA，真机 IPA 需 Apple 开发者签名；`v3.0.0` 与旧 PhoneBox 包（包名 `net.oxog.phonebox.deskpanel`）**不能覆盖安装**，数据须走 JSON 导出/导入迁移（见 `docs/11-v3-migration.md`）。另：`v3.0.0` Tag 触发时的 iOS run 使用修复前的 workflow，属历史失败记录；iOS 最终构建在 main 分支（含 workflow 修复）dispatch 验证全绿，Tag 未移动以免重构建改变已发布 APK 的 SHA。

## v2.1.4 V3.0 原生壳工程化（2026-12-09 续）· 一套 Web Core 双端复用

本轮完成 V3.0 中**不依赖原生构建工具**的全部工程任务。本机无 JDK/Gradle/Xcode，Android APK/AAB 与 iOS 工程**未构建、未真机验证**，交付的是可复现的工程配置与 CI 定义，如实标注。

- **Capacitor 工程骨架（3.0-1）**：新增 `apps/mobile/`（Capacitor 8.3.8，兼容本机 Node 22；9.x 需 Node 24 故不采用）。`tools/sync_capacitor_www.py` 把 `docs/offline.html` 同步为 `www/index.html`——**单一 Web Core，禁止双端重写业务**，字节一致门禁。`npx cap add android` 已生成真实 Gradle 工程（applicationId `daily.zhuocheng.app`，minSdk 24 兼容 Android 9）。模拟器 QA 6/6。
- **DeviceAdapter 能力抽象层（3.0-2）**：新增 `web/core/device-adapter.js`，统一 `getPlatform/keepScreenAwake/exportFile/importFile/shareFile` 五能力，Web 降级（Wake Lock / Blob 下载 / FileReader / Web Share）；`app.js` 的导出/导入已优先走该层并保留降级。模拟器 QA 9/9，零外部依赖。
- **原生常亮（3.0-5）**：集成 `@capacitor-community/keep-awake@8.0.1`（与 Capacitor 8 兼容）；Capacitor 8 插件经 ESM 注册，Web Wake Lock 降级在现代 WebView 可用；真机开关未验证。
- **Android CI（3.0-6）**：新增 `.github/workflows/android.yml`，Tag 触发 → JDK 21 + Node 22 + Android SDK 36 → 构建 Web Core → `npm ci` + `cap sync` → **Secrets 恢复签名 keystore（4 项，构建后清除）** → Gradle bundleRelease/assembleRelease → apksigner 验签 → SHA-256 → GitHub Release。YAML 语法校验通过；云端未实跑。
- **迁移评估（3.0-7）**：新增 `docs/11-v3-migration.md`，明确旧 PhoneBox 包与新 Capacitor 壳因**包名 + WebView origin 不同**，localStorage 不互通，必须走 V2.2 的 JSON 导出/导入桥接；旧包保留策略与用户话术。
- **诚实边界**：3.0-3/4/5 的 APK/AAB 构建、Xcode 工程、真机常亮均**未验证**（本机无 JDK/Gradle/Xcode）。工程配置就绪，待 CI 云端产出安装包后真机验证。

## v2.1.4 PWA 多端增强（2026-12-09 续）· V2.5 工程闭环

本轮完成 V2.5 PWA 多端版全部 7 项任务，仍用**无头 Chrome + CDP 设备模拟（虚机模拟器）**验证。版本号保持 v2.1.4，APK 未重打（签名指纹与 SHA 不变）；改动集中在网页产物、PWA 新文件与工程脚本。

- **PWA 可安装（2.5-1）**：新增 `docs/manifest.webmanifest`（相对路径适配 `/zhuocheng-terminal/` 子路径）与 6 个图标（`docs/icons/`，「拙」字印章风格，192/512/maskable/apple-touch/32/favicon），`tools/gen_pwa_icons.py` 可复现。offline.html 与 index.html 接入 manifest/图标链接。
- **Service Worker 离线缓存（2.5-2）**：新增 `web/pwa/sw.template.js`，构建期由 `version.json` 注入缓存版本生成 `docs/service-worker.js`。应用壳 Cache First、语料随版本内嵌、用户数据只走 localStorage（SW 不代理/不缓存/不上传）。**发现并修复 P0 缺陷**：`url.pathname` 与完整 `registration.scope` URL 比较永远不匹配，SW 从不 `respondWith`，在线被网络掩盖、离线白屏；修复为 `new URL(scope).pathname` 后比较。
- **子路径兼容（2.5-3）**：新增 `promotion/pwa_test_server.py` 严格模拟 GitHub Pages 子路径（根路径返回 404）；`promotion/pwa_qa.mjs` 校验全部资源 200、manifest 解析、图标齐全、SW scope 正确。
- **安装引导/更新提示/离线回退（2.5-4）**：新增 `web/pwa/pwa-client.js`→`docs/pwa-client.js`，http(s) 下注册 SW、显示安装提示、检测新版本刷新、离线状态；`file://`（APK WebView）下整体静默，不打扰信息屏。落地页加 PWA 安装说明。
- **iOS 适配（2.5-5）**：`viewport-fit=cover` + `apple-mobile-web-app-*` meta 就位；信息屏与顶栏 padding 叠加 `env(safe-area-inset-top/bottom,0px)`，刘海屏 standalone 不再遮挡。**iOS 真机未验证**，如实标注。
- **平板布局（2.5-6）**：新增 `promotion/tablet_qa.mjs`，820×1180 / 1194×834 / 768×1024 横竖屏信息屏六栏目 + 完整模式七页 + 配置面板，**74/74 通过、零 JS 错误**，截图见 `promotion/tablet-qa/`。
- **兼容矩阵（2.5-7）**：新增 `docs/DEVICE_MATRIX.md`，如实分真机 / 模拟器 / 未验证三级，不把模拟器通过当真机通过。

- **验证总结**：响应式 90/90、逻辑 12/12、PWA 32/32（真实停服后离线启动）、平板 74/74，合计 **208 项零失败**；Python 全套 28/28 + 产物门禁 6/6。全部为桌面 Chromium 设备模拟，真机项沿用 v2.1.4 历史记录。复现命令见 `docs/DEVICE_MATRIX.md`。

## v2.1.4 工程增强（2026-12-09 续）· 虚机模拟器验证 + 320px 响应式修复

本轮在**无真机 / 无原生 AVD** 环境下，用无头 Chrome + CDP 设备模拟（「虚机模拟器」）完成 V2.2 剩余三项任务；版本号仍为 v2.1.4，APK 未重打（签名指纹与 SHA 不变），改动集中在网页产物 `offline.html` 与工程脚本。

- **版本单一真源（2.2-1）**：新增 `version.json`（app/corpus/schema/cache 四版本），`tools/build_offline_bundle.py` 构建期注入 `window.ZC_VERSION` 到 `offline.html`，产物不再手工维护版本串；清理源码中残留的「2.0 / OFFLINE 2.0」标识（app.js 头注释、app.html 副标题、app.css 头注释）。产物门禁测试校验四处一致。
- **前端逻辑回归基线（2.2-5）**：新增 `promotion/logic_qa.mjs`（浏览器设备模拟，12/12：语料 999/999、选句索引、日期键、日课打卡往返、导入校验/覆盖/合并/回滚）与 `tests/test_build_artifact.py`（跨平台产物门禁，6/6：版本真源、零外部依赖、占位符、语料规模），接入 CI（现共 28 个 Python 测试通过）。
- **响应式基线审计（2.2-6）**：新增 `promotion/responsive_qa.mjs`，320/375/390/430px 竖屏信息屏六栏目 + 完整模式七页逐项检查。发现并修复 320px 真实缺陷：日课 12 条溢出 139px、档案七行溢出 15px、顶栏日期/品牌/时钟换行——为 ≤360px 竖屏增加紧凑媒体查询。复测 **90/90 通过、零 JS 错误、40 张截图**，图标/栏目条/提示完整可见。
- **验证方式**：全部为桌面 Chromium 设备模拟，非红米 Note 2 真机；真机项沿用 v2.1.4 历史验证记录，本轮未重新连接设备。复现命令见 `docs/10-v3-implementation-plan.md`「虚机模拟器」章节。

## v2.1.4 (2026-12-09) · V2.2 数据闭环：导入恢复 + 版本统一 + 深度审计

本次为分阶段升级的 **V2.2 第一批**，依据 `docs/09-v3-audit.md` 真实审计结论，只做数据安全与版本一致性修复，不重写现有功能。

- **数据恢复（P0）**：成长档案新增「从 JSON 恢复」入口。导入前做 schema 校验（版本 / 日期键 / 各字段结构），给出记录天数预览；用户选择「合并」（按日期并集，同日字段并集、静坐与省身拼接、绝不丢任一侧）或「覆盖」。导入前自动备份当前数据到独立 localStorage 键；校验失败或写入异常时回滚到导入前状态，绝不静默覆盖。`ZC.importData` / `ZC.validateImport` 已暴露供自动化测试。
- **版本标识统一（P0）**：`offline.html` 内部标题「全离线版 2.0」→「全离线版 2.1 信息屏」；`docs/07-releases.md` 版本行 v2.1.2→v2.1.4；修正 `tick()` 中与实现矛盾的过时注释。
- **深度审计与任务书**：新增 `docs/09-v3-audit.md`（基于真实源码 + 线上 HTTP 实测，修正测评文档三处过时观察，如实区分已实现 / 部分 / 未验证）与 `docs/10-v3-implementation-plan.md`（V2.2→V2.5→V3.0→V3.5→V4.0 分阶段任务书，含依赖关系与验收门禁）。
- **真机验证**：新增 `promotion/import_restore_qa.mjs`，红米 Note 2 WebView CDP 11/11 PASS（校验拒绝坏数据、合并并集、覆盖替换、坏数据不改状态、导入前备份）。
- **资产**：APK **2,456,840 字节**，SHA-256 `0e315dd5aa3dd6e11769506e29c444ab55462075402a82e16484508e5786c446`，签名指纹不变，可直接覆盖安装；发布包三份同步（`zhuocheng-offline-2.0.apk` / `zhuocheng-2.1.4.apk` / `拙诚日课-v2.1.4.apk`）。

## v2.1.3 (2026-11-25) · 品牌更名「拙诚日课」

- **信息屏日课打卡（2026-11-26 补）**：应反馈「日课打卡页面没法点选完成」——信息屏停在日课栏目时，**点击条目即打卡/取消**（打勾变色、toast 提示条目名与今日计数），点条目之外的空白处仍是左右翻页；日课屏新增操作提示行「点条目即打卡 · 点条目外空白处左右翻栏目」。红米 Note 2 真机逐项验证：打卡 4→5、取消恢复、点空白翻页、点栏目名直达均通过。打卡数据与完整交互模式同一份 localStorage，两模式互通。

- **品牌更名**：产品名「拙诚日课终端」全面更名「拙诚日课」，英文对应「ZhuoCheng Terminal」→「ZhuoCheng Daily」。覆盖落地页标题/导航/页脚、离线应用界面与导出文案、五个数据库名称、推文、宣传片文案、各脚本与文档共 30 处。
- **保持不变**：仓库与站点地址仍为 `zhuocheng-terminal`（GitHub 仓库不改名，Pages URL 不变）；APK 签名证书 CN 不变，签名身份延续，可直接覆盖安装；CHANGELOG 历史条目按历史原样保留。
- **资产**：APK 重新构建，签名指纹不变，可直接覆盖安装。

## v2.1.2 (2026-11-25) · 金句/伴读定时换新 + 字号收敛

- **信息屏定时换新（栏目仍手动切换）**：应反馈「金句 20 秒换一条、伴读 40 秒换一篇、字号小两号」——信息屏停在金句栏时每 **20 秒**自动换一条金句，停在伴读栏时每 **40 秒**自动换一篇；两处秒数均可在配置里改（0 = 关闭），底部栏目仍只靠左右滑动 / 点半区 / 点栏目名手动切换。
- **字号收敛**：信息屏默认字号 1.45 → **1.3**（约小两号）；旧设备保存的 1.45 与金句 10 秒会自动迁移到新默认值。
- **长按体验**：信息屏禁用文字选择（`user-select:none`），长按打开配置不再弹出系统「复制 / 分享 / 全选」菜单。
- **真机验证**（红米 Note 2 / LineageOS 16）：金句 840 → 571 → 270 → 945 连续按 20 秒换新；伴读 992 → 429 按 40 秒换新；配置面板开关正常，长按无选择菜单，控制台零异常。
- **落地页图片修复**：GitHub Pages 对中文文件名（如 `01-信息屏-每日金句.png`）返回 404，落地页七张真机截图一直是裂图——截图改用 ASCII 文件名（`01-quote.png` … `07-config.png`）并更新引用，线上校验逐字节一致。
- **矮屏档案栏修复**：成长档案在红米 Note 2 矮屏（1080×608）下标题与最后一行被裁切——压缩统计卡与七日行高度，标题、七日进度完整可见；七张真机截图全部按 v2.1.2 重新截取并更新落地页。
- **资产**：APK **2,454,841 字节**，SHA-256 `29f539b64821477f7d93031a770c8183fc8d5a797bcc96639996857dac07c8ec`，签名身份不变，可直接覆盖安装。

## v2.1.1 (2026-11-25) · 修复配置面板关不掉

- **Bug 修复**：真机反馈「多端配置保存/关闭不了，点关闭也不行」。根因是 `app.css` 里 `.cfg-panel{display:flex}` 的作者样式覆盖了浏览器对 `hidden` 属性的默认 `display:none`，导致配置抽屉从页面加载起就常驻显示且无法隐藏。新增全局规则 `[hidden]{display:none !important}` 一并修复 `.cfg-panel`、`.cfg-mask` 与 `.page` 等所有依赖 `hidden` 切换的元素。
- **真机验证**（红米 Note 2 / LineageOS 16）：冷启动直接进入金句信息屏、配置面板不再自动弹出；长按打开配置 → 点「关闭」正常收起回到金句屏。
- **资产**：APK 2,454,293 字节（该包未单独发布，已被 v2.1.2 取代），SHA-256 `91b0112ddd57e84c8e65da6ca0bb47265ac4cecf9de1ecf70fb49722f5922085`。

## v2.1.0 (2026-11-25) · 信息屏改为手动左右切换、默认停在金句

- **不再自动轮播**：应反馈「6 个栏目手动左右切换、默认停在金句栏目」，v2.0.1 的每 20 秒自动换屏被取消。信息屏现在是一块静态常亮屏：栏目不自动切换、内容也不自动换新，只有时钟在走；自动轮换（金句 180s / 伴读 600s / 微习惯每小时）只在「完整交互模式」保留。
- **顶部改为品牌名**：顶部中间的「纯离线 · 信息屏」标签换成「拙诚日课」，并去掉轮播进度条；顶部只保留日期 / 品牌 / 时钟一行，屏幕全部留给内容。
- **六栏目手动切换**：底部新增一行六个栏目按钮（金句 / 伴读 / 日课 / 习惯 / 静坐 / 档案），当前栏目高亮、点击直达；另支持左右滑动、点屏幕左/右半区、键盘 ← →。默认栏目可在配置里更改，默认「每日金句」，每次重开都回到默认栏目，不记住上次停留位置。
- **配置面板调整**：「每屏秒数」换成「默认栏目」下拉；「轮播模块」改称「显示栏目」，其勾选顺序即左右切换顺序（改用短栏目名，六个开关一行放下）；配置抽屉改为头部/按钮固定 + 中间内容独立滚动，矮屏下六个开关与保存按钮一屏可见、互不遮挡。
- **验证与资产**：新增 `promotion/screen_manual_qa.mjs`（默认金句、顶部品牌、无进度条、六栏目、不自动轮播、手动切换、默认栏目配置，全绿零异常）；真机验证默认 `quote`、等待 4.2 秒不跳、`screenNext → companion`、回金句，控制台零异常；七张真机截图、落地页 / README / `07-releases.md` / `08-offline-2.0.md` 同步。APK **2,463,627 字节**，SHA-256 `89bc6a704134896148cf25198a31d11f868fe7be9d0b14a979bcdb93c88da963`，签名身份不变可覆盖安装。

## v2.0.1 (2026-11-25) · 信息屏默认与多端配置

- **回退修正**：七页离线版在红米 Note 2 横屏下被顶部品牌栏与底部七项导航占用显示区域。v2.0.1 把默认形态改为全屏信息屏：顶底固定栏全部取消，屏幕留给内容；只保留一行极简状态线与进度条，底部提示 6 秒后淡出。
- **极少互动**：六类模块（金句 / 伴读 / 日课 / 微习惯 / 静坐 / 档案）自动轮播，每屏 20 秒可调；轻触换屏、向左/右滑换屏、双击暂停、长按配置；完整勾选 / 收藏 / 导出保留在可切换的「完整交互模式」，两种模式共用本机数据。
- **多端配置**：新增红米 Note 2 横屏 / 竖屏、平板大屏、桌面浏览器四套预设与「自动按方向」模式；可设置顶部/底部固定区域留白（0–240px）、字号、每屏秒数、主题和轮播模块；URL 支持 `?profile=` / `?mode=` 预览。
- **矮屏适配**：针对 1080×608 CSS 视口压缩日课网格与呼吸圈，十二课四列完整可见；配置抽屉保存按钮固定在底部。
- **验证与资产**：`promotion/screen_qa.mjs` 逐模块截图与配置验证零异常；红米 Note 2 真机自动轮播 `0 → 1` 验证通过；`docs/screens/` 七张真机图全部替换为信息屏形态，落地页 / README / `07-releases.md` / `08-offline-2.0.md` 同步。APK 2,462,693 字节，SHA-256 `5ced6f1c7f41a11e0e284f2116fef191250735889cd48d4218303227e487421d`，签名身份不变可覆盖安装。

## v2.0.0 (2026-11-25) · 全离线版 2.0（内容引擎搬进手机）

- **修正回退**：v1.4.4 只隐藏了 PhoneBox 的离线浮层，金句/伴读仍靠电脑端 `daily_hub.py` 推送，拔掉电脑后停在空状态。v2.0.0 把内容引擎、定时器和个人档案全部放进手机 WebView，**零电脑 / 零网络 / 零 API Key**。
- **单文件离线应用**：新增 `web/offline/{app.html,app.css,app.js}` 与 `tools/build_offline_bundle.py`，产出 `docs/offline.html`（约 573 KB），内联 999 金句 + 999 伴读 + 30 微习惯 + 12 日课；浏览器与 APK 共用同一份代码。
- **七页交互**：总览 / 金句（180s 轮换、暂停、翻阅、收藏、字号）/ 伴读（600s 轮换、原文+品读+今日一问）/ 日课（按日勾选、历史回看）/ 微习惯（三态记录）/ 静坐三省（计时+呼吸+省身）/ 成长档案（真实统计、Markdown 与 JSON 导出）；日间夜间主题。
- **本地存储**：`localStorage['zhuocheng.offline.v2']` 按日期保存日课、微习惯、静坐与笔记，收藏与设置一并持久化；历史只增不覆盖。
- **APK**：新增 `tools/build_offline_apk.py`，只替换 PhoneBox 基座 `assets/www/index.html`，彻底不再加载离线浮层；沿用原签名身份（指纹 `fe7a86a5…`），可覆盖安装。产物 `releases/zhuocheng-offline-2.0.apk`，2,456,494 字节，SHA-256 `dc56e5a59a6263df5965a2a11e0f38e51c8c66c59b9b75102c08947986b7c128`。
- **验证与资产**：`promotion/offline_qa.mjs` 无头浏览器逐页冒烟测试零异常；红米 Note 2 真机 adb 安装 + WebView CDP 七页截图替换 `docs/screens/`，落地页文案、下载入口、README、`docs/07-releases.md` 同步；新增 `docs/08-offline-2.0.md`。

## v1.4.4 (2026-11-25) · 离线纯净模式与真机实拍展示

- **离线纯净**：APK 内 `assets/www/style.css` 注入规则强制隐藏 PhoneBox 外壳的全部离线提示——`#offline`「电脑未连接」pill、`#wake`「唤醒电脑」按钮、`.offline-msg` / `.deck-offline::after` 内嵌占位提示，以及总览时钟卡状态行（改为「离线就绪」）。真机验证：离线状态下界面干净，无连电脑引导；保留全部 widget 与推送功能。签名身份不变（指纹 `fe7a86a5…`），可覆盖安装。
- **真机实拍**：落地页「终端展示」区改为 5 张红米 Note 2 真机截图（终端总览 / 页面导航 / 日课打卡 / 静坐三省 / 每日金句），1920×1080 原图，非电脑渲染。截图说明见 `promotion/screens/phone/README.md`。
- **推广资产**：新增 20 条推广推文与 OpenMotion 风格产品宣传片（20 秒 / 720p），落地页 Hero 区嵌入播放器。

## v1.4.3 (2026-11-25) · 审计问题修复与发布规范化

- **测试有效性**：`tests/test_hub.py` 修正语料路径为 `data/`，断言 999/999/30/12 与伴读原文一一对应；新增独立退避、微习惯时长校验（共 22 项测试）
- **中枢统计口径**：金句批次拆为全局批次号与每日组数/条数（跨日归零）；仅成功送达才计入已展示；伴读批次独立编号；推送事件记录 attempted/delivered/failed
- **推送与设备**：Pusher 退避按推送键独立计数；`PHONEBOX_DEVICE_SERIAL` 指定目标设备、所有 adb 命令统一 `-s`；硬件采集三态（supported/unavailable/error）
- **内容可信度**：30 条微习惯逐条标注真实时长（1–20 分钟）与分类，界面不再统一显示「2 分钟」
- **签名安全**：签名密钥缺失一半时失败关闭、不自动生成新身份；校验密钥与证书公钥匹配；`--fingerprint` 输出证书指纹
- **发布资产**：新增 `docs/07-releases.md`（SHA-256 / 签名指纹 / 兼容范围）、`requirements.txt`、GitHub Actions 质量流水线；Pages 首页新增在线体验 / 下载 APK / 查看源码三入口；README 与页面节奏统一为日常 180s/600s + 演示 10s/30s

## v1.4.2 (2026-11-24) · APK v2 签名（新系统兼容）

- **问题**：新手机（Android 11+）安装报「解析软件包时出现问题(33) packageInfo is null」——
  targetSdk 35 的应用按新系统强制要求必须携带 v2 签名，旧签名器只有 v1
- **新增 `scripts/sign_apk_v2.py`**：纯 Python 实现 APK Signature Scheme v2（无需 Java/apktool）：
  - v1(JAR) + v2 双签名，同一密钥；密钥持久化于 `.keys/`（已 gitignore），后续版本可覆盖升级
  - 布局与 apksig 实测一致：EOCD 指向真实 CD，验证器从 CD 前 24 字节 footer 反向定位签名块
  - 内容摘要：三段（条目区/完整CD/插入前EOCD）1MB 分块，块摘要 = SHA256(0xa5‖u32块长‖块)，
    顶层 = SHA256(0x5a‖u32块数‖各块摘要)
  - signer 结构：signedData(digests/certificates/additionalAttributes 各带长度前缀、
    证书逐条带长度前缀) + signatures(逐记录带前缀) + publicKey(SPKI)
  - 自带 `--verify` 自校验；真机验证通过（旧手机上仅因密钥不同拒绝覆盖安装，全新安装无碍）
- **签名方法**：`python scripts/sign_apk_v2.py <unsigned.apk> <signed.apk>`

## v1.4.1 (2026-11-24) · 发布资产与品牌统一

## v1.4.1 (2026-11-24) · 发布资产与品牌统一

- **品牌命名三者统一**：产品「拙诚日课终端 · ZhuoCheng Terminal」/ 仓库 `zhuocheng-terminal` /
  Pages `https://zhubao315.github.io/zhuocheng-terminal/`；README 增补命名与发布规范表
- **GitHub Pages 落地页**：新增 `docs/index.html`（hero 主张 + OFFLINE FIRST · ZERO API KEY 徽标
  + 999/999/12/30 数据带 + 01 产品理念 → 08 文档许可 八章节），部署自 `/docs` 目录
- **Pages 演示页**：`docs/preview.html` 独立适配 Pages 路径（data/ 优先、../data/ 回退、
  file:// 内置样例兜底），`docs/data/` 内嵌完整 999+999 语料，落地页内嵌手机框 iframe 实时演示
- **README 修订**：微习惯 14 → 30 条（与 v1.3 数据同步）、新增 Pages 部署三步说明、目录结构更新

## v1.4.0 (2026-11-24) · 工程稳定版

### 调度中枢 v2（daily_hub.py 全部重写）
- **调度解耦**：心跳 30s / 金句组 180s / 伴读组 600s / 微习惯 3600s / 硬件 120s / 提醒 900s，
  六个独立任务、独立周期，全部 `HEARTBEAT_INTERVAL` 等环境变量可配（docs/06-configuration.md）
- **变更推送**：Pusher 按内容哈希去重，内容未变不重发；断线指数退避（封顶 4×）+ 失败计数
- **时段感知**：晨读推立志/求知、午后推谨言/笃行、傍晚推自省、深夜推恬静/无常（PERIODS 六时段）
- **每日记录**：`records/YYYY-MM-DD.json` 按日独立落盘（金句组/微习惯/提醒/硬件/事件），
  只增不覆盖，与只读语料彻底分离
- **可靠运行**：单实例保护（.hub_pid + 存活检测）、日志轮转（1MB×2）、语料 mtime 缓存
- **CLI**：`--once --dry-run --check --doctor --version --demo --verbose`；
  `--demo` 保留金句 10s/伴读 30s 演示节奏
- ⚠️ 已知缺口：日课打卡勾选状态存于手机端 WebView，Agent 侧无回读接口（审计报告 P1-3），
  每日记录中如实标注 `checklist_note`

### 品读模式 UI（真机验证）
- **金句页**：中枢每 3 分钟推一组 10 句，组内 ‹上句/下句› 自由翻阅、⏸ 暂停轮换，
  徽标显示「组内 X/10」；新组到达时暂停不打扰
- **AI 伴读页**：重构为单屏阅读器——原文/出处/解读/今日一问同屏分层，
  5 条一组手动翻阅、可暂停，自动轮换不再打断阅读
- 总览磁贴文案更新，清理指向已删 home 页的磁贴与 quote-foot 历次部署重影副本

### 运维与质量
- **manage.py**：doctor / status / start / stop / restart / backup / install 一键运维
- **19 个单元测试**（选句去重/时段偏好/变更检测/记录封顶/单实例/配置），不依赖真机
- 审计报告 docs/04-audit-report.md、路线图 docs/05-improvement-roadmap.md、配置指南 docs/06-configuration.md
- SQLite 暂不引入：按日 JSON 每天不足 5KB，保留 V2.0 迁移路径

## v1.3.0 (2026-11-24)

### 专属应用形态
- **页面精简**：移除 PhoneBox 自带的 Home/AI/Work/System/Processes/Shortcuts/Music/Focus/World
  等页面，仅保留拙诚日课六页，总览置顶；应用冷启动默认显示总览
- **应用图标**：换为「拙诚」图标——深墨圆底 #0f1318 + 青色「拙」字 #2dd4bf + 金色打卡点
  #f59e0b；`tools/build_zhuocheng_apk.py` 一键完成改名+换图标
- 图标替换原理（见 `tools/find_icon.py`）：AndroidManifest `android:icon/roundIcon`
  资源 ID → resources.arsc 反查文件路径；自适应图标 BW.xml 前景 ic_launcher_fg
  与 legacy anydpi 配置的 Res_value **原地 4 字节改写**指向 res/J5.png，
  再替换 J5.png（432px 透明字形）与 5 张 tile/通知 PNG 字节
- res/ 目录资源名被混淆（HM.png 等短名），只能按 arsc 反查定位
- 构建链：`build_zhuocheng_apk.py`（改名+图标）→ `sign_apk.py`（v1 签名）
  → 卸载重装 + root 恢复 shared_prefs 免重新配对

## v1.2.0 (2026-11-24)

### 新栏目 · 静坐三省（替代骑行模式）
- 骑行模式退出栏目，槽位复用为「静坐三省」，贴合日课主题：
  - **主敬 · 呼吸引导**：吸 4s → 屏 2s → 呼 6s 圆圈缩放动画，一息 12 秒
  - **静坐 · 体验来复**：一键起坐计时，今日累计分钟存 localStorage 按日重置
  - **三省打卡**：为人谋而不忠乎 / 与朋友交而不信乎 / 传不习乎，触屏勾选每日清零
  - **日课轮读**：十二条全文每 15 秒轮换
- 兼容性：HTML 组件运行在 Chromium 80，`inset` 简写不可用（Chrome 87+），需展开写

### APK 改名 · 拙诚日课
- 启动器名称由 PhoneBox 改为「拙诚日课」：`tools/rebrand_apk.py` 纯 Python
  二进制补丁——AXML 字符串池（UTF-16）重建，替换 AndroidManifest.xml 中的
  字面 "PhoneBox"，无资源重编译；配合 `sign_apk.py` v1 签名
- 覆盖安装签名不一致（签名器每轮新密钥），需卸载重装 + root 恢复
  shared_prefs（pairing.xml）保持配对，页面配置在电脑端 Agent 不受影响

## v1.1.0 (2026-11-24)

### 金句页 · 品读语境
- 下半屏的「电量/亮度」硬件信息移除（用户不关心），替换为两张语境卡片：
  - **主题 · 出处**：中枢按关键词给每句金句标注主题词（空性/无常/拙诚/恒…18 类），
    并按来源判定文献类别（佛家/道家/儒家/明清格言/古典诗词…）
  - **时辰宜事**：按当前时辰推送「卯时晨读宜立志 / 未时日昳宜省身 / 亥时人定宜安歇」
    等七段宜事与小指引；附「今日已品 N 句」品读计数

### 定时中枢 · 提醒体系
- 新增 **日课提醒** 推送（`rike-reminder`）：每 15 分钟轮换一条，日课十二条各配
  「为什么（remind）+ 2 分钟怎么做（how）」，数据见 `data/rike_reminders.json`
- 微习惯库 **14 → 30 条**（`data/microhabits.json`），每条映射日课十二条
- 中枢页增至六行：日课提醒 / 微习惯 / 金句 / 电量 / 环境感知 / 心跳
- 中枢心跳新增：微习惯与日课提醒的进度、下次提醒倒计时

## v1.0.0 (2026-11-24)

首个公开版本。

### 语料
- 金句库扩容至 **999 条**（此前 42 条），43 个来源，零重复，平均 15.8 字
- AI 伴读库扩容至 **999 条**（此前 28 条）：原文 + 解读 + 今日一问 + 关联日课 + 主题标签
- 版权合规：现代著作（人类简史/十分钟冥想/生死疲劳/绿灯/梁永安的爱情课/焦虑的人）仅收录
  项目原创「主题转写」并明确标注，不冒用原文
- `tools/build_corpus.py` 固定种子构建，`tools/validate_corpus.py` 全量校验
  （数量/重复/schema/长度/版权白名单）

### 终端
- 总览页六磁贴一键切换五个阶段
- 金句/伴读长文本自动换行（替换 push 组件的 nowrap+省略号）
- 金句 10 秒随机轮换（不重复）、伴读 30 秒轮换、微习惯 60 分钟轮换、硬件 90 秒采集
- 中枢心跳信息：运行时长 / 今日推送计数 / 连接方式（WiFi adb 或 USB）/ 轮换进度 / 下次采集倒计时
- WiFi adb 断线自动重连，拔掉数据线照常采集
- WebView「版本过旧」黄条去除方案（见 docs/02-phonebox-pitfalls.md）

### 工具
- v1 APK 签名器 `sign_apk.py`（纯 Python，cryptography 实现）
- 脚本全部参数化：`PHONEBOX_API` / `PHONEBOX_ADB` / `PHONEBOX_WIFI_ADB` / `PHONEBOX_DATA_DIR`
