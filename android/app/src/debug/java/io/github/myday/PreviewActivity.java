package io.github.myday;

import android.app.Activity;
import android.graphics.Color;
import android.os.Bundle;
import android.widget.FrameLayout;

import java.util.ArrayList;
import java.util.List;

/** Test builds only: draws the widget with sample data so it can be screenshotted. */
public class PreviewActivity extends Activity {
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        long now = System.currentTimeMillis();
        List<Day.Event> events = new ArrayList<>();
        events.add(new Day.Event("(예시) 생일 축하", now, now, true));
        events.add(new Day.Event("(예시) 계산서 발행", now, now, true));
        events.add(new Day.Event("(예시) 저녁 식사", now, now, true));
        events.add(new Day.Event("(예시) 주간 회의", now, now + 3600000, false));
        events.add(new Day.Event("(예시) 아주 긴 이름의 세금계산서 발행 일정입니다 길게", now, now + 3600000, false));
        events.add(new Day.Event("(예시) 페스티벌", now, now + 3600000, false));
        List<Day.Task> tasks = new ArrayList<>();
        tasks.add(new Day.Task("(예시) 주간 회의 하기", true));
        tasks.add(new Day.Task("(예시) 숙소 예약하기", false));
        tasks.add(new Day.Task("(예시) 앱 만들기", false));
        int width = getIntent().getIntExtra("w", 336);
        int height = getIntent().getIntExtra("h", 610);

        float dp = getResources().getDisplayMetrics().density;
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(70, 74, 82));
        FrameLayout holder = new FrameLayout(this);
        holder.addView(TodayWidget.views(this, width, height, true, true, events, tasks, "")
                .apply(getApplicationContext(), holder));
        FrameLayout.LayoutParams size = new FrameLayout.LayoutParams((int) (width * dp), (int) (height * dp));
        size.leftMargin = (int) (16 * dp);
        size.topMargin = (int) (50 * dp);
        root.addView(holder, size);
        setContentView(root);
    }
}
