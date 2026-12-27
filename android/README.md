# Android app (Google Play)

A Trusted Web Activity: a small Android shell that opens https://mosqueinfo.zeoez.io full screen in Chrome. Web releases reach
it by themselves; a new Android build is needed only when the name, icon, start address or permissions change, or when
Google Play raises its target Android version.

| Item | Value |
|---|---|
| Package | `io.zeoez.mosqueinfo` (can never change once uploaded) |
| Settings | `build.js` (raise `VERSION_CODE` for every upload) |
| Signing | Upload key `mosqueinfo-upload.jks` and its password: kept by the owner, **never in this repo** |
| Link to the site | `/.well-known/assetlinks.json` lists the signing certificates (upload key + Play's own app signing key) |
| Donations | Hidden (`MF_ANDROID` in index.html, donate.js). Links to `/` open in the browser, so shared donation links still work |

Build (needs JDK 17+, the Android SDK with `platforms;android-36` and `build-tools;36.0.0`, and `npm i @bubblewrap/core@1.28.1`):

    ANDROID_HOME=<sdk> KEYSTORE=<file.jks> KEYPASS_FILE=<password file> node build.js <empty output folder>

It writes `app-release.aab` (upload this) and `app-release.apk` (to try on a phone).
