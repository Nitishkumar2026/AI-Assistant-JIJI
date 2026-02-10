import express from 'express';
import { z } from 'zod';
import { config } from './config.js';
import { supabase, supabaseAdmin } from './supabase.js';

const askJijiSchema = z.object({
  query: z
    .string({ required_error: 'query is required' })
    .trim()
    .min(2, 'query must have at least 2 characters')
    .max(500, 'query must not exceed 500 characters')
});

const app = express();
app.use(express.json({ limit: '100kb' }));

app.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});

async function resolveUser(req) {
  if (config.authMode === 'supabase') {
    const authHeader = req.header('authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

    if (!token) {
      return { error: 'Missing Bearer token' };
    }

    const { data, error } = await supabase.auth.getUser(token);

    if (error || !data.user) {
      return { error: 'Invalid token' };
    }

    return { userId: data.user.id };
  }

  const mockUserId = req.header('x-user-id');

  if (!mockUserId) {
    return {
      error:
        'Missing x-user-id header (mock auth mode). Provide a valid profile UUID from Supabase.'
    };
  }

  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  if (!uuidRegex.test(mockUserId)) {
    return { error: 'x-user-id must be a valid UUID' };
  }

  return { userId: mockUserId };
}

function buildAnswer(query, resources) {
  const base = `Here is a Jiji response for: "${query}".`;

  if (!resources.length) {
    return `${base} I could not find matching resources, but I can still explain the concept in a guided way.`;
  }

  const resourceTypes = [...new Set(resources.map((r) => r.type))].join(' and ');
  return `${base} I found ${resources.length} ${resourceTypes} resource(s) that can help you learn quickly.`;
}

app.post('/ask-jiji', async (req, res) => {
  const validation = askJijiSchema.safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      error: 'validation_error',
      details: validation.error.flatten()
    });
  }

  const { userId, error: authError } = await resolveUser(req);
  if (authError) {
    return res.status(401).json({ error: 'auth_error', message: authError });
  }

  const dbClient = supabaseAdmin ?? supabase;

  const escapedQuery = validation.data.query.replace(/[%_]/g, '');

  const { data: matchedResources, error: resourcesError } = await dbClient
    .from('resources')
    .select('id, title, description, type, tags, public_url')
    .or(`title.ilike.%${escapedQuery}%,description.ilike.%${escapedQuery}%`)
    .order('created_at', { ascending: false })
    .limit(5);

  if (resourcesError) {
    return res.status(500).json({
      error: 'resource_fetch_failed',
      message: resourcesError.message
    });
  }

  const resources = (matchedResources ?? []).map((item) => ({
    id: item.id,
    title: item.title,
    description: item.description,
    type: item.type,
    url: item.public_url,
    tags: item.tags ?? []
  }));

  const answer = buildAnswer(validation.data.query, resources);

  const { error: queryInsertError } = await dbClient.from('queries').insert({
    profile_id: userId,
    query_text: validation.data.query,
    answer_text: answer,
    returned_resource_ids: resources.map((resource) => resource.id)
  });

  if (queryInsertError) {
    return res.status(500).json({
      error: 'query_persist_failed',
      message: queryInsertError.message
    });
  }

  return res.status(200).json({
    answer,
    resources,
    metadata: {
      query: validation.data.query,
      resourceCount: resources.length
    }
  });
});

app.use((err, _req, res, _next) => {
  console.error('Unhandled error', err);
  res.status(500).json({ error: 'internal_server_error' });
});

export default app;
