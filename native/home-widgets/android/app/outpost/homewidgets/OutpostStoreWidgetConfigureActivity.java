package app.outpost.homewidgets;

import android.appwidget.AppWidgetManager;

public final class OutpostStoreWidgetConfigureActivity extends OutpostWidgetConfigureActivity {
  @Override
  String kind() {
    return "store";
  }

  @Override
  String heading() {
    return "Daily Shop widget";
  }

  @Override
  void updateWidget(int id) {
    OutpostStoreWidgetProvider.update(
      this,
      AppWidgetManager.getInstance(this),
      id,
      160
    );
  }
}
