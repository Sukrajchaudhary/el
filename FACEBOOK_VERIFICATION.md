# Facebook OAuth Configuration - Final Verification

**User's App ID**: 1316024367136752

## ✅ Immediate Action Items (Do These Now)

### 1. Copy Your App Secret
Currently shown in screenshot: `●●●●●●●●`

1. Click the **"Show"** button next to the dots
2. Copy the entire revealed secret
3. Save it somewhere temporarily (don't leave it posted anywhere)

### 2. Update Your .env.local File

Open `.env.local` in your project and ensure these exact lines:

```env
FACEBOOK_CLIENT_ID=1316024367136752
FACEBOOK_CLIENT_SECRET=<paste_your_actual_app_secret_here>
```

**Example (with fake secret for illustration)**:
```env
FACEBOOK_CLIENT_ID=1316024367136752
FACEBOOK_CLIENT_SECRET=a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6
```

### 3. Configure Facebook Login Settings (In Facebook Developer Console)

**Go to**: Products → Facebook Login → Settings

Find the field: **"Valid OAuth Redirect URIs"**

Add this exact URL:
```
http://localhost:3001/api/social/oauth/callback/facebook
```

Click **"Save changes"**

### 4. Configure App Domains (In Facebook Developer Console)

**Go to**: Settings → Basic

Find the field: **"App Domains"**

Add (if not already there):
```
localhost
```

Click **"Save changes"**

### 5. Verify Your Configuration Works

**In your project terminal**, run:
```bash
node test-oauth-config.js
```

**Expected output**:
```
✅ facebook - FACEBOOK_CLIENT_ID
```

If you see `❌ facebook`, it means the environment variable isn't loaded. Check:
1. Did you save `.env.local`?
2. Is the filename exactly `.env.local` (not `.env`)?
3. No typos in the filename?

### 6. Restart Your Dev Server

```bash
npm run dev
```

Wait for message: `ready - started server on localhost:3001`

### 7. Test OAuth Connection

1. Open: `http://localhost:3001`
2. Click dashboard or login
3. Look for "Connect Social Account" or similar button
4. Click "Connect" → "Facebook"
5. You should be redirected to Facebook login (NOT an error page)

---

## 🔍 If Still Getting "Invalid Client ID"

### Diagnostic Test 1: Check environment variable is loaded

```bash
node -e "console.log('Loaded Client ID:', process.env.FACEBOOK_CLIENT_ID)"
```

**Expected**: `Loaded Client ID: 1316024367136752`
**Got something else?** The `.env.local` isn't being read. Restart terminal and try again.

### Diagnostic Test 2: Check health endpoint

```bash
curl http://localhost:3001/api/health
```

**Look for**:
```json
{
  "oauth": {
    "platforms": {
      "facebook": { "configured": true, "envVar": "FACEBOOK_CLIENT_ID" }
    }
  }
}
```

**If `"configured": false`?** Environment variable issue.

### Diagnostic Test 3: Check Facebook settings are saved

Go back to Facebook Developer console and verify:
- [ ] App Domains contains: `localhost`
- [ ] Valid OAuth Redirect URIs contains: `http://localhost:3001/api/social/oauth/callback/facebook`
- [ ] Click **"Save changes"** at the bottom of the page

---

## ✅ Complete Verification Checklist

Before declaring success, verify ALL of these:

**Facebook Developer Console Settings:**
- [ ] App is in **Development Mode** (shown in your screenshot - correct)
- [ ] App Domains field has: `localhost`
- [ ] Products list includes: **Facebook Login**
- [ ] Facebook Login → Settings has Valid OAuth Redirect URIs: `http://localhost:3001/api/social/oauth/callback/facebook`
- [ ] All "Save changes" buttons have been clicked

**Your Project Files:**
- [ ] `.env.local` file exists (not `.env`)
- [ ] `FACEBOOK_CLIENT_ID=1316024367136752` is in `.env.local`
- [ ] `FACEBOOK_CLIENT_SECRET=<your_actual_secret>` is in `.env.local`
- [ ] No `replace_with` placeholders remain in these values

**Verification Tests:**
- [ ] `node test-oauth-config.js` shows `✅ facebook`
- [ ] `node -e "console.log(process.env.FACEBOOK_CLIENT_ID)"` outputs `1316024367136752`
- [ ] Dev server is running: `npm run dev`
- [ ] Health endpoint works: `curl http://localhost:3001/api/health` shows `"facebook": { "configured": true }`

---

## 📞 Still Stuck?

Provide the output of:

```bash
# Test 1
node test-oauth-config.js

# Test 2
curl http://localhost:3001/api/health

# Test 3
node -e "console.log('FACEBOOK_CLIENT_ID=', process.env.FACEBOOK_CLIENT_ID)"
```

These will show exactly which step is failing.

---

## 🎯 Next: Connecting Your First Account

Once OAuth is working, the flow is:

1. Click "Connect Facebook Account"
2. Redirected to Facebook login
3. You approve permissions
4. Redirected back to your app
5. Your Facebook page is now connected
6. You can create and schedule posts to that page

---

**Your App ID**: 1316024367136752  
**Redirect URL**: http://localhost:3001/api/social/oauth/callback/facebook  
**Dev Server Port**: 3001  
**Timestamp**: March 24, 2026
