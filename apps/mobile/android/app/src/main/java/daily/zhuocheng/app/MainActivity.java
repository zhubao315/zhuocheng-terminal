package daily.zhuocheng.app;

import android.view.View;
import android.view.Window;

import com.getcapacitor.BridgeActivity;

/**
 * 信息屏：常亮、无干扰。
 * Capacitor 8 的 WebView 默认走 edge-to-edge，仅靠主题的 windowFullscreen
 * 仍会让系统状态栏图标残留；这里在窗口获得焦点后进入 IMMERSIVE_STICKY，
 * 彻底隐藏状态栏与导航栏（从屏幕边缘滑出时临时显示，随后自动重新隐藏）。
 */
public class MainActivity extends BridgeActivity {

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (!hasFocus) {
            return;
        }
        Window window = getWindow();
        window.getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
    }
}
