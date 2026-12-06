---
name: dafeiyu-asset-rights-audit
description: 审核大肥鱼、鲸鱼娘、表情包和桌宠图库的来源与素材许可；当用户要整理素材包、准备分享/上架、制作插件或 Skill、核对某张图片能否使用时调用。分别记录代码、图库索引、图片和角色设计的权利信息，未知时保持 unknown。
---

# 大肥鱼素材来源与许可审查

## 目标

为插件、Skill、主题或宠物包建立逐素材的来源清单，区分适配器代码许可与图库/图片/角色设计许可。输出事实与待核问题，不代替版权法律意见，不因一个仓库的 MIT 许可证推断其引用素材也为 MIT。

## 输入与范围

使用用户给定的仓库、素材目录、README、LICENSE、NOTICE、图库 manifest 和来源链接。只读用户指定范围，不递归扫描整台设备，不联网下载素材。若用户只给插件目录，先读其 README 和许可，再只检查其中明确引用的素材清单。

## 工作步骤

1. **建立对象清单**：按 code、gallery/index、image/audio/video、character/design、font/third-party tool 分类。记录相对路径或 URL、文件类型、字节数、SHA-256；没有本地文件时不推断文件存在。
2. **追踪来源链**：读取 LICENSE、NOTICE、素材包清单、README 引用和上游链接。对每项记录作者/发布者、来源 URL、版本或提交、抓取时间、授权原文位置。
3. **分别分类许可**：使用原文中的 SPDX 或原始许可名称。明确区分 MIT 适配器、CC-BY-NC-SA 素材、personal、noncommercial-fan、unknown、none-declared。没有授权证据时写 unknown，不写“可商用”。
4. **核对用途边界**：记录复制、修改、再分发、商业使用、署名、相同方式共享、图库打包等条款。不得把网站可访问、能下载、已有 npm 包或上游作者提供下载当作再分发许可。
5. **生成逐项清单**：每项包含 asset_id、path_or_url、asset_type、creator、source_url、source_version、license_raw、license_spdx、allowed_uses、prohibited_or_unknown_uses、attribution、sha256、evidence_location、status。
6. **给出分享/发布门槛**：只将许可明确且用途覆盖目标场景的条目标为 reviewed-for-this-use。缺许可、多个上游冲突、个人/非商业图库或无法追溯来源的项目保持 hold/unknown，并列出需要权利人补充的证据。
7. **回读验收**：验证 manifest 与素材文件一一对应、哈希一致、来源 URL 可打开或明确不可达。不要为了通过验收自动下载、修改、替换或删除素材。

## 输出

默认输出 asset-rights.jsonl 和 summary.md。摘要分别给代码、索引、单个素材、角色设计的覆盖数量。每条判断都附证据 URL 或本地文件定位与读取时间。对无许可素材说明“无法确认”，不写法律结论。

## 完成条件

- 每个发布包内素材都在清单中，或明确标为未扫描。
- 代码许可与素材许可分开记录。
- 未知/冲突/不可商用边界未被自动提升为允许。
- 哈希和来源可复查，分享包生成过程不改动原素材。
