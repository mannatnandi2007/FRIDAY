from __future__ import annotations

from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, Field


class KnowledgeCreateRequest(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    content: str = Field(min_length=5, max_length=15000)
    category: str = Field(default="General", min_length=2, max_length=80)
    keywords: List[str] = Field(default_factory=list, max_length=25)
    source: str = Field(default="Operator Entry", max_length=200)


class KnowledgeUpdateRequest(BaseModel):
    title: Optional[str] = Field(default=None, min_length=2, max_length=200)
    content: Optional[str] = Field(default=None, min_length=5, max_length=15000)
    category: Optional[str] = Field(default=None, min_length=2, max_length=80)
    keywords: Optional[List[str]] = Field(default=None, max_length=25)
    source: Optional[str] = Field(default=None, max_length=200)


class KnowledgeDocumentResponse(BaseModel):
    id: str
    title: str
    content: str
    category: str
    keywords: List[str]
    source: str
    created_at: datetime
    updated_at: datetime
