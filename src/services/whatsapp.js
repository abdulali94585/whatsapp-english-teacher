'use strict';
const axios = require('axios');
const config = require('../config/env');

const BASE_URL = `https://graph.facebook.com/${config.whatsapp.apiVersion}/${config.whatsapp.phoneNumberId}/messages`;

const headers = () => ({
  Authorization: `Bearer ${config.whatsapp.accessToken}`,
  'Content-Type': 'application/json',
});

/**
 * Send a plain text message.
 * @param {string} to   - Recipient phone number (E.164 without '+')
 * @param {string} text - Message body
 */
async function sendText(to, text) {
  const payload = {
    messaging_product: 'whatsapp',
    to,
    type: 'text',
    text: { preview_url: false, body: text },
  };
  return _send(payload);
}

/**
 * Send an interactive reply-button message (max 3 buttons).
 * @param {string} to      - Recipient phone
 * @param {string} body    - Message body
 * @param {Array}  buttons - Array of { id, title }
 */
async function sendButtons(to, body, buttons) {
  const payload = {
    messaging_product: 'whatsapp',
    to,
    type: 'interactive',
    interactive: {
      type: 'button',
      body: { text: body },
      action: {
        buttons: buttons.map((b) => ({
          type: 'reply',
          reply: { id: b.id, title: b.title.slice(0, 20) },
        })),
      },
    },
  };
  return _send(payload);
}

/**
 * Send an interactive list message.
 * @param {string} to       - Recipient phone
 * @param {string} header   - Header text
 * @param {string} body     - Body text
 * @param {string} btnLabel - Button label
 * @param {Array}  sections - Array of { title, rows: [{ id, title, description? }] }
 */
async function sendList(to, header, body, btnLabel, sections) {
  const payload = {
    messaging_product: 'whatsapp',
    to,
    type: 'interactive',
    interactive: {
      type: 'list',
      header: { type: 'text', text: header },
      body: { text: body },
      action: {
        button: btnLabel.slice(0, 20),
        sections: sections.map((s) => ({
          title: s.title,
          rows: s.rows.map((r) => ({
            id: r.id,
            title: r.title.slice(0, 24),
            description: (r.description || '').slice(0, 72),
          })),
        })),
      },
    },
  };
  return _send(payload);
}

/**
 * Mark a received message as read.
 * @param {string} messageId - The WA message ID
 */
async function markRead(messageId) {
  const payload = {
    messaging_product: 'whatsapp',
    status: 'read',
    message_id: messageId,
  };
  return _send(payload);
}

/**
 * Download a media file from WhatsApp and return it as a Buffer.
 * @param {string} mediaId - Media ID from incoming message
 * @returns {Promise<{ buffer: Buffer, mimeType: string }>}
 */
async function downloadMedia(mediaId) {
  // Step 1: Get media URL
  const metaRes = await axios.get(
    `https://graph.facebook.com/${config.whatsapp.apiVersion}/${mediaId}`,
    { headers: headers() }
  );
  const mediaUrl = metaRes.data.url;
  const mimeType = metaRes.data.mime_type;

  // Step 2: Download the file
  const fileRes = await axios.get(mediaUrl, {
    headers: headers(),
    responseType: 'arraybuffer',
  });

  return { buffer: Buffer.from(fileRes.data), mimeType };
}

async function _send(payload) {
  try {
    const res = await axios.post(BASE_URL, payload, { headers: headers() });
    return res.data;
  } catch (err) {
    const errData = err.response?.data;
    console.error('[WhatsApp] Send error:', JSON.stringify(errData || err.message));
    throw err;
  }
}

module.exports = { sendText, sendButtons, sendList, markRead, downloadMedia };
