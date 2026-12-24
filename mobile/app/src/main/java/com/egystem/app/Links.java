package com.egystem.app;

import java.net.URI;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Links in and out of the app. Plain Java, so it can be tested without a phone. */
final class Links {
    private static final Pattern WATCH = Pattern.compile("^egystem://watch/([A-Za-z0-9_-]{1,80})/?$");
    private static final Pattern YOUTUBE = Pattern.compile("(^|.*\\.)(youtube\\.com|youtube-nocookie\\.com|youtu\\.be)$");

    private static final Pattern CHROME = Pattern.compile("Chrome/(\\d{1,5})\\.");
    private static final int OLDEST_CHROME = 100; // 2022; Android 7 and later can all get a newer one

    private Links() {}

    /** The page to open: the lecture named in an egystem:// link, otherwise the home page. */
    static String startUrl(String appUrl, String link) {
        Matcher m = WATCH.matcher(link == null ? "" : link);
        return m.matches() ? appUrl + "watch/" + m.group(1) : appUrl;
    }

    /** The phone's built-in browser is too old for the website (it would stay blank). Play updates it. */
    static boolean isOutdated(String userAgent) {
        Matcher m = CHROME.matcher(userAgent == null ? "" : userAgent);
        return m.find() && Integer.parseInt(m.group(1)) < OLDEST_CHROME;
    }

    /** Only the platform itself runs inside the app. */
    static boolean isInside(String appUrl, String url) {
        return url != null && (url.startsWith(appUrl) || url.equals(appUrl.substring(0, appUrl.length() - 1)));
    }

    /** What the website may save on the phone: PDFs and pictures. */
    static boolean canSave(String type) {
        return "application/pdf".equals(type) || "image/jpeg".equals(type) || "image/png".equals(type);
    }

    /** https only, and never YouTube: a protected video must not reopen where it can be recorded. */
    static boolean canOpenExternally(String url) {
        try {
            URI u = new URI(url);
            return "https".equalsIgnoreCase(u.getScheme()) && u.getHost() != null
                    && !YOUTUBE.matcher(u.getHost().toLowerCase(java.util.Locale.ROOT)).matches();
        } catch (Exception e) {
            return false;
        }
    }
}
