# 09 · V3.0 深度审计（基于真实代码与线上产物）

> 审计日期：2026-12-09
> 审计对象：`zhubao315/zhuocheng-terminal` @ `6fb6715`、站点 `https://zhubao315.github.io/zhuocheng-terminal/`
> 审计方法：本地源码只读审阅 + git 历史 + 线上 HTTP 实测 + 历史真机验证记录复核
> 边界声明：**本次未连接设备重新运行完整真机测试**。凡标注「未验证」的条目，均不得视为已通过。

---

## 0. 结论摘要

测评文档的总体判断成立：**产品方向值得继续投入，但当前不是完整的跨平台工程体系**。

需要修正测评文档的三处过时 observation：

1. 测评称「官网宣称 2.1，但 `offline.html` 仍是 2.0 旧版结构」——**部分属实**。`offline.html` 的功能结构已是 v2.1 信息屏（六栏目、手动切换、金句 20 秒 / 伴读 40 秒、日课点选打卡均已内嵌），但**内部标题仍写「全离线版 2.0」**，属于标识不一致，而非功能回退。
2. 测评称「日课打卡无法点选」——**已修复**（v2.1.3，本机真机验证通过）。
3. 测评称「成长档案需要加强」——**成立**，且已在 v2.1.2 修复矮屏溢出，但功能深度仍不足（无日历 / 趋势 / 年度报告）。

真正未解决的 P0 是三项：**数据无法导入恢复**、**PWA 基础设施缺失**、**版本标识不统一**。

---

## 1. 版本一致性核验（P0）

| 位置 | 实际标识 | 判定 |
|---|---|---|
| `README.md` | 「全离线版 2.1 信息屏」 | ✅ 与当前产品一致 |
| `docs/index.html`（线上） | 「全离线版 2.1 信息屏」、2,455,047 字节、SHA `51e55549…` | ✅ 与 APK 一致 |
| `CHANGELOG.md` | v2.1.3 条目 | ✅ |
| `web/offline/app.html` → `docs/offline.html` `<title>` | **「拙诚日课 · 全离线版 2.0」** | ❌ 与产品 2.1 不一致 |
| `docs/07-releases.md` 版本行 | **v2.1.2** | ❌ 落后一个小版本 |
| `docs/05-improvement-roadmap.md` | V1.1 / V1.2 / V1.3 / V2.0 | ❌ 与 v2.1.3 现状脱节 |
| APK 实际内容 | 含日课点选打卡（v2.1.3） | ✅ |
| 线上站点实测 | 首页 200、截图 200、APK 200、`manifest.webmanifest` 404、`service-worker.js` 404 | ⚠️ PWA 缺失 |

**根因**：版本标识散落在多处手工维护，无单一 `version.json` 或构建期注入机制。测评文档建议的「构建版本标识，防止旧文件覆盖新版本」是必要的。

---

## 2. 功能实现矩阵

| 功能 | 状态 | 依据 |
|---|---|---|
| 每日金句 | ✅ 已实现 | 999 条内嵌；信息屏 20 秒换新，可配置 |
| AI 伴读 | ✅ 已实现 | 999 条内嵌；40 秒换新；原文/品读/一问/实践分离 |
| 曾国藩日课十二条 | ✅ 已实现 | 信息屏点条目打卡/取消，toast 反馈 |
| 微习惯 | ✅ 已实现 | 30 条，逐条标注真实时长 |
| 静坐三省 | ✅ 已实现 | 呼吸与计时、记录入 `days[].sits` |
| 成长档案 | ⚠️ 部分实现 | 有统计与七日条；无月历 / 趋势 / 年度报告 |
| 金句收藏 | ✅ 已实现 | `favs.quote` / `favs.companion` |
| 数据导出 | ✅ 已实现 | Markdown + JSON（`aMd` / `aJson`） |
| **数据导入 / 恢复** | ❌ **未实现** | 全仓无 FileReader / import 入口；导出只能看，不能回灌 |
| 多端配置 | ⚠️ 预设式 | 设备预设 + 留白 + 字号；非真正响应式布局 |
| 完整交互模式 | ✅ 已实现 | `mode: 'full'` |
| 信息屏模式 | ✅ 已实现 | 默认模式；六栏目手动切换 |
| PWA 安装 / 离线缓存 | ✅ 已实现（V2.5，2026-12-09） | manifest + 图标 + SW 已上线；真实停服离线启动模拟器验证通过，真机安装未验证。详见 `DEVICE_MATRIX.md` |
| 云同步 | ❌ 未实现 | 测评亦建议为可选，非当前目标 |

