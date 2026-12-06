# 格式来源与证据

核查日期：2026-12-04（会话时间，Asia/Shanghai）。没有把文件扩展名或作者描述当作真机运行证据。

| 来源 | 核对事实 | SHA-256 |
|---|---|---|
| $DSH_HOME/skills/pet-theme/scripts/pet_pack_check.py | 已安装 dsh-go skill 的 schema-1 导入门槛镜像；声明对齐 pet_pack.dart、PetPack.kt、pet_png.dart；JSON/PNG/表数量/体积、Float cell、状态映射、旧版 reactions | 4e0f20532dc22d229b155dba2282f4f34e3ae19ae46535c9121c8dd626972a56 |
| $DSH_HOME/skills/pet-theme/scripts/make_pet_pack.py | 实际生成字段：schema/id/name/author/license/source、canvas/contentBox、animations、idlePool/states/bonus/tiers/timings/reactions/roam/sleep | 7e60d2b4152c109da5b36ca45c1876a3743816cbe523be14bd566617cf475ea5 |
| $DSH_HOME/skills/companion-adapt/references/contract.txt | App companionAdaptSystem 共用原文：adapter-v1、情绪/动作枚举、资源必须来自 verifiedEffects、有限仿射系数、禁用 framing/眼睛 face、几何证据、moc 由 App 计算 | 9ce22555896bea607e55a739eb2823882808de96cd0dd9b4ff595f232d56b2d9 |
| $DSH_HOME/skills/dsh-go-guide/zh/06-pets.md | 像素宠物和伙伴小屋分别为两个载体；工坊投稿的格式检查与用户有权分享确认分开 | 90daabcd3320a469ce78be8998fd8c8986a25893498b209209834479df1c5b3d |

官方 Live2D 实例：[CubismWebSamples Haru.model3.json](https://raw.githubusercontent.com/Live2D/CubismWebSamples/develop/Samples/Resources/Haru/Haru.model3.json)，本次 HTTP 200 直接读取。核对 Version:3、FileReferences.Moc/Textures/Physics/Pose/DisplayInfo/Expressions/Motions/UserData，以及 motion.Sound。示例展示文件引用格式，不证明任意角色或 dsh-go App Core 兼容。没有下载或再分发 Haru 素材。

本机 /opt/dsh-go 是桥接运行资源，未找到 Flutter importer 源码；因此宠物字段依据已安装官方技能的生成器和校验器，伙伴边界依据随 App 安装的共用契约，而不声称直接逐行审计了当前 APK 的 Dart/Kotlin 实现。model3 是 Cubism 通用清单，并非伪造一份 dsh-go character manifest。实际 App 包装入口、舞台命名、Core 加载、截图/动作效果均未验证，目标矩阵因此保留 unknown。

许可分层：角色包 metadata 的 license 只是包作者声明。代码、图片/纹理、角色设计及 Live2D SDK/Core 授权分别处理，不能由一项推导另一项。模块不提供法律认证，所有 redistribution 保持 unknown，授权未知不阻断独立的结构检查。
