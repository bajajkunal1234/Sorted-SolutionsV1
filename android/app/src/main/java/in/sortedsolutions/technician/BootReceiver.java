package in.sortedsolutions.technician;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

public class BootReceiver extends BroadcastReceiver {

    private static final String PREFS_NAME = "SortedSolutionsGPS";
    private static final String KEY_TECH_ID = "technician_id";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())) {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String technicianId = prefs.getString(KEY_TECH_ID, "");
            String appMode = prefs.getString("app_mode", "technician");
            boolean partnerTripActive = prefs.getBoolean("partner_trip_active", false);

            // Technician mode restarts 24/7 shift tracking; Partner mode only restarts if a live trip was active
            boolean shouldStart = !technicianId.isEmpty() && (!"partner".equals(appMode) || partnerTripActive);
            if (shouldStart) {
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
        }
    }
}
