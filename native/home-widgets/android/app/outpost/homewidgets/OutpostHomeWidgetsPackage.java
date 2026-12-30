package app.outpost.homewidgets;

import com.facebook.react.ReactPackage;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.uimanager.ViewManager;
import java.util.Collections;
import java.util.List;

public final class OutpostHomeWidgetsPackage implements ReactPackage {
  @Override
  public List<NativeModule> createNativeModules(ReactApplicationContext context) {
    return Collections.singletonList(new OutpostHomeWidgetsModule(context));
  }

  @Override
  public List<ViewManager> createViewManagers(ReactApplicationContext context) {
    return Collections.emptyList();
  }

  public static void install(List<ReactPackage> packages) {
    for (ReactPackage p : packages) if (p instanceof OutpostHomeWidgetsPackage) return;
    packages.add(new OutpostHomeWidgetsPackage());
  }
}
