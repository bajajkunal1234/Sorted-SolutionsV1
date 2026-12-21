package in.sortedsolutions.technician;

import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.location.LocationManager;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkInfo;
import android.net.Uri;
import android.os.BatteryManager;
import android.os.Build;
import android.provider.Settings;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.PermissionState;
import com.getcapacitor.annotation.PermissionCallback;
import android.Manifest;

@CapacitorPlugin(
    name = "GPSBridgePlugin",
    permissions = {
        @Permission(
            alias = "location",
            strings = {
                Manifest.permission.ACCESS_FINE_LOCATION,
                Manifest.permission.ACCESS_COARSE_LOCATION
            }
        ),
        @Permission(
            alias = "microphone",
            strings = {
                Manifest.permission.RECORD_AUDIO
            }
        )
    }
)
public class GPSBridgePlugin extends Plugin {

    private static final String PREFS_NAME = "SortedSolutionsGPS";
    private static final String KEY_TECH_ID = "technician_id";
    private static final String KEY_SESSION_TOKEN = "session_token";
    private static final String KEY_APP_MODE = "app_mode";
    private static final String KEY_PARTNER_TRIP_ACTIVE = "partner_trip_active";
    private static final String KEY_ACTIVE_JOB_ID = "active_job_id";
    private static final Set<String> EXTERNAL_SCHEMES = new HashSet<>(Arrays.asList(
        "upi", "tez", "phonepe", "paytmmp", "bhim", "gpay",
        "whatsapp", "tel", "mailto", "geo", "google.navigation"
    ));

