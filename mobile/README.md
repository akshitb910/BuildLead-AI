# BuildLead AI — Native Mobile App (Android & iOS)

This folder wraps **BuildLead AI** (`https://buildlead.akshitb.com`) using [Capacitor](https://capacitorjs.com/) so you can generate a signed **Android APK / Google Play AAB** and **iOS App Store IPA** while sharing 100% of your live backend, Worldwide Autopilot, and Personal AI Chat.

> **Want to use it on your phone right now with zero build tools?**
> Open `https://buildlead.akshitb.com/mobile-app` on your Android or iPhone and tap **Install Mobile App** (Android Chrome) or **Share → Add to Home Screen** (iPhone Safari).

---

## Build Native Android App (APK / Play Store AAB)

Prerequisites: Node.js 20+ and [Android Studio](https://developer.android.com/studio).

```bash
cd mobile
npm install
npm run add:android
npm run sync
npm run open:android
```

In Android Studio:
1. Wait for Gradle sync to finish.
2. Click **Build → Build Bundle(s) / APK(s) → Build APK(s)** to generate an installable `.apk` file (or **Generate Signed App Bundle** for Google Play Store).

---

## Build Native iOS App (iPhone / App Store)

Prerequisites: macOS with Xcode 15+ and CocoaPods.

```bash
cd mobile
npm install
npm run add:ios
npm run sync
npm run open:ios
```

In Xcode:
1. Select your Apple Developer Team under **Signing & Capabilities**.
2. Click **Run** to install on a connected iPhone, or **Product → Archive** to upload to TestFlight / App Store Connect.
