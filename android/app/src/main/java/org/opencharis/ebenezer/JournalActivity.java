package org.opencharis.ebenezer;

import android.Manifest;
import android.app.Activity;
import android.app.KeyguardManager;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.provider.DocumentsContract;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.webkit.WebViewAssetLoader;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/** Shows the same app as the web, from files inside the APK. It has no internet permission. */
public final class JournalActivity extends Activity {
    private static final String ORIGIN = "https://appassets.androidplatform.net/assets/";
    private static final int SAVE = 1, OPEN = 2, NOTICE = 3, UNLOCK = 4;
    /** Coming back within a minute does not ask again. */
    private static final long AWAY = 60_000;
    private FrameLayout frame;
    private View cover;
    private WebView page;
    private String unsaved;
    private ValueCallback<Uri[]> chosen;
    private volatile String insets = "0,0";
    private int density;
    private volatile boolean night;
    private boolean open, asking;
    private long left;
    /** The address to load once the journal may be seen. */
    private String pending;

    /** What the page can ask the phone to do. Only the files inside this APK can reach it. */
    private final class Phone {
        @JavascriptInterface public boolean night() { return night; }

        @JavascriptInterface public String insets() { return insets; }

        /** Match the system bars to the colors at the top and bottom of the page. */
        @JavascriptInterface public void paint(String top, String bottom) {
            int above = Color.parseColor(top), below = Color.parseColor(bottom);
            runOnUiThread(() -> {
                frame.setBackgroundColor(below);
                WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(getWindow(), frame);
                bars.setAppearanceLightStatusBars(Color.luminance(above) > 0.3f);
                bars.setAppearanceLightNavigationBars(Color.luminance(below) > 0.3f);
            });
        }

        /** Whether the app asks for the phone's own fingerprint or PIN. */
        @JavascriptInterface public boolean guard() { return guarded(); }

        /** False when the phone has no lock of its own. */
        @JavascriptInterface public boolean setGuard(boolean on) {
            if (on && !getSystemService(KeyguardManager.class).isDeviceSecure()) return false;
            choices().edit().putBoolean("guard", on).apply();
            runOnUiThread(JournalActivity.this::conceal);
            return true;
        }

        /** The time of the daily notice, such as 21:00, or nothing when there is none. */
        @JavascriptInterface public String reminder() { return Reminder.time(JournalActivity.this); }

        /** Show a notice every day. Newer phones ask the person first. The answer reaches the page as EbenezerReminded. */
        @JavascriptInterface public void remind(String title, String channel, int hour, int minute) {
            runOnUiThread(() -> {
                Reminder.set(JournalActivity.this, title, channel, hour, minute);
                if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
                    requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, NOTICE);
                else reminded();
            });
        }

        @JavascriptInterface public void forget() { Reminder.stop(JournalActivity.this); }