    private void startBackgroundServiceInternal() {
        Context context = getContext();
        Intent serviceIntent = new Intent(context, BackgroundLocationService.class);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(serviceIntent);
            } else {
                context.startService(serviceIntent);
            }
        } catch (Exception e) {
            e.printStackTrace();
        }
    }

    private void stopBackgroundServiceInternal() {
        Context context = getContext();
        try {
            Intent serviceIntent = new Intent(context, BackgroundLocationService.class);
            context.stopService(serviceIntent);
        } catch (Exception e) {
            e.printStackTrace();
        }
    }

    @Override
    public Boolean shouldOverrideLoad(Uri url) {
        if (url == null || url.getScheme() == null) return null;
        String scheme = url.getScheme().toLowerCase();
        Context context = getContext();

        if ("intent".equals(scheme)) {
            try {
                Intent parsed = Intent.parseUri(url.toString(), Intent.URI_INTENT_SCHEME);
                if (parsed != null) {
                    parsed.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    if (parsed.resolveActivity(context.getPackageManager()) != null) {
                        context.startActivity(parsed);
                        return true;
                    }
                    String fallbackUrl = parsed.getStringExtra("browser_fallback_url");
                    if (fallbackUrl != null && !fallbackUrl.isEmpty()) {
                        Intent fbIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(fallbackUrl));
                        fbIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        context.startActivity(fbIntent);
                        return true;
                    }
                }
            } catch (Exception e) {
                e.printStackTrace();
            }
            return true;
        }

        if (EXTERNAL_SCHEMES.contains(scheme)) {
            try {
                Intent intent = new Intent(Intent.ACTION_VIEW, url);
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(intent);
            } catch (ActivityNotFoundException e) {
                e.printStackTrace();
            }
            return true;
        }

        return null;
    }

    @PluginMethod
    public void setTechnicianId(PluginCall call) {
        String id = call.getString("id");
        String sessionToken = call.getString("sessionToken");
        String appMode = call.getString("appMode", "technician");
        if (id == null || id.isEmpty()) {
            call.reject("Technician ID is required");
            return;
        }

        Context context = getContext();
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        SharedPreferences.Editor editor = prefs.edit();
        editor.putString(KEY_TECH_ID, id);
        editor.putString(KEY_APP_MODE, "partner".equals(appMode) ? "partner" : "technician");
        if (sessionToken != null) {
            editor.putString(KEY_SESSION_TOKEN, sessionToken);
        } else {
            editor.remove(KEY_SESSION_TOKEN);
        }
        editor.apply();

        boolean isPartner = "partner".equals(appMode);
        boolean partnerTripActive = prefs.getBoolean(KEY_PARTNER_TRIP_ACTIVE, false);

        if (getPermissionState("location") == PermissionState.GRANTED) {
            if (!isPartner || partnerTripActive) {
                startBackgroundServiceInternal();
            }
            JSObject ret = new JSObject();
            ret.put("success", true);
            call.resolve(ret);
        } else {
            requestPermissionForAlias("location", call, "locationPermissionCallback");
        }
    }

    @PermissionCallback
    private void locationPermissionCallback(PluginCall call) {
        if (getPermissionState("location") == PermissionState.GRANTED) {
            SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String appMode = prefs.getString(KEY_APP_MODE, "technician");
            boolean partnerTripActive = prefs.getBoolean(KEY_PARTNER_TRIP_ACTIVE, false);
            if (!"partner".equals(appMode) || partnerTripActive) {
                startBackgroundServiceInternal();
            }
            JSObject ret = new JSObject();
            ret.put("success", true);
            call.resolve(ret);
        } else {
            call.reject("Location permission is required for tracking");
        }
    }

    @PluginMethod
    public void setPartnerTripActive(PluginCall call) {
        Boolean active = call.getBoolean("active", false);
        String jobId = call.getString("jobId", "");
        boolean isActive = Boolean.TRUE.equals(active);

        Context context = getContext();
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit()
            .putString(KEY_APP_MODE, "partner")
            .putBoolean(KEY_PARTNER_TRIP_ACTIVE, isActive)
            .putString(KEY_ACTIVE_JOB_ID, jobId != null ? jobId : "")
            .apply();

        String techId = prefs.getString(KEY_TECH_ID, "");
        if (isActive && !techId.isEmpty() && getPermissionState("location") == PermissionState.GRANTED) {
            startBackgroundServiceInternal();
        } else if (!isActive) {
            stopBackgroundServiceInternal();
        }

        JSObject ret = new JSObject();
        ret.put("success", true);
        ret.put("active", isActive);
        call.resolve(ret);
    }

    @PluginMethod
    public void getServerConfig(PluginCall call) {
        JSObject ret = new JSObject();
        Context context = getContext();
        String serverUrl = getBridge() != null ? getBridge().getServerUrl() : "https://sortedsolutions.in/partner";
        ret.put("serverUrl", serverUrl != null ? serverUrl : "https://sortedsolutions.in/partner");
        ret.put("appName", context.getString(R.string.app_name));
        ret.put("applicationId", context.getPackageName());
        call.resolve(ret);
    }

    @PluginMethod
    public void setOnlineStatus(PluginCall call) {
        Boolean isOnline = call.getBoolean("isOnline");
        if (isOnline == null) {
            isOnline = true;
        }
        String dutyStatus = call.getString("dutyStatus");

        Context context = getContext();
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        SharedPreferences.Editor editor = prefs.edit();
        editor.putBoolean("is_online", isOnline);
        if (dutyStatus != null && !dutyStatus.isEmpty()) {
            editor.putString("duty_status", dutyStatus);
        }
        editor.apply();

        // Trigger onStartCommand to apply location listener changes immediately
        String techId = prefs.getString(KEY_TECH_ID, "");
        if (!techId.isEmpty()) {
            if (getPermissionState("location") == PermissionState.GRANTED) {
                startBackgroundServiceInternal();
            }
        }

        JSObject ret = new JSObject();
        ret.put("success", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void setDutyStatus(PluginCall call) {
        String dutyStatus = call.getString("dutyStatus");
        if (dutyStatus == null || dutyStatus.isEmpty()) {
            dutyStatus = "on_duty";
        }

        Context context = getContext();
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putString("duty_status", dutyStatus).apply();

        // Wake or update background service
        String techId = prefs.getString(KEY_TECH_ID, "");
        if (!techId.isEmpty() && getPermissionState("location") == PermissionState.GRANTED) {
            startBackgroundServiceInternal();
        }

        JSObject ret = new JSObject();
        ret.put("success", true);
        ret.put("dutyStatus", dutyStatus);
        call.resolve(ret);
    }

    @PluginMethod
    public void getDeviceStatus(PluginCall call) {
        Context context = getContext();
        JSObject ret = new JSObject();

        // 1. Authoritative battery percentage (0-100) via ACTION_BATTERY_CHANGED
        int batteryLevel = -1;
        try {
            Intent batteryIntent = context.registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
            if (batteryIntent != null) {
                int level = batteryIntent.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
                int scale = batteryIntent.getIntExtra(BatteryManager.EXTRA_SCALE, -1);
                if (level >= 0 && scale > 0) {
                    batteryLevel = Math.round((level / (float) scale) * 100f);
                }
            }
            if (batteryLevel < 0 && Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                BatteryManager bm = (BatteryManager) context.getSystemService(Context.BATTERY_SERVICE);
                if (bm != null) {
                    batteryLevel = bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY);
                }
            }
        } catch (Exception e) {
            e.printStackTrace();
        }
        ret.put("batteryLevel", batteryLevel >= 0 ? batteryLevel : null);

        // 2. Connectivity type (WiFi / Cellular / offline / online)
        String connectivityStatus = "offline";
        try {
            ConnectivityManager cm = (ConnectivityManager) context.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm != null) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    Network activeNetwork = cm.getActiveNetwork();
                    if (activeNetwork != null) {
                        NetworkCapabilities capabilities = cm.getNetworkCapabilities(activeNetwork);
                        if (capabilities != null) {
                            if (capabilities.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) {
                                connectivityStatus = "WiFi";
                            } else if (capabilities.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)) {
                                connectivityStatus = "Cellular";
                            } else {
                                connectivityStatus = "online";
                            }
                        }
                    }
                } else {
                    NetworkInfo activeInfo = cm.getActiveNetworkInfo();
                    if (activeInfo != null && activeInfo.isConnected()) {
                        if (activeInfo.getType() == ConnectivityManager.TYPE_WIFI) {
                            connectivityStatus = "WiFi";
                        } else if (activeInfo.getType() == ConnectivityManager.TYPE_MOBILE) {
                            connectivityStatus = "Cellular";
                        } else {
                            connectivityStatus = "online";
                        }
                    }
                }
            }
        } catch (Exception e) {
            e.printStackTrace();
        }
        ret.put("connectivityStatus", connectivityStatus);

        // 3. Location provider status
        boolean isGpsEnabled = false;
        try {
            LocationManager lm = (LocationManager) context.getSystemService(Context.LOCATION_SERVICE);
            if (lm != null) {
                isGpsEnabled = lm.isProviderEnabled(LocationManager.GPS_PROVIDER);
            }
        } catch (Exception e) {
            e.printStackTrace();
        }
        ret.put("isGpsEnabled", isGpsEnabled);

        call.resolve(ret);
    }

    @PluginMethod
    public void clearTechnicianId(PluginCall call) {
        Context context = getContext();
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit()
            .remove(KEY_TECH_ID)
            .remove(KEY_SESSION_TOKEN)
            .remove(KEY_APP_MODE)
            .remove(KEY_PARTNER_TRIP_ACTIVE)
            .remove(KEY_ACTIVE_JOB_ID)
            .apply();

        // Stop background location service immediately
        stopBackgroundServiceInternal();

        JSObject ret = new JSObject();
        ret.put("success", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void isGpsEnabled(PluginCall call) {
        Context context = getContext();
        LocationManager locationManager = (LocationManager) context.getSystemService(Context.LOCATION_SERVICE);
        boolean enabled = false;
        if (locationManager != null) {
            enabled = locationManager.isProviderEnabled(LocationManager.GPS_PROVIDER);
        }

        JSObject ret = new JSObject();
        ret.put("enabled", enabled);
        call.resolve(ret);
    }

    @PluginMethod
    public void getCurrentLocation(PluginCall call) {
        if (getPermissionState("location") != PermissionState.GRANTED) {
            call.reject("Location permission not granted");
            return;
        }

        Context context = getContext();
        LocationManager locationManager = (LocationManager) context.getSystemService(Context.LOCATION_SERVICE);
        if (locationManager == null) {
            call.reject("Location manager not available");
            return;
        }

        try {
            android.location.Location gpsLoc = null;
            android.location.Location netLoc = null;

            if (locationManager.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
                gpsLoc = locationManager.getLastKnownLocation(LocationManager.GPS_PROVIDER);
            }
            if (locationManager.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
                netLoc = locationManager.getLastKnownLocation(LocationManager.NETWORK_PROVIDER);
            }

            android.location.Location finalLoc = null;
            if (gpsLoc != null && netLoc != null) {
                if (gpsLoc.getTime() > netLoc.getTime()) {
                    finalLoc = gpsLoc;
                } else {
                    finalLoc = netLoc;
                }
            } else {
                finalLoc = gpsLoc != null ? gpsLoc : netLoc;
            }

            if (finalLoc != null) {
                JSObject ret = new JSObject();
                ret.put("latitude", finalLoc.getLatitude());
                ret.put("longitude", finalLoc.getLongitude());
                ret.put("accuracy", finalLoc.getAccuracy());
                call.resolve(ret);
            } else {
                final LocationManager lm = locationManager;
                getBridge().getActivity().runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        try {
                            String provider = lm.isProviderEnabled(LocationManager.GPS_PROVIDER) ? LocationManager.GPS_PROVIDER : LocationManager.NETWORK_PROVIDER;
                            lm.requestSingleUpdate(provider, new android.location.LocationListener() {
                                @Override
                                public void onLocationChanged(android.location.Location location) {
                                    JSObject ret = new JSObject();
                                    ret.put("latitude", location.getLatitude());
                                    ret.put("longitude", location.getLongitude());
                                    ret.put("accuracy", location.getAccuracy());
                                    call.resolve(ret);
                                }
                                @Override
                                public void onStatusChanged(String provider, int status, android.os.Bundle extras) {}
                                @Override
                                public void onProviderEnabled(String provider) {}
                                @Override
                                public void onProviderDisabled(String provider) {}
                            }, null);
                        } catch (SecurityException se) {
                            call.reject("Permission error: " + se.getMessage());
                        } catch (Exception ex) {
                            call.reject("GPS Error: " + ex.getMessage());
                        }
                    }
                });
            }
        } catch (SecurityException se) {
            call.reject("Permission error: " + se.getMessage());
        } catch (Exception e) {
            call.reject("GPS Error: " + e.getMessage());
        }
    }

    @PluginMethod
    public void openLocationSettings(PluginCall call) {
        Context context = getContext();
        try {
            Intent intent = new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("Could not open location settings: " + e.getMessage());
        }
    }

    @PluginMethod
    public void openAppSettings(PluginCall call) {
        Context context = getContext();
        try {
            Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            android.net.Uri uri = android.net.Uri.fromParts("package", context.getPackageName(), null);
            intent.setData(uri);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("Could not open app settings: " + e.getMessage());
        }
    }

    @PluginMethod
    public void checkAndRequestBatteryOptimization(PluginCall call) {
        Context context = getContext();
        JSObject ret = new JSObject();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            android.os.PowerManager pm = (android.os.PowerManager) context.getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                boolean isIgnoring = pm.isIgnoringBatteryOptimizations(context.getPackageName());
                ret.put("isIgnoring", isIgnoring);
                if (!isIgnoring) {
                    try {
                        Intent intent = new Intent();
                        intent.setAction(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
                        intent.setData(android.net.Uri.parse("package:" + context.getPackageName()));
                        intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        context.startActivity(intent);
                    } catch (Exception e) {
                        e.printStackTrace();
                    }
                }
            }
        } else {
            ret.put("isIgnoring", true);
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void getAppVersion(PluginCall call) {
        JSObject ret = new JSObject();
        try {
            String versionName = getContext().getPackageManager()
                .getPackageInfo(getContext().getPackageName(), 0).versionName;
            ret.put("version", versionName);
        } catch (Exception e) {
            ret.put("version", "1.4.0");
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void shareBase64(PluginCall call) {
        String base64Data = call.getString("base64");
        String fileName = call.getString("filename");
        String mimeType = call.getString("mimeType");

        if (base64Data == null || base64Data.isEmpty()) {
            call.reject("Base64 data is required");
            return;
        }

        try {
            if (base64Data.contains(",")) {
                base64Data = base64Data.substring(base64Data.indexOf(",") + 1);
            }

            byte[] bytes = android.util.Base64.decode(base64Data, android.util.Base64.DEFAULT);

            Context context = getContext();
            java.io.File cacheDir = context.getCacheDir();
            java.io.File shareFile = new java.io.File(cacheDir, fileName != null ? fileName : "document.pdf");
            
            java.io.FileOutputStream fos = new java.io.FileOutputStream(shareFile);
            fos.write(bytes);
            fos.close();

            String authority = context.getPackageName() + ".fileprovider";
            android.net.Uri fileUri = androidx.core.content.FileProvider.getUriForFile(context, authority, shareFile);

            Intent shareIntent = new Intent(Intent.ACTION_SEND);
            shareIntent.setType(mimeType != null ? mimeType : "application/pdf");
            shareIntent.putExtra(Intent.EXTRA_STREAM, fileUri);
            shareIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

            Intent chooserIntent = Intent.createChooser(shareIntent, "Share Document");
            chooserIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(chooserIntent);

            JSObject ret = new JSObject();
            ret.put("success", true);
            call.resolve(ret);
        } catch (Exception e) {
            e.printStackTrace();
            call.reject("Failed to share document: " + e.getMessage());
        }
    }

    @PluginMethod
    public void openSystemBrowser(PluginCall call) {
        String urlString = call.getString("url");
        if (urlString == null || urlString.isEmpty()) {
            call.reject("URL is required");
            return;
        }
        try {
            Context context = getContext();
            Intent intent = new Intent(Intent.ACTION_VIEW, android.net.Uri.parse(urlString));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(intent);
            JSObject ret = new JSObject();
            ret.put("success", true);
            call.resolve(ret);
        } catch (Exception e) {
            e.printStackTrace();
            call.reject("Failed to open browser: " + e.getMessage());
        }
    }

    @PluginMethod
    public void requestMicrophonePermission(PluginCall call) {
        if (getPermissionState("microphone") == PermissionState.GRANTED) {
            JSObject ret = new JSObject();
            ret.put("status", "granted");
            call.resolve(ret);
        } else {
            requestPermissionForAlias("microphone", call, "microphonePermissionCallback");
        }
    }

    @PermissionCallback
    private void microphonePermissionCallback(PluginCall call) {
        JSObject ret = new JSObject();
        if (getPermissionState("microphone") == PermissionState.GRANTED) {
            ret.put("status", "granted");
        } else {
            ret.put("status", "denied");
        }
        call.resolve(ret);
    }
}
