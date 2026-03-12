"""
RAG (long-term) memory: user-explicitly-saved notes stored in ChromaDB.
Save intent is decided by the MemorySubAgent (ReAct loop) — not this module.
"""

import uuid
import logging
from datetime import datetime
from pathlib import Path
from typing import List, Dict
from openai import OpenAI
import chromadb

logger = logging.getLogger(__name__)

CHROMA_PATH = Path(__file__).parent.parent.parent / "data" / "chroma_db"
COLLECTION_NAME = "rag_memory"
SIMILARITY_THRESHOLD = 0.60
TOP_K = 3
EMBEDDING_MODEL = "text-embedding-v3"


class RAGMemory:
    def __init__(self, client: OpenAI):
        self.client = client
        CHROMA_PATH.mkdir(parents=True, exist_ok=True)
        self.chroma = chromadb.PersistentClient(path=str(CHROMA_PATH))
        self.collection = self.chroma.get_or_create_collection(
            name=COLLECTION_NAME,
            metadata={"hnsw:space": "cosine"},
        )

    def _embed(self, text: str) -> List[float]:
        response = self.client.embeddings.create(
            model=EMBEDDING_MODEL,
            input=text,
        )
        return response.data[0].embedding

    def save(self, user_message: str) -> str:
        """Save user-requested content to ChromaDB. Returns the saved content string."""
        content = user_message.strip()
        embedding = self._embed(content)
        doc_id = str(uuid.uuid4())
        self.collection.add(
            ids=[doc_id],
            embeddings=[embedding],
            documents=[content],
            metadatas=[{"timestamp": datetime.utcnow().isoformat(), "source": user_message[:200]}],
        )
        logger.info(f"RAG memory: saved note '{content[:80]}...' (id={doc_id})")
        return content

    def retrieve(self, user_message: str) -> List[Dict]:
        """Return top-K ChromaDB matches above the similarity threshold."""
        if self.collection.count() == 0:
            return []
        try:
            embedding = self._embed(user_message)
            results = self.collection.query(
                query_embeddings=[embedding],
                n_results=min(TOP_K, self.collection.count()),
                include=["documents", "distances", "metadatas"],
            )
        except Exception as e:
            logger.warning(f"RAG retrieval failed: {e}")
            return []

        matches = []
        for doc, distance, meta in zip(
            results["documents"][0],
            results["distances"][0],
            results["metadatas"][0],
        ):
            # ChromaDB cosine distance: 0 = identical, 1 = orthogonal
            # Convert to similarity: similarity = 1 - distance
            similarity = 1 - distance
            if similarity >= SIMILARITY_THRESHOLD:
                matches.append({
                    "content": doc,
                    "similarity": similarity,
                    "timestamp": meta.get("timestamp", ""),
                })
                logger.debug(f"RAG match: similarity={similarity:.3f} '{doc[:60]}'")

        return matches

    def format_for_prompt(self, records: List[Dict]) -> str:
        if not records:
            return ""
        lines = []
        for r in records:
            lines.append(f"- {r['content']}")
        return "\n".join(lines)
