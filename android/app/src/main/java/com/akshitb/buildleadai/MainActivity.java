package com.akshitb.buildleadai;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * BuildLead AI Android Launcher Activity.
 * Opens https://buildlead.akshitb.com in Chrome Custom Tabs / Trusted Web Activity
 * mode with dark obsidian chrome (#050811) so Google OAuth, Email OTP, file uploads,
 * and full-screen standalone navigation work natively with zero insecure WebViews.
 */
public class MainActivity extends Activity {
    private static final String DEFAULT_URL = "https://buildlead.akshitb.com/dashboard?source=android_app";
    private static final String ALLOWED_HOST = "buildlead.akshitb.com";

    // Standard AndroidX / Chrome Custom Tabs & TWA Intent extra keys
    private static final String EXTRA_SESSION = "android.support.customtabs.extra.SESSION";
    private static final String EXTRA_TOOLBAR_COLOR = "android.support.customtabs.extra.TOOLBAR_COLOR";
    private static final String EXTRA_NAV_BAR_COLOR = "androidx.browser.customtabs.extra.NAVIGATION_BAR_COLOR";
    private static final String EXTRA_COLOR_SCHEME = "androidx.browser.customtabs.extra.COLOR_SCHEME";
    private static final String EXTRA_ENABLE_URLBAR_HIDING = "android.support.customtabs.extra.ENABLE_URLBAR_HIDING";
    private static final String EXTRA_LAUNCH_AS_TWA = "android.support.customtabs.extra.LAUNCH_AS_TRUSTED_WEB_ACTIVITY";
    private static final String EXTRA_TITLE_VISIBILITY = "android.support.customtabs.extra.TITLE_VISIBILITY";

    private boolean launchedOnce = false;
    private String targetUrl = DEFAULT_URL;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Uri incoming = getIntent() != null ? getIntent().getData() : null;
        if (incoming != null && "https".equalsIgnoreCase(incoming.getScheme())
                && ALLOWED_HOST.equalsIgnoreCase(incoming.getHost())) {
            targetUrl = incoming.toString();
        }

        buildFallbackView();
        launchBuildLead();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (launchedOnce) {
            // Keep fallback launcher visible when user returns via Android Back
            // so they can tap Open again or exit cleanly.
        }
    }

    private void buildFallbackView() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setBackgroundColor(Color.parseColor("#050811"));
        int pad = dp(28);
        root.setPadding(pad, pad, pad, pad);

        TextView title = new TextView(this);
        title.setText("BuildLead AI");
        title.setTextColor(Color.WHITE);
        title.setTextSize(26);
        title.setGravity(Gravity.CENTER);
        root.addView(title);

        TextView subtitle = new TextView(this);
        subtitle.setText("B2B Project Intelligence & Opportunity Matching");
        subtitle.setTextColor(Color.parseColor("#94A3B8"));
        subtitle.setTextSize(14);
        subtitle.setGravity(Gravity.CENTER);
        subtitle.setPadding(0, dp(8), 0, dp(24));
        root.addView(subtitle);

        Button openBtn = new Button(this);
        openBtn.setText("Open BuildLead AI");
        openBtn.setAllCaps(false);
        openBtn.setTextColor(Color.WHITE);
        openBtn.setBackgroundColor(Color.parseColor("#2563EB"));
        openBtn.setPadding(dp(24), dp(14), dp(24), dp(14));
        openBtn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                launchBuildLead();
            }
        });
        root.addView(openBtn);

        setContentView(root);
    }

    private void launchBuildLead() {
        launchedOnce = true;
        Uri uri = Uri.parse(targetUrl);

        Intent intent = new Intent(Intent.ACTION_VIEW, uri);
        Bundle extras = new Bundle();
        extras.putBinder(EXTRA_SESSION, null);
        intent.putExtras(extras);
        intent.putExtra(EXTRA_TOOLBAR_COLOR, Color.parseColor("#050811"));
        intent.putExtra(EXTRA_NAV_BAR_COLOR, Color.parseColor("#050811"));
        intent.putExtra(EXTRA_COLOR_SCHEME, 2); // COLOR_SCHEME_DARK
        intent.putExtra(EXTRA_ENABLE_URLBAR_HIDING, true);
        intent.putExtra(EXTRA_LAUNCH_AS_TWA, true);
        intent.putExtra(EXTRA_TITLE_VISIBILITY, 1);

        String chromePkg = findChromePackage();
        if (chromePkg != null) {
            intent.setPackage(chromePkg);
        }

        try {
            startActivity(intent);
        } catch (ActivityNotFoundException ex) {
            // Fallback to default HTTPS browser
            Intent fallback = new Intent(Intent.ACTION_VIEW, uri);
            try {
                startActivity(fallback);
            } catch (ActivityNotFoundException ignored) {
                // Keep retry button visible on screen
            }
        }
    }

    private String findChromePackage() {
        String[] candidates = new String[] {
            "com.android.chrome",
            "com.chrome.beta",
            "com.chrome.dev",
            "com.sec.android.app.sbrowser",
            "com.microsoft.emmx"
        };
        PackageManager pm = getPackageManager();
        for (String pkg : candidates) {
            try {
                pm.getPackageInfo(pkg, 0);
                return pkg;
            } catch (PackageManager.NameNotFoundException ignored) {
                // Try next browser
            }
        }
        return null;
    }

    private int dp(int value) {
        float density = getResources().getDisplayMetrics().density;
        return Math.round(value * density);
    }
}
