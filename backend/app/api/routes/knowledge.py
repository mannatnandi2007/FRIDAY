from __future__ import annotations

from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, Query, status

from ...core.security import get_current_user
from ...database import get_database
from ...models.knowledge import (
    KnowledgeCreateRequest,
    KnowledgeDocumentResponse,
    KnowledgeUpdateRequest,
)
from ...services.rag_service import RagService

router = APIRouter(prefix="/api/knowledge", tags=["knowledge"])


def _serialize(doc: Dict[str, Any]) -> KnowledgeDocumentResponse:
    return KnowledgeDocumentResponse(
        id=str(doc["_id"]),
        title=doc["title"],
        content=doc["content"],
        category=doc["category"],
        keywords=doc.get("keywords", []),
        source=doc.get("source", "Operator Entry"),
        created_at=doc["created_at"],
        updated_at=doc["updated_at"],
    )


@router.get("", response_model=List[KnowledgeDocumentResponse])
def list_knowledge(
    category: Optional[str] = Query(default=None),
    q: Optional[str] = Query(default=None),
    _current_user: Dict[str, Any] = Depends(get_current_user),
    db: Any = Depends(get_database),
) -> List[KnowledgeDocumentResponse]:
    rag = RagService(db)
    if q and q.strip():
        res = rag.retrieve_context(query=q.strip(), top_k=10)
        return [_serialize(d) for d in res["documents"]]
    return [_serialize(d) for d in rag.list_documents(category=category)]


@router.post(
    "",
    response_model=KnowledgeDocumentResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_knowledge(
    payload: KnowledgeCreateRequest,
    _current_user: Dict[str, Any] = Depends(get_current_user),
    db: Any = Depends(get_database),
) -> KnowledgeDocumentResponse:
    created = RagService(db).add_document(
        title=payload.title,
        content=payload.content,
        category=payload.category,
        keywords=payload.keywords,
        source=payload.source,
    )
    return _serialize(created)


@router.patch("/{document_id}", response_model=KnowledgeDocumentResponse)
def update_knowledge(
    document_id: str,
    payload: KnowledgeUpdateRequest,
    _current_user: Dict[str, Any] = Depends(get_current_user),
    db: Any = Depends(get_database),
) -> KnowledgeDocumentResponse:
    updated = RagService(db).update_document(
        document_id, payload.model_dump(exclude_none=True)
    )
    return _serialize(updated)


@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_knowledge(
    document_id: str,
    _current_user: Dict[str, Any] = Depends(get_current_user),
    db: Any = Depends(get_database),
) -> None:
    RagService(db).delete_document(document_id)
