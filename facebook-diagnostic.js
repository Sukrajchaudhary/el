#!/usr/bin/env node

/**
 * Facebook OAuth Diagnostic Tool
 * 
 * This script checks if your Facebook OAuth configuration is correct.
 * Run with: node facebook-diagnostic.js
 * 
 * It will tell you exactly what's wrong if configuration is incomplete.
 */

const fs = require('fs');
const path = require('path');

console.log('\n' + '═'.repeat(70));
console.log('FACEBOOK OAUTH DIAGNOSTIC TOOL');
console.log('═'.repeat(70) + '\n');

const results = {
  envLocalExists: false,
  clientIdSet: false,
  clientIdCorrect: false,
  clientSecretSet: false,
  envLoaded: false,
  issues: [],
};

// Check 1: .env.local file exists
console.log('🔍 Checking environment file...');
const envLocalPath = path.join(process.cwd(), '.env.local');
if (fs.existsSync(envLocalPath)) {
  console.log('  ✅ .env.local exists');
  results.envLocalExists = true;
  
  const content = fs.readFileSync(envLocalPath, 'utf-8');
  
  // Check for FACEBOOK_CLIENT_ID
  const clientIdMatch = content.match(/FACEBOOK_CLIENT_ID=(.+)/);
  if (clientIdMatch) {
    const value = clientIdMatch[1].trim();
    if (value && !value.includes('replace_with')) {
      console.log(`  ✅ FACEBOOK_CLIENT_ID is set: ${value.substring(0, 10)}...`);
      results.clientIdSet = true;
      
      if (value === '1316024367136752') {
        console.log('  ✅ FACEBOOK_CLIENT_ID matches your App ID');
        results.clientIdCorrect = true;
      } else if (value.match(/^\d+$/) && value.length > 10) {
        console.log(`  ⚠️  FACEBOOK_CLIENT_ID is a number but different from App ID`);
        console.log(`     Your App ID should be: 1316024367136752`);
        console.log(`     Currently set to: ${value}`);
        results.issues.push('FACEBOOK_CLIENT_ID does not match documented App ID');
      }
    } else {
      console.log('  ❌ FACEBOOK_CLIENT_ID is not set or still has placeholder');
      results.issues.push('FACEBOOK_CLIENT_ID missing or placeholder value');
    }
  } else {
    console.log('  ❌ FACEBOOK_CLIENT_ID not found in .env.local');
    results.issues.push('FACEBOOK_CLIENT_ID not in .env.local');
  }
  
  // Check for FACEBOOK_CLIENT_SECRET
  const clientSecretMatch = content.match(/FACEBOOK_CLIENT_SECRET=(.+)/);
  if (clientSecretMatch) {
    const value = clientSecretMatch[1].trim();
    if (value && !value.includes('replace_with')) {
      console.log(`  ✅ FACEBOOK_CLIENT_SECRET is set: ${value.substring(0, 10)}...`);
      results.clientSecretSet = true;
    } else {
      console.log('  ❌ FACEBOOK_CLIENT_SECRET is not set or has placeholder');
      results.issues.push('FACEBOOK_CLIENT_SECRET missing or placeholder');
    }
  } else {
    console.log('  ❌ FACEBOOK_CLIENT_SECRET not found in .env.local');
    results.issues.push('FACEBOOK_CLIENT_SECRET not in .env.local');
  }
} else {
  console.log('  ❌ .env.local file not found');
  console.log('     Solution: Create .env.local with your credentials');
  results.issues.push('.env.local file does not exist');
}

// Check 2: Environment variables loaded
console.log('\n🔍 Checking loaded environment variables...');
if (process.env.FACEBOOK_CLIENT_ID) {
  console.log(`  ✅ FACEBOOK_CLIENT_ID loaded: ${process.env.FACEBOOK_CLIENT_ID.substring(0, 10)}...`);
  results.envLoaded = true;
  
  if (process.env.FACEBOOK_CLIENT_ID === '1316024367136752') {
    console.log('  ✅ Loaded value matches your App ID');
  }
} else {
  console.log('  ❌ FACEBOOK_CLIENT_ID not loaded in current process');
  console.log('     Hint: You may need to restart your terminal/dev server');
  results.issues.push('Environment variables not loaded (may need server restart)');
}

if (process.env.FACEBOOK_CLIENT_SECRET) {
  console.log(`  ✅ FACEBOOK_CLIENT_SECRET loaded: ${process.env.FACEBOOK_CLIENT_SECRET.substring(0, 10)}...`);
} else {
  console.log('  ❌ FACEBOOK_CLIENT_SECRET not loaded');
  console.log('     Hint: You may need to restart your terminal/dev server');
  results.issues.push('FACEBOOK_CLIENT_SECRET not loaded');
}

// Check 3: Try to validate using the app's validation function
console.log('\n🔍 Checking app validation...');
try {
  const validateConfig = require('./src/lib/social/validate-config.ts');
  if (validateConfig.validateOAuthConfig) {
    const validation = validateConfig.validateOAuthConfig();
    
    const facebookMissing = validation.missing.filter((m) => m.includes('FACEBOOK'));
    if (facebookMissing.length === 0) {
      console.log('  ✅ App validation: Facebook credentials valid');
    } else {
      console.log('  ❌ App validation found issues:');
      facebookMissing.forEach((issue) => {
        console.log(`     - ${issue}`);
        results.issues.push(issue);
      });
    }
  }
} catch (e) {
  console.log('  ⓘ Skipped (app validation module not loaded)');
}

// Summary
console.log('\n' + '═'.repeat(70));
console.log('DIAGNOSTIC SUMMARY');
console.log('═'.repeat(70) + '\n');

if (results.issues.length === 0) {
  console.log('✅ ALL CHECKS PASSED - Facebook OAuth configuration appears correct\n');
  console.log('Next steps:');
  console.log('  1. Make sure your dev server is running (npm run dev)');
  console.log('  2. Open your app dashboard');
  console.log('  3. Click "Connect Facebook Account"');
  console.log('  4. You should be redirected to Facebook login\n');
} else {
  console.log('❌ CONFIGURATION ISSUES FOUND:\n');
  results.issues.forEach((issue, i) => {
    console.log(`  ${i + 1}. ${issue}`);
  });
  
  console.log('\nTo fix:');
  console.log('  1. Open .env.local in your project root');
  console.log('  2. Set FACEBOOK_CLIENT_ID=1316024367136752');
  console.log('  3. Set FACEBOOK_CLIENT_SECRET=<your_app_secret_from_facebook_console>');
  console.log('  4. Save the file');
  console.log('  5. Restart your dev server: npm run dev');
  console.log('  6. Run this script again: node facebook-diagnostic.js\n');
}

console.log('═'.repeat(70) + '\n');

// Exit with appropriate code
process.exit(results.issues.length === 0 ? 0 : 1);
