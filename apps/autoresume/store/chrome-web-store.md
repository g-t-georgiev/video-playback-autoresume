# Chrome Web Store setup

How the extension gets to the [Chrome Web Store](https://chromewebstore.google.com/), and the
one-time setup that makes later releases automatic.

## How it works

For each extension release, the `chrome` job in `.github/workflows/stores.yml` builds
`apps/autoresume/dist/extension/chromium.zip` from the release tag and runs
[`publish-chrome.ts`](publish-chrome.ts). The script signs in as a Google service account,
uploads the zip through the Chrome Web Store API and submits it for review. Google publishes it
once approved, usually within hours to a few days.

Until the three secrets below exist, the job is skipped with a notice.

Google's API only takes new versions of an item that already exists, and can't change the store
listing. So the first upload and the listing are done by hand, once.

## 1. Developer account

1. Open the [Developer Dashboard](https://chrome.google.com/webstore/devconsole/) with the Google
   account that will own the extension.
2. Accept the developer agreement and pay the one-time US$5 registration fee.
3. Turn on 2-Step Verification for that account, if it isn't on already: the store requires it to
   publish.

## 2. First upload, by hand

1. Download `video-playback-autoresume-vX.Y.Z-chromium.zip` from the latest GitHub Release, or
   build it: `git checkout vX.Y.Z`, `bun install --frozen-lockfile`, then
   `bun run --cwd apps/autoresume build:extension` (`apps/autoresume/dist/extension/chromium.zip`).
2. In the dashboard, click **Add new item** and upload the zip.
3. Fill in the tabs below, then click **Submit for review**.

**Store listing**

- **Description:** the Description block of [`firefox-amo.md`](firefox-amo.md) fits as is.
- **Summary:** comes from the manifest's `description` (`apps/autoresume/package.json`), within
  Chrome's 132-character limit.
- **Category:** Tools.
- **Screenshots:** the files in [`screenshots/`](screenshots/), with the captions listed in
  `firefox-amo.md`. They are 1280×800, the size Chrome asks for.
- **Icon:** 128×128, `dist/extension/chromium/icons/icon-128.png`.

**Privacy practices**

- **Single purpose:** Answers YouTube's "Video paused. Continue watching?" prompt and resumes
  playback.
- **Permission justifications:**
  - `storage`: remembers the extension's settings (on/off, the pane's position, options) across
    YouTube tabs.
  - Host `*.youtube.com` (content scripts): finds the prompt on YouTube pages, confirms it, and
    tells the user's own pauses (clicks, keys, media controls) apart from YouTube's.
- **Remote code:** No.
- **Data usage:** tick nothing: it collects no data. Confirm the three statements.
- **Privacy policy URL:** not needed when no data is collected. If the form insists, use
  <https://github.com/g-t-georgiev/video-playback-autoresume/blob/main/apps/autoresume/store/firefox-amo.md#description>
  (its Privacy part).

**Distribution:** Public, all regions.

After this upload, the item's page shows its **Item ID**: 32 letters, needed below.

## 3. Service account

The workflow signs in as a service account, so no personal password or token is stored.

1. In the [Google Cloud console](https://console.cloud.google.com/), create a project (or pick
   one), search for **Chrome Web Store API** and click **Enable**.
2. Go to **IAM & Admin → Service Accounts → Create service account**. Any name; it needs no roles.
3. Open the new account, go to **Keys → Add key → Create new key → JSON**. A `.json` file
   downloads. Keep it out of the repository and delete it after step 4.
4. In the Developer Dashboard, open **Account**, find the service accounts section, and add the
   service account's email (`...@....iam.gserviceaccount.com`). A publisher can have only one.
5. Still in **Account**, copy the **Publisher ID**.

## 4. Repository secrets

From the repository folder. The first command reads the key file; the other two ask for their
value, so it stays out of the shell history:

```sh
gh secret set CHROME_SERVICE_ACCOUNT_KEY < path/to/the-key.json
gh secret set CHROME_PUBLISHER_ID
gh secret set CHROME_EXTENSION_ID
```

In PowerShell, which has no `<`, pipe the file instead:
`Get-Content -Raw path\to\the-key.json | gh secret set CHROME_SERVICE_ACCOUNT_KEY`.

Then delete the downloaded key.

## 5. From then on

Every extension release goes to the store by itself. The version must be higher than the one in
the store, which every later release is.

To send an existing release instead, run **Actions › Stores › Run workflow** on `main` with its
tag.

Changes to the store listing, screenshots or privacy answers are still made in the dashboard.
