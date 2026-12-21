package in.sortedsolutions.technician;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Calendar;
import java.util.Locale;

public class BackgroundLocationService extends Service {

    private static final String CHANNEL_ID = "GPS_Service_Channel";
    private static final String PREFS_NAME = "SortedSolutionsGPS";
    private static final String KEY_TECH_ID = "technician_id";
    private static final long PING_INTERVAL_MS = 1 * 60 * 1000; // 1 minute

    private LocationManager locationManager;
    private LocationListener locationListener;
    private PowerManager.WakeLock wakeLock;
    private Location lastLocation;
    private Handler handler;
    private Runnable pingRunnable;
    private boolean isTracking = false;

    @Override
    public void onCreate() {
        super.onCreate();
        locationManager = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
        handler = new Handler(Looper.getMainLooper());

        locationListener = new LocationListener() {
            @Override
            public void onLocationChanged(Location location) {
                if (location != null) {
                    lastLocation = location;
                }
            }
            @Override
            public void onStatusChanged(String provider, int status, Bundle extras) {}
            @Override
            public void onProviderEnabled(String provider) {}
            @Override
            public void onProviderDisabled(String provider) {}
        };

        // Create CPU WakeLock to keep the service running in Doze Mode
        PowerManager powerManager = (PowerManager) getSystemService(POWER_SERVICE);
        if (powerManager != null) {
            wakeLock = powerManager.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "SortedSolutions::GPSWakeLock");
        }
    }

    private boolean isPartnerMode() {
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        return "partner".equals(prefs.getString("app_mode", "technician"));
    }

    private boolean isWorkingHours() {
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        if (isPartnerMode()) {
            return prefs.getBoolean("partner_trip_active", false);
        }
        String dutyStatus = prefs.getString("duty_status", "");
        // If technician is actively on duty, always treat as active shift hours 24/7!
        if ("on_duty".equals(dutyStatus)) {
            return true;
        }
        Calendar cal = Calendar.getInstance(java.util.TimeZone.getTimeZone("GMT+05:30"));
        int hour = cal.get(Calendar.HOUR_OF_DAY);
        return hour >= 8 && hour < 21;
    }

    private Notification buildForegroundNotification() {
        createNotificationChannel();
        boolean partnerMode = isPartnerMode();
        boolean workingHours = isWorkingHours();
        String title = partnerMode
            ? "Sorted Partner · Live Trip GPS"
            : (workingHours ? "Sorted Solutions GPS Active" : "Sorted Solutions GPS - Idle Mode");
        String content = partnerMode
            ? "Sharing live en-route / job GPS with customer & dispatch."
            : (workingHours ? "Tracking precise GPS location (Shift Active)." : "Tracking approximate network location.");
        
        return new NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle(title)
            .setContentText(content)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_MIN)
            .build();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        // Check if technician/partner ID exists
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        String technicianId = prefs.getString(KEY_TECH_ID, "");
        if (technicianId.isEmpty()) {
            stopSelf();
            return START_NOT_STICKY;
        }

        if (isPartnerMode() && !prefs.getBoolean("partner_trip_active", false)) {
            stopSelf();
            return START_NOT_STICKY;
        }

        if (!isTracking) {
            isTracking = true;

            // Start foreground notification
            startForeground(1, buildForegroundNotification());

            // Acquire WakeLock
            if (wakeLock != null && !wakeLock.isHeld()) {
                wakeLock.acquire();
            }

            // Request location updates
            startLocationUpdates();

            // Start periodic pings
            startPeriodicPings(technicianId);
        } else {
            // Already tracking, but working hours or online status may have changed
            startLocationUpdates();
            NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager != null) {
                manager.notify(1, buildForegroundNotification());
            }
        }

        return START_STICKY;
    }

    private void startLocationUpdates() {
        try {
            if (locationManager != null) {
                // Clear any active listener registration first
                locationManager.removeUpdates(locationListener);

                boolean useGPS = isWorkingHours();

                // Always register Network provider for 24/7 approximate tracking (or fallback)
                if (locationManager.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
                    locationManager.requestLocationUpdates(
                        LocationManager.NETWORK_PROVIDER,
                        useGPS ? 30000 : 300000, // 30s during shift, 5 minutes outside
                        useGPS ? 10 : 100,       // 10m during shift, 100 meters outside
                        locationListener
                    );
                    Location loc = locationManager.getLastKnownLocation(LocationManager.NETWORK_PROVIDER);
                    if (loc != null) {
                        lastLocation = loc;
                    }
                }

                // Register GPS provider only during working hours for precise location
                if (useGPS && locationManager.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
                    locationManager.requestLocationUpdates(
                        LocationManager.GPS_PROVIDER,
                        30000, // min time 30s to keep cache warm
                        10,    // min distance 10m
                        locationListener
                    );
                    Location loc = locationManager.getLastKnownLocation(LocationManager.GPS_PROVIDER);
                    if (loc != null && (lastLocation == null || loc.getTime() > lastLocation.getTime())) {
                        lastLocation = loc;
                    }
                }
            }
        } catch (SecurityException e) {
            e.printStackTrace();
        }
    }

    private void startPeriodicPings(final String technicianId) {
        pingRunnable = new Runnable() {
            @Override
            public void run() {
                if (isPartnerMode() && !isWorkingHours()) {
                    stopSelf();
                    return;
                }
                // Periodically update listeners and notification in case working hours transitioned
                startLocationUpdates();
                NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                if (manager != null) {
                    manager.notify(1, buildForegroundNotification());
                }

                // Perform HTTP ping (sends location fix, or heartbeat telemetry if GPS fix is pending)
                final Location loc = lastLocation;
                new Thread(new Runnable() {
                    @Override
                    public void run() {
                        sendLocationToServer(technicianId, loc);
                    }
                }).start();

                // Partner active trip: 30s; Technician shift: 1m; Technician idle: 15m
                long delay = isPartnerMode()
                    ? 30 * 1000
                    : (isWorkingHours() ? 1 * 60 * 1000 : 15 * 60 * 1000);
                handler.postDelayed(this, delay);
            }
        };

        // Run immediately on start, then periodically
        handler.post(pingRunnable);
    }

    private void sendLocationToServer(String technicianId, Location loc) {
        HttpURLConnection conn = null;
        try {
            SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
            boolean partnerMode = isPartnerMode();
            String endpoint = partnerMode
                ? "https://sortedsolutions.in/api/partner/location"
                : "https://sortedsolutions.in/api/technician/location";

            URL url = new URL(endpoint);
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("POST");
            conn.setRequestProperty("Content-Type", "application/json; utf-8");
            conn.setRequestProperty("Accept", "application/json");
            conn.setDoOutput(true);
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(15000);

            boolean isOnline = prefs.getBoolean("is_online", true);
            boolean working = isWorkingHours();
            String precision = working ? "precise" : "approx";
            String dutyStatus = partnerMode
                ? "on_job"
                : prefs.getString("duty_status", isOnline ? "on_duty" : "offline");
            String trackingSource = partnerMode ? "native_partner" : "native_service";
            boolean isOnJob = partnerMode && prefs.getBoolean("partner_trip_active", false);

            String sessionToken = prefs.getString("session_token", "");
            if (sessionToken != null && !sessionToken.isEmpty()) {
                conn.setRequestProperty("x-session-token", sessionToken);
            }

            boolean isMocked = false;
            if (loc != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.JELLY_BEAN_MR2) {
                isMocked = loc.isFromMockProvider();
            }

            int batteryLevel = -1;
            try {
                // Primary: register sticky receiver for ACTION_BATTERY_CHANGED (100% accurate across all Android vendors)
                Intent batteryIntent = registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
                if (batteryIntent != null) {
                    int level = batteryIntent.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
                    int scale = batteryIntent.getIntExtra(BatteryManager.EXTRA_SCALE, -1);
                    if (level >= 0 && scale > 0) {
                        batteryLevel = Math.round((level / (float) scale) * 100f);
                    }
                }
                // Fallback to BatteryManager if sticky intent did not return valid level
                if (batteryLevel < 0 && Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                    BatteryManager bm = (BatteryManager) getSystemService(BATTERY_SERVICE);
                    if (bm != null) {
                        batteryLevel = bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY);
                    }
                }
            } catch (Exception e) {
                e.printStackTrace();
            }

            String connectivityStatus = "offline";
            try {
                android.net.ConnectivityManager cm = (android.net.ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
                if (cm != null) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        android.net.Network activeNetwork = cm.getActiveNetwork();
                        if (activeNetwork != null) {
                            android.net.NetworkCapabilities capabilities = cm.getNetworkCapabilities(activeNetwork);
                            if (capabilities != null) {
                                if (capabilities.hasTransport(android.net.NetworkCapabilities.TRANSPORT_WIFI)) {
                                    connectivityStatus = "WiFi";
                                } else if (capabilities.hasTransport(android.net.NetworkCapabilities.TRANSPORT_CELLULAR)) {
                                    connectivityStatus = "Cellular";
                                } else {
                                    connectivityStatus = "online";
                                }
                            }
                        }
                    } else {
                        android.net.NetworkInfo activeNetworkInfo = cm.getActiveNetworkInfo();
                        if (activeNetworkInfo != null && activeNetworkInfo.isConnected()) {
                            if (activeNetworkInfo.getType() == android.net.ConnectivityManager.TYPE_WIFI) {
                                connectivityStatus = "WiFi";
                            } else if (activeNetworkInfo.getType() == android.net.ConnectivityManager.TYPE_MOBILE) {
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

            String jsonPayload;
            if (loc != null) {
                jsonPayload = String.format(
                    Locale.US,
                    "{\"technician_id\":\"%s\",\"latitude\":%f,\"longitude\":%f,\"is_on_job\":%b,\"tracking_source\":\"%s\",\"is_online\":%b,\"duty_status\":\"%s\",\"location_precision\":\"%s\",\"session_token\":\"%s\",\"battery_level\":%d,\"connectivity_status\":\"%s\",\"is_mocked\":%b}",
                    technicianId, loc.getLatitude(), loc.getLongitude(), isOnJob, trackingSource, isOnline, dutyStatus, precision, sessionToken, batteryLevel, connectivityStatus, isMocked
                );
            } else {
                // Heartbeat payload without GPS coordinates - keeps battery, connectivity, and duty status fresh
                jsonPayload = String.format(
                    Locale.US,
                    "{\"technician_id\":\"%s\",\"is_on_job\":%b,\"tracking_source\":\"%s\",\"is_online\":%b,\"duty_status\":\"%s\",\"location_precision\":\"%s\",\"session_token\":\"%s\",\"battery_level\":%d,\"connectivity_status\":\"%s\",\"is_mocked\":false}",
                    technicianId, isOnJob, trackingSource, isOnline, dutyStatus, precision, sessionToken, batteryLevel, connectivityStatus
                );
            }

            try (OutputStream os = conn.getOutputStream()) {
                byte[] input = jsonPayload.getBytes("utf-8");
                os.write(input, 0, input.length);
            }

            int code = conn.getResponseCode();
            if (code == 401) {
                SharedPreferences.Editor editor = prefs.edit();
                editor.remove(KEY_TECH_ID);
                editor.remove("session_token");
                editor.apply();
                stopSelf();
            }
        } catch (Exception e) {
            e.printStackTrace();
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel serviceChannel = new NotificationChannel(
                CHANNEL_ID,
                "GPS Tracker Channel",
                NotificationManager.IMPORTANCE_MIN
            );
            serviceChannel.setDescription("Required background location notification");
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.createNotificationChannel(serviceChannel);
            }
        }
    }

    @Override
    public void onDestroy() {
        super.onDestroy();
        isTracking = false;
        if (handler != null && pingRunnable != null) {
            handler.removeCallbacks(pingRunnable);
        }
        if (locationManager != null && locationListener != null) {
            locationManager.removeUpdates(locationListener);
        }
        if (wakeLock != null && wakeLock.isHeld()) {
            wakeLock.release();
        }
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
