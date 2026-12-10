from fastapi import APIRouter, Depends, HTTPException, status

from app.auth import create_access_token, get_current_user, verify_credentials
from app.schemas import LoginRequest, LoginResponse
from app.services.ai_service import get_ai_mode

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


@router.post("/login", response_model=LoginResponse)
def login(payload: LoginRequest):
    if not verify_credentials(payload.username, payload.password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password",
        )
    token = create_access_token(payload.username.strip())
    return LoginResponse(
        access_token=token,
        username=payload.username.strip(),
        ai_mode=get_ai_mode(),
    )


@router.get("/me")
def get_me(current_user: str = Depends(get_current_user)):
    return {
        "username": current_user,
        "ai_mode": get_ai_mode(),
    }
