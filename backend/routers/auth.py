"""Authentication endpoints: register, login, profile, and optional Firebase provider status."""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from db import get_db
from models import PassengerPreference, User
from schemas import (
    AuthProvidersOut,
    FirebaseAuthRequest,
    LoginRequest,
    RegisterRequest,
    TokenResponse,
    UserOut,
)
from security import (
    create_access_token,
    get_current_user,
    get_firebase_status,
    hash_password,
    verify_firebase_id_token,
    verify_password,
)

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    """Register a new passenger account and return a JWT."""
    normalized_email = payload.email.strip().lower()
    existing = db.execute(
        select(User).where(func.lower(User.email) == normalized_email)
    ).scalar_one_or_none()
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered",
        )

    user = User(
        email=normalized_email,
        password_hash=hash_password(payload.password),
        full_name=payload.full_name.strip(),
        role="passenger",
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    if payload.phone and payload.phone.strip():
        db.add(PassengerPreference(user_id=user.id, phone=payload.phone.strip()))
        db.commit()

    token = create_access_token(user.id, user.role)
    return TokenResponse(access_token=token, token_type="bearer")


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    """Authenticate an existing user by email and password and return a JWT."""
    normalized_email = payload.email.strip().lower()
    user = db.execute(
        select(User).where(func.lower(User.email) == normalized_email)
    ).scalar_one_or_none()
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Wrong email or password",
        )

    token = create_access_token(user.id, user.role)
    return TokenResponse(access_token=token, token_type="bearer")


@router.get("/me", response_model=UserOut)
def read_me(current_user: User = Depends(get_current_user)):
    """Return the authenticated user's profile without password_hash."""
    return current_user


@router.post("/logout")
def logout():
    """Stateless JWT logout confirmation endpoint."""
    return {
        "status": "logged_out",
        "message": "Signed out cleanly.",
    }


@router.get("/providers", response_model=AuthProvidersOut)
def auth_providers():
    """Describe available authentication methods and Firebase configuration status."""
    return get_firebase_status()


@router.post("/firebase", response_model=TokenResponse)
def firebase_exchange(payload: FirebaseAuthRequest, db: Session = Depends(get_db)):
    """Exchange a verified Firebase ID token (Google/Apple/Phone) for a SeatDesk JWT."""
    claims = verify_firebase_id_token(payload.id_token)
    email = claims.get("email") or f"{claims.get('uid', 'firebase')}@firebase.seatdesk.local"
    full_name = claims.get("name") or "Firebase Passenger"
    normalized_email = str(email).strip().lower()

    user = db.execute(
        select(User).where(func.lower(User.email) == normalized_email)
    ).scalar_one_or_none()
    if user is None:
        user = User(
            email=normalized_email,
            password_hash=hash_password(f"firebase:{claims.get('uid', '')}:seatdesk"),
            full_name=str(full_name)[:100],
            role="passenger",
        )
        db.add(user)
        db.commit()
        db.refresh(user)

    return TokenResponse(access_token=create_access_token(user.id, user.role), token_type="bearer")
