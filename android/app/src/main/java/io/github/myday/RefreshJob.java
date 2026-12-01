package io.github.myday;

import android.app.job.JobParameters;
import android.app.job.JobService;

/** Keeps the widget fresh about every 15 minutes. */
public class RefreshJob extends JobService {
    @Override
    public boolean onStartJob(JobParameters params) {
        new Thread(() -> {
            TodayWidget.fetch(getApplicationContext());
            jobFinished(params, false);
        }).start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        return false;
    }
}
