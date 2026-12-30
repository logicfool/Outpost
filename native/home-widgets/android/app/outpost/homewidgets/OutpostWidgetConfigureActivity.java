package app.outpost.homewidgets;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import org.json.JSONArray;
import org.json.JSONObject;

abstract class OutpostWidgetConfigureActivity extends Activity {
  private int widgetId = AppWidgetManager.INVALID_APPWIDGET_ID;

  abstract String kind();
  abstract String heading();
  abstract void updateWidget(int id);

  @Override
  protected void onCreate(Bundle state) {
    super.onCreate(state);
    setResult(RESULT_CANCELED);
    widgetId = getIntent().getIntExtra(
      AppWidgetManager.EXTRA_APPWIDGET_ID,
      AppWidgetManager.INVALID_APPWIDGET_ID
    );
    if (widgetId == AppWidgetManager.INVALID_APPWIDGET_ID) {
      finish();
      return;
    }

    LinearLayout content = new LinearLayout(this);
    content.setOrientation(LinearLayout.VERTICAL);
    content.setGravity(Gravity.CENTER_HORIZONTAL);
    content.setPadding(dp(20), dp(24), dp(20), dp(20));
    content.setBackgroundColor(Color.rgb(5, 7, 12));

    TextView title = new TextView(this);
    title.setText(heading());
    title.setTextColor(Color.WHITE);
    title.setTextSize(22);
    title.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
    content.addView(title);

    TextView subtitle = new TextView(this);
    subtitle.setText("Choose which account this widget follows.");
    subtitle.setTextColor(Color.rgb(154, 160, 170));
    subtitle.setTextSize(13);
    subtitle.setPadding(0, dp(8), 0, dp(18));
    content.addView(subtitle);

    addChoice(content, "active", "Active account", "Follows the account currently selected in Outpost");
    JSONArray accounts = OutpostWidgetData.accounts(this);
    if (accounts != null) {
      for (int i = 0; i < Math.min(accounts.length(), 10); i++) {
        JSONObject account = accounts.optJSONObject(i);
        if (account == null) continue;
        String slot = account.optString("slot", "account" + (i + 1));
        String name = account.optString("accountName", "Account " + (i + 1));
        String detail = "Account slot " + (i + 1);
        addChoice(content, slot, name, detail);
      }
    }

    ScrollView scroll = new ScrollView(this);
    scroll.addView(content);
    setContentView(scroll);
  }

  private void addChoice(LinearLayout parent, String value, String titleText, String detailText) {
    LinearLayout row = new LinearLayout(this);
    row.setOrientation(LinearLayout.VERTICAL);
    row.setPadding(dp(14), dp(12), dp(14), dp(12));
    GradientDrawable background = new GradientDrawable();
    background.setColor(Color.rgb(22, 25, 33));
    background.setCornerRadius(dp(14));
    background.setStroke(dp(1), Color.rgb(42, 45, 54));
    row.setBackground(background);

    TextView title = new TextView(this);
    title.setText(titleText);
    title.setTextColor(Color.WHITE);
    title.setTextSize(15);
    title.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
    row.addView(title);

    TextView detail = new TextView(this);
    detail.setText(detailText);
    detail.setTextColor(Color.rgb(141, 147, 158));
    detail.setTextSize(11);
    row.addView(detail);

    LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
      LinearLayout.LayoutParams.MATCH_PARENT,
      LinearLayout.LayoutParams.WRAP_CONTENT
    );
    params.setMargins(0, 0, 0, dp(10));
    parent.addView(row, params);
    row.setOnClickListener(new View.OnClickListener() {
      @Override
      public void onClick(View view) {
        choose(value);
      }
    });
  }

  private void choose(String value) {
    OutpostWidgetData.prefs(this)
      .edit()
      .putString("choice_" + kind() + "_" + widgetId, value)
      .apply();
    updateWidget(widgetId);
    Intent result = new Intent();
    result.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId);
    setResult(RESULT_OK, result);
    finish();
  }

  private int dp(int value) {
    return (int) (value * getResources().getDisplayMetrics().density + 0.5f);
  }
}
