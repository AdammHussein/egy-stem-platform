package com.egystem.app;

// Runs with plain Java: javac + java, no Android tools (npm run test:mobile).
public final class LinksTest {
    private static final String APP = "https://example.com/app/";

    private static void check(boolean ok, String what) {
        if (!ok) throw new AssertionError(what);
    }

    public static void main(String[] args) {
        check(Links.startUrl(APP, "egystem://watch/abc-1_2").equals(APP + "watch/abc-1_2"), "opens a lecture");
        for (String bad : new String[] {null, "", "egystem://watch/", "egystem://watch/../admin", "egystem://watch/a?x=1", "egystem://other/a", "https://evil.com"})
            check(Links.startUrl(APP, bad).equals(APP), "ignores " + bad);
        check(Links.isInside(APP, APP + "courses") && Links.isInside(APP, "https://example.com/app"), "platform pages stay inside");
        for (String out : new String[] {null, "https://example.com/other", "https://example.com.evil.com/app/", "http://example.com/app/", "javascript:alert(1)"})
            check(!Links.isInside(APP, out), "outside: " + out);
        check(Links.canOpenExternally("https://us05web.zoom.us/j/1?pwd=x") && Links.canOpenExternally("https://wa.me/20"), "Zoom and WhatsApp open outside");
        for (String no : new String[] {"https://www.youtube.com/watch?v=x", "https://youtu.be/x", "https://WWW.YouTube-nocookie.com/embed/x", "http://a.com", "intent://x", "file:///sdcard/a", "nonsense"})
            check(!Links.canOpenExternally(no), "blocked: " + no);
        check(Links.canSave("application/pdf") && Links.canSave("image/jpeg"), "handouts and certificates can be saved");
        for (String no : new String[] {null, "", "video/mp4", "application/vnd.android.package-archive", "text/html"}) check(!Links.canSave(no), "not saved: " + no);
        check(Links.isOutdated("Mozilla/5.0 (Linux; Android 11) Version/4.0 Chrome/83.0.4103.106 Mobile"), "2020 WebView is outdated");
        check(!Links.isOutdated("Version/4.0 Chrome/140.0.1 Mobile") && !Links.isOutdated("other") && !Links.isOutdated(null), "current WebView is fine");
        System.out.println("mobile links: ok");
    }
}
