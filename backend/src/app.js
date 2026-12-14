const express = require('express');
const cors = require('cors');
const { createScan, getScanStatus, getPastScans } = require('./controllers/scanController');
const { enhanceIssue } = require('./controllers/aiController');

const app = express();

const allowedOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map(o => o.trim()).filter(Boolean)
  : null;

// Middleware
app.use(cors({
  origin: allowedOrigins && allowedOrigins.length > 0 ? allowedOrigins : '*',
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json());

// REST Router mappings
app.post('/api/scans', createScan);
app.get('/api/scans', getPastScans);
app.get('/api/scans/:id', getScanStatus);
app.post('/api/scans/:id/enhance', enhanceIssue);

// Base health status check
app.get('/health', (req, res) => {
  const { getDbStatus } = require('./config/db');
  const { getRedisStatus } = require('./config/redis');
  
  res.json({
    status: 'online',
    timestamp: new Date(),
    services: {
      mongodb: getDbStatus() ? 'connected' : 'fallback_mode',
      redis: getRedisStatus() ? 'connected' : 'fallback_mode'
    }
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Endpoint not found.' });
});

module.exports = app;
