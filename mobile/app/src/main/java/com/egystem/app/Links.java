package com.egystem.app;

import java.net.URI;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Links in and out of the app. Plain Java, so it can be tested without a phone. */
final class Links {
    private static final Pattern WATCH = Pattern.compile("^egystem://watch/([A-Za-z0-9_-]{1,80})/?$");
    private static final Pattern YOUTUBE = Pattern.compile("(^|.*\\.)(youtube\\.com|youtube-nocookie\\.com|youtu\\.be)$");

    private Links() {}

    /** The page to open: the lecture named in an egystem:// link, otherwise the home page. */
    static String startUrl(String appUrl, String link) {
        Matcher m = WATCH.matcher(link == null ? "" : link);
        return m.matches() ? appUrl + "watch/" + m.group(1) : appUrl;
    }

    /** Only the platform itself runs inside the app. */
    static boolean isInside(String appUrl, String url) {
        return url != null && (url.startsWith(appUrl) || url.equals(appUrl.substring(0, appUrl.length() - 1)));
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
