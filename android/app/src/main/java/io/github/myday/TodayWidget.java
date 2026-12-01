package io.github.myday;

import android.Manifest;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.ContentUris;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Paint;
import android.net.Uri;
import android.os.Bundle;
import android.provider.CalendarContract;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONException;

import java.io.IOException;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.TimeZone;

/** Home screen widget: today's schedule and to-dos. Tapping it opens MYDAY. */
public class TodayWidget extends AppWidgetProvider {
    static final String APP_URL = "https://ssngwon8893-hue.github.io/myday/";
    private static final String REFRESH = "io.github.myday.REFRESH";
    private static final int PERIODIC_JOB = 1;

    @Override
    public void onReceive(Context context, Intent intent) {
        if (REFRESH.equals(intent.getAction())) {
            final PendingResult pending = goAsync();
            final Context app = context.getApplicationContext();
            new Thread(() -> {
                try {
                    fetch(app);
                } finally {
                    pending.finish();
                }
            }).start();
            return;
        }
        super.onReceive(context, intent);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        schedule(context);
        draw(context);
        context.sendBroadcast(new Intent(context, TodayWidget.class).setAction(REFRESH));
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        draw(context);
    }

    @Override
    public void onDisabled(Context context) {
        context.getSystemService(JobScheduler.class).cancel(PERIODIC_JOB);
    }

    private static void schedule(Context context) {
        JobScheduler jobs = context.getSystemService(JobScheduler.class);
        if (jobs.getPendingJob(PERIODIC_JOB) != null) return;
        jobs.schedule(new JobInfo.Builder(PERIODIC_JOB, new ComponentName(context, RefreshJob.class))
                .setPeriodic(15 * 60 * 1000L)
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setPersisted(true)
                .build());
    }

