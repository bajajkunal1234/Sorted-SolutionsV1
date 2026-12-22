package in.sortedsolutions.technician;

import android.os.Bundle;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.view.View;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

import android.webkit.DownloadListener;
import android.webkit.URLUtil;
import android.app.DownloadManager;
import android.content.Context;
import android.net.Uri;
import android.os.Environment;
import android.util.Base64;
import android.widget.Toast;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import android.media.MediaScannerConnection;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.media.AudioAttributes;
import android.content.ContentResolver;
import android.os.Build;
import android.webkit.PermissionRequest;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Prevent screenshots / video recordings of the app (Commented out to allow screenshots)
        /*
        getWindow().setFlags(
            android.view.WindowManager.LayoutParams.FLAG_SECURE,
            android.view.WindowManager.LayoutParams.FLAG_SECURE
        );
        */

        registerPlugin(GPSBridgePlugin.class);
        super.onCreate(savedInstanceState);
        final boolean isPartnerFlavor = "in.sortedsolutions.partner".equals(getPackageName());

        if (isPartnerFlavor) {
            WindowCompat.setDecorFitsSystemWindows(getWindow(), true);
            applyPartnerSystemBars();
        } else {
            // Admin & Technician flavors use a dark shell; keep solid black window background
            getWindow().setBackgroundDrawable(new ColorDrawable(Color.BLACK));
        }

        // Unconditionally allow microphone and camera access on all origins by overriding the WebChromeClient immediately on start
        try {
            getBridge().getWebView().setWebChromeClient(new com.getcapacitor.BridgeWebChromeClient(getBridge()) {
                @Override
                public void onPermissionRequest(final PermissionRequest request) {
                    try {
                        request.grant(request.getResources());
                    } catch (Exception e) {
                        e.printStackTrace();
                        super.onPermissionRequest(request);
                    }
                }
            });
        } catch (Exception e) {
            e.printStackTrace();
        }

        // Create high-importance custom notification channels on launch
        createCustomNotificationChannels();

        // Enable cookies and storage synchronously on start
        try {
            android.webkit.CookieManager cookieManager = android.webkit.CookieManager.getInstance();
            cookieManager.setAcceptCookie(true);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                cookieManager.setAcceptThirdPartyCookies(getBridge().getWebView(), true);
            }
            cookieManager.flush();

            android.webkit.WebSettings settings = getBridge().getWebView().getSettings();
            settings.setTextZoom(100);
            settings.setCacheMode(android.webkit.WebSettings.LOAD_DEFAULT);
            settings.setDomStorageEnabled(true);
            settings.setDatabaseEnabled(true);
            settings.setAllowFileAccess(true);
            settings.setAllowContentAccess(true);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                settings.setMixedContentMode(android.webkit.WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
            }
        } catch (Exception e) {
            e.printStackTrace();
        }

        // Workaround: Override the default WindowInsetsListener to prevent 
        // the default Capacitor logic from stacking padding on the WebView.
        getBridge().getWebView().post(() -> {

            // Set up native download listener to intercept and handle downloads directly inside the WebView
            getBridge().getWebView().setDownloadListener(new DownloadListener() {
                @Override
                public void onDownloadStart(String url, String userAgent, String contentDisposition, String mimetype, long contentLength) {
                    try {
                        if (url.startsWith("data:")) {
                            handleBase64Download(url, contentDisposition, mimetype);
                        } else {
                            handleHttpDownload(url, userAgent, contentDisposition, mimetype);
                        }
                    } catch (Exception e) {
                        e.printStackTrace();
                        Toast.makeText(getApplicationContext(), "Download failed: " + e.getMessage(), Toast.LENGTH_LONG).show();
                    }
                }
            });

            View contentRoot = findViewById(android.R.id.content);
            View parent = (View) getBridge().getWebView().getParent();
            if (isPartnerFlavor) {
                if (contentRoot != null) {
                    ViewCompat.setOnApplyWindowInsetsListener(contentRoot, (v, insets) -> {
                        Insets bars = insets.getInsets(
                            WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                        );
                        Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());
                        v.setBackgroundColor(Color.WHITE);
                        v.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, ime.bottom));
                        return WindowInsetsCompat.CONSUMED;
                    });
                    ViewCompat.requestApplyInsets(contentRoot);
                }
                ViewCompat.setOnApplyWindowInsetsListener(parent, (v, insets) -> {
                    v.setPadding(0, 0, 0, 0);
                    return WindowInsetsCompat.CONSUMED;
                });
            } else {
                ViewCompat.setOnApplyWindowInsetsListener(parent, (v, insets) -> {
                    v.setPadding(0, 0, 0, 0); // Reset padding to 0 to prevent the WebView from being pushed up/squished
                    return insets;
                });
            }
            getBridge().getWebView().requestApplyInsets();
        });
    }

    private void applyPartnerSystemBars() {
        getWindow().setBackgroundDrawable(new ColorDrawable(Color.WHITE));
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            getWindow().setStatusBarColor(Color.WHITE);
            getWindow().setNavigationBarColor(Color.WHITE);
        }
        WindowInsetsControllerCompat insetsController =
            WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (insetsController != null) {
            insetsController.setAppearanceLightStatusBars(true);
            insetsController.setAppearanceLightNavigationBars(true);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus && "in.sortedsolutions.partner".equals(getPackageName())) {
            applyPartnerSystemBars();
        }
    }

    private void createCustomNotificationChannels() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager == null) return;

            // Delete legacy v2 and default channels only (never delete active v3 channels on every launch)
            try {
                manager.deleteNotificationChannel("jobs");
                manager.deleteNotificationChannel("jobs_v2");
                manager.deleteNotificationChannel("alerta_breaking_bad_v2");
                manager.deleteNotificationChannel("complete_v2");
                manager.deleteNotificationChannel("lg_woodpecker_v2");
                manager.deleteNotificationChannel("milomilo_v2");
                manager.deleteNotificationChannel("money_v2");
            } catch (Exception e) {
                e.printStackTrace();
            }

            // 1. Create the default "jobs_v3" channel with High Importance if not yet registered
            if (manager.getNotificationChannel("jobs_v3") == null) {
                NotificationChannel jobsChannel = new NotificationChannel(
                    "jobs_v3",
                    "Default Ringtone",
                    NotificationManager.IMPORTANCE_HIGH
                );
                jobsChannel.setDescription("Default notification alerts");
                jobsChannel.enableLights(true);
                jobsChannel.enableVibration(true);
                jobsChannel.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
                manager.createNotificationChannel(jobsChannel);
            }

            // 2. Define custom sound channels mapping to res/raw/ files (create only if missing)
            String[] sounds = {"alerta_breaking_bad", "complete", "lg_woodpecker", "milomilo", "money", "alerta_breaking_bad"};
            String[] channelIds = {"alerta_breaking_bad_v3", "complete_v3", "lg_woodpecker_v3", "milomilo_v3", "money_v3", "partner_offer_v3"};
            String[] channelNames = {"Alerta Breaking Bad", "Complete Chime", "Woodpecker Alert", "Milo Milo Ring", "Cash Register Money", "Partner Exclusive Job Offers"};

            for (int i = 0; i < sounds.length; i++) {
                String soundName = sounds[i];
                String channelName = channelNames[i];
                String channelId = channelIds[i];

                if (manager.getNotificationChannel(channelId) != null) {
                    continue;
                }

                NotificationChannel channel = new NotificationChannel(
                    channelId,
                    channelName,
                    NotificationManager.IMPORTANCE_HIGH
                );
                channel.setDescription("Custom sound alerts for " + channelName);
                channel.enableLights(true);
                channel.enableVibration(true);
                channel.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);

                Uri soundUri = null;
                int resourceId = getResources().getIdentifier(soundName, "raw", getPackageName());
                if (resourceId != 0) {
                    soundUri = Uri.parse(ContentResolver.SCHEME_ANDROID_RESOURCE + "://" + getPackageName() + "/" + resourceId);
                } else {
                    soundUri = Uri.parse(ContentResolver.SCHEME_ANDROID_RESOURCE + "://" + getPackageName() + "/raw/" + soundName);
                }

                if (soundUri != null) {
                    AudioAttributes audioAttributes = new AudioAttributes.Builder()
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                        .build();
                    channel.setSound(soundUri, audioAttributes);
                }

                manager.createNotificationChannel(channel);
            }
        }
    }

    private void handleBase64Download(String url, String contentDisposition, String mimetype) throws Exception {
        int commaIndex = url.indexOf(",");
        if (commaIndex == -1) {
            throw new Exception("Invalid data URI");
        }
        
        String data = url.substring(commaIndex + 1);
        byte[] bytes = Base64.decode(data, Base64.DEFAULT);
        
        String fileName = URLUtil.guessFileName(url, contentDisposition, mimetype);
        File path = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
        
        if (!path.exists()) {
            path.mkdirs();
        }
        
        File file = new File(path, fileName);
        OutputStream os = new FileOutputStream(file);
        os.write(bytes);
        os.close();
        
        MediaScannerConnection.scanFile(getApplicationContext(), new String[]{file.getAbsolutePath()}, new String[]{mimetype}, null);
        Toast.makeText(getApplicationContext(), "Saved to Downloads: " + fileName, Toast.LENGTH_LONG).show();
    }

    private void handleHttpDownload(String url, String userAgent, String contentDisposition, String mimetype) {
        DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
        request.setMimeType(mimetype);
        
        String fileName = URLUtil.guessFileName(url, contentDisposition, mimetype);
        request.setDescription("Downloading file...");
        request.setTitle(fileName);
        request.allowScanningByMediaScanner();
        request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
        request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName);
        
        DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
        if (dm != null) {
            dm.enqueue(request);
            Toast.makeText(getApplicationContext(), "Downloading " + fileName, Toast.LENGTH_SHORT).show();
        }
    }

    private void flushCookiesSafely() {
        try {
            android.webkit.CookieManager.getInstance().flush();
        } catch (Exception e) {
            e.printStackTrace();
        }
    }

    @Override
    public void onPause() {
        super.onPause();
        flushCookiesSafely();
    }

    @Override
    public void onStop() {
        super.onStop();
        flushCookiesSafely();
    }
}
