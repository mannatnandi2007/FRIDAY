from __future__ import annotations

from typing import Any, Dict, List, Optional

from pymongo.database import Database

from ..repositories.knowledge_repository import KnowledgeRepository


class RagService:
    """Modular keyword/text-index knowledge retrieval service (extensible to vector embeddings)."""

    def __init__(self, db: Database) -> None:
        self.repo = KnowledgeRepository(db)

    def list_documents(self, category: Optional[str] = None) -> List[Dict[str, Any]]:
        return self.repo.list_documents(category=category)

    def add_document(
        self,
        *,
        title: str,
        content: str,
        category: str,
        keywords: List[str],
        source: str,
    ) -> Dict[str, Any]:
        return self.repo.create_document(
            title=title,
            content=content,
            category=category,
            keywords=keywords,
            source=source,
        )

    def update_document(self, document_id: str, updates: Dict[str, Any]) -> Dict[str, Any]:
        return self.repo.update_document(document_id, updates)

    def delete_document(self, document_id: str) -> None:
        self.repo.delete_document(document_id)

    def retrieve_context(self, query: str, top_k: int = 4) -> Dict[str, Any]:
        docs = self.repo.search_documents(query=query, limit=top_k)
        if not docs:
            return {
                "found": False,
                "documents": [],
                "sources": [],
                "context_text": "",
            }

        formatted_chunks: List[str] = []
        sources: List[Dict[str, str]] = []
        for d in docs:
            formatted_chunks.append(
                f"[{d['title']} | Category: {d['category']} | Source: {d['source']}]\n{d['content']}"
            )
            sources.append(
                {
                    "id": str(d["_id"]),
                    "title": d["title"],
                    "source": d["source"],
                    "category": d["category"],
                }
            )

        return {
            "found": True,
            "documents": docs,
            "sources": sources,
            "context_text": "\n\n".join(formatted_chunks),
        }
