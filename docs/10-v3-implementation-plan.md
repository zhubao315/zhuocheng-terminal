# 10 · V2.2 → V2.5 → V3.0 分阶段工程实施任务书

> 编制日期：2026-12-09
> 依据：`docs/09-v3-audit.md` 真实审计结论 + 外部深度测评 11 组提示词
> 原则：**不自顶重写、不破坏离线能力、不丢用户数据、每阶段独立可验收**

---

## 0. 依赖关系总览

```
V2.2 稳定与统一  ──┬──> V2.5 PWA 多端 ──> V3.0 原生 App ──> V3.5 成长系统 ──> V4.0 可选同步
   (数据闭环)      │      (安装/离线)        (iOS/Android)      (产品深化)         (跨设备)
                   └──> 全阶段共用：CI 扩展 + 设计 Token + 版本单一真源
```

**硬约束**：V2.5 必须在 V2.2 数据闭环完成后启动；V3.0 必须在 V2.5 PWA 稳定后启动。不得并行跳转。

---

## V2.2 · 稳定与统一版（最高优先级）

**目标**：把现有产品做扎实，消除测评指出的 P0 数据风险与版本混乱。

| 编号 | 任务 | 修改文件 | 依赖 | 交付物 | 验收门禁 |
|---|---|---|---|---|---|
| 2.2-1 ✅ 已完成（2026-12-09） | 建立版本单一真源 `version.json`（app/corpus/schema/cache 四版本），构建期注入产物 | `version.json`(新)、`tools/build_offline_bundle.py`、`web/offline/app.html` | — | 一处改版本，四处同步 | 已验证：产物 `window.ZC_VERSION` 与文件一致；源码残留 2.0 标识已清理 |
| 2.2-2 | 统一现有版本标识：`offline.html` 标题 2.0→2.1、`07-releases.md` v2.1.2→v2.1.3 | `web/offline/app.html`、`docs/07-releases.md` | 2.2-1 | 标识一致 | 官网 / README / 产物 / CHANGELOG 四处一致 |
| 2.2-3 | **实现数据导入恢复**：FileReader → schema 校验 → 预览 → 合并/覆盖 → 回滚 | `web/offline/app.html`、`web/offline/app.js` | — | 双向数据通道 | 导出→清空→导入→数据逐字段一致 |
| 2.2-4 | 迁移前自动备份 + 幂等迁移 + 失败回滚 | `web/offline/app.js` | 2.2-3 | 安全迁移 | 旧 v2 数据迁移无损，重复迁移不重复 |
| 2.2-5 ✅ 已完成（2026-12-09） | 前端单元测试基线（选句/日期/统计/迁移/导出导入） | `promotion/logic_qa.mjs`(新)、`tests/test_build_artifact.py`(新)、`.github/workflows/ci.yml` | — | 前端回归保护 | 浏览器级逻辑 QA 12/12 通过；产物门禁 6/6 通过并接入 CI（共 28 Python 测试通过） |
| 2.2-6 ✅ 已完成（2026-12-09） | 响应式基线审计：320/375/390/430px 截图与溢出检查 | `promotion/responsive_qa.mjs`(新)、`web/offline/app.css` | — | 视觉回归基线 | 修复 320px 竖屏日课溢出 139px / 档案溢出 15px；复测 90/90 通过、零 JS 错误、40 张截图 |
| 2.2-7 | 更新路线图与仓库治理文档（ARCHITECTURE / ROADMAP / PRIVACY / DATA_SCHEMA） | 根目录 + `docs/` | — | 工程形象 | 链接有效、状态如实 |

**V2.2 验收标准**（对齐测评 10.1）：

- [x] 官网、源码、APK 对应同一版本（v2.1.4；version.json 单一真源已注入产物）
- [x] 现有日课与收藏迁移无损（逻辑 QA 覆盖）
- [x] 断网后核心功能正常（产物门禁零外部依赖 6/6）
- [x] 导出后**可完整恢复**（导入校验/覆盖/合并/回滚 4 项通过）
- [x] 320px 起无布局溢出（响应式 QA 90/90，修复两处真实溢出）
- [x] 核心业务回归测试通过（Python 28/28 + 浏览器逻辑 12/12）
- [ ] 红米 Note 2 继续验证通过（本次无真机连接，沿用 v2.1.4 历史真机记录，未复测）
- [x] 信息屏保持安静、手动切换体验（响应式 QA 六栏目逐项通过）