---

## 3. 数据层现状与风险

### 3.1 实际结构

```js
// web/offline/app.js — localStorage 单键 v2 schema
{
  v: 2,
  today: 'YYYY-MM-DD',
  settings: { ... },        // 配置
  idx: { quote, companion, habit },
  paused: { ... },
  days: {                   // 个人记录
    'YYYY-MM-DD': { rike: {}, habits: {}, sits: [], notes: [] }
  },
  favs: { quote: [], companion: [] }
}
```

已有 `load()` 迁移逻辑（v2.1.1 → v2.1.2：金句 10→20 秒、字号 1.45→1.3），但**没有 schemaVersion 独立字段、没有迁移前备份、没有回滚**。

### 3.2 风险清单

| 风险 | 等级 | 说明 |
|---|---|---|
| 只能导出、不能导入 | **P0** | 换机 / 清缓存 = 数据永久丢失，Backup 形同虚设 |
| 单设备 localStorage | P1 | 浏览器与 APK 存储环境不共享 |
| 无事务 / 无版本化迁移 | P1 | 未来 schema 升级易损历史记录 |
| 语料与个人数据已分离 | ✅ | `ZC_DATA` 内嵌（构建期）vs `localStorage`（运行期），符合测评原则 |
| 日期本地化 | ⚠️ 待验证 | `dateKey(new Date())` 用本地时间，跨时区需专项测试 |

---

## 3.3 新增风险：官网埋点与离线原则冲突（审计期发现）

审计期间（2026-12-09）远端新增了统一 PostHog 云埋点 `docs/zhubao-analytics.js`，请求 `https://us.i.posthog.com`，并注入到 `docs/index.html`、`docs/offline.html`、`docs/preview.html`。

| 位置 | 是否应含外部埋点 | 本次处理 |
|---|---|---|
| `docs/index.html`（官网落地页） | 可接受（联网浏览场景，需符合隐私政策） | ✅ 保留，并在 `PRIVACY.md` 披露 |
| `docs/offline.html`（离线演示） | **不应含**——破坏「零网络依赖」承诺 | ✅ 已通过源码重建移除，APK 内亦为 0 |
| `docs/preview.html` | 视定位而定 | ⚠️ 待决策 |

**风险定性**：`offline.html` 与 APK 是该产品「离线优先」的核心 proving ground。任何外部请求都会使离线断言失效。建议将埋点严格限制在官网落地页，并建立构建门禁：离线产物若出现 `http(s)://` 外部请求即构建失败。

---

## 4. 工程化现状

| 维度 | 现状 | 评价 |
|---|---|---|
| 单元测试 | `tests/test_hub.py`（仅 Python 中枢） | 前端零测试 |
| 集成 / E2E / 视觉回归 | 无 | 全缺 |
| CI | `.github/workflows/ci.yml`：Python 单测 + 语料校验 + hub dry-run | 未覆盖前端与构建产物 |
| 构建 | `tools/build_offline_bundle.py` + `build_offline_apk.py` + `sign_apk_v2.py` | 可复现、双签，已验证 |
| 外部依赖 | 实测 `app.html` / `offline.html` 无任何 `http(s)://`、`fetch`、`XMLHttpRequest` | ✅ 真正零网络依赖 |
| PWA | manifest / SW 均缺失 | 多端基础设施空白 |
| 语料治理 | `meta` + `items` 结构，字段较丰富（如 companion 有 6 字段） | 无稳定 ID / 版权状态字段 |

