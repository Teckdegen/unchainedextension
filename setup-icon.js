// Script to set up extension icon
// Usage: node setup-icon.js <image-path-or-url>

const fs = require('fs');
const path = require('path');
const https = require('https');
const http = require('http');

const iconPath = path.join(__dirname, 'icon.png');

async function downloadImage(url) {
  return new Promise((resolve, reject) => {
    const protocol = url.startsWith('https') ? https : http;
    const file = fs.createWriteStream(iconPath);
    
    protocol.get(url, (response) => {
      if (response.statusCode !== 200) {
        reject(new Error(`Failed to download: ${response.statusCode}`));
        return;
      }
      response.pipe(file);
      file.on('finish', () => {
        file.close();
        console.log('✅ Icon downloaded successfully!');
        resolve();
      });
    }).on('error', (err) => {
      fs.unlink(iconPath, () => {});
      reject(err);
    });
  });
}

async function copyImage(sourcePath) {
  return new Promise((resolve, reject) => {
    fs.copyFile(sourcePath, iconPath, (err) => {
      if (err) {
        reject(err);
      } else {
        console.log('✅ Icon copied successfully!');
        resolve();
      }
    });
  });
}

async function setupIcon(input) {
  try {
    if (!input) {
      console.log('ℹ️  No image provided. Using default logo.png from public folder.');
      const defaultLogo = path.join(__dirname, '..', 'public', 'logo.png');
      if (fs.existsSync(defaultLogo)) {
        await copyImage(defaultLogo);
        return;
      } else {
        console.error('❌ No image provided and default logo not found.');
        return;
      }
    }

    // Check if it's a URL
    if (input.startsWith('http://') || input.startsWith('https://')) {
      console.log(`📥 Downloading icon from: ${input}`);
      await downloadImage(input);
    } else {
      // It's a file path
      const sourcePath = path.isAbsolute(input) ? input : path.join(process.cwd(), input);
      if (!fs.existsSync(sourcePath)) {
        console.error(`❌ File not found: ${sourcePath}`);
        return;
      }
      console.log(`📋 Copying icon from: ${sourcePath}`);
      await copyImage(sourcePath);
    }

    console.log(`\n✅ Extension icon set up at: ${iconPath}`);
    console.log('🔄 Please reload the extension in Chrome/Edge to see the new icon.');
  } catch (error) {
    console.error('❌ Error setting up icon:', error.message);
  }
}

// Get input from command line argument
const input = process.argv[2];
setupIcon(input);


