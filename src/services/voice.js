'use strict';
const OpenAI = require('openai');
const FormData = require('form-data');
const axios = require('axios');
const config = require('../config/env');
const { downloadMedia } = require('./whatsapp');

const openai = new OpenAI({ apiKey: config.openai.apiKey });

/**
 * Transcribe a WhatsApp voice message using OpenAI Whisper.
 * @param {string} audioId - Media ID from the WhatsApp message
 * @param {string} language - ISO 639-1 code hint (optional, e.g. 'en')
 * @returns {Promise<string>} Transcribed text
 */
async function transcribeVoice(audioId, language = 'en') {
  // Download audio binary from WhatsApp
  const { buffer, mimeType } = await downloadMedia(audioId);

  // Determine file extension from MIME type
  const ext = mimeTypeToExt(mimeType);

  // Build multipart form for Whisper API
  const form = new FormData();
  form.append('file', buffer, { filename: `audio.${ext}`, contentType: mimeType });
  form.append('model', config.openai.voiceModel);
  form.append('language', language);
  form.append('response_format', 'text');

  const response = await axios.post(
    'https://api.openai.com/v1/audio/transcriptions',
    form,
    {
      headers: {
        Authorization: `Bearer ${config.openai.apiKey}`,
        ...form.getHeaders(),
      },
    }
  );

  return (response.data || '').toString().trim();
}

function mimeTypeToExt(mimeType) {
  const map = {
    'audio/ogg': 'ogg',
    'audio/mpeg': 'mp3',
    'audio/mp4': 'm4a',
    'audio/wav': 'wav',
    'audio/webm': 'webm',
    'audio/aac': 'aac',
    'audio/amr': 'amr',
  };
  return map[mimeType] || 'ogg';
}

module.exports = { transcribeVoice };