### 语料 Schema 实况

- `quotes.json`：`text` / `source` / `tag`
- `companion.json`：`passage` / `source` / `insight` / `question` / `practice` / `tag`
- `microhabits.json`：`habit` / `maps` / `duration_minutes` / `difficulty` / `frequency` / `category`

测评建议补 `id` / `rights_status` / `verification_status` / `created_at` / `version`，目前均缺。

---

## 5. 技术债务清单（P0 / P1 / P2）

### P0 — 影响数据安全与版本可信度

1. **无数据导入恢复**：导出通道单向，用户资产无法回灌。
2. **PWA 基础设施缺失**：无法安装、无法离线缓存、无法覆盖 iOS / 桌面浏览器。
3. **版本标识不统一**：`offline.html` 标题 2.0、`07-releases.md` v2.1.2、路线图 V1.x/2.0，与真实 v2.1.3 冲突。
4. **前端零自动化测试**：核心业务（打卡、迁移、导出）无回归保护。

### P1 — 影响多端与长期演进

5. localStorage 单键存储，无 IndexedDB / SQLite 抽象层。
6. 响应式仅有设备预设，无真正断点体系；320px~430px 手机未验证。
7. 语料缺稳定 ID 与版权状态字段，无法做精细化治理。
8. 横竖屏切换状态保持、长时间运行内存增长未验证。
9. PhoneBox 打卡 checked 状态回读缺口（`04-audit-report.md` P1-3，待上游）。

### P2 — 工程形象与维护

10. 仓库缺 `ARCHITECTURE.md` / `ROADMAP.md` / `PRIVACY.md` / `SECURITY.md` / `DATA_SCHEMA.md`。
11. `rike_items.json` 的 note 仍描述旧 PhoneBox checklist 组件，与当前信息屏实现不符。
12. CI 未覆盖前端构建、PWA 校验、E2E。

---

## 6. 兼容性矩阵（实测 vs 未验证）

| 平台 | 状态 | 依据 |
|---|---|---|
| 红米 Note 2 / Android 9 / LineageOS 16 | ✅ 真机已验证（v2.1.3） | 打卡、栏目切换、配置面板逐项通过 |
| Android Chrome / WebView（新版本） | ⚠️ 未验证 | 无真机记录 |
| iPhone / iPad Safari | ❌ 未验证 | 无设备 |
| PWA 安装（任意平台） | 🧪 模拟器已验证（2026-12-09，V2.5） | manifest/SW 已就位；子路径资源全 200、真实停服后离线启动 32/32。**真实安装到桌面流程未验证**，详见 `docs/DEVICE_MATRIX.md` |
| 桌面 Chrome / Edge | 🧪 模拟器已验证（2026-12-09） | 无头 Chromium 设备模拟；桌面真实安装未验证 |
| 320~430px 小屏 | ✅ 模拟器已验证（2026-12-09） | 无头 Chrome 设备模拟 320/375/390/430px，90/90 通过、40 张截图；修复 320px 日课/档案溢出。非物理真机，红米 Note 2 真机项仍沿用历史记录 |
| 平板 768/820/1194px | 🧪 模拟器已验证（2026-12-09，V2.5） | 无头 Chrome 设备模拟，74/74 通过、0 JS 错误；iOS 真机未验证 |

---

## 7. 审计边界与诚实声明

- 本报告基于静态审阅 + 线上 HTTP 实测 + 历史真机记录复核；**未重新连接设备跑完整测试**。
- 所有「✅ 已实现」判定均有本机源码或实测 HTTP 响应支撑。
- 所有「❌ / ⚠️」条目均如实标注，未以规划代替实现。
- 语料版权逐句复核属于内容治理范畴，本次未逐条审核。

---

## 8. 下一步

分阶段实施任务书见 `docs/10-v3-implementation-plan.md`。建议严格按 **V2.2 → V2.5 → V3.0** 顺序推进，先补数据闭环与工程基线，再谈原生打包。
