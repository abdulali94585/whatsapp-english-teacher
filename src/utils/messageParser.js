'use strict';

/**
 * Parses the raw WhatsApp Cloud API webhook payload.
 * Returns a normalized message object or null if not a relevant event.
 *
 * @param {object} body - Raw request body from WhatsApp webhook POST
 * @returns {{ from: string, messageId: string, type: string, text?: string, audioId?: string, buttonPayload?: string, listPayload?: string } | null}
 */
function parseMessage(body) {
  try {
    const entry = body?.entry?.[0];
    const change = entry?.changes?.[0];
    const value = change?.value;

    if (!value || !value.messages || value.messages.length === 0) return null;

    const msg = value.messages[0];
    const from = msg.from; // E.164 without '+'
    const messageId = msg.id;
    const type = msg.type; // text | audio | button | interactive | image

    const result = { from, messageId, type };

    if (type === 'text') {
      result.text = msg.text?.body?.trim() || '';
    } else if (type === 'audio') {
      result.audioId = msg.audio?.id;
    } else if (type === 'button') {
      // Reply button click
      result.buttonPayload = msg.button?.payload || msg.button?.text || '';
      result.text = result.buttonPayload;
    } else if (type === 'interactive') {
      const interactive = msg.interactive;
      if (interactive.type === 'button_reply') {
        result.buttonPayload = interactive.button_reply?.id || '';
        result.text = result.buttonPayload;
      } else if (interactive.type === 'list_reply') {
        result.listPayload = interactive.list_reply?.id || '';
        result.text = result.listPayload;
      }
    } else if (type === 'image') {
      result.imageId = msg.image?.id;
    }

    return result;
  } catch (err) {
    console.error('[MessageParser] Error parsing payload:', err.message);
    return null;
  }
}

module.exports = { parseMessage };
