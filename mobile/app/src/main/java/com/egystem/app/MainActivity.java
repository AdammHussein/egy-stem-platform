package com.egystem.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.text.TextUtils;
import android.util.Base64;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import java.io.IOException;
import java.io.OutputStream;

/**
 * EGY STEM for Android: the same platform and accounts as the website, in a window that Android itself
 * keeps out of screenshots, screen recordings, screen sharing and the recent-apps preview (FLAG_SECURE).
 * Honest limits (docs/security-and-limits.md): another phone's camera and rooted phones are not blocked.
 */
public class MainActivity extends Activity {
    private static final int PICK_FILE = 1;
    private static final int SAVE_FILE = 2;

    private FrameLayout root;
    private WebView web;
    private View fullscreen;
    private WebChromeClient.CustomViewCallback fullscreenDone;
    private ValueCallback<Uri[]> fileDone;
    private byte[] toSave;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        // The core protection. Set before anything is drawn and never cleared.
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);

        root = new FrameLayout(this);
        root.setBackgroundColor(getColor(R.color.navy));
        web = createWebView();
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);
        keepClearOfSystemBars();

        if (Links.isOutdated(web.getSettings().getUserAgentString())) showUpdateNeeded();
        else if (state == null || web.restoreState(state) == null) web.loadUrl(Links.startUrl(BuildConfig.APP_URL, getIntent().getDataString()));
    }

    @SuppressLint("SetJavaScriptEnabled")
    private WebView createWebView() {
        WebView w = new WebView(this);
        w.setBackgroundColor(getColor(R.color.navy));
        WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false); // our play button starts the video inside YouTube's frame
        // The website plays recordings here instead of offering the download.
        s.setUserAgentString(s.getUserAgentString() + " EGYSTEMApp/" + BuildConfig.VERSION_NAME);
        w.setWebViewClient(new Pages());
        w.setWebChromeClient(new Chrome());
        w.addJavascriptInterface(new Files(), "EgyFiles");
        return w;
    }

    /** Android 15+ draws apps behind the status and navigation bars, so the page is inset by hand. */
    private void keepClearOfSystemBars() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) return;
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            Insets i = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
            if (fullscreen == null) v.setPadding(i.left, i.top, i.right, i.bottom);
            else v.setPadding(0, 0, 0, 0);
            return WindowInsets.CONSUMED;
        });
    }

    private void showUpdateNeeded() {
        String pkg = "com.google.android.webview";
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && WebView.getCurrentWebViewPackage() != null) pkg = WebView.getCurrentWebViewPackage().packageName;
        showMessage(web, "Update Android System WebView from Google Play, then open the app again.", "حدّث Android System WebView من Google Play، وبعدها افتح التطبيق تاني.",
            "Update · حدّث", "https://play.google.com/store/apps/details?id=" + pkg);
    }

    /** A full-page message with one button, in both languages. */
    private static void showMessage(WebView view, String en, String ar, String button, String url) {
        view.loadDataWithBaseURL(BuildConfig.APP_URL,
            "<meta name='viewport' content='width=device-width'><body style='margin:0;min-height:100vh;display:grid;place-content:center;gap:20px;"
                + "text-align:center;background:#1D3557;color:#fff;font:18px sans-serif;padding:24px;box-sizing:border-box'>"
                + "<p>" + en + "</p><p dir='rtl'>" + ar + "</p>"
                + "<a style='background:#4DB2F7;color:#0b1b2e;padding:14px 24px;border-radius:10px;text-decoration:none;font-weight:bold' href='"
                + TextUtils.htmlEncode(url) + "'>" + button + "</a>",
            "text/html", "utf-8", null);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        String link = intent.getDataString();
        if (link == null || Links.isOutdated(web.getSettings().getUserAgentString())) return; // opened again from the launcher: stay on the same page
        closeFullscreen();
        web.loadUrl(Links.startUrl(BuildConfig.APP_URL, link));
    }

    @Override
    public void onBackPressed() {
        if (fullscreen != null) closeFullscreen();
        else if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onPause() {
        web.onPause(); // no lecture sound in the background
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onDestroy() {
        root.removeAllViews();
        web.destroy();
        super.onDestroy();
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        if (request == PICK_FILE && fileDone != null) {
            fileDone.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            fileDone = null;
        }
        if (request == SAVE_FILE) {
            byte[] bytes = toSave;
            toSave = null;
            if (result != RESULT_OK || data == null || data.getData() == null || bytes == null) return;
            try (OutputStream out = getContentResolver().openOutputStream(data.getData())) {
                if (out == null) throw new IOException("no stream");
                out.write(bytes);
                Toast.makeText(this, R.string.saved, Toast.LENGTH_SHORT).show();
            } catch (IOException | SecurityException e) {
                Toast.makeText(this, R.string.not_saved, Toast.LENGTH_LONG).show();
            }
        }
    }

    private void closeFullscreen() {
        if (fullscreen == null) return;
        root.removeView(fullscreen);
        fullscreen = null;
        web.setVisibility(View.VISIBLE);
        setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_VISIBLE);
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        root.requestApplyInsets();
        fullscreenDone.onCustomViewHidden();
        fullscreenDone = null;
    }

    private final class Pages extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            String url = request.getUrl().toString();
            if (!request.isForMainFrame() || Links.isInside(BuildConfig.APP_URL, url)) return false;
            if (Links.canOpenExternally(url)) {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, request.getUrl()).addCategory(Intent.CATEGORY_BROWSABLE));
                } catch (ActivityNotFoundException e) {
                    // No browser on the phone: stay on the page.
                }
            }
            return true;
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (!request.isForMainFrame()) return;
            showMessage(view, "No internet connection", "مفيش اتصال بالإنترنت", "Try again · جرّب تاني", request.getUrl().toString());
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            recreate(); // low memory ended the page: open again instead of crashing
            return true;
        }
    }

    /**
     * Lets the website save a handout or a certificate. A page can only open Android's own "save as" screen:
     * the student chooses the place, or cancels. Videos never pass through here.
     */
    private final class Files {
        @JavascriptInterface
        public void save(String name, String type, String base64) {
            if (!Links.canSave(type)) return;
            final byte[] bytes;
            try {
                bytes = Base64.decode(base64, Base64.DEFAULT);
            } catch (IllegalArgumentException e) {
                return;
            }
            runOnUiThread(() -> {
                Intent ask = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(type).putExtra(Intent.EXTRA_TITLE, name);
                toSave = bytes;
                try {
                    startActivityForResult(ask, SAVE_FILE);
                } catch (ActivityNotFoundException e) {
                    toSave = null;
                    Toast.makeText(MainActivity.this, R.string.not_saved, Toast.LENGTH_LONG).show();
                }
            });
        }
    }

    private final class Chrome extends WebChromeClient {
        /** Fullscreen stays inside this protected window (a separate dialog would not be protected). */
        @Override
        public void onShowCustomView(View view, CustomViewCallback done) {
            if (fullscreen != null) {
                done.onCustomViewHidden();
                return;
            }
            fullscreen = view;
            fullscreenDone = done;
            view.setBackgroundColor(Color.BLACK);
            root.setPadding(0, 0, 0, 0);
            root.addView(view, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            web.setVisibility(View.INVISIBLE);
            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        }

        @Override
        public void onHideCustomView() {
            closeFullscreen();
        }

        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> done, FileChooserParams params) {
            if (fileDone != null) fileDone.onReceiveValue(null);
            fileDone = done;
            try {
                startActivityForResult(params.createIntent(), PICK_FILE);
                return true;
            } catch (ActivityNotFoundException e) {
                fileDone = null;
                return false;
            }
        }
    }
}
