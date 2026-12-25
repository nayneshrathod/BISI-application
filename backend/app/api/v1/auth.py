from __future__ import annotations

from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    get_current_user,
    hash_password,
    require_admin,
    verify_password,
)
from app.models.entities import User
from app.services.helpers import serialize_user

router = APIRouter(prefix="/auth", tags=["Auth"])


class LoginBody(BaseModel):
    identifier: str | None = None
    phone: str | None = None
    email: str | None = None
    password: str


class RefreshBody(BaseModel):
    refresh_token: str


class RegisterBody(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=150)
    phone: str = Field(..., min_length=8, max_length=20)
    email: str | None = None
    password: str = Field(..., min_length=4, max_length=128)
    role: str = Field(default="MEMBER")
    preferred_lang: str = Field(default="EN")


class ProfileUpdateBody(BaseModel):
    full_name: str | None = None
    first_name: str | None = None
    last_name: str | None = None
    phone: str | None = None
    email: str | None = None
    preferred_lang: str | None = None
    preferred_language: str | None = None
    avatar_url: str | None = None
    whatsapp_phone: str | None = None
    address: str | None = None
    aadhaar_no: str | None = None
    pan_no: str | None = None
    declaration_accepted: bool | None = None
    signature_text: str | None = None
    signature_url: str | None = None


@router.post("/login")
async def login(payload: LoginBody, db: AsyncSession = Depends(get_db)) -> dict:
    raw_id = (payload.identifier or payload.email or payload.phone or "").strip()
    if not raw_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Username, email, or phone is required",
        )

    res = await db.execute(
        select(User).where(
            or_(
                func.lower(User.email) == raw_id.lower(),
                User.phone == raw_id,
                func.lower(User.full_name) == raw_id.lower(),
            )
        )
    )
    user = res.scalars().first()
    if user is None or not user.is_active or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid credentials",
        )

    return {
        "access_token": create_access_token(user.id, user.role),
        "refresh_token": create_refresh_token(user.id, user.role),
        "token_type": "bearer",
        "user": serialize_user(user),
    }


@router.post("/refresh")
async def refresh_token(payload: RefreshBody, db: AsyncSession = Depends(get_db)) -> dict:
    claims = decode_token(payload.refresh_token)
    if claims.get("type") != "refresh":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid refresh token")
    uid = UUID(str(claims["sub"]))
    user = (await db.execute(select(User).where(User.id == uid))).scalar_one_or_none()
    if not user or not user.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found or inactive")
    return {
        "access_token": create_access_token(user.id, user.role),
        "refresh_token": create_refresh_token(user.id, user.role),
        "token_type": "bearer",
        "user": serialize_user(user),
    }


@router.post("/register", status_code=status.HTTP_201_CREATED)
async def register(
    payload: RegisterBody,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
) -> dict:
    role = payload.role.upper() if payload.role.upper() in ("ADMIN", "MEMBER") else "MEMBER"
    lang = payload.preferred_lang.upper() if payload.preferred_lang.upper() in ("EN", "HI", "MR") else "EN"
    user = User(
        full_name=payload.full_name.strip(),
        phone=payload.phone.strip(),
        email=payload.email.strip() if payload.email else None,
        password_hash=hash_password(payload.password),
        role=role,
        preferred_lang=lang,
        is_active=True,
    )
    db.add(user)
    await db.flush()
    return serialize_user(user)


@router.get("/me")
async def get_me(current_user: User = Depends(get_current_user)) -> dict:
    return serialize_user(current_user)


@router.patch("/me")
async def update_me(
    payload: ProfileUpdateBody,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    if payload.full_name and payload.full_name.strip():
        current_user.full_name = payload.full_name.strip()
    elif payload.first_name or payload.last_name:
        current_user.full_name = f"{payload.first_name or ''} {payload.last_name or ''}".strip()
    if payload.phone and payload.phone.strip():
        current_user.phone = payload.phone.strip()
    if payload.email is not None:
        current_user.email = payload.email.strip() or None
    lang_in = payload.preferred_lang or payload.preferred_language
    if lang_in and lang_in.upper() in ("EN", "HI", "MR"):
        current_user.preferred_lang = lang_in.upper()
    if payload.avatar_url is not None:
        current_user.avatar_url = payload.avatar_url
    if payload.whatsapp_phone is not None:
        current_user.whatsapp_phone = payload.whatsapp_phone.strip() or None
    if payload.address is not None:
        current_user.address = payload.address.strip() or None
    if payload.aadhaar_no is not None:
        current_user.aadhaar_no = payload.aadhaar_no.strip() or None
    if payload.pan_no is not None:
        current_user.pan_no = payload.pan_no.strip().upper() or None
    if payload.declaration_accepted is not None:
        current_user.declaration_accepted = payload.declaration_accepted
    if payload.signature_text is not None:
        current_user.signature_text = payload.signature_text.strip() or None
    if payload.signature_url is not None:
        current_user.signature_url = payload.signature_url
    current_user.updated_at = datetime.now(timezone.utc)
    await db.flush()
    return serialize_user(current_user)


@router.get("/users")
async def list_users(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
) -> list[dict]:
    result = await db.execute(select(User).order_by(User.full_name.asc()))
    return [serialize_user(u) for u in result.scalars().all()]
