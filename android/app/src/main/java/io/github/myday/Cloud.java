package io.github.myday;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

/** The same Firebase project the web app uses, over its REST interface. The password is never stored. */
final class Cloud {
    /* public identifiers, the same ones config.js of the web app publishes */
    private static final String KEY = "AIzaSyCQUuI0NMvTcgbp77xYm7KyPDrdTU-7b6M";
    private static final String PROJECT = "myday-f390f";

    static final class SignedOut extends IOException {
        SignedOut() { super("signed out"); }
    }

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("myday", Context.MODE_PRIVATE);
    }

    static boolean signedIn(Context c) { return prefs(c).contains("refresh"); }

    /** Returns null on success, otherwise a message to show. */
    static String signIn(Context c, String id, String password) {
        try {
            JSONObject body = new JSONObject()
                    .put("email", id + "@myday.example.com")
                    .put("password", password)
                    .put("returnSecureToken", true);
            String[] res = request("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=" + KEY,
                    "application/json", body.toString(), null);
            if (!res[0].equals("200")) {
                return res[1].contains("TOO_MANY_ATTEMPTS") ? "여러 번 틀렸어요. 잠시 후 다시 해 주세요"
                        : "아이디 또는 비밀번호가 맞지 않아요";
            }
            JSONObject json = new JSONObject(res[1]);
            prefs(c).edit()
                    .putString("refresh", json.getString("refreshToken"))
                    .putString("uid", json.getString("localId"))
                    .remove("day").remove("doc")
                    .apply();
            return null;
        } catch (IOException | JSONException e) {
            return "인터넷 연결을 확인해 주세요";
        }
    }

    static void signOut(Context c) { prefs(c).edit().clear().apply(); }

    /** Fetches that day's document; "{}" when nothing was written yet. */
    static String day(Context c, String date) throws IOException, JSONException {
        String refresh = prefs(c).getString("refresh", null);
        if (refresh == null) throw new SignedOut();
        String[] token = request("https://securetoken.googleapis.com/v1/token?key=" + KEY,
                "application/x-www-form-urlencoded",
                "grant_type=refresh_token&refresh_token=" + URLEncoder.encode(refresh, "UTF-8"), null);
        if (token[0].equals("400")) {
            signOut(c);              /* the account or its password changed */
            throw new SignedOut();
        }
        if (!token[0].equals("200")) throw new IOException("token " + token[0]);
        JSONObject json = new JSONObject(token[1]);
        prefs(c).edit().putString("refresh", json.getString("refresh_token")).apply();
        String[] doc = request("https://firestore.googleapis.com/v1/projects/" + PROJECT
                        + "/databases/(default)/documents/users/" + json.getString("user_id") + "/days/" + date,
                null, null, json.getString("id_token"));
        if (doc[0].equals("404")) return "{}";
        if (!doc[0].equals("200")) throw new IOException("read " + doc[0]);
        return doc[1];
    }

    private static String[] request(String url, String type, String body, String bearer) throws IOException {
        HttpURLConnection http = (HttpURLConnection) new URL(url).openConnection();
        http.setConnectTimeout(4000);
        http.setReadTimeout(4000);
        if (bearer != null) http.setRequestProperty("Authorization", "Bearer " + bearer);
        try {
            if (body != null) {
                http.setRequestMethod("POST");
                http.setDoOutput(true);
                http.setRequestProperty("Content-Type", type);
                try (OutputStream out = http.getOutputStream()) {
                    out.write(body.getBytes(StandardCharsets.UTF_8));
                }
            }
            int code = http.getResponseCode();
            StringBuilder text = new StringBuilder();
            try (InputStream in = code < 400 ? http.getInputStream() : http.getErrorStream()) {
                if (in != null) {
                    ByteArrayOutputStream all = new ByteArrayOutputStream();
                    byte[] buffer = new byte[4096];
                    for (int n; (n = in.read(buffer)) > 0; ) all.write(buffer, 0, n);
                    text.append(new String(all.toByteArray(), StandardCharsets.UTF_8));
                }
            }
            return new String[] { String.valueOf(code), text.toString() };
        } finally {
            http.disconnect();
        }
    }
}