---

## V2.5 · PWA 多端版

**目标**：让应用在浏览器可安装、可离线、覆盖手机 / 平板 / 桌面。

| 编号 | 任务 | 修改文件 | 依赖 | 交付物 | 验收门禁 |
|---|---|---|---|---|---|
| 2.5-1 | `manifest.webmanifest` + 图标 + 启动画面 | `docs/manifest.webmanifest`、`docs/icons/`、`web/pwa/` | 2.2-1 | ✅ 完成 | 6 图标 + manifest，模拟器校验 200/解析通过；真机安装未验证 |
| 2.5-2 | `service-worker.js`：应用壳 Cache First、语料版本化、用户数据只走 localStorage | `web/pwa/sw.template.js`→`docs/service-worker.js` | 2.5-1 | ✅ 完成 | **真实停服后离线启动通过**（32/32）；修复 scope 路径判断 P0 缺陷 |
| 2.5-3 | 正确处理 GitHub Pages 子路径 `/zhuocheng-terminal/`，禁止根目录请求 | `promotion/pwa_test_server.py`、`pwa_qa.mjs`、`docs/index.html` | 2.5-2 | ✅ 完成 | 子路径资源全 200、根路径 404、SW scope 正确 |
| 2.5-4 | 更新提示 + 安装引导 + 离线回退页 | `web/pwa/pwa-client.js`→`docs/pwa-client.js`、`docs/index.html` | 2.5-2 | ✅ 完成 | file:// 静默；http 下注册 SW/安装引导/更新提示/离线状态 |
| 2.5-5 | iOS Safari 适配：`viewport-fit=cover`、safe-area、standalone、分享导出 | `web/offline/app.html`、`app.css` | 2.5-1 | 🧪 静态+模拟器 | `env(safe-area-inset-*)` 叠加已加；**iOS 真机未验证** |
| 2.5-6 | 平板双栏 / 三栏响应式布局、横竖屏自适应 | `web/offline/app.css`、`promotion/tablet_qa.mjs` | 2.2-6 | ✅ 完成 | 820×1180、1194×834、768×1024 共 74/74 通过、0 JS 错误 |
| 2.5-7 | Swift / Chrome / Edge / iPadOS 兼容性验证矩阵 | `docs/DEVICE_MATRIX.md` | 2.5-5 | ✅ 完成 | 如实标注真机/模拟器/未验证三级，见矩阵 |

**V2.5 验收标准**（诚实标注）：

- [x] 平板横竖屏布局合理、无溢出（模拟器 74/74）
- [x] 所有资源路径在子路径下 200（PWA QA 32/32，根路径 404）
- [x] 用户数据不因缓存更新丢失（数据只走 localStorage，SW 不代理）
- [x] 离线启动成功（真实停服后 SW 接管，Chromium 模拟器验证）
- [ ] Android Chrome 真机安装 + 离线启动（**未验证**，仅模拟器）
- [ ] iOS Safari 真机添加到主屏幕 + 离线启动（**未验证**，仅静态 meta/safe-area 校验）

**本轮修复的真实缺陷**（由模拟器 QA 发现）：
1. **SW scope 判断错误（P0）**：`url.pathname` 与完整 `registration.scope` URL 比较，永远不匹配，SW 从不 `respondWith`，在线被网络掩盖、离线白屏。修复为 `new URL(scope).pathname` 后比较。
2. **iOS 安全区未叠加**：信息屏 padding 未含 `env(safe-area-inset-top/bottom)`，刘海屏 standalone 会遮挡顶栏，已补。

---

## V3.0 · iOS / Android 应用版

**目标**：正式原生壳，保留 PWA 作为浏览器入口。

