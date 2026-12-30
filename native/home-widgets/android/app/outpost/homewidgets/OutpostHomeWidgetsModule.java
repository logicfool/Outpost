package app.outpost.homewidgets;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import org.json.JSONObject;

public final class OutpostHomeWidgetsModule extends ReactContextBaseJavaModule {
  public OutpostHomeWidgetsModule(ReactApplicationContext context) {
    super(context);
  }

  @Override
  public String getName() {
    return "OutpostHomeWidgets";
  }

  @ReactMethod
  public void updateWidgets(String payload, Promise promise) {
    try {
      JSONObject object = new JSONObject(payload);
      if (!object.has("accounts")) {
        promise.reject("WIDGET_PAYLOAD", "The widget payload is missing account data.");
        return;
      }
      Context context = getReactApplicationContext().getApplicationContext();
      OutpostWidgetData.prefs(context).edit().putString(OutpostWidgetData.PAYLOAD, payload).apply();
      updateAll(context);
      promise.resolve(true);
    } catch (Exception error) {
      promise.reject("WIDGET_PAYLOAD", "The widget payload could not be saved.");
    }
  }

  static void updateAll(Context context) {
    AppWidgetManager manager = AppWidgetManager.getInstance(context);
    int[] store = manager.getAppWidgetIds(
      new ComponentName(context, OutpostStoreWidgetProvider.class)
    );
    int[] rank = manager.getAppWidgetIds(
      new ComponentName(context, OutpostRankWidgetProvider.class)
    );
    OutpostStoreWidgetProvider.updateAll(context, manager, store);
    OutpostRankWidgetProvider.updateAll(context, manager, rank);
  }
}
