// server.js
const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

app.get('/', (req, res) => res.send('Audio Relay Server Running OK'));

// Create HTTP server and WebSocket server
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

// Maps
const devices = new Map();
const dashboards = new Map();
const listeners = new Map();

wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.on('pong', () => ws.isAlive = true);

  ws.on('message', (message) => {

    if (typeof message === 'string') {

      if (message.startsWith('HELLO:')) {
        const deviceId = message.split(':')[1];
        devices.set(deviceId, ws);
        ws._deviceId = deviceId;
        console.log('Android connected:', deviceId);
        ws.send(`WELCOME:${deviceId}`);
      }

      else if (message.startsWith('DASH:')) {
        const dashId = "dashboard";
        dashboards.set(dashId, ws);
        ws._dashId = dashId;
        console.log('Dashboard connected');
        ws.send(`WELCOME_DASH`);
      }

      else if (message.startsWith('START:')) {
        const deviceId = message.split(':')[1];
        const deviceWs = devices.get(deviceId);

        if (deviceWs && deviceWs.readyState === WebSocket.OPEN) {
          if (!listeners.has(deviceId)) listeners.set(deviceId, new Set());
          listeners.get(deviceId).add(ws);
          deviceWs.send(`START:${deviceId}`);
          console.log("Start streaming:", deviceId);
        }
      }

      else if (message.startsWith('STOP:')) {
        const deviceId = message.split(':')[1];
        const deviceWs = devices.get(deviceId);

        if (listeners.has(deviceId)) listeners.get(deviceId).delete(ws);

        if (deviceWs && deviceWs.readyState === WebSocket.OPEN) {
          deviceWs.send(`STOP:${deviceId}`);
        }
        console.log("Stopped streaming:", deviceId);
      }

    } else {
      // Binary audio data
      const deviceId = ws._deviceId;
      if (!deviceId) return;

      const set = listeners.get(deviceId);
      if (!set) return;

      for (const dashboard of set) {
        if (dashboard.readyState === WebSocket.OPEN) {
          dashboard.send(message);
        }
      }
    }
  });

  ws.on('close', () => {
    if (ws._deviceId) {
      devices.delete(ws._deviceId);
      listeners.delete(ws._deviceId);
      console.log('Android disconnected:', ws._deviceId);
    }
    if (ws._dashId) {
      dashboards.delete(ws._dashId);
      for (const [deviceId, set] of listeners.entries()) {
        set.delete(ws);
      }
      console.log('Dashboard disconnected');
    }
  });

  ws.on('error', (err) => console.error('WS ERROR', err));
});

// Heartbeat to keep clients alive
setInterval(() => {
  wss.clients.forEach(ws => {
    if (!ws.isAlive) return ws.terminate();
    ws.isAlive = false;
    ws.ping();
  });
}, 30000);

// Start server
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Server running on port ${PORT}`));
