const geminiUrl = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent';
const maxBodyBytes = 19_000_000;
const imageTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

function error(status, message) {
  return Response.json({ error: message }, { status, headers: { 'Cache-Control': 'no-store' } });
}

async function readBody(request) {
  if (Number(request.headers.get('Content-Length')) > maxBodyBytes) throw new RangeError();
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  const chunks = [];
  let bytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > maxBodyBytes) {
      await reader.cancel();
      throw new RangeError();
    }
    chunks.push(decoder.decode(value, { stream: true }));
  }
  chunks.push(decoder.decode());
  return JSON.parse(chunks.join(''));
}

export async function onRequest({ request, env }) {
  const key = env.GEMINI_API_KEY?.trim();
  if (request.method === 'HEAD') {
    return new Response(null, { status: key ? 204 : 503, headers: { 'Cache-Control': 'no-store' } });
  }
  if (request.method !== 'POST') {
    return new Response(null, { status: 405, headers: { Allow: 'HEAD, POST', 'Cache-Control': 'no-store' } });
  }
  if (request.headers.get('Origin') !== new URL(request.url).origin) return error(403, 'Use Gemini from QuestionVault.');
  if (!key) return error(503, 'Shared Gemini is unavailable. Add a personal key in QuestionVault Settings.');
  if (!request.body || request.headers.get('Content-Type')?.split(';', 1)[0].trim() !== 'application/json') {
    return error(415, 'Send a JSON request.');
  }

  let body;
  try {
    body = await readBody(request);
  } catch (failure) {
    return failure instanceof RangeError ? error(413, 'Try fewer screenshots at once.') : error(400, 'Invalid JSON request.');
  }

  const contents = body?.contents;
  const parts = contents?.[0]?.parts;
  const schema = body?.generationConfig?.responseJsonSchema;
  const instruction = body?.systemInstruction?.parts?.[0]?.text;
  if (!Array.isArray(contents) || contents.length !== 1 || !Array.isArray(parts) || !parts.length || parts.length > 20 ||
      typeof parts[0]?.text !== 'string' || parts[0].text.length > 50_000 ||
      parts.slice(1).some(part => !imageTypes.has(part?.inlineData?.mimeType) ||
        typeof part.inlineData.data !== 'string' || !part.inlineData.data) ||
      schema?.type !== 'object' || typeof instruction !== 'string' || instruction.length > 500) {
    return error(400, 'Invalid QuestionVault request.');
  }

  const upstreamBody = {
    contents: [{ parts: [{ text: parts[0].text }, ...parts.slice(1).map(({ inlineData }) => ({
      inlineData: { mimeType: inlineData.mimeType, data: inlineData.data }
    }))] }],
    generationConfig: {
      responseMimeType: 'application/json', responseJsonSchema: schema,
      thinkingConfig: { includeThoughts: false }, maxOutputTokens: 4096
    },
    systemInstruction: { parts: [{ text: instruction }] }
  };

  let response;
  try {
    response = await fetch(geminiUrl, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(55_000),
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(upstreamBody)
    });
  } catch {
    return error(502, 'Could not reach Gemini.');
  }
  if (!response.ok) {
    const status = [400, 429].includes(response.status) ? response.status : 502;
    return error(status, 'Gemini could not complete this request.');
  }
  return new Response(response.body, {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}
