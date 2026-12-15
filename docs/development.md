# 云海争鸣 · 开发与测试

鸿蒙端采用 ArkTS Stage 模型和 ArkWeb 本地页面，使用 Canvas 2D 绘制俯视战场，音效和两段配乐由 Web Audio 合成。游戏资源全部随 HAP 安装，宿主禁止网页从网络加载资源。联机版声明 INTERNET 和 GET_NETWORK_INFO 权限，用于读取本地 Wi-Fi 接口并在用户建房、加入后通信。工程以 HarmonyOS SDK 26.0.1 构建，兼容版本声明为 API 14。

- [鸿蒙通信桥](../entry/src/main/ets/lan/LanBridge.ets)和[电脑启动器](../tools/lan-desktop.cjs)使用 TCP 37681 直连。桌面浏览器只连接本机临时页面。双方需在同一私有 IPv4 子网，且地址前两段一致。房间号由地址后两段与本次随机码组成，只供邀请好友使用。对局消息使用明文，请在可信局域网内使用。
- [房间同步](../entry/src/main/resources/rawfile/game/lan.js)由房主分配席位并广播按时间排序的操作。各端使用每秒 60 步的同一战斗引擎，定期比对游戏状态。[备战界面](../entry/src/main/resources/rawfile/game/party.js)处理房间号、选角、换队与就绪。

- [鸿蒙入口](../entry/src/main/ets/pages/Index.ets) 和 [Ability](../entry/src/main/ets/entryability/EntryAbility.ets) 负责横屏、全屏和本地资源加载。
- [engine.js](../entry/src/main/resources/rawfile/game/engine.js) 以每秒 60 步处理技能、碰撞、寻路、兵线、AI、装备、复活和胜负。
- [scene.js](../entry/src/main/resources/rawfile/game/scene.js) 负责跟随镜头、地图、角色、技能指示、特效、伤害数字与小地图。
- [voyage.js](../entry/src/main/resources/rawfile/game/voyage.js) 处理星图、流派、祝福、存档和星册。星图采用内置 imagegen 文生图模式生成[原创云海长卷](../entry/src/main/resources/rawfile/game/art/expedition.webp)，[完整提示词](../tools/expedition-prompt.txt)已保留。关卡按钮和装饰由独立的界面层绘制。
- [game.js](../entry/src/main/resources/rawfile/game/game.js) 负责选人、触控、战斗界面、暂停与本地战绩。[shop.js](../entry/src/main/resources/rawfile/game/shop.js) 负责商店、合成路线与装备图标。[audio.js](../entry/src/main/resources/rawfile/game/audio.js) 负责声音。
- [美术目录](../entry/src/main/resources/rawfile/game/art/) 包含内置 imagegen 生成并打包的原创立绘、局内精灵、地形、技能和装备图标。完整提示词见 [art-prompts.json](../tools/art-prompts.json)，alt0 至 alt9 分别以同号 hero 原画作换装参考。打包后可直接运行，无需生成图像。替换图像时可准备同名 PNG 源图后执行 `node tools/pack-art.cjs 原画目录`。
- 标题字体取自 Ma Shan Zheng，界面宋体取自 Noto Serif SC。子集和 OFL 许可均在美术目录。新增界面用字后，可安装 Python 的 fonttools、brotli，执行 `python3 tools/pack-fonts.py`。

## 鸿蒙构建

在 DevEco Studio 中打开包含 `build-profile.json5` 的工程根目录。工程中已有全部游戏资源，鸿蒙构建无需安装 npm 依赖。

- **真机**　使用你自己的包名和调试签名。在 Project Structure 的 Signing Configs 中配置签名，选择已授权的设备运行 entry。签名配置、证书与私钥请保留在本机，提交前检查 `build-profile.json5`。
- **模拟器**　macOS 下可执行 `./build-hap.sh`。如 DevEco Studio 装在非默认位置，设置 `DEVECO_STUDIO_HOME` 指向安装目录的 Contents。脚本在临时英文目录构建，逐文件检查游戏资源后输出到 dist。

仅连接一台兼容的鸿蒙模拟器时，使用本地构建的未签名调试包启动游戏。

```sh
./build-hap.sh
hdc list targets -v
hdc install -r dist/云海争鸣-unsigned.hap
hdc shell aa start -b com.yves.yunhai -a EntryAbility
```

## 电脑运行

工程测试使用 Node.js 24 和 Chrome。重建离线 HTML 或启动联机页面只需要 Node.js 内置模块。在仓库根目录执行以下命令。

```sh
npm run preview
npm run lan
```

第一条生成 `dist/云海争鸣.html`。第二条启动电脑联机服务，打开终端显示的本机地址。按 Control+C 关闭。联机服务只向本机浏览器提供游戏文件，创建房间时才开始监听局域网游戏端口。

## 自动化回归

```sh
npm ci
npm test
npm run test:lan
node tests/party-round.cjs
```

- `npm test` 覆盖战斗规则、远征存档、房间状态、联机同步、动作、触控和离线整局。
- `npm run test:lan` 通过本机回环 TCP 验证多端交互。完整对局脚本默认使用两个独立的 Chrome 实例。已安装匹配的 Playwright WebKit 时，可设置 `WEBKIT=1` 交叉测试。
- `npm run test:bridge` 通过模拟的 NetworkKit 和 ArkWeb 接口配合本机 TCP 验证鸿蒙桥逻辑。默认使用 DevEco Studio 内置 TypeScript，可通过 `TYPESCRIPT_PATH` 指定模块。
- `npm run test:beta -- review` 运行六组模拟玩家任务，截图和记录保存在 `test-results/beta/review/`。

1.3.0 已通过鸿蒙构建、桌面端创建房间、本机十端同步与跨浏览器完整对局。两台鸿蒙真机之间的无线联机仍待实测。
