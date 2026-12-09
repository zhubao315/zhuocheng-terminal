# 11 · V3.0 迁移评估：旧 PhoneBox APK → Capacitor 原生壳

> 版本基准：v2.1.4 → V3.0（Capacitor 8.3.8）
> 更新：2026-12-09
>
> 结论先行：**旧包不废弃，数据靠 JSON 导出/导入桥接，不依赖 localStorage 直接互通。**

## 1. 为什么不能直接继承数据

旧 PhoneBox APK 与新 Capacitor 壳是**两个不同的应用身份**：

| 维度 | 旧 PhoneBox APK | 新 Capacitor 壳 |
|---|---|---|
| 包名 | `net.oxog.phonebox.deskpanel` | `daily.zhuocheng.app` |
| WebView 加载方式 | `file://` 本地 assets | Capacitor `https://localhost`（或配置 scheme） |
| localStorage 作用域 | file:// origin | https://localhost origin |
| 签名证书 | 原证书（指纹 `fe7a86a5…5be`） | CI Secrets 中的新证书（或复用原证书） |

**localStorage 与 origin 绑定**，包名与 origin 任一不同，用户数据都不会自动迁移。因此必须显式桥接。

## 2. 迁移路径（推荐：JSON 导出/导入）

V2.2 已实现的数据恢复能力（schema 校验 + 合并/覆盖 + 自动备份 + 失败回滚）是迁移的基础设施。

### 2.1 用户在旧包导出

1. 打开旧 APK（v2.1.4）→ 成长档案页
2. 点「导出 JSON」：文件名 `拙诚日课-成长档案-YYYY-MM-DD.json`
3. 保存到手机文件（或微信/网盘传给自己）

### 2.2 用户在新壳导入

1. 安装新 Capacitor 包 → 成长档案页
2. 点「从 JSON 恢复」→ 选择上一步的文件
3. 选「合并」（推荐，不覆盖新壳已有的记录）
4. 校验通过后写入，失败自动回滚

### 2.3 数据完整性保证

- 导出格式：`version.json` 的 `schema: 2` 结构，`S` 全量状态（days / favs / idx / settings）
- 导入前：`validateImport()` 校验版本、日期键、字段结构
- 导入时：合并按日期并集，同日字段并集，静坐与省身拼接，绝不丢任一侧
- 失败：导入前自动备份到独立 localStorage 键，异常回滚

## 3. 可选：同签名覆盖安装的边界

若新 Capacitor 壳**复用旧签名证书**（指纹 `fe7a86a5…5be`），且包名保持 `net.oxog.phonebox.deskpanel`，则：

- 可被系统识别为同一应用的升级，覆盖安装
- 但 **WebView origin 仍可能不同**（file:// vs https://localhost），localStorage 依然不保证继承
- 因此**即便同签名覆盖，仍建议走 JSON 导出/导入**

若改包名（`daily.zhuocheng.app`），则必然是两个应用，旧包需保留供导出。

## 4. 旧包处置策略

| 阶段 | 旧包 | 新包 | 说明 |
|---|---|---|---|
| 过渡期 | 保留，可继续打卡 | 可安装试用 | 用户自行决定切换时机 |
| 切换后 | 保留至少一个备份周期 | 主力使用 | 旧包数据已导出，留作回退 |
| 稳定后 | 可卸载 | 持续使用 | 卸载前确认新包已完整导入 |

**明确不做的**：不自动删除旧包、不静默清空旧数据、不声称"无缝迁移"。

## 5. 迁移验证状态

| 项目 | 状态 | 依据 |
|---|---|---|
| 旧包 JSON 导出 | ✅ 真机已验证（v2.1.4） | `promotion/import_restore_qa.mjs` 11/11 |
| 新壳 JSON 导入 | 🧪 模拟器已验证（Web Core 同源） | `promotion/device_adapter_qa.mjs` 9/9，导出/导入走 DeviceAdapter |
| 旧包 → 新壳端到端真机迁移 | ⬜ 未验证 | 本机无 JDK，未构建新包；需 CI 产出 APK 后真机验证 |

## 6. CI 构建产物与签名

- Tag 触发 `.github/workflows/android.yml`
- 签名密钥仅存 GitHub Secrets（4 项），runner 临时恢复、构建后清除
- 产物：AAB + APK + SHA256SUMS.txt，发布到 GitHub Release
- 验签：`apksigner verify --print-certs`
- 本机无 JDK/Gradle，**未构建 APK**，全部标注未验证

## 7. 给用户的迁移话术（可直接用）

> 新版拙诚日课（原生 App）与旧版是独立应用，记录不会自动过去。
> 迁移很简单：在旧版「成长档案」点导出 JSON，把文件留好；装新版后在同一页点「从 JSON 恢复」，选合并即可。
> 旧版先别删，确认新版记录都在再卸载。整个过程不联网、不上传，数据只在你手机里。
