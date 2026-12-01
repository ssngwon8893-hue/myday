package io.github.myday;

import android.Manifest;
import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.TextView;
import android.widget.Toast;

/** One screen: sign in, allow the calendar, put the widget on the home screen. */
public class SetupActivity extends Activity {
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        setContentView(R.layout.setup);

        findViewById(R.id.signIn).setOnClickListener(v -> signIn());
        findViewById(R.id.signOut).setOnClickListener(v -> {
            Cloud.signOut(this);
            TodayWidget.draw(this);
            paint();
        });
        findViewById(R.id.calendar).setOnClickListener(v ->
                requestPermissions(new String[] { Manifest.permission.READ_CALENDAR }, 1));
        findViewById(R.id.pin).setOnClickListener(v -> {
            AppWidgetManager manager = getSystemService(AppWidgetManager.class);
            if (!manager.isRequestPinAppWidgetSupported()
                    || !manager.requestPinAppWidget(new ComponentName(this, TodayWidget.class), null, null)) {
                toast("홈 화면 빈 곳을 길게 눌러 위젯 → MYDAY 위젯을 추가해 주세요");
            }
        });
        findViewById(R.id.open).setOnClickListener(v ->
                startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(TodayWidget.APP_URL))));
        paint();
    }

    private void signIn() {
        String id = ((EditText) findViewById(R.id.id)).getText().toString().trim().toLowerCase();
        EditText password = findViewById(R.id.password);
        String secret = password.getText().toString();
        if (id.isEmpty() || secret.isEmpty()) {
            toast("아이디와 비밀번호를 적어 주세요");
            return;
        }
        Button button = findViewById(R.id.signIn);
        button.setEnabled(false);
        new Thread(() -> {
            String error = Cloud.signIn(getApplicationContext(), id, secret);
            if (error == null) TodayWidget.fetch(getApplicationContext());
            runOnUiThread(() -> {
                button.setEnabled(true);
                if (error != null) toast(error);
                else password.setText("");
                paint();
            });
        }).start();
    }

    private void paint() {
        boolean in = Cloud.signedIn(this);
        boolean calendar = checkSelfPermission(Manifest.permission.READ_CALENDAR) == PackageManager.PERMISSION_GRANTED;
        findViewById(R.id.form).setVisibility(in ? View.GONE : View.VISIBLE);
        findViewById(R.id.signOut).setVisibility(in ? View.VISIBLE : View.GONE);
        ((TextView) findViewById(R.id.status)).setText(
                (in ? "① 로그인 완료 ✓" : "① MYDAY 아이디로 로그인해 주세요"));
        Button allow = findViewById(R.id.calendar);
        allow.setText(calendar ? "② 일정 보기 허용됨 ✓" : "② 휴대폰 일정 보기 허용");
        allow.setEnabled(!calendar);
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        paint();
        TodayWidget.draw(this);
    }

    private void toast(String text) {
        Toast.makeText(this, text, Toast.LENGTH_LONG).show();
    }
}
