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
  } catch (error) {
    // Log only the error type and code. Connection strings may contain secrets.
    console.error('[API initialization failed]', {
      name: error?.name || 'Error',
      code: typeof error?.code === 'number' ? error.code : undefined,
      serverErrors: Array.from(error?.reason?.servers?.values?.() || [], server => ({
        name: server.error?.name || 'none',
        code: typeof server.error?.code === 'number' ? server.error.code : undefined,
        category: /timed? ?out|timeout/i.test(server.error?.message || '') ? 'timeout' :
          /certificate|TLS|SSL/i.test(server.error?.message || '') ? 'tls' :
          /authentication|auth failed/i.test(server.error?.message || '') ? 'authentication' :
          /ECONNREFUSED|ENOTFOUND|EHOSTUNREACH/i.test(server.error?.message || '') ? 'network' : 'other'
      }))
    });
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify({ error: 'Cloud database unavailable.' }));
  }
};
