import loop from './1-agent-loop.js';
import prefill from './2-prefill-decode.js';
import size from './3-model-size.js';
import kv from './4-kv-cache.js';
import context from './5-context-attention.js';
import router from './6-router.js';

export const chapters = [loop, prefill, size, kv, context, router];