| 编号 | 任务 | 依赖 | 交付物 | 验收门禁 |
|---|---|---|---|---|
| 3.0-1 | Capacitor 工程初始化，复用统一 Web Core，禁止双端重写业务 | 2.5 | ✅ 完成 | `apps/mobile/` Capacitor 8.3.8 + 真实 Android/iOS 工程；www 由 `sync_capacitor_www.py` 从 docs 单一真源同步；模拟器 QA 6/6，字节一致 |
| 3.0-2 | DeviceAdapter：`keepScreenAwake` / `getPlatform` / `exportFile` / `importFile` / `shareFile` | 3.0-1 | ✅ 完成 | `web/core/device-adapter.js`，Web 降级 5 能力；QA 14/14；app.js 导出/导入已接线 |
| 3.0-3 | Android APK / AAB：Gradle 构建、签名分离 | 3.0-2 | ✅ 云端构建完成 | 修复 CI 两处阻塞（Secrets 空直接退出 / `setup-android` 更新废弃 `tools` 包失败）；Tag `v3.0.0` 触发 `assembleRelease`/`bundleRelease`/`apksigner verify` 全 success，**GitHub Release 已发布**：APK 3,296,570 B / AAB 3,151,391 B，包名 `daily.zhuocheng.app`，minSdk 24 |
| 3.0-4 | iOS Xcode 工程：iPhone / iPad、安全区、启动屏 | 3.0-2 | ✅ 工程生成 + 云端编译 | `cap add ios` 生成完整工程（Info.plist / LaunchScreen / Assets / SPM）；`.github/workflows/ios.yml` 在 `macos-15` runner 完成 `cap sync ios` → SPM 解析 → `xcodebuild` 模拟器构建 → 未签名 IPA；修复 SPM tag `8.3.8`→`8.3.7` 与 Windows 反斜杠路径 |
| 3.0-5 | 原生常亮开关（前台可选，不承诺后台无限运行） | 3.0-2 | 🧪 接线完成，模拟器验证 | 修正 `Capacitor.Plugins` → `Capacitor.nativePromise('KeepAwake',...)` 真正驱动原生插件；配置面板开关 + 启动/保存/恢复默认/前后台释放；QA 14/14 含 mock 原生环境断言方法名与后端；**真机效果未验证** |
| 3.0-6 | CI：Android 自动构建 + 签名验证 + SHA-256 + GitHub Release；iOS 单独 macOS runner | 3.0-3 | ✅ 实跑通过 | `android.yml` 云端全绿并发布 Release；`ios.yml` 云端编译通过；签名支持 Secrets / CI 自签双模式，密钥构建后清除 |
| 3.0-7 | 迁移评估：旧 PhoneBox APK → 新 Capacitor 容器，不直接废弃旧包 | 3.0-3 | ✅ 完成 | `docs/11-v3-migration.md`：JSON 导出/导入桥接（因包名+origin 不同，localStorage 不互通），旧包保留策略 |

**V3.0 验收标准**（诚实标注）：

- [x] 一套 Web Core 双端复用（www 字节一致，禁止双端重写）
- [x] Android APK/AAB 由 CI 真正构建、apksigner 验签、SHA-256 可校验、Release 可下载
- [x] iOS Xcode 工程在 macOS runner 真正编译通过
- [x] 原生常亮走 `nativePromise` 桥接并有可操作开关，模拟器 QA 覆盖
- [x] 签名密钥仅存 GitHub Secrets 或 CI 临时自签，无明文入仓、构建后清除
- [x] 未经真机验证的功能全部标注「未验证」
- [ ] Android 真机安装 + 离线运行 + 常亮开关验证（**未验证**）
- [ ] iPhone / iPad 真机验证 + Apple 签名 IPA（**未验证**）

**本机环境约束与绕过路径**：无 JDK（仅 JRE 8）、无 Gradle、Android SDK 仅 platform-tools、Windows 无 Xcode；官方工具下载源（Adoptium / dl.google.com / services.gradle.org）不可达。因此不搭本机工具链，改用 **GitHub Actions 云端 runner**（ubuntu-latest 预装 Android SDK、macos-15 预装 Xcode）真正编译，产物经 artifact API 取回本地。git 传输被代理阻断，改用 GitHub Git Data API（`promotion/api_push_tree.py`）基于 base_tree 单次 commit 推送。

**本轮交付验证**：Python 28/28 + 产物门禁 6/6；6 套虚机模拟器 QA 合计 228 项零失败；Android CI 全绿并发布 Release；iOS CI 编译步骤通过。

