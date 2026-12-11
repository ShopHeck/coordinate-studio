# Coordinate Studio owner submission closeout guide

**Prepared:** August 12, 2026  
**App:** Coordinate Studio  
**Rule:** Complete this guide, then ask Codex to rerun the release gates. Do not
click Shopify's final **Submit your app** button until the owner review is
complete.

This guide contains only the work that needs an account owner, a paid-provider
decision, a legal professional, or a real human recording. Codex has already
completed the code, deployments, listing copy and images, protected reviewer
instructions, production order-to-SVG replay, operations alerts, mailbox
labels and routing filters, and the automated Shopify common-error checks.

## At a glance

| Owner task | Expected owner time | Why Codex cannot finish it alone |
| --- | ---: | --- |
| Confirm the monitored reply and backup on-call person | 5–10 minutes | Requires a real person to accept responsibility |
| Obtain legal approval | Depends on counsel | Legal judgment and business sign-off |
| Approve a paid Supabase restore clone | About 10 minutes plus provider wait | Creates recurring provider cost |
| Approve a no-trial private Shopify test contract | About 10 minutes | Merchant billing-contract approval |
| Record and share the reviewer screencast | 10–20 minutes | Must be a truthful real-app walkthrough |

## 1. Finish the support mailbox evidence

**Status:** Completed by the owner on August 12, 2026. The monitored reply and
backup on-call acknowledgment are retained as private mailbox evidence; no
backup-person details are stored in source control.

The labels, subject-only routing filters, and Shopify sender allowlisting are
already configured in `shopheckllc@gmail.com`. Do these two small human checks.

### A. Send the monitored reply

1. Open Gmail.
2. Click the **Coordinate Studio Support** label on the left.
3. Open the message with subject **[Synthetic] Coordinate Studio owner support
   acceptance 1330**. If it is not present, open any synthetic Coordinate
   Studio support test message.
4. Click **Reply**.
5. Paste this safe reply:

   > Synthetic monitored-mailbox reply accepted. No merchant, customer, order,
   > location, payment, identity, or credential data is included.

6. Click **Send**.
7. Keep the sent message in Gmail as the private evidence. Do not add customer
   information to it.

### B. Confirm a backup on-call person

1. Choose one trusted person who can contact you if a Coordinate Studio
   security, privacy, production, or billing message is missed.
2. Send that person an email with subject **Coordinate Studio backup on-call
   acceptance**.
3. In the message, ask them to acknowledge that they can alert the owner and
   help monitor launch-critical messages. Do not send them a password.
4. Ask them to reply with **I acknowledge the Coordinate Studio backup on-call
   path.**
5. Keep their reply in Gmail as the private evidence.
6. Tell Codex: **Mailbox reply sent and backup on-call confirmed.** You do not
   need to paste the person's private details into chat.

## 2. Obtain legal approval

Coordinate Studio's public policies are deployed, but a qualified attorney
must approve the final wording.

1. Open
   `docs/legal/SHOPIFY_APP_STORE_COUNSEL_REVIEW_PACKET.md` in the repository.
2. Give counsel that packet and the files listed inside it.
3. Also give counsel these public pages:
   - `https://studio.ourcoordinates.com/privacy`
   - `https://studio.ourcoordinates.com/terms`
   - `https://studio.ourcoordinates.com/support`
   - `https://studio.ourcoordinates.com/data-deletion`
4. Use this email request:

   > Please review the attached Coordinate Studio Shopify App Store counsel
   > packet and every document listed in it. Please return approved redlines,
   > the final subprocessor and retention decisions, approved business notice
   > language, any required pre-launch controls, and written confirmation that
   > the final public versions may be used for Shopify App Store submission.

5. Ask counsel to identify the exact document version and approval date.
6. Keep privileged advice outside the repository. A private approval reference
   is enough for the launch record.
7. Tell Codex: **Counsel review returned. Apply these approved redlines.** Share
   the redlined files through the workspace, not secrets or privileged account
   credentials in chat.

Do not mark this step complete from an informal conversation or a generic
online policy generator.

## 3. Run the paid Supabase restore drill

The staging source project is currently healthy, but it has no usable physical
backup and is not eligible for **Restore to a New Project**. Supabase restricts
that feature to paid projects with physical backups and displays the added
monthly cost before creating the clone.

### A. Enable the prerequisite

1. Sign in to the Supabase dashboard.
2. Open **Coordinate Studio Staging**. Its project reference ends in
   `cvfigwholxcaspzuyagn`.
3. Open the organization's **Billing** or **Subscription** page.
4. Choose a paid plan that enables physical backups.
5. Read the exact amount and billing period on screen.
6. Approve the upgrade only if the displayed cost is acceptable to Shop Heck
   LLC.
