import { UIAbility } from '@kit.AbilityKit';
import { window } from '@kit.ArkUI';
import { hilog } from '@kit.PerformanceAnalysisKit';

export default class EntryAbility extends UIAbility {
  onWindowStageCreate(stage: window.WindowStage): void {
    this.prepareWindow(stage);
    stage.loadContent('pages/Index').catch((error: Error) => {
      hilog.error(0x0000, 'Yunhai', 'Failed to load game page: %{public}s', error.message);
    });
  }

  private async prepareWindow(stage: window.WindowStage): Promise<void> {
    try {
      const main = stage.getMainWindowSync();
      await Promise.all([
        main.setWindowLayoutFullScreen(true),
        main.setWindowSystemBarEnable([]),
        main.setSpecificSystemBarEnabled('navigationIndicator', false),
        main.setWindowKeepScreenOn(true)
      ]);
    } catch (error) {
      // Floating windows can decline immersive mode. Keep the game playable there.
      hilog.warn(0x0000, 'Yunhai', 'Window preference unavailable: %{public}s', (error as Error).message);
    }
  }
}
