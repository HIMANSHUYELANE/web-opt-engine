const { join } = require('path');

/**
 * Store Puppeteer's Chromium cache inside the project directory
 * so Render preserves the downloaded browser between build and runtime.
 * @type {import('puppeteer').Configuration}
 */
module.exports = {
  cacheDirectory: join(__dirname, '.cache', 'puppeteer'),
};
