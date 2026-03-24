#!/usr/bin/env node

/**
 * Test script to verify OAuth credential validation works correctly
 * Run with: node test-oauth-config.js
 */

const path = require('path');
const fs = require('fs');

console.log('🔍 OAuth Configuration Validation Test\n');
console.log('=' .repeat(60));

// Simulate environment check
const platforms = [
  { name: 'facebook', envVar: 'FACEBOOK_CLIENT_ID', envSecret: 'FACEBOOK_CLIENT_SECRET' },
  { name: 'instagram', envVar: 'INSTAGRAM_CLIENT_ID', envSecret: 'INSTAGRAM_CLIENT_SECRET' },
  { name: 'linkedin', envVar: 'LINKEDIN_CLIENT_ID', envSecret: 'LINKEDIN_CLIENT_SECRET' },
  { name: 'x', envVar: 'X_CLIENT_ID', envSecret: 'X_CLIENT_SECRET' },
  { name: 'tiktok', envVar: 'TIKTOK_CLIENT_KEY', envSecret: 'TIKTOK_CLIENT_SECRET' },
  { name: 'youtube', envVar: 'YOUTUBE_CLIENT_ID', envSecret: 'YOUTUBE_CLIENT_SECRET' },
];

console.log('\n📋 Checking environment variables:\n');

let configuredCount = 0;
let missingCount = 0;

platforms.forEach((platform) => {
  const clientId = process.env[platform.envVar];
  const clientSecret = process.env[platform.envSecret];
  
  const idConfigured = clientId && !clientId.includes('replace_with');
  const secretConfigured = clientSecret && !clientSecret.includes('replace_with');
  
  const status = idConfigured && secretConfigured ? '✅' : '❌';
  
  if (idConfigured && secretConfigured) {
    configuredCount++;
  } else {
    missingCount++;
  }
  
  console.log(`${status} ${platform.name.padEnd(12)} - ${platform.envVar.padEnd(25)}`);
  if (!idConfigured) {
    console.log(`   └─ Missing: ${platform.envVar}`);
  }
  if (!secretConfigured) {
    console.log(`   └─ Missing: ${platform.envSecret}`);
  }
});

console.log('\n' + '='.repeat(60));
console.log(`\n📊 Summary: ${configuredCount}/${platforms.length} platforms configured\n`);

if (configuredCount === 0) {
  console.log('⚠️  No OAuth credentials configured yet.');
  console.log('\n📖 Setup Instructions:');
  console.log('   1. Copy .env.example to .env.local');
  console.log('   2. Get credentials from provider portals (see OAUTH_SETUP_GUIDE.md)');
  console.log('   3. Replace placeholder values in .env.local');
  console.log('   4. Restart: npm run dev\n');
} else if (configuredCount === platforms.length) {
  console.log('✨ All platforms are configured! Ready to use.\n');
} else {
  console.log(`⚠️  ${platforms.length - configuredCount} platforms still need configuration.\n`);
}

// Check if .env.local exists
const envLocalPath = path.join(__dirname, '.env.local');
const envExamplePath = path.join(__dirname, '.env.example');

console.log('📁 File Status:');
console.log(`   ${fs.existsSync(envLocalPath) ? '✅' : '❌'} .env.local ${fs.existsSync(envLocalPath) ? '(found)' : '(not found - run: cp .env.example .env.local)'}`);
console.log(`   ${fs.existsSync(envExamplePath) ? '✅' : '❌'} .env.example ${fs.existsSync(envExamplePath) ? '(found)' : '(not found)'}\n`);

process.exit(configuredCount === platforms.length ? 0 : 1);
