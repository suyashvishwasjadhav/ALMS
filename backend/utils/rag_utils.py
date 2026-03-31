"""
FAISS-based RAG (Retrieval-Augmented Generation) pipeline.
Uses Sentence Transformers for embeddings and FAISS for similarity search.
Documents are chunked, embedded, indexed, and stored in MinIO.
"""
import io
import logging
import os
import pickle

# Must run before numpy/torch — avoids OpenMP crashes in Celery forked workers (SIGABRT on macOS).
for _k, _v in (
    ("OMP_NUM_THREADS", "1"),
    ("MKL_NUM_THREADS", "1"),
    ("TOKENIZERS_PARALLELISM", "false"),
):
    os.environ.setdefault(_k, _v)

import numpy as np

logger = logging.getLogger(__name__)

_embedding_model = None

CHUNK_SIZE = 512
CHUNK_OVERLAP = 64


def get_embedding_model():
    global _embedding_model
    if _embedding_model is None:
        logger.info(
            "Loading embedding model all-MiniLM-L6-v2 (first load may download from Hugging Face; "
            "runs in this process for RAG Q&A and indexing tasks)."
        )
        from sentence_transformers import SentenceTransformer
        _embedding_model = SentenceTransformer('all-MiniLM-L6-v2')
        logger.info("Embedding model ready.")
    return _embedding_model


def chunk_text(text: str) -> list[str]:
    """Splits text into overlapping chunks for embedding."""
    chunks = []
    start = 0
    while start < len(text):
        end = start + CHUNK_SIZE
        chunks.append(text[start:end])
        start += CHUNK_SIZE - CHUNK_OVERLAP
    return [c.strip() for c in chunks if len(c.strip()) > 50]


def build_faiss_index(text: str):
    """
    Builds a FAISS index from a document's text.
    Returns (index, chunks_list).
    """
    import faiss
    model = get_embedding_model()
    chunks = chunk_text(text)
    if not chunks:
        raise ValueError('No valid text chunks extracted from document.')

    embeddings = model.encode(chunks, show_progress_bar=False, normalize_embeddings=True)
    embeddings = np.array(embeddings, dtype='float32')

    dim = embeddings.shape[1]
    index = faiss.IndexFlatIP(dim)
    index.add(embeddings)

    logger.info(f'FAISS index built: {len(chunks)} chunks, dim={dim}')
    return index, chunks


def serialise_index(index, chunks: list[str]) -> bytes:
    """Serialises FAISS index + chunks to bytes for MinIO storage."""
    import faiss
    index_bytes = faiss.serialize_index(index)
    payload = {'index_bytes': index_bytes.tobytes(), 'chunks': chunks}
    return pickle.dumps(payload)


def deserialise_index(raw_bytes: bytes):
    """Deserialises FAISS index + chunks from bytes."""
    import faiss
    payload = pickle.loads(raw_bytes)
    index_bytes = np.frombuffer(payload['index_bytes'], dtype='uint8')
    index = faiss.deserialize_index(index_bytes)
    return index, payload['chunks']


def query_index(index, chunks: list[str], query: str, top_k: int = 5) -> list[str]:
    """Queries the FAISS index and returns the top_k most relevant chunks."""
    model = get_embedding_model()
    query_embedding = model.encode([query], normalize_embeddings=True)
    query_embedding = np.array(query_embedding, dtype='float32')

    distances, indices = index.search(query_embedding, top_k)
    results = []
    for idx in indices[0]:
        if 0 <= idx < len(chunks):
            results.append(chunks[idx])
    return results
