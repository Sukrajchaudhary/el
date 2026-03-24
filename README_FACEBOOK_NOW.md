# FACEBOOK OAUTH - DO THIS NOW

Your App ID: `1316024367136752`

## 5-Minute Test (Right Now)

### Step 1: Get your App Secret
In Facebook Developer Console (shown in your screenshot):
- Click "Show" next to the dots for App secret
- Copy it completely
- Paste into `.env.local`:

```env
FACEBOOK_CLIENT_ID=1316024367136752
FACEBOOK_CLIENT_SECRET=<paste_secret_here>
```

### Step 2: Configure Facebook Console (5 minutes)

**Go to**: Products → Facebook Login → Settings

Add to "Valid OAuth Redirect URIs":
```
http://localhost:3001/api/social/oauth/callback/facebook
```

**Go to**: Settings → Basic

Add to "App Domains":
```
localhost
```

Click Save on both.

### Step 3: Test It

```bash
npm run dev
```

Wait for: `ready - started server on localhost:3001`

Then open: `http://localhost:3001`

Try to connect Facebook. You should be redirected to Facebook login (not error).

---

**If it works**: You're done. Start connecting your Facebook page.

**If still "invalid client id"**: Run these diagnostics:
```bash
node -e "console.log('Client ID loaded:', process.env.FACEBOOK_CLIENT_ID)"
curl http://localhost:3001/api/health
```

Send me the output.