---

## V3.5 · 成长系统版（产品价值深化）

| 编号 | 任务 | 依赖 | 验收门禁 |
|---|---|---|---|
| 3.5-1 | 晨间立志：今日金句 → 一件事 → 日课 → 微习惯，不强制填写 | 2.2-3 | 记录自动进档案 |
| 3.5-2 | 晚间复盘：完成回顾 → 值得肯定 → 需改进 → 明日计划 | 2.2-3 | 同上 |
| 3.5-3 | 成长日历：月视图 / 周趋势 / 年热力图，全部来自真实记录 | 3.5-1 | 无虚构数据 |
| 3.5-4 | 周报 / 月报 / 年报 Markdown + PDF 导出 | 3.5-3 | 统计可追溯 |
| 3.5-5 | 语料治理：稳定 ID、来源注册表、版权状态、校验状态、构建质量门禁 | 2.2-1 | 全量 Schema 通过 |
| 3.5-6 | 原创金句口径统一（220/214/212 三口径归一） | 3.5-5 | 文档与构建器一致 |

**硬约束**：修身不是 KPI——不惩罚漏打卡、不清空历史、不编造成长结论。

---

## V4.0 · 跨设备个人修身系统（长期）

- 可选云同步（默认关闭，不强制登录，不上传反思与静坐原文）
- 设备 ID / 增量同步 / 冲突检测 / 删除标记 / 失败重试
- 同一天多设备打卡不丢任意一端有效记录
- 个人知识与修身档案关联、AI 辅助反思（用户主动发起）

---

## 全阶段共用工作

| 项 | 内容 | 触发 |
|---|---|---|
| CI 扩展 | PR：格式 / 单测 / 语料校验 / 构建 / E2E / 安全；Tag：版本 / 产物 / Release | 每阶段 |
| 设计 Token | Color / Typography / Spacing / Safe Area / Breakpoints，日间夜间双主题 | V2.5 起 |
| 版本单一真源 | `version.json` 驱动 app / corpus / schema / cache 四版本 | V2.2 起 |
| 每周进度检查 | 自动检查 GitHub 提交、CI 结果、Pages 构建与版本一致性 | 全程 |

---

## V2.2 验证方法：虚机模拟器（无真机路径）

本机无红米 Note 2 真机连接、无原生 Android AVD，V2.2 的浏览器级验证改由**无头 Chrome + CDP 设备模拟**完成（脚本位于 `promotion/`，无需额外 npm 依赖，使用系统 Chrome）：

| 脚本 | 覆盖 | 结果（2026-12-09） |
|---|---|---|
| `promotion/responsive_qa.mjs` | 320/375/390/430px 竖屏，信息屏六栏目 + 完整模式七页的横向溢出、内容裁切、配置面板开关、版本一致性 | 90/90 通过，0 JS 错误，40 张截图于 `promotion/responsive-qa/` |
| `promotion/logic_qa.mjs` | 语料规模、选句索引、日期键、日课打卡往返、导入校验/覆盖/合并/回滚 | 12/12 通过 |
| `tests/test_build_artifact.py` | 版本单一真源、零外部依赖、占位符、语料规模（跨平台，CI 运行） | 6/6 通过 |

运行方式：`node promotion/responsive_qa.mjs`、`node promotion/logic_qa.mjs`（需 Windows 系统 Chrome）。截图与报告目录已在 `.gitignore` 排除，可用脚本随时复现。**诚实边界**：以上为桌面 Chromium 设备模拟，不等同于红米 Note 2 真机；真机项仍按 `docs/07-releases.md` 的历史验证记录为准，未重新连接设备。

---

## 明确不做（避免踩坑）

1. 不为多端直接重写全部前端——先提取核心逻辑。
2. 不把 localStorage 直接当长期数据方案——必须有迁移与备份。
3. 不把 iOS Safari 能打开页面当作 iOS App 已交付。
4. 不为跨设备同步破坏离线优先。
5. 不把旧手机常亮信息屏做成复杂手机应用——两种场景保留不同交互模式。
6. 不为凑 999 条自动填充低质量语料。
