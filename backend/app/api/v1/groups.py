from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import get_current_user, require_admin
from app.models.entities import BisiGroup, User
from app.schemas.schemas import BisiGroupCreate, BisiGroupResponse, BisiGroupUpdate
from app.services import bisi_service

router = APIRouter(prefix="/groups", tags=["Groups"])


@router.get("", response_model=list[BisiGroupResponse])
async def list_groups(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[BisiGroupResponse]:
    group_ids = await bisi_service.get_accessible_group_ids(db, current_user)
    query = select(BisiGroup).order_by(BisiGroup.created_at.desc())
    if group_ids is not None:
        if not group_ids:
            return []
        query = query.where(BisiGroup.id.in_(group_ids))
    result = await db.execute(query)
    return [BisiGroupResponse.model_validate(g) for g in result.scalars().all()]


@router.post("", response_model=BisiGroupResponse, status_code=status.HTTP_201_CREATED)
async def create_group(
    payload: BisiGroupCreate,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(require_admin),
) -> BisiGroupResponse:
    group = await bisi_service.create_group(db, payload, admin)
    return BisiGroupResponse.model_validate(group)


@router.get("/{group_id}", response_model=BisiGroupResponse)
async def get_group(
    group_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> BisiGroupResponse:
    group_ids = await bisi_service.get_accessible_group_ids(db, current_user)
    if group_ids is not None and group_id not in group_ids:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")
    result = await db.execute(select(BisiGroup).where(BisiGroup.id == group_id))
    group = result.scalar_one_or_none()
    if not group:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Group not found")
    return BisiGroupResponse.model_validate(group)


@router.patch("/{group_id}", response_model=BisiGroupResponse)
async def update_group(
    group_id: UUID,
    payload: BisiGroupUpdate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
) -> BisiGroupResponse:
    result = await db.execute(select(BisiGroup).where(BisiGroup.id == group_id))
    group = result.scalar_one_or_none()
    if not group:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Group not found")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(group, key, value)
    await db.flush()
    return BisiGroupResponse.model_validate(group)


@router.delete("/{group_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_group(
    group_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
) -> None:
    result = await db.execute(select(BisiGroup).where(BisiGroup.id == group_id))
    group = result.scalar_one_or_none()
    if not group:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Group not found")
    await db.delete(group)
    await db.flush()
