package app.outpost.homewidgets;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.os.Bundle;
import android.widget.RemoteViews;
import app.outpost.valorant.R;
import org.json.JSONObject;

public final class OutpostRankWidgetProvider extends AppWidgetProvider {
  @Override
  public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
    for (int id : ids) update(context, manager, id);
  }

  @Override
  public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
    update(context, manager, id);
  }

  static void updateAll(Context context, AppWidgetManager manager, int[] ids) {
    for (int id : ids) update(context, manager, id);
  }

  static void update(Context context, AppWidgetManager manager, int id) {
    RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.outpost_widget_rank);
    JSONObject account = OutpostWidgetData.account(context, "rank", id);
    if (account == null) {
      views.setTextViewText(R.id.widget_account, "OUTPOST");
      views.setTextViewText(R.id.rank_name, "Sign in");
      views.setTextViewText(R.id.rank_detail, "Track your rank");
    } else {
      views.setTextViewText(R.id.widget_account, account.optString("accountName", "Account"));
      views.setTextViewText(R.id.rank_name, account.optString("rankName", "Rank unavailable"));
      String rr = account.has("rr") ? account.optLong("rr") + " RR" : "RR hidden";
      String record = account.optString("record", "");
      views.setTextViewText(R.id.rank_detail, record.length() == 0 ? rr : rr + " · " + record);
      OutpostWidgetData.image(views, R.id.rank_image, account, "rankImage", 160);
    }
    views.setOnClickPendingIntent(
      R.id.widget_root,
      OutpostWidgetData.open(context, 200000 + id, "outpost://ranked")
    );
    manager.updateAppWidget(id, views);
  }
}
