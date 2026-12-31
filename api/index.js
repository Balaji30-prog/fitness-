'use strict';

const { handleRequest, ensureDatabase } = require('../server/server');

module.exports = async function handler(req, res) {
  try {
    const url = new URL(req.url || '/', 'http://localhost');
    const route = url.searchParams.get('__route');
    if (route !== null) {
      if (!/^[a-zA-Z0-9/_-]+$/.test(route)) {
        res.statusCode = 404;
        res.end();
        return;
      }
      url.searchParams.delete('__route');
      req.url = '/api/' + route + (url.searchParams.size ? '?' + url.searchParams.toString() : '');
    }
    await ensureDatabase();
    await handleRequest(req, res);
  } catch {
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify({ error: 'Cloud database unavailable.' }));
  }
};
