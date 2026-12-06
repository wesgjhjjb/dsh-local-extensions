---
name: flutter-mobile-debugging
description: Develop, profile, and debug Flutter mobile apps and native plugins (Android/iOS), including MethodChannel bridges, WebView/loopback issues, and APK signing.
---

# Flutter & Mobile Native Debugging

Use this skill when working on Flutter apps (including `dsh-go` host integration), Android/iOS platform channels, or APK builds.

## Checklist
1. **Platform Channels & Async**: Guard against UI thread blocking, stale async callbacks overwriting state, and missing lifecycle disposal.
2. **Android Network & Storage**:
   - Check `usesCleartextTraffic` / `network_security_config.xml` for `127.0.0.1` loopback bridges.
   - Verify scoped storage / SAF permissions and `resources.arsc` alignment (uncompressed + 4-byte aligned for Android R+).
3. **Verification**: Run `flutter analyze`, widget/unit tests, and `apksigner verify --verbose` / `zipalign -c -v 4` on release artifacts.
