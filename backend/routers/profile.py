"""Authenticated passenger profile, travel preferences, password update, and help-centre tickets."""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from db import get_db
from models import User
from schemas import (
    PasswordChangeRequest,
    ProfileOut,
    ProfileUpdateRequest,
    SupportTicketCreate,
    SupportTicketOut,
)
from security import get_current_user, hash_password, verify_password
from services import intelligence_service

router = APIRouter(tags=["profile"])


@router.get("/profile", response_model=ProfileOut)
def read_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return authenticated user profile and saved travel preferences."""
    return intelligence_service.get_or_create_profile(db, current_user)


@router.put("/profile", response_model=ProfileOut)
def update_profile(
    payload: ProfileUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Update authenticated user's name and saved travel preferences."""
    return intelligence_service.update_profile(db, current_user, payload)


@router.patch("/profile/password")
def change_password(
    payload: PasswordChangeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Update password after verifying current password."""
    if not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect",
        )
    current_user.password_hash = hash_password(payload.new_password)
    db.commit()
    return {"status": "updated", "message": "Password updated successfully"}


@router.get("/tickets", response_model=list[SupportTicketOut])
def list_tickets(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return the signed-in user's help-centre tickets (or all tickets for operators)."""
    return intelligence_service.list_support_tickets(db, current_user)


@router.post("/tickets", response_model=SupportTicketOut, status_code=status.HTTP_201_CREATED)
def create_ticket(
    payload: SupportTicketCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Submit a help-centre ticket or passenger journey feedback entry."""
    return intelligence_service.create_support_ticket(db, current_user, payload)
