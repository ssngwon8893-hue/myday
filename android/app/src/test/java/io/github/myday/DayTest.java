package io.github.myday;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.util.GregorianCalendar;
import java.util.List;
import java.util.TimeZone;

public class DayTest {
    private static final TimeZone SEOUL = TimeZone.getTimeZone("Asia/Seoul");
    private static final TimeZone UTC = TimeZone.getTimeZone("UTC");

    private static long at(TimeZone zone, int month, int day, int hour) {
        GregorianCalendar c = new GregorianCalendar(zone);
        c.clear();
        c.set(2026, month - 1, day, hour, 0);
        return c.getTimeInMillis();
    }

    @Test
    public void readsWrittenTasksAndSkipsEmptyRows() throws Exception {
        List<Day.Task> tasks = Day.tasks("{\"fields\":{\"tasks\":{\"arrayValue\":{\"values\":["
                + "{\"mapValue\":{\"fields\":{\"text\":{\"stringValue\":\"a\"},\"done\":{\"booleanValue\":true}}}},"
                + "{\"mapValue\":{\"fields\":{\"text\":{\"stringValue\":\"  \"},\"done\":{\"booleanValue\":false}}}},"
                + "{\"mapValue\":{\"fields\":{\"text\":{\"stringValue\":\"b\"},\"done\":{\"booleanValue\":false}}}}]}}}}");
        assertEquals(2, tasks.size());
        assertEquals("a", tasks.get(0).text);
        assertTrue(tasks.get(0).done);
        assertFalse(tasks.get(1).done);
        assertEquals(0, Day.tasks("{}").size());
    }

    @Test
    public void allDayEventsStayOnTheirOwnDate() {
        long start = at(SEOUL, 12, 1, 0), end = at(SEOUL, 12, 2, 0);
        Day.Event today = new Day.Event("t", at(UTC, 12, 1, 0), at(UTC, 12, 2, 0), true);
        Day.Event yesterday = new Day.Event("y", at(UTC, 11, 30, 0), at(UTC, 12, 1, 0), true);
        Day.Event tomorrow = new Day.Event("n", at(UTC, 12, 2, 0), at(UTC, 12, 3, 0), true);
        Day.Event trip = new Day.Event("trip", at(UTC, 11, 29, 0), at(UTC, 12, 5, 0), true);
        assertTrue(Day.onDay(today, start, end, SEOUL));
        assertFalse(Day.onDay(yesterday, start, end, SEOUL));
        assertFalse(Day.onDay(tomorrow, start, end, SEOUL));
        assertTrue(Day.onDay(trip, start, end, SEOUL));
    }

    @Test
    public void timedEventsMustOverlapTheDay() {
        long start = at(SEOUL, 12, 1, 0), end = at(SEOUL, 12, 2, 0);
        assertTrue(Day.onDay(new Day.Event("a", at(SEOUL, 12, 1, 19), at(SEOUL, 12, 1, 20), false), start, end, SEOUL));
        assertFalse(Day.onDay(new Day.Event("b", at(SEOUL, 11, 30, 23), start, false), start, end, SEOUL));
        assertFalse(Day.onDay(new Day.Event("c", end, end + 3600000, false), start, end, SEOUL));
        assertTrue(Day.onDay(new Day.Event("d", start, start, false), start, end, SEOUL));
    }

    @Test
    public void rowsAreShared() {
        assertArrayEquals(new int[] { 2, 5 }, Day.share(9, 2, 5));
        assertArrayEquals(new int[] { 3, 5 }, Day.share(8, 6, 5));
        assertArrayEquals(new int[] { 6, 1 }, Day.share(7, 9, 1));
        assertArrayEquals(new int[] { 0, 3 }, Day.share(3, 0, 5));
    }
}
