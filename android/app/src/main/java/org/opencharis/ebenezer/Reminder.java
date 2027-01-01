package org.opencharis.ebenezer;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import java.util.Calendar;
import java.util.Locale;

/** One quiet notice a day. It has no names and cannot read the journal. */
public final class Reminder extends BroadcastReceiver {
    private static final String CHANNEL = "daily", DUE = "org.opencharis.ebenezer.DUE";

    private static SharedPreferences saved(Context context) {
        return context.getSharedPreferences("reminder", Context.MODE_PRIVATE);
    }

    static void set(Context context, String title, String channel, int hour, int minute) {
        saved(context).edit().putBoolean("on", true).putString("title", title).putString("channel", channel)
            .putInt("hour", hour).putInt("minute", minute).apply();
        // Creating it again only changes its name.
        context.getSystemService(NotificationManager.class)
            .createNotificationChannel(new NotificationChannel(CHANNEL, channel, NotificationManager.IMPORTANCE_DEFAULT));
        plan(context);
    }

    static void stop(Context context) {
        saved(context).edit().putBoolean("on", false).apply();
        plan(context);
    }

    static String time(Context context) {
        SharedPreferences saved = saved(context);
        return saved.getBoolean("on", false) && allowed(context)
            ? String.format(Locale.ROOT, "%02d:%02d", saved.getInt("hour", 21), saved.getInt("minute", 0)) : "";
    }

    static boolean allowed(Context context) {
        NotificationManager notices = context.getSystemService(NotificationManager.class);
        NotificationChannel channel = notices.getNotificationChannel(CHANNEL);
        return notices.areNotificationsEnabled() && (channel == null || channel.getImportance() != NotificationManager.IMPORTANCE_NONE);
    }

    /** Set the next one. Exact alarms need another permission, so Android may deliver it somewhat later. */
    static void plan(Context context) {
        SharedPreferences saved = saved(context);
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        PendingIntent due = PendingIntent.getBroadcast(context, 0, new Intent(context, Reminder.class).setAction(DUE),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        alarms.cancel(due);
        if (!saved.getBoolean("on", false)) return;
        Calendar next = Calendar.getInstance();
        long now = next.getTimeInMillis();
        next.set(Calendar.HOUR_OF_DAY, saved.getInt("hour", 21));
        next.set(Calendar.MINUTE, saved.getInt("minute", 0));
        next.set(Calendar.SECOND, 0);
        next.set(Calendar.MILLISECOND, 0);
        if (next.getTimeInMillis() <= now) next.add(Calendar.DAY_OF_YEAR, 1);
        alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next.getTimeInMillis(), due);
    }

    @Override public void onReceive(Context context, Intent intent) {
        if (DUE.equals(intent.getAction()) && !time(context).isEmpty()) show(context);
        // Each notice sets the next one. Restarting the phone or changing its time zone sets it again.
        plan(context);
    }

    private static void show(Context context) {
        PendingIntent open = PendingIntent.getActivity(context, 0, new Intent(context, JournalActivity.class), PendingIntent.FLAG_IMMUTABLE);
        context.getSystemService(NotificationManager.class).notify(1, new Notification.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.notice).setContentTitle(saved(context).getString("title", ""))
            .setContentIntent(open).setAutoCancel(true).setShowWhen(false).build());
    }
}
