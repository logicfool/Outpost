package app.outpost.homewidgets;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;

final class OutpostWidgetData {
  static final String PREFS = "outpost_home_widgets";
  static final String PAYLOAD = "payload";

  private OutpostWidgetData() {}

  static SharedPreferences prefs(Context context) {
    return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
  }

  static JSONObject payload(Context context) {
    try {
      String raw = prefs(context).getString(PAYLOAD, null);
      return raw == null ? null : new JSONObject(raw);
    } catch (Exception ignored) {
      return null;
    }
  }

  static JSONObject account(Context context, String kind, int widgetId) {
    JSONObject payload = payload(context);
    if (payload == null) return null;
    JSONArray accounts = payload.optJSONArray("accounts");
    if (accounts == null || accounts.length() == 0) return null;
    String choice = prefs(context).getString("choice_" + kind + "_" + widgetId, "active");
    String activeSlot = payload.optString("activeSlot", "account1");
    String wanted = "active".equals(choice) ? activeSlot : choice;
    try {
      for (int i = 0; i < accounts.length(); i++) {
        JSONObject account = accounts.optJSONObject(i);
        if (account != null && wanted.equals(account.optString("slot"))) return account;
      }
      return accounts.optJSONObject(0);
    } catch (Exception ignored) {
      return null;
    }
  }

  static JSONArray accounts(Context context) {
    JSONObject payload = payload(context);
    return payload == null ? null : payload.optJSONArray("accounts");
  }

  static PendingIntent open(Context context, int requestCode, String target) {
    Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(target));
    intent.setPackage(context.getPackageName());
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    return PendingIntent.getActivity(
      context,
      requestCode,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
    );
  }

  static Bitmap bitmap(String uri, int maxDimension) {
    if (uri == null || uri.length() == 0 || maxDimension <= 0) return null;
    try {
      String path = uri.startsWith("file://") ? Uri.parse(uri).getPath() : uri;
      if (path == null || path.length() == 0) return null;
      BitmapFactory.Options bounds = new BitmapFactory.Options();
      bounds.inJustDecodeBounds = true;
      BitmapFactory.decodeFile(path, bounds);
      if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null;
      int sample = 1;
      int largest = Math.max(bounds.outWidth, bounds.outHeight);
      while (largest / (sample * 2) >= maxDimension && sample < 16) sample *= 2;
      BitmapFactory.Options options = new BitmapFactory.Options();
      options.inSampleSize = sample;
      return BitmapFactory.decodeFile(path, options);
    } catch (Throwable ignored) {
      return null;
    }
  }

  static void image(RemoteViews views, int id, JSONObject object, String field, int maxDimension) {
    Bitmap bitmap = bitmap(object == null ? null : object.optString(field, null), maxDimension);
    if (bitmap == null) views.setImageViewResource(id, app.outpost.valorant.R.drawable.outpost_widget_transparent);
    else views.setImageViewBitmap(id, bitmap);
  }

  static String resetText(long expiresAt, long now) {
    if (expiresAt <= 0) return "Shop reset unavailable";
    long remaining = Math.max(0, expiresAt - now);
    long minutes = (remaining + 59999) / 60000;
    if (minutes <= 0) return "Shop resets soon";
    long hours = minutes / 60;
    long rest = minutes % 60;
    if (hours <= 0) return "Resets in " + rest + "m";
    if (rest == 0) return "Resets in " + hours + "h";
    return "Resets in " + hours + "h " + rest + "m";
  }
}
