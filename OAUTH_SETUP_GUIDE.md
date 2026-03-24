# OAuth Setup Guide - Fix "Invalid App ID" Error

## Problem
When trying to connect a social platform account, you receive an error like:
```
https://www.facebook.com/v23.0/dialog/oauth?client_id=replace_with_facebook_client_id...
showing invalid app id
```

This happens because the required OAuth credentials (Client ID and Client Secret) are not configured in your environment variables.

## Solution

### Step 1: Copy the Environment Template
```bash
# Copy the example file to your local environment
cp .env.example .env.local
```

### Step 2: Get OAuth Credentials for Each Platform

#### Facebook / Instagram
1. Go to [Facebook Developers Console](https://developers.facebook.com/apps)
2. Create a new app or select an existing one
3. Go to **Settings → Basic** and copy:
   - App ID → Set as `FACEBOOK_CLIENT_ID`
   - App Secret → Set as `FACEBOOK_CLIENT_SECRET`
4. Add **Graph API** product if not already added
5. Configure these permissions:
   - `pages_manage_posts` - Post to pages
   - `pages_read_engagement` - Read page insights
   - `pages_show_list` - List pages
   - `business_management` - Manage account

**In `.env.local`:**
```env
FACEBOOK_CLIENT_ID=YOUR_APP_ID_HERE
FACEBOOK_CLIENT_SECRET=YOUR_APP_SECRET_HERE

# Instagram uses the same app (configure in the same Facebook app)
INSTAGRAM_CLIENT_ID=YOUR_APP_ID_HERE
INSTAGRAM_CLIENT_SECRET=YOUR_APP_SECRET_HERE
```

#### LinkedIn
1. Go to [LinkedIn Developer Portal](https://www.linkedin.com/developers/apps)
2. Create a new app
3. Go to **Auth** tab and copy:
   - Client ID → Set as `LINKEDIN_CLIENT_ID`
   - Client Secret → Set as `LINKEDIN_CLIENT_SECRET`
4. Authorized redirect URLs should include:
   - `http://localhost:3001/api/social/oauth/callback/linkedin` (development)
   - `https://your-domain.com/api/social/oauth/callback/linkedin` (production)
5. Request access to these scopes via the app review:
   - `openid profile email`
   - `w_member_social`
   - `rw_organization_admin`

**In `.env.local`:**
```env
LINKEDIN_CLIENT_ID=YOUR_CLIENT_ID_HERE
LINKEDIN_CLIENT_SECRET=YOUR_CLIENT_SECRET_HERE
```

#### X / Twitter
1. Go to [Twitter Developer Portal](https://developer.twitter.com/en/portal/dashboard)
2. Create an app (API v2)
3. Go to **Keys and tokens** → OAuth 2.0 and copy:
   - Client ID → Set as `X_CLIENT_ID`
   - Client Secret → Set as `X_CLIENT_SECRET`
4. Set **App Settings** → Authentication Settings:
   - Enable OAuth 2.0
   - Enable Authorization Code flow with PKCE
   - Set Authorized redirect URIs:
     - `http://localhost:3001/api/social/oauth/callback/x` (development)
     - `https://your-domain.com/api/social/oauth/callback/x` (production)
5. Request these scopes:
   - `tweet.read`
   - `tweet.write`
   - `users.read`
   - `offline.access`

**In `.env.local`:**
```env
X_CLIENT_ID=YOUR_CLIENT_ID_HERE
X_CLIENT_SECRET=YOUR_CLIENT_SECRET_HERE
```

#### TikTok
1. Go to [TikTok Developer Portal](https://developers.tiktok.com/app)
2. Create a new app
3. Go to **Development** tab and copy:
   - Client Key → Set as `TIKTOK_CLIENT_KEY`
   - Client Secret → Set as `TIKTOK_CLIENT_SECRET`
4. Set **Redirect URI** to:
   - `http://localhost:3001/api/social/oauth/callback/tiktok` (development)
   - `https://your-domain.com/api/social/oauth/callback/tiktok` (production)
5. Request these scopes:
   - `user.info.basic`
   - `video.publish`
   - `video.upload`
   - `video.list`

**In `.env.local`:**
```env
TIKTOK_CLIENT_KEY=YOUR_CLIENT_KEY_HERE
TIKTOK_CLIENT_SECRET=YOUR_CLIENT_SECRET_HERE
```

#### YouTube / Google
1. Go to [Google Cloud Console](https://console.cloud.google.com)
2. Create a new project
3. Enable these APIs:
   - YouTube Data API v3
   - YouTube Analytics API
4. Create OAuth 2.0 credentials (Desktop app type)
5. Copy:
   - Client ID → Set as `YOUTUBE_CLIENT_ID`
   - Client Secret → Set as `YOUTUBE_CLIENT_SECRET`
6. Add authorized redirect URI:
   - `http://localhost:3001/api/social/oauth/callback/youtube` (development)
   - `https://your-domain.com/api/social/oauth/callback/youtube` (production)
7. Request these scopes (in OAuth consent screen):
   - `https://www.googleapis.com/auth/youtube.readonly`
   - `https://www.googleapis.com/auth/youtube.upload`
   - `https://www.googleapis.com/auth/yt-analytics.readonly`

**In `.env.local`:**
```env
YOUTUBE_CLIENT_ID=YOUR_CLIENT_ID_HERE
YOUTUBE_CLIENT_SECRET=YOUR_CLIENT_SECRET_HERE
```

### Step 3: Configure Token Encryption Key
The app encrypts OAuth tokens before storing them in DynamoDB for security.

```bash
# Generate a random 32-byte base64 key
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Copy the output and set in `.env.local`:
```env
ENCRYPTION_SECRET_KEY=YOUR_GENERATED_KEY_HERE
```

### Step 4: Verify Configuration
Check if all OAuth credentials are properly configured:

```bash
# Start the server
npm run dev

# In another terminal, check the health endpoint
curl http://localhost:3000/api/health
```

You should see:
```json
{
  "ok": true,
  "now": "2026-03-24T...",
  "oauth": {
    "platforms": {
      "facebook": { "configured": true, "envVar": "FACEBOOK_CLIENT_ID" },
      "instagram": { "configured": true, "envVar": "INSTAGRAM_CLIENT_ID" },
      ... etc ...
    },
    "allConfigured": true
  }
}
```

If any platform shows `"configured": false`, that platform's credentials are still missing or using placeholder values.

### Step 5: Test OAuth Connection
1. Open your app dashboard
2. Click "Connect Account" for the platform
3. Click the platform button to start OAuth flow
4. You should be redirected to the provider's login page
5. Approve the permissions
6. You should be redirected back and see success message

## Troubleshooting

### Error: "Missing required OAuth credential: FACEBOOK_CLIENT_ID"
- **Problem**: `FACEBOOK_CLIENT_ID` is not set in `.env.local`
- **Solution**: Follow Step 2 (Facebook section) to get the Client ID and add it to `.env.local`
- **Note**: Changes to `.env.local` require restarting `npm run dev`

### Error: "Invalid app id" on provider login page
- **Problem**: The Client ID value is wrong or a placeholder
- **Solution**: Check `.env.local` - the value should NOT contain "replace_with"
- Check you copied the correct value from the provider's console
- Verify the app ID matches what's in the provider's settings

### Error: "Redirect URI mismatch"
- **Problem**: The OAuth callback URL doesn't match provider's configuration
- **Solution**: 
  - Go back to the provider's app settings
  - Add the callback URL: `http://localhost:3001/api/social/oauth/callback/{platform}`
  - Or for production, use your actual domain name instead of localhost

### Error: "Insufficient permissions" or "Invalid scope"
- **Problem**: The app doesn't have the right permissions configured
- **Solution**: Go to the provider's app settings and:
  - Check that all required scopes are listed in app configuration
  - Some providers require app review to approve new scopes
  - Submit for review if needed

### Platform connection works but posts fail
- **Problem**: OAuth connection succeeds but publishing fails
- **Solution**: 
  - Ensure the connected account has permission to post (must be page admin for Facebook, channel owner for YouTube, etc.)
  - Check that the token hasn't expired (refresh will happen automatically)
  - Check application logs for detailed error messages

## Security Notes

1. **Never commit `.env.local`** - it contains secrets. Add to `.gitignore`:
   ```
   .env.local
   .env.*.local
   ```

2. **Use strong values** for `ENCRYPTION_SECRET_KEY` - generate with `crypto.randomBytes(32)`

3. **Rotate secrets regularly** - update in provider console and `.env.local`

4. **For production deployment**:
   - Use AWS Secrets Manager or similar to store credentials
   - Never hardcode secrets in code
   - Use environment variables provided by your deployment platform
   - Set proper callback URLs for your production domain

## Next Steps

Once all platforms are configured:
1. Run `npm run dev` to start development server
2. Test OAuth connections in the dashboard
3. Create and schedule test posts to each platform
4. Monitor application logs for any errors

For more details, see [SOCIAL_SCHEDULER_IMPLEMENTATION.md](./SOCIAL_SCHEDULER_IMPLEMENTATION.md) section 18.11.1.
