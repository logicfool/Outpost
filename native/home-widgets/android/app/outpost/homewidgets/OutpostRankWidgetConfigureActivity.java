package app.outpost.homewidgets;

import android.appwidget.AppWidgetManager;

public final class OutpostRankWidgetConfigureActivity extends OutpostWidgetConfigureActivity {
  @Override
  String kind() {
    return "rank";
  }

  @Override
  String heading() {
    return "Rank widget";
  }

  @Override
  void updateWidget(int id) {
    OutpostRankWidgetProvider.update(
      this,
      AppWidgetManager.getInstance(this),
      id
    );
  }
}
