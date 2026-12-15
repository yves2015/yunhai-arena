# 云海争鸣 · Yunhai Arena

横屏国风推塔游戏，支持鸿蒙手机、平板和电脑。选一位英雄，跟随兵线推塔，击破敌方云核。可以离线闯关，也可以和同一 Wi-Fi 下的朋友组队。

[立即试玩](https://yves2015.github.io/yunhai-arena/)　·　[下载 v1.3.0](https://github.com/yves2015/yunhai-arena/releases/tag/v1.3.0)　·　[玩家手册](docs/guide.md)　·　[鸿蒙构建与测试](docs/development.md)

![云海争鸣的英雄大厅](docs/images/hall-1.3.jpg)

## 开始游戏

| 想怎么玩 | 下载与启动 |
| --- | --- |
| 浏览器直接玩 | [打开网页版](https://yves2015.github.io/yunhai-arena/)，手机请横屏。网页支持单人对战与逐星远征，存档保存在当前浏览器 |
| 电脑单人试玩 | [下载单文件 HTML](https://github.com/yves2015/yunhai-arena/releases/download/v1.3.0/yunhai-offline-v1.3.0.html)，用 Chrome 打开即可离线游玩 |
| 电脑和好友联机 | [下载电脑联机包](https://github.com/yves2015/yunhai-arena/releases/download/v1.3.0/yunhai-lan-v1.3.0.zip)，解压后在 Mac 双击 `电脑联机.command`，或在解压目录执行 `node tools/lan-desktop.cjs`。需要 Node.js 18 或更高版本 |
| 鸿蒙模拟器 | [下载未签名调试 HAP](https://github.com/yves2015/yunhai-arena/releases/download/v1.3.0/yunhai-simulator-v1.3.0-unsigned.hap)，使用兼容的鸿蒙模拟器安装 |
| 鸿蒙真机 | [下载工程源码](https://github.com/yves2015/yunhai-arena/archive/refs/tags/v1.3.0.zip)，用 DevEco Studio 打开，配置自己的调试签名后运行。[构建步骤](docs/development.md#鸿蒙构建) |

**第一次玩**　可以选射手「星弦」，从 1V1 开始。拖动左下角摇杆移动，按住右下角普攻，点按或拖动技能施法。先让己方小兵进入敌塔范围，再跟进攻击。点击地图不会让角色移动。

## 三种玩法

| 经典对战 | 逐星远征 |
| --- | --- |
| ![经典战场](docs/images/battle.jpg) | ![云海星图](docs/images/expedition.jpg) |
| 飞花台 1V1 单路对决，云阙谷 5V5 三路推塔。十位英雄各有三项技能和两套皮肤，可按职业合成装备。 | 选择流派，在三场战斗里夺取星阵、挑选祝福、收集九星。过关进度保存在本机，落败可重试当关。 |

### 好友联机

![蓝红双方联机备战](docs/images/wifi-team.jpg)

1. 所有人使用相同版本，连接同一个允许设备互访的可信 Wi-Fi。
2. 在大厅右上角点「好友联机」。房主选 1V1 或 5V5 创建房间，其他人输入九位房间号。
3. 选好英雄和皮肤，访客准备后由房主开始。两人想当队友时，选择 5V5，让访客点蓝方空位。支持 2 至 10 人，空位由电脑补齐。

联机使用本地 IPv4 直连，消息以明文传输，无需公网端口转发。房主请保持应用在前台。鸿蒙 API 20 及以上支持建房，API 14 至 19 可加入。访客离开后电脑接管，房主离开则结束对局。[联机说明与常见问题](docs/guide.md#好友联机)

## 从源码运行

```sh
git clone https://github.com/yves2015/yunhai-arena.git
cd yunhai-arena
npm run lan
```

只想单人游玩时，可直接打开 `entry/src/main/resources/rawfile/game/index.html`。游戏资源随工程提供，运行无需下载额外美术素材。

## 素材与字体

游戏画面采用原创国风角色和场景。美术素材使用图像生成工具制作，战斗、动作和特效由 Canvas 绘制。[资源制作说明](docs/development.md)

字体子集分别来自 [Ma Shan Zheng](entry/src/main/resources/rawfile/game/art/brush-LICENSE.txt) 和 [Noto Serif SC](entry/src/main/resources/rawfile/game/art/song-LICENSE.txt)，各自的 OFL 许可随字体保留。
