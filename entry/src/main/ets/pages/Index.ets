import { webview } from '@kit.ArkWeb';
import { hilog } from '@kit.PerformanceAnalysisKit';
import { LanBridge } from '../lan/LanBridge';

@Entry
@Component
struct Index {
  private controller: webview.WebviewController = new webview.WebviewController();
  private room: LanBridge = new LanBridge(this.controller);

  aboutToDisappear(): void {
    this.room.close();
  }

  build() {
    Stack() {
      Web({ src: $rawfile('game/index.html'), controller: this.controller })
        .width('100%')
        .height('100%')
        .backgroundColor($r('app.color.start_background'))
        .javaScriptAccess(true)
        .domStorageAccess(true)
        .fileAccess(false)
        .blockNetwork(true)
        .onOverrideUrlLoading((request: WebResourceRequest): boolean => {
          return !/^resource:\/\/rawfile\/game\/index\.html$/i.test(request.getRequestUrl());
        })
        .javaScriptProxy({
          object: this.room,
          name: 'YunhaiLAN',
          controller: this.controller,
          methodList: ['open', 'join', 'send', 'drop', 'close']
        })
        .zoomAccess(false)
        .textZoomRatio(100)
        .overScrollMode(OverScrollMode.NEVER)
        .onConsole((event: OnConsoleEvent) => {
          const message = event.message;
          if (message.getMessageLevel() === MessageLevel.Error) {
            hilog.error(0x0000, 'Yunhai', '%{public}s:%{public}d %{public}s',
              message.getSourceId(), message.getLineNumber(), message.getMessage());
          }
          return false;
        })
    }
    .width('100%')
    .height('100%')
  }
}
