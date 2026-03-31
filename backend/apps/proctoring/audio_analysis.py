"""
Audio keyword analysis for proctoring.
10-second audio chunks are transcribed and compared against exam question keywords.
"""
import io
import logging
import string

import nltk

logger = logging.getLogger(__name__)

_recogniser = None


def _get_recogniser():
    global _recogniser
    if _recogniser is None:
        import speech_recognition as sr
        _recogniser = sr.Recognizer()
        _recogniser.energy_threshold      = 300
        _recogniser.dynamic_energy_threshold = True
    return _recogniser


def _ensure_nltk():
    resources = {
        "punkt":     "tokenizers/punkt",
        "punkt_tab": "tokenizers/punkt_tab",
        "stopwords": "corpora/stopwords",
    }
    for name, path in resources.items():
        try:
            nltk.data.find(path)
        except LookupError:
            nltk.download(name, quiet=True)


_ensure_nltk()
from nltk.corpus import stopwords
_STOP_WORDS = set(stopwords.words("english"))


def transcribe_audio_chunk(audio_bytes: bytes, sample_rate: int = 44100) -> str:
    """
    Transcribes a raw PCM / WAV audio bytes chunk.
    Returns empty string on failure or silence.
    """
    try:
        import speech_recognition as sr
        rec   = _get_recogniser()
        audio = sr.AudioData(audio_bytes, sample_rate, 2)
        text  = rec.recognize_google(audio, language="en-US")
        logger.debug(f"Transcription: {text[:100]}")
        return text.lower()
    except Exception as e:
        import speech_recognition as sr
        if isinstance(e, sr.UnknownValueError):
            return ""
        if isinstance(e, sr.RequestError):
            logger.error(f"Google Speech API error: {e}")
            return ""
        logger.error(f"Transcription unexpected error: {e}")
        return ""


def extract_keywords(text: str) -> set:
    """Tokenises text and removes stop words and punctuation."""
    if not text:
        return set()
    tokens = nltk.word_tokenize(text.lower())
    return {
        t for t in tokens
        if t not in _STOP_WORDS
        and t not in string.punctuation
        and len(t) > 2
    }


def check_keyword_match(
    transcript: str,
    question_texts: list,
    threshold: int = 3,
) -> dict:
    """
    Compares transcript keywords against all exam question keywords.

    Returns:
        {
          "flagged":          bool,
          "matched_keywords": list[str],
          "transcript":       str,
          "overlap_count":    int,
        }
    """
    transcript_kws = extract_keywords(transcript)

    question_kws = set()
    for q in question_texts:
        question_kws.update(extract_keywords(q))

    matched = list(transcript_kws & question_kws)
    flagged  = len(matched) >= threshold

    if flagged:
        logger.warning(
            f"Audio keyword match: {len(matched)} keywords → {matched[:5]}"
        )

    return {
        "flagged":          flagged,
        "matched_keywords": matched,
        "transcript":       transcript,
        "overlap_count":    len(matched),
    }
