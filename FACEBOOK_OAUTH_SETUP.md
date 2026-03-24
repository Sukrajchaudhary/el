# Facebook Login Product Configuration Guide

**Your App ID**: 1316024367136752

## Step-by-Step with Screenshots Description

### Setup 1: Add Facebook Login Product to Your App

**Path**: Left sidebar → Products → Add Product

Search for: **"Facebook Login"**

Once added, you'll see **"Facebook Login"** appear in your Products list.

---

### Setup 2: Configure Facebook Login Settings

**Path**: Products → Facebook Login → Settings

You should see a form with these fields:

#### A. Valid OAuth Redirect URIs
```
Add this exact URL (for development):
http://localhost:3001/api/social/oauth/callback/facebook
```

**Why this URL?**
- `localhost:3001` = your local dev server
- `/api/social/oauth/callback/facebook` = where Facebook redirects AFTER user approves

---

### Setup 3: Basic Settings (App Domains)

**Path**: Settings → Basic (current screenshot location)

**App Domains field** (near top):
```
Add: localhost
```

This tells Facebook your app runs on localhost during development.

For production, you would change this to your actual domain (e.g., `yourdomain.com`).

---

## Your `.env.local` Configuration

Once you have Facebook Login configured, set these in your `.env.local`:

```env
# From your app's Basic settings
FACEBOOK_CLIENT_ID=1316024367136752
FACEBOOK_CLIENT_SECRET=<click Show to see your app secret>

# Optional - helps with local testing
NEXT_PUBLIC_APP_BASE_URL=http://localhost:3001
```

---

## Configuration Validation

After configuring, verify everything is set correctly:

**1. Check environment variables loaded:**
```bash
node -e "console.log('Client ID:', process.env.FACEBOOK_CLIENT_ID)"
```

Should output: `Client ID: 1316024367136752`

**2. Check configuration status:**
```bash
node test-oauth-config.js
```

Should show: `✅ facebook - FACEBOOK_CLIENT_ID`

**3. Check health endpoint:**
```bash
# In another terminal (with dev server running)
curl http://localhost:3001/api/health
```

Should include:
```json
{
  "oauth": {
    "platforms": {
      "facebook": { "configured": true, "envVar": "FACEBOOK_CLIENT_ID" }
    },
    "allConfigured": false  // false because other platforms not configured
  }
}
```

---

## Testing OAuth Connection

Once environment variables are set and dev server is running:

1. Open your app: `http://localhost:3001`
2. Click "Connect Account" → "Facebook"
3. Should redirect to **Facebook OAuth login page** (not error page)
4. You'll see a permissions dialog asking for:
   - List your Facebook Pages
   - Post to your pages
   - Read insights from your pages
5. Click "Continue as [Your Name]"
6. Click "OK" or "Authorize"
7. You'll be redirected back to your app with success message

---

## Common Issues & Fixes

### Issue: "Invalid Client ID" or "App not set up"

**Cause 1**: App Domains not configured
- **Fix**: Add `localhost` to App Domains in Basic settings

**Cause 2**: OAuth Redirect URI not configured  
- **Fix**: Add `http://localhost:3001/api/social/oauth/callback/facebook` to Valid OAuth Redirect URIs

**Cause 3**: Development vs Live mode
- Make sure toggle is set to **Development** (your screenshot shows this correctly)
- In Development mode, only admins/developers of the app can authenticate

**Cause 4**: Environment variable not loaded
- **Fix**: Verify FACEBOOK_CLIENT_ID is in `.env.local` (not `.env`)
- Restart dev server: `npm run dev`

---

## Configuration Checklist

Review this before testing:

- [ ] App ID: `1316024367136752` (from your screenshot)
- [ ] App Secret: Retrieved and added to `.env.local`
- [ ] App Domains field has: `localhost`
- [ ] Facebook Login product is added to app
- [ ] Valid OAuth Redirect URIs includes: `http://localhost:3001/api/social/oauth/callback/facebook`
- [ ] App is in Development mode (toggle on left)
- [ ] `.env.local` does NOT have `replace_with` placeholders
- [ ] Dev server restarted after `.env.local` changes

---

## Advanced: Understanding the OAuth Flow

When you click "Connect Facebook":

1. **Step 1**: App redirects to Facebook with your Client ID
   ```
   https://www.facebook.com/v23.0/dialog/oauth?client_id=1316024367136752&redirect_uri=http://localhost:3001/api/social/oauth/callback/facebook&scope=pages_manage_posts...
   ```

2. **Step 2**: User logs in and approves permissions

3. **Step 3**: Facebook redirects back to your app with temporary authorization code
   ```
   http://localhost:3001/api/social/oauth/callback/facebook?code=ABC123...&state=XYZ...
   ```

4. **Step 4**: Your backend exchanges code for access token (using Client Secret)

5. **Step 5**: Your app stores the access token securely (encrypted in database)

6. **Step 6**: Future API calls use the access token to post/read from Facebook

---

## Support

If you're still seeing "Invalid Client ID" after following these steps, provide:

1. Full error message
2. Output of: `node test-oauth-config.js`
3. Output of: `curl http://localhost:3001/api/health`

This will help diagnose exactly which configuration is missing.
