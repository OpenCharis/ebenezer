[Español](README.md) · **English**

# Ebenezer · Prayer journal by Charis

[**Open Ebenezer**](https://opencharis.github.io/ebenezer/#/en) · [Download APK](https://github.com/OpenCharis/ebenezer/releases/download/v0.3.4/Ebenezer-0.3.4.apk) · [Privacy](PRIVACIDAD.en.md) · [Report a problem](https://github.com/OpenCharis/ebenezer/issues/new)

“I’ll pray for you.” We mean it, and then we forget. Ebenezer shows you three people from your list each day, starting with those who have waited longest. Pray, tap “I prayed” and, if you like, write a line. Months later, the app shows you that note next to the latest one.

It does not count prayers or days in a row, does not scold you if you miss one and does not decide whether a prayer was answered. It is free, with no ads and no account, in Spanish and English.

![The “Today” screen on a computer: the menu on the left, three tall colored cards and the “Pray now” button beside the title.](docs/previews/computer-en.png)

**This is a beta.** What you write is saved only in the app or browser you use, so save a backup now and then from “Settings”. It still needs more testing on real phones. If you open an issue, do not write names or prayer requests: anyone can read it.

## On a phone

| Today | One person | Pray now | Memories |
| --- | --- | --- | --- |
| ![“Today” screen with the question “Who are you praying for today?” and three colored cards.](docs/previews/today-en.png) | ![Marta’s page, in yellow, with the “I prayed” button and her notes from the last few months.](docs/previews/person-en.png) | ![“Pray now” in full screen, with Marta’s name and her latest notes.](docs/previews/pray-en.png) | ![“Memories” with a note from months ago and the latest one about the same person.](docs/previews/memories-en.png) |

The people in the pictures are made up.

## Install

**Web.** After opening it once, it works offline. To install it on an iPhone or iPad, open it in Safari, tap “Share” and “Add to Home Screen”. On Android and on a computer, use “Install” in the browser menu.

**Android app.** Download [Ebenezer-0.3.4.apk](https://github.com/OpenCharis/ebenezer/releases/download/v0.3.4/Ebenezer-0.3.4.apk) and open it on a phone with Android 8 or later. Android will say that it does not come from a store and ask for permission to install it. You can remove that permission afterwards. The app has no internet permission.

The app and the website keep notes separately. To move them from one to the other, save a backup in “Settings” and restore it in the other.

You can check the download with the [SHA-256 checksums](https://github.com/OpenCharis/ebenezer/releases/download/v0.3.4/SHA256SUMS). This is the certificate fingerprint, which `apksigner verify --print-certs` shows for the APK:

```text
1a887f1deb9df0ddb750358d8a6f61c3438c33d7b023aed487354aac9891c610
```

## Development

There are no packages to install. Open [prototype/index.html](prototype/index.html) in the browser, or serve the folder to try offline use as well at `http://localhost:8090`:

```sh
python3 -m http.server 8090 --directory prototype
```

With Node.js 22 or later:

```sh
node tools/bundle.mjs
node tests/check.mjs
node tools/web.mjs
```

- `bundle.mjs` updates the list of files kept for offline use. Run it after every change. It also creates `output/ebenezer-prueba.html`, the app in a single file.
- `check.mjs` reviews both translations, the rules that choose people and memories, contrast, the backup, the Android permissions and that the code sends nothing.
- `web.mjs` leaves the website that goes to the `gh-pages` branch in `output/web/`.

The Android app uses the same files, without internet permission. With Gradle 9.8, Java 17 or later and the Android SDK 37 you can build one for testing, which cannot be used for publishing:

```sh
gradle -p android :app:assemblePreview
```

Read the [project rules](AGENTS.md) and how to [contribute to Charis](https://github.com/OpenCharis/.github/blob/main/CONTRIBUTING.md).

## Licenses

[MIT code](LICENSE) · [Original writing CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · [Branding and third-party material](NOTICE.en.md)

The verses are copied unchanged. The icon and symbols are drawn for this project.

The name comes from 1 Samuel 7:12. Samuel set up a stone to remember how far they had come with God’s help, and called it Eben-ezer.