        /** Let the person choose where the file goes. The answer reaches the page as EbenezerSaved. */
        @JavascriptInterface public void save(String name, String content, String type) {
            runOnUiThread(() -> {
                unsaved = content;
                try {
                    startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE).setType(type).putExtra(Intent.EXTRA_TITLE, name), SAVE);
                } catch (ActivityNotFoundException ex) {
                    unsaved = null;
                    tell("EbenezerSaved('failed')");
                }
            });
        }
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        night = isNight(getResources().getConfiguration());
        density = getResources().getConfiguration().densityDpi;
        // Closing the app from the phone's settings also cancels its notices.
        Reminder.plan(this);
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        if (Build.VERSION.SDK_INT >= 29) getWindow().setNavigationBarContrastEnforced(false);
        if (Build.VERSION.SDK_INT >= 28)
            getWindow().getAttributes().layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        page = new WebView(this);
        page.setBackgroundColor(getColor(R.color.paper));
        page.setOverScrollMode(View.OVER_SCROLL_NEVER);
        frame = new FrameLayout(this);
        frame.setBackgroundColor(getColor(R.color.paper));
        frame.addView(page);
        cover = cover();
        frame.addView(cover);
        setContentView(frame);
        conceal();
        // The page draws under the bars, and learns their size. The keyboard makes it shorter.
        ViewCompat.setOnApplyWindowInsetsListener(frame, (view, all) -> {
            Insets bars = all.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            int keyboard = all.getInsets(WindowInsetsCompat.Type.ime()).bottom;
            view.setPadding(bars.left, 0, bars.right, keyboard);
            float density = getResources().getDisplayMetrics().density;
            insets = Math.round(bars.top / density) + "," + (keyboard > 0 ? 0 : Math.round(bars.bottom / density));
            tell("globalThis.EbenezerInsets?.(" + insets + ")");
            return WindowInsetsCompat.CONSUMED;
        });

        WebSettings settings = page.getSettings();
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setDomStorageEnabled(true);
        settings.setJavaScriptEnabled(true);
        settings.setSafeBrowsingEnabled(false);
        CookieManager.getInstance().setAcceptCookie(false);
        // Keep the phone from offering to store notes elsewhere.
        page.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        page.addJavascriptInterface(new Phone(), "EbenezerAndroid");
        WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this)).build();
        page.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return loader.shouldInterceptRequest(request.getUrl());
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !request.getUrl().toString().startsWith(ORIGIN);
            }
            /** The phone ran out of memory for the page. Start it again instead of closing the app. */
            @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                frame.removeView(view);
                recreate();
                return true;
            }
        });
        page.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (chosen != null) chosen.onReceiveValue(null);
                chosen = callback;
                try {
                    // File managers rarely know that a backup is JSON, so show every file. The page checks it.
                    startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), OPEN);
                } catch (ActivityNotFoundException ex) {
                    chosen = null;
                    return false;
                }
                return true;
            }
        });
        if (Build.VERSION.SDK_INT >= 33)
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::goBack);
        String address = state == null ? null : state.getString("address");
        pending = address != null && address.startsWith(ORIGIN) ? address : ORIGIN + "index.html";
        asking = state != null && state.getBoolean("asking");
    }

    private SharedPreferences choices() { return getSharedPreferences("choices", MODE_PRIVATE); }

    private boolean guarded() {
        return choices().getBoolean("guard", false) && getSystemService(KeyguardManager.class).isDeviceSecure();
    }

    /** While the app asks for the fingerprint or PIN, its notes stay out of the recent apps picture. */
    private void conceal() {
        boolean on = guarded();
        if (Build.VERSION.SDK_INT >= 33) setRecentsScreenshotEnabled(!on);
        else if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
    }

    /** The icon and one button, for whoever closes the phone's question without answering it. */
    private View cover() {
        float unit = getResources().getDisplayMetrics().density;
        ImageView mark = new ImageView(this);
        mark.setImageResource(R.drawable.mark);
        Button button = new Button(this);
        button.setText(R.string.open);
        button.setAllCaps(false);
        button.setTextSize(17);
        button.setTypeface(Typeface.DEFAULT_BOLD);
        button.setTextColor(getColor(R.color.paper));
        button.setStateListAnimator(null);
        GradientDrawable pill = new GradientDrawable();
        pill.setColor(getColor(R.color.strong));
        pill.setCornerRadius(27 * unit);
        button.setBackground(pill);
        button.setMinimumHeight(Math.round(54 * unit));
        button.setPadding(Math.round(36 * unit), 0, Math.round(36 * unit), 0);
        button.setOnClickListener(view -> ask());
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setBackgroundColor(getColor(R.color.paper));
        box.setClickable(true);
        box.addView(mark, Math.round(132 * unit), Math.round(132 * unit));
        box.addView(button, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        box.setVisibility(View.GONE);
        return box;
    }

    /** The phone asks its own question. This app never sees the fingerprint or the PIN. */
    @SuppressWarnings("deprecation")
    private void ask() {
        Intent question = getSystemService(KeyguardManager.class).createConfirmDeviceCredentialIntent("Ebenezer", getString(R.string.unlock));
        if (question == null) { reveal(); return; }
        asking = true;
        startActivityForResult(question, UNLOCK);
    }

    private void reveal() {
        open = true;
        if (pending != null) page.loadUrl(pending);
        pending = null;
        cover.setVisibility(View.GONE);
        page.setVisibility(View.VISIBLE);
    }

    private void reminded() {
        boolean allowed = Reminder.allowed(this);
        if (!allowed) Reminder.stop(this);
        tell("globalThis.EbenezerReminded?.(" + allowed + ")");
    }

    @Override public void onRequestPermissionsResult(int request, String[] names, int[] results) {
        super.onRequestPermissionsResult(request, names, results);
        if (request == NOTICE) reminded();
    }

    private static boolean isNight(Configuration now) {
        return (now.uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }

    private void tell(String script) {
        if (page != null) page.evaluateJavascript(script, null);
    }

    private void goBack() {
        if (!open) { moveTaskToBack(true); return; }
        page.evaluateJavascript("globalThis.EbenezerBack?.()", handled -> {
            if (!"true".equals(handled) && !isFinishing()) moveTaskToBack(true);
        });
    }

    /** Up to Android 12. Later versions use the callback registered in onCreate. */
    @SuppressWarnings({"deprecation", "GestureBackNavigation"})
    @Override public void onBackPressed() { goBack(); }

    @Override public void onConfigurationChanged(Configuration now) {
        super.onConfigurationChanged(now);
        night = isNight(now);
        page.getSettings().setTextZoom(Math.round(now.fontScale * 100));
        tell("globalThis.EbenezerNight?.()");
        if (density == now.densityDpi) return;
        density = now.densityDpi;
        // A new density changes the scale of the page but not its width. A nudge makes it measure itself
        // again, without loading it anew and losing what someone is writing.
        nudge(1);
        page.postDelayed(() -> nudge(0), 120);
    }

    private void nudge(int margin) {
        FrameLayout.LayoutParams place = (FrameLayout.LayoutParams) page.getLayoutParams();
        place.rightMargin = margin;
        page.setLayoutParams(place);
    }

    @Override protected void onStart() {
        super.onStart();
        page.onResume();
        if (open && left > 0 && SystemClock.elapsedRealtime() - left > AWAY && guarded()) open = false;
        left = 0;
        if (open || !guarded()) { reveal(); return; }
        page.setVisibility(View.INVISIBLE);
        cover.setVisibility(View.VISIBLE);
        if (!asking) ask();
    }

    @Override protected void onStop() {
        if (open) left = SystemClock.elapsedRealtime();
        if (guarded()) page.setVisibility(View.INVISIBLE);
        page.onPause();
        super.onStop();
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        Uri place = result == RESULT_OK && data != null ? data.getData() : null;
        if (request == UNLOCK) {
            asking = false;
            if (result == RESULT_OK) reveal();
        } else if (request == OPEN && chosen != null) {
            chosen.onReceiveValue(place == null ? null : new Uri[] {place});
            chosen = null;
        } else if (request == SAVE) {
            String content = unsaved;
            unsaved = null;
            if (place == null) tell("EbenezerSaved('cancelled')");
            else new Thread(() -> {
                boolean written = content != null && write(place, content);
                // The phone closed the app while the folder was being chosen: do not leave an empty file.
                if (content == null) discard(place);
                runOnUiThread(() -> tell("globalThis.EbenezerSaved?.('" + (written ? "saved" : "failed") + "')"));
            }).start();
        } else super.onActivityResult(request, result, data);
    }

    /** An incomplete backup is worse than none, so a failed one is removed. */
    private boolean write(Uri place, String content) {
        try (OutputStream out = getContentResolver().openOutputStream(place, "wt")) {
            if (out == null) return false;
            out.write(content.getBytes(StandardCharsets.UTF_8));
            out.flush();
            return true;
        } catch (Exception ex) {
            discard(place);
            return false;
        }
    }

    private void discard(Uri place) {
        try { DocumentsContract.deleteDocument(getContentResolver(), place); } catch (Exception ignored) { /* Some places do not allow it. */ }
    }

    @Override protected void onSaveInstanceState(Bundle out) {
        out.putString("address", pending != null ? pending : page.getUrl());
        out.putBoolean("asking", asking);
        super.onSaveInstanceState(out);
    }

    @Override protected void onDestroy() {
        page.destroy();
        page = null;
        super.onDestroy();
    }
}
