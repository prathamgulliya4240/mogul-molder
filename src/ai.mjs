// Three ways to reach an AI model, one function: askJson().
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import Anthropic from '@anthropic-ai/sdk';
import { getSecret, getState } from './store.mjs';
import { check } from './schema.mjs';

export const PROVIDERS = {
  anthropic: { label: 'Claude API', model: 'claude-opus-5-6' },
  'claude-code': { label: 'Claude Code on this computer', model: '' },
  openai: { label: 'OpenAI-compatible (OpenAI, Ollama, LM Studio ...)', model: '' },
};

export function parseJson(text) {
  const raw = String(text).trim();
  try { return JSON.parse(raw); } catch { /* look for the object inside the text */ }
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('the AI did not return JSON');
  return JSON.parse(raw.slice(start, end + 1));
}

async function viaAnthropic({ system, prompt, schema }, ai) {
  const apiKey = getSecret('anthropicKey');
  const client = new Anthropic(apiKey ? { apiKey } : {});
  const message = await client.beta.messages.stream({
    model: ai.model || PROVIDERS.anthropic.model,
    max_tokens: 32000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'medium', format: { type: 'json_schema', schema } },
    system,
    messages: [{ role: 'user', content: prompt }],
  }).finalMessage();
  if (message.stop_reason === 'refusal') throw new Error('the model declined this request');
  if (message.stop_reason === 'max_tokens') throw new Error('the answer was too long and got cut off');
  if (message.stop_reason === 'schema_enforcement_failed') throw new Error('the answer did not match the expected shape');
  return message.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
}

const withSchema = ({ system, schema }) =>
  `${system}\n\nReturn only one JSON object, with no other text. It must match this JSON Schema:\n${JSON.stringify(schema)}`;

function viaClaudeCode(request, ai) {
  if (ai.model && !/^[\w.:-]+$/.test(ai.model)) throw new Error('the model name contains unexpected characters');
  // Personal text goes through stdin, never through the command line. No tools are allowed.
  const command = `claude -p --output-format json --tools ""${ai.model ? ` --model ${ai.model}` : ''}`;
  return new Promise((resolve, reject) => {
    const child = spawn(command, { shell: true, windowsHide: true, cwd: tmpdir() });
    const timer = setTimeout(() => { child.kill(); reject(new Error('Claude Code did not answer within 10 minutes')); }, 600_000);
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.stdin.on('error', () => {});
    child.on('error', (e) => { clearTimeout(timer); reject(e); });
    child.on('close', (code) => {
      clearTimeout(timer);
      let answer = null;
      try { answer = JSON.parse(out); } catch { /* reported below */ }
      if (code !== 0 || !answer || answer.is_error) {
        const detail = String(answer?.result || err || out).trim().slice(0, 300);
        return reject(new Error(`Claude Code failed: ${detail || `exit code ${code}`}`));
      }
      resolve(answer.result);
    });
    child.stdin.end(`${withSchema(request)}\n\n${request.prompt}`);
  });
}

async function viaOpenAi(request, ai) {
  if (!ai.model) throw new Error('enter a model name in Settings');
  const base = (ai.baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
  const key = getSecret('openaiKey');
  const response = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(key ? { authorization: `Bearer ${key}` } : {}) },
    body: JSON.stringify({
      model: ai.model,
      response_format: { type: 'json_object' },
      messages: [{ role: 'system', content: withSchema(request) }, { role: 'user', content: request.prompt }],
    }),
    signal: AbortSignal.timeout(600_000),
  });
  if (!response.ok) throw new Error(`the AI service answered ${response.status}: ${(await response.text()).slice(0, 200)}`);
  return (await response.json()).choices?.[0]?.message?.content ?? '';
}

const CALL = { anthropic: viaAnthropic, 'claude-code': viaClaudeCode, openai: viaOpenAi };

let override = null;
export function setAiForTests(fn) { override = fn; }

export async function askJson(request) {
  const ai = getState().settings.ai;
  const call = override || CALL[ai.provider];
  if (!call) throw new Error('Connect an AI first (Settings, AI).');
  let prompt = request.prompt;
  for (let attempt = 1; ; attempt++) {
    const text = await call({ ...request, prompt }, ai);
    let problem;
    try {
      const value = parseJson(text);
      problem = check(value, request.schema);
      if (!problem) return value;
    } catch (error) { problem = error.message; }
    if (attempt === 2) throw new Error(`The AI answer could not be used: ${problem}`);
    prompt = `${request.prompt}\n\nYour last answer could not be used: ${problem}. Return the complete JSON object again.`;
  }
}
