'use strict';
require('dotenv').config();
const path = require('path');
const http = require('http');
const express = require('express');
const helmet = require('helmet');
const compression = require('compression');
const cors = require('cors');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const { WebSocketServer } = require('ws');

const { initDb } = require('./db');
const authRoutes = require('./routes/auth');
const apiRoutes = require('./routes/api');
const { startMetricsPump } = require('./agent/metricsPump');
const { ensureAdmin } = require('./services/users');

const app = express();
const port = Number(process.env.PORT || 4595);
const host = process.env.HOST || '0.0.0.0';

initDb();
ensureAdmin();

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, '..', 'views'));
app.use(helmet({ contentSecurityPolicy: false }));
app.use(compression());
app.use(cors({ origin: true, credentials: true }));
app.use(morgan('dev'));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use('/public', express.static(path.join(__dirname, '..', 'public')));
app.use('/api/auth', rateLimit({ windowMs: 60_000, max: 30 }), authRoutes);
app.use('/api', rateLimit({ windowMs: 60_000, max: 300 }), apiRoutes);

app.get('/', (req, res) => {
  res.render('landing', {
    brand: process.env.APP_NAME || 'ArborFailCommand',
    panel: process.env.PANEL_NAME || 'Fail2Ban Management Panel',
    tagline: "Complete Fail2Ban Management Panel that runs against live hardware \u2014 agent, metrics, services, security, and hosting ops in one console.",
  });
});

app.get('/app', (req, res) => {
  res.render('app', {
    brand: process.env.APP_NAME || 'ArborFailCommand',
    panel: process.env.PANEL_NAME || 'Fail2Ban Management Panel',
    primaryModules: ["overview", "firewall", "fail2ban", "ssl", "security", "malware", "whitelist", "audit"],
    colors: {"primary": "#0F172A", "accent": "#38BDF8", "ink": "#020617", "mist": "#F8FAFC", "signal": "#22C55E"},
  });
});

app.get('/health', (_req, res) => res.json({ ok: true, panel: process.env.PANEL_NAME || 'Fail2Ban Management Panel' }));

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws/metrics' });
startMetricsPump(wss);

server.listen(port, host, () => {
  console.log(`[${process.env.APP_NAME || 'ArborFailCommand'}] live panel on http://${host}:${port}`);
});
