"""
Centralised AI client for ALMS.

Assignment evaluation models (guide-selectable):
  groq      → Groq: Llama 3.3-70B Versatile  (direct, fastest)
  stepfun   → OpenRouter: StepFun Step 3.5 Flash:free  (reasoning, 256K ctx)
  nemotron  → OpenRouter: NVIDIA Nemotron 3 Super 120B:free  (programming #4, 262K ctx)
  qwen3     → OpenRouter: Qwen 3.6 Plus Preview:free  (1M ctx, strong reasoning)

Other internal keys:
  chatbot   → OPENROUTER_CHATBOT_MODEL  (nvidia/nemotron-3-super-120b-a12b:free)
  materials → OPENROUTER_MATERIALS_MODEL  (stepfun/step-3.5-flash:free)
"""
import logging

from django.conf import settings
from openai import OpenAI

logger = logging.getLogger(__name__)

# ── OpenRouter client (singleton) ────────────────────────────────────────────

def _get_openrouter_client() -> OpenAI:
    if not hasattr(_get_openrouter_client, '_client'):
        _get_openrouter_client._client = OpenAI(
            base_url='https://openrouter.ai/api/v1',
            api_key=settings.OPENROUTER_API_KEY,
        )
    return _get_openrouter_client._client


def _call_openrouter(prompt: str, system_prompt: str = '', model_id: str = '') -> str:
    if not model_id:
        model_id = settings.OPENROUTER_CHATBOT_MODEL
    client = _get_openrouter_client()
    messages = []
    if system_prompt:
        messages.append({'role': 'system', 'content': system_prompt})
    messages.append({'role': 'user', 'content': prompt})
    response = client.chat.completions.create(
        model=model_id,
        messages=messages,
        extra_headers={
            'HTTP-Referer': 'http://localhost:5173',
            'X-Title': 'ALMS Application',
        },
    )
    content = response.choices[0].message.content
    logger.debug('OpenRouter [%s] replied (%d chars)', model_id, len(content))
    return content


# ── Groq client (direct) ─────────────────────────────────────────────────────

def _call_groq(prompt: str, system_prompt: str = '') -> str:
    try:
        from groq import Groq
        client = Groq(api_key=settings.GROQ_API_KEY)
        messages = []
        if system_prompt:
            messages.append({'role': 'system', 'content': system_prompt})
        messages.append({'role': 'user', 'content': prompt})
        response = client.chat.completions.create(
            model=settings.GROQ_EVAL_MODEL,
            messages=messages,
            max_tokens=2000,
        )
        content = response.choices[0].message.content
        logger.debug('Groq [%s] replied (%d chars)', settings.GROQ_EVAL_MODEL, len(content))
        return content
    except Exception as exc:
        logger.error('Groq call failed, falling back to OpenRouter: %s', exc)
        return _call_openrouter(prompt, system_prompt, model_id=settings.OPENROUTER_MATERIALS_MODEL)


# ── Assignment evaluation router ─────────────────────────────────────────────

# Maps model key (stored in Assignment.ai_model) → callable
_EVAL_ROUTER = {
    'groq':     lambda p, s='': _call_groq(p, s),
    'stepfun':  lambda p, s='': _call_openrouter(p, s, settings.OPENROUTER_EVAL_STEPFUN),
    'nemotron': lambda p, s='': _call_openrouter(p, s, settings.OPENROUTER_EVAL_NEMOTRON),
    'qwen3':    lambda p, s='': _call_openrouter(p, s, settings.OPENROUTER_EVAL_QWEN3),
}

_EVAL_DEFAULT = 'groq'


def call_ai(prompt: str, system_prompt: str = '', provider: str = 'groq') -> str:
    """
    Routes to the correct evaluation model.
    provider must be one of: groq, stepfun, nemotron, qwen3
    Falls back to groq if unknown key.
    """
    fn = _EVAL_ROUTER.get(provider, _EVAL_ROUTER[_EVAL_DEFAULT])
    try:
        return fn(prompt, system_prompt)
    except Exception as exc:
        logger.error('call_ai failed (provider=%s): %s — retrying with groq', provider, exc)
        return _call_groq(prompt, system_prompt)


# ── Legacy public API (chatbot + materials) ───────────────────────────────────

def call_gemini(prompt: str, system_prompt: str = '') -> str:
    """Legacy name — routes to Nemotron 3 Super via OpenRouter."""
    return _call_openrouter(prompt, system_prompt, model_id=settings.OPENROUTER_CHATBOT_MODEL)


def call_materials_ai(prompt: str, system_prompt: str = '') -> str:
    """Document tasks (summary + RAG). Uses StepFun Step 3.5 Flash by default."""
    try:
        return _call_openrouter(prompt, system_prompt, model_id=settings.OPENROUTER_MATERIALS_MODEL)
    except Exception as exc:
        logger.error('Materials AI failed: %s — falling back to chatbot model', exc)
        return _call_openrouter(prompt, system_prompt, model_id=settings.OPENROUTER_CHATBOT_MODEL)