7. Return to the staging project and open **Database → Backups**.
8. Wait until at least one physical backup is listed. This may require waiting
   for the provider's next backup window.

### B. Create the isolated clone

1. From **Database → Backups**, open **Restore to a New Project**.
2. Select the newest backup that is no more than 24 hours old.
3. Name the clone **Coordinate Studio Staging Restore Drill 2026-08**.
4. Keep it in the source region and on the smallest appropriate mirrored
   resources shown by Supabase.
5. Take a private screenshot of the backup timestamp and displayed clone cost.
6. Click **Restore** only after accepting the displayed recurring cost.
7. Wait until the new project is healthy.
8. Do not connect the clone to production traffic, Shopify webhooks, email,
   scheduled jobs, or production secrets.
9. Tell Codex: **The Supabase restore clone is ready.** Codex can then perform
   the migration, RLS, tenant-isolation, deletion-replay, retention, checksum,
   and worker validation without asking for any secret in chat.

After Codex reports that the drill passed, explicitly authorize deletion of the
temporary clone. Project deletion is irreversible, so it is a separate owner
confirmation.

## 4. Finish Shopify usage-billing acceptance

The review store's public Studio contract is now active after its trial, and
the embedded app verifies the `production_ready_export` meter. A private
acceptance-plan alias is no longer required.

1. Codex creates one new committed Ready SVG export and delivers exactly one
   new idempotent `production_ready_export` event.
2. In the Shopify Dev Dashboard, open **Apps → Coordinate Studio → Logs**.
3. Set **Type** to **App Billing Event**.
4. Open the newest event and confirm all four facts:
   - status is successful;
   - it is classified as billable, even though the development-store amount is
     `$0`;
   - the meter is `production_ready_export`;
   - there is no `PERIOD_CLOSED` or other billing error.
5. Keep the dashboard event URL or a private screenshot as evidence.
6. Tell Codex: **The successful App Billing Event is visible.** Codex will
   reconcile usage, rerun billing tests, and reassess enforcement.

An HTTP `202` response by itself is not success; Shopify reports asynchronous
billing errors only in the Dev Dashboard.

## 5. Record the reviewer screencast

Shopify requires a real English screencast showing onboarding and the core
features. Use the exact six-minute script in
`docs/launch/SHOPIFY_REVIEWER_SCREENCAST_SCRIPT.md`.

### A. Prepare the screen

1. Close email, password managers, private chats, and unrelated browser tabs.
2. Turn on **Do Not Disturb** on the Mac.
3. Open only the Shopify review store, Coordinate Studio App Home, theme
   editor, and storefront tabs needed by the script.
4. Use only the synthetic bracelet and the public Statue of Liberty location.
5. Never show or say the storefront password, access tokens, buyer details, or
   private coordinates.

### B. Record with QuickTime Player

1. Open **QuickTime Player**.
2. Choose **File → New Screen Recording**.
3. Click **Options** and choose your microphone and a save location.
4. Choose **Record Selected Portion** and frame only the browser content needed
   for the walkthrough.
5. Click **Record**.
6. Follow the six-minute script in order. Do not edit around a failure; restart
   the recording if a required step fails.
7. Click the stop icon in the macOS menu bar.
8. Watch the entire recording once. Confirm it is clear, in English, and shows
   no credential or personal data.
9. Trim only dead air at the beginning or end using **Edit → Trim**.
10. Save it as **Coordinate Studio Shopify reviewer walkthrough 2026-08-12**.

### C. Share and attach it

1. Upload it to YouTube as **Unlisted**, or to Google Drive with **Anyone with
   the link → Viewer**.
2. Open a private/incognito browser window and confirm the link plays without a
   sign-in or permission request.
3. Open the Coordinate Studio English Shopify App Store listing.
4. Paste the link into **Reviewer screencast URL**.
5. Save the listing.
6. Do not click **Submit your app**.
7. Tell Codex: **The reviewer screencast is saved and replayable.**

## 6. Final pre-submission owner review

After Steps 1–5 are complete, tell Codex:

> Rerun the final Coordinate Studio submission package and prepare the owner
> review. Do not submit the app.

Codex will then:

1. apply any approved legal redlines;
2. finish and record the Supabase restore/deletion replay;
3. reconcile the successful Shopify billing event;
4. rerun the full source, staging, production, billing, privacy, and release
   fingerprint gates;
5. verify the screencast link and every saved listing claim; and
6. return a final pass/fail checklist for the owner's submission decision.

The owner should click Shopify's final submission button only after that final
report has no pre-submission blockers.
