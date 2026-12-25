from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import PlainTextResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.entities import User
from app.schemas.schemas import GroupStatementResponse
from app.services import report_service
from app.services.bisi_service import get_accessible_group_ids

router = APIRouter(prefix="/reports", tags=["Reports"])


@router.get("/groups/{group_id}/statement", response_model=GroupStatementResponse)
async def get_group_statement_json(
    group_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> GroupStatementResponse:
    group_ids = await get_accessible_group_ids(db, current_user)
    if group_ids is not None and group_id not in group_ids:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")
    return await report_service.generate_group_statement(db, group_id)


@router.get("/groups/{group_id}/statement.csv", response_class=PlainTextResponse)
async def get_group_statement_csv(
    group_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> PlainTextResponse:
    group_ids = await get_accessible_group_ids(db, current_user)
    if group_ids is not None and group_id not in group_ids:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")
    statement = await report_service.generate_group_statement(db, group_id)
    csv_content = report_service.statement_to_csv(statement)
    return PlainTextResponse(
        content=csv_content,
        media_type="text/csv",
        headers={
            "Content-Disposition": f'attachment; filename="bisi_statement_{group_id}.csv"'
        },
    )