    static String today() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
    }

    /** Downloads today's tasks (call off the main thread), then redraws. */
    static void fetch(Context context) {
        String date = today(), problem = "";
        try {
            if (Cloud.signedIn(context)) {
                String doc = Cloud.day(context, date);
                Cloud.prefs(context).edit().putString("day", date).putString("doc", doc).apply();
            }
        } catch (Cloud.SignedOut e) {
            problem = "";
        } catch (IOException | JSONException e) {
            problem = "연결 안 됨";
        }
        Cloud.prefs(context).edit().putString("problem", problem).apply();
        draw(context);
    }

    static void draw(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        for (int id : manager.getAppWidgetIds(new ComponentName(context, TodayWidget.class))) {
            Bundle options = manager.getAppWidgetOptions(id);
            int width = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 300);
            int height = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 300);
            boolean signedIn = Cloud.signedIn(context);
            List<Day.Task> tasks = new ArrayList<>();
            String date = today();
            if (date.equals(Cloud.prefs(context).getString("day", ""))) {
                try {
                    tasks = Day.tasks(Cloud.prefs(context).getString("doc", "{}"));
                } catch (JSONException ignored) {
                    /* a broken cache is simply shown as empty until the next refresh */
                }
            }
            boolean calendar = context.checkSelfPermission(Manifest.permission.READ_CALENDAR)
                    == PackageManager.PERMISSION_GRANTED;
            List<Day.Event> events = calendar ? events(context) : new ArrayList<>();
            String problem = Cloud.prefs(context).getString("problem", "");
            manager.updateAppWidget(id, views(context, width, height, signedIn, calendar, events, tasks, problem));
        }
    }

    static RemoteViews views(Context context, int width, int height, boolean signedIn, boolean calendar,
                             List<Day.Event> events, List<Day.Task> tasks, String problem) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget);
        /* a tall widget gets large letters; a small one stays compact so more fits */
        boolean big = width >= 250 && height >= 400;
        float scale = context.getResources().getConfiguration().fontScale;

        views.setTextViewText(R.id.date, new SimpleDateFormat("M월 d일 (E)", Locale.KOREA).format(new Date()));
        views.setTextViewTextSize(R.id.date, TypedValue.COMPLEX_UNIT_SP, big ? 28 : 19);
        views.setTextViewTextSize(R.id.eventsTitle, TypedValue.COMPLEX_UNIT_SP, big ? 16 : 12);
        views.setTextViewTextSize(R.id.tasksTitle, TypedValue.COMPLEX_UNIT_SP, big ? 16 : 12);
        views.setTextViewTextSize(R.id.count, TypedValue.COMPLEX_UNIT_SP, big ? 17 : 12);

        int done = 0;
        for (Day.Task t : tasks) if (t.done) done++;
        String count = !problem.isEmpty() ? problem
                : tasks.isEmpty() ? "" : done == tasks.size() ? "모두 완료 ✨" : done + "/" + tasks.size();
        views.setTextViewText(R.id.count, count);
        views.setViewVisibility(R.id.count, count.isEmpty() ? View.GONE : View.VISIBLE);
        views.setProgressBar(R.id.progress, 100, tasks.isEmpty() ? 0 : done * 100 / tasks.size(), false);

        /* a small widget gives up the progress bar and header padding so rows are not cut off */
        views.setViewVisibility(R.id.progress, big ? View.VISIBLE : View.GONE);
        views.setViewPadding(R.id.header, px(context, 16), px(context, big ? 10 : 2),
                px(context, 8), px(context, big ? 12 : 2));

        /* room taken by the header and the two panels, then about one row's height */
        int fixed = big ? 210 : 152;
        int rows = Math.max(2, (int) ((height - fixed) / ((big ? 39 : 24) * Math.max(1f, scale))));
        int[] fit = Day.share(rows, events.size(), tasks.size());

        views.removeAllViews(R.id.events);
        for (int i = 0; i < fit[0]; i++) {
            Day.Event e = events.get(i);
            String time = e.allDay ? "종일" : new SimpleDateFormat("HH:mm", Locale.KOREA).format(new Date(e.begin));
            views.addView(R.id.events, event(context, big, time, e.title));
        }
        if (events.isEmpty()) {
            views.addView(R.id.events, note(context, big, calendar ? "오늘 일정 없음" : "일정 보기를 허용해 주세요"));
        }
        views.setTextViewText(R.id.eventsTitle,
                events.size() > fit[0] ? "📌 일정  +" + (events.size() - fit[0]) : "📌 일정");

        views.removeAllViews(R.id.tasks);
        for (int i = 0; i < fit[1]; i++) {
            views.addView(R.id.tasks, task(context, big, i + 1, tasks.get(i)));
        }
        if (tasks.isEmpty()) {
            views.addView(R.id.tasks, note(context, big, signedIn ? "할 일을 적어 보세요" : "눌러서 로그인해 주세요"));
        }
        views.setTextViewText(R.id.tasksTitle,
                tasks.size() > fit[1] ? "✨ 내 할 일  +" + (tasks.size() - fit[1]) : "✨ 내 할 일");

        boolean ready = signedIn && calendar;
        Intent open = ready
                ? new Intent(Intent.ACTION_VIEW, Uri.parse(APP_URL))
                : new Intent(context, SetupActivity.class);
        views.setOnClickPendingIntent(R.id.root, PendingIntent.getActivity(context, ready ? 1 : 2,
                open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        views.setOnClickPendingIntent(R.id.refresh, PendingIntent.getBroadcast(context, 3,
                new Intent(context, TodayWidget.class).setAction(REFRESH),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        return views;
    }

    private static int px(Context context, int dp) {
        return Math.round(dp * context.getResources().getDisplayMetrics().density);
    }

    private static RemoteViews event(Context context, boolean big, String time, String title) {
        RemoteViews row = new RemoteViews(context.getPackageName(), R.layout.row_event);
        row.setTextViewText(R.id.mark, time);
        row.setTextViewText(R.id.text, title);
        row.setTextViewTextSize(R.id.mark, TypedValue.COMPLEX_UNIT_SP, big ? 15 : 11);
        row.setTextViewTextSize(R.id.text, TypedValue.COMPLEX_UNIT_SP, big ? 20 : 14);
        int space = px(context, big ? 4 : 2);
        row.setViewPadding(R.id.line, 0, space, 0, space);
        return row;
    }

    /** A numbered dot; a finished task gets a filled dot, a line through it and hatching. */
    private static RemoteViews task(Context context, boolean big, int number, Day.Task t) {
        RemoteViews row = new RemoteViews(context.getPackageName(),
                big ? R.layout.row_task : R.layout.row_task_small);
        row.setTextViewText(R.id.mark, t.done ? "✓" : String.valueOf(number));
        row.setTextViewText(R.id.text, t.text);
        row.setTextColor(R.id.mark, t.done ? 0xFFFFFFFF : context.getColor(R.color.violet));
        row.setTextColor(R.id.text, context.getColor(t.done ? R.color.sub : R.color.ink));
        row.setInt(R.id.mark, "setBackgroundResource", t.done ? R.drawable.dot_done : R.drawable.dot);
        row.setInt(R.id.text, "setPaintFlags",
                Paint.ANTI_ALIAS_FLAG | (t.done ? Paint.STRIKE_THRU_TEXT_FLAG : 0));
        row.setInt(R.id.line, "setBackgroundResource", t.done ? R.drawable.hatch_tile : 0);
        int space = px(context, big ? 5 : 2);
        row.setViewPadding(R.id.line, 0, space, 0, space);
        return row;
    }

    private static RemoteViews note(Context context, boolean big, String text) {
        RemoteViews row = event(context, big, "", text);
        row.setViewVisibility(R.id.mark, View.GONE);
        row.setTextColor(R.id.text, context.getColor(R.color.sub));
        return row;
    }

    /** Today's events from every calendar shown on the phone (Samsung and Google). */
    private static List<Day.Event> events(Context context) {
        Calendar c = Calendar.getInstance();
        c.set(Calendar.HOUR_OF_DAY, 0);
        c.set(Calendar.MINUTE, 0);
        c.set(Calendar.SECOND, 0);
        c.set(Calendar.MILLISECOND, 0);
        long start = c.getTimeInMillis();
        c.add(Calendar.DAY_OF_MONTH, 1);
        long end = c.getTimeInMillis(), margin = 24L * 60 * 60 * 1000;

        Uri.Builder uri = CalendarContract.Instances.CONTENT_URI.buildUpon();
        ContentUris.appendId(uri, start - margin);
        ContentUris.appendId(uri, end + margin);
        List<Day.Event> out = new ArrayList<>();
        String[] columns = { CalendarContract.Instances.TITLE, CalendarContract.Instances.BEGIN,
                CalendarContract.Instances.END, CalendarContract.Instances.ALL_DAY };
        try (Cursor cursor = context.getContentResolver().query(uri.build(), columns,
                CalendarContract.Instances.VISIBLE + "=1", null, CalendarContract.Instances.BEGIN)) {
            while (cursor != null && cursor.moveToNext()) {
                String title = cursor.getString(0);
                Day.Event e = new Day.Event(title == null || title.isEmpty() ? "(제목 없음)" : title,
                        cursor.getLong(1), cursor.getLong(2), cursor.getInt(3) == 1);
                if (Day.onDay(e, start, end, TimeZone.getDefault())) out.add(e);
            }
        } catch (SecurityException ignored) {
            /* permission was taken back while reading */
        }
        Collections.sort(out, (a, b) -> a.allDay != b.allDay ? (a.allDay ? -1 : 1) : Long.compare(a.begin, b.begin));
        return out;
    }
}
