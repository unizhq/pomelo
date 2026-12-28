# Web Push (VAPID) keys

The notification service signs Web Push messages with `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`. The private key is a secret. Keep it in the vault ([SECRETS.md](SECRETS.md)) or a local, git-ignored env file.

## Rotate the previously committed pair

A working key pair was committed in `apps/uniz-notifications/.env.example`. Removing it from the file does not remove it from git history, and its public half is the one built into the portal. Treat the private key as exposed and rotate it.

## Generate a new pair

```bash
npx web-push generate-vapid-keys
```

The command prints both keys. Do not paste them into any tracked env example, issue, or pull request.

## Replace a deployed pair

The public key is hardcoded in the portal, so changing only the server values breaks push.

1. Set the new `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` in the production vault, and update the GitHub Actions secrets of the same names.
2. Put the new public key in both `apps/uniz-portal/src/utils/pushNotifications.ts` and `apps/uniz-portal/public/sw.js`.
3. Deploy the portal and the notification service together.

## Existing subscriptions

Browser subscriptions are tied to the public key they were created with, so they stop receiving messages after a rotation. The portal currently reuses an existing subscription without comparing keys, and the notification service only deletes subscriptions that return 404 or 410. Before rotating, plan for the portal to unsubscribe and subscribe again when the key differs. Without that change, each user has to clear the site's data and turn notifications on again.
