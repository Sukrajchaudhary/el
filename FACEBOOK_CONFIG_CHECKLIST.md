# Facebook OAuth Configuration Checklist

Your App ID: `1316024367136752`

## ✅ Complete Configuration Steps (In Order)

### Step 1: Add App Domains
**Location**: App Settings → Basic (currently shown in your screenshot)

Below "Display name", find **App Domains** field:
```
Add: localhost
```

For production later, also add your real domain.

---

### Step 2: Configure Facebook Login Product

1. On the left sidebar, look for **Products**
2. Click **Add Product** (or search if already added)
3. Search for and add **"Facebook Login"**
4. Once added, you'll see it in Products list

---

### Step 3: Configure OAuth Redirect URIs

**Location**: Products → Facebook Login → Settings

Find **"Valid OAuth Redirect URIs"** field and add:
```
http://localhost:3001/api/social/oauth/callback/facebook
```

This tells Facebook: "When user approves, redirect back to this URL"

---

### Step 4: Request Required Permissions

**Location**: App Roles → Manage Roles (or Settings → Permissions)

Make sure your app has these permissions approved:
- ✅ `pages_manage_posts` (post to pages)
- ✅ `pages_read_engagement` (read page insights) 
- ✅ `pages_show_list` (list pages)
- ✅ `business_management` (manage business accounts)

**Note**: If you just created the app, Facebook may require app review for some permissions. You can test in Development mode first.

---

### Step 5: Copy Your Credentials

**Your App ID** (from screenshot): `1316024367136752`

**Your App Secret**:
1. Still in Basic settings
2. Find "App secret" field with dots: `●●●●●●●●`
3. Click **"Show"** button
4. Copy the revealed value

---

### Step 6: Set Environment Variables

Open `.env.local` in your project root and set:

```env
FACEBOOK_CLIENT_ID=1316024367136752
FACEBOOK_CLIENT_SECRET=<paste_your_app_secret_here>
```

**Save the file** (Ctrl+S)

---

### Step 7: Verify Configuration

Restart your dev server:
```bash
npm run dev
```

Test your config:
```bash
node test-oauth-config.js
```

Expected output:
```
✅ facebook - FACEBOOK_CLIENT_ID
```

---

### Step 8: Test OAuth Connection

1. Open your app dashboard (http://localhost:3001)
2. Click "Connect Account" → "Facebook"
3. You should be redirected to **Facebook login page** (not error page)
4. After login and approval, you'll be redirected back to your app

---

## ❌ If Still Getting "Invalid App ID"

**Possible causes:**

1. **App Domain not added**
   - Fix: Add `localhost` to App Domains in settings

2. **Redirect URI not configured**
   - Fix: Add `http://localhost:3001/api/social/oauth/callback/facebook` to Valid OAuth Redirect URIs in Facebook Login settings

3. **App Secret wrong**
   - Fix: Verify you copied the entire secret correctly

4. **Environment variable not set**
   - Test with: `node -e "console.log(process.env.FACEBOOK_CLIENT_ID)"`
   - Should show: `1316024367136752`

5. **Port is different**
   - If dev server runs on different port (e.g., 3000), update both:
     - Redirect URI in Facebook settings
     - Environment variables in `.env.local`

---

## 📋 Configuration Checklist (Verify Each)

- [ ] App Domains includes `localhost`
- [ ] Facebook Login product is added to app
- [ ] Valid OAuth Redirect URIs includes `http://localhost:3001/api/social/oauth/callback/facebook`
- [ ] Required permissions are requested
- [ ] `FACEBOOK_CLIENT_ID` set to `1316024367136752` in `.env.local`
- [ ] `FACEBOOK_CLIENT_SECRET` set to your actual app secret in `.env.local`
- [ ] Dev server restarted after changing `.env.local`
- [ ] `node test-oauth-config.js` shows `✅ facebook`

---

## 🔒 Security Notes

- Never commit `.env.local` to Git
- Keep App Secret private - don't share in messages/screenshots
- For production, use AWS Secrets Manager or similar

---

## 🆘 Still Having Issues?

Run this diagnostic:
```bash
node -e "
const config = require('./src/lib/social/platforms.ts');
console.log('Facebook config check:');
console.log('Client ID env var:', process.env.FACEBOOK_CLIENT_ID);
console.log('Client Secret set?', !!process.env.FACEBOOK_CLIENT_SECRET);
"
```

Or check the health endpoint:
```bash
curl http://localhost:3001/api/health
```

Look for: `"facebook": { "configured": true }`
