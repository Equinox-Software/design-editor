package pxnx.slate;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.res.Configuration;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.util.Log;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.zip.GZIPOutputStream;

/**
 * A thin WebView around the Slate design editor's static build. The page is
 * served from a virtual https origin so it is a secure context, and
 * shouldInterceptRequest maps the page's URLs onto the APK assets: the static
 * files directly and the pre-rendered docs under /api/docs.
 */
public class MainActivity extends Activity {
    private static final String START_URL = "https://slate.local/";
    private static final String ASSET_HOST = "slate.local";
    private static final int FILE_CHOOSER_REQUEST = 1;
    private static final String TAG = "SlateWeb";

    private WebView webView;
    private ValueCallback<Uri[]> fileChooserCallback;

    /**
     * Save links in the editor are blob: URLs created in JavaScript. WebView's
     * DownloadListener cannot read those, so this hook fetches the blob in the
     * page and hands the bytes to the SlateAndroid bridge.
     */
    private static final String DOWNLOAD_HOOK = """
            (() => {
              if (window.__slateAndroidDownloadHook) return;
              window.__slateAndroidDownloadHook = true;
              document.addEventListener('click', (event) => {
                const target = event.target;
                const link = target && target.closest ? target.closest('a[download]') : null;
                if (!link) return;
                const href = link.href || '';
                if (!href.startsWith('blob:') && !href.startsWith('data:')) return;
                event.preventDefault();
                const name = link.download || 'download';
                fetch(href).then((response) => response.blob()).then((blob) => {
                  const reader = new FileReader();
                  reader.onload = () => {
                    const data = String(reader.result || '');
                    const comma = data.indexOf(',');
                    if (comma >= 0 && window.SlateAndroid) {
                      window.SlateAndroid.saveFile(
                        name,
                        blob.type || 'application/octet-stream',
                        data.slice(comma + 1)
                      );
                    }
                  };
                  reader.readAsDataURL(blob);
                }).catch(() => {});
              }, true);
            })();
            """;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            getWindow().setDecorFitsSystemWindows(false);
        }

        FrameLayout root = new FrameLayout(this);
        webView = new WebView(this);
        root.addView(webView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT));
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                Insets bars = insets.getInsets(
                        WindowInsets.Type.systemBars()
                                | WindowInsets.Type.displayCutout()
                                | WindowInsets.Type.ime());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        setContentView(root);
        applySystemBarAppearance();

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);

        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
            WebView.setWebContentsDebuggingEnabled(true);
        }

        webView.addJavascriptInterface(new HostBridge(), "SlateAndroid");
        webView.setWebViewClient(new AssetClient());
        webView.setWebChromeClient(new ChromeClient());
        webView.loadUrl(START_URL);
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        applySystemBarAppearance();
        if (webView != null) {
            webView.getRootView().requestApplyInsets();
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != FILE_CHOOSER_REQUEST) return;
        ValueCallback<Uri[]> callback = fileChooserCallback;
        fileChooserCallback = null;
        if (callback != null) {
            callback.onReceiveValue(
                    WebChromeClient.FileChooserParams.parseResult(resultCode, data));
        }
    }

    private void applySystemBarAppearance() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return;
        boolean dark = (getResources().getConfiguration().uiMode
                & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        WindowInsetsController controller = getWindow().getInsetsController();
        if (controller == null) return;
        int light = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
        controller.setSystemBarsAppearance(dark ? 0 : light, light);
    }

    private final class AssetClient extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if ("https".equals(uri.getScheme()) && ASSET_HOST.equals(uri.getHost())) {
                return serve(uri);
            }
            return null;
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            view.evaluateJavascript(DOWNLOAD_HOOK, null);
        }
    }

    private final class ChromeClient extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(
                WebView view,
                ValueCallback<Uri[]> callback,
                FileChooserParams params) {
            if (fileChooserCallback != null) {
                fileChooserCallback.onReceiveValue(null);
            }
            fileChooserCallback = callback;
            Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType("*/*");
            try {
                startActivityForResult(
                        Intent.createChooser(intent, "Open file"),
                        FILE_CHOOSER_REQUEST);
            } catch (ActivityNotFoundException error) {
                fileChooserCallback = null;
                return false;
            }
            return true;
        }

        @Override
        public boolean onConsoleMessage(ConsoleMessage message) {
            Log.d(TAG, message.message() + " @" + message.lineNumber());
            return true;
        }
    }

    private final class HostBridge {
        @JavascriptInterface
        public void saveFile(String name, String mime, String base64) {
            final String fileName = safeFileName(name);
            final String type = mime == null || mime.isEmpty()
                    ? "application/octet-stream"
                    : mime;
            final byte[] bytes;
            try {
                bytes = Base64.decode(base64, Base64.DEFAULT);
            } catch (IllegalArgumentException error) {
                showToast("Could not save " + fileName);
                return;
            }
            new Thread(() -> {
                try {
                    String where = writeDownload(fileName, type, bytes);
                    showToast("Saved " + fileName + " to " + where);
                } catch (Exception error) {
                    Log.w(TAG, "save failed", error);
                    showToast("Could not save " + fileName + ": " + error.getMessage());
                }
            }).start();
        }
    }

    private static String safeFileName(String name) {
        String value = name == null ? "" : name.replace('\\', '/');
        int slash = value.lastIndexOf('/');
        if (slash >= 0) value = value.substring(slash + 1);
        value = value.replaceAll("[\\p{Cntrl}]", "").trim();
        return value.isEmpty() ? "download" : value;
    }

    private String writeDownload(String name, String mime, byte[] bytes) throws IOException {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ContentValues values = new ContentValues();
            values.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
            values.put(MediaStore.MediaColumns.MIME_TYPE, mime);
            values.put(MediaStore.MediaColumns.RELATIVE_PATH,
                    Environment.DIRECTORY_DOWNLOADS + "/Slate");
            values.put(MediaStore.MediaColumns.IS_PENDING, 1);
            Uri item = getContentResolver()
                    .insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
            if (item == null) throw new IOException("could not create the download");
            try (java.io.OutputStream out = getContentResolver().openOutputStream(item)) {
                if (out == null) throw new IOException("could not open the download");
                out.write(bytes);
            } catch (IOException error) {
                getContentResolver().delete(item, null, null);
                throw error;
            }
            ContentValues done = new ContentValues();
            done.put(MediaStore.MediaColumns.IS_PENDING, 0);
            getContentResolver().update(item, done, null, null);
            return "Downloads/Slate/" + name;
        }
        File dir = new File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "Slate");
        if (!dir.isDirectory() && !dir.mkdirs()) {
            throw new IOException("could not create " + dir);
        }
        File file = new File(dir, name);
        try (FileOutputStream out = new FileOutputStream(file)) {
            out.write(bytes);
        }
        return file.getAbsolutePath();
    }

    private void showToast(String message) {
        runOnUiThread(() -> Toast.makeText(this, message, Toast.LENGTH_SHORT).show());
    }

    private WebResourceResponse serve(Uri uri) {
        String path = uri.getPath();
        if (path == null || path.isEmpty()) path = "/";
        if (path.equals("/api/docs") || path.equals("/api/docs/")) {
            return asset("docs/index.json", "application/json");
        }
        if (path.startsWith("/api/docs/")) {
            String slug = path.substring("/api/docs/".length());
            if (!slug.matches("[A-Za-z0-9_-]+")) return notFound("Unknown document");
            return asset("docs/" + slug + ".md", "text/markdown");
        }
        if (path.startsWith("/api/")) {
            return new WebResourceResponse(
                    "application/json",
                    "utf-8",
                    404,
                    "Not Found",
                    new HashMap<>(),
                    new ByteArrayInputStream(
                            "{\"error\":\"not available in the Slate Android app\"}"
                                    .getBytes(StandardCharsets.UTF_8)));
        }
        if (path.equals("/data/mui-icons.json.gz")) {
            return muiIconsAsset();
        }
        String file = path.equals("/") ? "index.html" : path.substring(1);
        if (file.contains("..") || file.startsWith("/") || file.indexOf('\0') >= 0) {
            return notFound("Not found");
        }
        return asset(file, mimeType(file));
    }

    /**
     * The MUI icon data ships as a .gz file, but some aapt2 versions unpack
     * gzipped assets into the APK as plain JSON. Serve the .gz asset when it
     * survived packaging and otherwise compress the unpacked JSON again, so
     * the client always receives the gzip stream it expects.
     */
    private WebResourceResponse muiIconsAsset() {
        try {
            return new WebResourceResponse(
                    "application/gzip",
                    null,
                    200,
                    "OK",
                    new HashMap<>(),
                    getAssets().open("data/mui-icons.json.gz"));
        } catch (IOException ignored) {
            // fall through to the unpacked asset
        }
        try (InputStream in = getAssets().open("data/mui-icons.json")) {
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            try (GZIPOutputStream gzip = new GZIPOutputStream(bytes)) {
                byte[] buffer = new byte[8192];
                int read;
                while ((read = in.read(buffer)) != -1) {
                    gzip.write(buffer, 0, read);
                }
            }
            return new WebResourceResponse(
                    "application/gzip",
                    null,
                    200,
                    "OK",
                    new HashMap<>(),
                    new ByteArrayInputStream(bytes.toByteArray()));
        } catch (IOException error) {
            return notFound("Not found: data/mui-icons.json.gz");
        }
    }

    private WebResourceResponse asset(String assetPath, String mime) {
        try {
            InputStream stream = getAssets().open(assetPath);
            boolean textual = mime.startsWith("text/")
                    || mime.equals("application/javascript")
                    || mime.equals("application/json")
                    || mime.equals("image/svg+xml");
            return new WebResourceResponse(
                    mime,
                    textual ? "utf-8" : null,
                    200,
                    "OK",
                    new HashMap<>(),
                    stream);
        } catch (IOException error) {
            return notFound("Not found: " + assetPath);
        }
    }

    private WebResourceResponse notFound(String message) {
        Map<String, String> headers = new HashMap<>();
        return new WebResourceResponse(
                "text/plain",
                "utf-8",
                404,
                "Not Found",
                headers,
                new ByteArrayInputStream(message.getBytes(StandardCharsets.UTF_8)));
    }

    private static String mimeType(String path) {
        String lower = path.toLowerCase(Locale.ROOT);
        if (lower.endsWith(".html")) return "text/html";
        if (lower.endsWith(".css")) return "text/css";
        if (lower.endsWith(".js") || lower.endsWith(".mjs")) return "application/javascript";
        if (lower.endsWith(".json")) return "application/json";
        if (lower.endsWith(".md")) return "text/markdown";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".gif")) return "image/gif";
        if (lower.endsWith(".webp")) return "image/webp";
        if (lower.endsWith(".ico")) return "image/x-icon";
        if (lower.endsWith(".gz")) return "application/gzip";
        if (lower.endsWith(".woff2")) return "font/woff2";
        if (lower.endsWith(".woff")) return "font/woff";
        if (lower.endsWith(".ttf")) return "font/ttf";
        if (lower.endsWith(".txt")) return "text/plain";
        return "application/octet-stream";
    }
}
