package app.outpost.homewidgets;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;
import app.outpost.valorant.R;
import org.json.JSONArray;
import org.json.JSONObject;

public final class OutpostStoreWidgetProvider extends AppWidgetProvider {
  private static final int[] ROWS = {
    R.id.offer1_row, R.id.offer2_row, R.id.offer3_row, R.id.offer4_row
  };
  private static final int[] IMAGES = {
    R.id.offer1_image, R.id.offer2_image, R.id.offer3_image, R.id.offer4_image
  };
  private static final int[] NAMES = {
    R.id.offer1_name, R.id.offer2_name, R.id.offer3_name, R.id.offer4_name
  };
  private static final int[] PRICES = {
    R.id.offer1_price, R.id.offer2_price, R.id.offer3_price, R.id.offer4_price
  };

  @Override
  public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
    for (int id : ids) update(context, manager, id, maxHeight(manager, id));
  }

  @Override
  public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
    update(context, manager, id, maxHeight(manager, id));
  }

  static void updateAll(Context context, AppWidgetManager manager, int[] ids) {
    for (int id : ids) update(context, manager, id, maxHeight(manager, id));
  }

  private static int maxHeight(AppWidgetManager manager, int id) {
    try {
      Bundle options = manager.getAppWidgetOptions(id);
      return options == null ? 160 : options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 160);
    } catch (Throwable ignored) {
      return 160;
    }
  }

  static void update(Context context, AppWidgetManager manager, int id, int maxHeight) {
    RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.outpost_widget_store);
    JSONObject account = OutpostWidgetData.account(context, "store", id);
    if (account == null) {
      views.setTextViewText(R.id.widget_title, "OUTPOST");
      views.setTextViewText(R.id.widget_account, "");
      views.setTextViewText(R.id.widget_empty, "Sign in to see the daily shop");
      views.setViewVisibility(R.id.widget_empty, View.VISIBLE);
      views.setViewVisibility(R.id.widget_offers, View.GONE);
      views.setTextViewText(R.id.widget_reset, "");
    } else {
      views.setTextViewText(R.id.widget_title, "DAILY SHOP");
      views.setTextViewText(R.id.widget_account, account.optString("accountName", "Account"));
      JSONArray offers = account.optJSONArray("offers");
      int available = offers == null ? 0 : offers.length();
      int visible = Math.min(available, maxHeight < 125 ? 2 : 4);
      views.setViewVisibility(R.id.widget_empty, visible == 0 ? View.VISIBLE : View.GONE);
      views.setTextViewText(R.id.widget_empty, "Shop is still loading");
      views.setViewVisibility(R.id.widget_offers, visible == 0 ? View.GONE : View.VISIBLE);
      for (int row = 0; row < ROWS.length; row++) {
        if (row >= visible) {
          views.setViewVisibility(ROWS[row], View.GONE);
          continue;
        }
        JSONObject offer = offers.optJSONObject(row);
        views.setViewVisibility(ROWS[row], View.VISIBLE);
        views.setTextViewText(NAMES[row], offer == null ? "" : offer.optString("name", ""));
        views.setTextViewText(PRICES[row], offer == null ? "" : offer.optString("price", ""));
        OutpostWidgetData.image(views, IMAGES[row], offer, "image", 144);
      }
      views.setTextViewText(
        R.id.widget_reset,
        OutpostWidgetData.resetText(account.optLong("storeExpiresAt", 0), System.currentTimeMillis())
      );
    }
    views.setOnClickPendingIntent(
      R.id.widget_root,
      OutpostWidgetData.open(context, 100000 + id, "outpost://store")
    );
    manager.updateAppWidget(id, views);
  }
}
