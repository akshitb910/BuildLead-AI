import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.akshitb.buildleadai",
  appName: "BuildLead AI",
  webDir: "www",
  server: {
    // Points directly to live production BuildLead AI so every backend,
    // Autopilot, and Personal AI improvement updates automatically.
    url: "https://buildlead.akshitb.com/dashboard",
    cleartext: false,
    allowNavigation: [
      "buildlead.akshitb.com",
      "accounts.google.com",
      "*.google.com",
      "*.googleusercontent.com",
    ],
  },
  plugins: {
    StatusBar: {
      style: "DARK",
      backgroundColor: "#050811",
    },
    SplashScreen: {
      launchShowDuration: 1200,
      backgroundColor: "#050811",
      showSpinner: false,
    },
  },
};

export default config;
