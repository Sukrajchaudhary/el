# Facebook OAuth Setup - Complete Solution

## Your Situation
You have Facebook App ID: **1316024367136752** but getting "invalid client id" error when trying to connect.

## Root Cause
Your `.env.local` has placeholder values instead of your actual Facebook credentials.

## Quick Fix (5 Minutes)

### Step 1: Get Your App Secret
1. Go to: https://developers.facebook.com/apps
2. Select your app (1316024367136752)
3. Go to: **Settings → Basic**
4. Find **App Secret** field
5. Click **"Show"** button
6. Copy the entire secret (keep it safe!)

### Step 2: Update .env.local
Open `.env.local` in your project root and find this section:
```env
# Facebook / Instagram (Meta)
FACEBOOK_CLIENT_ID=replace_with_facebook_client_id
FACEBOOK_CLIENT_SECRET=replace_with_facebook_client_secret
```

Replace it with your actual credentials:
```env
# Facebook / Instagram (Meta)
FACEBOOK_CLIENT_ID=1316024367136752
FACEBOOK_CLIENT_SECRET=<your_app_secret_from_step_1>
INSTAGRAM_CLIENT_ID=
INSTAGRAM_CLIENT_SECRET=
```

⚠️ **Important**: 
- Keep the secret private - don't share it
- Don't commit `.env.local` to Git
- Save the file when done

### Step 3: Configure Facebook Developer Console

**Go to**: Products → Facebook Login → Settings

Find **"Valid OAuth Redirect URIs"** field and add:
```
http://localhost:3001/api/social/oauth/callback/facebook
```

Click **"Save changes"** at the bottom.

**Also go to**: Settings → Basic

Find **"App Domains"** field and add:
```
localhost
```

Click **"Save changes"**

### Step 4: Restart Your Dev Server
```bash
npm run dev
```

Wait for: `ready - started server on localhost:3001`

### Step 5: Verify It Works
Run this in a new terminal:
```bash
node test-oauth-config.js
```

**Expected output**:
```
✅ facebook - FACEBOOK_CLIENT_ID
```

If you see `❌` instead, you're either:
1. Still using placeholder values → Go back to Step 2
2. Haven't saved the file → Save it
3. Haven't restarted the dev server → Kill and restart `npm run dev`

### Step 6: Test OAuth Connection
1. Open: http://localhost:3001
2. Try to connect a Facebook account
3. You should be redirected to **Facebook login** (not an error)

## Troubleshooting

### Still Getting "Invalid Client ID"

Run diagnostics:
```bash
# Check environment variables are loaded
node -e "console.log('Client ID:', process.env.FACEBOOK_CLIENT_ID)"
```

Should output: `Client ID: 1316024367136752`

If it shows `undefined`, restart your terminal and dev server.

```bash
# Check health endpoint
curl http://localhost:3001/api/health
```

Look for:
```json
{
  "oauth": {
    "platforms": {
      "facebook": { "configured": true, "envVar": "FACEBOOK_CLIENT_ID" }
    }
  }
}
```

If `"configured": false`, your environment variables aren't loaded. Restart everything.

### Issues in Facebook Developer Console

Make sure you:
- [ ] Checked the **correct app** (1316024367136752)
- [ ] Added valid OAuth redirect URI (exact copy: `http://localhost:3001/api/social/oauth/callback/facebook`)
- [ ] Added app domain: `localhost`
- [ ] Clicked **"Save changes"** on both pages
- [ ] Waited a few seconds for Facebook to process

### Still Not Working

Run the full diagnostic:
```bash
node facebook-diagnostic.js
```

This will identify exactly what's missing.

## How It Works

1. When you click "Connect Facebook", your app calls:
   ```
   GET /api/social/oauth/connect/facebook
   ```

2. This endpoint:
   - Loads `FACEBOOK_CLIENT_ID` from `.env.local`
   - Validates it's not empty
   - Builds Facebook login URL
   - Redirects you to Facebook

3. You log in to Facebook, then Facebook redirects back to:
   ```
   /api/social/oauth/callback/facebook?code=...
   ```

4. Your app exchanges the code for an access token and stores it

The "invalid client id" error happens at step 2 if your credentials aren't set. Once you update `.env.local` with real values, it will work.

## Security Notes
- Never share your App Secret
- Don't commit `.env.local` to Git
- For production, use AWS Secrets Manager or similar
- For multiple environments, use separate Facebook apps

## Files in This Project

- `facebook-diagnostic.js` - Automated diagnostic tool
- `test-oauth-config.js` - OAuth configuration validator
- `.env.local` - Your actual credentials (not in Git)
- `.env.example` - Template for all possible env vars
- `FACEBOOK_CONFIG_CHECKLIST.md` - Step-by-step checklist
- `FACEBOOK_OAUTH_SETUP.md` - Technical reference

## Next Steps

1. Get your App Secret from Facebook
2. Update `.env.local`
3. Configure Facebook Developer Console
4. Restart dev server
5. Test with `node test-oauth-config.js`
6. Try connecting your Facebook account

That's it! Once credentials are in `.env.local`, the OAuth flow will work.

---

**Need help?** Run: `node facebook-diagnostic.js`

This will identify exactly what's wrong and how to fix it.
