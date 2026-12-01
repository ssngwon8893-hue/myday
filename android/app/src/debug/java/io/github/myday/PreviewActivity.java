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
        events.add(new Day.Event("(예시) 세금계산서 발행", now, now, true));
        events.add(new Day.Event("(예시) 업체 미팅", now, now + 3600000, false));
        events.add(new Day.Event("(예시) 아주 긴 이름의 저녁 식사 모임 일정입니다 길게 길게", now, now + 3600000, false));
        List<Day.Task> tasks = new ArrayList<>();
        tasks.add(new Day.Task("(예시) 제안서 초안 보내기", true));
        tasks.add(new Day.Task("(예시) 거래처 견적 확인", true));
        tasks.add(new Day.Task("(예시) 행사장 답사", false));
        tasks.add(new Day.Task("(예시) 주간 회의 준비", false));

        float dp = getResources().getDisplayMetrics().density;
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(70, 74, 82));
        FrameLayout holder = new FrameLayout(this);
        holder.addView(TodayWidget.views(this, 320, true, true, events, tasks, "")
                .apply(getApplicationContext(), holder));
        FrameLayout.LayoutParams size = new FrameLayout.LayoutParams((int) (340 * dp), (int) (320 * dp));
        size.leftMargin = (int) (16 * dp);
        size.topMargin = (int) (80 * dp);
        root.addView(holder, size);
        setContentView(root);
    }
}
