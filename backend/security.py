"""Password hashing, JWT authentication, RBAC dependencies, and Firebase provider abstraction."""
import os
from datetime import datetime, timedelta, timezone
from typing import Callable

import bcrypt
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWTError
from sqlalchemy.orm import Session

import config
from db import get_db
from models import User

bearer_scheme = HTTPBearer(auto_error=False)


def hash_password(password: str) -> str:
    """Hash a plaintext password using bcrypt."""
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Verify a password safely; returns False if >72 bytes or malformed."""
    plain_bytes = plain_password.encode("utf-8")
    if len(plain_bytes) > 72:
        return False
    try:
        return bcrypt.checkpw(plain_bytes, password_hash.encode("utf-8"))
    except ValueError:
        return False


def create_access_token(user_id: int, role: str) -> str:
    """Issue a signed HS256 JWT using the real UTC wall clock."""
    secret = config.get_jwt_secret()
    expire_minutes = int(os.getenv("JWT_EXPIRE_MINUTES", str(config.JWT_EXPIRE_MINUTES)))
    expire_at = datetime.now(timezone.utc) + timedelta(minutes=expire_minutes)
    payload = {
        "sub": str(user_id),
        "role": role,
        "exp": expire_at,
    }
    return jwt.encode(payload, secret, algorithm="HS256")


def decode_access_token(token: str) -> tuple[int, str]:
    """Decode and validate an HS256 JWT, returning (user_id, role)."""
    secret = config.get_jwt_secret()
    try:
        payload = jwt.decode(token, secret, algorithms=["HS256"])
        sub = payload.get("sub")
        role = payload.get("role")
        if sub is None or role is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid authentication credentials",
                headers={"WWW-Authenticate": "Bearer"},
            )
        user_id = int(sub)
        return user_id, str(role)
    except (PyJWTError, ValueError, TypeError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
            headers={"WWW-Authenticate": "Bearer"},
        )


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    """Resolve the currently authenticated user from the Bearer JWT."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated",
            headers={"WWW-Authenticate": "Bearer"},
        )
    user_id, _ = decode_access_token(credentials.credentials)
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User no longer exists",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user


def get_optional_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User | None:
    """Resolve authenticated user if a valid Bearer token is sent, otherwise return None."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        return None
    try:
        user_id, _ = decode_access_token(credentials.credentials)
    except HTTPException:
        return None
    return db.get(User, user_id)


def require_roles(*allowed_roles: str) -> Callable[[User], User]:
    """Build a FastAPI dependency enforcing server-side role authorization."""

    def _checker(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to access this resource",
            )
        return current_user

    return _checker


def get_firebase_status() -> dict[str, object]:
    """Report whether optional Firebase Auth verification is configured."""
    missing = []
    if not os.getenv("FIREBASE_PROJECT_ID", config.FIREBASE_PROJECT_ID):
        missing.append("FIREBASE_PROJECT_ID")
    if not os.getenv("GOOGLE_APPLICATION_CREDENTIALS", config.GOOGLE_APPLICATION_CREDENTIALS):
        missing.append("GOOGLE_APPLICATION_CREDENTIALS")
    configured = len(missing) == 0
    return {
        "jwt_email_password": True,
        "firebase_configured": configured,
        "supported_providers": ["email_password"] + (["google", "apple", "phone"] if configured else []),
        "missing_configuration": missing,
    }


def verify_firebase_id_token(id_token: str) -> dict:
    """Verify a Firebase ID token when Firebase Admin SDK credentials are configured."""
    status_info = get_firebase_status()
    if not status_info["firebase_configured"]:
        raise HTTPException(
            status_code=status.HTTP_501_NOT_IMPLEMENTED,
            detail=(
                "Firebase Authentication is not configured. Missing: "
                + ", ".join(status_info["missing_configuration"])
            ),
        )
    try:
        import firebase_admin
        from firebase_admin import auth as fb_auth, credentials
    except ImportError:
        raise HTTPException(
            status_code=status.HTTP_501_NOT_IMPLEMENTED,
            detail="firebase-admin package is not installed; install it to enable Firebase token verification.",
        )

    if not firebase_admin._apps:
        cred_path = os.getenv("GOOGLE_APPLICATION_CREDENTIALS", config.GOOGLE_APPLICATION_CREDENTIALS)
        cred = credentials.Certificate(cred_path)
        firebase_admin.initialize_app(cred, {"projectId": os.getenv("FIREBASE_PROJECT_ID", config.FIREBASE_PROJECT_ID)})

    try:
        return fb_auth.verify_id_token(id_token)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid Firebase ID token: {exc}",
        )
