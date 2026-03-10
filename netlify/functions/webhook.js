'use strict';
const serverless = require('serverless-http');
const app = require('../../src/server');

const handler = serverless(app);

exports.handler = async (event, context) => {
    context.callbackWaitsForEmptyEventLoop = false;

    console.log(`[Netlify] ${event.httpMethod} ${event.path}`);

    try {
        if (app.connectToDB) {
            await app.connectToDB();
        }
    } catch (err) {
        console.error('[Netlify] DB connection failed:', err.message);
        return {
            statusCode: 500,
            body: JSON.stringify({ error: 'Database connection failed' }),
        };
    }

    return await handler(event, context);
};