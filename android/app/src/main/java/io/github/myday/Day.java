package io.github.myday;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.TimeZone;

/** Plain data rules, kept free of Android classes so they can be tested on a normal computer. */
final class Day {
    static final class Task {
        final String text;
        final boolean done;
        Task(String text, boolean done) { this.text = text; this.done = done; }
    }

    static final class Event {
        final String title;
        final long begin, end;
        final boolean allDay;
        Event(String title, long begin, long end, boolean allDay) {
            this.title = title; this.begin = begin; this.end = end; this.allDay = allDay;
        }
    }

    private static final long DAY = 24L * 60 * 60 * 1000;

    /** Reads the written tasks out of a Firestore REST document; empty rows are skipped. */
    static List<Task> tasks(String document) throws JSONException {
        List<Task> out = new ArrayList<>();
        JSONObject fields = new JSONObject(document).optJSONObject("fields");
        JSONObject tasks = fields == null ? null : fields.optJSONObject("tasks");
        JSONObject array = tasks == null ? null : tasks.optJSONObject("arrayValue");
        JSONArray values = array == null ? null : array.optJSONArray("values");
        if (values == null) return out;
        for (int i = 0; i < values.length(); i++) {
            JSONObject map = values.getJSONObject(i).optJSONObject("mapValue");
            JSONObject task = map == null ? null : map.optJSONObject("fields");
            if (task == null) continue;
            JSONObject text = task.optJSONObject("text"), done = task.optJSONObject("done");
            String value = text == null ? "" : text.optString("stringValue", "").trim();
            if (value.isEmpty()) continue;
            out.add(new Task(value, done != null && done.optBoolean("booleanValue", false)));
        }
        return out;
    }

    /**
     * Whether an event belongs to the local day starting at dayStart.
     * All-day events are stored as UTC midnights, so they are compared as calendar dates.
     */
    static boolean onDay(Event e, long dayStart, long dayEnd, TimeZone zone) {
        if (e.allDay) {
            long date = Math.floorDiv(dayStart + zone.getOffset(dayStart), DAY);
            long first = Math.floorDiv(e.begin, DAY);
            long after = Math.max(first + 1, Math.floorDiv(e.end, DAY));
            return date >= first && date < after;
        }
        if (e.end <= e.begin) return e.begin >= dayStart && e.begin < dayEnd;
        return e.begin < dayEnd && e.end > dayStart;
    }

    /** How many rows of each list fit; spare room from a short list goes to the other one. */
    static int[] share(int rows, int events, int tasks) {
        int forEvents = Math.min(events, Math.max(1, rows / 3));
        int forTasks = Math.min(tasks, rows - forEvents);
        forEvents = Math.min(events, rows - forTasks);
        return new int[] { forEvents, forTasks };
    }
}
