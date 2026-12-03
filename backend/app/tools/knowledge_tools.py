from __future__ import annotations

from typing import Any, Dict

from pymongo.database import Database

from ..services.rag_service import RagService


def tool_search_knowledge_base(
    db: Database,
    *,
    query: str,
    top_k: int = 4,
) -> Dict[str, Any]:
    rag = RagService(db)
    result = rag.retrieve_context(query=query, top_k=top_k)
    return {
        "found": result["found"],
        "sources": result["sources"],
        "context_text": result["context_text"],
    }
